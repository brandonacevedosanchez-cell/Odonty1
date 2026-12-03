import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  addDays,
  addMonths,
  appointmentsPeriodTitle,
  bogotaDateKey,
  dashboardAccess,
  dashboardAppointmentsLabel,
  dashboardDateLabel,
  dashboardQuery,
  dentistCount,
  formatCop,
  formatNumber,
  greetingFor,
  hasControls,
  hasFinance,
  monthIncomeTrend,
  normalizeByStatus,
  periodRange,
  reportEndpoints,
  seriesRange,
  startOfMonth,
  startOfWeek,
  trendMeta,
} from '../src/utils/dashboard.js';
import { PERMISSIONS, ROLES, ROLE_PERMISSIONS } from '../src/utils/permissions.js';
import { getDashboard } from '../src/services/dashboardService.js';

const WEDNESDAY = new Date('2026-12-02T15:30:00Z'); // 10:30 en Bogotá

test('calcula la fecha civil y el saludo en hora de Bogotá', () => {
  assert.equal(bogotaDateKey(WEDNESDAY), '2026-12-02');
  assert.equal(greetingFor(new Date('2026-12-02T12:00:00Z')), 'Buenos días'); // 07:00
  assert.equal(greetingFor(new Date('2026-12-02T17:00:00Z')), 'Buenas tardes'); // 12:00
  assert.equal(greetingFor(new Date('2026-12-02T01:00:00Z')), 'Buenas noches'); // 20:00 del día anterior
});

test('arma los rangos Día, Semana y Mes del periodo actual', () => {
  assert.deepEqual(periodRange('day', WEDNESDAY), {
    from: '2026-12-02',
    to: '2026-12-02',
    groupBy: 'day',
  });
  assert.deepEqual(periodRange('week', WEDNESDAY), {
    from: '2026-11-30',
    to: '2026-12-02',
    groupBy: 'week',
  });
  assert.deepEqual(periodRange('month', WEDNESDAY), {
    from: '2026-12-01',
    to: '2026-12-02',
    groupBy: 'month',
  });
});

test('arma la ventana de las gráficas financieras por filtro', () => {
  assert.deepEqual(seriesRange('day', WEDNESDAY), {
    from_date: '2026-11-26',
    to_date: '2026-12-02',
    group_by: 'day',
  });
  assert.deepEqual(seriesRange('week', WEDNESDAY), {
    from_date: '2026-10-12',
    to_date: '2026-12-02',
    group_by: 'week',
  });
  assert.deepEqual(seriesRange('month', WEDNESDAY), {
    from_date: '2026-01-01',
    to_date: '2026-12-02',
    group_by: 'month',
  });
});

test('dashboardQuery usa los mismos from_date/to_date en todas las consultas', () => {
  const query = dashboardQuery('month', WEDNESDAY);
  assert.deepEqual(query.range, { from: '2026-12-01', to: '2026-12-02', groupBy: 'month' });
  for (const key of ['summary', 'appointments', 'paymentMethods', 'expensesByCategory', 'dentists']) {
    assert.deepEqual(query[key], { from_date: '2026-12-01', to_date: '2026-12-02' });
  }
  assert.equal(query.series.group_by, 'month');
  assert.equal(query.series.from_date, '2026-01-01');
});

test('utilidades de fechas respetan meses y semanas', () => {
  assert.equal(startOfWeek('2026-12-06'), '2026-11-30'); // domingo
  assert.equal(startOfMonth('2026-12-31'), '2026-12-01');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addMonths('2026-12-15', -11), '2026-01-15');
});

test('formatea pesos colombianos sin decimales', () => {
  assert.equal(formatCop('880000.00'), '$ 880.000');
  assert.equal(formatCop(1250000), '$ 1.250.000');
  assert.equal(formatCop(0), '$ 0');
  assert.equal(formatCop(null), '—');
  assert.equal(formatNumber('9876543.4'), '9.876.543');
});

test('mapea trend a flecha y clase visual', () => {
  assert.deepEqual(trendMeta('subio'), {
    symbol: '↑', className: 'trend--up', label: 'Subió', aria: 'subió',
  });
  assert.equal(trendMeta('bajo').symbol, '↓');
  assert.equal(trendMeta('bajo').className, 'trend--down');
  assert.equal(trendMeta('igual').symbol, '→');
  assert.equal(trendMeta('otro'), null);
});

test('título de citas cambia para el filtro Día', () => {
  assert.equal(appointmentsPeriodTitle('day'), 'Citas de hoy');
  assert.equal(appointmentsPeriodTitle('month'), 'Citas del periodo');
});

