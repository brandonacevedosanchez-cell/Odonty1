import { Alert } from './Feedback.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { subscriptionBanner } from '../utils/subscription.js';

export default function SubscriptionStatusBanner() {
  const { subscription, subscriptionLoading, subscriptionError } = useAuth();

  if (subscriptionLoading && !subscription) {
    return <Alert type="info">Consultando el estado de la suscripción…</Alert>;
  }

  const banner = subscriptionBanner(subscription);
  if (!banner && !subscriptionError) return null;

  if (banner?.tone === 'grace') {
    return (
      <>
        <Alert type="warning" className="subscription-banner--grace">
          {banner.message} Días de gracia restantes: {banner.daysLeft}.
        </Alert>
        {subscriptionError && <Alert type="error">No se pudo actualizar el estado de la suscripción: {subscriptionError}</Alert>}
      </>
    );
  }

  return (
    <>
      {banner && <Alert type={banner.tone}>{banner.message}</Alert>}
      {subscriptionError && (
        <Alert type="error">
          {subscription
            ? `No se pudo actualizar el estado de la suscripción: ${subscriptionError}`
            : `No se pudo consultar la suscripción: ${subscriptionError}`}
        </Alert>
      )}
    </>
  );
}
