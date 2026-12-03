import { FIELD_LIMITS } from '../constants/fieldLimits.js';
import { formatNumber } from './dashboard.js';

export const CONTROL_STATUSES = Object.freeze(['pendiente', 'agendado', 'cancelado']);

const CONTROL_STATUS_LABELS = Object.freeze({
  pendiente: 'Pendiente',
  agendado: 'Agendado',
  cancelado: 'Cancelado',
});

export function controlStatusLabel(status) {
  return CONTROL_STATUS_LABELS[status] ?? status ?? '—';
}

export function todayInBogota(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function tomorrowInBogota(now = new Date()) {
  const [year, month, day] = todayInBogota(now).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

function isCalendarDate(value) {
  const parsed = new Date(`${value}T12:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function validateControlDraft(values, { today = todayInBogota() } = {}) {
  const errors = {};
  const patientId = String(values?.patient_id ?? '').trim();
  if (!/^[1-9]\d*$/.test(patientId) || !Number.isSafeInteger(Number(patientId))) {
    errors.patient_id = 'Ingresa un ID de paciente válido.';
  }

  const dueDate = String(values?.due_date ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || !isCalendarDate(dueDate)) {
    errors.due_date = 'Selecciona la fecha del control.';
  } else if (dueDate <= today) {
    errors.due_date = 'La fecha del control debe ser posterior a hoy.';
  }

  if (String(values?.reason ?? '').length > FIELD_LIMITS.controlReason.max) {
    errors.reason = `El motivo debe tener máximo ${FIELD_LIMITS.controlReason.max} caracteres.`;
  }

  if (values?.status !== undefined && !CONTROL_STATUSES.includes(values.status)) {
    errors.status = 'Selecciona un estado válido.';
  }

  if (values?.status === 'agendado') {
    const appointmentId = String(values?.appointment_id ?? '').trim();
    if (!/^[1-9]\d*$/.test(appointmentId) || !Number.isSafeInteger(Number(appointmentId))) {
      errors.appointment_id = 'Selecciona una cita del paciente para agendar el control.';
    }
  }

  return errors;
}

export function controlDueMeta(control) {
  const days = Number(control?.days_left);
  if (!Number.isFinite(days)) {
    return { label: control?.due_date || 'Sin fecha', tone: 'badge--neutral' };
  }
  if (days < 0) {
    const overdue = Math.abs(days);
    return {
      label: `Vencido hace ${formatNumber(overdue)} ${overdue === 1 ? 'día' : 'días'}`,
      tone: 'badge--danger',
    };
  }
  if (days === 0) return { label: 'Vence hoy', tone: 'badge--warning' };
  return {
    label: `Faltan ${formatNumber(days)} ${days === 1 ? 'día' : 'días'}`,
    tone: 'badge--info',
  };
}
