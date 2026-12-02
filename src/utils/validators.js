// Validaciones del formulario según el contrato (sección 6). Las del backend son las que mandan.

import { PATIENT_DOCUMENT_NUMBER_PATTERN, PATIENT_MINOR_AGE } from '../constants/apiValues.js';
import { FIELD_LIMITS, isOverLimit, maxLengthFor } from '../constants/fieldLimits.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateFullName(value) {
  const v = String(value ?? '').trim();
  const { min, max } = FIELD_LIMITS.fullName;
  if (!v) return 'El nombre completo es obligatorio.';
  if (v.length < min) return `El nombre debe tener al menos ${min} caracteres.`;
  if (v.length > max) return `El nombre debe tener máximo ${max} caracteres.`;
  return '';
}

/**
 * Nombres y apellidos del paciente. Cada parte tiene su tope y el total no
 * puede superar el máximo del nombre completo que guarda el backend.
 */
export function validateNameParts(firstName, lastName) {
  const first = String(firstName ?? '').trim();
  const last = String(lastName ?? '').trim();
  if (first.length > FIELD_LIMITS.patientFirstName.max) {
    return `El nombre debe tener máximo ${FIELD_LIMITS.patientFirstName.max} caracteres.`;
  }
  if (last.length > FIELD_LIMITS.patientLastName.max) {
    return `El apellido debe tener máximo ${FIELD_LIMITS.patientLastName.max} caracteres.`;
  }
  const full = [first, last].filter(Boolean).join(' ');
  if (full.length > FIELD_LIMITS.patientFullName.max) {
    return `El nombre completo (nombre + apellido) debe tener máximo ${FIELD_LIMITS.patientFullName.max} caracteres.`;
  }
  return '';
}

export function validateEmail(value, fieldLimit = FIELD_LIMITS.email, initialValue = '') {
  const v = String(value ?? '').trim();
  if (!v) return 'El correo electrónico es obligatorio.';
  const max = maxLengthFor(fieldLimit, initialValue);
  if (v.length > max) return `El correo electrónico debe tener máximo ${max} caracteres.`;
  if (!EMAIL_RE.test(v)) return 'Ingresa un correo electrónico válido.';
  return '';
}

export function validateDocument(value) {
  const v = String(value ?? '').trim();
  if (!v) return 'El número de documento es obligatorio.';
  if (v.length > FIELD_LIMITS.userDocumentNumber.max) {
    return `El documento debe tener máximo ${FIELD_LIMITS.userDocumentNumber.max} caracteres.`;
  }
  return '';
}

/** PatientRegisterIn exige ^[0-9]{6,10}$ para el documento del paciente. */
export function validatePatientDocument(value) {
  const v = String(value ?? '').trim();
  if (!v) return 'El número de documento es obligatorio.';
  const { min, max } = FIELD_LIMITS.patientDocumentNumber;
  if (!PATIENT_DOCUMENT_NUMBER_PATTERN.test(v)) {
    return `El documento debe tener entre ${min} y ${max} dígitos.`;
  }
  return '';
}

export function validateRequired(value, label) {
  return String(value ?? '').trim() ? '' : `${label} es obligatorio.`;
}

/** Fecha de nacimiento obligatoria en PatientCreateIn, en formato ISO yyyy-mm-dd. */
export function validateBirthDate(value) {
  const v = String(value ?? '').trim();
  if (!v) return 'La fecha de nacimiento es obligatoria.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return 'Ingresa una fecha de nacimiento válida.';
  const date = new Date(`${v}T00:00:00`);
  if (Number.isNaN(date.getTime())) return 'Ingresa una fecha de nacimiento válida.';
  if (date > new Date()) return 'La fecha de nacimiento no puede estar en el futuro.';
  return '';
}

