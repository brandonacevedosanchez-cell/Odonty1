import { buildQuery, request, requestBlob, requestPaginated } from './apiClient.js';
import { clampApiListLimit, clampApiListOffset } from '../utils/pagination.js';

/**
 * Capa de servicios de /clinical-history. Contrato API: 19-nov-2026.
 * (ClinicalEntryCreateIn, ClinicalEntryOut).
 *
 * @typedef {Object} ClinicalEntryOut
 * @property {number} id
 * @property {number} patient_id
 * @property {string} patient_name
 * @property {number} appointment_id
 * @property {number} dentist_id
 * @property {string} dentist_name
 * @property {string|null} antecedentes
 * @property {string} motivo_consulta
 * @property {string} examen
 * @property {string|null} diagnosis_code
 * @property {string|null} diagnosis_name
 * @property {string} diagnostico
 * @property {string} tratamiento
 * @property {Array<ClinicalClarificationOut>} clarifications
 * @property {string} created_at
 * @property {number|null} created_by
 * @property {string|null} created_by_name
 */

/**
 * @typedef {Object} ClinicalClarificationOut
 * @property {number} id
 * @property {string} text
 * @property {string} created_at
 * @property {number|null} created_by
 * @property {string|null} created_by_name
 */

const clean = (payload) =>
  Object.fromEntries(
    Object.entries(payload).filter(([, value]) => value !== undefined && value !== null && value !== ''),
  );

/** GET /clinical-history?patient_id=... (permiso clinical_history.view). Devuelve { data, total }. */
export const listClinicalHistory = ({ patientId, limit = 50, offset = 0 }) =>
  requestPaginated(`/clinical-history${buildQuery({
    patient_id: patientId,
    limit: clampApiListLimit(limit),
    offset: clampApiListOffset(offset),
  })}`);

/**
 * GET /clinical-history/access-log (permiso clinical_history.audit).
 * La ruta usa el mismo segmento con guion que los demás recursos de historia.
 */
export const listClinicalHistoryAccessLog = ({
  patientId,
  userId,
  fromDate,
  toDate,
  limit = 50,
  offset = 0,
  signal,
} = {}) =>
  requestPaginated(`/clinical-history/access-log${buildQuery({
    patient_id: patientId,
    user_id: userId,
    from_date: fromDate,
    to_date: toDate,
    limit: clampApiListLimit(limit),
    offset: clampApiListOffset(offset),
  })}`, { signal });

/** GET /clinical-history/{entry_id} (permiso clinical_history.view). */
export const getClinicalEntry = (entryId) =>
  request(`/clinical-history/${encodeURIComponent(entryId)}`);

/** GET /clinical-history/patients/{patient_id}/pdf (permiso clinical_history.view). */
export const downloadClinicalHistoryPdf = (patientId) =>
  requestBlob(`/clinical-history/patients/${encodeURIComponent(patientId)}/pdf`);

/**
 * POST /clinical-history (permiso clinical_history.create).
 * ClinicalEntryCreateIn: appointment_id y diagnosis_code obligatorios;
 * antecedentes opcional; motivo_consulta, examen, diagnostico y tratamiento
 * obligatorios (mín. 3). El paciente se deduce de la cita.
 * diagnosis_code acepta K021 o K02.1; el backend valida existencia y vigencia.
 */
export const createClinicalEntry = (payload) =>
  request('/clinical-history', {
    method: 'POST',
    body: clean({
      appointment_id: payload.appointment_id,
      diagnosis_code: payload.diagnosis_code,
      next_control_date: payload.next_control_date,
      antecedentes: payload.antecedentes,
      motivo_consulta: payload.motivo_consulta,
      examen: payload.examen,
      diagnostico: payload.diagnostico,
      tratamiento: payload.tratamiento,
    }),
  });

/**
 * POST /clinical-history/{entry_id}/clarifications (permiso clinical_history.create).
 * Body { text } de 10 a 2000 caracteres. Devuelve 201 con el ClinicalEntryOut actualizado.
 */
export const createClinicalClarification = (entryId, text) =>
  request(`/clinical-history/${encodeURIComponent(entryId)}/clarifications`, {
    method: 'POST',
    body: { text: String(text ?? '').trim() },
  });
