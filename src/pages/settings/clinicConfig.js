import { FIELD_LIMITS, isOverLimit } from '../../constants/fieldLimits.js';
import { PERMISSIONS, ROLES } from '../../utils/permissions.js';
import { normalizePhone } from '../../utils/validators.js';

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

export const CLINIC_PROFILE_FIELDS = [
  { name: 'phone', label: 'Teléfono', type: 'tel', inputMode: 'numeric', limit: FIELD_LIMITS.clinicPhone, maxLength: FIELD_LIMITS.clinicPhone.max, autoComplete: 'tel' },
  { name: 'email', label: 'Correo electrónico', type: 'email', limit: FIELD_LIMITS.clinicEmail, maxLength: FIELD_LIMITS.clinicEmail.max },
  { name: 'address', label: 'Dirección', limit: FIELD_LIMITS.clinicAddress, maxLength: FIELD_LIMITS.clinicAddress.max },
  { name: 'city', label: 'Ciudad', limit: FIELD_LIMITS.clinicCity, maxLength: FIELD_LIMITS.clinicCity.max },
  { name: 'reps_code', label: 'Código REPS', inputMode: 'numeric', limit: FIELD_LIMITS.clinicRepsCode, maxLength: FIELD_LIMITS.clinicRepsCode.max },
  { name: 'reps_site_number', label: 'Número de sede', inputMode: 'numeric', limit: FIELD_LIMITS.clinicRepsSiteNumber, maxLength: FIELD_LIMITS.clinicRepsSiteNumber.max },
];

export const AGENDA_FIELDS = [
  { name: 'opening_time', label: 'Hora de apertura', type: 'time' },
  { name: 'closing_time', label: 'Hora de cierre', type: 'time' },
  { name: 'default_appointment_minutes', label: 'Duración de la cita (minutos)', type: 'number', min: 10, max: 240, maxLength: FIELD_LIMITS.numericSetting.max },
];

export const REMINDER_FIELDS = [
  { name: 'appointment_reminder_first_hours', label: 'Primer aviso de cita (horas antes)', type: 'number', min: 0, max: 168, maxLength: FIELD_LIMITS.numericSetting.max },
  { name: 'appointment_reminder_second_hours', label: 'Segundo aviso de cita (horas antes)', type: 'number', min: 0, max: 72, maxLength: FIELD_LIMITS.numericSetting.max },
  { name: 'control_reminder_first_days', label: 'Primer aviso de control (días antes)', type: 'number', min: 0, max: 60, maxLength: FIELD_LIMITS.numericSetting.max },
  { name: 'control_reminder_second_days', label: 'Segundo aviso de control (días antes)', type: 'number', min: 0, max: 30, maxLength: FIELD_LIMITS.numericSetting.max },
];

export const WORKING_DAYS = [
  { value: '1', label: 'L' },
  { value: '2', label: 'M' },
  { value: '3', label: 'M' },
  { value: '4', label: 'J' },
  { value: '5', label: 'V' },
  { value: '6', label: 'S' },
  { value: '7', label: 'D' },
];

export const SETTINGS_TABS = [
  { id: 'account', label: 'Mi cuenta', permission: null },
  { id: 'security', label: 'Seguridad', permission: null },
  { id: 'clinic', label: 'Mi clínica', permission: PERMISSIONS.CLINIC_SETTINGS },
  { id: 'schedule', label: 'Agenda', permission: PERMISSIONS.CLINIC_SETTINGS },
  { id: 'reminders', label: 'Recordatorios', permission: PERMISSIONS.CLINIC_SETTINGS },
  { id: 'billing', label: 'Facturación', permission: PERMISSIONS.BILLING_SETTINGS },
  { id: 'privacy', label: 'Política de datos', permission: PERMISSIONS.CLINIC_SETTINGS },
  { id: 'subscription', label: 'Suscripción', permission: null, roles: [ROLES.ADMIN] },
];

/**
 * Pestañas visibles según permissions[] de /auth/me.
 * Las pestañas con `roles` solo aparecen cuando se conoce el rol y coincide;
 * así el super_admin no ve la suscripción de una clínica concreta.
 */
