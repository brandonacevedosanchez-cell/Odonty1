import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { request, requestBlob, setAuthHandlers, SUBSCRIPTION_READ_ONLY } from '../src/services/apiClient.js';
import * as tokens from '../src/services/tokenStorage.js';

let calls;
let expired;
let pwRequired;
let subscription;

const json = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status });

function mockFetch(handler) {
  calls = [];
  globalThis.fetch = async (url, init) => {
    const path = new URL(url).pathname;
    const entry = {
      path,
      method: init?.method ?? 'GET',
      auth: init?.headers?.Authorization,
      csrf: init?.headers?.['X-CSRF-Token'],
      credentials: init?.credentials,
      body: init?.body ? JSON.parse(init.body) : undefined,
    };
    calls.push(entry);
    return handler(entry);
  };
}

function setCookie(value) {
  globalThis.document = { cookie: value };
}

beforeEach(() => {
  tokens.clearTokens();
  expired = 0;
  pwRequired = 0;
  subscription = 0;
  setAuthHandlers({
    onSessionExpired: () => { expired += 1; },
    onPasswordChangeRequired: () => { pwRequired += 1; },
    onSubscriptionReadOnly: () => { subscription += 1; },
  });
});

afterEach(() => {
  delete globalThis.document;
});

test('401 → renueva una vez sin body (cookie), guarda el par rotado y reintenta', async () => {
  tokens.setTokens({ access_token: 'old-access', refresh_token: 'rt-1' });
  mockFetch((c) => {
    if (c.path === '/auth/refresh') return json(200, { access_token: 'new-access', refresh_token: 'rt-2', token_type: 'bearer' });
    return c.auth === 'Bearer new-access' ? json(200, [{ id: 1 }]) : json(401, { detail: 'Token vencido' });
  });
  const data = await request('/users');
  assert.deepEqual(data, [{ id: 1 }]);
  assert.equal(tokens.getAccessToken(), 'new-access');
  assert.equal(tokens.getRefreshToken(), 'rt-2'); // el refresh anterior fue sustituido
  const refreshCalls = calls.filter((c) => c.path === '/auth/refresh');
  assert.equal(refreshCalls.length, 1);
  assert.equal(refreshCalls[0].body, undefined); // contrato 19-nov: el refresh usa la cookie
  assert.equal(expired, 0);
});

test('solicitudes simultáneas con token vencido comparten UNA sola renovación', async () => {
  tokens.setTokens({ access_token: 'old-access', refresh_token: 'rt-1' });
  mockFetch(async (c) => {
    if (c.path === '/auth/refresh') {
      await new Promise((r) => setTimeout(r, 30));
      return json(200, { access_token: 'new-access', refresh_token: 'rt-2' });
    }
    return c.auth === 'Bearer new-access' ? json(200, { ok: c.path }) : json(401, { detail: 'vencido' });
  });
  const results = await Promise.all([request('/users'), request('/users/audit-log?limit=100'), request('/auth/me')]);
  assert.equal(results.length, 3);
  assert.equal(calls.filter((c) => c.path === '/auth/refresh').length, 1);
  assert.equal(tokens.getRefreshToken(), 'rt-2');
});

test('sesión solo por cookies: sin Bearer, renueva sin body y reintenta una vez', async () => {
  mockFetch((c) => {
    if (c.path === '/auth/refresh') return json(204); // el backend renueva la cookie, sin tokens en el body
    return calls.filter((call) => call.path === '/users').length === 1
      ? json(401, { detail: 'Cookie vencida' })
      : json(200, [{ id: 2 }]);
  });

  const data = await request('/users');

  assert.deepEqual(data, [{ id: 2 }]);
  assert.equal(calls.filter((c) => c.path === '/auth/refresh').length, 1);
  assert.equal(calls.filter((c) => c.path === '/users').length, 2);
  assert.equal(calls.every((c) => c.auth === undefined), true);
  assert.equal(tokens.getAccessToken(), null);
  assert.equal(expired, 0);
});

