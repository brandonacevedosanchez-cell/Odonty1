import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert, EmptyState, ErrorState, LoadingState, Spinner } from '../../components/Feedback.jsx';
import Icon from '../../components/Icon.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import UnavailableNotice from '../../components/UnavailableNotice.jsx';
import { PREVIEW_AUDIT_LOG, PREVIEW_MODE } from '../../config/preview.js';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import {
  AUDIT_PAGE_SIZE,
  exportAuditEvents,
  listAuditActions,
  listAuditCategories,
  listAuditEvents,
} from '../../services/auditService.js';
import { listUsers } from '../../services/usersService.js';
import { isUnavailableError } from '../../utils/apiAvailability.js';
import { getErrorMessage } from '../../utils/errors.js';
import { formatBogotaDateTime } from '../../utils/format.js';
import { auditActionLabel, auditCategoryLabel } from '../../utils/auditLabels.js';
import ClinicalHistoryAccessLogPanel from './ClinicalHistoryAccessLogPanel.jsx';
import { FIELD_LIMITS } from '../../constants/fieldLimits.js';
import { getPermissions, PERMISSIONS, ROLES, roleLabel } from '../../utils/permissions.js';

const ENTITY_LABELS = {
  user: 'Usuario',
  patient: 'Paciente',
  appointment: 'Cita',
  invoice: 'Factura',
  expense: 'Gasto',
  control: 'Control',
  clinic: 'Clínica',
  consent: 'Autorización',
  consent_policy: 'Política de datos',
  policy: 'Política de datos',
  clinical_entry: 'Consulta',
  odontogram_entry: 'Odontograma',
};

const EMPTY_FILTERS = {
  from_date: '',
  to_date: '',
  user_id: '',
  category: '',
  action: '',
  q: '',
  clinic_id: '',
  entity_type: '',
  entity_id: '',
};

function readInitialFilters(searchParams) {
  return {
    ...EMPTY_FILTERS,
    from_date: searchParams.get('from_date') ?? '',
    to_date: searchParams.get('to_date') ?? '',
    user_id: searchParams.get('user_id') ?? '',
    category: searchParams.get('category') ?? '',
    action: searchParams.get('action') ?? '',
    q: searchParams.get('q') ?? '',
    clinic_id: searchParams.get('clinic_id') ?? '',
    entity_type: searchParams.get('entity_type') ?? '',
    entity_id: searchParams.get('entity_id') ?? '',
  };
}

function detailText(detail) {
  if (detail == null || detail === '') return '—';
  if (typeof detail === 'string') return detail;
  try {
    return JSON.stringify(detail, null, 2);
  } catch {
    return String(detail);
  }
}

function entityLabel(event) {
  const label = ENTITY_LABELS[event.entity_type] ?? event.entity_type ?? '—';
  return event.entity_id != null ? `${label} #${event.entity_id}` : label;
}

