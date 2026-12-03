import { useEffect, useState } from 'react';
import { Alert, EmptyState, ErrorState, LoadingState } from '../../components/Feedback.jsx';
import Icon from '../../components/Icon.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import { getPatientConsentHistory, getPatientConsentStatus } from '../../services/consentsService.js';
import { formatBogotaDateTime } from '../../utils/format.js';
import { PERMISSIONS } from '../../utils/permissions.js';
import { consentMethodLabel, consentStatusView, requestIfAllowed } from '../../utils/consents.js';

function isSafeHttpUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export default function PatientConsentCard({ patient, refreshKey = 0, onRegister, onRevoke, detailLoading = false }) {
  const { can } = usePermissions();
  const canView = can(PERMISSIONS.PATIENTS_VIEW);
  const canManage = can(PERMISSIONS.CONSENTS_MANAGE);
  const subscriptionReadOnly = useSubscriptionReadOnly();
  const [historyOpen, setHistoryOpen] = useState(false);
  const statusQuery = useAsync(
    () => requestIfAllowed(canView, () => getPatientConsentStatus(patient.id)),
    { enabled: canView && Boolean(patient?.id), deps: [canView, patient?.id, refreshKey] },
  );
  const historyQuery = useAsync(
    () => requestIfAllowed(canManage, () => getPatientConsentHistory(patient.id)),
    { enabled: canManage && historyOpen && Boolean(patient?.id), deps: [canManage, historyOpen, patient?.id, refreshKey] },
  );

  useEffect(() => setHistoryOpen(false), [patient?.id]);

  const status = statusQuery.data;
  const view = consentStatusView(status);
  const consent = status?.consent;
  const history = Array.isArray(historyQuery.data) ? historyQuery.data : [];
  const patientReady = typeof patient?.is_minor === 'boolean';
  const canManagePatient = canManage && !detailLoading && patientReady;

  return (
    <section className={`panel consent-card consent-card--${view.color}`} aria-labelledby="patient-consent-heading">
      <div className="module-section-heading">
        <div>
          <h3 className="panel__title" id="patient-consent-heading">Autorización de datos</h3>
          {statusQuery.loading && <LoadingState message="Consultando autorización…" showSlowNotice={false} />}
          {!statusQuery.loading && statusQuery.error && (
            <ErrorState
              message={statusQuery.error}
              onRetry={() => statusQuery.reload()}
              title="No se pudo consultar la autorización"
            />
          )}
          {!statusQuery.loading && !statusQuery.error && status && (
            <div className={`consent-card__status consent-card__status--${view.color}`}>
              <span className="badge badge--neutral">{view.kind === 'valid' ? 'Vigente' : view.kind === 'update' ? 'Requiere actualización' : 'Pendiente'}</span>
              <p>{view.kind === 'valid'
                ? `Autorizó el ${formatBogotaDateTime(consent?.accepted_at)} por ${consentMethodLabel(consent?.method)}.`
                : view.title}
              </p>
            </div>
          )}
        </div>
        {!statusQuery.loading && !statusQuery.error && status && canManage && (
          <div className="consent-card__actions">
            {view.kind === 'valid' ? (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => onRevoke?.({ ...patient, consent })}
                disabled={!canManagePatient || subscriptionReadOnly}
              >
                Retirar autorización
              </button>
            ) : (
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => onRegister?.(patient)}
                disabled={!canManagePatient || subscriptionReadOnly}
              >
                {view.kind === 'update' ? 'Actualizar autorización' : 'Registrar autorización'}
              </button>
            )}
            {subscriptionReadOnly && (
              <span className="consent-card__readonly">Suscripción en solo lectura: acción deshabilitada.</span>
            )}
            {(detailLoading || !patientReady) && <span className="module-muted">Cargando datos completos del paciente…</span>}
          </div>
        )}
      </div>

      {canManage && (
        <div className="consent-history">
          <button
            type="button"
            className="link-button"
            onClick={() => setHistoryOpen((open) => !open)}
            aria-expanded={historyOpen}
          >
            <Icon name="audit" size={15} /> {historyOpen ? 'Ocultar historial' : 'Ver historial'}
          </button>

          {historyOpen && historyQuery.loading && <LoadingState message="Cargando historial…" showSlowNotice={false} />}
          {historyOpen && historyQuery.error && (
            <ErrorState
              message={historyQuery.error}
              onRetry={() => historyQuery.reload()}
              title="No se pudo cargar el historial"
            />
          )}
          {historyOpen && !historyQuery.loading && !historyQuery.error && history.length === 0 && (
            <EmptyState title="Sin historial" text="Este paciente aún no tiene autorizaciones registradas." />
          )}
          {historyOpen && !historyQuery.loading && !historyQuery.error && history.length > 0 && (
            <div className="table-wrap">
              <table className="table table--responsive consent-history__table">
                <thead>
                  <tr>
                    <th scope="col">Fecha</th>
                    <th scope="col">Versión</th>
                    <th scope="col">Método</th>
                    <th scope="col">Quién firmó</th>
                    <th scope="col">Vigencia</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((item) => {
                    const active = Boolean(item.is_valid && !item.revoked_at);
                    return (
                      <tr key={item.id}>
                        <td data-label="Fecha">{formatBogotaDateTime(item.accepted_at)}</td>
                        <td data-label="Versión">{item.policy_version || '—'}</td>
                        <td data-label="Método">{consentMethodLabel(item.method)}</td>
                        <td data-label="Quién firmó">
                          <span title={item.signer_name || 'Paciente'}>{item.signer_name || 'Paciente'}</span>
                          {item.signer_relationship && <span className="module-muted">{item.signer_relationship}</span>}
                        </td>
                        <td data-label="Vigencia">
                          <span className={`badge ${active ? 'badge--success' : 'badge--neutral'}`}>
                            {active ? 'Vigente' : `Retirada${item.revoked_at ? ` · ${formatBogotaDateTime(item.revoked_at)}` : ''}`}
                          </span>
                          {!active && item.revoke_reason && <span className="cell-wrap module-muted">{item.revoke_reason}</span>}
                          {item.evidence_url && isSafeHttpUrl(item.evidence_url) && (
                            <a href={item.evidence_url} target="_blank" rel="noopener noreferrer">Ver soporte</a>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
