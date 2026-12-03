import { request } from '../../services/apiClient.js';

/**
 * @typedef {Object} ClinicOut
 * @property {number} id
 * @property {string} name
 * @property {string} nit
 * @property {'pending_email' | 'pending_review' | 'active' | 'rejected' | 'suspended'} status
 * @property {string} cedula_url
 * @property {string} rut_url
 * @property {string} camara_comercio_url
 * @property {string|null} reps_code
 * @property {string|null} reps_site_number
 */

export const registerClinic = (formData) =>
  request('/clinics/register', { method: 'POST', body: formData, auth: false });

/** GET /clinics/me (permiso de sesión). */
export const getMyClinic = () => request('/clinics/me');

/** PATCH /clinics/me (permiso clinic.settings). */
export const updateMyClinic = (payload) =>
  request('/clinics/me', {
    method: 'PATCH',
    body: Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== undefined),
    ),
  });

/** POST /clinics/me/logo (clinic.settings). multipart con el campo logo. */
export const uploadMyClinicLogo = (file) => {
  const formData = new FormData();
  formData.append('logo', file);
  return request('/clinics/me/logo', { method: 'POST', body: formData });
};

/** @returns {Promise<ClinicOut[]>} */
export const listPendingClinics = () => request('/clinics/pending');

export const reviewClinic = (clinicId, approve) =>
  request(`/clinics/${encodeURIComponent(clinicId)}/review`, { method: 'PATCH', body: { approve } });
