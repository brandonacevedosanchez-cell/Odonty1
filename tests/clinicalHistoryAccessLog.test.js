import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { listClinicalHistoryAccessLog } from '../src/services/clinicalHistoryService.js';
import { clinicalHistoryAccessActionLabel } from '../src/utils/clinicalHistoryAccessLog.js';
import * as tokens from '../src/services/tokenStorage.js';

let calls;

beforeEach(() => {
  calls = [];
  tokens.setTokens({ access_token: 'access-log-test-access', refresh_token: 'access-log-test-refresh' });
  globalThis.fetch = async (url, init) => {
    const parsedUrl = new URL(url);
    calls.push({ method: init.method, path: parsedUrl.pathname, search: parsedUrl.searchParams });
    return new Response('[]', {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'X-Total-Count': '9' },
    });
  };
});

test('el registro de accesos usa GET /clinical-history/access-log y pagina por X-Total-Count', async () => {
  const result = await listClinicalHistoryAccessLog({
    patientId: 21,
    userId: 8,
    fromDate: '2026-12-01',
    toDate: '2026-12-03',
    limit: 25,
    offset: 50,
  });

  assert.equal(result.total, 9);
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].path, '/clinical-history/access-log');
  assert.deepEqual(Object.fromEntries(calls[0].search), {
    patient_id: '21',
    user_id: '8',
    from_date: '2026-12-01',
    to_date: '2026-12-03',
    limit: '25',
    offset: '50',
  });
});

test('las acciones de acceso clínico tienen etiquetas en español', () => {
  assert.deepEqual(
    [
      'historia.listar',
      'historia.ver_entrada',
      'odontograma.ver',
      'odontograma.historial',
      'alertas.ver',
    ].map(clinicalHistoryAccessActionLabel),
    [
      'Listó la historia',
      'Abrió una consulta',
      'Vio el odontograma',
      'Vio el historial del odontograma',
      'Vio las alertas',
    ],
  );
});
