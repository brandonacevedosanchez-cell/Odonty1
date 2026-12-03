import test, { afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  createConsent,
  getCurrentPolicy,
  getPatientConsentHistory,
  getPatientConsentStatus,
  listPendingConsents,
  listPolicies,
  publishPolicy,
  revokeConsent,
} from '../src/services/consentsService.js';

const originalFetch = globalThis.fetch;
let calls;

function mockFetch(handler = () => new Response(JSON.stringify({ ok: true }), { status: 200 })) {
  calls = [];
  globalThis.fetch = async (url, init) => {
    const parsed = new URL(url);
    const call = {
      path: parsed.pathname,
      query: parsed.searchParams,
      method: init.method,
      body: init.body ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    return handler(call);
  };
}

beforeEach(() => mockFetch());
afterEach(() => { globalThis.fetch = originalFetch; });

test('consent status, current policy, and patient history use their contract GET routes', async () => {
  await getPatientConsentStatus(25);
  await getCurrentPolicy();
  await getPatientConsentHistory(25);

  assert.deepEqual(calls.map(({ path, method }) => [path, method]), [
    ['/consents/patients/25', 'GET'],
    ['/consents/policies/current', 'GET'],
    ['/consents/patients/25/history', 'GET'],
  ]);
});

test('create and revoke consent use POST with contract bodies', async () => {
  await createConsent({
    patient_id: 31,
    method: 'firma_fisica',
    signer_name: 'Marta Ruiz',
    signer_document: '40111222',
    signer_relationship: 'Madre',
    evidence_url: '',
    notes: 'Firmó en recepción',
    policy_version: 'not sent',
  });
  await revokeConsent(88, 'El paciente lo solicitó');

  assert.equal(calls[0].path, '/consents');
  assert.equal(calls[0].method, 'POST');
  assert.deepEqual(calls[0].body, {
    patient_id: 31,
    method: 'firma_fisica',
    signer_name: 'Marta Ruiz',
    signer_document: '40111222',
    signer_relationship: 'Madre',
    notes: 'Firmó en recepción',
  });
  assert.equal(calls[1].path, '/consents/88/revoke');
  assert.equal(calls[1].method, 'POST');
  assert.deepEqual(calls[1].body, { reason: 'El paciente lo solicitó' });
});

test('pending list uses limit/offset and reads X-Total-Count', async () => {
  mockFetch(() => new Response(JSON.stringify([{ patient_id: 25 }]), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'X-Total-Count': '121' },
  }));
  const result = await listPendingConsents({ limit: 500, offset: 50 });

  assert.equal(calls[0].path, '/consents/pending');
  assert.equal(calls[0].method, 'GET');
  assert.deepEqual(Object.fromEntries(calls[0].query), { limit: '200', offset: '50' });
  assert.deepEqual(result, { data: [{ patient_id: 25 }], total: 121 });
});

test('policy list and publication use contract routes and preserve policy text', async () => {
  await listPolicies();
  await publishPolicy({ version: ' 1.1 ', text: ' Política\ncon formato ' });

  assert.deepEqual(calls.map(({ path, method }) => [path, method]), [
    ['/consents/policies', 'GET'],
    ['/consents/policies', 'POST'],
  ]);
  assert.deepEqual(calls[1].body, { version: '1.1', text: ' Política\ncon formato ' });
});
