// Utilidades del enlace de WhatsApp (contrato del 1-dic-2026).
// El backend no envía mensajes: genera una URL wa.me lista para abrir.

import { PERMISSIONS } from './permissions.js';

const RECIPIENT_LABELS = {
  paciente: 'Paciente',
  acudiente: 'Acudiente',
};

const APPOINTMENT_APPLIES = new Set(['appointment', 'appointments', 'cita', 'citas']);

/** Permisos que habilitan el botón según el recurso que origina el mensaje. */
export function whatsappAccess(can) {
  return {
    patient: can(PERMISSIONS.PATIENTS_VIEW),
    appointment: can(PERMISSIONS.APPOINTMENTS_VIEW),
    control: can(PERMISSIONS.CONTROLS_VIEW),
  };
}

/** Texto visible del destinatario; el acudiente se destaca porque el paciente es menor. */
export function recipientLabel(recipientType) {
  if (recipientType === 'acudiente') return 'Acudiente (paciente menor de edad)';
  return RECIPIENT_LABELS[recipientType] ?? 'Destinatario';
}

/**
 * `applies_to` puede venir como string o lista. Se aceptan los alias en español
 * e inglés para no depender de la forma exacta del catálogo del backend.
 */
export function purposeAppliesTo(purpose, resource = 'appointment') {
  const appliesTo = purpose?.applies_to;
  if (appliesTo === undefined || appliesTo === null || appliesTo === '') return true;
  const values = Array.isArray(appliesTo) ? appliesTo : [appliesTo];
  const normalized = values.map((value) => String(value ?? '').trim().toLowerCase());
  if (resource === 'appointment') return normalized.some((value) => APPOINTMENT_APPLIES.has(value));
  return normalized.some((value) => value === resource || value === `${resource}s`);
}

/** El 422 de celular no apto trae code PHONE_NOT_WHATSAPP. */
export function isPhoneNotWhatsApp(error) {
  return error?.status === 422 && error?.code === 'PHONE_NOT_WHATSAPP';
}
