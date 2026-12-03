import { useEffect, useMemo, useState } from 'react';
import { Alert, EmptyState, ErrorState, LoadingState, Spinner } from '../../components/Feedback.jsx';
import { FieldError } from '../../components/FormField.jsx';
import ClarificationDialog from '../../components/ClarificationDialog.jsx';
import ClarificationsList from '../../components/ClarificationsList.jsx';
import Icon from '../../components/Icon.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import { appointmentStatusLabel, listAppointments } from '../../services/appointmentsService.js';
import {
  createOdontogramClarification,
  createOdontogramEntry,
  getOdontogramCatalogs,
  getCurrentOdontogram,
  getOdontogramHistory,
} from '../../services/odontogramService.js';
import { listPatients } from '../../services/patientsService.js';
import { appointmentListParams } from '../../utils/appointmentScope.js';
import { appointmentWindowLabel, evaluateRegistrationWindow, isAppointmentSelectable } from '../../utils/appointmentWindow.js';
import { getErrorMessage, getFieldErrors, getFormErrorMessage } from '../../utils/errors.js';
import { FIELD_LIMITS } from '../../constants/fieldLimits.js';
import { formatDateTime } from '../../utils/format.js';
import { PERMISSIONS } from '../../utils/permissions.js';
import PatientAlertsBanner from '../pacientes/PatientAlertsBanner.jsx';
import CupsSearch, { CupsCodeLabel } from './CupsSearch.jsx';
import {
  EMPTY_ODONTOGRAM_FORM,
  buildOdontogramFields,
  loadOdontogramCatalogs,
  validateOdontogramCups,
  validateOdontogramSelection,
  withProcedureCode,
} from './odontogramForm.js';
import ToothSurfaceSelector from './ToothSurfaceSelector.jsx';
import { DENTITION, getSurfaceLabels } from './toothData.js';
import useToothSelection from './useToothSelection.js';

const HISTORY_LIMIT = 10;

function ToothButton({ number, arch, dentition, selected, hasFinding, onSelect }) {
  return (
    <button
      type="button"
      className={`tooth-button ${selected ? 'tooth-button--selected' : ''} ${hasFinding ? 'tooth-button--has-finding' : ''}`.trim()}
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`Pieza ${number}, dentición ${DENTITION[dentition].label.toLowerCase()}, ${arch === 'upper' ? 'arcada superior' : 'arcada inferior'}${hasFinding ? ', con hallazgos registrados' : ''}`}
    >
      <svg viewBox="0 0 42 46" aria-hidden="true">
        <path d="M10 5C5 5 3 10 5 16l4 15c1 4 4 5 6 1l4-8 4 8c2 4 5 3 6-1l4-15c2-6 0-11-5-11-3 0-5 2-7 2s-4-2-7-2Z" />
        <path d="M14 13c2-2 4-2 7-1" />
      </svg>
      <span>{number}</span>
      {hasFinding && <span className="tooth-button__dot" aria-hidden="true" />}
    </button>
  );
}

