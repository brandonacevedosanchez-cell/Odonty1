import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { FIELD_LIMITS } from '../constants/fieldLimits.js';
import { PREVIEW_MODE } from '../config/preview.js';
import { usePermissions } from '../hooks/usePermissions.js';
import { getSectionTitle } from '../routes/navigation.js';
import { getUnreadNotificationCount } from '../services/notificationsService.js';
import { notificationBellPresentation } from '../utils/notificationBell.js';
import { buildPatientsSearchPath } from '../utils/patientsSearch.js';
import { PERMISSIONS } from '../utils/permissions.js';

const BOGOTA_TIME_ZONE = 'America/Bogota';
const UNREAD_POLL_MS = 60_000;

const longDateFormatter = new Intl.DateTimeFormat('es-CO', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: BOGOTA_TIME_ZONE,
});

const shortDateFormatter = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: BOGOTA_TIME_ZONE,
});

export default function Topbar({ onMenu }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const canViewNotifications = can(PERMISSIONS.NOTIFICATIONS_VIEW);
  const canSearchPatients = can(PERMISSIONS.PATIENTS_VIEW);
  const [searchTerm, setSearchTerm] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadError, setUnreadError] = useState(null);
  const bellPresentation = notificationBellPresentation(canViewNotifications, unreadError);
  const today = new Date();

  useEffect(() => {
    if (!canViewNotifications || PREVIEW_MODE) return undefined;

    setUnreadError(null);
    setUnreadCount(0);
    let cancelled = false;
    let timer = null;
    let inFlight = false;
    let forbidden = false;

    const load = async () => {
      if (cancelled || inFlight || forbidden) return;
      inFlight = true;
      try {
        const data = await getUnreadNotificationCount();
        if (cancelled) return;
        const unread = Number(data?.unread);
        setUnreadCount(Number.isFinite(unread) && unread >= 0 ? unread : 0);
        setUnreadError(null);
      } catch (error) {
        // Un fallo de red o del endpoint no cierra la sesión ni rompe la barra.
        // El cliente API solo invalida la sesión ante un 401 confirmado.
        if (!cancelled) setUnreadError(error);
        if (Number(error?.status) === 403) forbidden = true;
        if (import.meta.env?.DEV) {
          console.warn('No se pudo actualizar el contador de notificaciones.', error);
        }
      } finally {
        inFlight = false;
      }
    };

    const stop = () => {
      if (timer) {
        window.clearInterval(timer);
        timer = null;
      }
    };

    const start = () => {
      if (timer || document.hidden) return;
      load();
      timer = window.setInterval(load, UNREAD_POLL_MS);
    };

    const onVisibilityChange = () => {
      if (document.hidden) stop();
      else start();
    };

    start();
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      stop();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [canViewNotifications]);

  const handleSearch = (event) => {
    event.preventDefault();
    navigate(buildPatientsSearchPath(searchTerm));
  };

  return (
    <header className="topbar">
      <button type="button" className="topbar__menu" onClick={onMenu} aria-label="Abrir menú">
        <Icon name="menu" size={22} />
      </button>
      <h2 className="topbar__title">{getSectionTitle(pathname)}</h2>

      {canSearchPatients && (
        <form className="topbar__search" role="search" onSubmit={handleSearch}>
          <Icon name="search" size={17} />
          <input
            className="topbar__search-input"
            type="search"
            name="q"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Buscar paciente por nombre o documento"
            aria-label="Buscar paciente por nombre o documento"
            maxLength={FIELD_LIMITS.searchQuery.max}
          />
        </form>
      )}

      <div className="topbar__actions">
        <time className="topbar__date" dateTime={today.toISOString()}>
          <span className="topbar__date-full">{longDateFormatter.format(today)}</span>
          <span className="topbar__date-compact">{shortDateFormatter.format(today)}</span>
        </time>

        {bellPresentation.visible && (
          <Link
            to="/notificaciones"
            className="topbar__icon-button"
            aria-label={bellPresentation.errorMessage
              ? `Notificaciones. ${bellPresentation.errorMessage}.`
              : unreadCount > 0 ? `Notificaciones, ${unreadCount} sin leer` : 'Notificaciones'}
            title={bellPresentation.errorMessage || 'Notificaciones'}
          >
            <Icon name="bell" size={20} />
            {unreadCount > 0 && (
              <span className="topbar__badge" aria-hidden="true">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </Link>
        )}
      </div>
    </header>
  );
}
