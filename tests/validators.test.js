import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAge,
  isMinor,
  normalizeAlphanumericDocument,
  normalizeDigits,
  normalizeMoneyInput,
  normalizePatientDocument,
  normalizePhone,
  validateBirthDate,
  validateContactPhone,
  validateDocument,
  validateEmail,
  validateFullName,
  validateOptionalText,
  validatePassword,
  validatePatientDocument,
  validatePhone,
  validateOtp,
  validateNameParts,
} from '../src/utils/validators.js';
import { FIELD_LIMITS } from '../src/constants/fieldLimits.js';

test('nombre: 3 a 150 caracteres', () => {
  assert.ok(validateFullName('ab'));
  assert.equal(validateFullName('Ana'), '');
  assert.ok(validateFullName('x'.repeat(151)));
  assert.equal(validateFullName('x'.repeat(150)), '');
  const savedName = 'N'.repeat(151);
  assert.equal(validateFullName(savedName, savedName), '');
  assert.ok(validateFullName(`${savedName.slice(0, -1)}A`, savedName));
});

test('correo', () => {
  assert.ok(validateEmail('no-es-correo'));
  assert.equal(validateEmail('a@b.co'), '');
  assert.ok(validateEmail(`a@${'b'.repeat(250)}.co`));
  assert.equal(validateEmail(`a@${'b'.repeat(249)}.co`), '');
});

test('nombres separados aceptan 74 caracteres cada uno y validan el total', () => {
  assert.equal(validateNameParts('N'.repeat(74), 'A'.repeat(74)), '');
  assert.ok(validateNameParts('N'.repeat(75), 'A'.repeat(74)));
  assert.ok(validateNameParts('N'.repeat(74), 'A'.repeat(76)));
  const savedFirstName = 'N'.repeat(75);
  assert.equal(validateNameParts(savedFirstName, 'Apellido', savedFirstName, 'Apellido'), '');
  assert.ok(validateNameParts('M'.repeat(75), 'Apellido', savedFirstName, 'Apellido'));
});

test('el correo del paciente usa un tope UI y permite conservar valores antiguos más largos', () => {
  const savedEmail = `a@${'b'.repeat(255)}.co`;
  assert.ok(validateEmail(savedEmail, FIELD_LIMITS.patientEmail));
  assert.equal(validateEmail(savedEmail, FIELD_LIMITS.patientEmail, savedEmail), '');
  assert.ok(validateEmail(`${savedEmail}x`, FIELD_LIMITS.patientEmail, savedEmail));
  assert.ok(validateEmail(`z@${'b'.repeat(255)}.co`, FIELD_LIMITS.patientEmail, savedEmail));
});

test('documento de usuario: requerido y hasta 20 caracteres', () => {
  assert.ok(validateDocument(''));
  assert.equal(validateDocument('A123'), '');
  assert.ok(validateDocument('A-123'));
  assert.equal(validateDocument('x'.repeat(20)), '');
  assert.ok(validateDocument('x'.repeat(21)));
  assert.equal(normalizeAlphanumericDocument('AB-12.345 6'), 'AB123456');
  const savedDocument = 'A'.repeat(22);
  assert.equal(validateDocument(savedDocument, savedDocument), '');
  assert.ok(validateDocument(`${savedDocument}A`, savedDocument));
  assert.equal(
    normalizeAlphanumericDocument(`${savedDocument}!`, FIELD_LIMITS.userDocumentNumber, savedDocument),
    savedDocument,
  );
});

test('documento de paciente: PatientRegisterIn exige 6 a 10 dígitos', () => {
  assert.ok(validatePatientDocument('12345'));
  assert.ok(validatePatientDocument('12345678901'));
  assert.ok(validatePatientDocument('12a456'));
  assert.equal(validatePatientDocument('123456'), '');
  assert.equal(validatePatientDocument('1234567890'), '');
  assert.equal(normalizePatientDocument('12.345 678-90'), '1234567890');
  const savedDocument = '12345678901';
  assert.equal(validatePatientDocument(savedDocument, savedDocument), '');
  assert.ok(validatePatientDocument('12345678902', savedDocument));
});

test('teléfono: 10 dígitos con o sin +57', () => {
  assert.equal(validatePhone('3001234567'), '');
  assert.equal(validatePhone('+573001234567'), '');
  assert.equal(validatePhone('+57 300 123 4567'), '');
  assert.ok(validatePhone('300123456'));
  assert.ok(validatePhone('+13001234567'));
  assert.equal(normalizePhone('+573001234567'), '3001234567');
  assert.equal(normalizePhone('+57 (300) 123-4567'), '3001234567');
  assert.equal(normalizePhone('300-123-4567 extra'), '3001234567');
  assert.equal(validateContactPhone(''), '');
  assert.equal(validateContactPhone('+57 300 123 4567'), '');
  assert.equal(validateContactPhone('300123456789'), 'El teléfono debe tener 10 dígitos (con o sin +57).');
  assert.ok(validateContactPhone('300123456'));
  const savedPhone = '300123456789';
  assert.equal(validateContactPhone(savedPhone, savedPhone), '');
  assert.ok(validateContactPhone('300123456788', savedPhone));
  assert.equal(normalizeDigits('12e+3x', 10), '123');
  assert.equal(normalizeMoneyInput('123456789012.345'), '123456789012.34');
  assert.equal(normalizeMoneyInput('-12e+3'), '123');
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
  assert.ok(validateOptionalText(`y${savedValue.slice(1)}`, { max: 1000 }, 'Las alergias', savedValue));
});
