export function notificationBellPresentation(canViewNotifications, error) {
  if (!canViewNotifications || Number(error?.status) === 403) {
    return { visible: false, errorMessage: '' };
  }
  return {
    visible: true,
    errorMessage: error ? 'No se pudo actualizar el contador de notificaciones' : '',
  };
}
