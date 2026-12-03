import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appointmentInstant,
  appointmentWindowLabel,
  evaluateRegistrationWindow,
  formatBogotaDateTime,
  getRegistrationWindow,
  isAppointmentSelectable,
} from '../src/utils/appointmentWindow.js';

const appointment = (overrides = {}) => ({
  scheduled_date: '2026-11-20',
  start_time: '10:00',
  end_time: '11:00',
  status: 'confirmada',
  ...overrides,
});

test('convierte la cita a un instante de Colombia con offset fijo', () => {
  assert.equal(appointmentInstant('2026-11-20', '10:00').toISOString(), '2026-11-20T15:00:00.000Z');
  assert.equal(appointmentInstant('2026-11-20', '10:00:00').toISOString(), '2026-11-20T15:00:00.000Z');
  assert.equal(appointmentInstant('', '10:00'), null);
  assert.equal(appointmentInstant('2026-11-20', ''), null);
});

test('la ventana cierra dos horas después de end_time', () => {
  const window = getRegistrationWindow(appointment());
  assert.equal(window.startsAt.toISOString(), '2026-11-20T15:00:00.000Z');
  assert.equal(window.closesAt.toISOString(), '2026-11-20T18:00:00.000Z');
});

test('permite registrar entre el inicio y dos horas después del fin', () => {
  assert.equal(evaluateRegistrationWindow(appointment(), new Date('2026-11-20T10:00:00-05:00')).allowed, true);
  assert.equal(evaluateRegistrationWindow(appointment(), new Date('2026-11-20T12:59:00-05:00')).allowed, true);
  assert.equal(evaluateRegistrationWindow(appointment(), new Date('2026-11-20T13:00:00-05:00')).allowed, true);
});

test('bloquea antes del inicio con la fecha y hora de apertura', () => {
  const result = evaluateRegistrationWindow(appointment(), new Date('2026-11-20T09:59:00-05:00'));
  assert.equal(result.allowed, false);
  assert.match(result.reason, /aún no ha empezado/);
  assert.match(result.reason, /2026-11-20 a las 10:00/);
  assert.equal(result.suggestsClarification, false);
});

test('bloquea después del cierre y sugiere una nota aclaratoria', () => {
  const result = evaluateRegistrationWindow(appointment(), new Date('2026-11-20T13:01:00-05:00'));
  assert.equal(result.allowed, false);
  assert.match(result.reason, /Ya pasó el tiempo para registrar/);
  assert.match(result.reason, /nota aclaratoria/);
  assert.equal(result.suggestsClarification, true);
});

test('bloquea citas canceladas y no asistidas', () => {
  const cancelled = evaluateRegistrationWindow(appointment({ status: 'cancelada' }));
  const missed = evaluateRegistrationWindow(appointment({ status: 'no_asistio' }));
  assert.equal(cancelled.allowed, false);
  assert.match(cancelled.reason, /cancelada/);
  assert.equal(missed.allowed, false);
  assert.match(missed.reason, /no asistió/);
});

test('sin end_time no se puede calcular el cierre y decide el backend', () => {
  const result = evaluateRegistrationWindow(appointment({ end_time: null }), new Date('2026-11-20T16:00:00-05:00'));
  assert.equal(result.allowed, true);
  assert.equal(result.closesAt, null);
});

test('formatea en hora de Bogotá sin importar la zona del equipo', () => {
  assert.equal(formatBogotaDateTime(new Date('2026-11-20T20:30:00Z')), '2026-11-20 a las 15:30');
});

test('los selectores excluyen canceladas y marcan las citas fuera de horario', () => {
  assert.equal(isAppointmentSelectable(appointment()), true);
  assert.equal(isAppointmentSelectable(appointment({ status: 'cancelada' })), false);
  assert.equal(isAppointmentSelectable(appointment({ status: 'no_asistio' })), false);

  const now = new Date('2026-11-20T15:00:00Z'); // 10:00 en Bogotá: dentro
  assert.equal(appointmentWindowLabel(appointment(), now), '');
  assert.equal(appointmentWindowLabel(appointment(), new Date('2026-11-20T12:00:00Z')), 'fuera de horario');
});