export function availableSettingsTabs(can, role = null) {
  return SETTINGS_TABS.filter((tab) => {
    if (tab.roles && !tab.roles.includes(role)) return false;
    return !tab.permission || can(tab.permission);
  });
}

/** "HH:MM" → "HH:MM:SS"; vacío → null. */
export function serializeTime(value) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  return text.length === 5 ? `${text}:00` : text;
}

/** "HH:MM:SS" → "HH:MM" para los inputs type=time. */
export function timeInputValue(value) {
  return String(value ?? '').slice(0, 5);
}

export function parseWorkingDays(value) {
  if (Array.isArray(value)) return value.map(String).filter((day) => /^[1-7]$/.test(day));
  return String(value ?? '')
    .split(',')
    .map((day) => day.trim())
    .filter((day) => /^[1-7]$/.test(day));
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function integerError(value, min, max, label) {
  if (value === '' || value === null || value === undefined) return '';
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    return `${label} debe ser un número entero entre ${min} y ${max}.`;
  }
  return '';
}

export function validateClinicProfile(values = {}, original = {}) {
  const errors = {};
  const phone = String(values.phone ?? '').trim();
  const email = String(values.email ?? '').trim();
  if (phone && phone !== String(original.phone ?? '').trim() && !/^\d{10}$/.test(normalizePhone(phone))) {
    errors.phone = 'El teléfono debe tener exactamente 10 dígitos.';
  }
  if (email && (!isEmail(email) || isOverLimit(email, FIELD_LIMITS.clinicEmail, original.email))) {
    errors.email = `Ingresa un correo electrónico válido (máximo ${FIELD_LIMITS.clinicEmail.max} caracteres).`;
  }
  if (isOverLimit(String(values.address ?? '').trim(), FIELD_LIMITS.clinicAddress, original.address)) {
    errors.address = `Máximo ${FIELD_LIMITS.clinicAddress.max} caracteres.`;
  }
  if (isOverLimit(String(values.city ?? '').trim(), FIELD_LIMITS.clinicCity, original.city)) {
    errors.city = `Máximo ${FIELD_LIMITS.clinicCity.max} caracteres.`;
  }

  const reps = String(values.reps_code ?? '').trim();
  if (reps && !new RegExp(`^\\d{${FIELD_LIMITS.clinicRepsCode.min},${FIELD_LIMITS.clinicRepsCode.max}}$`).test(reps)) {
    errors.reps_code = `El código REPS debe tener entre ${FIELD_LIMITS.clinicRepsCode.min} y ${FIELD_LIMITS.clinicRepsCode.max} dígitos.`;
  }
  const site = String(values.reps_site_number ?? '').trim();
  if (site && !new RegExp(`^\\d{${FIELD_LIMITS.clinicRepsSiteNumber.max}}$`).test(site)) {
    errors.reps_site_number = `El número de sede debe tener ${FIELD_LIMITS.clinicRepsSiteNumber.max} dígitos.`;
  }
  return errors;
}

export function validateAgenda(values = {}) {
  const errors = {};
  const opening = String(values.opening_time ?? '').trim();
  const closing = String(values.closing_time ?? '').trim();
  if (opening && !TIME_PATTERN.test(opening)) errors.opening_time = 'Usa el formato HH:MM.';
  if (closing && !TIME_PATTERN.test(closing)) errors.closing_time = 'Usa el formato HH:MM.';
  if (Boolean(opening) !== Boolean(closing)) {
    errors.opening_time = errors.opening_time || 'Completa la hora de apertura y la de cierre.';
    errors.closing_time = errors.closing_time || 'Completa la hora de apertura y la de cierre.';
  }
  if (parseWorkingDays(values.working_days).length === 0) {
    errors.working_days = 'Selecciona al menos un día de atención.';
  }
  const minutes = integerError(values.default_appointment_minutes, 10, 240, 'La duración de la cita');
  if (minutes) errors.default_appointment_minutes = minutes;
  return errors;
}

