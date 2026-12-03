import { buildQuery, request, requestPaginated } from './apiClient.js';
import { clampApiListLimit, clampApiListOffset } from '../utils/pagination.js';

/**
 * GET /controls (permiso controls.view). Devuelve { data, total } mediante
 * X-Total-Count. El tablero usa el mismo servicio con una página corta.
 */
export const listControls = ({
  patientId,
  status = '',
  fromDate = '',
  toDate = '',
  limit = 50,
  offset = 0,
  signal,
} = {}) =>
  requestPaginated(
    `/controls${buildQuery({
      patient_id: patientId,
      status,
      from_date: fromDate,
      to_date: toDate,
      limit: clampApiListLimit(limit),
      offset: clampApiListOffset(offset),
    })}`,
    { signal },
  );

/** POST /controls (permiso controls.create). */
export const createControl = ({ patient_id, due_date, reason = 'Control' }) =>
  request('/controls', {
    method: 'POST',
    body: {
      patient_id: Number(patient_id),
      due_date,
      reason: String(reason ?? '').trim() || 'Control',
    },
  });

/** PATCH /controls/{id} (permiso controls.edit). */
export const updateControl = (controlId, { due_date, reason, status, appointment_id }) =>
  request(`/controls/${encodeURIComponent(controlId)}`, {
    method: 'PATCH',
    body: {
      due_date,
      reason: String(reason ?? '').trim(),
      status,
      appointment_id: status === 'agendado' ? Number(appointment_id) : null,
    },
  });
