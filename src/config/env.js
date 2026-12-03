// La URL base se configura con VITE_API_URL (sin barra final).
// En producción, si no se define la variable, se usa el rewrite `/api` de Vercel.
const configuredUrl = import.meta.env?.VITE_API_URL ?? globalThis.process?.env?.VITE_API_URL;

const isProduction = import.meta.env?.PROD ?? globalThis.process?.env?.NODE_ENV === 'production';
const fallbackUrl = isProduction ? '/api' : 'http://localhost:8000';

const rawUrl = String(configuredUrl ?? '').trim() || fallbackUrl;

export const API_URL = rawUrl.replace(/\/+$/, '');
export const API_URL_IS_CONFIGURED = Boolean(API_URL);
