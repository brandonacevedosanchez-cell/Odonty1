import { useMemo, useState } from 'react';
import { Alert, EmptyState, ErrorState, LoadingState, Spinner } from '../../components/Feedback.jsx';
import { FieldError } from '../../components/FormField.jsx';
import UnavailableNotice from '../../components/UnavailableNotice.jsx';
import { PREVIEW_MODE } from '../../config/preview.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import { createPolicy, getCurrentPolicy, listPolicies } from '../../services/consentsService.js';
import { isUnavailableError } from '../../utils/apiAvailability.js';
import { FIELD_LIMITS } from '../../constants/fieldLimits.js';
import { getErrorMessage } from '../../utils/errors.js';
import { validatePolicyText } from '../../utils/validators.js';
import { formatBogotaDateTime } from '../../utils/format.js';
import { PERMISSIONS } from '../../utils/permissions.js';

function validate(values) {
  const errors = {};
  const version = String(values.version ?? '').trim();
  const text = String(values.text ?? '').trim();
  if (!version) errors.version = 'Escribe la versión (por ejemplo, 2026-11).';
  else if (version.length > FIELD_LIMITS.policyVersion.max) {
    errors.version = `Máximo ${FIELD_LIMITS.policyVersion.max} caracteres.`;
  }
  const textError = validatePolicyText(text);
  if (textError) errors.text = textError;
  return errors;
}

export default function PrivacyPolicySection() {
  const toast = useToast();
  const { user, can } = usePermissions();
  const canEdit = can(PERMISSIONS.CLINIC_SETTINGS);
  const subscriptionReadOnly = useSubscriptionReadOnly();
  const currentQuery = useAsync(getCurrentPolicy, { enabled: !PREVIEW_MODE && Boolean(user), deps: [user?.id] });
  const listQuery = useAsync(listPolicies, { enabled: !PREVIEW_MODE && Boolean(user), deps: [user?.id] });
  const [values, setValues] = useState({ version: '', text: '' });
  const [touched, setTouched] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const errors = useMemo(() => validate(values), [values]);
  const hasErrors = Object.values(errors).some(Boolean);
  const unavailable = isUnavailableError(listQuery.errorObject);
  const current = currentQuery.data;
  const policies = Array.isArray(listQuery.data) ? listQuery.data : [];

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canEdit || subscriptionReadOnly || saving || hasErrors) return;
    setSaving(true);
    setError('');
    try {
      await createPolicy(values);
      toast.success('Nueva versión de la política publicada.');
      setValues({ version: '', text: '' });
      currentQuery.reload({ silent: true }).catch(() => {});
      listQuery.reload({ silent: true }).catch(() => {});
    } catch (failure) {
      if (isUnavailableError(failure)) listQuery.setData(null);
      else setError(getErrorMessage(failure));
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

        {PREVIEW_MODE && <Alert type="info">La política de datos no está disponible en la vista previa.</Alert>}
        {currentQuery.loading && <LoadingState message="Cargando política vigente…" showSlowNotice={false} />}
        {!currentQuery.loading && isUnavailableError(currentQuery.errorObject) && <UnavailableNotice />}
        {!currentQuery.loading && currentQuery.error && !isUnavailableError(currentQuery.errorObject) && (
          <Alert type="info">Todavía no hay una política publicada o no se pudo consultar.</Alert>
        )}
        {!PREVIEW_MODE && !currentQuery.loading && !currentQuery.error && !current && (
          <EmptyState icon="file-text" title="Sin política publicada" text="Publica la primera versión para registrar las autorizaciones." />
        )}
        {!currentQuery.loading && !currentQuery.error && current && (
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
        <div>
          <h2 className="panel__title" id="policy-history-heading">Versiones publicadas</h2>
          <p className="module-muted">Cada versión nueva deja a los pacientes con autorización pendiente de actualizar.</p>
        </div>

        {listQuery.loading && <LoadingState message="Cargando versiones…" showSlowNotice={false} />}
        {!listQuery.loading && unavailable && <UnavailableNotice />}
        {!listQuery.loading && listQuery.error && !unavailable && (
          <ErrorState message={listQuery.error} onRetry={() => listQuery.reload()} title="No se pudieron cargar las versiones" />
        )}
        {!PREVIEW_MODE && !listQuery.loading && !listQuery.error && policies.length === 0 && (
          <EmptyState icon="file-text" title="Sin versiones" text="Aún no se ha publicado ninguna política." />
        )}
        {!listQuery.loading && !listQuery.error && policies.length > 0 && (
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

        {canEdit && !unavailable && !PREVIEW_MODE && (
          <form className="form form--spaced section" onSubmit={handleSubmit} noValidate>
            <h3 className="panel__title">Publicar una versión nueva</h3>
            {error && <Alert type="error">{error}</Alert>}
            {subscriptionReadOnly && (
              <Alert type="error">La suscripción está en modo solo lectura; no se puede publicar una política.</Alert>
            )}
            <label className="field">
              <span className="field__label">Versión</span>
              <input
                className="input"
                maxLength={FIELD_LIMITS.policyVersion.max}
                value={values.version}
                onChange={(event) => setValues((current) => ({ ...current, version: event.target.value }))}
                onBlur={() => setTouched((current) => ({ ...current, version: true }))}
                disabled={saving || subscriptionReadOnly}
                placeholder="2026-11"
              />
              <FieldError error={touched.version ? errors.version : ''} />
            </label>
            <label className="field">
              <span className="field__label">Texto de la política</span>
              <textarea
                className="input"
                rows={8}
                value={values.text}
                onChange={(event) => setValues((current) => ({ ...current, text: event.target.value }))}
                onBlur={() => setTouched((current) => ({ ...current, text: true }))}
                disabled={saving || subscriptionReadOnly}
                maxLength={FIELD_LIMITS.policyText.max}
              />
              <p className="field__hint">
                {values.text.length} / {FIELD_LIMITS.policyText.max.toLocaleString('es-CO')} caracteres · mínimo {FIELD_LIMITS.policyText.min}
              </p>
              <FieldError error={touched.text ? errors.text : ''} />
            </label>
            <div className="form__actions">
              <button type="submit" className="btn btn--primary" disabled={saving || subscriptionReadOnly || hasErrors}>
                {saving && <Spinner size={16} />}
                {saving ? 'Publicando…' : 'Publicar versión'}
              </button>
            </div>
          </form>
        )}
      </section>
    </>
  );
}