test('sin reports.view no se construye ninguna consulta a /reports/*', () => {
  const access = dashboardAccess((permission) => permission !== PERMISSIONS.REPORTS_VIEW);
  assert.equal(access.reports, false);
  assert.equal(reportEndpoints('month', access.reports, WEDNESDAY), null);

  const allowed = dashboardAccess((permission) => permission === PERMISSIONS.REPORTS_VIEW);
  const endpoints = reportEndpoints('month', allowed.reports, WEDNESDAY);
  assert.equal(allowed.reports, true);
  assert.deepEqual(Object.keys(endpoints).sort(), [
    'appointments',
    'dentists',
    'expensesByCategory',
    'paymentMethods',
    'series',
    'summary',
  ]);
});

test('el odontólogo sin reports.view conserva controles pero no finanzas', () => {
  const can = (permission) => ROLE_PERMISSIONS[ROLES.ODONTOLOGO].includes(permission);
  const access = dashboardAccess(can);
  assert.equal(access.reports, false);
  assert.equal(access.controls, true);
  assert.equal(access.appointments, true);
  assert.equal(access.patients, true);
  assert.equal(reportEndpoints('month', access.reports, WEDNESDAY), null);
});

test('mapea los campos exactos del GET /dashboard', () => {
  assert.equal(dashboardAppointmentsLabel('mis_citas'), 'Mis citas de hoy');
  assert.equal(dashboardAppointmentsLabel('clinica'), 'Citas de hoy');

  assert.deepEqual(normalizeByStatus({ atendida: 2, programada: 1 }), [
    { status: 'programada', count: 1 },
    { status: 'atendida', count: 2 },
  ]);
  assert.deepEqual(normalizeByStatus([{ status: 'cancelada', count: '3' }]), [
    { status: 'cancelada', count: 3 },
  ]);

  assert.equal(dentistCount([{ id: 1 }, { id: 2 }]), 2);
  assert.equal(dentistCount(4), 4);
  assert.equal(dentistCount({ 1: 'Ana', 2: 'Luis' }), 2);

  assert.equal(hasFinance({ finance: null }), false);
  assert.equal(hasFinance({ finance: { month_income: { current: 10 } } }), true);
  assert.equal(hasControls({ controls: null }), false);
  assert.equal(hasControls({ controls: { pending: 0 } }), true);

  assert.equal(monthIncomeTrend({ current: 10, percent: null, trend: 'subio' }), null);
  assert.equal(monthIncomeTrend({ current: 10, percent: 12, trend: 'subio' }).trend, 'subio');
  assert.match(dashboardDateLabel('2026-12-03'), /diciembre.*2026/i);
});

test('el dashboard usa GET /dashboard y ya no duplica listados', () => {
  const page = readFileSync(new URL('../src/modules/dashboard/DashboardPage.jsx', import.meta.url), 'utf8');
  assert.ok(page.includes('getDashboard'));
  assert.equal(page.includes('listAppointments'), false);
  assert.equal(page.includes('listPatients'), false);
  assert.equal(/controls\.data\?\.total|controlsTotal/.test(page), false);
  assert.ok(page.includes('refreshIntervalMs: DASHBOARD_REFRESH_MS'));
  assert.ok(page.includes('refreshOnVisible: true'));
  assert.ok(page.includes('PENDING_CONTROLS_LIMIT'));
});

test('getDashboard hace una sola petición GET /dashboard y reenvía la señal', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: new URL(url), method: init.method, signal: init.signal });
    return new Response(JSON.stringify({ date: '2026-12-03' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const controller = new AbortController();
    const data = await getDashboard({ signal: controller.signal });
    assert.equal(data.date, '2026-12-03');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url.pathname, '/dashboard');
    assert.equal(calls[0].url.search, '');
    assert.equal(calls[0].method, 'GET');
    assert.ok(calls[0].signal instanceof AbortSignal);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('el banner global de suscripción ya no se renderiza en el layout', () => {
  const layout = readFileSync(new URL('../src/layouts/AppLayout.jsx', import.meta.url), 'utf8');
  assert.equal(layout.includes('SubscriptionStatusBanner'), false);
  assert.equal(layout.includes('subscription'), false);

  const settings = readFileSync(new URL('../src/pages/SettingsPage.jsx', import.meta.url), 'utf8');
  assert.ok(settings.includes('SubscriptionSection'));

  const auth = readFileSync(new URL('../src/context/AuthContext.jsx', import.meta.url), 'utf8');
  assert.equal(auth.includes('subscriptionNoticeShown'), false);
});
