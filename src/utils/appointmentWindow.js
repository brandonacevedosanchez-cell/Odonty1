// Ventana de registro clínico (contrato 19-nov-2026).
// Se puede registrar la consulta o el odontograma desde la hora de inicio de la
// cita hasta 2 horas después de su hora de fin, en hora de Colombia.
// Colombia no aplica horario de verano: se usa el offset fijo -05:00, de modo
// que las comparaciones son entre instantes y no dependen de la zona del equipo.

const BOGOTA_OFFSET = '-05:00';
export const REGISTRATION_WINDOW_AFTER_END_HOURS = 2;

const HOUR_MS = 60 * 60 * 1000;

function clockPart(value) {
  const match = String(value ?? '').trim().match(/^(\d{2}):(\d{2})/);
  return match ? `${match[1]}:${match[2]}` : '';
}

/**
 * Convierte `scheduled_date` + `HH:MM[:SS]` a un instante de Colombia.
 * Devuelve null si falta la fecha o la hora, para no bloquear por datos incompletos.
 */
export function appointmentInstant(date, time) {
  const day = String(date ?? '').trim().slice(0, 10);
  const clock = clockPart(time);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !clock) return null;
  const instant = new Date(`${day}T${clock}:00${BOGOTA_OFFSET}`);
  return Number.isNaN(instant.getTime()) ? null : instant;
}

/** Rango en el que el backend acepta el registro para una cita. */
export function getRegistrationWindow(appointment) {
  const startsAt = appointmentInstant(appointment?.scheduled_date, appointment?.start_time);
  const endsAt = appointmentInstant(appointment?.scheduled_date, appointment?.end_time);
  const closesAt = endsAt
    ? new Date(endsAt.getTime() + REGISTRATION_WINDOW_AFTER_END_HOURS * HOUR_MS)
    : null;
  return { startsAt, endsAt, closesAt };
}

/** Fecha y hora legibles en hora de Bogotá, con el formato pedido por el contrato. */
export function formatBogotaDateTime(value) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')} a las ${get('hour')}:${get('minute')}`;
}

const BLOCKED_STATUS_MESSAGES = {
  cancelada: 'La cita está cancelada: no se pueden registrar datos clínicos.',
  no_asistio: 'El paciente no asistió a esta cita: no se pueden registrar datos clínicos.',
};

/** Las citas canceladas o no asistidas no se ofrecen para registrar datos clínicos. */
export function isAppointmentSelectable(appointment) {
  return !Object.prototype.hasOwnProperty.call(BLOCKED_STATUS_MESSAGES, appointment?.status);
}

/** Texto adicional para el selector: marca las citas fuera de la ventana de registro. */
export function appointmentWindowLabel(appointment, now = new Date()) {
  if (!isAppointmentSelectable(appointment)) return 'no disponible';
  return evaluateRegistrationWindow(appointment, now).allowed ? '' : 'fuera de horario';
}

/**
 * Evalúa si la cita permite registrar en este momento.
 * Devuelve { allowed, reason, suggestsClarification, startsAt, closesAt }.
 * `allowed` es solo una ayuda visual: el backend sigue siendo la autoridad y
 * la respuesta 400 debe mostrarse aunque aquí parezca permitido.
 */
export function evaluateRegistrationWindow(appointment, now = new Date()) {
  const window = getRegistrationWindow(appointment);

  const statusMessage = BLOCKED_STATUS_MESSAGES[appointment?.status];
  if (statusMessage) {
    return { ...window, allowed: false, reason: statusMessage, suggestsClarification: false };
  }

  // Sin fecha u hora completas no se puede calcular: se deja decidir al backend.
  if (!window.startsAt) {
    return { ...window, allowed: true, reason: '', suggestsClarification: false };
  }

  if (now.getTime() < window.startsAt.getTime()) {
    return {
      ...window,
      allowed: false,
      reason: `La cita aún no ha empezado: podrás registrar desde el ${formatBogotaDateTime(window.startsAt)}.`,
      suggestsClarification: false,
    };
  }

  if (window.closesAt && now.getTime() > window.closesAt.getTime()) {
    return {
      ...window,
      allowed: false,
      reason: `Ya pasó el tiempo para registrar en esta cita (hasta 2 horas después de terminar, ${formatBogotaDateTime(window.closesAt)}). Si necesitas corregir algo, agrega una nota aclaratoria.`,
      suggestsClarification: true,
    };
  }

  return { ...window, allowed: true, reason: '', suggestsClarification: false };
}
