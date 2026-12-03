import { buildQuery, request, requestPaginated } from './apiClient.js';
import { clampApiListLimit, clampApiListOffset } from '../utils/pagination.js';

/** GET /consents/policies/current (patients.view). Política vigente. */
export const getCurrentPolicy = () => request('/consents/policies/current');

/** GET /consents/patients/{id} (patients.view). */
export const getPatientConsentStatus = (patientId) =>
  request(`/consents/patients/${encodeURIComponent(patientId)}`);

/** GET /consents/policies (clinic.settings). Todas las versiones. */
export const listPolicies = () => request('/consents/policies');

/** POST /consents (consents.manage). El backend liga el consentimiento a la política vigente. */
export const createConsent = (body = {}) => {
  const allowedFields = [
    'patient_id',
    'method',
    'signer_name',
    'signer_document',
    'signer_relationship',
    'evidence_url',
    'notes',
  ];
  const payload = Object.fromEntries(
    allowedFields
      .filter((field) => body[field] !== undefined && body[field] !== null && body[field] !== '')
      .map((field) => [field, body[field]]),
  );
  return request('/consents', { method: 'POST', body: payload });
};

/** POST /consents/{id}/revoke (consents.manage). */
export const revokeConsent = (consentId, reason) =>
  request(`/consents/${encodeURIComponent(consentId)}/revoke`, {
    method: 'POST',
    body: { reason: String(reason ?? '').trim() },
  });

/** GET /consents/patients/{id}/history (consents.manage). */
export const getPatientConsentHistory = (patientId) =>
  request(`/consents/patients/${encodeURIComponent(patientId)}/history`);

/** GET /consents/pending (consents.manage). Devuelve { data, total } con X-Total-Count. */
export const listPendingConsents = ({ limit, offset } = {}) =>
  requestPaginated(`/consents/pending${buildQuery({
    limit: clampApiListLimit(limit),
    offset: clampApiListOffset(offset),
  })}`);

/** POST /consents/policies (clinic.settings). Publica una versión nueva. */
export const publishPolicy = ({ version, text }) =>
  request('/consents/policies', {
    method: 'POST',
    body: { version: String(version ?? '').trim(), text: String(text ?? '') },
  });

export const createPolicy = publishPolicy;
