import { useState } from 'react';
import { Alert, ErrorState, LoadingState } from '../../components/Feedback.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import {
  getExpensesByCategory,
  getFinanceSeries,
  getFinanceSummary,
  getPaymentMethods,
} from '../../services/reportsService.js';
import { PERMISSIONS } from '../../utils/permissions.js';
import { formatCop, requestIfAllowed } from './billingUtils.js';
import {
  ExpensesByCategoryChart,
  FinanceSeriesChart,
  PaymentMethodsChart,
} from '../dashboard/DashboardCharts.jsx';

function changeLabel(change) {
  if (!change || typeof change !== 'object' || change.percent == null) return '';
  const percent = Number(change.percent);
  if (!Number.isFinite(percent)) return '';
  const sign = percent > 0 ? '+' : '';
  const trend = change.trend === 'subio' ? 'subió'
    : change.trend === 'bajo' ? 'bajó'
      : change.trend === 'igual' ? 'sin cambio' : '';
  return `${sign}${percent}%${trend ? ` · ${trend}` : ''}`;
}

function periodLabel(period) {
  if (typeof period === 'string') return period;
  if (!period || typeof period !== 'object') return '';
  if (typeof period.label === 'string') return period.label;
  const from = period.from_date ?? period.from;
  const to = period.to_date ?? period.to;
  if (from && to) return `${from} a ${to}`;
  return '';
}

function SummaryCard({ label, value }) {
  return (
    <article className="billing-summary-card">
      <h3>{label}</h3>
      <strong>{formatCop(value?.current ?? value)}</strong>
      {changeLabel(value) && <span className="module-muted">{changeLabel(value)} respecto al periodo anterior</span>}
    </article>
  );
}

export default function FinanceReportsPanel() {
  const { can } = usePermissions();
  const canView = can(PERMISSIONS.REPORTS_VIEW);
  const [filters, setFilters] = useState({ from_date: '', to_date: '', group_by: 'day' });
  const summaryQuery = useAsync(
    () => requestIfAllowed(canView, () => getFinanceSummary(filters)),
    { enabled: canView, deps: [canView, filters.from_date, filters.to_date] },
  );
  const seriesQuery = useAsync(
    () => requestIfAllowed(canView, () => getFinanceSeries(filters)),
    { enabled: canView, deps: [canView, filters.from_date, filters.to_date, filters.group_by] },
  );
  const paymentMethodsQuery = useAsync(
    () => requestIfAllowed(canView, () => getPaymentMethods(filters)),
    { enabled: canView, deps: [canView, filters.from_date, filters.to_date] },
  );
  const expensesCategoryQuery = useAsync(
    () => requestIfAllowed(canView, () => getExpensesByCategory(filters)),
    { enabled: canView, deps: [canView, filters.from_date, filters.to_date] },
  );

  if (!canView) return null;

  const summary = summaryQuery.data;
  const paymentMethods = Array.isArray(paymentMethodsQuery.data) ? paymentMethodsQuery.data : [];
  const expensesByCategory = Array.isArray(expensesCategoryQuery.data) ? expensesCategoryQuery.data : [];

  return (
    <section className="billing-reports" aria-labelledby="finance-reports-heading">
      <div className="module-section-heading">
        <div>
          <h2 className="panel__title" id="finance-reports-heading">Reportes financieros</h2>
          {periodLabel(summary?.period) && <p className="module-muted">{periodLabel(summary.period)}</p>}
        </div>
      </div>

      <form className="billing-filters panel section" onSubmit={(event) => event.preventDefault()}>
        <label className="field">
          <span className="field__label">Desde</span>
          <input className="input" type="date" value={filters.from_date}
            onChange={(event) => setFilters((current) => ({ ...current, from_date: event.target.value }))} />
        </label>
        <label className="field">
          <span className="field__label">Hasta</span>
          <input className="input" type="date" value={filters.to_date}
            onChange={(event) => setFilters((current) => ({ ...current, to_date: event.target.value }))} />
        </label>
        <label className="field">
          <span className="field__label">Agrupar serie</span>
          <select className="input" value={filters.group_by}
            onChange={(event) => setFilters((current) => ({ ...current, group_by: event.target.value }))}>
            <option value="day">Día</option>
            <option value="week">Semana</option>
            <option value="month">Mes</option>
          </select>
        </label>
      </form>

      <section className="panel section" aria-label="Resumen financiero">
        <h3 className="panel__title">Resumen</h3>
        {summaryQuery.loading && <LoadingState message="Cargando resumen financiero…" showSlowNotice={false} />}
        {!summaryQuery.loading && summaryQuery.error && (
          <ErrorState message={summaryQuery.error} onRetry={() => summaryQuery.reload()} title="No se pudo cargar el resumen" />
        )}
        {!summaryQuery.loading && !summaryQuery.error && summary && (
          <>
            <div className="billing-summary-grid">
              <SummaryCard label="Ingresos recibidos" value={summary.income} />
              <SummaryCard label="Gastos pagados" value={summary.expenses} />
              <SummaryCard label="Ganancia" value={summary.profit} />
              <SummaryCard label="Facturado" value={summary.invoiced} />
            </div>
            <div className="billing-obligations">
              <div>
                <h4>Cuentas por cobrar</h4>
                <p>Total: <strong>{formatCop(summary.receivables?.total)}</strong></p>
                <p>Vencido: <strong>{formatCop(summary.receivables?.overdue)}</strong></p>
                <p>Facturas abiertas: <strong>{summary.receivables?.open_invoices ?? '—'}</strong></p>
              </div>
              <div>
                <h4>Cuentas por pagar</h4>
                <p>Total: <strong>{formatCop(summary.payables?.total)}</strong></p>
                <p>Gastos pendientes: <strong>{summary.payables?.pending_expenses ?? '—'}</strong></p>
              </div>
            </div>
            {summary.message && <p className="module-muted billing-long-text">{summary.message}</p>}
          </>
        )}
        {!summaryQuery.loading && !summaryQuery.error && !summary && (
          <Alert type="info">El reporte no devolvió datos para este periodo.</Alert>
        )}
      </section>

      <FinanceSeriesChart
        report={seriesQuery.data}
        periodName={filters.group_by === 'day' ? 'Por día' : filters.group_by === 'week' ? 'Por semana' : 'Por mes'}
        loading={seriesQuery.loading}
        error={seriesQuery.error}
        onRetry={() => seriesQuery.reload()}
      />
      <div className="billing-chart-grid">
        <PaymentMethodsChart
          items={paymentMethods}
          loading={paymentMethodsQuery.loading}
          error={paymentMethodsQuery.error}
          onRetry={() => paymentMethodsQuery.reload()}
        />
        <ExpensesByCategoryChart
          items={expensesByCategory}
          loading={expensesCategoryQuery.loading}
          error={expensesCategoryQuery.error}
          onRetry={() => expensesCategoryQuery.reload()}
        />
      </div>
    </section>
  );
}
