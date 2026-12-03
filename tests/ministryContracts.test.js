import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { getMyClinic, updateMyClinic } from '../src/modules/clinicas/clinicService.js';
import { createPatient, updatePatient } from '../src/services/patientsService.js';
import { getSubscriptionStatus } from '../src/services/subscriptionsService.js';
import * as tokens from '../src/services/tokenStorage.js';
import { isSubscriptionReadOnly, subscriptionBanner, subscriptionCard } from '../src/utils/subscription.js';

let calls;

beforeEach(() => {
  calls = [];
  tokens.setTokens({ access_token: 'ministry-test-access', refresh_token: 'ministry-test-refresh' });
  globalThis.fetch = async (url, init) => {
    calls.push({
      method: init.method,
      path: new URL(url).pathname,
      body: init.body ? JSON.parse(init.body) : undefined,
      authorization: init.headers.Authorization,
    });
    return new Response(JSON.stringify({ id: 12 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
});

test('POST paciente omite datos ministeriales vacíos y conserva los informados', async () => {
  await createPatient({
    full_name: 'Paciente Prueba',
    email: 'paciente@example.com',
    document_number: '123456',
    phone_number: '3001234567',
    eps_code: '',
    residence_municipality_code: '',
    occupation: '',
    ethnicity: '',
    disability: '',
  });
  assert.deepEqual(calls[0].body, {
    full_name: 'Paciente Prueba',
    email: 'paciente@example.com',
    document_number: '123456',
    phone_number: '3001234567',
  });

  await createPatient({
    full_name: 'Paciente Prueba',
    email: 'paciente@example.com',
    document_number: '123456',
    phone_number: '3001234567',
    eps_code: 'EPS037',
    residence_municipality_code: '05001',
    occupation: 'Odontóloga',
    ethnicity: 'indigena',
    disability: 'ninguna',
  });
  assert.deepEqual({
    eps_code: calls[1].body.eps_code,
    residence_municipality_code: calls[1].body.residence_municipality_code,
    occupation: calls[1].body.occupation,
    ethnicity: calls[1].body.ethnicity,
    disability: calls[1].body.disability,
  }, {
    eps_code: 'EPS037',
    residence_municipality_code: '05001',
    occupation: 'Odontóloga',
    ethnicity: 'indigena',
    disability: 'ninguna',
  });
});

test('PATCH paciente limpia opcionales vaciados y transmite valores válidos', async () => {
  await updatePatient(12, {
    eps_code: '',
    residence_municipality_code: '05001',
    occupation: null,
  });

  assert.equal(calls[0].method, 'PATCH');
  assert.equal(calls[0].path, '/patients/12');
  assert.deepEqual(calls[0].body, {
    eps_code: null,
    residence_municipality_code: '05001',
    occupation: null,
  });
});

test('clínica usa GET/PATCH /clinics/me con credenciales y los campos REPS', async () => {
  await getMyClinic();
  await updateMyClinic({ reps_code: '1234567890', reps_site_number: '01' });

  assert.deepEqual(calls.map(({ method, path }) => `${method} ${path}`), [
    'GET /clinics/me',
    'PATCH /clinics/me',
  ]);
  assert.deepEqual(calls[1].body, { reps_code: '1234567890', reps_site_number: '01' });
  assert.equal(calls.every((call) => Boolean(call.authorization)), true);
});

test('consulta el estado de suscripción y distingue solo lectura', async () => {
  await getSubscriptionStatus();

  assert.equal(calls[0].path, '/subscriptions/me');
  assert.equal(calls[0].method, 'GET');
  assert.equal(isSubscriptionReadOnly({ read_only: true, status: 'activa' }), true);
  assert.equal(isSubscriptionReadOnly({ read_only: false, status: 'solo_lectura' }), true);
  assert.equal(isSubscriptionReadOnly({ read_only: false, status: 'en_gracia' }), false);
  assert.deepEqual(subscriptionBanner({ status: 'en_gracia', grace_days_left: 4 }), {
    tone: 'grace',
    message: 'La suscripción está en periodo de gracia.',
    daysLeft: 4,
  });
  assert.equal(subscriptionBanner({ status: 'activa' }).tone, 'success');

  const card = subscriptionCard({
    plan_name: 'Plan Clínica',
    status: 'por_vencer',
    days_left: 4,
    message: 'Renueva pronto.',
  });
  assert.equal(card.status, 'por_vencer');
  assert.equal(card.tone, 'warning');
  assert.equal(card.planName, 'Plan Clínica');
  assert.equal(card.daysLeft, 4);
  assert.equal(card.message, 'Renueva pronto.');

  assert.equal(subscriptionCard({ status: 'activa', read_only: true }).status, 'solo_lectura');
  assert.equal(subscriptionCard({ status: 'en_gracia', grace_days_left: 3 }).graceDaysLeft, 3);
});
