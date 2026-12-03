import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Alert, ErrorState, LoadingState, Spinner } from '../../components/Feedback.jsx';
import { FieldError } from '../../components/FormField.jsx';
import { FIELD_LIMITS, maxLengthFor } from '../../constants/fieldLimits.js';
import {
  normalizeAlphanumericDocument,
  personNameInputHandlers,
} from '../../utils/validators.js';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import {
  createConsent,
  getCurrentPolicy,
  revokeConsent,
} from '../../services/consentsService.js';
import {
  buildCreateConsentBody,
  CONSENT_ACCEPTANCE_ERROR,
  CONSENT_METHODS,
  consentConfirmationReducer,
  consentConfirmationText,
  getConfirmedConsentAction,
  requestIfAllowed,
  validateConsentDraft,
  validateRevokeReason,
} from '../../utils/consents.js';
import { getErrorMessage, getFieldErrors, getFormErrorMessage } from '../../utils/errors.js';
import { PERMISSIONS } from '../../utils/permissions.js';

const EMPTY_VALUES = {
  method: '',
  signer_name: '',
  signer_document: '',
  signer_relationship: '',
  evidence_url: '',
  notes: '',
  reason: '',
};

export default function ConsentDialog({
  open,
  patient,
  mode = 'register',
  onClose,
  onSuccess,
  onRefresh,
  canSkip = false,
}) {
  const { can } = usePermissions();
  const canManage = can(PERMISSIONS.CONSENTS_MANAGE);
  const canView = can(PERMISSIONS.PATIENTS_VIEW);
  const subscriptionReadOnly = useSubscriptionReadOnly();
  const [values, setValues] = useState(EMPTY_VALUES);
  const [confirmationAccepted, dispatchConfirmation] = useReducer(consentConfirmationReducer, false);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmationError, setConfirmationError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const modalRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const savingRef = useRef(saving);
  onCloseRef.current = onClose;
  savingRef.current = saving;
  const policyQuery = useAsync(
    () => requestIfAllowed(canView, getCurrentPolicy),
    {
      enabled: open && mode === 'register' && canView,
      deps: [open, mode, canView, patient?.id],
    },
  );
  const errors = useMemo(
    () => mode === 'register' ? validateConsentDraft(patient, values) : {},
    [mode, patient, values],
  );
  const policy = policyQuery.data;
  const policyMissing = mode === 'register' && !policyQuery.loading && !policyQuery.error && !policy;
  const blocked = !canManage || (mode === 'register' && !canView) || subscriptionReadOnly;

  useEffect(() => {
    if (!open) return;
    setValues({
      ...EMPTY_VALUES,
      signer_name: patient?.guardian_full_name ?? '',
      signer_document: patient?.guardian_document_number ?? '',
      signer_relationship: patient?.guardian_relationship ?? '',
    });
    dispatchConfirmation({ type: 'reset' });
    setTouched(false);
    setSaving(false);
    setError('');
    setConfirmationError('');
    setFieldErrors({});
  }, [
    open,
    mode,
    patient?.id,
    patient?.guardian_full_name,
    patient?.guardian_document_number,
    patient?.guardian_relationship,
  ]);

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    modalRef.current?.querySelector('select, input, textarea, button:not([disabled])')?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !savingRef.current) onCloseRef.current?.();
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus?.();
    };
  }, [open]);

  if (!open || !patient) return null;

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: '' }));
    setError('');
  }

  const signerNameInput = personNameInputHandlers(
    (value) => update('signer_name', value),
    { maxLength: maxLengthFor(FIELD_LIMITS.signerName, patient?.guardian_full_name) },
  );
  const signerRelationshipInput = personNameInputHandlers(
    (value) => update('signer_relationship', value),
    {
      lettersOnly: true,
      maxLength: maxLengthFor(FIELD_LIMITS.signerRelationship, patient?.guardian_relationship),
    },
  );

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving || blocked) return;
    setTouched(true);
    setError('');
    setConfirmationError('');
    setFieldErrors({});

    if (mode === 'register' && (policyQuery.loading || policyQuery.error || !policy)) return;
    const createConsentAction = mode === 'register'
      ? getConfirmedConsentAction(
          confirmationAccepted,
          () => createConsent(buildCreateConsentBody(patient, values)),
        )
      : null;
    if (mode === 'register' && !createConsentAction) {
      setConfirmationError(CONSENT_ACCEPTANCE_ERROR);
      return;
    }

    const validationErrors = mode === 'register'
      ? validateConsentDraft(patient, values)
      : { reason: validateRevokeReason(values.reason) };
    if (Object.values(validationErrors).some(Boolean)) return;
    if (mode === 'revoke' && patient.consent?.id == null) {
      setError('No se encontró el identificador de la autorización vigente.');
      return;
    }

    setSaving(true);
    try {
      if (mode === 'register') {
        await createConsentAction();
      } else {
        await revokeConsent(patient.consent?.id, values.reason);
      }
      onSuccess?.();
    } catch (failure) {
      const fieldErrorsFromApi = getFieldErrors(failure);
      setFieldErrors(fieldErrorsFromApi);
      const isConflict = failure?.status === 409;
      const isAlreadyRevoked = mode === 'revoke' && failure?.status === 400;
      if (isConflict || isAlreadyRevoked) onRefresh?.();
      setError(
        Object.keys(fieldErrorsFromApi).length
          ? ''
          : getFormErrorMessage(failure) || getErrorMessage(failure),
      );
    } finally {
      setSaving(false);
    }
  }

  const title = mode === 'register' ? 'Registrar autorización' : 'Retirar autorización';
  const confirmLabel = mode === 'register' ? 'Registrar autorización' : 'Retirar autorización';

  return (
    <div
      className="modal-backdrop consent-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && !saving && onClose?.()}
    >
      <section ref={modalRef} className="modal consent-modal" role="dialog" aria-modal="true" aria-labelledby="consent-modal-title">
        <div className="modal__head">
          <h2 className="modal__title" id="consent-modal-title">{title}</h2>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onClose} disabled={saving} aria-label="Cerrar">
            Cerrar
          </button>
        </div>
        <p className="module-muted consent-modal__patient">
          {patient.full_name || patient.patient_name || `Paciente ${patient.id}`}
        </p>

        <form className="form" onSubmit={handleSubmit} noValidate>
          {error && <Alert type="error">{error}</Alert>}
          {subscriptionReadOnly && (
            <Alert type="warning">Tu suscripción está en solo lectura; esta acción está deshabilitada.</Alert>
          )}
          {!canManage && <Alert type="error">No tienes permiso para gestionar autorizaciones.</Alert>}
          {!canView && mode === 'register' && (
            <Alert type="error">No tienes permiso para consultar la política vigente.</Alert>
          )}
          {errors.patient_status && <Alert type="error">{errors.patient_status}</Alert>}
          {errors.patient_id && <Alert type="error">{errors.patient_id}</Alert>}

          {mode === 'register' ? (
            <>
              {policyQuery.loading && <LoadingState message="Cargando política vigente…" showSlowNotice={false} />}
              {!policyQuery.loading && policyQuery.error && (
                <ErrorState
                  message={policyQuery.error}
                  onRetry={() => policyQuery.reload()}
                  title="No se pudo cargar la política vigente"
                />
              )}
              {policyMissing && <Alert type="error">No hay una política vigente disponible para registrar la autorización.</Alert>}
              {policy && (
                <section className="consent-policy">
                  <p className="module-muted">Versión {policy.version}</p>
                  <div className="policy-current__text consent-policy__text">{policy.text}</div>
                </section>
              )}

              <div className="consent-confirmation-field">
                <label className="consent-confirmation">
                  <input
                    type="checkbox"
                    checked={confirmationAccepted}
                    onChange={(event) => {
                      dispatchConfirmation({ type: 'set', confirmed: event.target.checked });
                      setConfirmationError('');
                    }}
                    disabled={
                      saving
                      || !canManage
                      || subscriptionReadOnly
                      || policyQuery.loading
                      || Boolean(policyQuery.error)
                      || !policy
                    }
                    aria-invalid={Boolean(confirmationError)}
                    aria-describedby={confirmationError ? 'consent-confirmation-error' : undefined}
                  />
                  <span>
                    {consentConfirmationText(patient, policy)}
                  </span>
                </label>
                {confirmationError && (
                  <p className="field__error" id="consent-confirmation-error" role="alert">
                    {confirmationError}
                  </p>
                )}
              </div>

              <label className="field">
                <span className="field__label">Método de autorización</span>
                <select
                  className="input"
                  value={values.method}
                  onChange={(event) => update('method', event.target.value)}
                  disabled={saving || !canManage || subscriptionReadOnly}
                  required
                >
                  <option value="">Selecciona un método</option>
                  {CONSENT_METHODS.map((method) => (
                    <option key={method.value} value={method.value}>{method.label}</option>
                  ))}
                </select>
                {touched && <FieldError error={errors.method || fieldErrors.method} />}
              </label>

              {patient.is_minor && (
                <div className="module-form-grid">
                  <label className="field">
                    <span className="field__label">Nombre del acudiente</span>
                    <input
                      className="input"
                      value={values.signer_name}
                      maxLength={maxLengthFor(FIELD_LIMITS.signerName, patient?.guardian_full_name)}
                      onChange={signerNameInput.onChange}
                      onPaste={signerNameInput.onPaste}
                      disabled={saving || !canManage || subscriptionReadOnly}
                    />
                    {touched && <FieldError error={errors.signer_name || fieldErrors.signer_name} />}
                  </label>
                  <label className="field">
                    <span className="field__label">Documento del acudiente</span>
                    <input
                      className="input"
                      value={values.signer_document}
                      maxLength={FIELD_LIMITS.signerDocument.max}
                      onChange={(event) => update('signer_document', normalizeAlphanumericDocument(event.target.value, FIELD_LIMITS.signerDocument))}
                      disabled={saving || !canManage || subscriptionReadOnly}
                    />
                    {touched && <FieldError error={errors.signer_document || fieldErrors.signer_document} />}
                  </label>
                  <label className="field module-form-grid__wide">
                    <span className="field__label">Parentesco</span>
                    <input
                      className="input"
                      value={values.signer_relationship}
                      maxLength={maxLengthFor(FIELD_LIMITS.signerRelationship, patient?.guardian_relationship)}
                      onChange={signerRelationshipInput.onChange}
                      onPaste={signerRelationshipInput.onPaste}
                      disabled={saving || !canManage || subscriptionReadOnly}
                    />
                    {touched && <FieldError error={errors.signer_relationship || fieldErrors.signer_relationship} />}
                  </label>
                </div>
              )}

              <label className="field">
                <span className="field__label">Enlace al documento firmado (opcional)</span>
                <input
                  className="input"
                  type="url"
                  value={values.evidence_url}
                  maxLength={FIELD_LIMITS.evidenceUrl.max}
                  onChange={(event) => update('evidence_url', event.target.value)}
                  disabled={saving || !canManage || subscriptionReadOnly}
                  placeholder="https://…"
                />
                {touched && <FieldError error={errors.evidence_url || fieldErrors.evidence_url} />}
              </label>

              <label className="field">
                <span className="field__label">Notas (opcional)</span>
                <textarea
                  className="input module-textarea"
                  value={values.notes}
                  maxLength={FIELD_LIMITS.consentNotes.max}
                  onChange={(event) => update('notes', event.target.value)}
                  disabled={saving || !canManage || subscriptionReadOnly}
                  rows={3}
                />
                <span className="field__hint">{values.notes.length} / {FIELD_LIMITS.consentNotes.max}</span>
                {touched && <FieldError error={errors.notes || fieldErrors.notes} />}
              </label>
            </>
          ) : (
            <>
              <label className="field">
                <span className="field__label">Motivo para retirar la autorización</span>
                <textarea
                  className="input module-textarea"
                  value={values.reason}
                  maxLength={FIELD_LIMITS.revokeReason.max}
                  onChange={(event) => update('reason', event.target.value)}
                  disabled={saving || !canManage || subscriptionReadOnly}
                  rows={4}
                />
                <span className="field__hint">
                  {values.reason.length} / {FIELD_LIMITS.revokeReason.max} caracteres · mínimo {FIELD_LIMITS.revokeReason.min}
                </span>
                {touched && <FieldError error={validateRevokeReason(values.reason) || fieldErrors.reason} />}
              </label>
              <Alert type="warning">La historia clínica no se borra.</Alert>
            </>
          )}

          {(fieldErrors.signer_name || fieldErrors.signer_document || fieldErrors.signer_relationship
            || fieldErrors.evidence_url || fieldErrors.notes || fieldErrors.method) && (
            <Alert type="error">Revisa los campos marcados.</Alert>
          )}

          <div className="modal__actions">
            <button type="button" className="btn btn--secondary" onClick={onClose} disabled={saving}>
              {canSkip ? 'Hacerlo después' : 'Cancelar'}
            </button>
            {subscriptionReadOnly && (
              <span className="consent-card__readonly">Solo lectura: acción deshabilitada.</span>
            )}
            <button
              type="submit"
              className="btn btn--primary"
              disabled={
                saving
                || blocked
                || (mode === 'register' && (policyQuery.loading || policyQuery.error || !policy))
                || (mode === 'register' && !confirmationAccepted)
                || Object.values(mode === 'register' ? errors : { reason: validateRevokeReason(values.reason) }).some(Boolean)
              }
            >
              {saving && <Spinner size={16} />}
              {saving ? 'Guardando…' : confirmLabel}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
