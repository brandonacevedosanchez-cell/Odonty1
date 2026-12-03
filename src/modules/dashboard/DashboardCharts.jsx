import { useId } from 'react';
import Icon from '../../components/Icon.jsx';
import {
  appointmentStatusLabel,
  formatCop,
  formatNumber,
  formatPercent,
  normalizeByStatus,
} from '../../utils/dashboard.js';

function ChartState({ error, onRetry, emptyText = 'Sin datos en este periodo' }) {
  if (error) {
    return (
      <div className="dashboard-chart-state dashboard-chart-state--error" role="alert">
        <Icon name="alert-circle" size={20} />
        <p>{error}</p>
        <button type="button" className="btn btn--secondary btn--sm" onClick={onRetry}>
          <Icon name="refresh" size={15} /> Reintentar
        </button>
      </div>
    );
  }
  return (
    <div className="dashboard-chart-state">
      <Icon name="info" size={20} />
      <p>{emptyText}</p>
    </div>
  );
}

function ChartSkeleton({ height = 220 }) {
  return <div className="dashboard-chart-skeleton" style={{ minHeight: height }} aria-hidden="true" />;
}

function ChartShell({
  title,
  subtitle,
  action,
  loading,
  error,
  onRetry,
  empty,
  emptyText,
  height = 220,
  className = '',
  children,
}) {
  return (
    <section className={`panel dashboard-panel ${className}`.trim()}>
      <header className="dashboard-panel__head">
        <div className="dashboard-panel__heading">
          <h2 className="panel__title">{title}</h2>
          {subtitle && <p className="dashboard-panel__subtitle">{subtitle}</p>}
        </div>
        {action}
      </header>
      {loading ? <ChartSkeleton height={height} /> : error || empty
        ? <ChartState error={error} onRetry={onRetry} emptyText={emptyText} />
        : children}
    </section>
  );
}

function compactMoney(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  const absolute = Math.abs(number);
  if (absolute >= 1_000_000) return `${(number / 1_000_000).toFixed(1)}M`;
  if (absolute >= 1_000) return `${Math.round(number / 1_000)}k`;
  return String(Math.round(number));
}

