import { useEffect, useState } from 'react';
import { Alert, Spinner } from '../../components/Feedback.jsx';
import { FieldError } from '../../components/FormField.jsx';
import { FIELD_LIMITS } from '../../constants/fieldLimits.js';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import { listAppointments } from '../../services/appointmentsService.js';
import { createControl, updateControl } from '../../services/controlsService.js';
import { getFieldErrors, getFormErrorMessage } from '../../utils/errors.js';
import { getPermissions, PERMISSIONS } from '../../utils/permissions.js';
import {
  CONTROL_STATUSES,
  controlStatusLabel,
  tomorrowInBogota,
  validateControlDraft,
} from '../../utils/controls.js';

function initialValues(control, patientId) {
  return {
    patient_id: String(patientId ?? control?.patient_id ?? ''),
    due_date: String(control?.due_date ?? '').slice(0, 10),
    reason: control?.reason ?? 'Control',
    status: control?.status ?? 'pendiente',
    appointment_id: control?.appointment_id == null ? '' : String(control.appointment_id),
  };
}

function appointmentsFrom(data) {
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.data) ? data.data : [];
}

export default function ControlDialog({
  open,
  mode = 'create',
  control = null,
  patientId = '',
  patientName = '',
  onClose,
  onSaved,
}) {
  const { user } = usePermissions();
  const permissions = getPermissions(user);
  const subscriptionReadOnly = useSubscriptionReadOnly();
  const canCreate = permissions.includes(PERMISSIONS.CONTROLS_CREATE);
  const canEdit = permissions.includes(PERMISSIONS.CONTROLS_EDIT);
  const canViewAppointments = permissions.includes(PERMISSIONS.APPOINTMENTS_VIEW);
  const isCreate = mode === 'create';
  const [values, setValues] = useState(() => initialValues(control, patientId));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValues(initialValues(control, patientId));
    setErrors({});
    setFormError('');
  }, [open, mode, control?.id, patientId]);

  const appointmentsQuery = useAsync(
    () => listAppointments({ patientId: Number(values.patient_id) }),
    {
      enabled: open && !isCreate && values.status === 'agendado'
        && Boolean(values.patient_id) && canViewAppointments,
      deps: [open, isCreate, values.status, values.patient_id, canViewAppointments],
    },
  );
  const appointments = appointmentsFrom(appointmentsQuery.data);

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: '' }));
    setFormError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (saving || subscriptionReadOnly || (isCreate ? !canCreate : !canEdit)) return;
    setFormError('');
    const validation = validateControlDraft(values);
    setErrors(validation);
    if (Object.values(validation).some(Boolean)) return;

    setSaving(true);
    try {
      const saved = isCreate
        ? await createControl({
          patient_id: Number(values.patient_id),
          due_date: values.due_date,
          reason: values.reason.trim() || 'Control',
        })
        : await updateControl(control.id, {
          due_date: values.due_date,
          reason: values.reason.trim() || 'Control',
          status: values.status,
          appointment_id: values.status === 'agendado' ? Number(values.appointment_id) : null,
        });
      onSaved?.(saved);
    } catch (error) {
      const fieldErrors = getFieldErrors(error);
      setErrors(fieldErrors);
      setFormError(Object.keys(fieldErrors).length ? '' : getFormErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  if (!open || (isCreate ? !canCreate : !canEdit)) return null;

  const selectedAppointment = appointments.find(
    (appointment) => String(appointment.id) === String(values.appointment_id),
  );
  const hasAppointmentOption = !values.appointment_id || Boolean(selectedAppointment);

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose?.();
    }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="control-dialog-title">
        <header className="module-section-heading">
          <h2 className="modal__title" id="control-dialog-title">
            {isCreate ? 'Crear control' : 'Editar control'}
          </h2>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onClose} disabled={saving}>Cerrar</button>
        </header>

        <form className="modal__body form" onSubmit={submit} noValidate>
          {formError && <Alert type="error">{formError}</Alert>}
          {subscriptionReadOnly && (
            <Alert type="error">La suscripción está en solo lectura. No se puede guardar este control.</Alert>
          )}

          <div className="module-form-grid">
            {isCreate && !patientId ? (
              <label className="field">
                <span className="field__label">ID del paciente *</span>
                <input
                  className="input"
                  inputMode="numeric"
                  maxLength={FIELD_LIMITS.numericId.max}
                  value={values.patient_id}
                  onChange={(event) => {
                    if (/^\d*$/.test(event.target.value)) update('patient_id', event.target.value);
                  }}
                  disabled={saving}
                  required
                />
                <FieldError error={errors.patient_id} />
              </label>
            ) : (
              <div className="field">
                <span className="field__label">Paciente</span>
                <p className="module-muted">{patientName || control?.patient_name || control?.patient_full_name || `Paciente #${values.patient_id}`}</p>
              </div>
            )}

            <label className="field">
              <span className="field__label">Fecha del control *</span>
              <input
                className="input"
                type="date"
                min={tomorrowInBogota()}
                value={values.due_date}
                onChange={(event) => update('due_date', event.target.value)}
                disabled={saving}
                required
              />
              <FieldError error={errors.due_date} />
            </label>

            <label className="field module-form-grid__wide">
              <span className="field__label">Motivo</span>
              <input
                className="input"
                value={values.reason}
                maxLength={FIELD_LIMITS.controlReason.max}
                onChange={(event) => update('reason', event.target.value)}
                disabled={saving}
              />
              <span className="field__hint">{values.reason.length}/{FIELD_LIMITS.controlReason.max} caracteres.</span>
              <FieldError error={errors.reason} />
            </label>

            {!isCreate && (
              <label className="field">
                <span className="field__label">Estado *</span>
                <select
                  className="input"
                  value={values.status}
                  onChange={(event) => update('status', event.target.value)}
                  disabled={saving}
                >
                  {CONTROL_STATUSES.map((status) => (
                    <option key={status} value={status}>{controlStatusLabel(status)}</option>
                  ))}
                </select>
                <FieldError error={errors.status} />
              </label>
            )}

            {!isCreate && values.status === 'agendado' && (
              <label className="field module-form-grid__wide">
                <span className="field__label">Cita del paciente *</span>
                {!canViewAppointments ? (
                  <Alert type="error">Se requiere appointments.view para consultar las citas disponibles.</Alert>
                ) : (
                  <>
                    <select
                      className="input"
                      value={values.appointment_id}
                      onChange={(event) => update('appointment_id', event.target.value)}
                      disabled={saving || appointmentsQuery.loading || Boolean(appointmentsQuery.error)}
                    >
                      <option value="">Selecciona una cita</option>
                      {values.appointment_id && !hasAppointmentOption && (
                        <option value={values.appointment_id}>Cita #{values.appointment_id}</option>
                      )}
                      {appointments.map((appointment) => (
                        <option key={appointment.id} value={appointment.id}>
                          {appointment.scheduled_date} · {String(appointment.start_time ?? '').slice(0, 5)}
                          {' · '}{appointment.reason || 'Sin motivo'}
                        </option>
                      ))}
                    </select>
                    {appointmentsQuery.error && (
                      <div role="alert" className="field__error">
                        {appointmentsQuery.error}
                        <button type="button" className="link-button" onClick={() => appointmentsQuery.reload()}>
                          Reintentar
                        </button>
                      </div>
                    )}
                    {!appointmentsQuery.loading && !appointmentsQuery.error && appointments.length === 0 && (
                      <span className="field__hint">No hay citas disponibles para este paciente.</span>
                    )}
                  </>
                )}
                <FieldError error={errors.appointment_id} />
              </label>
            )}
          </div>

          <div className="modal__actions">
            <button type="button" className="btn btn--secondary" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={saving || subscriptionReadOnly
                || (values.status === 'agendado' && (!canViewAppointments || appointmentsQuery.loading || Boolean(appointmentsQuery.error)))}
            >
              {saving && <Spinner size={16} />}
              {saving ? 'Guardando…' : isCreate ? 'Crear control' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
