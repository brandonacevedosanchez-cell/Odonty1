import { useState } from 'react';
import { Alert, EmptyState, ErrorState, LoadingState } from '../../components/Feedback.jsx';
import Icon from '../../components/Icon.jsx';
import { FIELD_LIMITS } from '../../constants/fieldLimits.js';
import { PREVIEW_MODE } from '../../config/preview.js';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { listClinicalHistoryAccessLog } from '../../services/clinicalHistoryService.js';
import { formatBogotaDateTime } from '../../utils/format.js';
import { getPermissions, PERMISSIONS, roleLabel } from '../../utils/permissions.js';
import { clinicalHistoryAccessActionLabel } from '../../utils/clinicalHistoryAccessLog.js';

const PAGE_SIZE = 50;
const EMPTY_FILTERS = { patient_id: '', user_id: '', from_date: '', to_date: '' };

function patientLabel(event) {
  const name = event.patient_name ?? event.patient_full_name;
  return name || `Paciente #${event.patient_id ?? '—'}`;
}

function userLabel(event) {
  const name = event.user_name ?? event.user_full_name ?? event.user_email;
  return name || `Usuario #${event.user_id ?? '—'}`;
}

export default function ClinicalHistoryAccessLogPanel() {
  const { user } = usePermissions();
  const canView = getPermissions(user).includes(PERMISSIONS.CLINICAL_HISTORY_AUDIT);
  const [draft, setDraft] = useState(EMPTY_FILTERS);
  const [applied, setApplied] = useState(EMPTY_FILTERS);
  const [offset, setOffset] = useState(0);
  const [filterError, setFilterError] = useState('');

  const accessQuery = useAsync(
    () => listClinicalHistoryAccessLog({
      patientId: applied.patient_id ? Number(applied.patient_id) : undefined,
      userId: applied.user_id ? Number(applied.user_id) : undefined,
      fromDate: applied.from_date,
      toDate: applied.to_date,
      limit: PAGE_SIZE,
      offset,
    }),
    { enabled: canView && !PREVIEW_MODE, deps: [applied, offset, canView] },
  );
  const events = Array.isArray(accessQuery.data?.data) ? accessQuery.data.data : [];
  const total = Number.isFinite(accessQuery.data?.total) ? accessQuery.data.total : null;
  const canNext = total == null ? events.length === PAGE_SIZE : offset + events.length < total;

  function update(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
    setFilterError('');
  }

  function applyFilters(event) {
    event.preventDefault();
    for (const field of ['patient_id', 'user_id']) {
      const value = draft[field];
      if (value && (!/^[1-9]\d*$/.test(value) || value.length > FIELD_LIMITS.numericId.max)) {
        setFilterError('Los ID deben ser enteros positivos de máximo 10 dígitos.');
        return;
      }
    }
    if (draft.from_date && draft.to_date && draft.from_date > draft.to_date) {
      setFilterError('La fecha inicial no puede ser posterior a la fecha final.');
      return;
    }
    setApplied({ ...draft });
    setOffset(0);
    setFilterError('');
  }

  if (!canView) return null;

  return (
    <section className="panel section" aria-labelledby="clinical-access-log-title">
      <div className="module-section-heading">
        <div>
          <h2 className="panel__title" id="clinical-access-log-title">Registro de accesos a historia clínica</h2>
          <p className="module-muted">Consulta quién accedió a historias, consultas, odontogramas y alertas.</p>
        </div>
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => accessQuery.reload()} disabled={accessQuery.loading || PREVIEW_MODE}>
          <Icon name="refresh" size={15} /> Actualizar
        </button>
      </div>

      {PREVIEW_MODE && <Alert type="info">El registro de accesos no está disponible en la vista previa.</Alert>}

      <form className="form" onSubmit={applyFilters}>
        <div className="module-form-grid">
          <label className="field">
            <span className="field__label">ID del paciente</span>
            <input
              className="input"
              inputMode="numeric"
              maxLength={FIELD_LIMITS.numericId.max}
              value={draft.patient_id}
              onChange={(event) => {
                if (/^\d*$/.test(event.target.value)) update('patient_id', event.target.value);
              }}
            />
          </label>
          <label className="field">
            <span className="field__label">ID del usuario</span>
            <input
              className="input"
              inputMode="numeric"
              maxLength={FIELD_LIMITS.numericId.max}
              value={draft.user_id}
              onChange={(event) => {
                if (/^\d*$/.test(event.target.value)) update('user_id', event.target.value);
              }}
            />
          </label>
          <label className="field">
            <span className="field__label">Desde</span>
            <input className="input" type="date" value={draft.from_date} onChange={(event) => update('from_date', event.target.value)} />
          </label>
          <label className="field">
            <span className="field__label">Hasta</span>
            <input className="input" type="date" value={draft.to_date} onChange={(event) => update('to_date', event.target.value)} />
          </label>
        </div>
        {filterError && <Alert type="error">{filterError}</Alert>}
        <div className="form__actions">
          <button type="button" className="btn btn--secondary" onClick={() => {
            setDraft(EMPTY_FILTERS);
            setApplied(EMPTY_FILTERS);
            setOffset(0);
            setFilterError('');
          }}>
            Limpiar filtros
          </button>
          <button type="submit" className="btn btn--primary" disabled={accessQuery.loading || PREVIEW_MODE}>
            <Icon name="search" size={16} /> Aplicar filtros
          </button>
        </div>
      </form>

      <p className="module-muted section">
        {total == null ? `${events.length} registros en esta página` : `${total} registros`}
      </p>
      {accessQuery.loading && <LoadingState message="Cargando registro de accesos…" />}
      {!accessQuery.loading && accessQuery.error && (
        <ErrorState message={accessQuery.error} onRetry={() => accessQuery.reload()} title="No se pudo cargar el registro de accesos" />
      )}
      {!PREVIEW_MODE && !accessQuery.loading && !accessQuery.error && events.length === 0 && (
        <EmptyState icon="audit" title="Sin registros" text="No hay accesos que coincidan con los filtros." />
      )}
      {!accessQuery.loading && !accessQuery.error && events.length > 0 && (
        <div className="table-wrap">
          <table className="table table--responsive">
            <thead>
              <tr>
                <th scope="col">Fecha</th>
                <th scope="col">Paciente</th>
                <th scope="col">Usuario y rol</th>
                <th scope="col">Acción</th>
                <th scope="col">IP</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id}>
                  <td data-label="Fecha" className="cell-nowrap">
                    {formatBogotaDateTime(event.local_datetime || event.created_at || event.occurred_at || event.timestamp)}
                  </td>
                  <td data-label="Paciente">{patientLabel(event)}</td>
                  <td data-label="Usuario y rol">
                    <span>{userLabel(event)}</span>
                    <span className="module-muted">{roleLabel(event.user_role ?? event.role)}</span>
                  </td>
                  <td data-label="Acción">{clinicalHistoryAccessActionLabel(event.action)}</td>
                  <td data-label="IP" className="cell-nowrap">{event.ip_address || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="audit-pagination">
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))} disabled={offset === 0 || accessQuery.loading}>
          Anterior
        </button>
        <span className="module-muted">Página {Math.floor(offset / PAGE_SIZE) + 1}</span>
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => setOffset(offset + PAGE_SIZE)} disabled={!canNext || accessQuery.loading}>
          Siguiente
        </button>
      </div>
    </section>
  );
}