function shortLabel(value, max = 13) {
  const text = String(value ?? '');
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Barras de ingresos/gastos y línea de ganancia, con tooltip nativo y tabla accesible. */
export function FinanceSeriesChart({ report, periodName, loading, error, onRetry }) {
  const patternId = `dash-expenses-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const points = Array.isArray(report?.points) ? report.points : [];
  const best = report?.best;
  const worst = report?.worst;
  const values = points.flatMap((point) => [
    Number(point.income) || 0,
    Number(point.expenses) || 0,
    Number(point.profit) || 0,
  ]);
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const width = 760;
  const height = 280;
  const padding = { top: 18, right: 18, bottom: 46, left: 62 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const groupWidth = points.length ? plotWidth / points.length : plotWidth;
  const barWidth = Math.max(4, Math.min(16, groupWidth / 4));
  const yFor = (value) => padding.top + ((max - Number(value || 0)) / span) * plotHeight;
  const zeroY = yFor(0);
  const linePoints = points
    .map((point, index) => `${padding.left + groupWidth * (index + 0.5)},${yFor(point.profit)}`)
    .join(' ');
  const stride = Math.max(1, Math.ceil(points.length / 7));
  const gridValues = Array.from({ length: 5 }, (_, index) => max - (span * index) / 4);
  const summary = points.length
    ? `Ingresos, gastos y ganancia de ${periodName}. Mejor periodo: ${best ?? 'no disponible'}. Peor periodo: ${worst ?? 'no disponible'}.`
    : `Sin datos financieros de ${periodName}.`;

  return (
    <ChartShell
      title="Ingresos vs. gastos vs. ganancia"
      subtitle={periodName}
      loading={loading}
      error={error}
      onRetry={onRetry}
      empty={points.length === 0}
      height={height}
      className="dashboard-panel--wide"
      action={(
        <div className="chart-highlights" aria-label="Mejor y peor periodo">
          <span className="chart-highlight"><span aria-hidden="true">★</span> Mejor: {best ?? '—'}</span>
          <span className="chart-highlight chart-highlight--worst"><span aria-hidden="true">▼</span> Peor: {worst ?? '—'}</span>
        </div>
      )}
    >
      <div className="chart-legend" aria-hidden="true">
        <span className="chart-legend__item"><span className="chart-legend__swatch chart-legend__swatch--income" /> Ingresos</span>
        <span className="chart-legend__item"><span className="chart-legend__swatch chart-legend__swatch--expenses" /> Gastos</span>
        <span className="chart-legend__item"><span className="chart-legend__swatch chart-legend__swatch--profit" /> Ganancia</span>
      </div>

      <svg
        className="dashboard-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={summary}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <pattern id={patternId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="var(--warning-bg)" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--warning)" strokeWidth="2" />
          </pattern>
        </defs>

        {gridValues.map((value) => (
          <g key={`grid-${value}`}>
            <line
              x1={padding.left}
              x2={width - padding.right}
              y1={yFor(value)}
              y2={yFor(value)}
              className="dashboard-chart__grid"
            />
            <text x={padding.left - 8} y={yFor(value) + 4} className="dashboard-chart__axis-label" textAnchor="end">
              {compactMoney(value)}
            </text>
          </g>
        ))}
        <line
          x1={padding.left}
          x2={width - padding.right}
          y1={zeroY}
          y2={zeroY}
          className="dashboard-chart__baseline"
        />

        {points.map((point, index) => {
          const center = padding.left + groupWidth * (index + 0.5);
          const incomeY = yFor(point.income);
          const expensesY = yFor(point.expenses);
          return (
            <g key={`${point.label}-${index}`}>
              <rect
                x={center - barWidth - 2}
                y={Math.min(incomeY, zeroY)}
                width={barWidth}
                height={Math.max(1, Math.abs(zeroY - incomeY))}
                rx="2"
                className="dashboard-chart__bar dashboard-chart__bar--income"
              >
                <title>{`${point.label} · Ingresos: ${formatCop(point.income)}`}</title>
              </rect>
              <rect
                x={center + 2}
                y={Math.min(expensesY, zeroY)}
                width={barWidth}
                height={Math.max(1, Math.abs(zeroY - expensesY))}
                rx="2"
                fill={`url(#${patternId})`}
                className="dashboard-chart__bar dashboard-chart__bar--expenses"
              >
                <title>{`${point.label} · Gastos: ${formatCop(point.expenses)}`}</title>
              </rect>
              {index % stride === 0 && (
                <text x={center} y={height - 20} className="dashboard-chart__axis-label" textAnchor="middle">
                  {shortLabel(point.label)}
                </text>
              )}
            </g>
          );
        })}

        {points.length > 1 && (
          <polyline points={linePoints} className="dashboard-chart__profit-line" fill="none" />
        )}
        {points.map((point, index) => (
          <circle
            key={`profit-${point.label}-${index}`}
            cx={padding.left + groupWidth * (index + 0.5)}
            cy={yFor(point.profit)}
            r="4"
            className="dashboard-chart__profit-dot"
          >
            <title>{`${point.label} · Ganancia: ${formatCop(point.profit)}`}</title>
          </circle>
        ))}
      </svg>

      <table className="sr-only">
        <caption>Ingresos, gastos y ganancia por periodo</caption>
        <thead>
          <tr><th>Periodo</th><th>Ingresos</th><th>Gastos</th><th>Ganancia</th></tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={`table-${point.label}`}>
              <td>{point.label}</td>
              <td>{formatCop(point.income)}</td>
              <td>{formatCop(point.expenses)}</td>
              <td>{formatCop(point.profit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ChartShell>
  );
}

