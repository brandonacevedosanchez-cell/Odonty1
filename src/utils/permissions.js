// Autorización centralizada del frontend.
// IMPORTANTE: esto solo controla qué se muestra. El backend es siempre la autoridad.

import { ASSIGNABLE_USER_ROLES, ROLES } from '../constants/apiValues.js';

export { ROLES };

export const PERMISSIONS = Object.freeze({
  // Administración
  USERS_VIEW: 'users.view',
  USERS_CREATE: 'users.create',
  USERS_EDIT: 'users.edit',
  USERS_MANAGE_ROLE: 'users.manage_role',
  USERS_MANAGE_ACTIVE: 'users.manage_active',
  USERS_MANAGE_PERMISSIONS: 'users.manage_permissions',
  AUDIT_VIEW: 'audit.view',
  CLINICS_REVIEW: 'clinics.review',
  CLINIC_SETTINGS: 'clinic.settings',
  // Pacientes
  PATIENTS_VIEW: 'patients.view',
  PATIENTS_CREATE: 'patients.create',
  PATIENTS_EDIT: 'patients.edit',
  // Citas
  APPOINTMENTS_VIEW: 'appointments.view',
  APPOINTMENTS_CREATE: 'appointments.create',
  APPOINTMENTS_EDIT: 'appointments.edit',
  // Historia clínica
  CLINICAL_HISTORY_VIEW: 'clinical_history.view',
  CLINICAL_HISTORY_CREATE: 'clinical_history.create',
  CLINICAL_HISTORY_AUDIT: 'clinical_history.audit',
  // Odontograma
  ODONTOGRAM_VIEW: 'odontogram.view',
  ODONTOGRAM_CREATE: 'odontogram.create',
  // Facturación y reportes (contrato 25-nov)
  BILLING_VIEW: 'billing.view',
  BILLING_CREATE: 'billing.create',
  BILLING_VOID: 'billing.void',
  BILLING_SETTINGS: 'billing.settings',
  REPORTS_VIEW: 'reports.view',
  EXPENSES_MANAGE: 'expenses.manage',
  // Consentimientos y controles (Ley 1581)
  CONSENTS_MANAGE: 'consents.manage',
  CONTROLS_VIEW: 'controls.view',
  CONTROLS_CREATE: 'controls.create',
  CONTROLS_EDIT: 'controls.edit',
  // Notificaciones
  NOTIFICATIONS_VIEW: 'notifications.view',
  NOTIFICATIONS_CREATE: 'notifications.create',
});

// El bypass queda desactivado por defecto para respetar los roles. Solo se puede
// activar explícitamente con VITE_PERMISSION_BYPASS=true en desarrollo.
const FRONTEND_PERMISSION_BYPASS = import.meta.env?.VITE_PERMISSION_BYPASS === 'true';

