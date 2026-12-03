// Códigos de respaldo del MFA: 10 caracteres alfanuméricos en formato XXXXX-XXXXX.
// El backend los acepta con o sin guion y en minúsculas.

import { FIELD_LIMITS } from '../constants/fieldLimits.js';

const BACKUP_CODE_PATTERN = /^[A-Z0-9]{5}-?[A-Z0-9]{5}$/;
const SIX_DIGITS = /^\d{6}$/;

/** Deja solo letras, números y un guion; en mayúsculas y con longitud máxima del campo. */
export function normalizeCodeInput(value) {
  return String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, FIELD_LIMITS.backupCode.max);
}

export function isSixDigitCode(value) {
  return SIX_DIGITS.test(String(value ?? '').trim());
}

export function isBackupCode(value) {
  return BACKUP_CODE_PATTERN.test(String(value ?? '').trim().toUpperCase());
}

/** Validación del campo que acepta tanto el código de la app como uno de respaldo. */
export function validateMfaOrBackupCode(value) {
  const code = String(value ?? '').trim();
  if (!code) return 'Ingresa el código de 6 dígitos o un código de respaldo.';
  if (isSixDigitCode(code) || isBackupCode(code)) return '';
  return 'Escribe los 6 dígitos de la app o un código de respaldo con formato XXXXX-XXXXX.';
}

/** Texto descargable con los códigos, listo para guardar. */
export function backupCodesText(codes, generatedAt = new Date()) {
  const list = Array.isArray(codes) ? codes : [];
  const stamp = new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'America/Bogota',
  }).format(generatedAt);
  return [
    'Odonty — códigos de respaldo de la autenticación en dos pasos',
    `Generados el ${stamp} (hora de Bogotá)`,
    '',
    ...list.map((code, index) => `${index + 1}. ${code}`),
    '',
    'Cada código se puede usar una sola vez. No los compartas con nadie.',
    'Si los pierdes, podrás generar unos nuevos desde Configuración → Seguridad.',
  ].join('\r\n');
}
