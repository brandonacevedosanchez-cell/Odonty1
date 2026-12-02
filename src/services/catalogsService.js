import { buildQuery, request } from './apiClient.js';
import {
  CIE10_LIMIT_DEFAULT,
  CIE10_LIMIT_MAX,
  CIE10_QUERY_MIN_LENGTH,
  CUPS_LIMIT_DEFAULT,
  CUPS_LIMIT_MAX,
  CUPS_QUERY_MAX_LENGTH,
  CUPS_QUERY_MIN_LENGTH,
} from '../constants/apiValues.js';
import { normalizeCie10Query } from '../utils/cie10.js';

/**
 * Catálogo CUPS 2026 (Resolución 2706 de 2025).
 * Contrato 13-nov-2026: GET /catalogs/cups y GET /catalogs/cups/{code}.
 *
 * @typedef {Object} CupsOut
 * @property {string} code
 * @property {string} name
 * @property {string} section
 * @property {boolean} is_dental
 * @property {boolean} is_active
 */

/** Normaliza espacios y aplica el tope de búsqueda UI. */
export function normalizeCupsQuery(value) {
  return String(value ?? '').trim().slice(0, CUPS_QUERY_MAX_LENGTH);
}

/**
 * GET /catalogs/cups?q=…&dental_only=true&limit=20
 * `q` debe tener al menos 2 caracteres; el frontend limita la búsqueda a 100.
 * `limit` máximo 50.
 * Devuelve list[CupsOut].
 */
export const searchCups = ({ q, dentalOnly = true, limit = CUPS_LIMIT_DEFAULT, signal } = {}) => {
  const query = normalizeCupsQuery(q);
  if (query.length < CUPS_QUERY_MIN_LENGTH) return Promise.resolve([]);
  const safeLimit = Math.max(1, Math.min(CUPS_LIMIT_MAX, Number(limit) || CUPS_LIMIT_DEFAULT));
  return request(
    `/catalogs/cups${buildQuery({ q: query, dental_only: dentalOnly, limit: safeLimit })}`,
    { signal },
  );
};

/** GET /catalogs/cups/{code}. Devuelve CupsOut o 404 "Codigo CUPS no encontrado". */
export const getCups = (code) => request(`/catalogs/cups/${encodeURIComponent(String(code ?? '').trim())}`);

/**
 * Catálogo CIE-10. Contrato 19-nov-2026.
 * @typedef {Object} Cie10Out
 * @property {string} code
 * @property {string} name
 * @property {boolean} is_dental
 * @property {boolean} is_active
 */

/**
 * GET /catalogs/cie10?q=…&dental_only=true&limit=20
 * `q` mínimo 2 caracteres y máximo 100 en el frontend (código K02/K02.1 o
 * palabras como "caries").
 * `dental_only` por defecto true (solo K00–K14); limit entre 1 y 50.
 * Devuelve list[Cie10Out].
 */
export const searchCie10 = ({ q, dentalOnly = true, limit = CIE10_LIMIT_DEFAULT, signal } = {}) => {
  const query = normalizeCie10Query(q);
  if (query.length < CIE10_QUERY_MIN_LENGTH) return Promise.resolve([]);
  const safeLimit = Math.max(1, Math.min(CIE10_LIMIT_MAX, Number(limit) || CIE10_LIMIT_DEFAULT));
  return request(
    `/catalogs/cie10${buildQuery({ q: query, dental_only: dentalOnly, limit: safeLimit })}`,
    { signal },
  );
};

/** GET /catalogs/cie10/{code}. Acepta K021 o K02.1; 404 si no existe. */
export const getCie10 = (code) =>
  request(`/catalogs/cie10/${encodeURIComponent(String(code ?? '').trim())}`);
