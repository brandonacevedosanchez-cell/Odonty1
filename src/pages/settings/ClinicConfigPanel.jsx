import { useEffect, useMemo, useState } from 'react';
import { Alert, ErrorState, LoadingState, Spinner } from '../../components/Feedback.jsx';
import { FieldError } from '../../components/FormField.jsx';
import UnavailableNotice from '../../components/UnavailableNotice.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { PREVIEW_MODE } from '../../config/preview.js';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import { getMyClinic, updateMyClinic } from '../../modules/clinicas/clinicService.js';
import { getErrorMessage } from '../../utils/errors.js';
import { isUnavailableError } from '../../utils/apiAvailability.js';
import { PERMISSIONS } from '../../utils/permissions.js';
import {
  WORKING_DAYS,
  buildClinicPayload,
  clinicToForm,
  validateClinicConfig,
} from './clinicConfig.js';

/**
 * Formulario reutilizable para las pestañas Agenda y Recordatorios.
 * Solo envía los campos modificados a PATCH /clinics/me.
 */
export default function ClinicConfigPanel({ kind, title, description, fields }) {
  const toast = useToast();
  const { user, can } = usePermissions();
  const canEdit = can(PERMISSIONS.CLINIC_SETTINGS);
  const subscriptionReadOnly = useSubscriptionReadOnly();
  const clinicQuery = useAsync(getMyClinic, {
    enabled: !PREVIEW_MODE && Boolean(user),
    deps: [user?.id],
  });
  const clinic = clinicQuery.data;
  const [values, setValues] = useState(() => clinicToForm(kind, {}));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (clinic && typeof clinic === 'object') setValues(clinicToForm(kind, clinic));
  }, [clinic, kind]);

  const errors = useMemo(() => validateClinicConfig(kind, values), [kind, values]);
  const hasErrors = Object.values(errors).some(Boolean);

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
    setError('');
  }

  function toggleDay(day) {
    setValues((current) => {
      const selected = new Set(current.working_days ?? []);
      if (selected.has(day)) selected.delete(day);
      else selected.add(day);
      return { ...current, working_days: [...selected].sort() };
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canEdit || subscriptionReadOnly || saving || hasErrors || !clinic) return;
    setError('');
    const payload = buildClinicPayload(kind, values, clinic);
    if (Object.keys(payload).length === 0) {
      toast.info('No hay cambios por guardar.');
      return;
    }
    setSaving(true);
    try {
      const updated = await updateMyClinic(payload);
      const next = { ...clinic, ...payload, ...(updated && typeof updated === 'object' ? updated : {}) };
      clinicQuery.setData(next);
      setValues(clinicToForm(kind, next));
      toast.success('Configuración actualizada.');
    } catch (failure) {
      if (isUnavailableError(failure)) {
        setError('');
        clinicQuery.setData(null);
      } else {
        setError(getErrorMessage(failure));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel section" aria-labelledby={`clinic-${kind}-heading`}>
      <div>
        <h2 className="panel__title" id={`clinic-${kind}-heading`}>{title}</h2>
        <p className="module-muted">{description}</p>
      </div>

      {PREVIEW_MODE && <Alert type="info">Esta configuración no está disponible en la vista previa.</Alert>}
      {clinicQuery.loading && <LoadingState message="Cargando configuración…" showSlowNotice={false} />}
      {!clinicQuery.loading && clinicQuery.error && isUnavailableError(clinicQuery.error) && (
        <UnavailableNotice />
      )}
      {!clinicQuery.loading && clinicQuery.error && !isUnavailableError(clinicQuery.error) && (
        <ErrorState
          message={clinicQuery.error}
          onRetry={() => clinicQuery.reload()}
          title="No se pudo cargar la configuración"
        />
      )}

      {!clinicQuery.loading && !clinicQuery.error && clinic && (
        <form onSubmit={handleSubmit} className="form form--spaced" noValidate>
          {error && <Alert type="error">{error}</Alert>}
          {!canEdit && <Alert type="info">Solo un usuario con permiso de configuración puede modificar estos datos.</Alert>}
          {subscriptionReadOnly && canEdit && (
            <Alert type="error">Tu suscripción está en solo lectura. Revisa Configuración.</Alert>
          )}

          <div className="module-form-grid">
            {fields.map((field) => (
              <label className="field" key={field.name}>
                <span className="field__label">{field.label}</span>
                <input
                  className="input"
                  type={field.type === 'number' ? 'text' : field.type ?? 'text'}
                  min={field.type === 'number' ? undefined : field.min}
                  max={field.type === 'number' ? undefined : field.max}
                  step={field.type === 'number' ? undefined : field.step}
                  maxLength={field.maxLength}
                  inputMode={field.type === 'number' ? 'numeric' : undefined}
                  value={values[field.name] ?? ''}
                  onChange={(event) => {
                    const raw = event.target.value;
                    if (field.type !== 'number' || /^\d*$/.test(raw)) update(field.name, raw);
                  }}
                  disabled={!canEdit || subscriptionReadOnly || saving}
                  aria-invalid={errors[field.name] ? 'true' : undefined}
                />
                <FieldError error={errors[field.name]} />
              </label>
            ))}

            {kind === 'agenda' && (
              <fieldset className="field module-form-grid__wide">
                <legend className="field__label">Días de atención</legend>
                <div className="checks checks--days">
                  {WORKING_DAYS.map((day) => (
                    <label className="checks__item" key={day.value}>
                      <input
                        type="checkbox"
                        checked={(values.working_days ?? []).includes(day.value)}
                        onChange={() => toggleDay(day.value)}
                        disabled={!canEdit || subscriptionReadOnly || saving}
                      />
                      <span>{day.label}</span>
                    </label>
                  ))}
                </div>
                <FieldError error={errors.working_days} />
                <p className="field__hint">Lunes a domingo. Se envía como “1,2,3,4,5”.</p>
              </fieldset>
            )}
          </div>

          {canEdit && (
            <div className="form__actions">
              <button type="submit" className="btn btn--primary" disabled={saving || subscriptionReadOnly || hasErrors}>
                {saving ? <Spinner size={16} /> : null}
                {saving ? 'Guardando…' : 'Guardar cambios'}
              </button>
            </div>
          )}
        </form>
      )}
    </section>
  );
}
