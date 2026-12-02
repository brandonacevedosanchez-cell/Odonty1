import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  getUnreadNotificationCount,
  markAllNotificationsRead,
} from '../src/services/notificationsService.js';
import * as tokens from '../src/services/tokenStorage.js';

let calls;

beforeEach(() => {
  calls = [];
  tokens.setTokens({ access_token: 'notifications-test-access', refresh_token: 'notifications-test-refresh' });
  globalThis.fetch = async (url, init) => {
    const parsedUrl = new URL(url);
    calls.push({ method: init.method, path: parsedUrl.pathname });
    return new Response(JSON.stringify(init.method === 'GET' ? { unread: 3 } : { updated: 2 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
});

test('el contador usa GET /notifications/unread-count del contrato', async () => {
  const result = await getUnreadNotificationCount();

  assert.deepEqual(result, { unread: 3 });
  assert.deepEqual(calls, [{ method: 'GET', path: '/notifications/unread-count' }]);
});

test('marcar todas usa PATCH /notifications/read-all', async () => {
  const result = await markAllNotificationsRead();

  assert.deepEqual(result, { updated: 2 });
  assert.deepEqual(calls, [{ method: 'PATCH', path: '/notifications/read-all' }]);
});
