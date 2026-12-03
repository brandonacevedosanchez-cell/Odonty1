import Icon from '../../components/Icon.jsx';
import WhatsAppButton from '../../components/WhatsAppButton.jsx';
import { formatNumber } from '../../utils/dashboard.js';

function dueLabel(control) {
  const days = Number(control?.days_left);
  if (!Number.isFinite(days)) return control?.due_date || 'Sin fecha';
  if (days < 0) return `Vencido hace ${formatNumber(Math.abs(days))} ${Math.abs(days) === 1 ? 'día' : 'días'}`;
  if (days === 0) return 'Vence hoy';
  return `Faltan ${formatNumber(days)} ${days === 1 ? 'día' : 'días'}`;
}

function dueTone(control) {
  const days = Number(control?.days_left);
  if (!Number.isFinite(days)) return 'badge--neutral';
  if (days < 0) return 'badge--danger';
  if (days === 0) return 'badge--warning';
  return 'badge--info';
}

/**
 * Lista de controles pendientes del tablero. Cada fila ofrece WhatsApp cuando
 * el usuario tiene `controls.view`, que es el permiso del endpoint.
 */
export default function PendingControls({
  rows,
  loading,
  error,
  onRetry,
  canWhatsApp,
  onWhatsApp,
}) {
  const controls = Array.isArray(rows) ? rows : [];

  return (
    <section className="panel dashboard-panel section" aria-labelledby="dashboard-controls-title">
      <header className="dashboard-panel__head">
        <div className="dashboard-panel__heading">
          <h2 className="panel__title" id="dashboard-controls-title">Controles pendientes</h2>
          <p className="dashboard-panel__subtitle">Pacientes a los que les corresponde volver a la clínica.</p>
        </div>
      </header>

      {loading && (
        <div className="dashboard-agenda__skeleton" aria-busy="true" aria-label="Cargando controles pendientes">
          {Array.from({ length: 3 }, (_, index) => <span key={index} />)}
        </div>
      )}

      {!loading && error && (
        <div className="dashboard-chart-state dashboard-chart-state--error" role="alert">
          <Icon name="alert-circle" size={20} />
          <p>{error}</p>
          <button type="button" className="btn btn--secondary btn--sm" onClick={onRetry}>
            <Icon name="refresh" size={15} /> Reintentar
          </button>
        </div>
      )}

      {!loading && !error && controls.length === 0 && (
        <div className="dashboard-chart-state">
          <Icon name="clock" size={20} />
          <p>No hay controles pendientes.</p>
        </div>
      )}

      {!loading && !error && controls.length > 0 && (
        <ul className="control-list">
          {controls.map((control) => (
            <li className="control-item" key={control.id}>
              <div className="control-item__body">
                <strong title={control.patient_name}>{control.patient_name || `Paciente #${control.patient_id ?? '—'}`}</strong>
                <span className="control-item__reason" title={control.reason || ''}>
                  {control.reason || 'Control'}
                </span>
                <span className="control-item__date">Fecha de control: {String(control.due_date ?? '').slice(0, 10) || '—'}</span>
              </div>
              <div className="control-item__side">
                <span className={`badge ${dueTone(control)}`}>{dueLabel(control)}</span>
                {canWhatsApp && control.patient_id != null && (
                  <WhatsAppButton
                    onClick={() => onWhatsApp?.({ type: 'control', id: control.id, patientId: control.patient_id })}
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
