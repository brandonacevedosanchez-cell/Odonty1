import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ChangePasswordForm from '../../components/ChangePasswordForm.jsx';
import { Alert, EmptyState, ErrorState, LoadingState, Spinner } from '../../components/Feedback.jsx';
import Icon from '../../components/Icon.jsx';
import { FieldError } from '../../components/FormField.jsx';
import UnavailableNotice from '../../components/UnavailableNotice.jsx';
import { PREVIEW_MODE } from '../../config/preview.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import {
  closeOtherSessions,
  closeSession,
  disableMfa,
  enableMfa,
  generateBackupCodes,
  getBackupCodeStatus,
  listSessions,
  setupMfa,
} from '../../services/authService.js';
import { isUnavailableError } from '../../utils/apiAvailability.js';
import { FIELD_LIMITS } from '../../constants/fieldLimits.js';
import {
  backupCodesText,
  isSixDigitCode,
  normalizeCodeInput,
  validateMfaOrBackupCode,
} from '../../utils/backupCodes.js';
import { getErrorMessage } from '../../utils/errors.js';
import { formatBogotaDateTime } from '../../utils/format.js';
import { applyMfaEnableResult } from '../../utils/mfaEnable.js';
import { createQrMatrix } from '../../utils/qr.js';
import { shouldShowPasswordForm } from '../../utils/settingsReadOnly.js';

function QrCode({ value }) {
  const matrix = useMemo(() => createQrMatrix(value), [value]);
  if (!matrix) {
    return <Alert type="info">No se pudo generar el código QR. Usa la clave secreta para configurar la app manualmente.</Alert>;
  }
  const cells = [];
  matrix.modules.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) cells.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />);
    });
  });
  const viewBox = `-4 -4 ${matrix.size + 8} ${matrix.size + 8}`;
  return (
    <svg className="mfa-qr" viewBox={viewBox} role="img" aria-label="Código QR para configurar la autenticación en dos pasos" shapeRendering="crispEdges">
      <rect x="-4" y="-4" width={matrix.size + 8} height={matrix.size + 8} fill="#fff" />
      <g fill="#0f172a">{cells}</g>
    </svg>
  );
}

