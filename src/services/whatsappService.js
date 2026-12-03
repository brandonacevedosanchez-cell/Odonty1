import { buildQuery, request } from './apiClient.js';

/**
 * Enlaces de WhatsApp del contrato del 1-dic-2026.
 * El servidor NO envía mensajes: devuelve { url, phone, recipient_name,
 * recipient_type, purpose, message, consent_valid, aviso } para abrir wa.me.
 */

const textQuery = (text) => {
  const value = String(text ?? '').trim();
  return value ? { text: value } : {};
};

/** GET /whatsapp/patients/{id} (patients.view). */
export const getPatientWhatsAppLink = (patientId, { text = '', signal } = {}) =>
  request(
    `/whatsapp/patients/${encodeURIComponent(patientId)}${buildQuery(textQuery(text))}`,
    { signal },
  );

/**
 * GET /whatsapp/appointments/{id}?purpose= (appointments.view).
 * Sin `purpose` el backend lo elige según el estado de la cita.
 */
export const getAppointmentWhatsAppLink = (appointmentId, { purpose = '', text = '', signal } = {}) =>
  request(
    `/whatsapp/appointments/${encodeURIComponent(appointmentId)}${buildQuery({
      purpose,
      ...textQuery(text),
    })}`,
    { signal },
  );

/** GET /whatsapp/controls/{id} (controls.view). */
export const getControlWhatsAppLink = (controlId, { text = '', signal } = {}) =>
  request(
    `/whatsapp/controls/${encodeURIComponent(controlId)}${buildQuery(textQuery(text))}`,
    { signal },
  );

/** GET /whatsapp/purposes → [{ code, label, applies_to }]. */
export const listWhatsAppPurposes = ({ signal } = {}) =>
  request('/whatsapp/purposes', { signal });
