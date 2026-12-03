import { buildQuery, requestPaginated } from './apiClient.js';
import { clampApiListLimit, clampApiListOffset } from '../utils/pagination.js';

/**
 * GET /controls (permiso controls.view). Devuelve { data, total }.
 * El tablero pide un límite corto para la lista de pendientes con WhatsApp.
 */
export const listControls = ({ status = '', limit = 50, offset = 0, signal } = {}) =>
  requestPaginated(
    `/controls${buildQuery({
      status,
      limit: clampApiListLimit(limit),
      offset: clampApiListOffset(offset),
    })}`,
    { signal },
  );
