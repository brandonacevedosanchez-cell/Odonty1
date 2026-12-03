// La URL base se configura con VITE_API_URL (sin barra final).
// En producción, si no se define la variable, se usa el rewrite `/api` de Vercel.
const configuredUrl = import.meta.env?.VITE_API_URL ?? globalThis.process?.env?.VITE_API_URL;

const isProduction = import.meta.env?.PROD ?? globalThis.process?.env?.NODE_ENV === 'production';
const fallbackUrl = isProduction ? '/api' : 'http://localhost:8000';

const rawUrl = String(configuredUrl ?? '').trim() || fallbackUrl;

export const API_URL = rawUrl.replace(/\/+$/, '');
export const API_URL_IS_CONFIGURED = Boolean(API_URL);

// Compatibilidad temporal con backends que aún devuelven los tokens en el JSON.
// Por defecto es false: la sesión viaja solo en cookies httpOnly y el frontend
// no guarda ningún token accesible por JavaScript ni envía Authorization: Bearer.
const authTokensInBody = import.meta.env?.VITE_AUTH_TOKENS_IN_BODY
  ?? globalThis.process?.env?.VITE_AUTH_TOKENS_IN_BODY;
export const AUTH_TOKENS_IN_BODY = String(authTokensInBody ?? '').trim().toLowerCase() === 'true';
