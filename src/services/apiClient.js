import { API_URL, AUTH_TOKENS_IN_BODY } from '../config/env.js';
import { ApiError, PASSWORD_CHANGE_REQUIRED } from '../utils/errors.js';
import { CSRF_HEADER, CSRF_METHODS, getCsrfToken } from './cookies.js';
import * as tokens from './tokenStorage.js';

// El plan gratuito de Render duerme el servicio: la primera petición puede tardar ~1 minuto.
const REQUEST_TIMEOUT_MS = 90_000;
// Errores que indican que el refresh token ya no sirve (sesión realmente vencida).
const DEFINITIVE_REFRESH_FAILURES = new Set([400, 401, 403, 422]);
// Código de negocio del contrato para suscripción vencida (HTTP 402).
export const SUBSCRIPTION_READ_ONLY = 'SUBSCRIPTION_READ_ONLY';

const handlers = {
  onSessionExpired: () => {},
  onPasswordChangeRequired: () => {},
  onSubscriptionReadOnly: () => {},
};

/** La capa de sesión (AuthContext) registra aquí sus reacciones globales. */
export function setAuthHandlers(next) {
  Object.assign(handlers, next);
}

/** Petición de bajo nivel: sin lógica de sesión. Lanza ApiError ante cualquier fallo. */
async function send(path, { method = 'GET', body, token, withMeta = false, responseType = 'json', signal } = {}) {
  if (!API_URL) {
    throw new ApiError({
      status: 0,
      detail: 'Configura VITE_API_URL con la URL base del backend antes de usar la API.',
      code: 'API_URL_NOT_CONFIGURED',
    });
  }

  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener('abort', abortFromCaller, { once: true });
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const headers = { Accept: 'application/json' };
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  // CSRF centralizado: la cookie legible se refleja en el header en cada escritura.
  const httpMethod = String(method).toUpperCase();
  if (CSRF_METHODS.includes(httpMethod)) {
    const csrfToken = getCsrfToken();
    if (csrfToken) headers[CSRF_HEADER] = csrfToken;
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: httpMethod,
      headers,
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
      // Cookies httpOnly de sesión (odonty_access / odonty_refresh).
      credentials: 'include',
      signal: controller.signal,
    });
  } catch (error) {
    // Red caída, CORS o tiempo agotado: NO es un fallo de autenticación.
    const aborted = error?.name === 'AbortError';
    const code = signal?.aborted ? 'ABORTED' : aborted ? 'TIMEOUT' : 'NETWORK';
    throw new ApiError({ status: 0, code });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abortFromCaller);
  }

  const rawTotal = response.headers?.get?.('X-Total-Count');
  const total = rawTotal !== null && rawTotal !== undefined && rawTotal !== '' ? Number(rawTotal) : null;
  const meta = { data: null, total: Number.isFinite(total) ? total : null };

  if (response.status === 204) return withMeta ? meta : null;
  if (response.ok && responseType === 'blob') {
    const blob = await response.blob();
    return withMeta ? { ...meta, data: blob, headers: response.headers } : blob;
  }

  let data = null;
  try {
    const text = await response.text();
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const detail = data?.detail ?? null;
    const error = new ApiError({ status: response.status, detail });
    if (response.status === 403 && error.code === PASSWORD_CHANGE_REQUIRED) {
      handlers.onPasswordChangeRequired();
    }
    // 402 SUBSCRIPTION_READ_ONLY: el contexto actualiza el estado y la acción
    // que falló muestra el mensaje junto a su botón (sin banner global).
    if (response.status === 402 && error.code === SUBSCRIPTION_READ_ONLY) {
      handlers.onSubscriptionReadOnly(detail);
    }
    throw error;
  }

  return withMeta ? { ...meta, data } : data;
}

let refreshPromise = null;
// Generación de sesión: permite saber si otra petición ya renovó mientras esta estaba en vuelo,
// incluso cuando la sesión es solo por cookies (sin access token local).
let sessionEpoch = 0;

/**
 * Intenta renovar la sesión.
 *  1. Contrato 19-nov: POST /auth/refresh SIN body; el backend usa la cookie odonty_refresh.
 *  2. Compatibilidad Bearer: si falla y aún hay refresh token local, reintenta con body.
 */
async function requestRefresh() {
  const legacyRefreshToken = AUTH_TOKENS_IN_BODY ? tokens.getRefreshToken() : null;

  try {
    const data = await send('/auth/refresh', { method: 'POST' });
    return data ?? {};
  } catch (error) {
    if (legacyRefreshToken && error instanceof ApiError && DEFINITIVE_REFRESH_FAILURES.has(error.status)) {
      const data = await send('/auth/refresh', {
        method: 'POST',
        body: { refresh_token: legacyRefreshToken },
      });
      return data ?? {};
    }
    throw error;
  }
}

/**
 * Renueva la sesión con POST /auth/refresh.
 * Una sola renovación a la vez: las solicitudes simultáneas comparten la misma promesa,
 * porque cada refresh token solo puede usarse una vez (rotación).
 */
export function refreshSession() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const data = await requestRefresh();
      tokens.storeLoginTokens(data); // solo guarda si AUTH_TOKENS_IN_BODY=true
      sessionEpoch += 1;
      return tokens.getAccessToken();
    } catch (error) {
      if (error instanceof ApiError && DEFINITIVE_REFRESH_FAILURES.has(error.status)) {
        tokens.clearTokens();
        handlers.onSessionExpired();
      }
      throw error;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

function expireSession() {
  tokens.clearTokens();
  handlers.onSessionExpired();
}

/**
 * Petición con la sesión gestionada.
 *  - auth: false  → rutas públicas (login, refresh, logout...).
 *  - auth: true   → envía el Bearer si existe (las cookies viajan solas); ante un 401
 *    renueva UNA vez y reintenta UNA vez (sin bucles).
 */
async function requestWithSession(path, options, withMeta) {
  const { auth = true, ...rest } = options;
  if (!auth) return send(path, { ...rest, withMeta });

  const epoch = sessionEpoch;

  try {
    return await send(path, { ...rest, token: tokens.getAccessToken(), withMeta });
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;

    // Si otra solicitud ya renovó la sesión, no se vuelve a renovar: solo se reintenta.
    if (sessionEpoch === epoch) await refreshSession();

    try {
      return await send(path, { ...rest, token: tokens.getAccessToken(), withMeta });
    } catch (retryError) {
      if (retryError instanceof ApiError && retryError.status === 401) expireSession();
      throw retryError;
    }
  }
}

/**
 * Petición normal: devuelve solo el cuerpo.
 */
export function request(path, options = {}) {
  return requestWithSession(path, options, false);
}

/** Petición autenticada que devuelve el cuerpo binario como Blob. */
export function requestBlob(path, options = {}) {
  return requestWithSession(path, { ...options, responseType: 'blob' }, false);
}

/** Petición binaria autenticada que expone cabeceras como Content-Disposition. */
export function requestBlobWithMeta(path, options = {}) {
  return requestWithSession(path, { ...options, responseType: 'blob' }, true);
}

/**
 * Petición de listado: devuelve { data, total } donde `total` viene de
 * la cabecera X-Total-Count (null si el backend no la expone).
 */
export function requestPaginated(path, options = {}) {
  return requestWithSession(path, options, true);
}

/** Construye una query string omitiendo valores vacíos. */
export function buildQuery(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    search.set(key, String(value));
  });
  const query = search.toString();
  return query ? `?${query}` : '';
}