function BackupCodeGrid({ codes, onDone }) {
  const [ack, setAck] = useState(false);
  const [copied, setCopied] = useState(false);
  const toast = useToast();

  async function copyAll() {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('No se pudieron copiar los códigos. Selecciónalos manualmente.');
    }
  }

  function download() {
    const blob = new Blob([backupCodesText(codes)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'codigos-respaldo-odonty.txt';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="backup-codes">
      <Alert type="error">
        Guarda estos códigos ahora. No se volverán a mostrar. Cada uno sirve una sola vez para entrar o desactivar el MFA.
      </Alert>
      <div className="backup-codes__grid">
        {codes.map((code) => <code key={code}>{code}</code>)}
      </div>
      <div className="form__actions">
        <button type="button" className="btn btn--secondary btn--sm" onClick={copyAll}>
          <Icon name="file-text" size={15} /> {copied ? 'Copiado' : 'Copiar'}
        </button>
        <button type="button" className="btn btn--secondary btn--sm" onClick={download}>
          <Icon name="download" size={15} /> Descargar .txt
        </button>
      </div>
      <label className="checks__item">
        <input type="checkbox" checked={ack} onChange={(event) => setAck(event.target.checked)} />
        <span>Ya los guardé</span>
      </label>
      <button type="button" className="btn btn--primary" onClick={onDone} disabled={!ack}>
        Continuar
      </button>
    </div>
  );
}

function MfaPanel() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const subscriptionReadOnly = useSubscriptionReadOnly();
  const locked = subscriptionReadOnly || PREVIEW_MODE;
  const mfaEnabled = Boolean(user?.mfa_enabled ?? user?.mfa?.enabled);

  const [setup, setSetup] = useState(null);
  const [setupLoading, setSetupLoading] = useState(false);
  const [enableCode, setEnableCode] = useState('');
  const [enableError, setEnableError] = useState('');
  const [action, setAction] = useState('');
  const [newCodes, setNewCodes] = useState(null);
  const [disableCode, setDisableCode] = useState('');
  const [disableError, setDisableError] = useState('');
  const [generateOpen, setGenerateOpen] = useState(false);
  const [generateCode, setGenerateCode] = useState('');
  const [generateError, setGenerateError] = useState('');
  const [unavailable, setUnavailable] = useState(false);

  const backupQuery = useAsync(getBackupCodeStatus, {
    enabled: !PREVIEW_MODE && mfaEnabled,
    deps: [mfaEnabled],
  });
  const backup = backupQuery.data;
  const backupUnavailable = isUnavailableError(backupQuery.errorObject);

  async function startSetup() {
    setEnableError('');
    setSetupLoading(true);
    try {
      const result = await setupMfa();
      const uri = result?.otpauth_uri ?? result?.otpauth_url ?? result?.uri;
      if (!result?.secret || !uri) {
        setEnableError('El servidor no devolvió el secreto ni la URI de configuración.');
        return;
      }
      setSetup({ secret: result.secret, uri });
    } catch (error) {
      if (isUnavailableError(error)) {
        setUnavailable(true);
        setSetup(null);
      } else {
        setEnableError(getErrorMessage(error));
      }
    } finally {
      setSetupLoading(false);
    }
  }

  async function handleEnable(event) {
    event.preventDefault();
    if (action) return;
    setEnableError('');
    if (!isSixDigitCode(enableCode)) {
      setEnableError('Ingresa el código de 6 dígitos que muestra tu aplicación autenticadora.');
      return;
    }
    setAction('enable');
    try {
      const result = await enableMfa(enableCode.trim());
      setSetup(null);
      setEnableCode('');
      // Los códigos se muestran antes del refresh y sobreviven si este falla.
      await applyMfaEnableResult({
        result,
        refreshUser,
        reloadBackupStatus: () => backupQuery.reload({ silent: true }),
        onCodes: setNewCodes,
        onNoCodes: (payload) => toast.success(payload?.detail || 'Autenticación en dos pasos activada.'),
      });
    } catch (error) {
      if (isUnavailableError(error)) setUnavailable(true);
      else setEnableError(getErrorMessage(error));
    } finally {
      setAction('');
    }
  }

  async function handleDisable(event) {
    event.preventDefault();
    if (action) return;
    setDisableError('');
    const message = validateMfaOrBackupCode(disableCode);
    if (message) {
      setDisableError(message);
      return;
    }
    setAction('disable');
    try {
      await disableMfa(disableCode.trim());
      toast.success('Autenticación en dos pasos desactivada.');
      setDisableCode('');
      await refreshUser();
      backupQuery.reload({ silent: true }).catch(() => {});
    } catch (error) {
      if (isUnavailableError(error)) setUnavailable(true);
      else setDisableError(getErrorMessage(error));
    } finally {
      setAction('');
    }
  }

  async function handleGenerate(event) {
    event.preventDefault();
    if (action) return;
    setGenerateError('');
    if (!isSixDigitCode(generateCode)) {
      setGenerateError('Ingresa el código de 6 dígitos de tu aplicación autenticadora.');
      return;
    }
    setAction('generate');
    try {
      const result = await generateBackupCodes(generateCode.trim());
      const codes = Array.isArray(result?.backup_codes) ? result.backup_codes : [];
      setGenerateOpen(false);
      setGenerateCode('');
      backupQuery.reload({ silent: true }).catch(() => {});
      if (codes.length > 0) setNewCodes(codes);
      else toast.info(result?.detail || 'Códigos generados.');
    } catch (error) {
      if (isUnavailableError(error)) setUnavailable(true);
      else setGenerateError(getErrorMessage(error));
    } finally {
      setAction('');
    }
  }

  const remaining = Number(backup?.remaining);
  const hasRemaining = Number.isFinite(remaining);

  return (
    <section className="panel section" aria-labelledby="mfa-heading">
      <div className="module-section-heading">
        <div>
          <h2 className="panel__title" id="mfa-heading">Autenticación en dos pasos (MFA)</h2>
          <p className="module-muted">
            Usa una aplicación autenticadora (Google Authenticator, Authy, 1Password) para generar códigos de 6 dígitos.
          </p>
        </div>
        <span className={`badge ${mfaEnabled ? 'badge--success' : 'badge--warning'}`}>
          {mfaEnabled ? 'Activa' : 'Recomendada'}
        </span>
      </div>

      {subscriptionReadOnly && (
        <Alert type="error">La suscripción está en modo solo lectura; no se pueden cambiar los ajustes de seguridad.</Alert>
      )}
      {PREVIEW_MODE && <Alert type="info">La configuración de MFA no está disponible en la vista previa.</Alert>}
      {unavailable && <UnavailableNotice />}
      {enableError && <Alert type="error">{enableError}</Alert>}
      {disableError && <Alert type="error">{disableError}</Alert>}

      {newCodes && (
        <BackupCodeGrid
          codes={newCodes}
          onDone={() => {
            setNewCodes(null);
            toast.success('Códigos de respaldo guardados.');
          }}
        />
      )}

      {!newCodes && !mfaEnabled && !setup && (
        <div className="mfa-panel">
          <p className="module-muted">Aún no tienes un segundo factor. Actívalo para proteger el acceso a la información clínica.</p>
          <button type="button" className="btn btn--primary" onClick={startSetup} disabled={setupLoading || locked}>
            {setupLoading ? <Spinner size={16} /> : <Icon name="shield" size={17} />}
            {setupLoading ? 'Generando secreto…' : 'Configurar MFA'}
          </button>
        </div>
      )}

      {setup && (
        <div className="mfa-setup">
          <QrCode value={setup.uri} />
          <div className="mfa-setup__info">
            <h3>1. Escanea el código</h3>
            <p className="module-muted">Abre tu app autenticadora y escanea el QR. Si no puedes escanearlo, usa esta clave:</p>
            <div className="mfa-secret">
              <code>{setup.secret}</code>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(setup.secret);
                    toast.success('Clave copiada.');
                  } catch {
                    setEnableError('No se pudo copiar la clave. Selecciónala manualmente.');
                  }
                }}
              >
                Copiar
              </button>
            </div>
            <p className="field__hint">El secreto es personal. No lo compartas con nadie.</p>
            <form onSubmit={handleEnable} className="form">
              <label className="field">
                <span className="field__label">2. Escribe el código de 6 dígitos</span>
                <input
                  className="input mfa-code"
                  inputMode="numeric"
                  maxLength={FIELD_LIMITS.otpCode.max}
                  value={enableCode}
                  onChange={(event) => setEnableCode(event.target.value.replace(/\D/g, '').slice(0, FIELD_LIMITS.otpCode.max))}
                  disabled={action !== '' || locked}
                  autoComplete="one-time-code"
                />
              </label>
              <div className="form__actions">
                <button type="button" className="btn btn--secondary" onClick={() => { setSetup(null); setEnableCode(''); }} disabled={action !== ''}>Cancelar</button>
                <button type="submit" className="btn btn--primary" disabled={action !== '' || locked}>
                  {action === 'enable' && <Spinner size={16} />}
                  {action === 'enable' ? 'Activando…' : 'Activar MFA'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {!newCodes && mfaEnabled && (
        <>
          {backupUnavailable ? (
            <UnavailableNotice />
          ) : (
            <div className="backup-status">
              {backupQuery.loading && <LoadingState message="Consultando códigos de respaldo…" showSlowNotice={false} />}
              {!backupQuery.loading && backupQuery.error && !backupUnavailable && (
                <Alert type="error">{backupQuery.error}</Alert>
              )}
              {!backupQuery.loading && !backupQuery.error && (
                <>
                  <p className={hasRemaining && remaining <= 2 ? 'backup-status__low' : ''}>
                    {hasRemaining
                      ? `Te quedan ${remaining} de ${backup?.total ?? 8} códigos de respaldo.`
                      : 'Consulta cuántos códigos de respaldo te quedan.'}
                    {hasRemaining && remaining <= 2 && <strong> Quedan pocos: genera códigos nuevos.</strong>}
                  </p>
                  {backup?.generated_at && (
                    <p className="field__hint">Generados el {formatBogotaDateTime(backup.generated_at)}.</p>
                  )}
                </>
              )}
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => { setGenerateOpen(true); setGenerateError(''); }}
                disabled={locked || action !== ''}
              >
                Generar códigos nuevos
              </button>
            </div>
          )}

          {generateOpen && (
            <form onSubmit={handleGenerate} className="form backup-generate">
              <Alert type="info">Los códigos anteriores dejarán de servir. Confirma con el código de 6 dígitos de tu app.</Alert>
              {generateError && <Alert type="error">{generateError}</Alert>}
              <label className="field">
                <span className="field__label">Código de la app</span>
                <input
                  className="input mfa-code"
                  inputMode="numeric"
                  maxLength={FIELD_LIMITS.otpCode.max}
                  value={generateCode}
                  onChange={(event) => setGenerateCode(event.target.value.replace(/\D/g, '').slice(0, FIELD_LIMITS.otpCode.max))}
                  disabled={action !== ''}
                  autoComplete="one-time-code"
                />
              </label>
              <div className="form__actions">
                <button type="button" className="btn btn--secondary" onClick={() => setGenerateOpen(false)} disabled={action !== ''}>Cancelar</button>
                <button type="submit" className="btn btn--primary" disabled={action !== '' || locked}>
                  {action === 'generate' && <Spinner size={16} />}
                  {action === 'generate' ? 'Generando…' : 'Generar códigos'}
                </button>
              </div>
            </form>
          )}

          <form onSubmit={handleDisable} className="form mfa-disable">
            <Alert type="info">
              Desactivar MFA reduce la seguridad de tu cuenta. Confirma con un código de la app o uno de respaldo.
            </Alert>
            <label className="field">
              <span className="field__label">Código de 6 dígitos o código de respaldo</span>
              <input
                className="input mfa-code"
                value={disableCode}
                onChange={(event) => setDisableCode(normalizeCodeInput(event.target.value))}
                disabled={action !== '' || locked}
                autoComplete="one-time-code"
                maxLength={FIELD_LIMITS.backupCode.max}
                placeholder="000000 o XXXXX-XXXXX"
              />
            </label>
            <button type="submit" className="btn btn--secondary" disabled={action !== '' || locked}>
              {action === 'disable' && <Spinner size={16} />}
              {action === 'disable' ? 'Desactivando…' : 'Desactivar MFA'}
            </button>
          </form>
        </>
      )}
    </section>
  );
}