test('compatibilidad Bearer: si el refresh sin body falla, reintenta con el refresh token local', async () => {
  tokens.setTokens({ access_token: 'old-access', refresh_token: 'rt-1' });
  mockFetch((c) => {
    if (c.path === '/auth/refresh') {
      return c.body?.refresh_token === 'rt-1'
        ? json(200, { access_token: 'legacy-access', refresh_token: 'rt-2' })
        : json(422, { detail: 'refresh_token requerido' });
    }
    return c.auth === 'Bearer legacy-access' ? json(200, { ok: true }) : json(401, { detail: 'vencido' });
  });

  const data = await request('/users');

  assert.deepEqual(data, { ok: true });
  const refreshCalls = calls.filter((c) => c.path === '/auth/refresh');
  assert.equal(refreshCalls.length, 2);
  assert.equal(refreshCalls[0].body, undefined);
  assert.deepEqual(refreshCalls[1].body, { refresh_token: 'rt-1' });
  assert.equal(tokens.getRefreshToken(), 'rt-2');
  assert.equal(expired, 0);
});

test('si el refresh falla con 401 se limpia la sesión y no hay bucle', async () => {
  tokens.setTokens({ access_token: 'old', refresh_token: 'rt-1' });
  mockFetch((c) => (c.path === '/auth/refresh' ? json(401, { detail: 'Refresh invalido' }) : json(401, { detail: 'vencido' })));
  await assert.rejects(() => request('/users'), (e) => e.status === 401);
  assert.equal(tokens.getAccessToken(), null);
  assert.equal(tokens.getRefreshToken(), null);
  assert.equal(expired, 1);
  // cookie-first + respaldo Bearer: máximo dos intentos de renovación
  assert.equal(calls.filter((c) => c.path === '/auth/refresh').length, 2);
});

test('si el reintento vuelve a dar 401 se cierra la sesión (máximo un reintento)', async () => {
  tokens.setTokens({ access_token: 'old', refresh_token: 'rt-1' });
  mockFetch((c) => (c.path === '/auth/refresh' ? json(200, { access_token: 'n', refresh_token: 'rt-2' }) : json(401, { detail: 'no' })));
  await assert.rejects(() => request('/users'), (e) => e.status === 401);
  assert.equal(calls.filter((c) => c.path === '/users').length, 2);
  assert.equal(expired, 1);
});

test('error de red al renovar NO cierra la sesión', async () => {
  tokens.setTokens({ access_token: 'old', refresh_token: 'rt-1' });
  globalThis.fetch = async (url) => {
    if (new URL(url).pathname === '/auth/refresh') throw new TypeError('network down');
    return json(401, { detail: 'vencido' });
  };
  await assert.rejects(() => request('/users'), (e) => e.status === 0);
  assert.equal(tokens.getRefreshToken(), 'rt-1');
  assert.equal(expired, 0);
});

test('403 PASSWORD_CHANGE_REQUIRED avisa globalmente (detail es objeto)', async () => {
  tokens.setTokens({ access_token: 'a', refresh_token: 'r' });
  mockFetch(() => json(403, { detail: { code: 'PASSWORD_CHANGE_REQUIRED', message: 'Debes cambiar tu contraseña' } }));
  await assert.rejects(() => request('/users'), (e) => e.code === 'PASSWORD_CHANGE_REQUIRED');
  assert.equal(pwRequired, 1);
  assert.equal(tokens.getAccessToken(), 'a'); // la sesión se conserva
});

test('402 SUBSCRIPTION_READ_ONLY se detecta centralmente con su mensaje', async () => {
  tokens.setTokens({ access_token: 'a', refresh_token: 'r' });
  mockFetch(() => json(402, {
    detail: { code: SUBSCRIPTION_READ_ONLY, message: 'La suscripción de la clínica venció.' },
  }));
  await assert.rejects(
    () => request('/patients', { method: 'POST', body: { full_name: 'Ana' } }),
    (e) => e.status === 402 && e.code === SUBSCRIPTION_READ_ONLY && /venció/.test(e.message),
  );
  assert.equal(subscription, 1);
});

test('todas las peticiones envían credentials: include y CSRF en escrituras', async () => {
  setCookie('odonty_csrf=csrf-token-123; odonty_otra=1');
  tokens.setTokens({ access_token: 'a', refresh_token: 'r' });
  mockFetch(() => json(200, { ok: true }));

  await request('/patients');
  await request('/patients', { method: 'POST', body: { full_name: 'Ana' } });
  await request('/patients/1', { method: 'PATCH', body: { full_name: 'Ana' } });
  await request('/patients/1', { method: 'DELETE' });

  assert.equal(calls.every((c) => c.credentials === 'include'), true);
  assert.equal(calls[0].csrf, undefined); // GET no lleva CSRF
  assert.equal(calls[1].csrf, 'csrf-token-123');
  assert.equal(calls[2].csrf, 'csrf-token-123');
  assert.equal(calls[3].csrf, 'csrf-token-123');
});

