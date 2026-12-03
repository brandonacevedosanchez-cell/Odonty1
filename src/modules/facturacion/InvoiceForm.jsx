import { useEffect, useMemo, useState } from 'react';
import { Alert, LoadingState, Spinner } from '../../components/Feedback.jsx';
import { FieldError } from '../../components/FormField.jsx';
import CupsSearch from '../odontograma/CupsSearch.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { listAppointments } from '../../services/appointmentsService.js';
import { listPatients } from '../../services/patientsService.js';
import { getFieldErrors, getFormErrorMessage } from '../../utils/errors.js';
import { FIELD_LIMITS } from '../../constants/fieldLimits.js';
import { normalizeMoneyInput } from '../../utils/validators.js';
import { PERMISSIONS } from '../../utils/permissions.js';
import {
  calculateInvoiceTotals,
  formatCop,
  isMoneyInputLexicallyValid,
  moneyText,
  requestIfAllowed,
  todayInBogota,
  validateInvoiceDraft,
} from './billingUtils.js';
import { createInvoice } from '../../services/billingService.js';

const emptyItem = () => ({ description: '', cups_code: '', quantity: '1', unit_price: '' });

function itemFieldError(errors, index, field) {
  return errors[`items.${index}.${field}`]
    || errors[`items[${index}].${field}`]
    || (index === 0 ? errors[field] : '');
}

