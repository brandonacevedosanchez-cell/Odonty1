import test from 'node:test';
import assert from 'node:assert/strict';
import { formatBogotaDateTimeShort, formatDateTime } from '../src/utils/format.js';

test('las notas aclaratorias usan fecha y hora de Bogotá', () => {
  assert.equal(formatBogotaDateTimeShort('2026-11-19T20:30:00Z'), '19/11/2026 15:30');
  assert.equal(formatBogotaDateTimeShort('2026-01-01T05:05:00Z'), '01/01/2026 00:05');
  assert.equal(formatBogotaDateTimeShort(null), '—');
  assert.equal(formatBogotaDateTimeShort('no-es-fecha'), 'no-es-fecha');
});

test('formatDateTime conserva el formato general', () => {
  assert.equal(formatDateTime(null), '—');
  assert.notEqual(formatDateTime('2026-11-19T20:30:00Z'), '—');
});
