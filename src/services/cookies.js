// Cookies de sesión del contrato 19-nov-2026.
// `odonty_access` y `odonty_refresh` son httpOnly (el JS no las ve); `odonty_csrf`
// sí es legible y debe enviarse en el header X-CSRF-Token en métodos de escritura.

export const CSRF_COOKIE = 'odonty_csrf';
export const CSRF_HEADER = 'X-CSRF-Token';
export const CSRF_METHODS = Object.freeze(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Lee una cookie por nombre. Devuelve null fuera del navegador o si no existe. */
export function readCookie(name) {
  const source = typeof document !== 'undefined' ? document.cookie : '';
  if (!source) return null;

  const prefix = `${name}=`;
  for (const part of source.split(';')) {
    const entry = part.trim();
    if (!entry.startsWith(prefix)) continue;
    const raw = entry.slice(prefix.length);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

/** Token CSRF actual (null si aún no hay sesión). */
export const getCsrfToken = () => readCookie(CSRF_COOKIE);

/**
 * Pista de que puede existir una sesión por cookies. Se usa para no intentar
 * restaurar la sesión en visitas anónimas. Los tokens Bearer locales siguen
 * funcionando como respaldo durante la migración.
 */
export const hasSessionCookie = () => Boolean(getCsrfToken());
