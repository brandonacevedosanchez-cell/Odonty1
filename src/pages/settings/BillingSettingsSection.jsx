import { useEffect, useMemo, useState } from 'react';
import { Alert, ErrorState, LoadingState, Spinner } from '../../components/Feedback.jsx';
import { FieldError } from '../../components/FormField.jsx';
import UnavailableNotice from '../../components/UnavailableNotice.jsx';
import { PREVIEW_MODE } from '../../config/preview.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import { getBillingSettings, updateBillingSettings } from '../../services/billingService.js';
import { isUnavailableError } from '../../utils/apiAvailability.js';
import { FIELD_LIMITS, isOverLimit, maxLengthFor } from '../../constants/fieldLimits.js';
import { getErrorMessage } from '../../utils/errors.js';
import { PERMISSIONS } from '../../utils/permissions.js';

const FIELDS = [
  { name: 'invoice_prefix', label: 'Prefijo de factura', hint: `Hasta ${FIELD_LIMITS.invoicePrefix.max} letras mayúsculas o dígitos. Por defecto: FAC.`, maxLength: FIELD_LIMITS.invoicePrefix.max },
  { name: 'next_number', label: 'Siguiente número', hint: 'Debe ser mayor que el último número usado.', type: 'number', min: 1, maxLength: FIELD_LIMITS.invoiceSequence.max },
  { name: 'payment_terms_days', label: 'Días de plazo', hint: 'Entre 0 y 365 días.', type: 'number', min: 0, max: 365, maxLength: FIELD_LIMITS.numericSetting.max },
];