/** Edad cumplida en años a partir de una fecha ISO (yyyy-mm-dd). */
export function calculateAge(birthDate, today = new Date()) {
  const value = String(birthDate ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const birth = new Date(`${value}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return null;
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age >= 0 ? age : null;
}

/** El contrato exige datos del responsable cuando el paciente es menor de edad. */
export function isMinor(birthDate, today = new Date()) {
  const age = calculateAge(birthDate, today);
  return age !== null && age < PATIENT_MINOR_AGE;
}

/**
 * Texto opcional con máximo. Acepta un límite de `FIELD_LIMITS` o un número.
 * Si se pasa `initialValue` y el valor guardado ya supera el tope `ui`, se
 * respeta esa longitud para no bloquear la edición.
 */
export function validateOptionalText(value, limitOrMax, label, initialValue = '') {
  const v = String(value ?? '');
  const maxLength = typeof limitOrMax === 'object' && limitOrMax !== null
    ? maxLengthFor(limitOrMax, initialValue)
    : Number(limitOrMax);
  if (v.length > maxLength) return `${label} debe tener máximo ${maxLength} caracteres.`;
  return '';
}

/** Notas libres del paciente (máximo del contrato). */
export function validatePatientNotes(value, initialValue = '') {
  return validateOptionalText(value, FIELD_LIMITS.patientNotes, 'Las notas', initialValue);
}

/** Motivo de cancelación de una cita (5–500 del contrato). */
export function validateCancellationReason(value) {
  const v = String(value ?? '').trim();
  const { min, max } = FIELD_LIMITS.cancellationReason;
  if (v.length < min) return `El motivo de cancelación debe tener al menos ${min} caracteres.`;
  if (v.length > max) return `El motivo de cancelación debe tener máximo ${max} caracteres.`;
  return '';
}

/** Texto de la política de datos (100–20.000 del contrato). */
export function validatePolicyText(value) {
  const v = String(value ?? '').trim();
  const { min, max } = FIELD_LIMITS.policyText;
  if (v.length < min) return `El texto debe tener al menos ${min} caracteres.`;
  if (v.length > max) return `El texto debe tener máximo ${max.toLocaleString('es-CO')} caracteres.`;
  return '';
}

/** Buscadores de listados y topbar. */
export function validateSearchQuery(value) {
  return validateOptionalText(value, FIELD_LIMITS.searchQuery, 'La búsqueda');
}

/** `true` si un valor supera el tope efectivo; útil para topes `ui`. */
export function validateFieldLimit(value, fieldLimit, label, initialValue = '') {
  if (isOverLimit(value, fieldLimit, initialValue)) {
    return `${label} debe tener máximo ${maxLengthFor(fieldLimit, initialValue)} caracteres.`;
  }
  return '';
}

/** Quita espacios, guiones y el prefijo +57 opcional. */
export function normalizePhone(value) {
  const compact = String(value ?? '').replace(/[\s-]/g, '');
  return compact.startsWith('+57') ? compact.slice(3) : compact;
}

export function validatePhone(value) {
  const v = String(value ?? '').trim();
  if (!v) return 'El teléfono es obligatorio.';
  if (!/^\+?[\d\s-]+$/.test(v)) return 'El teléfono solo puede contener números.';
  if (v.startsWith('+') && !v.replace(/[\s-]/g, '').startsWith('+57')) {
    return 'Solo se acepta el prefijo +57.';
  }
  if (!/^\d{10}$/.test(normalizePhone(v))) return 'El teléfono debe tener 10 dígitos (con o sin +57).';
  return '';
}

/** Teléfono de contacto de la cuenta: más flexible que el celular de 10 dígitos. */
export function validateContactPhone(value) {
  const v = String(value ?? '').trim();
  if (!v) return '';
  const min = 7;
  const max = FIELD_LIMITS.phoneNumber.max;
  if (v.length > max) return `El teléfono debe tener máximo ${max} caracteres.`;
  if (!/^[+\d][\d\s()-]+$/.test(v) || v.replace(/\D/g, '').length < min) {
    return `Ingresa un teléfono válido (entre ${min} y ${max} caracteres).`;
  }
  return '';
}

export function validateRole(value, allowedRoles) {
  if (!value) return 'Selecciona un rol.';
  if (!allowedRoles.includes(value)) return 'No puedes asignar ese rol.';
  return '';
}

export function validatePassword(value) {
  const v = String(value ?? '');
  const { min, max } = FIELD_LIMITS.password;
  if (!v) return 'La contraseña es obligatoria.';
  if (v.length < min) return `La contraseña debe tener al menos ${min} caracteres.`;
  if (v.length > max) return `La contraseña debe tener máximo ${max} caracteres.`;
  if (!/[a-z]/.test(v)) return 'Debe incluir al menos una letra minúscula.';
  if (!/[A-Z]/.test(v)) return 'Debe incluir al menos una letra mayúscula.';
  if (!/\d/.test(v)) return 'Debe incluir al menos un número.';
  if (!/[^A-Za-z0-9]/.test(v)) return 'Debe incluir al menos un símbolo.';
  return '';
}

/** Reglas de la contraseña para mostrarlas como lista de requisitos. */
export function passwordChecks(value) {
  const v = String(value ?? '');
  const { min, max } = FIELD_LIMITS.password;
  return [
    { id: 'len', label: `Entre ${min} y ${max} caracteres`, ok: v.length >= min && v.length <= max },
    { id: 'lower', label: 'Una letra minúscula', ok: /[a-z]/.test(v) },
    { id: 'upper', label: 'Una letra mayúscula', ok: /[A-Z]/.test(v) },
    { id: 'digit', label: 'Un número', ok: /\d/.test(v) },
    { id: 'symbol', label: 'Un símbolo', ok: /[^A-Za-z0-9]/.test(v) },
  ];
}

export function validateOtp(value) {
  const v = String(value ?? '').trim();
  const { max } = FIELD_LIMITS.otpCode;
  if (!v) return 'Ingresa el código de verificación.';
  if (!new RegExp(`^\\d{${max}}$`).test(v)) return `El código debe tener exactamente ${max} dígitos.`;
  return '';
}

export const hasErrors = (errors) => Object.values(errors).some(Boolean);
