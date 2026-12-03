import { useEffect, useState } from 'react';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { TextField } from '../../components/FormField.jsx';
import {
  normalizePersonNameForSubmit,
  personNameInputHandlers,
  validateEmail,
  validateFullName,
} from '../../utils/validators.js';
import { FIELD_LIMITS, maxLengthFor } from '../../constants/fieldLimits.js';
import { normalizePhone, validateContactPhone } from '../../utils/validators.js';
import { validateProfessionalRegistry } from '../../utils/ministryFields.js';

const EMPTY = { full_name: '', email: '', phone_number: '', professional_registry: '' };

export default function EditUserDialog({ target, loading, error, fieldErrors = {}, readOnly = false, onConfirm, onCancel }) {
  const [values, setValues] = useState(EMPTY);
  const [touched, setTouched] = useState({});
  const [dismissedErrors, setDismissedErrors] = useState({});

  useEffect(() => {
    setValues({
      full_name: target?.full_name ?? '',
      email: target?.email ?? '',
      phone_number: target?.phone_number ?? '',
      professional_registry: target?.professional_registry ?? '',
    });
    setTouched({});
    setDismissedErrors({});
  }, [target?.id, target?.full_name, target?.email, target?.phone_number, target?.professional_registry]);

  if (!target) return null;

  const errors = {
    full_name: values.full_name.trim() ? validateFullName(values.full_name, target.full_name) : '',
    email: values.email.trim() ? validateEmail(values.email, FIELD_LIMITS.email, target.email) : '',
    phone_number: validateContactPhone(values.phone_number, target.phone_number),
    professional_registry: target.role_name === 'odontologo'
      ? validateProfessionalRegistry(values.professional_registry)
      : '',
  };
  const showError = (field) => (
    (!dismissedErrors[field] && fieldErrors[field]) || (touched[field] || touched.all ? errors[field] : '')
  );
  const hasErrors = Object.values(errors).some(Boolean);

  function submit() {
    setTouched({ all: true });
    if (hasErrors) return;
    onConfirm({
      full_name: normalizePersonNameForSubmit(values.full_name, target.full_name),
      email: values.email.trim(),
      phone_number: values.phone_number.trim(),
      professional_registry: target.role_name === 'odontologo'
        ? values.professional_registry.trim()
        : undefined,
    });
  }

  const fullNameInput = personNameInputHandlers((value) => {
    setDismissedErrors((current) => ({ ...current, full_name: true }));
    setValues((current) => ({ ...current, full_name: value }));
  }, { maxLength: maxLengthFor(FIELD_LIMITS.fullName, target.full_name) });

  return (
    <ConfirmDialog
      open
      title="Editar trabajador"
      confirmLabel="Guardar cambios"
      loading={loading}
      confirmDisabled={hasErrors || readOnly}
      error={error}
      onCancel={onCancel}
      onConfirm={submit}
    >
      <p>
        Actualiza los datos de <strong className="person-name">{target.full_name}</strong>. El rol y el estado se gestionan por separado.
      </p>
      <TextField
        label="Nombre completo"
        value={values.full_name}
        onChange={fullNameInput.onChange}
        onPaste={fullNameInput.onPaste}
        onBlur={() => setTouched((t) => ({ ...t, full_name: true }))}
        error={showError('full_name')}
        disabled={loading}
        autoComplete="off"
        maxLength={maxLengthFor(FIELD_LIMITS.fullName, target.full_name)}
      />
      <TextField
        label="Correo electrónico"
        type="email"
        value={values.email}
        onChange={(event) => {
          setDismissedErrors((current) => ({ ...current, email: true }));
          setValues((v) => ({ ...v, email: event.target.value }));
        }}
        onBlur={() => setTouched((t) => ({ ...t, email: true }))}
        error={showError('email')}
        disabled={loading}
        autoComplete="off"
        maxLength={maxLengthFor(FIELD_LIMITS.email, target.email)}
      />
      <TextField
        label="Teléfono"
        value={values.phone_number}
        onChange={(event) => {
          setDismissedErrors((current) => ({ ...current, phone_number: true }));
          setValues((v) => ({ ...v, phone_number: normalizePhone(event.target.value) }));
        }}
        onBlur={() => setTouched((t) => ({ ...t, phone_number: true }))}
        inputMode="numeric"
        disabled={loading}
        autoComplete="tel"
        maxLength={maxLengthFor(FIELD_LIMITS.phoneNumber, target.phone_number)}
      />
      {target.role_name === 'odontologo' && (
        <TextField
          label="Registro profesional (ReTHUS)"
          value={values.professional_registry}
          onChange={(event) => {
            setDismissedErrors((current) => ({ ...current, professional_registry: true }));
            setValues((current) => ({ ...current, professional_registry: event.target.value }));
          }}
          onBlur={() => setTouched((current) => ({ ...current, professional_registry: true }))}
          error={showError('professional_registry')}
          disabled={loading}
          autoComplete="off"
          maxLength={FIELD_LIMITS.professionalRegistry.max}
        />
      )}
    </ConfirmDialog>
  );
}
