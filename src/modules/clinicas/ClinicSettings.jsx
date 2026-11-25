import { useEffect, useMemo, useState } from 'react';
import { Alert, ErrorState, LoadingState, Spinner } from '../../components/Feedback.jsx';
import { FieldError } from '../../components/FormField.jsx';
import { usePermissions } from '../../hooks/usePermissions.js';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import { getMyClinic, updateMyClinic } from './clinicService.js';
import { getErrorMessage } from '../../utils/errors.js';
import { PERMISSIONS } from '../../utils/permissions.js';
import { validateClinicRepsFields } from '../../utils/ministryFields.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { PREVIEW_MODE } from '../../config/preview.js';

const EMPTY = { reps_code: '', reps_site_number: '' };
const FIELDS = [
  ['reps_code', 'Código REPS'],
  ['reps_site_number', 'Número de sede'],
];

export default function ClinicSettings() {
  const toast = useToast();
  const { can, user } = usePermissions();
  const canEdit = can(PERMISSIONS.CLINIC_SETTINGS);
  const subscriptionReadOnly = useSubscriptionReadOnly();
  const clinicQuery = useAsync(getMyClinic, { enabled: !PREVIEW_MODE && Boolean(user), deps: [user?.id] });
  const clinic = clinicQuery.data;
  const [values, setValues] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!clinic || typeof clinic !== 'object') return;
    setValues({
      reps_code: clinic.reps_code ?? '',
      reps_site_number: clinic.reps_site_number ?? '',
    });
  }, [clinic]);

  const errors = useMemo(() => validateClinicRepsFields(values), [values]);
  const hasErrors = Object.values(errors).some(Boolean);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canEdit || subscriptionReadOnly || saving || hasErrors || !clinic) return;
    setError('');
    const changes = {};
    for (const [field] of FIELDS) {
      const current = String(values[field] ?? '').trim();
      const original = String(clinic[field] ?? '').trim();
      if (current !== original) changes[field] = current || null;
    }
    if (Object.keys(changes).length === 0) {
      toast.info('No hay cambios por guardar.');
      return;
    }

    setSaving(true);
    try {
      const updated = await updateMyClinic(changes);
      const nextClinic = {
        ...clinic,
        ...changes,
        ...(updated && typeof updated === 'object' ? updated : {}),
      };
      clinicQuery.setData(nextClinic);
      setValues({
        reps_code: nextClinic.reps_code ?? '',
        reps_site_number: nextClinic.reps_site_number ?? '',
      });
      toast.success('Datos de habilitación actualizados.');
    } catch (failure) {
      setError(getErrorMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel section" aria-labelledby="clinic-reps-heading">
      <div>
        <h2 className="panel__title" id="clinic-reps-heading">Habilitación (REPS)</h2>
        <p className="module-muted">Datos de inscripción de la sede en el registro de prestadores.</p>
      </div>
      {PREVIEW_MODE && (
        <Alert type="info">Los datos REPS no están disponibles en la vista previa.</Alert>
      )}
      {clinicQuery.loading && <LoadingState message="Cargando datos de la clínica…" showSlowNotice={false} />}
      {!clinicQuery.loading && clinicQuery.error && (
        <ErrorState message={clinicQuery.error} onRetry={() => clinicQuery.reload()} title="No se pudo cargar la clínica" />
      )}
      {!clinicQuery.loading && !clinicQuery.error && clinic && (
        <form onSubmit={handleSubmit} className="form form--spaced">
          {error && <Alert type="error">{error}</Alert>}
          {!canEdit && (
            <Alert type="info">Puedes consultar estos datos; solo un usuario con permiso de configuración puede modificarlos.</Alert>
          )}
          {subscriptionReadOnly && canEdit && (
            <Alert type="error">La suscripción está en modo solo lectura; no se pueden guardar cambios.</Alert>
          )}
          <div className="module-form-grid">
            {FIELDS.map(([field, label]) => (
              <label className="field" key={field}>
                <span className="field__label">{label}</span>
                <input
                  className="input"
                  value={values[field]}
                  onChange={(event) => {
                    const value = event.target.value.replace(/\D/g, '').slice(0, field === 'reps_code' ? 12 : 2);
                    setValues((current) => ({ ...current, [field]: value }));
                    setError('');
                  }}
                  disabled={!canEdit || subscriptionReadOnly || saving}
                  inputMode="numeric"
                  maxLength={field === 'reps_code' ? 12 : 2}
                  aria-invalid={errors[field] ? 'true' : undefined}
                />
                <FieldError error={errors[field]} />
              </label>
            ))}
          </div>
          {canEdit && (
            <div className="form__actions">
              <button type="submit" className="btn btn--primary" disabled={saving || subscriptionReadOnly || hasErrors}>
                {saving ? <Spinner size={16} /> : null}
                {saving ? 'Guardando…' : 'Guardar REPS'}
              </button>
            </div>
          )}
        </form>
      )}
    </section>
  );
}