function SessionsPanel() {
  const toast = useToast();
  const [closingId, setClosingId] = useState(null);
  const [closingOthers, setClosingOthers] = useState(false);
  const sessionsQuery = useAsync(listSessions, { enabled: !PREVIEW_MODE });
  const sessions = Array.isArray(sessionsQuery.data) ? sessionsQuery.data : [];
  const unavailable = isUnavailableError(sessionsQuery.errorObject);

  async function handleClose(session) {
    if (closingId || closingOthers) return;
    setClosingId(session.id);
    try {
      await closeSession(session.id);
      toast.success('Sesión cerrada.');
    } catch (error) {
      if (error?.status === 404) toast.info('Esa sesión ya estaba cerrada.');
      else if (isUnavailableError(error)) {
        toast.info('Esta función aún no está disponible en este servidor.');
      } else {
        toast.error(getErrorMessage(error));
      }
    } finally {
      setClosingId(null);
      sessionsQuery.reload({ silent: true }).catch(() => {});
    }
  }

  async function handleCloseOthers() {
    if (closingId || closingOthers) return;
    setClosingOthers(true);
    try {
      const result = await closeOtherSessions();
      const closed = Number(result?.closed ?? 0);
      toast.success(closed > 0 ? `Se cerraron ${closed} sesiones.` : 'No había otras sesiones abiertas.');
    } catch (error) {
      if (isUnavailableError(error)) toast.info('Esta función aún no está disponible en este servidor.');
      else toast.error(getErrorMessage(error));
    } finally {
      setClosingOthers(false);
      sessionsQuery.reload({ silent: true }).catch(() => {});
    }
  }

  return (
    <section className="panel section" aria-labelledby="sessions-heading">
      <div className="module-section-heading">
        <div>
          <h2 className="panel__title" id="sessions-heading">Sesiones abiertas</h2>
          <p className="module-muted">Cada inicio de sesión en un equipo es una sesión. Cerrarla deja ese equipo fuera al instante.</p>
        </div>
        <button
          type="button"
          className="btn btn--secondary btn--sm"
          onClick={handleCloseOthers}
          disabled={closingOthers || Boolean(closingId) || sessions.length <= 1}
        >
          {closingOthers && <Spinner size={15} />}
          Cerrar todas las demás
        </button>
      </div>

      {PREVIEW_MODE && <Alert type="info">Las sesiones no están disponibles en la vista previa.</Alert>}
      {!PREVIEW_MODE && sessionsQuery.loading && <LoadingState message="Cargando sesiones…" showSlowNotice={false} />}
      {!PREVIEW_MODE && !sessionsQuery.loading && unavailable && <UnavailableNotice />}
      {!PREVIEW_MODE && !sessionsQuery.loading && sessionsQuery.error && !unavailable && (
        <ErrorState message={sessionsQuery.error} onRetry={() => sessionsQuery.reload()} title="No se pudieron cargar las sesiones" />
      )}
      {!PREVIEW_MODE && !sessionsQuery.loading && !sessionsQuery.error && sessions.length === 0 && (
        <EmptyState icon="shield" title="Sin sesiones" text="No hay sesiones abiertas para mostrar." />
      )}

      {!sessionsQuery.loading && sessions.length > 0 && (
        <ul className="session-list">
          {sessions.map((session) => (
            <li className="session-item" key={session.id}>
              <div>
                <p className="session-item__device">
                  {session.device || 'Equipo desconocido'}
                  {session.current && <span className="badge badge--success">Este equipo</span>}
                </p>
                <p className="module-muted">
                  IP {session.ip_address || '—'} · Inició el {formatBogotaDateTime(session.started_at)} · Última actividad {formatBogotaDateTime(session.last_activity_at)}
                </p>
              </div>
              {!session.current && (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => handleClose(session)}
                  disabled={Boolean(closingId) || closingOthers}
                >
                  {closingId === session.id && <Spinner size={15} />}
                  Cerrar sesión
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function SecuritySection() {
  const toast = useToast();
  const navigate = useNavigate();
  const subscriptionReadOnly = useSubscriptionReadOnly();
  const showPasswordForm = shouldShowPasswordForm({ subscriptionReadOnly, previewMode: PREVIEW_MODE });

  return (
    <>
      <section className="panel section" aria-labelledby="password-heading">
        <h2 className="panel__title" id="password-heading">Cambiar contraseña</h2>
        {showPasswordForm ? (
          <>
            <Alert type="info">Al cambiar tu contraseña se cerrarán todas tus sesiones y deberás iniciar sesión de nuevo.</Alert>
            <ChangePasswordForm
              onSuccess={() => {
                toast.success('Contraseña actualizada. Inicia sesión de nuevo con tu nueva contraseña.');
                navigate('/login', { replace: true });
              }}
            />
          </>
        ) : (
          <Alert type={subscriptionReadOnly ? 'error' : 'info'}>
            {subscriptionReadOnly
              ? 'La suscripción está en modo solo lectura; no se puede cambiar la contraseña.'
              : 'El cambio de contraseña no está disponible en la vista previa de solo lectura.'}
          </Alert>
        )}
      </section>

      <MfaPanel />
      <SessionsPanel />
    </>
  );
}
