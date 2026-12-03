import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, LoadingState, Spinner } from './Feedback.jsx';
import Icon from './Icon.jsx';
import { FIELD_LIMITS } from '../constants/fieldLimits.js';
import {
  getAppointmentWhatsAppLink,
  getControlWhatsAppLink,
  getPatientWhatsAppLink,
  listWhatsAppPurposes,
} from '../services/whatsappService.js';
import { getErrorMessage } from '../utils/errors.js';
import { isPhoneNotWhatsApp, purposeAppliesTo, recipientLabel } from '../utils/whatsapp.js';

/**
 * Modal reutilizable para los enlaces wa.me.
 * `target` = { type: 'patient' | 'appointment' | 'control', id, patientId }.
 * El backend genera el enlace y el usuario decide si lo abre; aquí no se envía nada.
 */
export default function WhatsAppDialog({ open, target, onClose }) {
  const [text, setText] = useState('');
  const [purpose, setPurpose] = useState('');
  const [link, setLink] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [purposes, setPurposes] = useState([]);
  const [purposeLoading, setPurposeLoading] = useState(false);
  const [purposeError, setPurposeError] = useState('');

  const requestId = useRef(0);
  const abortRef = useRef(null);
  const targetRef = useRef(target);
  targetRef.current = target;
  const targetKey = `${target?.type ?? ''}:${target?.id ?? ''}`;

  const fetchLink = useCallback(async ({ textValue = '', purposeValue = '', replaceText = false } = {}) => {
    const currentTarget = targetRef.current;
    if (!currentTarget?.id) return null;

    const id = ++requestId.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);

    try {
      const options = { text: textValue, signal: controller.signal };
      let data;
      if (currentTarget.type === 'appointment') {
        data = await getAppointmentWhatsAppLink(currentTarget.id, { ...options, purpose: purposeValue });
      } else if (currentTarget.type === 'control') {
        data = await getControlWhatsAppLink(currentTarget.id, options);
      } else {
        data = await getPatientWhatsAppLink(currentTarget.id, options);
      }
      if (id !== requestId.current) return null;
      setLink(data);
      if (replaceText) setText(data?.message ?? '');
      return data;
    } catch (requestError) {
      if (id !== requestId.current || requestError?.code === 'ABORTED') return null;
      setError(requestError);
      return null;
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return undefined;

    setText('');
    setPurpose('');
    setLink(null);
    setError(null);
    setPurposes([]);
    setPurposeError('');

    fetchLink({ replaceText: true });

    let purposesController = null;
    if (target?.type === 'appointment') {
      purposesController = new AbortController();
      setPurposeLoading(true);
      listWhatsAppPurposes({ signal: purposesController.signal })
        .then((data) => {
          if (purposesController.signal.aborted) return;
          const list = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
          setPurposes(list);
        })
        .catch((loadError) => {
          if (purposesController.signal.aborted || loadError?.code === 'ABORTED') return;
          setPurposeError(getErrorMessage(loadError));
        })
        .finally(() => {
          if (!purposesController.signal.aborted) setPurposeLoading(false);
        });
    } else {
      setPurposeLoading(false);
    }

    return () => {
      purposesController?.abort();
      abortRef.current?.abort();
      requestId.current += 1;
    };
    // `targetKey` reinicia el modal cuando cambia el recurso.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, targetKey, fetchLink]);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const appointmentPurposes = purposes.filter((item) => purposeAppliesTo(item, 'appointment'));
  const phoneNotWhatsApp = isPhoneNotWhatsApp(error);
  const editPatientId = target?.patientId ?? (target?.type === 'patient' ? target.id : null);
  const consentValid = link?.consent_valid ?? link?.has_valid_consent;
  const showConsentWarning = Boolean(link && consentValid === false);

  function handleTextBlur() {
    if (!link || loading) return;
    const value = text.trim();
    if (value === String(link.message ?? '').trim()) return;
    fetchLink({ textValue: value, purposeValue: purpose, replaceText: false });
  }

  async function handlePurposeChange(event) {
    const nextPurpose = event.target.value;
    setPurpose(nextPurpose);
    await fetchLink({ purposeValue: nextPurpose, replaceText: true });
  }

  async function handleOpen() {
    if (!link?.url) return;
    const value = text.trim();
    let currentLink = link;

    // Si el texto cambió, el enlace se vuelve a pedir con `text` antes de abrir.
    if (value !== String(link.message ?? '').trim()) {
      currentLink = await fetchLink({ textValue: value, purposeValue: purpose, replaceText: false });
    }
    if (currentLink?.url) window.open(currentLink.url, '_blank', 'noopener,noreferrer');
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose?.()}
    >
      <div className="modal whatsapp-modal" role="dialog" aria-modal="true" aria-labelledby="whatsapp-modal-title">
        <div className="whatsapp-modal__head">
          <h2 className="modal__title" id="whatsapp-modal-title">
            <Icon name="whatsapp" size={20} /> Abrir WhatsApp
          </h2>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onClose} aria-label="Cerrar">
            <Icon name="x" size={16} />
          </button>
        </div>

        <p className="whatsapp-modal__intro">
          El servidor prepara el mensaje; tú decides cuándo abrir WhatsApp y enviarlo.
        </p>

        {loading && !link && <LoadingState message="Preparando el enlace de WhatsApp…" showSlowNotice={false} />}

        {!loading && error && (
          <div className="whatsapp-modal__error">
            {phoneNotWhatsApp ? (
              <Alert type="error">
                Actualiza el celular del paciente.
                {editPatientId ? (
                  <>
                    {' '}
                    <Link
                      className="link-button"
                      to={`/pacientes?paciente=${encodeURIComponent(editPatientId)}`}
                      onClick={onClose}
                    >
                      Editar paciente
                    </Link>
                  </>
                ) : null}
              </Alert>
            ) : (
              <Alert type="error">{getErrorMessage(error)}</Alert>
            )}
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => fetchLink({ textValue: text, purposeValue: purpose, replaceText: true })}
            >
              <Icon name="refresh" size={15} /> Reintentar
            </button>
          </div>
        )}

        {link && (
          <>
            <dl className="whatsapp-recipient">
              <div className="whatsapp-recipient__row">
                <dt>Destinatario</dt>
                <dd>
                  {link.recipient_name || '—'}
                  <span className={`badge ${link.recipient_type === 'acudiente' ? 'badge--warning' : 'badge--info'}`}>
                    {recipientLabel(link.recipient_type)}
                  </span>
                </dd>
              </div>
              <div className="whatsapp-recipient__row">
                <dt>Teléfono</dt>
                <dd>{link.phone || '—'}</dd>
              </div>
            </dl>

            {showConsentWarning && (
              <Alert type="warning">
                {link.aviso || 'No hay una autorización de datos vigente para este paciente (Ley 1581).'}
              </Alert>
            )}

            {target?.type === 'appointment' && (
              <label className="field">
                <span className="field__label">Propósito del mensaje</span>
                <select className="input" value={purpose} onChange={handlePurposeChange} disabled={loading || purposeLoading}>
                  <option value="">Automático (según el estado de la cita)</option>
                  {appointmentPurposes.map((item) => (
                    <option key={item.code} value={item.code}>{item.label || item.code}</option>
                  ))}
                </select>
                {purposeLoading && <span className="field__hint">Cargando propósitos…</span>}
                {purposeError && <span className="field__hint">No se pudo cargar el selector: {purposeError}</span>}
              </label>
            )}

            <label className="field">
              <span className="field__label">Mensaje</span>
              <textarea
                className="input module-textarea whatsapp-modal__text"
                value={text}
                onChange={(event) => setText(event.target.value)}
                onBlur={handleTextBlur}
                maxLength={FIELD_LIMITS.whatsappText.max}
                rows={6}
                disabled={loading}
              />
              <span className="field__hint">
                {text.length} / {FIELD_LIMITS.whatsappText.max} caracteres
              </span>
            </label>

            {error && !phoneNotWhatsApp && <Alert type="error">{getErrorMessage(error)}</Alert>}

            <div className="modal__actions">
              <button type="button" className="btn btn--secondary" onClick={onClose}>
                Cerrar
              </button>
              <button
                type="button"
                className="btn btn--whatsapp"
                onClick={handleOpen}
                disabled={loading || !link.url || phoneNotWhatsApp}
              >
                {loading ? <Spinner size={16} /> : <Icon name="whatsapp" size={16} />}
                {loading ? 'Actualizando…' : 'Abrir WhatsApp'}
              </button>
            </div>
          </>
        )}

      </div>
    </div>
  );
}
