import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_LIMITS } from '../src/constants/fieldLimits.js';
import {
  CONTROL_STATUSES,
  controlDueMeta,
  controlStatusLabel,
  todayInBogota,
  tomorrowInBogota,
  validateControlDraft,
} from '../src/utils/controls.js';

test('el motivo del control tiene el tope UI del contrato frontend', () => {
  assert.deepEqual([FIELD_LIMITS.controlReason.max, FIELD_LIMITS.controlReason.source], [255, 'ui']);
  const base = { patient_id: '5', due_date: '2026-12-05', reason: 'x'.repeat(256) };
  assert.match(validateControlDraft(base, { today: '2026-12-03' }).reason, /máximo 255/);
  assert.equal(validateControlDraft({ ...base, reason: 'x'.repeat(255) }, { today: '2026-12-03' }).reason, undefined);
});

test('crear o editar control exige fecha futura y cita solo en estado agendado', () => {
  const base = { patient_id: '5', due_date: '2026-12-03', reason: 'Control' };
  assert.match(validateControlDraft(base, { today: '2026-12-03' }).due_date, /posterior a hoy/);
  assert.deepEqual(validateControlDraft({ ...base, due_date: '2026-12-04' }, { today: '2026-12-03' }), {});
  assert.match(
    validateControlDraft({ ...base, due_date: '2026-12-04', status: 'agendado' }, { today: '2026-12-03' }).appointment_id,
    /Selecciona una cita/,
  );
  assert.equal(
    validateControlDraft({ ...base, due_date: '2026-12-04', status: 'agendado', appointment_id: '12' }, { today: '2026-12-03' }).appointment_id,
    undefined,
  );
  assert.match(
    validateControlDraft({ ...base, due_date: '2026-02-31' }, { today: '2026-01-01' }).due_date,
    /Selecciona la fecha/,
  );
  assert.match(
    validateControlDraft({ ...base, due_date: '2026-12-04', status: 'otro' }, { today: '2026-12-03' }).status,
    /estado válido/,
  );
});

test('estados se traducen y days_left negativo se marca vencido en rojo', () => {
  assert.deepEqual(CONTROL_STATUSES, ['pendiente', 'agendado', 'cancelado']);
  assert.deepEqual(
    CONTROL_STATUSES.map(controlStatusLabel),
    ['Pendiente', 'Agendado', 'Cancelado'],
  );
  assert.deepEqual(controlDueMeta({ days_left: -2 }), { label: 'Vencido hace 2 días', tone: 'badge--danger' });
});

test('la fecha de hoy se calcula en la zona de Bogotá', () => {
  assert.equal(todayInBogota(new Date('2026-12-03T04:30:00.000Z')), '2026-12-02');
  assert.equal(tomorrowInBogota(new Date('2026-12-03T04:30:00.000Z')), '2026-12-03');
});
