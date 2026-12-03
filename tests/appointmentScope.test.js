import test from 'node:test';
import assert from 'node:assert/strict';
import { listAppointments } from '../src/services/appointmentsService.js';
import {
  appointmentListParams,
  appointmentScopeDentistId,
  isOdontologo,
} from '../src/utils/appointmentScope.js';

const dentist = { id: 4, role_name: 'odontologo' };
const admin = { id: 2, role_name: 'admin' };
const receptionist = { id: 5, role_name: 'recepcionista' };

test('solo el odontólogo se considera con agenda propia', () => {
  assert.equal(isOdontologo(dentist), true);
  assert.equal(isOdontologo(admin), false);
  assert.equal(isOdontologo(receptionist), false);
  assert.equal(isOdontologo(null), false);
});

test('el odontólogo envía su dentist_id y los demás roles no filtran', () => {
  assert.equal(appointmentScopeDentistId(dentist), 4);
  assert.equal(appointmentScopeDentistId(admin), undefined);
  assert.equal(appointmentScopeDentistId(receptionist), undefined);
  assert.equal(appointmentScopeDentistId(null), undefined);
});

test('“Ver toda la agenda” desactiva el filtro solo para el odontólogo', () => {
  assert.equal(appointmentScopeDentistId(dentist, { viewAll: true }), undefined);
  assert.equal(appointmentScopeDentistId(admin, { viewAll: true }), undefined);

  assert.deepEqual(appointmentListParams(dentist, { patientId: 21 }), {
    patientId: 21,
    dentistId: 4,
  });
  assert.deepEqual(appointmentListParams(dentist, { patientId: 21, viewAll: true }), {
    patientId: 21,
    dentistId: undefined,
  });
  assert.deepEqual(appointmentListParams(admin, { patientId: 21 }), {
    patientId: 21,
    dentistId: undefined,
  });
});

test('listAppointments arma la consulta con dentist_id solo cuando corresponde', async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    calls.push(new URL(url));
    return new Response(JSON.stringify([]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    await listAppointments(appointmentListParams(dentist, { patientId: 21 }));
    await listAppointments(appointmentListParams(dentist, { patientId: 21, viewAll: true }));
    await listAppointments(appointmentListParams(admin, { patientId: 21 }));
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(calls[0].searchParams.get('dentist_id'), '4');
  assert.equal(calls[0].searchParams.get('patient_id'), '21');
  assert.equal(calls[1].searchParams.get('dentist_id'), null);
  assert.equal(calls[1].searchParams.get('patient_id'), '21');
  assert.equal(calls[2].searchParams.get('dentist_id'), null);
  assert.equal(calls[2].searchParams.get('patient_id'), '21');
});