export default function AuditPage() {
  const [searchParams] = useSearchParams();
  const { role, user } = usePermissions();
  const userPermissions = getPermissions(user);
  const canView = userPermissions.includes(PERMISSIONS.AUDIT_VIEW);
  const canViewClinicalAccess = userPermissions.includes(PERMISSIONS.CLINICAL_HISTORY_AUDIT);
  const isSuperAdmin = role === ROLES.SUPER_ADMIN;

  const [activeTab, setActiveTab] = useState(canView ? 'general' : 'access');
  const [draft, setDraft] = useState(() => readInitialFilters(searchParams));
  const [applied, setApplied] = useState(() => readInitialFilters(searchParams));
  const [offset, setOffset] = useState(0);
  const [filterError, setFilterError] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState('');

  const eventsQuery = useAsync(
    () => listAuditEvents({ ...applied, limit: AUDIT_PAGE_SIZE, offset }),
    { enabled: canView && !PREVIEW_MODE, deps: [applied, offset, canView] },
  );
  const categoriesQuery = useAsync(listAuditCategories, { enabled: canView && !PREVIEW_MODE });
  const actionsQuery = useAsync(listAuditActions, { enabled: canView && !PREVIEW_MODE });
  const usersQuery = useAsync(() => listUsers({ limit: 200 }), { enabled: canView && !PREVIEW_MODE });

  const previewEvents = useMemo(() => PREVIEW_AUDIT_LOG.map((record) => ({
    ...record,
    action_label: record.action,
    category: 'Usuarios',
    user_name: 'Usuario de demostración',
    user_email: 'demo@odonty.local',
    user_role: 'super_admin',
    local_datetime: record.created_at,
    entity_type: 'user',
    entity_id: record.user_id,
    ip_address: '127.0.0.1',
    user_agent: 'Vista previa',
  })), []);

  const events = PREVIEW_MODE
    ? previewEvents
    : (Array.isArray(eventsQuery.data?.data) ? eventsQuery.data.data : []);
  const total = PREVIEW_MODE
    ? previewEvents.length
    : (Number.isFinite(eventsQuery.data?.total) ? eventsQuery.data.total : null);
  const categories = Array.isArray(categoriesQuery.data) ? categoriesQuery.data : [];
  const actions = Array.isArray(actionsQuery.data) ? actionsQuery.data : [];
  const users = Array.isArray(usersQuery.data?.data) ? usersQuery.data.data : [];
  const filteredActions = useMemo(
    () => (draft.category ? actions.filter((action) => action.category === draft.category) : actions),
    [actions, draft.category],
  );
  const selected = events.find((event) => event.id === selectedId) ?? null;
  const unavailable = isUnavailableError(eventsQuery.errorObject);
  const hasEntityFilter = Boolean(applied.entity_type || applied.entity_id);

  function update(field, value) {
    setDraft((current) => {
      const next = { ...current, [field]: value };
      if (field === 'category') next.action = '';
      return next;
    });
    setFilterError('');
  }

  function applyFilters(event) {
    event?.preventDefault();
    for (const field of ['category', 'action']) {
      if (String(draft[field] ?? '').length > FIELD_LIMITS.auditFilter.max) {
        setFilterError(`${field === 'category' ? 'La categoría' : 'La acción'} debe tener máximo ${FIELD_LIMITS.auditFilter.max} caracteres.`);
        return;
      }
    }
    if (String(draft.q ?? '').length > FIELD_LIMITS.searchQuery.max) {
      setFilterError(`La búsqueda debe tener máximo ${FIELD_LIMITS.searchQuery.max} caracteres.`);
      return;
    }
    for (const field of ['user_id', 'clinic_id']) {
      const id = String(draft[field] ?? '').trim();
      if (id && (!/^\d+$/.test(id) || Number(id) < 1 || !Number.isSafeInteger(Number(id))
        || id.length > FIELD_LIMITS.numericId.max)) {
        setFilterError('El ID debe ser un entero positivo de máximo 10 dígitos.');
        return;
      }
    }
    if (draft.from_date && draft.to_date && draft.from_date > draft.to_date) {
      setFilterError('La fecha inicial no puede ser posterior a la fecha final.');
      return;
    }
    const next = { ...draft };
    if (next.entity_type === '') next.entity_id = '';
    setApplied(next);
    setOffset(0);
    setSelectedId(null);
    setFilterError('');
  }

  function clearFilters() {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setOffset(0);
    setSelectedId(null);
    setFilterError('');
  }

  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    setExportNotice('');
    try {
      const blob = await exportAuditEvents(applied);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'auditoria.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      setExportNotice(isUnavailableError(error) ? '' : getErrorMessage(error));
      if (isUnavailableError(error)) setExportNotice('Esta función aún no está disponible en este servidor.');
    } finally {
      setExporting(false);
    }
  }

  const pageStart = total === 0 ? 0 : offset + 1;
  const pageEnd = offset + events.length;
  const canPrev = offset > 0;
  const canNext = total == null ? events.length === AUDIT_PAGE_SIZE : offset + events.length < total;

  return (
    <>
      <PageHeader
        title="Auditoría"
        description={activeTab === 'access'
          ? 'Consulta los accesos a historias clínicas y datos clínicos de pacientes.'
          : 'Bitácora de acciones de la clínica: quién hizo qué, sobre qué registro, cuándo y desde dónde.'}
        actions={canView && activeTab === 'general' ? (
          <>
            <button type="button" className="btn btn--secondary" onClick={() => eventsQuery.reload()} disabled={eventsQuery.loading}>
              <Icon name="refresh" size={16} /> Actualizar
            </button>
            <button type="button" className="btn btn--primary" onClick={handleExport} disabled={exporting || unavailable || PREVIEW_MODE}>
              {exporting ? <Spinner size={16} /> : <Icon name="download" size={16} />}
              {exporting ? 'Descargando…' : 'Descargar CSV'}
            </button>
          </>
        ) : null}
      />

      {canView && canViewClinicalAccess && (
        <div className="module-tabs section" role="tablist" aria-label="Secciones de auditoría">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'general'}
            className={activeTab === 'general' ? 'module-tabs__active' : ''}
            onClick={() => setActiveTab('general')}
          >
            Auditoría general
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'access'}
            className={activeTab === 'access' ? 'module-tabs__active' : ''}
            onClick={() => setActiveTab('access')}
          >
            Accesos a historia clínica
          </button>
        </div>
      )}

      {canView && (!canViewClinicalAccess || activeTab === 'general') && (
        <>
      {exportNotice && <Alert type="error">{exportNotice}</Alert>}

      <section className="panel section" aria-labelledby="audit-filters-heading">
        <h2 className="panel__title" id="audit-filters-heading">Filtros</h2>
        <form className="form" onSubmit={applyFilters}>
          <div className="module-form-grid audit-filters">
            <label className="field">
              <span className="field__label">Desde</span>
              <input className="input" type="date" value={draft.from_date} onChange={(event) => update('from_date', event.target.value)} />
            </label>
            <label className="field">
              <span className="field__label">Hasta</span>
              <input className="input" type="date" value={draft.to_date} onChange={(event) => update('to_date', event.target.value)} />
            </label>
            <label className="field">
              <span className="field__label">Categoría</span>
              {categories.length > 0 ? (
                <select className="input" value={draft.category} onChange={(event) => update('category', event.target.value)}>
                  <option value="">Todas</option>
                  {categories.map((category) => <option key={category} value={category}>{auditCategoryLabel(category)}</option>)}
                </select>
              ) : (
                <input className="input" value={draft.category} maxLength={FIELD_LIMITS.auditFilter.max} onChange={(event) => update('category', event.target.value)} placeholder="Sesion, Citas…" />
              )}
            </label>
            <label className="field">
              <span className="field__label">Acción</span>
              {actions.length > 0 ? (
                <select className="input" value={draft.action} onChange={(event) => update('action', event.target.value)}>
                  <option value="">Todas</option>
                  {filteredActions.map((action) => (
                    <option key={action.code} value={action.code}>{auditActionLabel(action.code, action.label)}</option>
                  ))}
                </select>
              ) : (
                <input className="input" value={draft.action} maxLength={FIELD_LIMITS.auditFilter.max} onChange={(event) => update('action', event.target.value)} placeholder="APPOINTMENT_CANCELLED" />
              )}
            </label>
            <label className="field">
              <span className="field__label">Usuario</span>
              {users.length > 0 ? (
                <select className="input" value={draft.user_id} onChange={(event) => update('user_id', event.target.value)}>
                  <option value="">Todos</option>
                  {users.map((item) => (
                    <option key={item.id} value={item.id}>{item.full_name} · {item.email}</option>
                  ))}
                </select>
              ) : (
                <input
                  className="input"
                  inputMode="numeric"
                  maxLength={FIELD_LIMITS.numericId.max}
                  value={draft.user_id}
                  onChange={(event) => {
                    if (/^\d*$/.test(event.target.value)) update('user_id', event.target.value);
                  }}
                  placeholder="ID de usuario"
                />
              )}
            </label>
            <label className="field module-form-grid__wide">
              <span className="field__label">Buscar</span>
              <input
                className="input"
                type="search"
                value={draft.q}
                onChange={(event) => update('q', event.target.value)}
                placeholder="Detalle, nombre, correo o IP"
                maxLength={FIELD_LIMITS.searchQuery.max}
              />
            </label>
            {isSuperAdmin && (
              <label className="field">
                <span className="field__label">ID de clínica</span>
                <input className="input" inputMode="numeric" maxLength={FIELD_LIMITS.numericId.max} value={draft.clinic_id} onChange={(event) => {
                  if (/^\d*$/.test(event.target.value)) update('clinic_id', event.target.value);
                }} />
              </label>
            )}
          </div>

          {hasEntityFilter && (
            <div className="audit-entity-chip">
              <span>
                Historial de cambios de {ENTITY_LABELS[applied.entity_type] ?? applied.entity_type}
                {applied.entity_id ? ` #${applied.entity_id}` : ''}
              </span>
              <button type="button" className="link-button" onClick={() => { update('entity_type', ''); update('entity_id', ''); setApplied((current) => ({ ...current, entity_type: '', entity_id: '' })); setOffset(0); }}>
                Quitar filtro
              </button>
            </div>
          )}

          {filterError && <Alert type="error">{filterError}</Alert>}
          <div className="form__actions">
            <button type="button" className="btn btn--secondary" onClick={clearFilters}>Limpiar filtros</button>
            <button type="submit" className="btn btn--primary" disabled={eventsQuery.loading}>
              <Icon name="search" size={16} /> Aplicar filtros
            </button>
          </div>
        </form>
      </section>

      <section className="panel section" aria-labelledby="audit-results-heading">
        <div className="module-section-heading">
          <div>
            <h2 className="panel__title" id="audit-results-heading">Eventos</h2>
            <p className="module-muted">
              {total == null
                ? `${events.length} eventos en esta página`
                : `${total} eventos · mostrando ${pageStart}–${pageEnd}`}
            </p>
          </div>
        </div>

        {eventsQuery.loading && <LoadingState message="Cargando auditoría…" showSlowNotice={false} />}
        {!eventsQuery.loading && unavailable && <UnavailableNotice />}
        {!eventsQuery.loading && eventsQuery.error && !unavailable && (
          <ErrorState message={eventsQuery.error} onRetry={() => eventsQuery.reload()} title="No se pudo cargar la auditoría" />
        )}
        {!eventsQuery.loading && !eventsQuery.error && events.length === 0 && (
          <EmptyState icon="audit" title="Sin registros" text="No hay eventos que coincidan con los filtros." />
        )}

        {!eventsQuery.loading && !eventsQuery.error && events.length > 0 && (
          <div className="table-wrap">
            <table className="table table--responsive audit-table">
              <thead>
                <tr>
                  <th scope="col">Fecha y hora</th>
                  <th scope="col">Usuario</th>
                  <th scope="col">Acción</th>
                  <th scope="col">Registro</th>
                  <th scope="col">IP</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr
                    key={event.id}
                    className={`audit-row ${selectedId === event.id ? 'audit-row--selected' : ''}`.trim()}
                    tabIndex={0}
                    aria-expanded={selectedId === event.id}
                    onClick={() => setSelectedId(selectedId === event.id ? null : event.id)}
                    onKeyDown={(keyEvent) => {
                      if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
                        keyEvent.preventDefault();
                        setSelectedId(selectedId === event.id ? null : event.id);
                      }
                    }}
                  >
                    <td data-label="Fecha y hora" className="cell-nowrap">
                      {formatBogotaDateTime(event.local_datetime || event.created_at)}
                    </td>
                    <td data-label="Usuario">
                      <span className="audit-user">{event.user_name || event.user_email || `Usuario ${event.user_id ?? '—'}`}</span>
                      <span className="module-muted">{roleLabel(event.user_role)}</span>
                    </td>
                    <td data-label="Acción">
                      <span className="badge badge--info">{auditActionLabel(event.action, event.action_label)}</span>
                      {event.category && <span className="module-muted">{auditCategoryLabel(event.category)}</span>}
                    </td>
                    <td data-label="Registro">{entityLabel(event)}</td>
                    <td data-label="IP" className="cell-nowrap">{event.ip_address || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="audit-pagination">
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => setOffset(Math.max(0, offset - AUDIT_PAGE_SIZE))} disabled={!canPrev || eventsQuery.loading}>
            Anterior
          </button>
          <span className="module-muted">Página {Math.floor(offset / AUDIT_PAGE_SIZE) + 1}</span>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => setOffset(offset + AUDIT_PAGE_SIZE)} disabled={!canNext || eventsQuery.loading}>
            Siguiente
          </button>
        </div>

        {selected && (
          <aside className="audit-detail" aria-label="Detalle del evento">
            <div className="module-section-heading">
              <h3 className="panel__title">Detalle del evento #{selected.id}</h3>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setSelectedId(null)}>Cerrar</button>
            </div>
            <dl className="details">
              <div className="detail"><dt>Acción</dt><dd>{auditActionLabel(selected.action, selected.action_label)} ({selected.action})</dd></div>
              <div className="detail"><dt>Categoría</dt><dd>{auditCategoryLabel(selected.category) || '—'}</dd></div>
              <div className="detail"><dt>Usuario</dt><dd>{selected.user_name || '—'} · {selected.user_email || '—'} · {roleLabel(selected.user_role)}</dd></div>
              <div className="detail"><dt>Clínica</dt><dd>{selected.clinic_name || selected.clinic_id || '—'}</dd></div>
              <div className="detail"><dt>Registro</dt><dd>{entityLabel(selected)}</dd></div>
              <div className="detail"><dt>Cuándo (Bogotá)</dt><dd>{formatBogotaDateTime(selected.local_datetime || selected.created_at)}</dd></div>
              <div className="detail"><dt>Cuándo (UTC)</dt><dd>{selected.created_at || '—'}</dd></div>
              <div className="detail"><dt>IP</dt><dd>{selected.ip_address || '—'}</dd></div>
              <div className="detail"><dt>Navegador</dt><dd className="cell-wrap">{selected.user_agent || '—'}</dd></div>
              <div className="detail"><dt>Detalle</dt><dd className="cell-wrap"><pre className="audit-detail__json">{detailText(selected.detail)}</pre></dd></div>
            </dl>
          </aside>
        )}
      </section>
        </>
      )}

      {canViewClinicalAccess && (!canView || activeTab === 'access') && (
        <ClinicalHistoryAccessLogPanel />
      )}
    </>
  );
}