export function validateReminders(values = {}) {
  const errors = {};
  const first = integerError(values.appointment_reminder_first_hours, 0, 168, 'El primer aviso de cita');
  const second = integerError(values.appointment_reminder_second_hours, 0, 72, 'El segundo aviso de cita');
  const controlFirst = integerError(values.control_reminder_first_days, 0, 60, 'El primer aviso de control');
  const controlSecond = integerError(values.control_reminder_second_days, 0, 30, 'El segundo aviso de control');
  if (first) errors.appointment_reminder_first_hours = first;
  if (second) errors.appointment_reminder_second_hours = second;
  if (controlFirst) errors.control_reminder_first_days = controlFirst;
  if (controlSecond) errors.control_reminder_second_days = controlSecond;

  const firstNumber = Number(values.appointment_reminder_first_hours || 0);
  const secondNumber = Number(values.appointment_reminder_second_hours || 0);
  if (!second && secondNumber > firstNumber) {
    errors.appointment_reminder_second_hours = 'El segundo aviso debe ser menor o igual que el primero.';
  }
  const controlFirstNumber = Number(values.control_reminder_first_days || 0);
  const controlSecondNumber = Number(values.control_reminder_second_days || 0);
  if (!controlSecond && controlSecondNumber > controlFirstNumber) {
    errors.control_reminder_second_days = 'El segundo aviso debe ser menor o igual que el primero.';
  }
  return errors;
}

function sameValue(a, b) {
  return String(a ?? '') === String(b ?? '');
}

/** Devuelve solo los campos modificados, normalizados para PATCH /clinics/me. */
export function buildClinicPayload(kind, values = {}, original = {}) {
  const payload = {};

  if (kind === 'profile' || kind === 'agenda') {
    const fields = kind === 'profile'
      ? CLINIC_PROFILE_FIELDS.map((field) => field.name)
      : [...AGENDA_FIELDS.map((field) => field.name), 'working_days'];

    for (const field of fields) {
      if (field === 'working_days') {
        const next = parseWorkingDays(values.working_days).sort().join(',');
        const current = parseWorkingDays(original.working_days).sort().join(',');
        if (next !== current) payload.working_days = next;
      } else if (field === 'opening_time' || field === 'closing_time') {
        const next = serializeTime(values[field]);
        const current = original[field] ?? null;
        if (String(next ?? '') !== String(current ?? '')) payload[field] = next;
      } else if (field === 'default_appointment_minutes') {
        const next = values[field] === '' || values[field] === null || values[field] === undefined
          ? null
          : Number(values[field]);
        const current = original[field] ?? null;
        if (next !== current) payload[field] = next;
      } else {
        const next = String(values[field] ?? '').trim();
        const current = String(original[field] ?? '').trim();
        if (next !== current) payload[field] = next || null;
      }
    }
    return payload;
  }

  if (kind === 'reminders') {
    for (const field of REMINDER_FIELDS.map((item) => item.name)) {
      const next = Number(values[field] || 0);
      const current = Number(original[field] ?? 0);
      if (next !== current) payload[field] = next;
    }
  }

  return payload;
}

/** Convierte la clínica de la API al estado editable del formulario. */
export function clinicToForm(kind, clinic = {}) {
  if (kind === 'profile') {
    return Object.fromEntries(CLINIC_PROFILE_FIELDS.map((field) => [field.name, clinic[field.name] ?? '']));
  }
  if (kind === 'agenda') {
    return {
      opening_time: timeInputValue(clinic.opening_time),
      closing_time: timeInputValue(clinic.closing_time),
      working_days: parseWorkingDays(clinic.working_days),
      default_appointment_minutes: clinic.default_appointment_minutes ?? '',
    };
  }
  return Object.fromEntries(REMINDER_FIELDS.map((field) => [field.name, clinic[field.name] ?? 0]));
}

export function validateClinicConfig(kind, values, original) {
  if (kind === 'profile') return validateClinicProfile(values, original);
  if (kind === 'agenda') return validateAgenda(values);
  if (kind === 'reminders') return validateReminders(values);
  return {};
}

export { sameValue };
