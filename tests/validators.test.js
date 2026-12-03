import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAge,
  isMinor,
  normalizePhone,
  validateBirthDate,
  validateDocument,
  validateEmail,
  validateFullName,
  validateOptionalText,
  validatePassword,
  validatePatientDocument,
  validatePhone,
  validateOtp,
} from '../src/utils/validators.js';
import { FIELD_LIMITS } from '../src/constants/fieldLimits.js';

test('nombre: 3 a 150 caracteres', () => {
  assert.ok(validateFullName('ab'));
  assert.equal(validateFullName('Ana'), '');
  assert.ok(validateFullName('x'.repeat(151)));
  assert.equal(validateFullName('x'.repeat(150)), '');
});

test('correo', () => {
  assert.ok(validateEmail('no-es-correo'));
  assert.equal(validateEmail('a@b.co'), '');
  assert.ok(validateEmail(`a@${'b'.repeat(252)}.co`));
});

test('el correo del paciente usa un tope UI y permite conservar valores antiguos más largos', () => {
  const savedEmail = `a@${'b'.repeat(255)}.co`;
  assert.ok(validateEmail(savedEmail, FIELD_LIMITS.patientEmail));
  assert.equal(validateEmail(savedEmail, FIELD_LIMITS.patientEmail, savedEmail), '');
  assert.ok(validateEmail(`${savedEmail}x`, FIELD_LIMITS.patientEmail, savedEmail));
});

test('documento de usuario: requerido y hasta 20 caracteres', () => {
  assert.ok(validateDocument(''));
  assert.equal(validateDocument('A-123'), '');
  assert.equal(validateDocument('x'.repeat(20)), '');
  assert.ok(validateDocument('x'.repeat(21)));
});

test('documento de paciente: PatientRegisterIn exige 6 a 10 dígitos', () => {
  assert.ok(validatePatientDocument('12345'));
  assert.ok(validatePatientDocument('12345678901'));
  assert.ok(validatePatientDocument('12a456'));
  assert.equal(validatePatientDocument('123456'), '');
  assert.equal(validatePatientDocument('1234567890'), '');
});

test('teléfono: 10 dígitos con o sin +57', () => {
  assert.equal(validatePhone('3001234567'), '');
  assert.equal(validatePhone('+573001234567'), '');
  assert.equal(validatePhone('+57 300 123 4567'), '');
  assert.ok(validatePhone('300123456'));
  assert.ok(validatePhone('+13001234567'));
  assert.equal(normalizePhone('+573001234567'), '3001234567');
});

test('contraseña: longitud, minúscula, mayúscula, número y símbolo', () => {
  assert.ok(validatePassword('Ab1!'));
  assert.ok(validatePassword('ABCDEFG1!'));
  assert.ok(validatePassword('abcdefg1!'));
  assert.ok(validatePassword('Abcdefgh!'));
  assert.ok(validatePassword('Abcdefg12'));
  assert.equal(validatePassword('NuevaClaveSegura1!'), '');
  assert.ok(validatePassword('Aa1!' + 'x'.repeat(130)));
});

test('código OTP: exactamente 6 dígitos', () => {
  assert.ok(validateOtp('12345'));
  assert.ok(validateOtp('12345a'));
  assert.equal(validateOtp('123456'), '');
});

test('fecha de nacimiento obligatoria, válida y no futura', () => {
  assert.ok(validateBirthDate(''));
  assert.ok(validateBirthDate('01/01/2000'));
  assert.ok(validateBirthDate('2999-01-01'));
  assert.equal(validateBirthDate('2000-01-01'), '');
});

test('calcula la minoría de edad desde birth_date', () => {
  const today = new Date('2026-11-13T00:00:00');
  assert.equal(calculateAge('2000-01-01', today), 26);
  assert.equal(calculateAge('2008-11-13', today), 18);
  assert.equal(isMinor('2008-11-14', today), true);
  assert.equal(isMinor('2008-11-13', today), false);
  assert.equal(isMinor('', today), false);
});

test('texto opcional respeta el máximo del contrato', () => {
  assert.equal(validateOptionalText('', 1000, 'Las alergias'), '');
  assert.equal(validateOptionalText('x'.repeat(1000), 1000, 'Las alergias'), '');
  assert.ok(validateOptionalText('x'.repeat(1001), 1000, 'Las alergias'));
  const savedValue = 'x'.repeat(1001);
  assert.equal(validateOptionalText(savedValue, { max: 1000 }, 'Las alergias', savedValue), '');
  assert.ok(validateOptionalText(`${savedValue}x`, { max: 1000 }, 'Las alergias', savedValue));
});
