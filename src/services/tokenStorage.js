// Almacenamiento de tokens.
//  - access token: SOLO en memoria (dura 15 min; se recupera con el refresh token).
//  - refresh token: sessionStorage (por pestaña). Con la rotación del backend, usar
//    localStorage compartido entre pestañas provocaría invalidaciones cruzadas.
// Los tokens nunca se muestran en la interfaz ni se escriben en consola.

import { AUTH_TOKENS_IN_BODY } from '../config/env.js';

const REFRESH_KEY = 'odonty.refresh_token';

let accessToken = null;
let memoryRefreshToken = null; // respaldo cuando sessionStorage no está disponible

function session() {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

export const getAccessToken = () => accessToken;

export function getRefreshToken() {
  const store = session();
  if (store) {
    try {
      return store.getItem(REFRESH_KEY) || memoryRefreshToken;
    } catch {
      return memoryRefreshToken;
    }
  }
  return memoryRefreshToken;
}

/**
 * Guarda el par de tokens; el refresh anterior se sustituye de inmediato (rotación).
 * Con la sesión por cookies la respuesta puede no traer tokens: se conserva lo
 * que ya hubiera y no se rompe la llamada.
 */
export function setTokens({ access_token, refresh_token } = {}) {
  if (access_token) accessToken = access_token;
  if (refresh_token) {
    memoryRefreshToken = refresh_token;
    const store = session();
    if (store) {
      try {
        store.setItem(REFRESH_KEY, refresh_token);
      } catch {
        /* se usa el respaldo en memoria */
      }
    }
  }
}

export function clearTokens() {
  accessToken = null;
  memoryRefreshToken = null;
  const store = session();
  if (store) {
    try {
      store.removeItem(REFRESH_KEY);
    } catch {
      /* nada que limpiar */
    }
  }
}

/**
 * Guarda los tokens devueltos por login/MFA solo si el backend usa el modo de
 * compatibilidad `AUTH_TOKENS_IN_BODY=true`. En el modo normal (cookies httpOnly)
 * no se guarda nada y se elimina cualquier token heredado de una versión anterior.
 */
export function storeLoginTokens(data, { enabled = AUTH_TOKENS_IN_BODY } = {}) {
  if (!enabled) {
    clearTokens();
    return;
  }
  setTokens(data ?? {});
}

// Migración: si la aplicación corre en modo cookies, purga tokens antiguos que
// hayan quedado en sessionStorage de versiones anteriores.
if (!AUTH_TOKENS_IN_BODY) clearTokens();
