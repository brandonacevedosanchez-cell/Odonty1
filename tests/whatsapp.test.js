import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  getAppointmentWhatsAppLink,
  getControlWhatsAppLink,
  getPatientWhatsAppLink,
  listWhatsAppPurposes,
} from '../src/services/whatsappService.js';
import * as tokens from '../src/services/tokenStorage.js';
import { PERMISSIONS } from '../src/utils/permissions.js';
import {
  isPhoneNotWhatsApp,
  purposeAppliesTo,
  recipientLabel,
  whatsappAccess,
} from '../src/utils/whatsapp.js';

const json = (status, body) => new Response(JSON.stringify(body), { status });

let calls;

beforeEach(() => {
  tokens.clearTokens();
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: new URL(url), method: init?.method ?? 'GET' });
    return json(200, {
      url: 'https://wa.me/573001112233?text=Hola',
      phone: '3001112233',
      recipient_name: 'Ana Pérez',
      recipient_type: 'paciente',
      purpose: 'recordatorio',
      message: 'Hola',
      consent_valid: true,
      aviso: '',
    });
  };
});

test('GET /whatsapp/patients/{id} acepta text', async () => {
  await getPatientWhatsAppLink(7, { text: '  Hola Ana  ' });
  assert.equal(calls[0].url.pathname, '/whatsapp/patients/7');
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].url.searchParams.get('text'), 'Hola Ana');
});

test('GET /whatsapp/appointments/{id} envía purpose y text', async () => {
  await getAppointmentWhatsAppLink(9, { purpose: 'recordatorio', text: 'Tu cita es mañana' });
  assert.equal(calls[0].url.pathname, '/whatsapp/appointments/9');
  assert.equal(calls[0].url.searchParams.get('purpose'), 'recordatorio');
  assert.equal(calls[0].url.searchParams.get('text'), 'Tu cita es mañana');
});

test('GET /whatsapp/controls/{id} acepta text', async () => {
  await getControlWhatsAppLink(3, { text: 'Te esperamos para el control' });
  assert.equal(calls[0].url.pathname, '/whatsapp/controls/3');
  assert.equal(calls[0].url.searchParams.get('text'), 'Te esperamos para el control');
});

test('GET /whatsapp/purposes devuelve el catálogo', async () => {
  globalThis.fetch = async (url) => {
    calls.push({ url: new URL(url), method: 'GET' });
    return json(200, [{ code: 'recordatorio', label: 'Recordatorio', applies_to: ['appointment'] }]);
  };
  const purposes = await listWhatsAppPurposes();
  assert.equal(calls[0].url.pathname, '/whatsapp/purposes');
  assert.equal(purposes[0].code, 'recordatorio');
});

test('422 PHONE_NOT_WHATSAPP se reconoce con el code del contrato', async () => {
  globalThis.fetch = async () => json(422, {
    detail: { code: 'PHONE_NOT_WHATSAPP', message: 'El teléfono no tiene WhatsApp.' },
  });

  await assert.rejects(
    () => getPatientWhatsAppLink(7),
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, 'PHONE_NOT_WHATSAPP');
      assert.equal(isPhoneNotWhatsApp(error), true);
      return true;
    },
  );
});

test('el botón se oculta si no hay permiso para el recurso', () => {
  const none = whatsappAccess(() => false);
  assert.deepEqual(none, { patient: false, appointment: false, control: false });

  const patientOnly = whatsappAccess((permission) => permission === PERMISSIONS.PATIENTS_VIEW);
  assert.equal(patientOnly.patient, true);
  assert.equal(patientOnly.appointment, false);
  assert.equal(patientOnly.control, false);
});

test('filtra propósitos por applies_to y etiqueta al acudiente', () => {
  assert.equal(purposeAppliesTo({ applies_to: ['appointment'] }, 'appointment'), true);
  assert.equal(purposeAppliesTo({ applies_to: ['control'] }, 'appointment'), false);
  assert.equal(purposeAppliesTo({ applies_to: 'cita' }, 'appointment'), true);
  assert.equal(purposeAppliesTo({ applies_to: ['appointments', 'controls'] }, 'appointment'), true);
  assert.match(recipientLabel('acudiente'), /menor de edad/i);
});
