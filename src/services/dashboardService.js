import { request } from './apiClient.js';

/**
 * GET /dashboard (contrato del backend en producción, commit cacb49e).
 * Una sola respuesta alimenta encabezado, tarjetas, agenda y gráfica semanal.
 * Acepta AbortSignal para cancelar el refresco anterior.
 */
export const getDashboard = ({ signal } = {}) => request('/dashboard', { signal });
