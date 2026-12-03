import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { getUserPermissions, listPermissions, updateUserPermissions } from '../src/services/userPermissionsService.js';

let calls = [];

beforeEach(() => {
  calls = [];
  globalThis.fetch = async (url, init) => {
    const parsedUrl = new URL(url);
    calls.push({
      method: init.method,
      path: parsedUrl.pathname,
      body: init.body ? JSON.parse(init.body) : undefined,
    });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
});

test('permission catalog and user overrides use the contract routes and methods', async () => {
  await listPermissions();
  await getUserPermissions(8);
  await updateUserPermissions(8, {
    granted: ['patients.create'],
    revoked: ['appointments.view'],
  });

  assert.deepEqual(calls, [
    { method: 'GET', path: '/permissions', body: undefined },
    { method: 'GET', path: '/users/8/permissions', body: undefined },
    {
      method: 'PUT',
      path: '/users/8/permissions',
      body: { granted: ['patients.create'], revoked: ['appointments.view'] },
    },
  ]);
});