export default function InvoiceForm({ onCancel, onCreated, readOnly = false }) {
  const { can } = usePermissions();
  const canSearchPatients = can(PERMISSIONS.PATIENTS_VIEW);
  const canViewAppointments = can(PERMISSIONS.APPOINTMENTS_VIEW);
  const [patientQuery, setPatientQuery] = useState('');
  const [patientSearch, setPatientSearch] = useState('');
  const [patient, setPatient] = useState(null);
  const [values, setValues] = useState({
    appointment_id: '',
    items: [emptyItem()],
    discount: '0.00',
    due_date: '',
    notes: '',
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setPatientSearch(patientQuery.trim()), 250);
    return () => clearTimeout(timer);
  }, [patientQuery]);

  const patientsQuery = useAsync(
    () => requestIfAllowed(
      canSearchPatients,
      () => listPatients({ search: patientSearch, limit: 10, offset: 0 }),
    ),
    { enabled: canSearchPatients && patientSearch.length >= 2, deps: [canSearchPatients, patientSearch] },
  );
  const patients = Array.isArray(patientsQuery.data?.data) ? patientsQuery.data.data : [];
  const appointmentsQuery = useAsync(
    () => requestIfAllowed(canViewAppointments, () => listAppointments({ patientId: patient?.id })),
    { enabled: Boolean(patient?.id) && canViewAppointments, deps: [patient?.id, canViewAppointments] },
  );
  const appointments = (Array.isArray(appointmentsQuery.data) ? appointmentsQuery.data : [])
    .filter((appointment) => String(appointment.patient_id) === String(patient?.id));

  const totals = useMemo(
    () => calculateInvoiceTotals(values.items, values.discount),
    [values.items, values.discount],
  );
  const itemTotals = useMemo(
    () => values.items.map((item) => calculateInvoiceTotals([item], '0.00')),
    [values.items],
  );
  const localErrors = useMemo(
    () => validateInvoiceDraft({ ...values, patient_id: patient?.id }),
    [values, patient?.id],
  );

  function updateItem(index, field, value) {
    setValues((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => itemIndex === index
        ? { ...item, [field]: value }
        : item),
    }));
    setErrors((current) => ({ ...current, [`items.${index}.${field}`]: '' }));
    setServerError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (saving || readOnly) return;
    setErrors(localErrors);
    setServerError('');
    if (Object.values(localErrors).some(Boolean)) return;

    const items = values.items.map((item) => ({
      description: item.description.trim() || undefined,
      cups_code: item.cups_code || undefined,
      quantity: Number(item.quantity),
      unit_price: moneyText(item.unit_price),
    }));
    const body = {
      patient_id: Number(patient.id),
      appointment_id: values.appointment_id ? Number(values.appointment_id) : undefined,
      items,
      discount: moneyText(values.discount),
      due_date: values.due_date || undefined,
      notes: values.notes.trim() || undefined,
    };

    setSaving(true);
    try {
      const invoice = await createInvoice(body);
      onCreated(invoice);
    } catch (failure) {
      const fieldErrors = getFieldErrors(failure);
      setErrors(fieldErrors);
      setServerError(Object.keys(fieldErrors).length ? '' : getFormErrorMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onCancel();
    }}>
      <section
        className="modal billing-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="invoice-form-title"
      >
        <header className="module-section-heading">
          <div>
            <h2 className="modal__title" id="invoice-form-title">Nueva factura</h2>
            <p className="module-muted">El número y el estado los asigna el servidor.</p>
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onCancel} disabled={saving}>Cerrar</button>
        </header>

        <form className="modal__body form" onSubmit={submit} noValidate>
          {serverError && <Alert type="error">{serverError}</Alert>}
          {readOnly && <Alert type="error">La suscripción está en solo lectura. No se puede crear la factura.</Alert>}

          <label className="field">
            <span className="field__label">Paciente *</span>
            {patient ? (
              <div className="billing-selected-patient">
                <span title={`${patient.full_name} · ${patient.document_number ?? ''}`}>
                  {patient.full_name} · {patient.document_type} {patient.document_number}
                </span>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => {
                    setPatient(null);
                    setValues((current) => ({ ...current, appointment_id: '' }));
                    setPatientQuery('');
                  }}
                  disabled={saving}
                >
                  Cambiar
                </button>
              </div>
            ) : (
              <>
                <input
                  className="input"
                  type="search"
                  value={patientQuery}
                  onChange={(event) => setPatientQuery(event.target.value)}
                  maxLength={FIELD_LIMITS.searchQuery.max}
                  placeholder="Busca por nombre, documento o correo"
                  autoComplete="off"
                  disabled={saving || !canSearchPatients}
                />
                <FieldError error={errors.patient_id || (!canSearchPatients ? 'No tienes permiso para buscar pacientes.' : '')} />
                {patientsQuery.loading && <p className="field__hint">Buscando pacientes…</p>}
                {patientsQuery.error && <p className="field__error">{patientsQuery.error}</p>}
                {patientSearch.length >= 2 && !patientsQuery.loading && !patientsQuery.error && (
                  <div className="billing-patient-results" role="listbox" aria-label="Resultados de pacientes">
                    {patients.map((candidate) => (
                      <button
                        key={candidate.id}
                        type="button"
                        role="option"
                        className="billing-patient-results__item"
                        onClick={() => {
                          setPatient(candidate);
                          setPatientQuery('');
                          setPatientSearch('');
                          setErrors((current) => ({ ...current, patient_id: '' }));
                        }}
                      >
                        <strong>{candidate.full_name || candidate.name}</strong>
                        <span>{candidate.document_type} {candidate.document_number}</span>
                      </button>
                    ))}
                    {patients.length === 0 && <p className="combo__empty">No se encontraron pacientes.</p>}
                  </div>
                )}
              </>
            )}
          </label>

          {patient && (
            <label className="field">
              <span className="field__label">Cita relacionada (opcional)</span>
              <select
                className="input"
                value={values.appointment_id}
                onChange={(event) => setValues((current) => ({ ...current, appointment_id: event.target.value }))}
                disabled={saving || appointmentsQuery.loading || !canViewAppointments}
              >
                <option value="">Sin cita</option>
                {appointments.map((appointment) => (
                  <option key={appointment.id} value={appointment.id}>
                    {appointment.scheduled_date} · {appointment.start_time} · {appointment.reason}
                  </option>
                ))}
              </select>
              {!canViewAppointments && <p className="field__hint">No tienes permiso para consultar citas; puedes continuar sin asociar una.</p>}
              {appointmentsQuery.loading && <p className="field__hint">Cargando citas del paciente…</p>}
              {appointmentsQuery.error && <p className="field__error">{appointmentsQuery.error}</p>}
            </label>
          )}

          <div className="billing-items-heading">
            <h3 className="panel__title">Ítems ({values.items.length}/{FIELD_LIMITS.invoiceItems.max})</h3>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setValues((current) => ({ ...current, items: [...current.items, emptyItem()] }))}
              disabled={saving || values.items.length >= FIELD_LIMITS.invoiceItems.max}
            >
              Agregar ítem
            </button>
          </div>
          <FieldError error={errors.items} />
          {values.items.map((item, index) => (
            <fieldset className="billing-item" key={index}>
              <legend>Ítem {index + 1}</legend>
              <div className="module-form-grid">
                <label className="field module-form-grid__wide">
                  <span className="field__label">Descripción (o código CUPS)</span>
                  <input
                    className="input"
                    value={item.description}
                    onChange={(event) => updateItem(index, 'description', event.target.value)}
                    minLength={FIELD_LIMITS.invoiceItemDescription.min}
                    maxLength={FIELD_LIMITS.invoiceItemDescription.max}
                    disabled={saving}
                  />
                  <FieldError error={itemFieldError(errors, index, 'description') || itemFieldError(localErrors, index, 'description')} />
                </label>
                <label className="field">
                  <span className="field__label">Código CUPS (opcional)</span>
                  <CupsSearch
                    id={`invoice-cups-${index}`}
                    value={item.cups_code}
                    onChange={(value) => updateItem(index, 'cups_code', value)}
                    disabled={saving}
                    error={itemFieldError(errors, index, 'cups_code')}
                  />
                </label>
                <label className="field">
                  <span className="field__label">Cantidad</span>
                  <input
                    className="input"
                    type="text"
                    inputMode="numeric"
                    maxLength={FIELD_LIMITS.invoiceItemQuantity.inputMaxLength}
                    value={item.quantity}
                    onChange={(event) => {
                      if (/^\d*$/.test(event.target.value)) {
                        updateItem(index, 'quantity', event.target.value);
                      }
                    }}
                    disabled={saving}
                  />
                  <FieldError error={itemFieldError(errors, index, 'quantity') || itemFieldError(localErrors, index, 'quantity')} />
                </label>
                <label className="field">
                  <span className="field__label">Precio unitario (COP)</span>
                  <input
                    className="input"
                    type="text"
                    inputMode="decimal"
                    maxLength={FIELD_LIMITS.moneyAmount.max}
                    value={item.unit_price}
                    onChange={(event) => {
                      if (isMoneyInputLexicallyValid(event.target.value)) {
                        updateItem(index, 'unit_price', normalizeMoneyInput(event.target.value));
                      }
                    }}
                    disabled={saving}
                  />
                  <FieldError error={itemFieldError(errors, index, 'unit_price') || itemFieldError(localErrors, index, 'unit_price')} />
                </label>
                <div className="field">
                  <span className="field__label">Total del ítem</span>
                  <strong>{itemTotals[index].valid ? formatCop(itemTotals[index].total) : '—'}</strong>
                </div>
              </div>
              {values.items.length > FIELD_LIMITS.invoiceItems.min && (
                <button
                  type="button"
                  className="link-button billing-item__remove"
                  onClick={() => setValues((current) => ({
                    ...current,
                    items: current.items.filter((_, itemIndex) => itemIndex !== index),
                  }))}
                  disabled={saving}
                >
                  Quitar ítem
                </button>
              )}
            </fieldset>
          ))}

          <div className="module-form-grid">
            <label className="field">
              <span className="field__label">Descuento (COP)</span>
              <input
                className="input"
                type="text"
                inputMode="decimal"
                maxLength={FIELD_LIMITS.moneyAmount.max}
                value={values.discount}
                onChange={(event) => {
                  if (isMoneyInputLexicallyValid(event.target.value)) {
                    setValues((current) => ({ ...current, discount: normalizeMoneyInput(event.target.value) }));
                  }
                }}
                disabled={saving}
              />
              <FieldError error={errors.discount || localErrors.discount} />
            </label>
            <label className="field">
              <span className="field__label">Vencimiento (opcional)</span>
              <input
                className="input"
                type="date"
                min={todayInBogota()}
                value={values.due_date}
                onChange={(event) => setValues((current) => ({ ...current, due_date: event.target.value }))}
                disabled={saving}
              />
              <FieldError error={errors.due_date || localErrors.due_date} />
            </label>
            <label className="field module-form-grid__wide">
              <span className="field__label">Notas</span>
              <textarea
                className="input module-textarea"
                rows={3}
                value={values.notes}
                onChange={(event) => setValues((current) => ({ ...current, notes: event.target.value }))}
                maxLength={FIELD_LIMITS.invoiceNotes.max}
                disabled={saving}
              />
              <span className="field__hint">{values.notes.length}/{FIELD_LIMITS.invoiceNotes.max}</span>
              <FieldError error={errors.notes || localErrors.notes} />
            </label>
          </div>

          <dl className="billing-totals" aria-label="Totales calculados">
            <div><dt>Subtotal</dt><dd>{totals.valid ? formatCop(totals.subtotal) : '—'}</dd></div>
            <div><dt>Descuento</dt><dd>{totals.discount ? formatCop(totals.discount) : '—'}</dd></div>
            <div className="billing-totals__grand"><dt>Total</dt><dd>{totals.valid ? formatCop(totals.total) : '—'}</dd></div>
          </dl>

          {readOnly && <p className="field__error">La suscripción está en solo lectura; la acción está deshabilitada.</p>}
          <div className="modal__actions">
            <button type="button" className="btn btn--secondary" onClick={onCancel} disabled={saving}>Cancelar</button>
            <button type="submit" className="btn btn--primary" disabled={saving || readOnly}>
              {saving && <Spinner size={16} />}{saving ? 'Guardando…' : 'Crear factura'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
