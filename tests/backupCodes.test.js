import test from 'node:test';
import assert from 'node:assert/strict';
import {
  backupCodesText,
  isBackupCode,
  isSixDigitCode,
  normalizeCodeInput,
  validateMfaOrBackupCode,
} from '../src/utils/backupCodes.js';

test('normaliza el código sin permitir caracteres ajenos', () => {
  assert.equal(normalizeCodeInput('abcde-12345'), 'ABCDE-12345');
  assert.equal(normalizeCodeInput('ab cd_e!12345xyz'), 'ABCDE12345X');
  assert.equal(normalizeCodeInput(null), '');
});

test('acepta el código de respaldo con o sin guion y en minúsculas', () => {
  assert.equal(isBackupCode('ABCDE-12345'), true);
  assert.equal(isBackupCode('abcde12345'), true);
  assert.equal(isBackupCode('ABCDE-1234'), false);
  assert.equal(isBackupCode('123456'), false);
});

test('el campo de seguridad acepta 6 dígitos o un código de respaldo', () => {
  assert.equal(validateMfaOrBackupCode('123456'), '');
  assert.equal(validateMfaOrBackupCode('abcde-12345'), '');
  assert.match(validateMfaOrBackupCode(''), /Ingresa/);
  assert.match(validateMfaOrBackupCode('12345'), /6 dígitos/);
  assert.equal(isSixDigitCode('000000'), true);
});

test('el archivo de códigos incluye todos y advierte que son de un solo uso', () => {
  const text = backupCodesText(['AAAAA-11111', 'BBBBB-22222'], new Date('2026-11-25T15:00:00Z'));
  assert.match(text, /1\. AAAAA-11111/);
  assert.match(text, /2\. BBBBB-22222/);
  assert.match(text, /una sola vez/);
  assert.match(text, /Bogotá/);
});
