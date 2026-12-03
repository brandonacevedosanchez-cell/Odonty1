import { useState } from 'react';
import { RoleBadge, StatusBadge } from '../../components/Badges.jsx';
import { Alert, Spinner } from '../../components/Feedback.jsx';
import { FieldError } from '../../components/FormField.jsx';
import UnavailableNotice from '../../components/UnavailableNotice.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { FIELD_LIMITS, maxLengthFor } from '../../constants/fieldLimits.js';
import { normalizePersonName, normalizePhone, personNameInputHandlers } from '../../utils/validators.js';
import { useToast } from '../../context/ToastContext.jsx';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import { updateMe } from '../../services/authService.js';
import { getErrorMessage } from '../../utils/errors.js';
import { isUnavailableError } from '../../utils/apiAvailability.js';
import { accountEditDisabled } from '../../utils/settingsReadOnly.js';
import { validateContactPhone, validateFullName } from '../../utils/validators.js';

function Row({ label, children }) {
  return (
    <div className="detail">
      <dt>{label}</dt>
      <dd>{children || '—'}</dd>
    </div>
  );
}

export default function AccountSection() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const subscriptionReadOnly = useSubscriptionReadOnly();
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState({ full_name: '', phone_number: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const [saving, setSaving] = useState(false);

  const actionsDisabled = accountEditDisabled({ subscriptionReadOnly, saving });

  function startEditing() {
    if (subscriptionReadOnly) return;
    setValues({
      full_name: user?.full_name ?? '',
      phone_number: user?.phone_number ?? '',
    });
    setErrors({});
    setFormError('');
    setEditing(true);
  }

  function validate() {
    const next = {};
    const name = validateFullName(values.full_name, user?.full_name);
    const phone = validateContactPhone(values.phone_number, user?.phone_number);
    if (name) next.full_name = name;
    if (phone) next.phone_number = phone;
    return next;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (subscriptionReadOnly || saving) return;
    const nextErrors = validate();
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length > 0) return;

    const payload = {};
    if (values.full_name !== (user?.full_name ?? '')) {
      payload.full_name = normalizePersonName(values.full_name);
    }
    if (values.phone_number.trim() !== String(user?.phone_number ?? '').trim()) {
      payload.phone_number = values.phone_number.trim() || null;
    }
    if (Object.keys(payload).length === 0) {
      setEditing(false);
      return;
    }

    setSaving(true);
    try {
      await updateMe(payload);
      await refreshUser();
      setEditing(false);
      toast.success('Tus datos se actualizaron.');
    } catch (error) {
      if (isUnavailableError(error)) setUnavailable(true);
      else setFormError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  const fullNameInput = personNameInputHandlers((value) => {
    setValues((current) => ({ ...current, full_name: value }));
    setErrors((current) => ({ ...current, full_name: '' }));
  }, { maxLength: maxLengthFor(FIELD_LIMITS.fullName, user?.full_name) });

  return (
    <section className="panel section" aria-labelledby="account-heading">
      <div className="module-section-heading">
        <div>
          <h2 className="panel__title" id="account-heading">Mi cuenta</h2>
          <p className="module-muted">El correo y el documento los cambia el administrador.</p>
        </div>
        {!editing && (
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={startEditing}
            disabled={subscriptionReadOnly}
            title={subscriptionReadOnly ? 'Tu suscripción está en solo lectura. Revisa Configuración.' : undefined}
          >
            Editar
          </button>
        )}
      </div>

      {subscriptionReadOnly && (
        <Alert type="error">Tu suscripción está en solo lectura. Revisa Configuración.</Alert>
      )}
      {unavailable && <UnavailableNotice />}
      {formError && <Alert type="error">{formError}</Alert>}

      {editing ? (
        <form className="form form--spaced" onSubmit={handleSubmit} noValidate>
          <div className="module-form-grid">
            <label className="field module-form-grid__wide">
              <span className="field__label">Nombre completo</span>
              <input
                className="input"
                value={values.full_name}
                maxLength={maxLengthFor(FIELD_LIMITS.fullName, user?.full_name)}
                onChange={fullNameInput.onChange}
                onPaste={fullNameInput.onPaste}
                disabled={saving || subscriptionReadOnly}
                autoComplete="name"
              />
              <FieldError error={errors.full_name} />
            </label>
            <label className="field">
              <span className="field__label">Teléfono</span>
              <input
                className="input"
                type="tel"
                value={values.phone_number}
                maxLength={maxLengthFor(FIELD_LIMITS.phoneNumber, user?.phone_number)}
                inputMode="numeric"
                onChange={(event) => setValues((current) => ({ ...current, phone_number: normalizePhone(event.target.value) }))}
                disabled={saving || subscriptionReadOnly}
                autoComplete="tel"
              />
              <FieldError error={errors.phone_number} />
            </label>
          </div>
          <div className="form__actions">
            <button type="button" className="btn btn--secondary" onClick={() => setEditing(false)} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="btn btn--primary" disabled={actionsDisabled}>
              {saving ? <Spinner size={16} /> : null}
              {saving ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      ) : (
        <dl className="details">
          <Row label="Nombre completo"><span className="person-name">{user?.full_name || '—'}</span></Row>
          <Row label="Correo electrónico">{user?.email}</Row>
          <Row label="Documento">{user?.document_number}</Row>
          <Row label="Teléfono">{user?.phone_number}</Row>
          <Row label="Rol"><RoleBadge role={user?.role_name} /></Row>
          <Row label="Estado de la cuenta"><StatusBadge active={user?.is_active} /></Row>
        </dl>
      )}
    </section>
  );
}
