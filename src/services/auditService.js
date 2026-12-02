import { buildQuery, request, requestBlob, requestPaginated } from './apiClient.js';

export const AUDIT_PAGE_SIZE = 50;
export const AUDIT_MAX_LIMIT = 200;

/**
 * Query de GET /audit/events. Se exporta para probar el armado sin red.
 * Limita `limit` a 1–200 y normaliza `offset` a un entero no negativo.
 */
export function buildAuditQuery(filters = {}, { pagination = true } = {}) {
  const rawLimit = Number(filters.limit);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(AUDIT_MAX_LIMIT, Math.max(1, Math.trunc(rawLimit)))
    : AUDIT_PAGE_SIZE;
  const rawOffset = Number(filters.offset);
  const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.trunc(rawOffset)) : 0;

  return buildQuery({
    user_id: filters.user_id,
    category: filters.category,
    action: filters.action,
    entity_type: filters.entity_type,
    entity_id: filters.entity_id,
    from_date: filters.from_date,
    to_date: filters.to_date,
    q: filters.q,
    clinic_id: filters.clinic_id,
    ...(pagination ? { limit, offset } : {}),
  });
}

/** GET /audit/events (permiso audit.view). Devuelve { data, total } con X-Total-Count. */
export const listAuditEvents = (filters = {}) =>
  requestPaginated(`/audit/events${buildAuditQuery(filters)}`);

/** GET /audit/actions → [{ code, label, category }]. */
export const listAuditActions = () => request('/audit/actions');

/** GET /audit/categories → string[]. */
export const listAuditCategories = () => request('/audit/categories');

/** GET /audit/events/export (CSV). Descarga registrada en la auditoría. */
export const exportAuditEvents = (filters = {}) =>
  requestBlob(`/audit/events/export${buildAuditQuery(filters, { pagination: false })}`);
