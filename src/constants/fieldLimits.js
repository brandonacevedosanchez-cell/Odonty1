// Límites de los campos del frontend.
//
// `source` indica de dónde sale el tope:
//   - backend:  lo impone el backend local (modelos/Pydantic).
//   - contrato: lo documenta el contrato vigente de la API (PDF, 3-dic-2026).
//   - ui:       no es una regla del backend; solo evita datos innecesarios o
//               textos que rompan el diseño.
//
// Los topes `ui` nunca deben recortar un valor ya guardado más largo. Para los
// formularios de edición usa `maxLengthFor(limit, valorOriginal)` en el input y
// `isOverLimit(valor, limit, valorOriginal)` al validar.
//
// Nota: `max` es el tope del input. Algunos campos tienen además un rango de
// validación distinto (p. ej. el documento del administrador de clínica acepta
// hasta 20 caracteres escritos, pero se valida con 6–10 dígitos).

export const FIELD_LIMIT_SOURCES = Object.freeze({
  BACKEND: 'backend',
  CONTRACT: 'contrato',
  UI: 'ui',
});

const limit = (max, source, extra = {}) => Object.freeze({ max, source, ...extra });

export const FIELD_LIMITS = Object.freeze({
  // ---------- Autenticación y cuenta ----------
  fullName: limit(150, 'backend', { min: 3 }),
  email: limit(255, 'backend'),
  userDocumentNumber: limit(20, 'backend'),
  phoneNumber: limit(20, 'backend'),
  password: limit(128, 'backend', { min: 8 }),
  otpCode: limit(6, 'backend', { min: 6 }),
  backupCode: limit(11, 'backend', { min: 10 }),

  // ---------- Registro de clínica ----------
  clinicName: limit(150, 'ui', { min: 3 }),
  clinicNit: limit(15, 'ui'),
  clinicNitDv: limit(1, 'contrato', { min: 1 }),
  clinicAdminDocumentNumber: limit(20, 'backend', { min: 6, validationMax: 10 }),
  clinicAdminPhoneNumber: limit(20, 'backend', { min: 10, validationExact: 10 }),
  professionalRegistry: limit(20, 'contrato', { min: 4 }),
  clinicPhone: limit(30, 'ui'),
  clinicEmail: limit(255, 'ui'),
  clinicAddress: limit(200, 'ui'),
  clinicCity: limit(100, 'ui'),
  clinicRepsCode: limit(12, 'contrato', { min: 10 }),
  clinicRepsSiteNumber: limit(2, 'contrato', { min: 2 }),

  // ---------- Pacientes ----------
  patientFirstName: limit(74, 'contrato'),
  patientLastName: limit(74, 'contrato'),
  patientFullName: limit(150, 'backend', { min: 3 }),
  patientDocumentNumber: limit(10, 'contrato', { min: 6 }),
  patientEmail: limit(255, 'ui'),
  patientPhone: limit(20, 'ui'),
  patientAddress: limit(255, 'ui'),
  patientEpsCode: limit(10, 'contrato', { min: 3 }),
  patientMunicipalityCode: limit(5, 'contrato', { min: 5 }),
  patientOccupation: limit(100, 'contrato'),
  patientAlerts: limit(1000, 'contrato'),
  patientNotes: limit(1000, 'contrato'),
  patientGuardianName: limit(150, 'ui'),
  patientGuardianDocumentNumber: limit(20, 'ui'),
  patientGuardianPhone: limit(20, 'ui'),
  patientGuardianRelationship: limit(50, 'ui'),
  patientEmergencyContactName: limit(150, 'ui'),
  patientEmergencyContactPhone: limit(20, 'ui'),

  // ---------- Citas e historia clínica ----------
  appointmentReason: limit(500, 'ui', { min: 3 }),
  cancellationReason: limit(500, 'contrato', { min: 5 }),
  clinicalChiefComplaint: limit(500, 'ui', { min: 3 }),
  clinicalText: limit(2000, 'ui', { min: 3 }),
  clarificationText: limit(2000, 'contrato', { min: 10 }),
  cie10Code: limit(4, 'contrato'),
  cupsCode: limit(6, 'contrato'),
  odontogramNotes: limit(500, 'ui'),

  // ---------- WhatsApp ----------
  whatsappText: limit(1000, 'contrato'),

  // ---------- Notificaciones ----------
  notificationTitle: limit(150, 'ui', { min: 3 }),
  notificationMessage: limit(1000, 'ui', { min: 3 }),

  // ---------- Facturación, autorizaciones y política de datos ----------
  invoicePrefix: limit(10, 'contrato'),
  invoiceFooter: limit(1000, 'contrato'),
  invoiceSearch: limit(50, 'contrato'),
  invoiceItems: limit(50, 'contrato', { min: 1 }),
  invoiceItemDescription: limit(300, 'contrato', { min: 3 }),
  invoiceItemQuantity: limit(1000, 'contrato', { min: 1 }),
  invoiceUnitPrice: limit(null, 'contrato', { min: 0 }),
  invoiceNotes: limit(1000, 'contrato'),
  invoiceVoidReason: limit(500, 'contrato', { min: 5 }),
  paymentReference: limit(100, 'contrato'),
  paymentNotes: limit(500, 'contrato'),
  expenseDescription: limit(300, 'contrato', { min: 3 }),
  expenseSupplier: limit(150, 'contrato'),
  expenseSupplierInvoice: limit(60, 'contrato'),
  expenseVoidReason: limit(500, 'contrato', { min: 5 }),
  consentMethod: limit(null, 'contrato'),
  signerName: limit(150, 'contrato', { min: 3 }),
  signerDocument: limit(20, 'contrato', { min: 5 }),
  signerRelationship: limit(50, 'contrato'),
  evidenceUrl: limit(500, 'contrato'),
  consentNotes: limit(1000, 'contrato'),
  revokeReason: limit(500, 'contrato', { min: 5 }),
  policyVersion: limit(20, 'contrato', { min: 1 }),
  policyText: limit(20000, 'contrato', { min: 100 }),

  // ---------- Buscadores ----------
  searchQuery: limit(100, 'ui'),
  cupsQuery: limit(100, 'ui', { min: 2 }),
  cie10Query: limit(100, 'ui', { min: 2 }),
});

/** Única opción que el contrato permite para el campo `type` de notificaciones. */
export const NOTIFICATION_TYPES = Object.freeze(['manual']);

/**
 * Tope efectivo de un input. Si el valor ya guardado supera el tope `ui`, se
 * conserva su longitud para no recortarlo al editar.
 */
export function maxLengthFor(fieldLimit, initialValue = '') {
  const max = Number(fieldLimit?.max ?? 0);
  return Math.max(max, String(initialValue ?? '').length);
}

/**
 * `true` cuando el valor supera el tope permitido. Un valor guardado más largo
 * que el tope puede seguir guardándose tal cual, pero no puede crecer más.
 */
export function isOverLimit(value, fieldLimit, initialValue = '') {
  return String(value ?? '').length > maxLengthFor(fieldLimit, initialValue);
}
