// Rutas que existen en develop pero todavía no en producción (Render/main).
// Un 404/405 en una pantalla nueva no debe romper la página ni cerrar la sesión.

export const FEATURE_UNAVAILABLE_MESSAGE = 'Esta función aún no está disponible en este servidor.';

const UNAVAILABLE_STATUSES = new Set([404, 405, 501]);

/** Indica si el error corresponde a una ruta aún no desplegada en el servidor. */
export function isUnavailableError(error) {
  return UNAVAILABLE_STATUSES.has(Number(error?.status));
}

/** Mensaje para una función ausente; devuelve el alternativo si el error es de otro tipo. */
export function unavailableOr(error, fallback = '') {
  return isUnavailableError(error) ? FEATURE_UNAVAILABLE_MESSAGE : fallback;
}
