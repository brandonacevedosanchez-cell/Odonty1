import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '../../components/Feedback.jsx';
import Icon from '../../components/Icon.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import { listInvoices } from '../../services/billingService.js';
import { FIELD_LIMITS } from '../../constants/fieldLimits.js';
import { PERMISSIONS } from '../../utils/permissions.js';
import { requestIfAllowed } from './billingUtils.js';
import ExpensesPanel from './ExpensesPanel.jsx';
import FinanceReportsPanel from './FinanceReportsPanel.jsx';
import InvoiceDetailPanel from './InvoiceDetailPanel.jsx';
import InvoiceForm from './InvoiceForm.jsx';
import InvoiceTable from './InvoiceTable.jsx';

const INVOICE_PAGE_SIZE_OPTIONS = [50, 100, 200];
const INVOICE_STATUSES = [
  ['pendiente', 'Pendiente'],
  ['parcial', 'Parcial'],
  ['pagada', 'Pagada'],
  ['anulada', 'Anulada'],
  ['vencidas', 'Vencidas'],
];

export default function BillingPage() {
  const { can } = usePermissions();
  const location = useLocation();
  const canView = can(PERMISSIONS.BILLING_VIEW);
  const canCreate = can(PERMISSIONS.BILLING_CREATE);
  const canManageExpenses = can(PERMISSIONS.EXPENSES_MANAGE);
  const canViewReports = can(PERMISSIONS.REPORTS_VIEW);
  const readOnly = useSubscriptionReadOnly();
  const params = new URLSearchParams(location.search);
  const patientId = params.get('patient_id') || params.get('paciente') || '';

  const availableTabs = [
    ...(canView ? [{ id: 'invoices', label: 'Facturas' }] : []),
    ...(canManageExpenses ? [{ id: 'expenses', label: 'Gastos' }] : []),
    ...(canViewReports ? [{ id: 'reports', label: 'Reportes financieros' }] : []),
  ];
  const defaultTab = canView ? 'invoices' : canManageExpenses ? 'expenses' : 'reports';
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [filters, setFilters] = useState({ status: '', from_date: '', to_date: '' });
  const [limit, setLimit] = useState(50);
  const [offset, setOffset] = useState(0);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    if (!availableTabs.some((tab) => tab.id === activeTab)) setActiveTab(defaultTab);
  }, [activeTab, defaultTab, availableTabs.length]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setAppliedQuery(query.trim());
      setOffset(0);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const invoiceQuery = useAsync(
    () => requestIfAllowed(canView, () => listInvoices({
      q: appliedQuery,
      status: filters.status === 'vencidas' ? undefined : filters.status,
      overdue: filters.status === 'vencidas' ? true : undefined,
      from_date: filters.from_date,
      to_date: filters.to_date,
      patient_id: patientId || undefined,
      limit,
      offset,
    })),
    {
      enabled: canView,
      deps: [canView, appliedQuery, filters, patientId, limit, offset],
    },
  );
  const invoices = Array.isArray(invoiceQuery.data?.data) ? invoiceQuery.data.data : [];
  const total = Number.isFinite(invoiceQuery.data?.total) ? invoiceQuery.data.total : invoices.length;
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.floor(offset / limit) + 1;

  async function handleCreated(invoice) {
    setCreateOpen(false);
    if (invoice?.id != null) setSelectedInvoiceId(invoice.id);
    await invoiceQuery.reload();
  }

  function updateInvoice(updated) {
    invoiceQuery.setData((current) => current && ({
      ...current,
      data: (current.data ?? []).map((invoice) => invoice.id === updated.id ? updated : invoice),
    }));
  }

  function clearInvoiceFilters() {
    setQuery('');
    setAppliedQuery('');
    setFilters({ status: '', from_date: '', to_date: '' });
    setOffset(0);
  }

  return (
    <>
      <PageHeader
        title="Facturación y pagos"
        description="Consulta facturas, pagos, gastos y reportes financieros de la clínica."
      />

      {availableTabs.length > 0 && (
        <div className="module-tabs billing-tabs" role="tablist" aria-label="Secciones de facturación">
          {availableTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`billing-tab-${tab.id}`}
              aria-selected={activeTab === tab.id}
              aria-controls={`billing-panel-${tab.id}`}
              className={activeTab === tab.id ? 'module-tabs__active' : ''}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {activeTab === 'invoices' && canView && (
        <section className="panel section" id="billing-panel-invoices" role="tabpanel" aria-labelledby="billing-tab-invoices">
          <div className="module-section-heading">
            <div>
              <h2 className="panel__title">Facturas</h2>
              <p className="module-muted">{total} registros</p>
            </div>
            {canCreate && (
              <div className="billing-actions">
                <button type="button" className="btn btn--primary" onClick={() => setCreateOpen(true)} disabled={readOnly}>
                  <Icon name="plus" size={16} /> Nueva factura
                </button>
                {readOnly && <span className="billing-readonly-note">Solo lectura: no se pueden crear facturas.</span>}
              </div>
            )}
          </div>

          <div className="billing-filters">
            <label className="field billing-search">
              <span className="field__label">Buscar factura o paciente</span>
              <input
                className="input"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                maxLength={FIELD_LIMITS.invoiceSearch.max}
                placeholder="Número, nombre o documento"
                aria-label="Buscar facturas"
                disabled={invoiceQuery.loading}
              />
            </label>
            <label className="field">
              <span className="field__label">Estado de pago</span>
              <select
                className="input"
                value={filters.status}
                onChange={(event) => { setFilters((current) => ({ ...current, status: event.target.value })); setOffset(0); }}
              >
                <option value="">Todos</option>
                {INVOICE_STATUSES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="field">
              <span className="field__label">Emisión desde</span>
              <input className="input" type="date" value={filters.from_date}
                onChange={(event) => { setFilters((current) => ({ ...current, from_date: event.target.value })); setOffset(0); }} />
            </label>
            <label className="field">
              <span className="field__label">Emisión hasta</span>
              <input className="input" type="date" value={filters.to_date}
                onChange={(event) => { setFilters((current) => ({ ...current, to_date: event.target.value })); setOffset(0); }} />
            </label>
            <label className="field">
              <span className="field__label">Por página</span>
              <select className="input" value={limit} onChange={(event) => { setLimit(Number(event.target.value)); setOffset(0); }}>
                {INVOICE_PAGE_SIZE_OPTIONS.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
            {(query || filters.status || filters.from_date || filters.to_date) && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={clearInvoiceFilters}>Limpiar filtros</button>
            )}
          </div>
          {patientId && (
            <p className="billing-filter-chip">
              Filtradas por paciente #{patientId} desde el enlace
            </p>
          )}

          {invoiceQuery.loading && <LoadingState message="Cargando facturas…" />}
          {!invoiceQuery.loading && invoiceQuery.error && (
            <ErrorState
              title={invoiceQuery.errorObject?.status === 404 ? 'No encontrado' : 'No se pudieron cargar las facturas'}
              message={invoiceQuery.error}
              onRetry={() => invoiceQuery.reload()}
            />
          )}
          {!invoiceQuery.loading && !invoiceQuery.error && invoices.length === 0 && (
            <EmptyState
              icon="credit-card"
              title={appliedQuery ? 'Sin coincidencias' : 'No hay facturas para mostrar'}
              text="Ajusta los filtros o crea una nueva factura."
            />
          )}
          {!invoiceQuery.loading && !invoiceQuery.error && invoices.length > 0 && (
            <InvoiceTable invoices={invoices} onSelect={(invoice) => setSelectedInvoiceId(invoice.id)} />
          )}

          <div className="billing-pagination" role="navigation" aria-label="Paginación de facturas">
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => setOffset(Math.max(0, offset - limit))} disabled={offset === 0 || invoiceQuery.loading}>
              Anterior
            </button>
            <span>Página {page} de {pages} · {total} facturas</span>
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => setOffset(offset + limit)} disabled={offset + limit >= total || invoiceQuery.loading}>
              Siguiente
            </button>
          </div>
          {selectedInvoiceId != null && (
            <InvoiceDetailPanel invoiceId={selectedInvoiceId} onUpdated={updateInvoice} />
          )}
        </section>
      )}

      {activeTab === 'expenses' && canManageExpenses && (
        <div id="billing-panel-expenses" role="tabpanel" aria-labelledby="billing-tab-expenses">
          <ExpensesPanel />
        </div>
      )}

      {activeTab === 'reports' && canViewReports && (
        <div id="billing-panel-reports" role="tabpanel" aria-labelledby="billing-tab-reports">
          <FinanceReportsPanel />
        </div>
      )}

      {createOpen && canCreate && (
        <InvoiceForm
          readOnly={readOnly}
          onCancel={() => setCreateOpen(false)}
          onCreated={handleCreated}
        />
      )}
    </>
  );
}