/** Ingresos diarios de la semana que devuelve GET /dashboard. */
export function WeeklyIncomeChart({ week, weekTotal, loading, error, onRetry }) {
  const rows = Array.isArray(week) ? week : [];
  const amounts = rows.map((day) => Number(day?.income) || 0);
  const max = Math.max(0, ...amounts);

  return (
    <ChartShell
      title="Ingresos de la semana"
      subtitle={weekTotal !== null && weekTotal !== undefined
        ? `Total semanal: ${formatCop(weekTotal)}`
        : 'Recaudo diario'}
      loading={loading}
      error={error}
      onRetry={onRetry}
      empty={rows.length === 0}
      height={220}
      className="dashboard-panel--wide"
    >
      <ul className="hbar-list">
        {rows.map((day, index) => {
          const income = amounts[index];
          const width = max > 0 ? Math.max(2, Math.min(100, (income / max) * 100)) : 2;
          const label = day?.label || day?.date || `Día ${index + 1}`;
          return (
            <li className="hbar" key={day?.date ?? `${label}-${index}`} title={`${label}: ${formatCop(income)}`}>
              <div className="hbar__head">
                <span className="hbar__label">{label}</span>
                <span className="hbar__value">{formatCop(income)}</span>
              </div>
              <div className="hbar__track">
                <span className="hbar__fill hbar__fill--blue" style={{ width: `${width}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </ChartShell>
  );
}

function normalizeItems(items) {
  return Array.isArray(items) ? items : [];
}

export function PaymentMethodsChart({ items, loading, error, onRetry }) {
  const rows = normalizeItems(items);
  return (
    <ChartShell
      title="Medios de pago"
      subtitle="Participación de los recaudos del periodo"
      loading={loading}
      error={error}
      onRetry={onRetry}
      empty={rows.length === 0}
      height={220}
    >
      <ul className="hbar-list">
        {rows.map((item) => {
          const percent = Number(item.percent);
          const width = Number.isFinite(percent) ? Math.max(2, Math.min(100, percent)) : 2;
          const label = item.method || 'Sin método';
          return (
            <li key={label} className="hbar" title={`${label}: ${formatCop(item.total)} (${formatPercent(item.percent)})`}>
              <div className="hbar__head">
                <span className="hbar__label">{label}</span>
                <span className="hbar__value">{formatCop(item.total)} <span className="hbar__percent">{formatPercent(item.percent)}</span></span>
              </div>
              <div className="hbar__track">
                <span className="hbar__fill hbar__fill--blue" style={{ width: `${width}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </ChartShell>
  );
}

export function ExpensesByCategoryChart({ items, loading, error, onRetry }) {
  const rows = normalizeItems(items);
  return (
    <ChartShell
      title="Gastos por categoría"
      subtitle="Distribución de los gastos del periodo"
      loading={loading}
      error={error}
      onRetry={onRetry}
      empty={rows.length === 0}
      height={220}
    >
      <ul className="hbar-list">
        {rows.map((item) => {
          const percent = Number(item.percent);
          const width = Number.isFinite(percent) ? Math.max(2, Math.min(100, percent)) : 2;
          const label = item.category || 'Sin categoría';
          return (
            <li key={label} className="hbar" title={`${label}: ${formatCop(item.total)} (${formatPercent(item.percent)})`}>
              <div className="hbar__head">
                <span className="hbar__label">{label}</span>
                <span className="hbar__value">{formatCop(item.total)} <span className="hbar__percent">{formatPercent(item.percent)}</span></span>
              </div>
              <div className="hbar__track">
                <span className="hbar__fill hbar__fill--amber" style={{ width: `${width}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </ChartShell>
  );
}

export function AppointmentsStatusChart({ report, loading, error, onRetry }) {
  const entries = normalizeByStatus(report?.by_status);
  const total = Number(report?.total) || entries.reduce((sum, item) => sum + item.count, 0);
  return (
    <ChartShell
      title="Citas por estado"
      subtitle={total > 0 ? `${formatNumber(total)} citas en el periodo` : 'Distribución del periodo'}
      loading={loading}
      error={error}
      onRetry={onRetry}
      empty={entries.length === 0 || total === 0}
      height={220}
    >
      <ul className="hbar-list">
        {entries.map(({ status, count }) => {
          const percent = total > 0 ? (count / total) * 100 : 0;
          const tone = status === 'atendida' ? 'green'
            : status === 'cancelada' ? 'red'
              : status === 'no_asistio' ? 'amber'
                : status === 'confirmada' ? 'blue' : 'slate';
          return (
            <li key={status} className="hbar" title={`${appointmentStatusLabel(status)}: ${formatNumber(count)}`}>
              <div className="hbar__head">
                <span className="hbar__label">{appointmentStatusLabel(status)}</span>
                <span className="hbar__value">{formatNumber(count)} <span className="hbar__percent">{formatPercent(percent, 0)}</span></span>
              </div>
              <div className="hbar__track">
                <span className={`hbar__fill hbar__fill--${tone}`} style={{ width: `${Math.max(2, percent)}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </ChartShell>
  );
}

export function DentistPerformance({ rows, loading, error, onRetry }) {
  const data = normalizeItems(rows);
  return (
    <ChartShell
      title="Rendimiento por odontólogo"
      subtitle="Citas, facturación y recaudo del periodo"
      loading={loading}
      error={error}
      onRetry={onRetry}
      empty={data.length === 0}
      height={200}
      className="dashboard-panel--wide"
    >
      <div className="table-wrap">
        <table className="table dashboard-table">
          <thead>
            <tr>
              <th>Odontólogo</th>
              <th className="table__center">Citas</th>
              <th className="table__center">Atendidas</th>
              <th>Facturado</th>
              <th>Recaudado</th>
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr key={row.dentist_id ?? row.dentist_name}>
                <td title={row.dentist_name}>{row.dentist_name || `Odontólogo #${row.dentist_id ?? '—'}`}</td>
                <td className="table__center">{formatNumber(row.appointments)}</td>
                <td className="table__center">{formatNumber(row.attended)}</td>
                <td>{formatCop(row.invoiced)}</td>
                <td>{formatCop(row.collected)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ChartShell>
  );
}
