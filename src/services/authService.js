import { request } from './apiClient.js';
import * as tokens from './tokenStorage.js';
import { AUTH_TOKENS_IN_BODY } from '../config/env.js';

/**
 * POST /auth/login
 * Devuelve { mfaRequired: true, mfaToken } o guarda los tokens y devuelve { mfaRequired: false }.
 * El mfa_token NO es un access token: nunca se guarda como tal.
 */
export async function login(email, password) {
  const data = await request('/auth/login', {
    method: 'POST',
    body: { email, password },
    auth: false,
  });

  if (data?.mfa_required && data?.mfa_token) {
    return { mfaRequired: true, mfaToken: data.mfa_token };
  }

  tokens.storeLoginTokens(data);
  return { mfaRequired: false };
}

/** POST /auth/mfa/verify → tokens, igual que el login. */
export async function verifyMfa(mfaToken, code) {
  const data = await request('/auth/mfa/verify', {
    method: 'POST',
    body: { mfa_token: mfaToken, code },
    auth: false,
  });
  tokens.storeLoginTokens(data);
}

/** GET /auth/me (funciona aunque must_change_password sea true). */
export const fetchMe = () => request('/auth/me');

/**
 * POST /auth/logout (204). Borra las cookies de sesión.
 * Compatibilidad: si el backend anterior rechaza la llamada sin body y aún hay un
 * refresh token local, se reintenta con { refresh_token }. Siempre limpia la sesión local.
 */
export async function logout() {
  const refreshToken = AUTH_TOKENS_IN_BODY ? tokens.getRefreshToken() : null;
  try {
    await request('/auth/logout', { method: 'POST', auth: false });
  } catch (error) {
    const rejected = error?.status >= 400 && error.status < 500;
    if (refreshToken && rejected) {
      try {
        await request('/auth/logout', { method: 'POST', body: { refresh_token: refreshToken }, auth: false });
      } catch {
        /* la sesión local se cierra de todas formas */
      }
    }
  } finally {
    tokens.clearTokens();
  }
}

/** POST /auth/change-password (204). El backend cierra todas las sesiones: se borran los tokens. */
export async function changePassword(currentPassword, newPassword) {
  await request('/auth/change-password', {
    method: 'POST',
    body: { current_password: currentPassword, new_password: newPassword },
  });
  tokens.clearTokens();
}

/** POST /auth/forgot-password. Envía un código de 6 dígitos al correo (ruta pública). */
export const requestPasswordReset = (email) =>
  request('/auth/forgot-password', {
    method: 'POST',
    body: { email },
    auth: false,
  });

/** POST /auth/reset-password. Código + contraseña nueva (ruta pública). */
export const resetPassword = ({ email, code, newPassword }) =>
  request('/auth/reset-password', {
    method: 'POST',
    body: { email, code, new_password: newPassword },
    auth: false,
  });

/** PATCH /auth/me. Solo nombre y teléfono; correo, documento y rol los cambia el admin. */
export const updateMe = ({ full_name, phone_number }) =>
  request('/auth/me', {
    method: 'PATCH',
    body: Object.fromEntries(
      Object.entries({ full_name, phone_number }).filter(([, value]) => value !== undefined),
    ),
  });

/** GET /auth/sessions → SessionOut[] (la más reciente primero). */
export const listSessions = () => request('/auth/sessions');

/** DELETE /auth/sessions/{id} (204). */
export const closeSession = (sessionId) =>
  request(`/auth/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });

/** POST /auth/sessions/revoke-others → { detail, closed }. */
export const closeOtherSessions = () =>
  request('/auth/sessions/revoke-others', { method: 'POST' });

/** POST /auth/mfa/setup (Bearer). Devuelve MFASetupOut { secret, otpauth_uri }. */
export const setupMfa = () => request('/auth/mfa/setup', { method: 'POST' });

/** POST /auth/mfa/enable (Bearer). Devuelve { detail, backup_codes[8], aviso }. */
export const enableMfa = (code) => request('/auth/mfa/enable', { method: 'POST', body: { code } });

/** POST /auth/mfa/disable (Bearer). Acepta 6 dígitos o un código de respaldo. */
export const disableMfa = (code) => request('/auth/mfa/disable', { method: 'POST', body: { code } });

/** GET /auth/mfa/backup-codes → { mfa_enabled, remaining, total, generated_at }. */
export const getBackupCodeStatus = () => request('/auth/mfa/backup-codes');

/** POST /auth/mfa/backup-codes. Genera 8 códigos nuevos; invalida los anteriores. */
export const generateBackupCodes = (code) =>
  request('/auth/mfa/backup-codes', { method: 'POST', body: { code } });
