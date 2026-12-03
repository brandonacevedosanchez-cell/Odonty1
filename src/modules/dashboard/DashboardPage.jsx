import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, ErrorState, LoadingState } from '../../components/Feedback.jsx';
import Icon from '../../components/Icon.jsx';
import WhatsAppDialog from '../../components/WhatsAppDialog.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAbortableResource } from '../../hooks/useAbortableResource.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { listControls } from '../../services/controlsService.js';
import { getDashboard } from '../../services/dashboardService.js';
import {
  getAppointmentsReport,
  getDentistPerformance,
  getExpensesByCategory,
  getFinanceSeries,
  getFinanceSummary,
  getPaymentMethods,
} from '../../services/reportsService.js';
import {
  DASHBOARD_PERIODS,
  amountOf,
  appointmentsPeriodTitle,
  appointmentStatusLabel,
  appointmentStatusTone,
  changeOf,
  dashboardAccess,
  dashboardAppointmentsLabel,
  dashboardDateLabel,
  dashboardQuery,
  dentistCount,
  formatCop,
  formatNumber,
  formatPercent,
  hasControls,
  hasFinance,
  monthIncomeTrend,
  normalizeByStatus,
  periodLabel,
  reportEndpoints,
  trendMeta,
} from '../../utils/dashboard.js';
import { PERMISSIONS, roleLabel } from '../../utils/permissions.js';
import AgendaToday from './AgendaToday.jsx';
import PendingControls from './PendingControls.jsx';
import {
  AppointmentsStatusChart,
  DentistPerformance,
  ExpensesByCategoryChart,
  FinanceSeriesChart,
  PaymentMethodsChart,
  WeeklyIncomeChart,
} from './DashboardCharts.jsx';

const DASHBOARD_REFRESH_MS = 90_000;
const PENDING_CONTROLS_LIMIT = 6;

const QUICK_ACTIONS = [
  {
    id: 'new-patient',
    label: 'Nuevo paciente',
    text: 'Registra un paciente y su documento.',
    path: '/pacientes?nuevo=1',
    icon: 'user-plus',
    permission: PERMISSIONS.PATIENTS_CREATE,
  },
  {
    id: 'new-appointment',
    label: 'Nueva cita',
    text: 'Agenda una cita en la agenda de la clínica.',
    path: '/citas?nuevo=1',
    icon: 'calendar',
    permission: PERMISSIONS.APPOINTMENTS_CREATE,
  },
  {
    id: 'patients',
    label: 'Pacientes',
    text: 'Consulta y administra los pacientes.',
    path: '/pacientes',
    icon: 'users',
    permission: PERMISSIONS.PATIENTS_VIEW,
  },
  {
    id: 'appointments',
    label: 'Citas y agenda',
    text: 'Revisa la agenda y el estado de las citas.',
    path: '/citas',
    icon: 'calendar',
    permission: PERMISSIONS.APPOINTMENTS_VIEW,
  },
  {
    id: 'history',
    label: 'Historia clínica',
    text: 'Consulta antecedentes y evolución clínica.',
    path: '/historia-clinica',
    icon: 'file-text',
    permission: PERMISSIONS.CLINICAL_HISTORY_VIEW,
  },
  {
    id: 'odontogram',
    label: 'Odontograma',
    text: 'Revisa los hallazgos por pieza dental.',
    path: '/odontograma',
    icon: 'tooth',
    permission: PERMISSIONS.ODONTOGRAM_VIEW,
  },
  {
    id: 'billing',
    label: 'Facturación',
    text: 'Consulta facturas y pagos.',
    path: '/facturacion',
    icon: 'credit-card',
    permission: PERMISSIONS.BILLING_VIEW,
  },
  {
    id: 'settings',
    label: 'Configuración',
    text: 'Cuenta, seguridad y datos de la clínica.',
    path: '/configuracion',
    icon: 'settings',
    permission: null,
  },
];

function numericValue(value) {
  const amount = amountOf(value);
  const number = Number(amount);
  return Number.isFinite(number) ? number : null;
}

