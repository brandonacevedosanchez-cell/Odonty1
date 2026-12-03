import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPermissionChanges } from '../src/modules/usuarios/userPermissions.js';

test('builds granted and revoked permission overrides from editable checks', () => {
  const permissions = {
    editable: ['patients.view', 'patients.create', 'appointments.view'],
    role_permissions: ['patients.view', 'appointments.view'],
    effective: ['patients.view', 'appointments.view'],
  };

  assert.deepEqual(
    buildPermissionChanges(permissions, ['patients.view', 'patients.create', 'billing.create']),
    {
      granted: ['patients.create'],
      revoked: ['appointments.view'],
    },
  );
});
