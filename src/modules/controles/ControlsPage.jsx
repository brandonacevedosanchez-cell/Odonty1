import { useState } from 'react';
import { Alert, EmptyState, ErrorState, LoadingState } from '../../components/Feedback.jsx';
import Icon from '../../components/Icon.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import { FIELD_LIMITS } from '../../constants/fieldLimits.js';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import { listControls } from '../../services/controlsService.js';
import { getPermissions, PERMISSIONS } from '../../utils/permissions.js';
import { CONTROL_STATUSES, controlDueMeta, controlStatusLabel } from '../../utils/controls.js';
import ControlDialog from './ControlDialog.jsx';

const PAGE_SIZE = 50;
const EMPTY_FILTERS = { patient_id: '', status: '', from_date: '', to_date: '' };

function controlPatientName(control) {
  return control?.patient_name || control?.patient_full_name || `Paciente #${control?.patient_id ?? '—'}`;
}

export default function ControlsPage() {
  const { user } = usePermissions();
  const permissions = getPermissions(user);
  const canView = permissions.includes(PERMISSIONS.CONTROLS_VIEW);
  const canCreate = permissions.includes(PERMISSIONS.CONTROLS_CREATE);
  const canEdit = permissions.includes(PERMISSIONS.CONTROLS_EDIT);
  const canManage = canCreate || canEdit;
  const readOnly = useSubscriptionReadOnly();
  const [draft, setDraft] = useState(EMPTY_FILTERS);
  const [applied, setApplied] = useState(EMPTY_FILTERS);
  const [offset, setOffset] = useState(0);
  const [filterError, setFilterError] = useState('');
  const [dialog, setDialog] = useState(null);
  const [saveNotice, setSaveNotice] = useState('');

  const controlsQuery = useAsync(
    () => listControls({
      patientId: applied.patient_id ? Number(applied.patient_id) : undefined,
      status: applied.status,
      fromDate: applied.from_date,
      toDate: applied.to_date,
      limit: PAGE_SIZE,
      offset,
    }),
    { enabled: canView, deps: [applied, offset] },
  );

  const controls = Array.isArray(controlsQuery.data?.data) ? controlsQuery.data.data : [];
  const total = Number.isFinite(controlsQuery.data?.total) ? controlsQuery.data.total : null;
  const canNext = total == null ? controls.length === PAGE_SIZE : offset + controls.length < total;

  function updateFilter(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
    setFilterError('');
  }

  function applyFilters(event) {
    event.preventDefault();
    if (draft.patient_id && (!/^[1-9]\d*$/.test(draft.patient_id) || draft.patient_id.length > FIELD_LIMITS.numericId.max)) {
      setFilterError('El ID del paciente debe ser un entero positivo de máximo 10 dígitos.');
      return;
    }
    if (draft.from_date && draft.to_date && draft.from_date > draft.to_date) {
      setFilterError('La fecha inicial no puede ser posterior a la fecha final.');
      return;
    }
    setApplied({ ...draft });
    setOffset(0);
    setFilterError('');
  }

  async function handleSaved() {
    setDialog(null);
    setSaveNotice('El control se guardó correctamente.');
    if (canView) await controlsQuery.reload();
  }

  return (
    <>
      <PageHeader
        title="Controles"
        description="Programa y consulta los controles de seguimiento de los pacientes."
        actions={canCreate ? (
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => { setDialog({ mode: 'create' }); setSaveNotice(''); }}
            disabled={readOnly}
            title={readOnly ? 'Tu suscripción está en solo lectura. Revisa Configuración.' : undefined}
          >
            <Icon name="plus" size={16} /> Crear control
          </button>
        ) : null}
      />

      {canManage && readOnly && (
        <p className="field__error section">Solo lectura: no se pueden crear ni editar controles. Revisa Configuración.</p>
      )}
      {saveNotice && <Alert type="success">{saveNotice}</Alert>}

      {!canView && (
        <section className="panel section">
          <p className="module-muted">
            {canCreate
              ? 'Puedes crear controles, pero no tienes controls.view para consultar el listado.'
              : 'No tienes controls.view para consultar el listado de controles.'}
          </p>
        </section>
      )}

      {canView && (
        <>
          <section className="panel section" aria-labelledby="controls-filters-title">
            <h2 className="panel__title" id="controls-filters-title">Filtros</h2>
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
                      if (/^\d*$/.test(event.target.value)) updateFilter('patient_id', event.target.value);
                    }}
                    placeholder="Todos"
                  />
                </label>
                <label className="field">
                  <span className="field__label">Estado</span>
                  <select className="input" value={draft.status} onChange={(event) => updateFilter('status', event.target.value)}>
                    <option value="">Todos</option>
                    {CONTROL_STATUSES.map((status) => (
                      <option key={status} value={status}>{controlStatusLabel(status)}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="field__label">Desde</span>
                  <input className="input" type="date" value={draft.from_date} onChange={(event) => updateFilter('from_date', event.target.value)} />
                </label>
                <label className="field">
                  <span className="field__label">Hasta</span>
                  <input className="input" type="date" value={draft.to_date} onChange={(event) => updateFilter('to_date', event.target.value)} />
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
                <button type="submit" className="btn btn--primary" disabled={controlsQuery.loading}>
                  <Icon name="search" size={16} /> Aplicar filtros
                </button>
              </div>
            </form>
          </section>

          <section className="panel section" aria-labelledby="controls-list-title">
            <div className="module-section-heading">
              <div>
                <h2 className="panel__title" id="controls-list-title">Listado de controles</h2>
                <p className="module-muted">
                  {total == null ? `${controls.length} controles en esta página` : `${total} controles`}
                </p>
              </div>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => controlsQuery.reload()} disabled={controlsQuery.loading}>
                <Icon name="refresh" size={15} /> Actualizar
              </button>
            </div>

            {controlsQuery.loading && <LoadingState message="Cargando controles…" />}
            {!controlsQuery.loading && controlsQuery.error && (
              <ErrorState message={controlsQuery.error} onRetry={() => controlsQuery.reload()} title="No se pudieron cargar los controles" />
            )}
            {!controlsQuery.loading && !controlsQuery.error && controls.length === 0 && (
              <EmptyState icon="clock" title="Sin controles" text="No hay controles que coincidan con los filtros." />
            )}
            {!controlsQuery.loading && !controlsQuery.error && controls.length > 0 && (
              <div className="table-wrap">
                <table className="table table--responsive">
                  <thead>
                    <tr>
                      <th scope="col">Paciente</th>
                      <th scope="col">Motivo</th>
                      <th scope="col">Fecha</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Días</th>
                      {canEdit && <th scope="col">Acciones</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {controls.map((control) => {
                      const due = controlDueMeta(control);
                      return (
                        <tr key={control.id}>
                          <td data-label="Paciente">
                            <span className="cell-strong">{controlPatientName(control)}</span>
                            {control.patient_document && <span className="module-muted">{control.patient_document}</span>}
                          </td>
                          <td data-label="Motivo" className="cell-wrap" title={control.reason || ''}>{control.reason || 'Control'}</td>
                          <td data-label="Fecha" className="cell-nowrap">{String(control.due_date ?? '').slice(0, 10) || '—'}</td>
                          <td data-label="Estado"><span className="badge badge--neutral">{controlStatusLabel(control.status)}</span></td>
                          <td data-label="Días"><span className={`badge ${due.tone}`}>{due.label}</span></td>
                          {canEdit && (
                            <td data-label="Acciones">
                              <button
                                type="button"
                                className="btn btn--ghost btn--sm"
                                onClick={() => { setDialog({ mode: 'edit', control }); setSaveNotice(''); }}
                                disabled={readOnly}
                                title={readOnly ? 'Tu suscripción está en solo lectura. Revisa Configuración.' : 'Editar control'}
                              >
                                <Icon name="edit" size={15} /> Editar
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="audit-pagination">
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))} disabled={offset === 0 || controlsQuery.loading}>
                Anterior
              </button>
              <span className="module-muted">Página {Math.floor(offset / PAGE_SIZE) + 1}</span>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => setOffset(offset + PAGE_SIZE)} disabled={!canNext || controlsQuery.loading}>
                Siguiente
              </button>
            </div>
          </section>
        </>
      )}

      <ControlDialog
        open={Boolean(dialog)}
        mode={dialog?.mode}
        control={dialog?.control}
        onClose={() => setDialog(null)}
        onSaved={handleSaved}
      />
    </>
  );
}
