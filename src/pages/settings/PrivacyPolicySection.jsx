import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, EmptyState, ErrorState, LoadingState, Spinner } from '../../components/Feedback.jsx';
import { FieldError } from '../../components/FormField.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { FIELD_LIMITS } from '../../constants/fieldLimits.js';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import { listPolicies, getCurrentPolicy, publishPolicy } from '../../services/consentsService.js';
import { formatBogotaDateTime } from '../../utils/format.js';
import { getErrorMessage, getFieldErrors, getFormErrorMessage } from '../../utils/errors.js';
import { PERMISSIONS } from '../../utils/permissions.js';
import { requestIfAllowed, validatePolicyDraft } from '../../utils/consents.js';

const EMPTY_VALUES = { version: '', text: '' };

export default function PrivacyPolicySection() {
  const toast = useToast();
  const { can } = usePermissions();
  const canEdit = can(PERMISSIONS.CLINIC_SETTINGS);
  const canView = can(PERMISSIONS.PATIENTS_VIEW);
  const subscriptionReadOnly = useSubscriptionReadOnly();
  const currentQuery = useAsync(
    () => requestIfAllowed(canView, getCurrentPolicy),
    { enabled: canView },
  );
  const listQuery = useAsync(
    () => requestIfAllowed(canEdit, listPolicies),
    { enabled: canEdit },
  );
  const [publishOpen, setPublishOpen] = useState(false);
  const [values, setValues] = useState(EMPTY_VALUES);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const modalRef = useRef(null);
  const closeRef = useRef(closeModal);
  const savingRef = useRef(saving);
  closeRef.current = closeModal;
  savingRef.current = saving;
  const errors = useMemo(() => validatePolicyDraft(values), [values]);
  const current = currentQuery.data;
  const policies = Array.isArray(listQuery.data) ? listQuery.data : [];
  const hasErrors = Object.values(errors).some(Boolean);

  useEffect(() => {
    if (!publishOpen) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    modalRef.current?.querySelector('input, textarea, button:not([disabled])')?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !savingRef.current) closeRef.current?.();
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus?.();
    };
  }, [publishOpen]);

  function closeModal() {
    if (saving) return;
    setPublishOpen(false);
    setValues(EMPTY_VALUES);
    setTouched(false);
    setError('');
    setFieldErrors({});
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canEdit || subscriptionReadOnly || saving) return;
    setTouched(true);
    setError('');
    setFieldErrors({});
    if (hasErrors) return;

    setSaving(true);
    try {
      await publishPolicy(values);
      toast.success('Nueva versión de la política publicada.');
      setPublishOpen(false);
      setValues(EMPTY_VALUES);
      setTouched(false);
      setFieldErrors({});
      await listQuery.reload({ silent: true });
      if (canView) await currentQuery.reload({ silent: true });
    } catch (failure) {
      const fieldErrorsFromApi = getFieldErrors(failure);
      setFieldErrors(fieldErrorsFromApi);
      setError(
        Object.keys(fieldErrorsFromApi).length
          ? ''
          : getFormErrorMessage(failure) || getErrorMessage(failure),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <section className="panel section" aria-labelledby="policy-current-heading">
        <div>
          <h2 className="panel__title" id="policy-current-heading">Política de datos vigente</h2>
          <p className="module-muted">Autorización de tratamiento de datos personales (Ley 1581 de 2012).</p>
        </div>

        {!canView && <Alert type="warning">Se requiere permiso patients.view para consultar el texto vigente.</Alert>}
        {canView && currentQuery.loading && <LoadingState message="Cargando política vigente…" showSlowNotice={false} />}
        {canView && !currentQuery.loading && currentQuery.error && (
          <ErrorState
            message={currentQuery.error}
            onRetry={() => currentQuery.reload()}
            title="No se pudo cargar la política vigente"
          />
        )}
        {canView && !currentQuery.loading && !currentQuery.error && !current && (
          <EmptyState icon="file-text" title="Sin política publicada" text="El backend no devolvió una política vigente." />
        )}
        {canView && !currentQuery.loading && !currentQuery.error && current && (
          <article className="policy-current">
            <p className="module-muted">
              Versión <strong>{current.version}</strong>
              {current.created_at ? ` · Publicada el ${formatBogotaDateTime(current.created_at)}` : ''}
            </p>
            <div className="policy-current__text">{current.text}</div>
          </article>
        )}
      </section>

      <section className="panel section" aria-labelledby="policy-history-heading">
        <div className="module-section-heading">
          <div>
            <h2 className="panel__title" id="policy-history-heading">Versiones publicadas</h2>
            <p className="module-muted">Las políticas anteriores se conservan para el historial de autorizaciones.</p>
          </div>
          {canEdit && (
            <div className="consent-card__actions">
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => { setPublishOpen(true); setError(''); setFieldErrors({}); }}
                disabled={subscriptionReadOnly}
              >
                Publicar nueva versión
              </button>
              {subscriptionReadOnly && (
                <span className="consent-card__readonly">Suscripción en solo lectura: publicación deshabilitada.</span>
              )}
            </div>
          )}
        </div>

        {!canEdit && <Alert type="warning">Se requiere permiso clinic.settings para consultar las versiones.</Alert>}
        {canEdit && listQuery.loading && <LoadingState message="Cargando versiones…" showSlowNotice={false} />}
        {canEdit && !listQuery.loading && listQuery.error && (
          <ErrorState
            message={listQuery.error}
            onRetry={() => listQuery.reload()}
            title="No se pudieron cargar las versiones"
          />
        )}
        {canEdit && !listQuery.loading && !listQuery.error && policies.length === 0 && (
          <EmptyState icon="file-text" title="Sin versiones" text="El backend no devolvió versiones de política." />
        )}
        {canEdit && !listQuery.loading && !listQuery.error && policies.length > 0 && (
          <div className="table-wrap">
            <table className="table table--responsive">
              <thead>
                <tr>
                  <th scope="col">Versión</th>
                  <th scope="col">Publicada</th>
                  <th scope="col">Vigente</th>
                </tr>
              </thead>
              <tbody>
                {policies.map((policy) => (
                  <tr key={policy.id ?? policy.version}>
                    <td data-label="Versión">{policy.version}</td>
                    <td data-label="Publicada">{formatBogotaDateTime(policy.created_at)}</td>
                    <td data-label="Vigente">
                      <span className={`badge ${policy.is_current ? 'badge--success' : 'badge--neutral'}`}>
                        {policy.is_current ? 'Sí' : 'No'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {publishOpen && (
        <div
          className="modal-backdrop consent-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => event.target === event.currentTarget && closeModal()}
        >
          <section ref={modalRef} className="modal consent-modal" role="dialog" aria-modal="true" aria-labelledby="publish-policy-title">
            <div className="modal__head">
              <h2 className="modal__title" id="publish-policy-title">Publicar nueva versión</h2>
              <button type="button" className="btn btn--ghost btn--sm" onClick={closeModal} disabled={saving} aria-label="Cerrar">
                Cerrar
              </button>
            </div>
            <form className="form" onSubmit={handleSubmit} noValidate>
              {error && <Alert type="error">{error}</Alert>}
              {subscriptionReadOnly && (
                <Alert type="warning">Tu suscripción está en solo lectura; la publicación está deshabilitada.</Alert>
              )}
              <label className="field">
                <span className="field__label">Versión</span>
                <input
                  className="input"
                  value={values.version}
                  maxLength={FIELD_LIMITS.policyVersion.max}
                  onChange={(event) => setValues((currentValues) => ({ ...currentValues, version: event.target.value }))}
                  onBlur={() => setTouched(true)}
                  disabled={saving || subscriptionReadOnly}
                  required
                />
                <span className="field__hint">{values.version.length} / {FIELD_LIMITS.policyVersion.max}</span>
                {touched && <FieldError error={errors.version || fieldErrors.version} />}
              </label>
              <label className="field">
                <span className="field__label">Texto de la política</span>
                <textarea
                  className="input module-textarea"
                  rows={9}
                  value={values.text}
                  maxLength={FIELD_LIMITS.policyText.max}
                  onChange={(event) => setValues((currentValues) => ({ ...currentValues, text: event.target.value }))}
                  onBlur={() => setTouched(true)}
                  disabled={saving || subscriptionReadOnly}
                  required
                />
                <span className="field__hint">
                  {values.text.length} / {FIELD_LIMITS.policyText.max.toLocaleString('es-CO')} caracteres · mínimo {FIELD_LIMITS.policyText.min}
                </span>
                {touched && <FieldError error={errors.text || fieldErrors.text} />}
              </label>
              <Alert type="warning">Los pacientes que aceptaron la versión anterior quedarán marcados para actualizar.</Alert>
              <div className="modal__actions">
                <button type="button" className="btn btn--secondary" onClick={closeModal} disabled={saving}>Cancelar</button>
                <button type="submit" className="btn btn--primary" disabled={saving || subscriptionReadOnly || hasErrors}>
                  {saving && <Spinner size={16} />}
                  {saving ? 'Publicando…' : 'Publicar versión'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
