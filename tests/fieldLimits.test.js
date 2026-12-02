import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_LIMITS, isOverLimit, maxLengthFor } from '../src/constants/fieldLimits.js';

test('un valor UI preexistente supera el tope sin truncarse ni impedir su conservación', () => {
  const savedValue = 'x'.repeat(35);
  const fieldLimit = FIELD_LIMITS.clinicPhone;

  assert.equal(maxLengthFor(fieldLimit, savedValue), savedValue.length);
  assert.equal(isOverLimit(savedValue, fieldLimit, savedValue), false);
  assert.equal(isOverLimit(`${savedValue}x`, fieldLimit, savedValue), true);
});

test('CIE-10 y CUPS tienen tope UI de 100 caracteres', () => {
  assert.deepEqual(
    [FIELD_LIMITS.cie10Query.source, FIELD_LIMITS.cie10Query.max, FIELD_LIMITS.cupsQuery.source, FIELD_LIMITS.cupsQuery.max],
    ['ui', 100, 'ui', 100],
  );
});
