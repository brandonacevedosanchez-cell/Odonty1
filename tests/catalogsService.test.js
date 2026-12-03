import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { getCie10, getCups, normalizeCupsQuery, searchCie10, searchCups } from '../src/services/catalogsService.js';
import * as tokens from '../src/services/tokenStorage.js';

let calls;

beforeEach(() => {
  calls = [];
  tokens.setTokens({ access_token: 'cups-test-access', refresh_token: 'cups-test-refresh' });
  globalThis.fetch = async (url, init) => {
    const parsedUrl = new URL(url);
    calls.push({
      method: init.method,
      path: parsedUrl.pathname,
      search: parsedUrl.searchParams,
      authorization: init.headers.Authorization,
    });
    const body = parsedUrl.pathname.endsWith('/alerts') ? [] : [];
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
});

test('GET /catalogs/cups envía q, dental_only y limit', async () => {
  await searchCups({ q: '  obturación resina  ', limit: 20 });
  await searchCups({ q: '2321', dentalOnly: false, limit: 500 });

  assert.deepEqual(calls.map(({ method, path }) => `${method} ${path}`), [
    'GET /catalogs/cups',
    'GET /catalogs/cups',
  ]);
  assert.equal(calls[0].search.get('q'), 'obturación resina');
  assert.equal(calls[0].search.get('dental_only'), 'true');
  assert.equal(calls[0].search.get('limit'), '20');
  assert.equal(calls[1].search.get('q'), '2321');
  assert.equal(calls[1].search.get('dental_only'), 'false');
  assert.equal(calls[1].search.get('limit'), '50');
  assert.equal(calls.every((call) => call.authorization === 'Bearer cups-test-access'), true);
});

test('q menor a 2 caracteres no llama al backend y CUPS limita q a 100 caracteres', async () => {
  assert.deepEqual(await searchCups({ q: 'a' }), []);
  assert.equal(calls.length, 0);
  assert.equal(normalizeCupsQuery('x'.repeat(150)).length, 100);
});

test('CUPS y CIE-10 limitan la query enviada al backend a 100 caracteres', async () => {
  const longQuery = 'x'.repeat(150);
  await searchCups({ q: longQuery });
  await searchCie10({ q: longQuery });

  assert.equal(calls[0].search.get('q').length, 100);
  assert.equal(calls[1].search.get('q').length, 100);
});

test('GET /catalogs/cups/{code} codifica el código', async () => {
  await getCups(' 2321 ');
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].path, '/catalogs/cups/2321');
});

test('searchCups propaga y respeta la cancelación de búsquedas obsoletas', async () => {
  const controller = new AbortController();
  let fetchSignal;
  globalThis.fetch = async (_url, init) => {
    fetchSignal = init.signal;
    return new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        const error = new Error('aborted');
        error.name = 'AbortError';
        reject(error);
      }, { once: true });
    });
  };

  const pending = searchCups({ q: 'caries', signal: controller.signal });
  controller.abort();
  await assert.rejects(() => pending, (error) => error.status === 0 && error.code === 'ABORTED');
  assert.equal(fetchSignal.aborted, true);
});

test('GET /catalogs/cie10 envía q, dental_only y limit', async () => {
  await searchCie10({ q: '  caries  ' });
  await searchCie10({ q: 'K02.1', dentalOnly: false, limit: 500 });

  assert.deepEqual(calls.map(({ method, path }) => `${method} ${path}`), [
    'GET /catalogs/cie10',
    'GET /catalogs/cie10',
  ]);
  assert.equal(calls[0].search.get('q'), 'caries');
  assert.equal(calls[0].search.get('dental_only'), 'true');
  assert.equal(calls[0].search.get('limit'), '20');
  assert.equal(calls[1].search.get('q'), 'K02.1');
  assert.equal(calls[1].search.get('dental_only'), 'false');
  assert.equal(calls[1].search.get('limit'), '50');
  assert.equal(calls.every((call) => call.authorization === 'Bearer cups-test-access'), true);
});

test('el buscador CIE-10 no llama al backend con menos de 2 caracteres', async () => {
  assert.deepEqual(await searchCie10({ q: 'a' }), []);
  assert.deepEqual(await searchCie10({ q: '  ' }), []);
  assert.equal(calls.length, 0);
});

test('searchCie10 propaga la señal para cancelar búsquedas obsoletas', async () => {
  const controller = new AbortController();
  let fetchSignal;
  globalThis.fetch = async (_url, init) => {
    fetchSignal = init.signal;
    return new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        const error = new Error('aborted');
        error.name = 'AbortError';
        reject(error);
      }, { once: true });
    });
  };

  const pending = searchCie10({ q: 'caries', signal: controller.signal });
  controller.abort();
  await assert.rejects(() => pending, (error) => error.status === 0 && error.code === 'ABORTED');
  assert.equal(fetchSignal.aborted, true);
});

test('GET /catalogs/cie10/{code} acepta el código con punto', async () => {
  await getCie10('K02.1');
  await getCie10(' K021 ');

  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].path, '/catalogs/cie10/K02.1');
  assert.equal(calls[1].path, '/catalogs/cie10/K021');
});
