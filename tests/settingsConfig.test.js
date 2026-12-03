import test from 'node:test';
import assert from 'node:assert/strict';
import { PERMISSIONS } from '../src/utils/permissions.js';
import {
  availableSettingsTabs,
  buildClinicPayload,
  clinicToForm,
  validateAgenda,
  validateClinicProfile,
  validateReminders,
  validateClinicConfig,
} from '../src/pages/settings/clinicConfig.js';

test('las pestañas respetan permissions[] de /auth/me', () => {
  const none = availableSettingsTabs(() => false).map((tab) => tab.id);
  assert.deepEqual(none, ['account', 'security']);

  const withClinic = availableSettingsTabs((permission) => permission === PERMISSIONS.CLINIC_SETTINGS).map((tab) => tab.id);
  assert.deepEqual(withClinic, ['account', 'security', 'clinic', 'schedule', 'reminders', 'privacy']);

  const withBilling = availableSettingsTabs((permission) => permission === PERMISSIONS.BILLING_SETTINGS).map((tab) => tab.id);
  assert.deepEqual(withBilling, ['account', 'security', 'billing']);
});

test('la pestaña Suscripción solo aparece para el administrador de la clínica', () => {
  const admin = availableSettingsTabs(() => true, 'admin').map((tab) => tab.id);
  assert.ok(admin.includes('subscription'));

  const superAdmin = availableSettingsTabs(() => true, 'super_admin').map((tab) => tab.id);
  assert.equal(superAdmin.includes('subscription'), false);

  const dentist = availableSettingsTabs(() => true, 'odontologo').map((tab) => tab.id);
  assert.equal(dentist.includes('subscription'), false);
});

test('valida los datos de contacto y REPS de la clínica', () => {
  assert.deepEqual(validateClinicProfile({}), {});
  assert.match(validateClinicProfile({ email: 'no-es-correo' }).email, /correo/);
  assert.match(validateClinicProfile({ phone: '12' }).phone, /teléfono/);
  assert.match(validateClinicProfile({ reps_code: '123' }).reps_code, /10 y 12/);
  assert.match(validateClinicProfile({ reps_site_number: '1' }).reps_site_number, /2 dígitos/);
});

test('los topes UI de clínica permiten conservar los valores cargados aunque excedan el máximo', () => {
  const original = {
    phone: `+1${'2'.repeat(33)}`,
    email: `a@${'b'.repeat(255)}.co`,
    address: 'x'.repeat(210),
    city: 'x'.repeat(110),
  };
  assert.deepEqual(validateClinicProfile(original, original), {});
  assert.match(validateClinicProfile({ ...original, address: `${original.address}x` }, original).address, /210/);
});

test('valida agenda y recordatorios según los rangos del contrato', () => {
  assert.deepEqual(validateAgenda({
    opening_time: '08:00',
    closing_time: '17:00',
    working_days: ['1', '2', '3'],
    default_appointment_minutes: 30,
  }), {});
  assert.match(validateAgenda({ opening_time: '08:00', working_days: [] }).closing_time, /cierre/);
  assert.match(validateAgenda({ working_days: [] }).working_days, /al menos un día/);
  assert.match(validateAgenda({ working_days: ['1'], default_appointment_minutes: 5 }).default_appointment_minutes, /10 y 240/);

  assert.deepEqual(validateReminders({
    appointment_reminder_first_hours: 24,
    appointment_reminder_second_hours: 2,
    control_reminder_first_days: 15,
    control_reminder_second_days: 3,
  }), {});
  assert.match(validateReminders({
    appointment_reminder_first_hours: 2,
    appointment_reminder_second_hours: 24,
  }).appointment_reminder_second_hours, /menor o igual/);
});

test('el PATCH solo incluye campos modificados y normaliza horas y días', () => {
  const original = {
    phone: '3001234567',
    email: 'a@b.co',
    opening_time: '08:00:00',
    closing_time: '17:00:00',
    working_days: '1,2,3',
    default_appointment_minutes: 30,
  };
  assert.deepEqual(buildClinicPayload('profile', { ...original, city: 'Cali' }, original), { city: 'Cali' });
  assert.deepEqual(
    buildClinicPayload('agenda', {
      opening_time: '09:00',
      closing_time: '17:00:00',
      working_days: ['1', '2', '3', '4'],
      default_appointment_minutes: '30',
    }, original),
    { opening_time: '09:00:00', working_days: '1,2,3,4' },
  );
  assert.deepEqual(
    buildClinicPayload('reminders', {
      appointment_reminder_first_hours: '24',
      appointment_reminder_second_hours: 0,
      control_reminder_first_days: 0,
      control_reminder_second_days: 0,
    }, { appointment_reminder_first_hours: 48 }),
    { appointment_reminder_first_hours: 24 },
  );
});

test('convierte la clínica de la API al formulario editable', () => {
  assert.deepEqual(clinicToForm('agenda', {
    opening_time: '08:30:00',
    closing_time: '18:00:00',
    working_days: '1,2,3',
    default_appointment_minutes: 45,
  }), {
    opening_time: '08:30',
    closing_time: '18:00',
    working_days: ['1', '2', '3'],
    default_appointment_minutes: 45,
  });
  assert.deepEqual(validateClinicConfig('reminders', {}), {});
});
