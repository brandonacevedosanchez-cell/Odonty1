// Validaciones del formulario según el contrato (sección 6). Las del backend son las que mandan.

import { PATIENT_MINOR_AGE } from '../constants/apiValues.js';
import { FIELD_LIMITS, isOverLimit, maxLengthFor } from '../constants/fieldLimits.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PERSON_NAME_ERROR = 'El nombre solo puede contener letras, espacios, apóstrofes y guiones';
const INVALID_PERSON_NAME_CHARS = /[^\p{L}\p{M} '-]/gu;
const INVALID_LETTERS_ONLY_CHARS = /[^\p{L}\p{M} ]/gu;

export function sanitizePersonName(value, { lettersOnly = false } = {}) {
  return String(value ?? '').replace(
    lettersOnly ? INVALID_LETTERS_ONLY_CHARS : INVALID_PERSON_NAME_CHARS,
    '',
  );
}

export function normalizePersonName(value, options = {}) {
  return sanitizePersonName(value, options).replace(/ +/g, ' ').trim();
}

export function normalizePersonNameForSubmit(value, initialValue = '', options = {}) {
  const current = String(value ?? '');
  if (
    current === String(initialValue ?? '')
    && sanitizePersonName(current, options) !== current
  ) {
    return current;
  }
  return normalizePersonName(current, options);
}

export function validatePersonName(value, initialValue = '', options = {}) {
  const current = String(value ?? '');
  if (current === String(initialValue ?? '')) return '';
  return sanitizePersonName(current, options) === current ? '' : PERSON_NAME_ERROR;
}

export function sanitizePersonNamePaste(
  value,
  pastedValue,
  selectionStart,
  selectionEnd = selectionStart,
  { lettersOnly = false, maxLength = Infinity } = {},
) {
  const current = String(value ?? '');
  const start = Math.max(0, Math.min(Number(selectionStart) || 0, current.length));
  const end = Math.max(start, Math.min(Number(selectionEnd) || start, current.length));
  const max = Number.isFinite(maxLength) ? Math.max(0, maxLength) : Infinity;
  const available = Math.max(0, max - (current.length - (end - start)));
  const pasted = sanitizePersonName(pastedValue, { lettersOnly }).slice(0, available);
  const nextValue = sanitizePersonName(
    `${current.slice(0, start)}${pasted}${current.slice(end)}`,
    { lettersOnly },
  ).slice(0, max);
  const caret = Math.min(
    sanitizePersonName(`${current.slice(0, start)}${pasted}`, { lettersOnly }).length,
    nextValue.length,
  );
  return { value: nextValue, caret };
}

export function personNameInputHandlers(onValueChange, options = {}) {
  const { lettersOnly = false, maxLength = Infinity } = options;
  const max = Number.isFinite(maxLength) ? Math.max(0, maxLength) : Infinity;

  function applyValue(input, value, caret) {
    onValueChange(value);
    if (typeof input.setSelectionRange !== 'function') return;
    const restore = () => {
      if (input.isConnected) input.setSelectionRange(caret, caret);
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(restore);
    else setTimeout(restore, 0);
  }

  return {
    onChange(event) {
      const input = event.currentTarget;
      const start = input.selectionStart ?? input.value.length;
      const value = sanitizePersonName(input.value, { lettersOnly }).slice(0, max);
      const caret = Math.min(
        sanitizePersonName(input.value.slice(0, start), { lettersOnly }).length,
        value.length,
      );
      applyValue(input, value, caret);
    },
    onPaste(event) {
      const input = event.currentTarget;
      const pastedValue = event.clipboardData?.getData('text');
      if (pastedValue === undefined) return;
      event.preventDefault();
      const { value, caret } = sanitizePersonNamePaste(
        input.value,
        pastedValue,
        input.selectionStart ?? input.value.length,
        input.selectionEnd ?? input.value.length,
        { lettersOnly, maxLength: max },
      );
      applyValue(input, value, caret);
    },
  };
}

export function validateFullName(value, initialValue = '') {
  const v = String(value ?? '').trim();
  const normalized = normalizePersonName(value);
  const { min, max } = FIELD_LIMITS.fullName;
  if (!v) return 'El nombre completo es obligatorio.';
  const personNameError = validatePersonName(value, initialValue);
  if (personNameError) return personNameError;
  const unchangedLegacyName = String(value ?? '') === String(initialValue ?? '')
    && sanitizePersonName(value) !== String(value ?? '');
  const length = unchangedLegacyName ? v.length : normalized.length;
  if (length < min) return `El nombre debe tener al menos ${min} caracteres.`;
  if (length > max && v !== String(initialValue ?? '').trim()) {
    return `El nombre debe tener máximo ${max} caracteres.`;
  }
  return '';
}

/**
 * Nombres y apellidos del paciente. Cada parte tiene su tope y el total no
 * puede superar el máximo del nombre completo que guarda el backend.
 */
export function validateNameParts(firstName, lastName, initialFirstName = '', initialLastName = '') {
  const first = String(firstName ?? '').trim();
  const last = String(lastName ?? '').trim();
  const unchangedFirst = first === String(initialFirstName ?? '').trim();
  const unchangedLast = last === String(initialLastName ?? '').trim();
  if (first.length > FIELD_LIMITS.patientFirstName.max && !unchangedFirst) {
    return `El nombre debe tener máximo ${FIELD_LIMITS.patientFirstName.max} caracteres.`;
  }
  if (last.length > FIELD_LIMITS.patientLastName.max && !unchangedLast) {
    return `El apellido debe tener máximo ${FIELD_LIMITS.patientLastName.max} caracteres.`;
  }
  const full = normalizePersonName([first, last].filter(Boolean).join(' '));
  const initialFull = normalizePersonName([initialFirstName, initialLastName]
    .map((value) => String(value ?? '').trim())
    .filter(Boolean)
    .join(' '));
  if (full.length > FIELD_LIMITS.patientFullName.max && full !== initialFull) {
    return `El nombre completo (nombre + apellido) debe tener máximo ${FIELD_LIMITS.patientFullName.max} caracteres.`;
  }
  return '';
}

export function validateEmail(value, fieldLimit = FIELD_LIMITS.email, initialValue = '') {
  const v = String(value ?? '').trim();
  if (!v) return 'El correo electrónico es obligatorio.';
  const max = Number(fieldLimit?.max ?? 0);
  if (v.length > max && v !== String(initialValue ?? '').trim()) {
    return `El correo electrónico debe tener máximo ${max} caracteres.`;
  }
  if (!EMAIL_RE.test(v)) return 'Ingresa un correo electrónico válido.';
  return '';
}

export function validateDocument(value, initialValue = '') {
  const v = String(value ?? '').trim();
  if (!v) return 'El número de documento es obligatorio.';
  if (v.length > FIELD_LIMITS.userDocumentNumber.max && v !== String(initialValue ?? '').trim()) {
    return `El documento debe tener máximo ${FIELD_LIMITS.userDocumentNumber.max} caracteres.`;
  }
  if (!/^[a-zA-Z0-9]+$/.test(v)) return 'El documento solo puede contener letras y números.';
  return '';
}

/** PatientRegisterIn exige ^[0-9]{6,10}$ para el documento del paciente. */
export function validatePatientDocument(value, initialValue = '') {
  const v = String(value ?? '').trim();
  if (!v) return 'El número de documento es obligatorio.';
  const { min, max } = FIELD_LIMITS.patientDocumentNumber;
  const isUnchangedLegacyValue = v === String(initialValue ?? '') && v.length > max;
  if (!/^\d+$/.test(v) || v.length < min || (v.length > max && !isUnchangedLegacyValue)) {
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
 * Si se pasa `initialValue`, un valor guardado que ya supera el tope se permite
 * únicamente si se conserva sin cambios.
 */
export function validateOptionalText(value, limitOrMax, label, initialValue = '') {
  const v = String(value ?? '');
  const fieldLimit = typeof limitOrMax === 'object' && limitOrMax !== null
    ? limitOrMax
    : { max: Number(limitOrMax) };
  const maxLength = Number(fieldLimit.max ?? 0);
  if (isOverLimit(v, fieldLimit, initialValue)) return `${label} debe tener máximo ${maxLength} caracteres.`;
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
    return `${label} debe tener máximo ${fieldLimit.max} caracteres.`;
  }
  return '';
}

/** Normaliza celulares colombianos para que el formulario solo maneje 10 dígitos nacionales. */
export function normalizePhone(value) {
  const raw = String(value ?? '').trim();
  const national = raw.startsWith('+57') ? raw.slice(3) : raw;
  return national.replace(/\D/g, '').slice(0, FIELD_LIMITS.phoneNumber.max);
}

export function normalizePatientDocument(value, initialValue = '') {
  const max = maxLengthFor(FIELD_LIMITS.patientDocumentNumber, initialValue);
  return String(value ?? '').replace(/\D/g, '').slice(0, max);
}

export function normalizeAlphanumericDocument(
  value,
  fieldLimit = FIELD_LIMITS.userDocumentNumber,
  initialValue = '',
) {
  const max = maxLengthFor(fieldLimit, initialValue);
  return String(value ?? '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, max);
}

export function normalizeDigits(value, maxLength) {
  return String(value ?? '').replace(/\D/g, '').slice(0, maxLength);
}

export function normalizeMoneyInput(value, fieldLimit = FIELD_LIMITS.moneyAmount) {
  const raw = String(value ?? '').replace(/,/g, '.').replace(/[^\d.]/g, '');
  if (!raw) return '';
  const decimalIndex = raw.indexOf('.');
  const integer = (decimalIndex < 0 ? raw : raw.slice(0, decimalIndex))
    .slice(0, fieldLimit.maxIntegerDigits);
  const fraction = decimalIndex < 0
    ? ''
    : raw.slice(decimalIndex + 1).replace(/\./g, '').slice(0, fieldLimit.decimalPlaces);
  return decimalIndex < 0 ? integer : `${integer || '0'}.${fraction}`;
}

export function validatePhone(value, initialValue = '') {
  const v = String(value ?? '').trim();
  if (!v) return 'El teléfono es obligatorio.';
  if (v === String(initialValue ?? '').trim() && v.length > FIELD_LIMITS.phoneNumber.max) return '';
  if (!/^\+?[\d\s-]+$/.test(v)) return 'El teléfono solo puede contener números.';
  if (v.startsWith('+') && !v.replace(/[\s-]/g, '').startsWith('+57')) {
    return 'Solo se acepta el prefijo +57.';
  }
  const rawDigits = v.replace(/\D/g, '');
  const hasCountryPrefix = v.startsWith('+57');
  const validDigitCount = hasCountryPrefix
    ? rawDigits.length === 12 && rawDigits.startsWith('57')
    : rawDigits.length === 10;
  if (!validDigitCount || !/^\d{10}$/.test(normalizePhone(v))) {
    return 'El teléfono debe tener 10 dígitos (con o sin +57).';
  }
  return '';
}

/** Teléfono de contacto de la cuenta: celular colombiano de 10 dígitos. */
export function validateContactPhone(value, initialValue = '') {
  const v = String(value ?? '').trim();
  if (!v) return '';
  if (v === String(initialValue ?? '').trim() && v.length > FIELD_LIMITS.phoneNumber.max) return '';
  return validatePhone(v);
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
