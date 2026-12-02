import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMfaEnableResult } from '../src/utils/mfaEnable.js';

const CODES = Object.freeze([
  'AAAAA-11111',
  'BBBBB-22222',
  'CCCCC-33333',
  'DDDDD-44444',
  'EEEEE-55555',
  'FFFFF-66666',
  'GGGGG-77777',
  'HHHHH-88888',
]);

test('muestra los códigos antes del refresh y los conserva si refreshUser falla', async () => {
  const order = [];
  let shownCodes = null;

  const result = await applyMfaEnableResult({
    result: { backup_codes: CODES },
    refreshUser: async () => {
      order.push('refresh');
      throw new Error('sin conexión');
    },
    onCodes: (codes) => {
      order.push('codes');
      shownCodes = codes;
    },
    onRefreshError: () => order.push('refresh-error'),
  });

  assert.deepEqual(order, ['codes', 'refresh', 'refresh-error']);
  assert.deepEqual(shownCodes, CODES);
  assert.deepEqual(result, CODES);
});

test('sin códigos usa el aviso del backend y no llama onCodes', async () => {
  let notified = null;
  let codesCalled = false;

  await applyMfaEnableResult({
    result: { detail: 'MFA activado.' },
    refreshUser: async () => {},
    onCodes: () => { codesCalled = true; },
    onNoCodes: (value) => { notified = value; },
  });

  assert.equal(codesCalled, false);
  assert.deepEqual(notified, { detail: 'MFA activado.' });
});

test('un fallo al recargar el contador no afecta a los códigos ya mostrados', async () => {
  let shownCodes = null;

  await applyMfaEnableResult({
    result: { backup_codes: CODES },
    refreshUser: async () => {},
    reloadBackupStatus: async () => { throw new Error('contador no disponible'); },
    onCodes: (codes) => { shownCodes = codes; },
  });

  assert.deepEqual(shownCodes, CODES);
});
