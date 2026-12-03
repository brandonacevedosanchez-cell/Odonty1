import test from 'node:test';
import assert from 'node:assert/strict';
import { notificationBellPresentation } from '../src/utils/notificationBell.js';

test('la campanita se oculta ante 403 y no expone el mensaje genérico', () => {
  assert.deepEqual(notificationBellPresentation(true, { status: 403 }), {
    visible: false,
    errorMessage: '',
  });
});

test('otros errores conservan la campanita con aviso de contador', () => {
  assert.deepEqual(notificationBellPresentation(true, { status: 500 }), {
    visible: true,
    errorMessage: 'No se pudo actualizar el contador de notificaciones',
  });
  assert.deepEqual(notificationBellPresentation(false, null), {
    visible: false,
    errorMessage: '',
  });
});
