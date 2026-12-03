// Utilidades puras del tablero de Inicio.
// Todas las fechas se calculan con la fecha civil de Bogotá (America/Bogota).

import { PERMISSIONS } from './permissions.js';

export const BOGOTA_TIME_ZONE = 'America/Bogota';

export const DASHBOARD_PERIODS = Object.freeze([
  { id: 'day', label: 'Día', groupBy: 'day', seriesLabel: 'Últimos 7 días' },
  { id: 'week', label: 'Semana', groupBy: 'week', seriesLabel: 'Últimas 8 semanas' },
  { id: 'month', label: 'Mes', groupBy: 'month', seriesLabel: 'Últimos 12 meses' },
]);

const bogotaDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BOGOTA_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const bogotaTimeFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BOGOTA_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function partsMap(formatter, date) {
  return Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
}

/** Fecha civil de Bogotá como YYYY-MM-DD. */
export function bogotaDateKey(date = new Date()) {
  const parts = partsMap(bogotaDateFormatter, date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Hora (0–23) de Bogotá. */
export function bogotaHour(date = new Date()) {
  const parts = partsMap(bogotaTimeFormatter, date);
  return Number(parts.hour);
}

export function greetingFor(date = new Date()) {
  const hour = bogotaHour(date);
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

function parseDateKey(dateKey) {
  const [year, month, day] = String(dateKey).split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

function dateKeyFromUtc(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(dateKey, days) {
  return dateKeyFromUtc(parseDateKey(dateKey) + Number(days) * 86_400_000);
}

export function addMonths(dateKey, months) {
  const [year, month, day] = String(dateKey).split('-').map(Number);
  return dateKeyFromUtc(Date.UTC(year, month - 1 + Number(months), day));
}

/** Lunes de la semana de `dateKey`. */
export function startOfWeek(dateKey) {
  const date = new Date(parseDateKey(dateKey));
  const offset = (date.getUTCDay() + 6) % 7;
  return addDays(dateKey, -offset);
}

export function startOfMonth(dateKey) {
  return `${String(dateKey).slice(0, 7)}-01`;
}

export function endOfMonth(dateKey) {
  const [year, month] = String(dateKey).split('-').map(Number);
  return dateKeyFromUtc(Date.UTC(year, month, 0));
}

/** Rango del periodo seleccionado: día = hoy, semana = lunes…hoy, mes = día 1…hoy. */
export function periodRange(period, now = new Date()) {
  const today = bogotaDateKey(now);
  if (period === 'day') return { from: today, to: today, groupBy: 'day' };
  if (period === 'week') return { from: startOfWeek(today), to: today, groupBy: 'week' };
  return { from: startOfMonth(today), to: today, groupBy: 'month' };
}

/**
 * Ventana de la gráfica financiera:
 * Día → últimos 7 días; Semana → últimas 8 semanas; Mes → últimos 12 meses.
 */
export function seriesRange(period, now = new Date()) {
  const today = bogotaDateKey(now);
  if (period === 'day') {
    return { from_date: addDays(today, -6), to_date: today, group_by: 'day' };
  }
  if (period === 'week') {
    const monday = startOfWeek(today);
    return { from_date: addDays(monday, -7 * 7), to_date: today, group_by: 'week' };
  }
  return {
    from_date: startOfMonth(addMonths(today, -11)),
    to_date: today,
    group_by: 'month',
  };
}

/**
 * Consultas exactas por filtro. Se mantienen en un solo lugar para evitar
 * parámetros distintos entre tarjetas y gráficas.
 */
export function dashboardQuery(period, now = new Date()) {
  const range = periodRange(period, now);
  const series = seriesRange(period, now);
  const rangeParams = { from_date: range.from, to_date: range.to };
  return {
    period,
    range,
    summary: rangeParams,
    appointments: rangeParams,
    paymentMethods: rangeParams,
    expensesByCategory: rangeParams,
    dentists: rangeParams,
    series,
  };
}

/** Permisos que habilitan cada bloque del tablero. */
export function dashboardAccess(can) {
  return {
    reports: can(PERMISSIONS.REPORTS_VIEW),
    appointments: can(PERMISSIONS.APPOINTMENTS_VIEW),
    controls: can(PERMISSIONS.CONTROLS_VIEW),
    patients: can(PERMISSIONS.PATIENTS_VIEW),
  };
}

/**
 * Consultas de reportes. Devuelve `null` cuando el usuario no tiene
 * `reports.view`: así el tablero no construye ninguna llamada a /reports/*.
 */
export function reportEndpoints(period, enabled, now = new Date()) {
  if (!enabled) return null;
  const query = dashboardQuery(period, now);
  return {
    summary: query.summary,
    appointments: query.appointments,
    series: query.series,
    paymentMethods: query.paymentMethods,
    expensesByCategory: query.expensesByCategory,
    dentists: query.dentists,
  };
}

/** Importes del contrato: acepta un número o un objeto Change. */
export function amountOf(value) {
  if (value && typeof value === 'object') return value.current;
  return value;
}

/** Devuelve el objeto Change solo si la API lo envió. */
export function changeOf(value) {
  return value && typeof value === 'object' && 'trend' in value ? value : null;
}

/** Rótulo de la tarjeta de citas según el alcance que devuelve `/dashboard`. */
export function dashboardAppointmentsLabel(scope) {
  return scope === 'mis_citas' ? 'Mis citas de hoy' : 'Citas de hoy';
}

const STATUS_ORDER = ['programada', 'confirmada', 'atendida', 'cancelada', 'no_asistio'];

/**
 * `by_status` puede venir como objeto `{estado: count}` o como
 * `[{status, count}]`. Devuelve siempre una lista ordenada y sin duplicados.
 */
export function normalizeByStatus(byStatus) {
  let entries = [];
  if (Array.isArray(byStatus)) {
    entries = byStatus.map((item) => ({ status: item?.status, count: item?.count }));
  } else if (byStatus && typeof byStatus === 'object') {
    entries = Object.entries(byStatus).map(([status, count]) => ({ status, count }));
  }

  return entries
    .filter((item) => item.status !== undefined && item.status !== null && item.status !== '')
    .map((item) => ({ status: item.status, count: Number(item.count) || 0 }))
    .sort((first, second) => {
      const firstIndex = STATUS_ORDER.indexOf(first.status);
      const secondIndex = STATUS_ORDER.indexOf(second.status);
      return (firstIndex === -1 ? STATUS_ORDER.length : firstIndex)
        - (secondIndex === -1 ? STATUS_ORDER.length : secondIndex);
    });
}

/** Cantidad de odontólogos de `appointments_today.dentists` (número, lista u objeto). */
export function dentistCount(dentists) {
  if (Array.isArray(dentists)) return dentists.length;
  if (typeof dentists === 'number' && Number.isFinite(dentists)) return dentists;
  if (dentists && typeof dentists === 'object') return Object.keys(dentists).length;
  return 0;
}

/** `finance` y `controls` llegan null cuando el usuario no tiene el permiso. */
export function hasFinance(dashboard) {
  return dashboard?.finance !== null && dashboard?.finance !== undefined;
}

export function hasControls(dashboard) {
  return dashboard?.controls !== null && dashboard?.controls !== undefined;
}

/** Solo se pinta la flecha cuando el backend envía `percent` distinto de null. */
export function monthIncomeTrend(monthIncome) {
  if (!monthIncome || typeof monthIncome !== 'object') return null;
  if (monthIncome.percent === null || monthIncome.percent === undefined || monthIncome.percent === '') return null;
  return changeOf(monthIncome);
}

/** Fecha del dashboard en es-CO y hora de Bogotá, sin correr las fechas YYYY-MM-DD. */
export function dashboardDateLabel(value) {
  if (!value) return '';
  const text = String(value);
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(text);
  const date = new Date(dateOnly ? `${text}T12:00:00Z` : text);
  if (Number.isNaN(date.getTime())) return text;
  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'long',
    timeZone: BOGOTA_TIME_ZONE,
  }).format(date);
}

export function formatNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  const rounded = Math.round(number);
  const sign = rounded < 0 ? '-' : '';
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${digits}`;
}

/** Pesos colombianos sin decimales: 880000 → "$ 880.000". */
export function formatCop(value) {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return `$ ${formatNumber(number)}`;
}

export function formatPercent(value, maximumFractionDigits = 1) {
  if (value === null || value === undefined || value === '') return '';
  const number = Number(value);
  if (!Number.isFinite(number)) return '';
  return `${new Intl.NumberFormat('es-CO', { maximumFractionDigits }).format(number)} %`;
}

/** Mapea trend del contrato a una flecha y una clase visual. */
export function trendMeta(trend) {
  if (trend === 'subio') {
    return { symbol: '↑', className: 'trend--up', label: 'Subió', aria: 'subió' };
  }
  if (trend === 'bajo') {
    return { symbol: '↓', className: 'trend--down', label: 'Bajó', aria: 'bajó' };
  }
  if (trend === 'igual') {
    return { symbol: '→', className: 'trend--equal', label: 'Igual', aria: 'se mantuvo igual' };
  }
  return null;
}

export function periodLabel(period, range) {
  if (!range) return '';
  if (period === 'day') return 'Hoy';
  if (period === 'week') return 'Semana en curso';
  return 'Mes en curso';
}

export function appointmentStatusLabel(status) {
  const labels = {
    programada: 'Programada',
    confirmada: 'Confirmada',
    atendida: 'Atendida',
    cancelada: 'Cancelada',
    no_asistio: 'No asistió',
  };
  return labels[status] ?? status ?? '—';
}

export function appointmentStatusTone(status) {
  if (status === 'atendida') return 'badge--success';
  if (status === 'cancelada') return 'badge--danger';
  if (status === 'no_asistio') return 'badge--warning';
  if (status === 'confirmada') return 'badge--role-odontologo';
  return 'badge--neutral';
}

/** Título del periodo para una tarjeta de citas. */
export function appointmentsPeriodTitle(period) {
  return period === 'day' ? 'Citas de hoy' : 'Citas del periodo';
}
