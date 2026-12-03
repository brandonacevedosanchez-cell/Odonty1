import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, Spinner } from '../../components/Feedback.jsx';
import { SelectField, TextField } from '../../components/FormField.jsx';
import Icon from '../../components/Icon.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { usePermissions } from '../../hooks/usePermissions.js';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import { SLOW_SERVER_MESSAGE, useSlowLoading } from '../../hooks/useSlowLoading.js';
import { createUser } from '../../services/usersService.js';
import { FIELD_LIMITS } from '../../constants/fieldLimits.js';
import { ApiError, getErrorMessage } from '../../utils/errors.js';
import { roleLabel } from '../../utils/permissions.js';
import { validateProfessionalRegistry } from '../../utils/ministryFields.js';
import { PREVIEW_MODE } from '../../config/preview.js';
import {
  hasErrors,
  validateEmail,
  validateDocument,
  validatePhone,
  validateFullName,
  validateRole,
  normalizeAlphanumericDocument,
  normalizePersonName,
  normalizePhone,
  personNameInputHandlers,
} from '../../utils/validators.js';

const EMPTY = {
  full_name: '',
  email: '',
  document_number: '',
  phone_number: '',
  role: '',
  professional_registry: '',
};

export default function CreateUserPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const { assignableRoles } = usePermissions();
  const subscriptionReadOnly = useSubscriptionReadOnly();
  const [values, setValues] = useState(EMPTY);
  const [touched, setTouched] = useState({});
  const [serverErrors, setServerErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const slow = useSlowLoading(submitting);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const errors = {
    full_name: validateFullName(values.full_name),
    email: validateEmail(values.email),
    document_number: validateDocument(values.document_number),
    phone_number: validatePhone(values.phone_number),
    role: validateRole(values.role, assignableRoles),
    professional_registry: values.role === 'odontologo'
      ? validateProfessionalRegistry(values.professional_registry)
      : '',
  };
  const showError = (field) => serverErrors[field] || (touched[field] || touched.all ? errors[field] : '');

  if (PREVIEW_MODE) {
    return (
      <>
        <PageHeader title="Crear trabajador" description="Vista previa del formulario de registro." />
        <section className="panel panel--narrow">
          <Alert type="info">
            El formulario está disponible solo para visualización. La creación de usuarios requiere conexión con el servidor.
          </Alert>
          <Link to="/usuarios" className="btn btn--secondary">
            <Icon name="arrow-left" size={16} /> Volver al listado
          </Link>
        </section>
      </>
    );
  }

  const update = (field) => (event) => {
    const rawValue = event.target.value;
    const value = field === 'document_number'
      ? normalizeAlphanumericDocument(rawValue, FIELD_LIMITS.userDocumentNumber)
      : field === 'phone_number'
        ? normalizePhone(rawValue)
        : rawValue;
    setValues((current) => ({
      ...current,
      [field]: value,
      ...(field === 'role' && value !== 'odontologo' ? { professional_registry: '' } : {}),
    }));
    setServerErrors((current) => ({ ...current, [field]: '' }));
  };
  const fullNameInput = personNameInputHandlers((value) => {
    setValues((current) => ({ ...current, full_name: value }));
    setServerErrors((current) => ({ ...current, full_name: '' }));
  }, { maxLength: FIELD_LIMITS.fullName.max });
  const blur = (field) => () => setTouched((current) => ({ ...current, [field]: true }));

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting || subscriptionReadOnly) return;
    setTouched({ all: true });
    setFormError('');
    if (hasErrors(errors)) return;

    setSubmitting(true);
    try {
      await createUser({
        full_name: normalizePersonName(values.full_name),
        email: values.email.trim(),
        document_number: values.document_number.trim(),
        phone_number: values.phone_number.trim(),
        role: values.role,
        professional_registry: values.role === 'odontologo'
          ? values.professional_registry.trim() || undefined
          : undefined,
      });
      toast.success('Trabajador creado. Debe revisar su correo para obtener la contraseña temporal.');
      // Al volver al listado se consulta de nuevo GET /users, por lo que aparece actualizado.
      navigate('/usuarios');
    } catch (error) {
      if (!mounted.current) return;
      if (error instanceof ApiError && error.status === 422) {
        setServerErrors(error.fieldErrors);
        if (Object.keys(error.fieldErrors).length === 0) setFormError(error.message);
      } else {
        // 409 duplicado, 403 (p. ej. admin creando admin), 5xx, red...
        setFormError(getErrorMessage(error));
      }
    } finally {
      if (mounted.current) setSubmitting(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Crear trabajador"
        description="Registra a un nuevo trabajador de la clínica."
        actions={
          <Link to="/usuarios" className="btn btn--secondary">
            <Icon name="arrow-left" size={16} /> Volver al listado
          </Link>
        }
      />

      <section className="panel panel--narrow">
        <Alert type="info">
          No se solicita contraseña: el sistema genera una temporal y la envía por correo al trabajador. Deberá cambiarla en su
          primer ingreso.
        </Alert>

        <form onSubmit={handleSubmit} noValidate className="form form--spaced">
          {formError && <Alert type="error">{formError}</Alert>}

          <TextField
            label="Nombre completo"
            value={values.full_name}
            onChange={fullNameInput.onChange}
            onPaste={fullNameInput.onPaste}
            onBlur={blur('full_name')}
            error={showError('full_name')}
            autoComplete="off"
            maxLength={FIELD_LIMITS.fullName.max}
            disabled={submitting}
          />
          <TextField
            label="Correo electrónico"
            type="email"
            value={values.email}
            onChange={update('email')}
            onBlur={blur('email')}
            error={showError('email')}
            autoComplete="off"
            maxLength={FIELD_LIMITS.email.max}
            disabled={submitting}
          />
          <div className="form__row">
            <TextField
              label="Número de documento"
              value={values.document_number}
              onChange={update('document_number')}
              onBlur={blur('document_number')}
              error={showError('document_number')}
              autoComplete="off"
              maxLength={FIELD_LIMITS.userDocumentNumber.max}
              disabled={submitting}
            />
            <TextField
              label="Teléfono"
              value={values.phone_number}
              onChange={update('phone_number')}
              onBlur={blur('phone_number')}
              error={showError('phone_number')}
              autoComplete="tel"
              inputMode="numeric"
              maxLength={FIELD_LIMITS.phoneNumber.max}
              disabled={submitting}
            />
          </div>
          <SelectField
            label="Rol"
            value={values.role}
            onChange={update('role')}
            onBlur={blur('role')}
            error={showError('role')}
            hint={
              assignableRoles.includes('admin')
                ? 'Como superadministrador puedes crear administradores.'
                : 'Solo un superadministrador puede crear administradores.'
            }
            disabled={submitting}
          >
            <option value="">Selecciona un rol</option>
            {assignableRoles.map((role) => (
              <option key={role} value={role}>
                {roleLabel(role)}
              </option>
            ))}
          </SelectField>
          {values.role === 'odontologo' && (
            <TextField
              label="Registro profesional (ReTHUS)"
              value={values.professional_registry}
              onChange={update('professional_registry')}
              onBlur={blur('professional_registry')}
              error={showError('professional_registry')}
              autoComplete="off"
              maxLength={FIELD_LIMITS.professionalRegistry.max}
              disabled={submitting}
            />
          )}

          <div className="form__actions">
            <Link to="/usuarios" className="btn btn--secondary" aria-disabled={submitting}>
              Cancelar
            </Link>
            <button type="submit" className="btn btn--primary" disabled={submitting || subscriptionReadOnly}>
              {submitting ? <Spinner size={16} /> : <Icon name="user-plus" size={17} />}
              {submitting ? 'Creando…' : 'Crear trabajador'}
            </button>
          </div>
          {slow && <Alert type="info">{SLOW_SERVER_MESSAGE}</Alert>}
        </form>
      </section>
    </>
  );
}
