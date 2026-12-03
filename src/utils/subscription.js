export function isSubscriptionReadOnly(subscription) {
  return Boolean(subscription?.read_only || subscription?.status === 'solo_lectura');
}

export function subscriptionBanner(subscription) {
  if (!subscription) return null;

  if (isSubscriptionReadOnly(subscription)) {
    return {
      tone: 'error',
      message: subscription.message || 'La suscripción venció. La cuenta está en modo solo lectura.',
    };
  }

  if (subscription.status === 'por_vencer') {
    return {
      tone: 'warning',
      message: subscription.message || `La suscripción está próxima a vencer. Días restantes: ${subscription.days_left ?? 0}.`,
    };
  }

  if (subscription.status === 'en_gracia') {
    const days = Number(subscription.grace_days_left);
    return {
      tone: 'grace',
      message: subscription.message || 'La suscripción está en periodo de gracia.',
      daysLeft: Number.isFinite(days) ? days : 0,
    };
  }

  if (subscription.status === 'activa') {
    return {
      tone: 'success',
      message: subscription.message || `Suscripción activa. Días restantes: ${subscription.days_left ?? 0}.`,
    };
  }

  return null;
}

const SUBSCRIPTION_STATUS_META = Object.freeze({
  activa: { label: 'Activa', tone: 'success', fallback: 'La suscripción está activa.' },
  por_vencer: { label: 'Por vencer', tone: 'warning', fallback: 'La suscripción está próxima a vencer.' },
  en_gracia: { label: 'En gracia', tone: 'grace', fallback: 'La suscripción está en periodo de gracia.' },
  solo_lectura: { label: 'Solo lectura', tone: 'error', fallback: 'La suscripción venció. La cuenta está en solo lectura.' },
});

/** Datos listos para la tarjeta de suscripción de Configuración. */
export function subscriptionCard(subscription) {
  if (!subscription) return null;
  const status = isSubscriptionReadOnly(subscription) ? 'solo_lectura' : subscription.status ?? 'activa';
  const meta = SUBSCRIPTION_STATUS_META[status] ?? SUBSCRIPTION_STATUS_META.activa;
  const daysLeft = Number(subscription.days_left);
  const graceDaysLeft = Number(subscription.grace_days_left);

  return {
    status,
    label: meta.label,
    tone: meta.tone,
    className: `subscription-card--${status}`,
    message: subscription.message || meta.fallback,
    planName: subscription.plan_name || subscription.plan_code || 'Sin plan',
    isTrial: Boolean(subscription.is_trial),
    daysLeft: Number.isFinite(daysLeft) ? daysLeft : null,
    graceDaysLeft: Number.isFinite(graceDaysLeft) ? graceDaysLeft : null,
    periodEnd: subscription.current_period_end ?? null,
  };
}
