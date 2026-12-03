import { Alert, LoadingState } from '../../components/Feedback.jsx';
import Icon from '../../components/Icon.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { usePermissions } from '../../hooks/usePermissions.js';
import { formatBogotaDate } from '../../utils/format.js';
import { ROLES } from '../../utils/permissions.js';
import { subscriptionCard } from '../../utils/subscription.js';

export default function SubscriptionSection() {
  const {
    subscription,
    subscriptionLoading,
    subscriptionError,
    refreshSubscription,
  } = useAuth();
  const { role } = usePermissions();

  // El super_admin ve el consolidado de todas las clínicas: no tiene una
  // suscripción de clínica concreta que mostrar.
  if (role === ROLES.SUPER_ADMIN) return null;

  if (subscriptionLoading && !subscription) {
    return (
      <section className="panel section" aria-labelledby="subscription-heading">
        <h2 className="panel__title" id="subscription-heading">Suscripción</h2>
        <LoadingState message="Consultando el estado de la suscripción…" />
      </section>
    );
  }

  const card = subscriptionCard(subscription);

  if (!card) {
    return (
      <section className="panel section" aria-labelledby="subscription-heading">
        <h2 className="panel__title" id="subscription-heading">Suscripción</h2>
        <Alert type="error">
          No se pudo consultar el estado de la suscripción.
          {subscriptionError ? ` ${subscriptionError}` : ''}
        </Alert>
        <button type="button" className="btn btn--secondary btn--sm" onClick={refreshSubscription}>
          <Icon name="refresh" size={15} /> Reintentar
        </button>
      </section>
    );
  }

  return (
    <section
      className={`panel section subscription-card ${card.className}`.trim()}
      aria-labelledby="subscription-heading"
    >
      <div className="subscription-card__head">
        <div>
          <h2 className="panel__title" id="subscription-heading">Suscripción</h2>
          <p className="module-muted">Plan contratado y estado de la cuenta de la clínica.</p>
        </div>
        <span className={`subscription-status subscription-status--${card.status}`}>
          <span className="badge__dot" aria-hidden="true" />
          {card.label}
        </span>
      </div>

      {subscriptionError && (
        <Alert type="error">
          No se pudo actualizar el estado de la suscripción: {subscriptionError}
        </Alert>
      )}

      <dl className="details subscription-card__details">
        <div className="detail">
          <dt>Plan</dt>
          <dd>
            {card.planName}
            {card.isTrial && <span className="badge badge--info subscription-card__trial">Prueba</span>}
          </dd>
        </div>
        <div className="detail">
          <dt>Estado</dt>
          <dd>{card.label}</dd>
        </div>
        {card.status === 'en_gracia' ? (
          <div className="detail">
            <dt>Días de gracia restantes</dt>
            <dd>{card.graceDaysLeft ?? '—'}</dd>
          </div>
        ) : (
          <div className="detail">
            <dt>Días restantes</dt>
            <dd>{card.daysLeft ?? '—'}</dd>
          </div>
        )}
        {card.periodEnd && (
          <div className="detail">
            <dt>Fin del periodo actual</dt>
            <dd>{formatBogotaDate(card.periodEnd)}</dd>
          </div>
        )}
      </dl>

      <p className="subscription-card__message" title={card.message}>{card.message}</p>

      {card.status === 'solo_lectura' && (
        <p className="subscription-card__readonly">
          Las acciones de escritura están deshabilitadas. Revisa la suscripción con el administrador de la clínica.
        </p>
      )}

      <div className="subscription-card__actions">
        <button
          type="button"
          className="btn btn--secondary btn--sm"
          onClick={refreshSubscription}
          disabled={subscriptionLoading}
        >
          <Icon name="refresh" size={15} /> {subscriptionLoading ? 'Actualizando…' : 'Actualizar estado'}
        </button>
      </div>
    </section>
  );
}
