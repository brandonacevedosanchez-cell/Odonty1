import test from 'node:test';
import assert from 'node:assert/strict';
import { PERMISSIONS, ROLE_PERMISSIONS, assignableRoles, can, getPermissions, roleChangeAccess, roleOptionsFor } from '../src/utils/permissions.js';

const superAdmin = { id: 1, role_name: 'super_admin', permissions: ROLE_PERMISSIONS.super_admin };
const admin = { id: 2, role_name: 'admin', permissions: ROLE_PERMISSIONS.admin };
const otherAdmin = { id: 3, role_name: 'admin', permissions: ROLE_PERMISSIONS.admin };
const dentist = { id: 4, role_name: 'odontologo', permissions: ROLE_PERMISSIONS.odontologo };
const receptionist = { id: 5, role_name: 'recepcionista', permissions: ROLE_PERMISSIONS.recepcionista };

test('el bypass está desactivado: cada rol solo recibe sus permisos', () => {
  assert.equal(can(admin, PERMISSIONS.USERS_VIEW), true);
  assert.equal(can(admin, PERMISSIONS.AUDIT_VIEW), true);
  assert.equal(can(admin, PERMISSIONS.CLINICS_REVIEW), false);
  assert.equal(can(admin, PERMISSIONS.CLINIC_SETTINGS), true);
  assert.equal(can(dentist, PERMISSIONS.USERS_VIEW), false);
  assert.equal(can(dentist, PERMISSIONS.CLINIC_SETTINGS), false);
  assert.equal(can(null, PERMISSIONS.USERS_VIEW), false);
  assert.equal(can(admin, 'unknown.permission'), false);
});

test('no infiere permisos desde el rol cuando permissions[] no está presente', () => {
  const adminWithoutPermissions = { role_name: 'admin' };
  assert.deepEqual(getPermissions(adminWithoutPermissions), []);
  assert.equal(can(adminWithoutPermissions, PERMISSIONS.AUDIT_VIEW), false);
});

test('la matriz clínica del odontólogo incluye agenda, historia y odontograma sin administración', () => {
  assert.deepEqual(getPermissions(dentist), [
    PERMISSIONS.PATIENTS_VIEW,
    PERMISSIONS.APPOINTMENTS_VIEW,
    PERMISSIONS.APPOINTMENTS_CREATE,
    PERMISSIONS.APPOINTMENTS_EDIT,
    PERMISSIONS.CLINICAL_HISTORY_VIEW,
    PERMISSIONS.CLINICAL_HISTORY_CREATE,
    PERMISSIONS.ODONTOGRAM_VIEW,
    PERMISSIONS.ODONTOGRAM_CREATE,
    PERMISSIONS.CONTROLS_VIEW,
    PERMISSIONS.CONTROLS_CREATE,
    PERMISSIONS.CONTROLS_EDIT,
    PERMISSIONS.NOTIFICATIONS_VIEW,
  ]);
  assert.ok(getPermissions(dentist).includes(PERMISSIONS.CONTROLS_VIEW));
  assert.ok(getPermissions(dentist).includes(PERMISSIONS.CONTROLS_CREATE));
  assert.ok(getPermissions(dentist).includes(PERMISSIONS.CONTROLS_EDIT));
  assert.ok(!getPermissions(dentist).includes(PERMISSIONS.USERS_VIEW));
  assert.deepEqual(assignableRoles(dentist), []);
});

test('la matriz propuesta de acceso clínico coincide con los roles acordados', () => {
  assert.ok(getPermissions(admin).includes(PERMISSIONS.BILLING_VIEW));
  assert.ok(!getPermissions(dentist).includes(PERMISSIONS.BILLING_VIEW));
  assert.ok(getPermissions(receptionist).includes(PERMISSIONS.PATIENTS_CREATE));
  assert.ok(!getPermissions(receptionist).includes(PERMISSIONS.CLINICAL_HISTORY_VIEW));
});

test('permissions[] de /auth/me tiene prioridad sobre la matriz por rol', () => {
  const custom = { id: 9, role_name: 'odontologo', permissions: [PERMISSIONS.ODONTOGRAM_VIEW] };
  assert.deepEqual(getPermissions(custom), [PERMISSIONS.ODONTOGRAM_VIEW]);
  assert.equal(can(custom, PERMISSIONS.ODONTOGRAM_VIEW), true);
  assert.equal(can(custom, PERMISSIONS.CLINICAL_HISTORY_CREATE), false);

  const empty = { id: 10, role_name: 'admin', permissions: [] };
  assert.deepEqual(getPermissions(empty), []);
  assert.equal(can(empty, PERMISSIONS.USERS_VIEW), false);
});

test('el rol usuario ya no se ofrece en el frontend', () => {
  assert.deepEqual(assignableRoles(admin), ['odontologo', 'recepcionista']);
  assert.ok(assignableRoles(superAdmin).includes('admin'));
  assert.ok(!assignableRoles(superAdmin).includes('super_admin'));
  assert.ok(!assignableRoles(superAdmin).includes('usuario'));
});

test('nadie cambia su propio rol', () => {
  assert.equal(roleChangeAccess(admin, admin).allowed, false);
  assert.equal(roleChangeAccess(superAdmin, superAdmin).allowed, false);
});

test('nadie modifica al super_admin', () => {
  assert.equal(roleChangeAccess(admin, superAdmin).allowed, false);
});

test('admin no modifica a otro admin, pero super_admin sí', () => {
  assert.equal(roleChangeAccess(admin, otherAdmin).allowed, false);
  assert.equal(roleChangeAccess(superAdmin, otherAdmin).allowed, true);
});

test('admin puede cambiar el rol de un odontologo y no se le ofrece admin ni su rol actual', () => {
  assert.equal(roleChangeAccess(admin, dentist).allowed, true);
  const options = roleOptionsFor(admin, dentist);
  assert.deepEqual(options, ['recepcionista']);
  assert.ok(!options.includes('admin'));
  assert.ok(!options.includes('usuario'));
});

test('un rol sin permiso de gestión no puede cambiar roles', () => {
  assert.equal(roleChangeAccess(dentist, admin).allowed, false);
  assert.deepEqual(roleOptionsFor(dentist, admin), []);
});