test('envía multipart/form-data sin fijar Content-Type manualmente', async () => {
  const formData = new FormData();
  formData.append('clinic_name', 'Clínica Odonty');
  tokens.clearTokens();
  let init;
  globalThis.fetch = async (_url, requestInit) => {
    init = requestInit;
    return json(201, { detail: 'Registro recibido.' });
  };

  const result = await request('/clinics/register', { method: 'POST', body: formData, auth: false });

  assert.equal(result.detail, 'Registro recibido.');
  assert.equal(init.body, formData);
  assert.equal(init.headers['Content-Type'], undefined);
});

test('204 devuelve null y las rutas públicas no llevan Bearer', async () => {
  tokens.setTokens({ access_token: 'a', refresh_token: 'r' });
  mockFetch(() => json(204));
  const out = await request('/auth/logout', { method: 'POST', body: { refresh_token: 'r' }, auth: false });
  assert.equal(out, null);
  assert.equal(calls[0].auth, undefined);
});

test('envía Authorization: Bearer en rutas protegidas', async () => {
  tokens.setTokens({ access_token: 'tok', refresh_token: 'r' });
  mockFetch(() => json(200, []));
  await request('/users');
  assert.equal(calls[0].auth, 'Bearer tok');
});

test('en modo cookies no guarda tokens ni envía Bearer', async () => {
  tokens.setTokens({ access_token: 'stale', refresh_token: 'stale' });
  tokens.storeLoginTokens(
    { access_token: 'nuevo', refresh_token: 'nuevo' },
    { enabled: false },
  );
  assert.equal(tokens.getAccessToken(), null);
  assert.equal(tokens.getRefreshToken(), null);

  mockFetch(() => json(200, []));
  await request('/users');
  assert.equal(calls[0].auth, undefined);
});

test('una señal AbortSignal cancela la petición en curso', async () => {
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

  const pending = request('/catalogs/cie10?q=caries', { signal: controller.signal });
  controller.abort();
  await assert.rejects(() => pending, (error) => error.status === 0 && error.code === 'ABORTED');
  assert.equal(fetchSignal.aborted, true);
});

test('requestBlob devuelve el PDF sin perder credenciales ni manejarlo como JSON', async () => {
  tokens.setTokens({ access_token: 'pdf-access', refresh_token: 'pdf-refresh' });
  let init;
  globalThis.fetch = async (_url, requestInit) => {
    init = requestInit;
    return new Response(new Uint8Array([37, 80, 68, 70]), {
      status: 200,
      headers: { 'Content-Type': 'application/pdf' },
    });
  };

  const blob = await requestBlob('/clinical-history/patients/21/pdf');

  assert.equal(blob instanceof Blob, true);
  assert.equal(blob.type, 'application/pdf');
  assert.equal(blob.size, 4);
  assert.equal(init.credentials, 'include');
  assert.equal(init.headers.Authorization, 'Bearer pdf-access');
});

test('requestBlob conserva el manejo JSON de errores HTTP', async () => {
  tokens.setTokens({ access_token: 'pdf-access', refresh_token: 'pdf-refresh' });
  mockFetch(() => json(404, { detail: 'No hay historia clínica para este paciente.' }));

  await assert.rejects(
    () => requestBlob('/clinical-history/patients/21/pdf'),
    (error) => error.status === 404 && error.message === 'No hay historia clínica para este paciente.',
  );
});

test('requestBlob emite el manejador global ante SUBSCRIPTION_READ_ONLY', async () => {
  tokens.setTokens({ access_token: 'pdf-access', refresh_token: 'pdf-refresh' });
  mockFetch(() => json(402, {
    detail: { code: SUBSCRIPTION_READ_ONLY, message: 'Solo lectura.' },
  }));

  await assert.rejects(
    () => requestBlob('/clinical-history/patients/21/pdf'),
    (error) => error.status === 402 && error.code === SUBSCRIPTION_READ_ONLY,
  );
  assert.equal(subscription, 1);
});
