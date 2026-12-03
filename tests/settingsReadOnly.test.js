import test from 'node:test';
import assert from 'node:assert/strict';
import {
  accountEditDisabled,
  passwordSubmitDisabled,
  shouldShowPasswordForm,
} from '../src/utils/settingsReadOnly.js';

test('Mi cuenta deshabilita Editar y Guardar con suscripción en solo lectura', () => {
  assert.equal(accountEditDisabled({ subscriptionReadOnly: true }), true);
  assert.equal(accountEditDisabled({ subscriptionReadOnly: true, saving: false }), true);
  assert.equal(accountEditDisabled({ subscriptionReadOnly: false }), false);
  assert.equal(accountEditDisabled({ subscriptionReadOnly: false, saving: true }), true);
});

test('el cambio de contraseña deshabilita el envío con suscripción en solo lectura', () => {
  assert.equal(passwordSubmitDisabled({ subscriptionReadOnly: true }), true);
  assert.equal(passwordSubmitDisabled({ subscriptionReadOnly: false }), false);
  assert.equal(passwordSubmitDisabled({ subscriptionReadOnly: false, submitting: true }), true);
});

test('Seguridad oculta el formulario de contraseña en solo lectura o vista previa', () => {
  assert.equal(shouldShowPasswordForm({ subscriptionReadOnly: true }), false);
  assert.equal(shouldShowPasswordForm({ subscriptionReadOnly: false, previewMode: true }), false);
  assert.equal(shouldShowPasswordForm({ subscriptionReadOnly: false, previewMode: false }), true);
});