export const PERMISSION_LABELS = {
  [PERMISSIONS.USERS_VIEW]: 'Ver usuarios',
  [PERMISSIONS.USERS_CREATE]: 'Crear usuarios',
  [PERMISSIONS.USERS_EDIT]: 'Editar usuarios',
  [PERMISSIONS.USERS_MANAGE_ROLE]: 'Cambiar roles',
  [PERMISSIONS.USERS_MANAGE_ACTIVE]: 'Activar/desactivar cuentas',
  [PERMISSIONS.AUDIT_VIEW]: 'Consultar auditoría',
  [PERMISSIONS.CLINICS_REVIEW]: 'Revisar clínicas',
  [PERMISSIONS.CLINIC_SETTINGS]: 'Configurar la clínica',
  [PERMISSIONS.PATIENTS_VIEW]: 'Consultar pacientes',
  [PERMISSIONS.PATIENTS_CREATE]: 'Registrar pacientes',
  [PERMISSIONS.PATIENTS_EDIT]: 'Editar pacientes',
  [PERMISSIONS.APPOINTMENTS_VIEW]: 'Consultar citas y agenda',
  [PERMISSIONS.APPOINTMENTS_CREATE]: 'Crear citas',
  [PERMISSIONS.APPOINTMENTS_EDIT]: 'Reprogramar, cancelar y cambiar estado de citas',
  [PERMISSIONS.CLINICAL_HISTORY_VIEW]: 'Consultar historia clínica',
  [PERMISSIONS.CLINICAL_HISTORY_CREATE]: 'Registrar consultas clínicas',
  [PERMISSIONS.CLINICAL_HISTORY_AUDIT]: 'Consultar accesos a historia clínica',
  [PERMISSIONS.ODONTOGRAM_VIEW]: 'Consultar odontograma',
  [PERMISSIONS.ODONTOGRAM_CREATE]: 'Registrar hallazgos del odontograma',
  [PERMISSIONS.BILLING_VIEW]: 'Consultar facturación y pagos',
  [PERMISSIONS.BILLING_CREATE]: 'Crear facturas y registrar pagos',
  [PERMISSIONS.BILLING_VOID]: 'Anular facturas',
  [PERMISSIONS.BILLING_SETTINGS]: 'Configurar la facturación',
  [PERMISSIONS.REPORTS_VIEW]: 'Consultar reportes',
  [PERMISSIONS.EXPENSES_MANAGE]: 'Gestionar gastos',
  [PERMISSIONS.CONSENTS_MANAGE]: 'Gestionar autorizaciones de datos',
  [PERMISSIONS.CONTROLS_VIEW]: 'Consultar controles',
  [PERMISSIONS.CONTROLS_CREATE]: 'Crear controles',
  [PERMISSIONS.CONTROLS_EDIT]: 'Editar controles',
  [PERMISSIONS.NOTIFICATIONS_VIEW]: 'Consultar notificaciones',
  [PERMISSIONS.NOTIFICATIONS_CREATE]: 'Crear notificaciones',
};

// Matriz de referencia del frontend. El backend conserva la autorización final.
export const ROLE_PERMISSIONS = {
  [ROLES.SUPER_ADMIN]: [
    PERMISSIONS.USERS_VIEW,
    PERMISSIONS.USERS_CREATE,
    PERMISSIONS.USERS_EDIT,
    PERMISSIONS.USERS_MANAGE_ROLE,
    PERMISSIONS.USERS_MANAGE_ACTIVE,
    PERMISSIONS.USERS_MANAGE_PERMISSIONS,
    PERMISSIONS.AUDIT_VIEW,
    PERMISSIONS.CLINICS_REVIEW,
    PERMISSIONS.CLINIC_SETTINGS,
    PERMISSIONS.BILLING_SETTINGS,
    PERMISSIONS.PATIENTS_VIEW,
    PERMISSIONS.PATIENTS_CREATE,
    PERMISSIONS.PATIENTS_EDIT,
    PERMISSIONS.APPOINTMENTS_VIEW,
    PERMISSIONS.APPOINTMENTS_CREATE,
    PERMISSIONS.APPOINTMENTS_EDIT,
    PERMISSIONS.CLINICAL_HISTORY_VIEW,
    PERMISSIONS.CLINICAL_HISTORY_CREATE,
    PERMISSIONS.ODONTOGRAM_VIEW,
    PERMISSIONS.ODONTOGRAM_CREATE,
    PERMISSIONS.BILLING_VIEW,
    PERMISSIONS.NOTIFICATIONS_VIEW,
    PERMISSIONS.NOTIFICATIONS_CREATE,
  ],
  [ROLES.ADMIN]: [
    PERMISSIONS.USERS_VIEW,
    PERMISSIONS.USERS_CREATE,
    PERMISSIONS.USERS_EDIT,
    PERMISSIONS.USERS_MANAGE_ROLE,
    PERMISSIONS.USERS_MANAGE_ACTIVE,
    PERMISSIONS.USERS_MANAGE_PERMISSIONS,
    PERMISSIONS.AUDIT_VIEW,
    PERMISSIONS.CLINIC_SETTINGS,
    PERMISSIONS.BILLING_SETTINGS,
    PERMISSIONS.PATIENTS_VIEW,
    PERMISSIONS.PATIENTS_CREATE,
    PERMISSIONS.PATIENTS_EDIT,
    PERMISSIONS.APPOINTMENTS_VIEW,
    PERMISSIONS.APPOINTMENTS_CREATE,
    PERMISSIONS.APPOINTMENTS_EDIT,
    PERMISSIONS.CLINICAL_HISTORY_VIEW,
    PERMISSIONS.CLINICAL_HISTORY_CREATE,
    PERMISSIONS.ODONTOGRAM_VIEW,
    PERMISSIONS.ODONTOGRAM_CREATE,
    PERMISSIONS.BILLING_VIEW,
    PERMISSIONS.NOTIFICATIONS_VIEW,
    PERMISSIONS.NOTIFICATIONS_CREATE,
  ],
  [ROLES.ODONTOLOGO]: [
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
  ],
  [ROLES.RECEPCIONISTA]: [
    PERMISSIONS.PATIENTS_VIEW,
    PERMISSIONS.PATIENTS_CREATE,
    PERMISSIONS.PATIENTS_EDIT,
    PERMISSIONS.APPOINTMENTS_VIEW,
    PERMISSIONS.APPOINTMENTS_CREATE,
    PERMISSIONS.APPOINTMENTS_EDIT,
    PERMISSIONS.BILLING_VIEW,
    PERMISSIONS.NOTIFICATIONS_VIEW,
  ],
};

