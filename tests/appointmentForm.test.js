import assert from 'node:assert/strict';
import test from 'node:test';
import { APPOINTMENT_ORIGINS } from '../src/services/appointmentsService.js';
import { normalizeAppointmentFormLists, normalizeAppointmentOrigins } from '../src/utils/appointmentForm.js';

test('appointment form normalizes absent, empty, and partially null result lists', () => {
  assert.deepEqual(normalizeAppointmentFormLists(), {
    appointments: [],
    patients: [],
    dentists: [],
    origins: [],
  });
  assert.deepEqual(
    normalizeAppointmentFormLists({
      appointments: [null, { id: 1 }],
      patients: undefined,
      dentists: [],
      origins: null,
    }),
    {
      appointments: [{ id: 1 }],
      patients: [],
      dentists: [],
      origins: [],
    },
  );
});

test('appointment form normalizes origin catalogs in string or object format', () => {
  assert.deepEqual(normalizeAppointmentOrigins(undefined), []);
  assert.deepEqual(normalizeAppointmentOrigins([]), []);
  assert.deepEqual(
    normalizeAppointmentOrigins(['presencial', 'whatsapp', null, { label: 'Inválido' }, { value: 'llamada' }]),
    [
      { value: 'presencial', label: 'Presencial' },
      { value: 'whatsapp', label: 'WhatsApp' },
      { value: 'llamada', label: 'Llamada' },
    ],
  );
  assert.deepEqual(normalizeAppointmentOrigins(APPOINTMENT_ORIGINS), [
    { value: 'presencial', label: 'Presencial' },
    { value: 'llamada', label: 'Llamada' },
    { value: 'whatsapp', label: 'WhatsApp' },
  ]);
  assert.deepEqual(
    normalizeAppointmentOrigins([{ value: 'visita', label: 'Visita domiciliaria' }]),
    [{ value: 'visita', label: 'Visita domiciliaria' }],
  );
});
