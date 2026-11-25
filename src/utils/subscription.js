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