export const ROLE_LABELS = {
  [ROLES.SUPER_ADMIN]: 'Superadministrador',
  [ROLES.ADMIN]: 'Administrador',
  [ROLES.ODONTOLOGO]: 'Odontólogo',
  [ROLES.RECEPCIONISTA]: 'Recepcionista',
};

export const ROLE_DESCRIPTIONS = {
  [ROLES.SUPER_ADMIN]:
    'Todos los permisos: administra usuarios, revisa clínicas, consulta la auditoría y accede a los módulos clínicos de todas las clínicas.',
  [ROLES.ADMIN]:
    'Administra usuarios y la configuración REPS de su clínica, y accede a pacientes, citas, historia clínica, odontograma, facturación y notificaciones.',
  [ROLES.ODONTOLOGO]:
    'Acceso a pacientes, agenda, historia clínica, odontograma y controles. Puede registrar consultas, hallazgos clínicos y controles.',
  [ROLES.RECEPCIONISTA]:
    'Acceso a pacientes, agenda, facturación y notificaciones. Puede registrar pacientes y gestionar citas.',
};

export const ALL_ROLES = Object.values(ROLES);

export const roleLabel = (role) => ROLE_LABELS[role] ?? role ?? '—';

export function getPermissions(user) {
  return Array.isArray(user?.permissions) ? user.permissions : [];
}

export function can(user, permission) {
  if (!user) return false;
  if (FRONTEND_PERMISSION_BYPASS) return Object.values(PERMISSIONS).includes(permission);
  return getPermissions(user).includes(permission);
}

export function canAny(user, permissions) {
  return permissions.some((permission) => can(user, permission));
}

/** Roles que el usuario puede asignar al crear o cambiar roles (el super_admin nunca se asigna). */
export function assignableRoles(user) {
  if (user?.role_name === ROLES.SUPER_ADMIN) {
    return [...ASSIGNABLE_USER_ROLES];
  }
  if (user?.role_name === ROLES.ADMIN) {
    return ASSIGNABLE_USER_ROLES.filter((role) => role !== ROLES.ADMIN);
  }
  return [];
}

/**
 * Indica si `actor` puede intentar cambiar el rol de `target`.
 * Devuelve { allowed, reason } para poder explicar por qué se bloquea la acción.
 */
export function roleChangeAccess(actor, target) {
  if (!can(actor, PERMISSIONS.USERS_MANAGE_ROLE)) {
    return { allowed: false, reason: 'No tienes permiso para cambiar roles.' };
  }
  if (!actor || !target) return { allowed: false, reason: 'Usuario no disponible.' };
  if (actor.id === target.id) {
    return { allowed: false, reason: 'No puedes cambiar tu propio rol.' };
  }
  if (target.role_name === ROLES.SUPER_ADMIN) {
    return { allowed: false, reason: 'No se puede modificar el rol del superadministrador.' };
  }
  if (actor.role_name === ROLES.ADMIN && target.role_name === ROLES.ADMIN) {
    return { allowed: false, reason: 'Un administrador no puede modificar a otro administrador.' };
  }
  return { allowed: true, reason: '' };
}

/** Roles disponibles para el cambio de rol de `target` (excluye su rol actual). */
export function roleOptionsFor(actor, target) {
  return assignableRoles(actor).filter((role) => role !== target?.role_name);
}