function countValue(value) {
  if (Array.isArray(value)) return value.length;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function receivableValue(value) {
  if (value && typeof value === 'object') {
    return value.total ?? value.current ?? value.amount ?? null;
  }
  return value;
}

function TrendNote({ change }) {
  if (!change) return null;
  const meta = trendMeta(change.trend);
  const percent = change.percent;
  const hasPercent = percent !== null && percent !== undefined && percent !== ''
    && Number.isFinite(Number(percent));
  const label = change.message || (hasPercent ? `${meta?.label ?? 'Cambió'} ${formatPercent(percent)}` : meta?.label ?? '');
  if (!label) return null;

  return (
    <span className={`trend ${meta?.className ?? ''}`.trim()} title={label}>
      <span className="trend__arrow" aria-hidden="true">{meta?.symbol ?? '•'}</span>
      <span className="trend__text">{label}</span>
      {meta && <span className="sr-only">La comparación {meta.aria} respecto al periodo anterior.</span>}
    </span>
  );
}

function MetricCard({
  label,
  value,
  hint,
  icon,
  change,
  loading,
  error,
  onRetry,
  tone = '',
  children,
}) {
  return (
    <article className={`metric-card ${tone ? `metric-card--${tone}` : ''}`.trim()}>
      <div className="metric-card__top">
        <span className="metric-card__label">{label}</span>
        {icon && (
          <span className="metric-card__icon" aria-hidden="true">
            <Icon name={icon} size={18} />
          </span>
        )}
      </div>

      {loading && <span className="metric-card__skeleton" aria-label={`Cargando ${label}`} />}

      {!loading && error && (
        <div className="metric-card__error" role="alert">
          <span className="metric-card__error-text">{error}</span>
          <button type="button" className="btn btn--secondary btn--sm" onClick={onRetry}>
            <Icon name="refresh" size={14} /> Reintentar
          </button>
        </div>
      )}

      {!loading && !error && (
        <>
          <p className="metric-card__value">{value}</p>
          {hint && <p className="metric-card__hint">{hint}</p>}
          <TrendNote change={change} />
          {children}
        </>
      )}
    </article>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const [period, setPeriod] = useState('month');
  const [whatsappTarget, setWhatsappTarget] = useState(null);

  const access = useMemo(() => dashboardAccess(can), [can]);
  const reports = useMemo(() => reportEndpoints(period, access.reports), [access.reports, period]);
  const query = useMemo(() => dashboardQuery(period), [period]);
  const periodName = DASHBOARD_PERIODS.find((item) => item.id === period)?.seriesLabel ?? '';
  const activeLabel = periodLabel(period, query.range);

  const dashboard = useAbortableResource(
    ({ signal }) => getDashboard({ signal }),
    {
      refreshIntervalMs: DASHBOARD_REFRESH_MS,
      refreshOnVisible: true,
    },
  );
  const data = dashboard.data;
  const financeVisible = hasFinance(data);
  const controlsVisible = hasControls(data);

  // El conteo de controles viene en /dashboard; /controls solo alimenta la lista
  // de pendientes (con WhatsApp) cuando el permiso devuelve controles no nulos.
  const pendingControls = useAbortableResource(
    ({ signal }) => listControls({ status: 'pendiente', limit: PENDING_CONTROLS_LIMIT, signal }),
    { enabled: controlsVisible, deps: [controlsVisible] },
  );

  const summary = useAbortableResource(
    ({ signal }) => getFinanceSummary({ ...reports.summary, signal }),
    { enabled: Boolean(reports), deps: [period] },
  );
  const appointmentsReport = useAbortableResource(
    ({ signal }) => getAppointmentsReport({ ...reports.appointments, signal }),
    { enabled: Boolean(reports), deps: [period] },
  );
  const series = useAbortableResource(
    ({ signal }) => getFinanceSeries({ ...reports.series, signal }),
    { enabled: Boolean(reports), deps: [period] },
  );
  const paymentMethods = useAbortableResource(
    ({ signal }) => getPaymentMethods({ ...reports.paymentMethods, signal }),
    { enabled: Boolean(reports), deps: [period] },
  );
  const expensesByCategory = useAbortableResource(
    ({ signal }) => getExpensesByCategory({ ...reports.expensesByCategory, signal }),
    { enabled: Boolean(reports), deps: [period] },
  );
  const dentists = useAbortableResource(
    ({ signal }) => getDentistPerformance({ ...reports.dentists, signal }),
    { enabled: Boolean(reports), deps: [period] },
  );

  const actions = QUICK_ACTIONS.filter((action) => !action.permission || can(action.permission));

  if (!data && dashboard.loading) {
    return <LoadingState message="Cargando el inicio de la clínica…" />;
  }

  if (!data) {
    return (
      <ErrorState
        message={dashboard.error || 'El servidor no devolvió los datos del inicio.'}
        onRetry={dashboard.reload}
        title="No se pudo cargar el inicio"
      />
    );
  }

  const todayAppointments = data.appointments_today ?? null;
  const byStatus = normalizeByStatus(todayAppointments?.by_status).filter((item) => item.count > 0);
  const dentistTotal = dentistCount(todayAppointments?.dentists);
  const pendingConfirmation = numericValue(todayAppointments?.pending_confirmation);
  const patients = data.patients ?? null;
  const controls = data.controls ?? null;
  const finance = data.finance ?? null;
  const monthIncome = finance?.month_income ?? null;
  const monthTrend = monthIncomeTrend(monthIncome);
  const previousMonthLabel = finance?.previous_month_label
    ? `Comparado con ${finance.previous_month_label}`
    : 'Pagos recibidos en el mes';
  const openInvoices = countValue(finance?.open_invoices);

  const summaryData = summary.data;
  const appointmentsData = appointmentsReport.data;
  const reportsTotal = numericValue(appointmentsData?.total);
  const attended = numericValue(appointmentsData?.attended);
  const patientsAttended = numericValue(appointmentsData?.patients_attended);
  const newPatients = numericValue(appointmentsData?.new_patients);
  const cancellationRate = formatPercent(appointmentsData?.cancellation_rate);
  const noShowRate = formatPercent(appointmentsData?.no_show_rate);

  return (
    <>
      <section className="dashboard-hero" aria-labelledby="dashboard-title">
        <div className="dashboard-hero__copy">
          <p className="dashboard-hero__eyebrow">
            {data.clinic_name || 'Clínica'}
            {data.date ? ` · ${dashboardDateLabel(data.date)}` : ''}
          </p>
          <h1 className="dashboard-hero__title person-name" id="dashboard-title">
            {data.greeting || 'Hola'}, {data.user_name || user?.full_name || 'equipo'}
          </h1>
          <p className="dashboard-hero__text">
            {data.scope === 'mis_citas'
              ? `${roleLabel(data.role)} · Tu agenda personal y los indicadores de tu clínica.`
              : `${roleLabel(data.role)} · Resumen de la actividad, las finanzas y la agenda de tu clínica.`}
          </p>
        </div>

        <div className="dashboard-hero__aside">
          <span className="dashboard-period__label">Actualización</span>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => dashboard.reload()}
            disabled={dashboard.loading}
          >
            <Icon name="refresh" size={15} /> {dashboard.loading ? 'Actualizando…' : 'Actualizar'}
          </button>
        </div>
      </section>

      {dashboard.error && (
        <div className="dashboard-section">
          <Alert type="error">
            No se pudo actualizar el inicio: {dashboard.error}
            {' '}
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => dashboard.reload()}>
              Reintentar
            </button>
          </Alert>
        </div>
      )}

      <section className="dashboard-section" aria-label="Resumen de la clínica">
        <div className="dashboard-metrics">
          {todayAppointments && (
            <MetricCard
              label={dashboardAppointmentsLabel(data.scope)}
              value={formatNumber(todayAppointments.total)}
              hint={[
                `${formatNumber(pendingConfirmation)} pendientes de confirmar`,
                dentistTotal > 0 ? `${formatNumber(dentistTotal)} odontólogos` : '',
              ].filter(Boolean).join(' · ')}
              icon="calendar"
              tone="teal"
            >
              {byStatus.length > 0 && (
                <div className="metric-card__breakdown">
                  {byStatus.map((item) => (
                    <span
                      key={item.status}
                      className={`badge ${appointmentStatusTone(item.status)} metric-card__status`}
                    >
                      {appointmentStatusLabel(item.status)}: {formatNumber(item.count)}
                    </span>
                  ))}
                </div>
              )}
            </MetricCard>
          )}

          {patients && (
            <MetricCard
              label="Pacientes"
              value={formatNumber(patients.total)}
              hint={`${formatNumber(patients.new_this_month)} nuevos este mes`}
              icon="users"
              tone="blue"
            />
          )}

          {controls && (
            <MetricCard
              label="Controles pendientes"
              value={formatNumber(controls.pending)}
              hint={`${formatNumber(controls.overdue)} vencidos · ${formatNumber(controls.next_7_days)} en los próximos 7 días`}
              icon="clock"
              tone="amber"
            />
          )}

          {finance && (
            <MetricCard
              label={finance.month_label ? `Ingresos · ${finance.month_label}` : 'Ingresos del mes'}
              value={formatCop(amountOf(monthIncome))}
              hint={previousMonthLabel}
              change={monthTrend}
              icon="credit-card"
              tone="green"
            />
          )}

          {finance && (
            <MetricCard
              label="Por cobrar"
              value={formatCop(receivableValue(finance.receivables))}
              hint={`${formatNumber(openInvoices)} facturas abiertas`}
              icon="file-text"
              tone="amber"
            />
          )}
        </div>
      </section>

      <div className={`dashboard-main-grid ${financeVisible ? '' : 'dashboard-main-grid--single'}`.trim()}>
        <AgendaToday
          data={data.agenda_today}
          loading={false}
          error=""
          onRetry={dashboard.reload}
          canWhatsApp={access.appointments}
          onWhatsApp={setWhatsappTarget}
        />

        {financeVisible && (
          <WeeklyIncomeChart
            week={finance.week}
            weekTotal={finance.week_total}
            loading={false}
            error=""
            onRetry={dashboard.reload}
          />
        )}
      </div>

      {controlsVisible && (
        <PendingControls
          rows={pendingControls.data?.data}
          loading={pendingControls.loading}
          error={pendingControls.error}
          onRetry={pendingControls.reload}
          canWhatsApp={access.controls}
          onWhatsApp={setWhatsappTarget}
        />
      )}

      {access.reports && (
        <>
          <section className="dashboard-section" aria-labelledby="dashboard-analytics-title">
            <div className="dashboard-section__head">
              <div>
                <h2 className="dashboard-section__title" id="dashboard-analytics-title">Analítica</h2>
                <p className="dashboard-section__subtitle">{activeLabel} · Reportes de la clínica</p>
              </div>
              <div className="module-segmented" role="group" aria-label="Periodo de analítica">
                {DASHBOARD_PERIODS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={period === item.id ? 'module-segmented__active' : ''}
                    aria-pressed={period === item.id}
                    onClick={() => setPeriod(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="dashboard-metrics">
              <MetricCard
                label="Pacientes atendidos"
                value={patientsAttended !== null ? formatNumber(patientsAttended) : '—'}
                hint={`${formatNumber(attended ?? 0)} citas atendidas · ${formatNumber(newPatients ?? 0)} pacientes nuevos`}
                icon="users"
                loading={appointmentsReport.loading}
                error={appointmentsReport.error}
                onRetry={appointmentsReport.reload}
                tone="blue"
              />
              <MetricCard
                label={appointmentsPeriodTitle(period)}
                value={reportsTotal !== null ? formatNumber(reportsTotal) : '—'}
                hint={`Cancelación ${cancellationRate || '—'} · Inasistencia ${noShowRate || '—'}`}
                icon="calendar"
                loading={appointmentsReport.loading}
                error={appointmentsReport.error}
                onRetry={appointmentsReport.reload}
                tone="teal"
              />
              <MetricCard
                label="Ingresos del periodo"
                value={formatCop(amountOf(summaryData?.income))}
                hint="Pagos recibidos en el periodo"
                icon="credit-card"
                change={changeOf(summaryData?.income)}
                loading={summary.loading}
                error={summary.error}
                onRetry={summary.reload}
                tone="green"
              />
              <MetricCard
                label="Gastos"
                value={formatCop(amountOf(summaryData?.expenses))}
                hint="Gastos no anulados del periodo"
                icon="arrow-up-right"
                change={changeOf(summaryData?.expenses)}
                loading={summary.loading}
                error={summary.error}
                onRetry={summary.reload}
                tone="amber"
              />
              <MetricCard
                label="Ganancia"
                value={formatCop(amountOf(summaryData?.profit))}
                hint="Ingresos menos gastos"
                icon="trending-up"
                change={changeOf(summaryData?.profit)}
                loading={summary.loading}
                error={summary.error}
                onRetry={summary.reload}
                tone="green"
              />
            </div>
          </section>

          <div className="dashboard-chart-grid">
            <FinanceSeriesChart
              report={series.data}
              periodName={periodName}
              loading={series.loading}
              error={series.error}
              onRetry={series.reload}
            />
            <PaymentMethodsChart
              items={paymentMethods.data}
              loading={paymentMethods.loading}
              error={paymentMethods.error}
              onRetry={paymentMethods.reload}
            />
            <ExpensesByCategoryChart
              items={expensesByCategory.data}
              loading={expensesByCategory.loading}
              error={expensesByCategory.error}
              onRetry={expensesByCategory.reload}
            />
            <AppointmentsStatusChart
              report={appointmentsData}
              loading={appointmentsReport.loading}
              error={appointmentsReport.error}
              onRetry={appointmentsReport.reload}
            />
            <DentistPerformance
              rows={dentists.data}
              loading={dentists.loading}
              error={dentists.error}
              onRetry={dentists.reload}
            />
          </div>
        </>
      )}

      {actions.length > 0 && (
        <section className="dashboard-section" aria-labelledby="dashboard-actions-title">
          <div className="dashboard-section__head">
            <div>
              <h2 className="dashboard-section__title" id="dashboard-actions-title">Accesos rápidos</h2>
              <p className="dashboard-section__subtitle">Funciones disponibles para tu rol.</p>
            </div>
          </div>
          <div className="grid grid--cards dashboard-actions">
            {actions.map((action) => (
              <Link key={action.id} to={action.path} className="card card--link">
                <span className="card__icon">
                  <Icon name={action.icon} size={22} />
                </span>
                <h3 className="card__title">{action.label}</h3>
                <p className="card__text">{action.text}</p>
                <span className="card__cta">
                  Abrir <Icon name="arrow-right" size={15} />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <WhatsAppDialog
        open={Boolean(whatsappTarget)}
        target={whatsappTarget}
        onClose={() => setWhatsappTarget(null)}
      />
    </>
  );
}
