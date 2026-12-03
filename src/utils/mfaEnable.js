/**
 * Aplica el resultado de POST /auth/mfa/enable.
 *
 * Los `backup_codes` se entregan UNA sola vez, así que se muestran antes de
 * cualquier refresh. Si `refreshUser` falla (red, servidor dormido, etc.) los
 * códigos ya están en pantalla y no se descartan: el error se aísla para no
 * romper el flujo de activación.
 */
export async function applyMfaEnableResult({
  result,
  refreshUser,
  reloadBackupStatus,
  onCodes,
  onNoCodes,
  onRefreshError,
} = {}) {
  const codes = Array.isArray(result?.backup_codes) ? result.backup_codes : [];

  if (codes.length > 0) onCodes?.(codes);

  try {
    await refreshUser?.();
  } catch (error) {
    onRefreshError?.(error);
  }

  if (reloadBackupStatus) {
    try {
      await reloadBackupStatus();
    } catch {
      /* el contador se reintenta en la próxima carga de la sección */
    }
  }

  if (codes.length === 0) onNoCodes?.(result);

  return codes;
}
