import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FEATURE_UNAVAILABLE_MESSAGE,
  isUnavailableError,
  unavailableOr,
} from '../src/utils/apiAvailability.js';

test('404, 405 y 501 se reconocen como funciones aún no desplegadas', () => {
  assert.equal(isUnavailableError({ status: 404 }), true);
  assert.equal(isUnavailableError({ status: 405 }), true);
  assert.equal(isUnavailableError({ status: 501 }), true);
  assert.equal(isUnavailableError({ status: 500 }), false);
  assert.equal(isUnavailableError({ status: 401 }), false);
  assert.equal(isUnavailableError(null), false);
});

test('unavailableOr solo reemplaza el mensaje cuando la ruta no existe', () => {
  assert.equal(unavailableOr({ status: 404 }, 'otro mensaje'), FEATURE_UNAVAILABLE_MESSAGE);
  assert.equal(unavailableOr({ status: 400 }, 'otro mensaje'), 'otro mensaje');
  assert.equal(unavailableOr(null), '');
});
