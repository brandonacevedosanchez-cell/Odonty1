import { Link } from 'react-router-dom';
import Icon from '../../components/Icon.jsx';
import WhatsAppButton from '../../components/WhatsAppButton.jsx';
import { appointmentStatusLabel, appointmentStatusTone } from '../../utils/dashboard.js';

function timeValue(value) {
  return String(value ?? '').slice(0, 5) || '—';
}

export default function AgendaToday({ data, loading, error, onRetry, canWhatsApp, onWhatsApp }) {
  const rows = Array.isArray(data)
    ? [...data].sort((first, second) => String(first.start_time ?? '').localeCompare(String(second.start_time ?? '')))
    : [];

  return (
    <section className="panel dashboard-panel dashboard-agenda" aria-labelledby="dashboard-agenda-title">
      <header className="dashboard-panel__head">
        <div className="dashboard-panel__heading">
          <h2 className="panel__title" id="dashboard-agenda-title">Agenda de hoy</h2>
          <p className="dashboard-panel__subtitle">Citas programadas en hora de Bogotá</p>
        </div>
        <Link to="/citas" className="btn btn--ghost btn--sm">
          Ver todas <Icon name="arrow-right" size={15} />
        </Link>
      </header>

      {loading && (
        <div className="dashboard-agenda__skeleton" aria-busy="true" aria-label="Cargando agenda de hoy">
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

      {!loading && !error && rows.length === 0 && (
        <div className="dashboard-chart-state">
          <Icon name="calendar" size={20} />
          <p>No hay citas programadas para hoy.</p>
        </div>
      )}

      {!loading && !error && rows.length > 0 && (
        <ol className="agenda-list">
          {rows.map((appointment) => (
            <li key={appointment.id} className="agenda-item">
              <div className="agenda-item__time">
                <span>{timeValue(appointment.start_time)}</span>
                <span className="agenda-item__end">{timeValue(appointment.end_time)}</span>
              </div>
              <div className="agenda-item__body">
                <strong title={appointment.patient_name || appointment.patient_initials || 'Paciente'}>
                  {appointment.patient_initials && (
                    <span className="agenda-item__initials" aria-hidden="true">{appointment.patient_initials}</span>
                  )}
                  {appointment.patient_name || appointment.patient_initials || 'Paciente'}
                </strong>
                <span className="agenda-item__reason" title={appointment.reason || ''}>
                  {appointment.reason || 'Sin motivo registrado'}
                </span>
                <span className="agenda-item__dentist" title={appointment.dentist_name || ''}>
                  {appointment.dentist_name || 'Odontólogo sin asignar'}
                </span>
              </div>
              <div className="agenda-item__actions">
                <span className={`badge ${appointmentStatusTone(appointment.status)}`}>
                  {appointmentStatusLabel(appointment.status)}
                </span>
                {canWhatsApp && appointment.id != null && (
                  <WhatsAppButton
                    onClick={() => onWhatsApp?.({
                      type: 'appointment',
                      id: appointment.id,
                      patientId: appointment.patient_id,
                    })}
                  />
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
