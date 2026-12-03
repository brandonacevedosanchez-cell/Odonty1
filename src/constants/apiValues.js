import { FIELD_LIMITS } from './fieldLimits.js';

export const ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  ODONTOLOGO: 'odontologo',
  RECEPCIONISTA: 'recepcionista',
});

/**
 * Roles válidos del contrato 19-nov-2026: admin, odontologo y recepcionista.
 * El rol `usuario` ya no existe: los pacientes no son usuarios del sistema.
 */
export const ASSIGNABLE_USER_ROLES = Object.freeze([
  ROLES.ADMIN,
  ROLES.ODONTOLOGO,
  ROLES.RECEPCIONISTA,
]);

export const PATIENT_DOCUMENT_TYPES = Object.freeze(['TI', 'CC', 'CE', 'PA']);
export const PATIENT_DOCUMENT_TYPE_DEFAULT = 'CC';
export const PATIENT_DOCUMENT_NUMBER_PATTERN = new RegExp(
  `^[0-9]{${FIELD_LIMITS.patientDocumentNumber.min},${FIELD_LIMITS.patientDocumentNumber.max}}$`,
);

/** `gender` está validado por el backend con ^(Masculino|Femenino)$. */
export const PATIENT_GENDERS = Object.freeze(['Masculino', 'Femenino']);

export const PATIENT_BLOOD_TYPES = Object.freeze([
  'O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-',
]);

export const PATIENT_ALERT_MAX_LENGTH = FIELD_LIMITS.patientAlerts.max;
export const PATIENT_ADDRESS_MAX_LENGTH = FIELD_LIMITS.patientAddress.max;
export const PATIENT_EPS_CODE_MAX_LENGTH = FIELD_LIMITS.patientEpsCode.max;
export const PATIENT_MUNICIPALITY_CODE_MAX_LENGTH = FIELD_LIMITS.patientMunicipalityCode.max;
export const PATIENT_GUARDIAN_RELATIONSHIP_MAX_LENGTH = FIELD_LIMITS.patientGuardianRelationship.max;
export const PATIENT_FIRST_NAME_MAX_LENGTH = FIELD_LIMITS.patientFirstName.max;
export const PATIENT_LAST_NAME_MAX_LENGTH = FIELD_LIMITS.patientLastName.max;
export const PATIENT_PHONE_MAX_LENGTH = FIELD_LIMITS.patientPhone.max;
export const PATIENT_NOTES_MAX_LENGTH = FIELD_LIMITS.patientNotes.max;
export const PATIENT_MINOR_AGE = 18;

/** Longitud mínima de búsqueda CUPS (GET /catalogs/cups). */
export const CUPS_QUERY_MIN_LENGTH = FIELD_LIMITS.cupsQuery.min;
export const CUPS_QUERY_MAX_LENGTH = FIELD_LIMITS.cupsQuery.max;
export const CUPS_LIMIT_MAX = 50;
export const CUPS_LIMIT_DEFAULT = 20;

/** Longitud mínima de búsqueda CIE-10 (GET /catalogs/cie10). */
export const CIE10_QUERY_MIN_LENGTH = FIELD_LIMITS.cie10Query.min;
export const CIE10_QUERY_MAX_LENGTH = FIELD_LIMITS.cie10Query.max;
export const CIE10_CODE_MAX_LENGTH = FIELD_LIMITS.cie10Code.max;
export const CIE10_LIMIT_DEFAULT = 20;
export const CIE10_LIMIT_MAX = 50;

/** Tope de los buscadores de listados y del topbar. */
export const SEARCH_QUERY_MAX_LENGTH = FIELD_LIMITS.searchQuery.max;

export const APPOINTMENT_ORIGINS = Object.freeze(['presencial', 'llamada', 'whatsapp']);
export const APPOINTMENT_STATUS_ACTIONS = Object.freeze(['confirmada', 'atendida', 'no_asistio']);

export const APPOINTMENT_STATUS_LABELS = Object.freeze({
  confirmada: 'Confirmada',
  atendida: 'Atendida',
  cancelada: 'Cancelada',
  no_asistio: 'No asistió',
});

export const APPOINTMENT_REASON_MIN_LENGTH = FIELD_LIMITS.appointmentReason.min;
export const APPOINTMENT_REASON_MAX_LENGTH = FIELD_LIMITS.appointmentReason.max;
export const CANCELLATION_REASON_MIN_LENGTH = FIELD_LIMITS.cancellationReason.min;
export const CANCELLATION_REASON_MAX_LENGTH = FIELD_LIMITS.cancellationReason.max;
export const CLINICAL_TEXT_MIN_LENGTH = FIELD_LIMITS.clinicalText.min;
export const CLINICAL_TEXT_MAX_LENGTH = FIELD_LIMITS.clinicalText.max;
export const CLINICAL_CHIEF_COMPLAINT_MAX_LENGTH = FIELD_LIMITS.clinicalChiefComplaint.max;
/** Notas aclaratorias de historia clínica y odontograma (contrato 19-nov-2026). */
export const CLARIFICATION_TEXT_MIN_LENGTH = FIELD_LIMITS.clarificationText.min;
export const CLARIFICATION_TEXT_MAX_LENGTH = FIELD_LIMITS.clarificationText.max;
export const NOTIFICATION_TITLE_MIN_LENGTH = FIELD_LIMITS.notificationTitle.min;
export const NOTIFICATION_TITLE_MAX_LENGTH = FIELD_LIMITS.notificationTitle.max;
export const NOTIFICATION_MESSAGE_MIN_LENGTH = FIELD_LIMITS.notificationMessage.min;
export const NOTIFICATION_MESSAGE_MAX_LENGTH = FIELD_LIMITS.notificationMessage.max;

export const TOOTH_SURFACES = Object.freeze([
  'vestibular',
  'lingual_palatino',
  'mesial',
  'distal',
  'oclusal',
]);

export const API_LIST_LIMIT_MAX = 200;
