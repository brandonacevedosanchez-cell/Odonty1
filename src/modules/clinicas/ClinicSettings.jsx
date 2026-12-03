import { useEffect, useMemo, useState } from 'react';
import { Alert, ErrorState, LoadingState, Spinner } from '../../components/Feedback.jsx';
import { FieldError } from '../../components/FormField.jsx';
import UnavailableNotice from '../../components/UnavailableNotice.jsx';
import { PREVIEW_MODE } from '../../config/preview.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import { isUnavailableError } from '../../utils/apiAvailability.js';
import { getErrorMessage } from '../../utils/errors.js';
import { maxLengthFor } from '../../constants/fieldLimits.js';
import { normalizePhone } from '../../utils/validators.js';
import { PERMISSIONS } from '../../utils/permissions.js';
import {
  CLINIC_PROFILE_FIELDS,
  buildClinicPayload,
  clinicToForm,
  validateClinicProfile,
} from '../../pages/settings/clinicConfig.js';
import { getMyClinic, updateMyClinic, uploadMyClinicLogo } from './clinicService.js';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

export default function ClinicSettings() {
  const toast = useToast();
  const { user, can } = usePermissions();
  const canEdit = can(PERMISSIONS.CLINIC_SETTINGS);
  const subscriptionReadOnly = useSubscriptionReadOnly();
  const clinicQuery = useAsync(getMyClinic, {
    enabled: !PREVIEW_MODE && Boolean(user),
    deps: [user?.id],
  });
  const clinic = clinicQuery.data;
  const [values, setValues] = useState(() => clinicToForm('profile', {}));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [logoError, setLogoError] = useState('');

  useEffect(() => {
    if (clinic && typeof clinic === 'object') setValues(clinicToForm('profile', clinic));
  }, [clinic]);

  const errors = useMemo(() => validateClinicProfile(values, clinic ?? {}), [values, clinic]);
  const hasErrors = Object.values(errors).some(Boolean);
  const unavailable = isUnavailableError(clinicQuery.errorObject);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canEdit || subscriptionReadOnly || saving || hasErrors || !clinic) return;
    const payload = buildClinicPayload('profile', values, clinic);
    if (Object.keys(payload).length === 0) {
      toast.info('No hay cambios por guardar.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const updated = await updateMyClinic(payload);
      const next = { ...clinic, ...payload, ...(updated && typeof updated === 'object' ? updated : {}) };
      clinicQuery.setData(next);
      setValues(clinicToForm('profile', next));
      toast.success('Datos de la clínica actualizados.');
    } catch (failure) {
      if (isUnavailableError(failure)) clinicQuery.setData(null);
      else setError(getErrorMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  async function handleLogo(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !canEdit || subscriptionReadOnly) return;
    setLogoError('');
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      setLogoError('El logo debe ser PNG o JPG.');
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError('El logo no puede superar 2 MB.');
      return;
    }
    setUploading(true);
    try {
      const updated = await uploadMyClinicLogo(file);
      const logoUrl = updated?.logo_url ?? null;
      if (clinic) clinicQuery.setData({ ...clinic, logo_url: logoUrl });
      toast.success('Logo actualizado.');
    } catch (failure) {
      if (isUnavailableError(failure)) setLogoError('Esta función aún no está disponible en este servidor.');
      else setLogoError(getErrorMessage(failure));
    } finally {
      setUploading(false);
    }
  }

  return (
    <section className="panel section" aria-labelledby="clinic-profile-heading">
      <div>
        <h2 className="panel__title" id="clinic-profile-heading">Mi clínica</h2>
        <p className="module-muted">Datos de contacto y habilitación de la sede. El nombre y el NIT no se editan.</p>
      </div>

      {PREVIEW_MODE && <Alert type="info">Los datos de la clínica no están disponibles en la vista previa.</Alert>}
      {clinicQuery.loading && <LoadingState message="Cargando datos de la clínica…" showSlowNotice={false} />}
      {!clinicQuery.loading && unavailable && <UnavailableNotice />}
      {!clinicQuery.loading && clinicQuery.error && !unavailable && (
        <ErrorState message={clinicQuery.error} onRetry={() => clinicQuery.reload()} title="No se pudo cargar la clínica" />
      )}

      {!clinicQuery.loading && !clinicQuery.error && clinic && (
        <>
          <dl className="details clinic-readonly">
            <div className="detail"><dt>Nombre</dt><dd>{clinic.name || '—'}</dd></div>
            <div className="detail"><dt>NIT</dt><dd>{clinic.nit || '—'}</dd></div>
          </dl>

          <div className="clinic-logo-row">
            {clinic.logo_url
              ? <img className="clinic-logo" src={clinic.logo_url} alt="Logo de la clínica" />
              : <span className="clinic-logo clinic-logo--empty">Sin logo</span>}
            {canEdit && (
              <label className="btn btn--secondary btn--sm">
                {uploading ? <Spinner size={15} /> : null}
                {uploading ? 'Subiendo…' : 'Cambiar logo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={handleLogo}
                  disabled={uploading || subscriptionReadOnly}
                  hidden
                />
              </label>
            )}
          </div>
          {logoError && <Alert type="error">{logoError}</Alert>}

          <form onSubmit={handleSubmit} className="form form--spaced" noValidate>
            {error && <Alert type="error">{error}</Alert>}
            {!canEdit && <Alert type="info">Puedes consultar estos datos; solo un usuario con permiso de configuración puede modificarlos.</Alert>}
            {subscriptionReadOnly && canEdit && (
              <Alert type="error">Tu suscripción está en solo lectura. Revisa Configuración.</Alert>
            )}
            <div className="module-form-grid">
              {CLINIC_PROFILE_FIELDS.map((field) => (
                <label className="field" key={field.name}>
                  <span className="field__label">{field.label}</span>
                  <input
                    className="input"
                    type={field.type ?? 'text'}
                    value={values[field.name] ?? ''}
                    maxLength={maxLengthFor(field.limit, clinic?.[field.name])}
                    inputMode={field.inputMode}
                    autoComplete={field.autoComplete}
                    onChange={(event) => {
                      const raw = event.target.value;
                      const value = field.name === 'phone'
                        ? normalizePhone(raw)
                        : field.inputMode === 'numeric'
                          ? raw.replace(/\D/g, '')
                          : raw;
                      setValues((current) => ({ ...current, [field.name]: value }));
                      setError('');
                    }}
                    disabled={!canEdit || subscriptionReadOnly || saving}
                    aria-invalid={errors[field.name] ? 'true' : undefined}
                  />
                  <FieldError error={errors[field.name]} />
                </label>
              ))}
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
        </>
      )}
    </section>
  );
}
