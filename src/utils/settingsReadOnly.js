/** Reglas compartidas para bloquear escrituras cuando la suscripción es solo lectura. */

export function accountEditDisabled({ subscriptionReadOnly, saving = false } = {}) {
  return Boolean(subscriptionReadOnly || saving);
}

export function passwordSubmitDisabled({ subscriptionReadOnly, submitting = false } = {}) {
  return Boolean(subscriptionReadOnly || submitting);
}

export function shouldShowPasswordForm({ subscriptionReadOnly, previewMode = false } = {}) {
  return !subscriptionReadOnly && !previewMode;
}
