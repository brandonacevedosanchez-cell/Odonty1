import { useState } from 'react';
import { EmptyState, ErrorState, LoadingState } from '../../components/Feedback.jsx';
import Icon from '../../components/Icon.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { listPendingConsents } from '../../services/consentsService.js';
import { PERMISSIONS } from '../../utils/permissions.js';
import { mapPendingConsentReason, requestIfAllowed } from '../../utils/consents.js';

const PAGE_SIZE = 50;

export default function PendingConsentsPanel({
  refreshKey = 0,
  canOpenRegistration = true,
  loadingPatientId = null,
  registrationError = '',
  onRegister,
}) {
  const { can } = usePermissions();
  const canManage = can(PERMISSIONS.CONSENTS_MANAGE);
  const [offset, setOffset] = useState(0);
  const query = useAsync(
    () => requestIfAllowed(canManage, () => listPendingConsents({ limit: PAGE_SIZE, offset })),
    { enabled: canManage, deps: [canManage, offset, refreshKey] },
  );
  const patients = Array.isArray(query.data?.data) ? query.data.data : [];
  const total = Number.isFinite(query.data?.total) ? query.data.total : null;
  const canNext = total == null ? patients.length === PAGE_SIZE : offset + patients.length < total;

  if (!canManage) return null;

  return (
    <section className="panel section" aria-labelledby="pending-consents-heading">
      <div className="module-section-heading">
        <div>
          <h2 className="panel__title" id="pending-consents-heading">Autorizaciones pendientes</h2>
          <p className="module-muted">
            {total == null ? 'Pacientes por revisar' : `${total} pacientes pendientes`}
          </p>
        </div>
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => query.reload()} disabled={query.loading}>
          <Icon name="refresh" size={15} /> Actualizar
        </button>
      </div>

      {registrationError && <p className="field__error" role="alert">{registrationError}</p>}
      {!canOpenRegistration && (
        <p className="module-muted">Se requiere permiso para consultar la ficha del paciente antes de registrar su autorización.</p>
      )}
      {query.loading && <LoadingState message="Cargando autorizaciones pendientes…" />}
      {!query.loading && query.error && (
        <ErrorState message={query.error} onRetry={() => query.reload()} title="No se pudieron cargar las autorizaciones pendientes" />
      )}
      {!query.loading && !query.error && patients.length === 0 && (
        <EmptyState title="Sin autorizaciones pendientes" text="No hay pacientes pendientes de autorizar o actualizar." />
      )}
      {!query.loading && !query.error && patients.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="table table--responsive consent-pending__table">
              <thead>
                <tr>
                  <th scope="col">Paciente</th>
                  <th scope="col">Documento</th>
                  <th scope="col">Teléfono</th>
                  <th scope="col">Motivo</th>
                  <th scope="col">Acción</th>
                </tr>
              </thead>
              <tbody>
                {patients.map((patient) => (
                  <tr key={patient.patient_id}>
                    <td data-label="Paciente" title={patient.patient_name || '—'}>
                      <span className="table-cell-truncate">{patient.patient_name || '—'}</span>
                    </td>
                    <td data-label="Documento" title={patient.document || '—'}>
                      <span className="table-cell-truncate">{patient.document || '—'}</span>
                    </td>
                    <td data-label="Teléfono" title={patient.phone_number || '—'}>
                      <span className="table-cell-truncate">{patient.phone_number || '—'}</span>
                    </td>
                    <td data-label="Motivo">{mapPendingConsentReason(patient.reason)}</td>
                    <td data-label="Acción">
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        disabled={!canOpenRegistration || loadingPatientId === patient.patient_id}
                        onClick={() => onRegister?.(patient)}
                      >
                        {loadingPatientId === patient.patient_id && <Icon name="refresh" size={14} />}
                        {loadingPatientId === patient.patient_id ? 'Abriendo…' : 'Registrar'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pagination" role="navigation" aria-label="Paginación de autorizaciones pendientes">
            <span className="pagination__info">
              {total == null ? `${patients.length} en esta página` : `${offset + 1}–${Math.min(offset + patients.length, total)} de ${total}`}
            </span>
            <div className="pagination__actions">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setOffset((value) => Math.max(0, value - PAGE_SIZE))}
                disabled={offset === 0 || query.loading}
              >
                Anterior
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setOffset((value) => value + PAGE_SIZE)}
                disabled={!canNext || query.loading}
              >
                Siguiente
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
