import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_LIMITS, isOverLimit, maxLengthFor } from '../src/constants/fieldLimits.js';

test('un valor UI preexistente supera el tope sin truncarse ni impedir su conservación', () => {
  const savedValue = 'x'.repeat(35);
  const fieldLimit = FIELD_LIMITS.clinicPhone;

  assert.equal(maxLengthFor(fieldLimit, savedValue), savedValue.length);
  assert.equal(isOverLimit(savedValue, fieldLimit, savedValue), false);
  assert.equal(isOverLimit(`y${savedValue.slice(1)}`, fieldLimit, savedValue), true);
  assert.equal(isOverLimit(`${savedValue}x`, fieldLimit, savedValue), true);
});

test('CIE-10 y CUPS tienen tope UI de 100 caracteres', () => {
  assert.deepEqual(
    [FIELD_LIMITS.cie10Query.source, FIELD_LIMITS.cie10Query.max, FIELD_LIMITS.cupsQuery.source, FIELD_LIMITS.cupsQuery.max],
    ['ui', 100, 'ui', 100],
  );
});

test('teléfonos celulares y correos respetan los topes de interfaz acordados', () => {
  assert.deepEqual(
    [FIELD_LIMITS.phoneNumber.max, FIELD_LIMITS.phoneNumber.source, FIELD_LIMITS.patientPhone.max, FIELD_LIMITS.email.max, FIELD_LIMITS.email.source],
    [10, 'ui', 10, 254, 'ui'],
  );
  assert.equal(FIELD_LIMITS.patientDocumentNumber.max, 10);
  assert.equal(FIELD_LIMITS.userDocumentNumber.max, 20);
  assert.deepEqual(
    [FIELD_LIMITS.numericSetting.max, FIELD_LIMITS.numericSetting.source],
    [3, 'ui'],
  );
});