export default function OdontogramPage() {
  const toast = useToast();
  const { can, user } = usePermissions();
  const subscriptionReadOnly = useSubscriptionReadOnly();
  const canView = can(PERMISSIONS.ODONTOGRAM_VIEW);
  const canCreate = can(PERMISSIONS.ODONTOGRAM_CREATE);

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [dentition, setDentition] = useState('permanent');
  const [arch, setArch] = useState('upper');
  const [selectedTooth, setSelectedTooth] = useState(null);
  const [historyOffset, setHistoryOffset] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [values, setValues] = useState(EMPTY_ODONTOGRAM_FORM);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [entryOverrides, setEntryOverrides] = useState({});
  const [clarificationTarget, setClarificationTarget] = useState(null);
  const [clarificationSaving, setClarificationSaving] = useState(false);
  const [clarificationError, setClarificationError] = useState('');
  const toothSelection = useToothSelection();

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const patientsQuery = useAsync(
    () => listPatients({ search: debouncedQuery, limit: 10, offset: 0 }),
    { enabled: canView, deps: [debouncedQuery] },
  );
  const patients = Array.isArray(patientsQuery.data?.data) ? patientsQuery.data.data : [];

  const currentQuery = useAsync(
    () => getCurrentOdontogram(selectedPatient.id),
    { enabled: canView && Boolean(selectedPatient?.id), deps: [selectedPatient?.id] },
  );
  const currentEntries = Array.isArray(currentQuery.data) ? currentQuery.data : [];

  const byTooth = useMemo(() => {
    const map = new Map();
    currentEntries.forEach((entry) => {
      const key = String(entry.tooth_fdi);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(entry);
    });
    return map;
  }, [currentEntries]);

  const historyQuery = useAsync(
    () => getOdontogramHistory(selectedPatient.id, { toothFdi: selectedTooth, limit: HISTORY_LIMIT, offset: historyOffset }),
    { enabled: canView && Boolean(selectedPatient?.id), deps: [selectedPatient?.id, selectedTooth, historyOffset] },
  );
  const history = Array.isArray(historyQuery.data?.data) ? historyQuery.data.data : [];
  const historyTotal = Number.isFinite(historyQuery.data?.total) ? historyQuery.data.total : history.length;
  const historyPages = Math.max(1, Math.ceil(historyTotal / HISTORY_LIMIT));
  const historyPage = Math.floor(historyOffset / HISTORY_LIMIT) + 1;

  // El odontólogo solo puede seleccionar sus propias citas (el backend da 403
  // si intenta registrar un hallazgo sobre la cita de otro odontólogo).
  const appointmentParams = useMemo(
    () => appointmentListParams(user, { patientId: selectedPatient?.id }),
    [user, selectedPatient?.id],
  );
  const appointmentsQuery = useAsync(
    () => listAppointments(appointmentParams),
    { enabled: Boolean(selectedPatient?.id) && formOpen, deps: [appointmentParams, formOpen] },
  );
  const appointments = useMemo(
    () => (Array.isArray(appointmentsQuery.data) ? appointmentsQuery.data : []),
    [appointmentsQuery.data],
  );
  const selectableAppointments = useMemo(
    () => appointments.filter(isAppointmentSelectable),
    [appointments],
  );
  const selectedAppointment = useMemo(
    () => appointments.find((appointment) => String(appointment.id) === String(values.appointment_id)) ?? null,
    [appointments, values.appointment_id],
  );
  const registrationWindow = useMemo(
    () => (selectedAppointment ? evaluateRegistrationWindow(selectedAppointment) : null),
    [selectedAppointment],
  );

  const odontogramCatalogsQuery = useAsync(
    () => loadOdontogramCatalogs(getOdontogramCatalogs),
    { enabled: canView },
  );
  const conditions = Array.isArray(odontogramCatalogsQuery.data?.conditions)
    ? odontogramCatalogsQuery.data.conditions
    : [];
  const procedures = Array.isArray(odontogramCatalogsQuery.data?.procedures)
    ? odontogramCatalogsQuery.data.procedures
    : [];

  const teeth = DENTITION[dentition][arch];
  const selectedToothSelection = selectedTooth
    ? toothSelection.selections[selectedTooth] ?? { wholeTooth: false, surfaces: [] }
    : null;
  const toothEntries = selectedTooth ? byTooth.get(String(selectedTooth)) ?? [] : [];
  const surfaceLabels = selectedTooth ? getSurfaceLabels(selectedTooth, arch) : {};

  function choosePatient(patient) {
    setSelectedPatient(patient);
    setSelectedTooth(null);
    setHistoryOffset(0);
    setFormOpen(false);
    setValues(EMPTY_ODONTOGRAM_FORM);
    setFormError('');
    setEntryOverrides({});
    setClarificationTarget(null);
  }

  function selectTooth(number) {
    setSelectedTooth(number);
    setHistoryOffset(0);
    setFormError('');
    setFieldErrors({});
  }

  async function handleCreate(event) {
    event.preventDefault();
    if (!selectedPatient || !selectedTooth || saving || subscriptionReadOnly) return;
    setFormError('');
    setFieldErrors({});
    const surfaces = toothSelection.selections[selectedTooth]?.surfaces ?? [];
    const wholeTooth = toothSelection.selections[selectedTooth]?.wholeTooth ?? false;
    if (!wholeTooth && surfaces.length === 0) {
      setFormError('Selecciona al menos una superficie (o el diente completo) para registrar el hallazgo.');
      return;
    }
    if (!values.appointment_id) {
      setFieldErrors({ appointment_id: 'Selecciona la cita asociada al hallazgo.' });
      return;
    }
    const windowState = selectedAppointment ? evaluateRegistrationWindow(selectedAppointment) : null;
    if (windowState && !windowState.allowed) {
      setFormError(windowState.reason);
      return;
    }
    const selectionError = validateOdontogramSelection(values);
    if (selectionError) {
      setFieldErrors({ procedure_code: selectionError });
      return;
    }
    const cupsError = validateOdontogramCups(values);
    if (cupsError) {
      setFieldErrors({ cups_code: cupsError });
      return;
    }
    if (String(values.notes ?? '').length > FIELD_LIMITS.odontogramNotes.max) {
      setFieldErrors({ notes: `Las notas deben tener máximo ${FIELD_LIMITS.odontogramNotes.max} caracteres.` });
      return;
    }
    setSaving(true);
    try {
      // `surface` es nullable en el contrato: diente completo se envía sin superficie.
      const targets = wholeTooth ? [null] : surfaces;
      const fields = buildOdontogramFields(values);
      for (const surface of targets) {
        await createOdontogramEntry({
          ...fields,
          tooth_fdi: Number(selectedTooth),
          surface,
        });
      }
      toast.success(`Hallazgo registrado en la pieza ${selectedTooth}.`);
      setValues(EMPTY_ODONTOGRAM_FORM);
      setFormOpen(false);
      await Promise.all([currentQuery.reload({ silent: true }), historyQuery.reload({ silent: true })]);
    } catch (error) {
      const validationErrors = getFieldErrors(error);
      setFieldErrors(validationErrors);
      setFormError(
        error?.status === 400 && typeof error.detail === 'string'
          ? error.detail
          : Object.keys(validationErrors).length ? '' : getFormErrorMessage(error),
      );
    } finally {
      setSaving(false);
    }
  }

  function openClarification(entry) {
    setClarificationTarget(entry);
    setClarificationError('');
  }

  function closeClarification() {
    if (clarificationSaving) return;
    setClarificationTarget(null);
    setClarificationError('');
  }

  async function handleCreateClarification(text) {
    if (!clarificationTarget || subscriptionReadOnly) return;
    setClarificationSaving(true);
    setClarificationError('');
    try {
      const updated = await createOdontogramClarification(clarificationTarget.id, text);
      if (!updated || typeof updated !== 'object' || !updated.id || !Array.isArray(updated.clarifications)) {
        setClarificationError('El servidor no devolvió el registro del odontograma actualizado con sus notas aclaratorias.');
        return;
      }
      const saved = updated;
      setEntryOverrides((current) => ({ ...current, [saved.id]: saved }));
      setClarificationTarget(null);
      toast.success('Nota aclaratoria agregada.');
    } catch (error) {
      setClarificationError(getErrorMessage(error));
    } finally {
      setClarificationSaving(false);
    }
  }

  const clarificationSuggestion = canCreate && (
    Boolean(registrationWindow?.suggestsClarification) || /nota aclaratoria/i.test(formError)
  );
  const suggestionEntry = clarificationSuggestion
    ? [...history, ...currentEntries].find((entry) => String(entry.appointment_id) === String(values.appointment_id)) ?? null
    : null;

  return (
    <>
      <PageHeader
        title="Odontograma"
        description="Consulta el estado dental por pieza y registra hallazgos clínicos."
      />

      <section className="panel section odontogram-patients">
        <div className="module-toolbar">
          <div>
            <h2 className="panel__title">Paciente</h2>
            <p className="module-muted">El odontograma se consulta por paciente.</p>
          </div>
          <label className="search module-search">
            <Icon name="search" size={17} />
            <input
              className="search__input"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nombre, correo o documento"
              aria-label="Buscar paciente para el odontograma"
              maxLength={FIELD_LIMITS.searchQuery.max}
            />
          </label>
        </div>

        {patientsQuery.loading && <LoadingState message="Buscando pacientes…" showSlowNotice={false} />}
        {!patientsQuery.loading && patientsQuery.error && (
          <ErrorState message={patientsQuery.error} onRetry={() => patientsQuery.reload()} title="No se pudo buscar pacientes" />
        )}
        {!patientsQuery.loading && !patientsQuery.error && patients.length === 0 && (
          <EmptyState icon="users" title="Sin pacientes" text={query ? 'Ningún paciente coincide con tu búsqueda.' : 'Registra pacientes para consultar su odontograma.'} />
        )}
        {!patientsQuery.loading && !patientsQuery.error && patients.length > 0 && (
          <ul className="result-list patient-chips">
            {patients.map((patient) => (
              <li key={patient.id}>
                <button
                  type="button"
                  className={`result-item patient-chip ${selectedPatient?.id === patient.id ? 'result-item--active' : ''}`.trim()}
                  onClick={() => choosePatient(patient)}
                  aria-pressed={selectedPatient?.id === patient.id}
                >
                  <span className="result-item__main">
                    <strong className="person-name" title={patient.full_name}>{patient.full_name}</strong>
                    <span className="module-muted" title={patient.document_number || patient.email || 'Sin documento'}>
                      {patient.document_number || patient.email || 'Sin documento'}
                    </span>
                  </span>
                  <Icon name="arrow-right" size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {selectedPatient && (
        <div className="odontogram-layout section">
          <section className="panel odontogram-panel">
            <div className="module-section-heading">
              <div>
                <h2 className="panel__title person-name">{selectedPatient.full_name}</h2>
                <p className="module-muted">Estado actual: {byTooth.size} {byTooth.size === 1 ? 'pieza con hallazgos' : 'piezas con hallazgos'}</p>
              </div>
              {currentQuery.loading && <Spinner size={18} />}
            </div>

            <PatientAlertsBanner patientId={selectedPatient.id} />

            {currentQuery.error && (
              <ErrorState message={currentQuery.error} onRetry={() => currentQuery.reload()} title="No se pudo cargar el odontograma" />
            )}

            <div className="odontogram-controls section">
              <div className="module-segmented" role="group" aria-label="Tipo de dentición">
                {Object.entries(DENTITION).map(([key, value]) => (
                  <button
                    type="button"
                    key={key}
                    className={dentition === key ? 'module-segmented__active' : ''}
                    aria-pressed={dentition === key}
                    onClick={() => { setDentition(key); setSelectedTooth(null); }}
                  >
                    {value.label}
                  </button>
                ))}
              </div>
              <div className="module-segmented" role="group" aria-label="Arcada dental">
                {[['upper', 'Superior'], ['lower', 'Inferior']].map(([key, label]) => (
                  <button
                    type="button"
                    key={key}
                    className={arch === key ? 'module-segmented__active' : ''}
                    aria-pressed={arch === key}
                    onClick={() => { setArch(key); setSelectedTooth(null); }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="odontogram-arch">
              <div className="odontogram-arch__labels">
                <span>Derecha del paciente</span>
                <span>{arch === 'upper' ? 'Arcada superior' : 'Arcada inferior'}</span>
                <span>Izquierda del paciente</span>
              </div>
              <div className="tooth-row">
                {teeth.map((number) => (
                  <ToothButton
                    key={number}
                    number={number}
                    arch={arch}
                    dentition={dentition}
                    selected={selectedTooth === number}
                    hasFinding={byTooth.has(String(number))}
                    onSelect={() => selectTooth(number)}
                  />
                ))}
              </div>
            </div>
            <p className="odontogram-caption">Numeración FDI · Las piezas con punto tienen hallazgos registrados.</p>

            <section className="odontogram-history" aria-labelledby="odontogram-history-heading">
              <div className="module-section-heading">
                <div>
                  <h2 className="panel__title" id="odontogram-history-heading">
                    Historial {selectedTooth ? `de la pieza ${selectedTooth}` : 'del paciente'}
                  </h2>
                  <p className="module-muted">{historyTotal} {historyTotal === 1 ? 'registro' : 'registros'}</p>
                </div>
                {selectedTooth && (
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setSelectedTooth(null); setHistoryOffset(0); }}>
                    Ver todo el historial
                  </button>
                )}
              </div>

              {historyQuery.loading && <LoadingState message="Cargando historial…" showSlowNotice={false} />}
              {!historyQuery.loading && historyQuery.error && (
                <ErrorState message={historyQuery.error} onRetry={() => historyQuery.reload()} title="No se pudo cargar el historial" />
              )}
              {!historyQuery.loading && !historyQuery.error && history.length === 0 && (
                <EmptyState icon="tooth" title="Sin historial" text="Aún no hay hallazgos registrados para esta selección." />
              )}
              {!historyQuery.loading && !historyQuery.error && history.length > 0 && (
                <>
                  <ul className="record-list">
                    {history.map((entry) => {
                      const currentEntry = entryOverrides[entry.id] ?? entry;
                      return (
                        <li className="record-card" key={entry.id}>
                          <div className="record-card__head record-card__head--static">
                            <span>
                              <strong>Pieza {currentEntry.tooth_fdi} · {surfaceLabels[currentEntry.surface] ?? currentEntry.surface ?? 'Diente completo'}</strong>
                              <span className="module-muted">
                                {' '}· {currentEntry.condition_name || currentEntry.condition_code || '—'}
                                {(currentEntry.procedure_code || currentEntry.procedure_name) && (
                                  <> · <CupsCodeLabel code={currentEntry.procedure_code} name={currentEntry.procedure_name} /></>
                                )}
                              </span>
                              {(currentEntry.cups_code || currentEntry.cups_name) && (
                                <span className="odontogram-cups">
                                  CUPS {currentEntry.cups_code || '—'}{currentEntry.cups_name ? ` · ${currentEntry.cups_name}` : ''}
                                </span>
                              )}
                            </span>
                            <span className="module-muted">{formatDateTime(currentEntry.created_at)}</span>
                          </div>
                          {canCreate && (
                            <div className="record-card__actions">
                              <button
                                type="button"
                                className="btn btn--ghost btn--sm"
                                onClick={() => openClarification(currentEntry)}
                              >
                                <Icon name="file-text" size={15} /> Nota aclaratoria
                              </button>
                            </div>
                          )}
                          {currentEntry.notes && <p className="record-card__note">{currentEntry.notes}</p>}
                          <ClarificationsList clarifications={currentEntry.clarifications} />
                        </li>
                      );
                    })}
                  </ul>
                  <div className="pagination" role="navigation" aria-label="Paginación del odontograma">
                    <span className="pagination__info">{historyTotal > 0 ? `${historyOffset + 1}–${Math.min(historyOffset + HISTORY_LIMIT, historyTotal)} de ${historyTotal}` : '0 registros'}</span>
                    <div className="pagination__actions">
                      <button type="button" className="btn btn--secondary btn--sm" onClick={() => setHistoryOffset((current) => Math.max(0, current - HISTORY_LIMIT))} disabled={historyOffset === 0 || historyQuery.loading}>Anterior</button>
                      <span className="pagination__page">Página {historyPage} de {historyPages}</span>
                      <button type="button" className="btn btn--secondary btn--sm" onClick={() => setHistoryOffset((current) => current + HISTORY_LIMIT)} disabled={historyOffset + HISTORY_LIMIT >= historyTotal || historyQuery.loading}>Siguiente</button>
                    </div>
                  </div>
                </>
              )}
            </section>
          </section>

          <aside className="panel odontogram-details" aria-live="polite">
            <div className="odontogram-details__head">
              <span className="odontogram-details__icon"><Icon name="tooth" size={20} /></span>
              <h2 className="panel__title">Detalle de pieza</h2>
            </div>
            {!selectedTooth && (
              <p className="module-muted">Selecciona una pieza dental para consultar sus hallazgos y su historial.</p>
            )}
            {selectedTooth && (
              <>
                <dl className="odontogram-summary">
                  <div className="odontogram-chip"><dt>FDI</dt><dd>{selectedTooth}</dd></div>
                  <div className="odontogram-chip"><dt>Dentición</dt><dd>{DENTITION[dentition].label}</dd></div>
                  <div className="odontogram-chip"><dt>Arcada</dt><dd>{arch === 'upper' ? 'Superior' : 'Inferior'}</dd></div>
                  <div className="odontogram-chip">
                    <dt>Estado actual</dt>
                    <dd>{toothEntries.length === 0 ? 'Sin hallazgos' : `${toothEntries.length} ${toothEntries.length === 1 ? 'hallazgo' : 'hallazgos'}`}</dd>
                  </div>
                </dl>

                {toothEntries.length > 0 && (
                  <ul className="odontogram-current-list">
                    {toothEntries.map((entry) => (
                      <li className="odontogram-current" key={entry.id}>
                        <span className="odontogram-current__surface">
                          {surfaceLabels[entry.surface] ?? entry.surface ?? 'Diente completo'}
                        </span>
                        <span className="odontogram-current__detail">
                          {entry.condition_name || entry.condition_code || '—'}
                          {(entry.procedure_code || entry.procedure_name) && (
                            <> · <CupsCodeLabel code={entry.procedure_code} name={entry.procedure_name} /></>
                          )}
                          {(entry.cups_code || entry.cups_name) && (
                            <span className="odontogram-cups">
                              CUPS {entry.cups_code || '—'}{entry.cups_name ? ` · ${entry.cups_name}` : ''}
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {canCreate && (
                  <div className="odontogram-details__body">
                    <div className="odontogram-details__col">
                      <ToothSurfaceSelector
                        toothNumber={selectedTooth}
                        arch={arch}
                        selection={selectedToothSelection}
                        onToggleSurface={(surface) => toothSelection.toggleSurface(selectedTooth, surface)}
                        onToggleWholeTooth={() => toothSelection.toggleWholeTooth(selectedTooth)}
                      />
                      <FieldError error={fieldErrors.tooth_fdi} />
                      <FieldError error={fieldErrors.surface} />
                    </div>

                    <div className="odontogram-details__col odontogram-details__col--form">
                      <button
                        type="button"
                        className="btn btn--primary btn--block"
                        onClick={() => { setFormOpen((open) => !open); setFormError(''); }}
                        aria-expanded={formOpen}
                      >
                        <Icon name="plus" size={16} /> Registrar hallazgo
                      </button>

                      {formOpen && (
                        <form onSubmit={handleCreate} className="form form--spaced">
                          {formError && <Alert type="error">{formError}</Alert>}
                          <label className="field">
                            <span className="field__label">Cita asociada</span>
                            <select className="input" value={values.appointment_id} onChange={(event) => { setValues((v) => ({ ...v, appointment_id: event.target.value })); setFieldErrors((current) => ({ ...current, appointment_id: '' })); setFormError(''); }} disabled={saving} required>
                              <option value="">Selecciona una cita</option>
                              {selectableAppointments.map((appointment) => {
                                const windowLabel = appointmentWindowLabel(appointment);
                                return (
                                  <option key={appointment.id} value={appointment.id}>
                                    {String(appointment.scheduled_date ?? '').slice(0, 10)} {String(appointment.start_time ?? '').slice(0, 5)} · {appointmentStatusLabel(appointment.status)}
                                    {windowLabel ? ` · ${windowLabel}` : ''}
                                  </option>
                                );
                              })}
                            </select>
                            <FieldError error={fieldErrors.appointment_id} />
                            {!appointmentsQuery.loading && selectableAppointments.length === 0 && (
                              <span className="field__hint">El paciente no tiene citas activas.</span>
                            )}
                          </label>
                          {registrationWindow && !registrationWindow.allowed && (
                            <Alert type="warning">{registrationWindow.reason}</Alert>
                          )}
                          {clarificationSuggestion && (
                            <div className="form__suggestion">
                              {suggestionEntry ? (
                                <button
                                  type="button"
                                  className="btn btn--secondary btn--sm"
                                  onClick={() => openClarification(entryOverrides[suggestionEntry.id] ?? suggestionEntry)}
                                >
                                  <Icon name="file-text" size={15} /> Agregar nota aclaratoria
                                </button>
                              ) : (
                                <span className="field__hint">
                                  Puedes agregar una nota aclaratoria desde el registro correspondiente en el historial.
                                </span>
                              )}
                            </div>
                          )}
                          {odontogramCatalogsQuery.loading && (
                            <span className="field__hint" role="status">Cargando hallazgos y procedimientos…</span>
                          )}
                          {odontogramCatalogsQuery.error && (
                            <Alert type="error">No se pudo cargar el catálogo odontológico. Actualiza el módulo e inténtalo de nuevo.</Alert>
                          )}
                          <label className="field">
                            <span className="field__label">Hallazgo (opcional)</span>
                            <select
                              className="input"
                              value={values.condition_code}
                              onChange={(event) => {
                                setValues((current) => ({ ...current, condition_code: event.target.value }));
                                setFieldErrors((current) => ({ ...current, condition_code: '' }));
                              }}
                              disabled={saving || odontogramCatalogsQuery.loading}
                            >
                              <option value="">Selecciona un hallazgo</option>
                              {conditions.map((condition) => (
                                <option key={condition.code} value={condition.code}>{condition.name}</option>
                              ))}
                            </select>
                            <FieldError error={fieldErrors.condition_code} />
                          </label>
                          <label className="field">
                            <span className="field__label">Procedimiento (opcional)</span>
                            <select
                              className="input"
                              value={values.procedure_code}
                              onChange={(event) => {
                                setValues((current) => withProcedureCode(current, event.target.value));
                                setFieldErrors((current) => ({ ...current, procedure_code: '', cups_code: '' }));
                              }}
                              disabled={saving || odontogramCatalogsQuery.loading}
                            >
                              <option value="">Selecciona un procedimiento</option>
                              {procedures.map((procedure) => (
                                <option key={procedure.code} value={procedure.code}>{procedure.name}</option>
                              ))}
                            </select>
                            <FieldError error={fieldErrors.procedure_code} />
                          </label>
                          {values.procedure_code.trim() && (
                            <div className="field">
                              <span className="field__label">
                                Código CUPS
                                <span className="field__required" aria-hidden="true">*</span>
                              </span>
                              <CupsSearch
                                id="odontogram-cups-code"
                                value={values.cups_code}
                                onChange={(code) => {
                                  setValues((v) => ({ ...v, cups_code: code }));
                                  setFieldErrors((current) => ({ ...current, cups_code: '' }));
                                }}
                                disabled={saving}
                                error={fieldErrors.cups_code}
                                placeholder="Busca el código CUPS (ej. 232102)"
                                allowNonDental={false}
                              />
                              <span className="field__hint">
                                Obligatorio cuando registras un procedimiento. Se buscan códigos odontológicos vigentes.
                              </span>
                            </div>
                          )}
                          <label className="field">
                            <span className="field__label">Notas</span>
                            <textarea className="input module-textarea" value={values.notes} onChange={(event) => { setValues((v) => ({ ...v, notes: event.target.value })); setFieldErrors((current) => ({ ...current, notes: '' })); }} disabled={saving} maxLength={FIELD_LIMITS.odontogramNotes.max} />
                            <span className="field__hint">{String(values.notes ?? '').length}/{FIELD_LIMITS.odontogramNotes.max} caracteres.</span>
                            <FieldError error={fieldErrors.notes} />
                          </label>
                          <button type="submit" className="btn btn--primary" disabled={saving || subscriptionReadOnly || Boolean(registrationWindow && !registrationWindow.allowed)}>
                            {saving ? <Spinner size={16} /> : <Icon name="tooth" size={16} />}
                            {saving ? 'Guardando…' : 'Guardar hallazgo'}
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </aside>
        </div>
      )}

      <ClarificationDialog
        open={Boolean(clarificationTarget)}
        recordLabel={clarificationTarget
          ? `Pieza ${clarificationTarget.tooth_fdi} · ${clarificationTarget.surface || 'Diente completo'}`
          : ''}
        loading={clarificationSaving}
        confirmDisabled={subscriptionReadOnly}
        error={clarificationError}
        onCancel={closeClarification}
        onSubmit={handleCreateClarification}
      />
    </>
  );
}