function validate(values, original = {}) {
  const errors = {};
  const prefix = String(values.invoice_prefix ?? '').trim();
  const prefixMax = maxLengthFor(FIELD_LIMITS.invoicePrefix, original.invoice_prefix);
  if (isOverLimit(prefix, FIELD_LIMITS.invoicePrefix, original.invoice_prefix)
    || !new RegExp(`^[A-Z0-9]{1,${prefixMax}}$`).test(prefix)) {
    errors.invoice_prefix = `Usa entre 1 y ${FIELD_LIMITS.invoicePrefix.max} letras mayúsculas o dígitos.`;
  }
  const nextNumber = Number(values.next_number);
  if (!Number.isInteger(nextNumber) || nextNumber < 1
    || isOverLimit(values.next_number, FIELD_LIMITS.invoiceSequence, original.next_number)) {
    errors.next_number = `Ingresa un número entero entre 1 y ${FIELD_LIMITS.invoiceSequence.max} dígitos.`;
  }
  const days = Number(values.payment_terms_days);
  if (!Number.isInteger(days) || days < 0 || days > 365) errors.payment_terms_days = 'Ingresa un número entero entre 0 y 365.';
  if (isOverLimit(values.footer_text, FIELD_LIMITS.invoiceFooter, original.footer_text)) {
    errors.footer_text = `El pie de la factura debe tener máximo ${FIELD_LIMITS.invoiceFooter.max} caracteres.`;
  }
  return errors;
}
export default function BillingSettingsSection() {
  const toast = useToast();
  const { user, can } = usePermissions();
  const canEdit = can(PERMISSIONS.BILLING_SETTINGS);
  const subscriptionReadOnly = useSubscriptionReadOnly();
  const query = useAsync(getBillingSettings, { enabled: !PREVIEW_MODE && Boolean(user), deps: [user?.id] });
  const settings = query.data;
  const [values, setValues] = useState({ invoice_prefix: '', next_number: 1, payment_terms_days: 0, footer_text: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!settings || typeof settings !== 'object') return;
    setValues({
      invoice_prefix: settings.invoice_prefix ?? '',
      next_number: settings.next_number ?? 1,
      payment_terms_days: settings.payment_terms_days ?? 0,
      footer_text: settings.footer_text ?? '',
    });
  }, [settings]);

  const errors = useMemo(() => validate(values, settings ?? {}), [values, settings]);
  const hasErrors = Object.values(errors).some(Boolean);
  const unavailable = isUnavailableError(query.errorObject);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canEdit || subscriptionReadOnly || saving || hasErrors || !settings) return;
    const payload = {};
    const prefix = values.invoice_prefix.trim().toUpperCase();
    if (prefix !== String(settings.invoice_prefix ?? '')) payload.invoice_prefix = prefix;
    if (Number(values.next_number) !== Number(settings.next_number ?? 0)) payload.next_number = Number(values.next_number);
    if (Number(values.payment_terms_days) !== Number(settings.payment_terms_days ?? 0)) {
      payload.payment_terms_days = Number(values.payment_terms_days);
    }
    if (values.footer_text.trim() !== String(settings.footer_text ?? '').trim()) {
      payload.footer_text = values.footer_text.trim();
    }
    if (Object.keys(payload).length === 0) {
      toast.info('No hay cambios por guardar.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const updated = await updateBillingSettings(payload);
      const next = { ...settings, ...payload, ...(updated && typeof updated === 'object' ? updated : {}) };
      query.setData(next);
      toast.success('Configuración de facturación actualizada.');
    } catch (failure) {
      if (isUnavailableError(failure)) query.setData(null);
      else setError(getErrorMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel section" aria-labelledby="billing-settings-heading">
      <div>
        <h2 className="panel__title" id="billing-settings-heading">Facturación</h2>
        <p className="module-muted">Prefijo, numeración, plazo y pie de las facturas internas de la clínica.</p>
      </div>

      {PREVIEW_MODE && <Alert type="info">La configuración de facturación no está disponible en la vista previa.</Alert>}
      {query.loading && <LoadingState message="Cargando configuración de facturación…" showSlowNotice={false} />}
      {!query.loading && unavailable && <UnavailableNotice />}
      {!query.loading && query.error && !unavailable && (
        <ErrorState message={query.error} onRetry={() => query.reload()} title="No se pudo cargar la configuración" />
      )}

      {!query.loading && !query.error && settings && (
        <form className="form form--spaced" onSubmit={handleSubmit} noValidate>
          {error && <Alert type="error">{error}</Alert>}
          {!canEdit && <Alert type="info">Solo un usuario con permiso de facturación puede modificar estos valores.</Alert>}
          {subscriptionReadOnly && canEdit && (
            <Alert type="error">Tu suscripción está en solo lectura. Revisa Configuración.</Alert>
          )}
          <div className="module-form-grid">
            {FIELDS.map((field) => (
              <label className="field" key={field.name}>
                <span className="field__label">{field.label}</span>
                <input
                  className="input"
                  type={field.type === 'number' ? 'text' : field.type ?? 'text'}
                  maxLength={field.maxLength
                    ? maxLengthFor({ max: field.maxLength }, settings?.[field.name])
                    : undefined}
                  inputMode={field.type === 'number' ? 'numeric' : undefined}
                  value={values[field.name]}
                  onChange={(event) => {
                    const raw = event.target.value;
                    if (field.type === 'number' && !/^\d*$/.test(raw)) return;
                    const value = field.name === 'invoice_prefix'
                      ? raw.toUpperCase()
                      : raw;
                    setValues((current) => ({ ...current, [field.name]: value }));
                    setError('');
                  }}
                  disabled={!canEdit || subscriptionReadOnly || saving}
                  aria-invalid={errors[field.name] ? 'true' : undefined}
                />
                <p className="field__hint">{field.hint}</p>
                <FieldError error={errors[field.name]} />
              </label>
            ))}
            <label className="field module-form-grid__wide">
              <span className="field__label">Pie de la factura</span>
              <textarea
                className="input"
                rows={3}
                maxLength={maxLengthFor(FIELD_LIMITS.invoiceFooter, settings.footer_text)}
                value={values.footer_text}
                onChange={(event) => setValues((current) => ({ ...current, footer_text: event.target.value }))}
                disabled={!canEdit || subscriptionReadOnly || saving}
              />
              <p className="field__hint">{values.footer_text.length} de {FIELD_LIMITS.invoiceFooter.max} caracteres.</p>
              <FieldError error={errors.footer_text} />
            </label>
          </div>
          {canEdit && (
            <div className="form__actions">
              <button type="submit" className="btn btn--primary" disabled={saving || subscriptionReadOnly || hasErrors}>
                {saving && <Spinner size={16} />}
                {saving ? 'Guardando…' : 'Guardar cambios'}
              </button>
            </div>
          )}
        </form>
      )}
    </section>
  );
}
