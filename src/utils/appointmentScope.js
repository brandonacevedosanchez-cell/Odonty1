import { ROLES } from './permissions.js';

/**
 * GET /appointments devuelve toda la clínica. El odontólogo solo debe consultar
 * sus propias citas (el backend responde 403 para citas de otro odontólogo en
 * historia clínica y odontograma). Admin y recepcionista ven toda la clínica.
 */
export function isOdontologo(user) {
  return user?.role_name === ROLES.ODONTOLOGO;
}

/**
 * `dentist_id` que debe enviarse en GET /appointments.
 * `viewAll` permite al odontólogo desactivar el filtro desde la agenda.
 */
export function appointmentScopeDentistId(user, { viewAll = false } = {}) {
  if (!isOdontologo(user) || viewAll) return undefined;
  return user?.id ?? undefined;
}

/** Parámetros listos para `listAppointments()` según el rol del usuario. */
export function appointmentListParams(user, { patientId, viewAll = false } = {}) {
  return {
    patientId,
    dentistId: appointmentScopeDentistId(user, { viewAll }),
  };
}
