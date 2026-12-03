import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createControl, listControls, updateControl } from '../src/services/controlsService.js';
import * as tokens from '../src/services/tokenStorage.js';

let calls;

beforeEach(() => {
  calls = [];
  tokens.setTokens({ access_token: 'controls-test-access', refresh_token: 'controls-test-refresh' });
  globalThis.fetch = async (url, init) => {
    const parsedUrl = new URL(url);
    calls.push({
      method: init.method,
      path: parsedUrl.pathname,
      search: parsedUrl.searchParams,
      body: init.body ? JSON.parse(init.body) : undefined,
    });
    return new Response('[]', {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'X-Total-Count': '13' },
    });
  };
});

test('GET /controls aplica filtros, paginación y lee X-Total-Count', async () => {
  const result = await listControls({
    patientId: 25,
    status: 'pendiente',
    fromDate: '2026-12-01',
    toDate: '2026-12-31',
    limit: 20,
    offset: 40,
  });

  assert.equal(result.total, 13);
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].path, '/controls');
  assert.deepEqual(Object.fromEntries(calls[0].search), {
    patient_id: '25',
    status: 'pendiente',
    from_date: '2026-12-01',
    to_date: '2026-12-31',
    limit: '20',
    offset: '40',
  });
});

test('POST /controls aplica el motivo por defecto y PATCH /controls/{id} actualiza estado y cita', async () => {
  await createControl({ patient_id: 25, due_date: '2026-12-10', reason: '' });
  await updateControl(81, {
    due_date: '2026-12-15',
    reason: 'Control de seguimiento',
    status: 'agendado',
    appointment_id: 110,
  });
  await updateControl(81, {
    due_date: '2026-12-15',
    reason: 'Control de seguimiento',
    status: 'cancelado',
  });

  assert.deepEqual(calls.map(({ method, path }) => `${method} ${path}`), [
    'POST /controls',
    'PATCH /controls/81',
    'PATCH /controls/81',
  ]);
  assert.deepEqual(calls[0].body, {
    patient_id: 25,
    due_date: '2026-12-10',
    reason: 'Control',
  });
  assert.deepEqual(calls[1].body, {
    due_date: '2026-12-15',
    reason: 'Control de seguimiento',
    status: 'agendado',
    appointment_id: 110,
  });
  assert.equal(calls[2].body.appointment_id, null);
});
