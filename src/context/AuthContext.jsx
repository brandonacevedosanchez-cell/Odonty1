import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { setAuthHandlers } from '../services/apiClient.js';
import * as authService from '../services/authService.js';
import { getSubscriptionStatus } from '../services/subscriptionsService.js';
import { hasSessionCookie } from '../services/cookies.js';
import { getRefreshToken, clearTokens } from '../services/tokenStorage.js';
import { PREVIEW_MODE, PREVIEW_USER } from '../config/preview.js';
import { AUTH_TOKENS_IN_BODY } from '../config/env.js';
import { getErrorMessage } from '../utils/errors.js';
import { useToast } from './ToastContext.jsx';

const AuthContext = createContext(null);

/**
 * Estados de la sesión:
 *  - loading: restaurando la sesión (puede tardar si el servidor estaba dormido).
 *  - authenticated / unauthenticated.
 *  - error: no se pudo contactar al servidor al restaurar; NO se cierra la sesión.
 */
export function AuthProvider({ children }) {
  const toast = useToast();
  const [user, setUser] = useState(PREVIEW_MODE ? PREVIEW_USER : null);
  const [status, setStatus] = useState(PREVIEW_MODE ? 'authenticated' : 'loading');
  const [mfaToken, setMfaToken] = useState(null);
  const [initError, setInitError] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [subscriptionLoading, setSubscriptionLoading] = useState(false);
  const [subscriptionError, setSubscriptionError] = useState('');
  const userRef = useRef(null);
  userRef.current = user;
  const subscriptionRequestId = useRef(0);

  const resetSession = useCallback(() => {
    subscriptionRequestId.current += 1;
    setUser(null);
    setMfaToken(null);
    setStatus('unauthenticated');
    setSubscription(null);
    setSubscriptionLoading(false);
    setSubscriptionError('');
  }, []);

  const refreshSubscription = useCallback(async () => {
    const requestId = ++subscriptionRequestId.current;
    setSubscriptionLoading(true);
    try {
      const current = await getSubscriptionStatus();
      if (!current || typeof current !== 'object') {
        throw new Error('El servidor no devolvió el estado de la suscripción.');
      }
      if (requestId === subscriptionRequestId.current) {
        setSubscription(current);
        setSubscriptionError('');
      }
      return current;
    } catch (error) {
      if (requestId === subscriptionRequestId.current) setSubscriptionError(getErrorMessage(error));
      throw error;
    } finally {
      if (requestId === subscriptionRequestId.current) setSubscriptionLoading(false);
    }
  }, []);

  const handleSubscriptionReadOnly = useCallback((detail) => {
    const message = typeof detail?.message === 'string' && detail.message
      ? detail.message
      : typeof detail === 'string' && detail
        ? detail
        : 'La suscripción de la clínica está vencida. El acceso queda en solo lectura.';
    setSubscription((current) => ({
      ...current,
      read_only: true,
      status: 'solo_lectura',
      message,
    }));
    setSubscriptionError('');
    // Sin aviso global: la acción que provocó el 402 muestra el mensaje junto a
    // su botón y los formularios se deshabilitan con `subscriptionReadOnly`.
    refreshSubscription().catch(() => {});
  }, [refreshSubscription]);

  // Reacciones globales de la capa HTTP.
  useEffect(() => {
    setAuthHandlers({
      onSessionExpired: () => {
        if (userRef.current) toast.info('Tu sesión expiró. Inicia sesión de nuevo.');
        resetSession();
      },
      // 403 PASSWORD_CHANGE_REQUIRED en cualquier endpoint: fuerza la pantalla de cambio.
      onPasswordChangeRequired: () => {
        setUser((current) => (current ? { ...current, must_change_password: true } : current));
      },
      // 402 SUBSCRIPTION_READ_ONLY: solo actualiza el estado; cada acción muestra su mensaje.
      onSubscriptionReadOnly: handleSubscriptionReadOnly,
    });
  }, [handleSubscriptionReadOnly, resetSession, toast]);

  const loadSubscriptionInBackground = useCallback(() => {
    refreshSubscription().catch(() => {});
  }, [refreshSubscription]);

  const loadUser = useCallback(async () => {
    const me = await authService.fetchMe();
    setUser(me);
    setMfaToken(null);
    setStatus('authenticated');
    loadSubscriptionInBackground();
    return me;
  }, [loadSubscriptionInBackground]);

  const bootstrap = useCallback(async () => {
    setInitError(null);
    if (PREVIEW_MODE) {
      setUser(PREVIEW_USER);
      setStatus('authenticated');
      return;
    }
    // Restaura la sesión si hay cookies del contrato nuevo o, solo en el modo de
    // compatibilidad, un refresh token local (modo Bearer anterior).
    const hasLegacyRefresh = AUTH_TOKENS_IN_BODY && Boolean(getRefreshToken());
    if (!hasLegacyRefresh && !hasSessionCookie()) {
      setStatus('unauthenticated');
      return;
    }
    setStatus('loading');
    try {
      await loadUser();
    } catch (error) {
      if (error?.status === 0 || error?.status >= 500) {
        // Servidor dormido o sin conexión: se conserva la sesión y se permite reintentar.
        setInitError(error);
        setStatus('error');
      } else {
        clearTokens();
        resetSession();
      }
    }
  }, [loadUser, resetSession]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const signIn = useCallback(
    async (email, password) => {
      if (PREVIEW_MODE) {
        setUser(PREVIEW_USER);
        setStatus('authenticated');
        return { mfaRequired: false };
      }
      const result = await authService.login(email, password);
      if (result.mfaRequired) {
        setMfaToken(result.mfaToken);
        return { mfaRequired: true };
      }
      await loadUser();
      return { mfaRequired: false };
    },
    [loadUser],
  );

  const completeMfa = useCallback(
    async (code) => {
      if (PREVIEW_MODE) {
        setUser(PREVIEW_USER);
        setStatus('authenticated');
        return;
      }
      await authService.verifyMfa(mfaToken, code);
      await loadUser();
    },
    [mfaToken, loadUser],
  );

  const cancelMfa = useCallback(() => setMfaToken(null), []);

  const signOut = useCallback(async () => {
    if (PREVIEW_MODE) return;
    await authService.logout();
    resetSession();
  }, [resetSession]);

  // Tras el 204 el backend cierra todas las sesiones: se limpian los tokens y se vuelve al login.
  const updatePassword = useCallback(
    async (currentPassword, newPassword) => {
      if (PREVIEW_MODE) throw new Error('El cambio de contraseña está deshabilitado en la vista previa.');
      await authService.changePassword(currentPassword, newPassword);
      resetSession();
    },
    [resetSession],
  );

  const value = useMemo(
    () => ({
      user,
      status,
      initError,
      subscription,
      subscriptionLoading,
      subscriptionError,
      subscriptionReadOnly: Boolean(subscription?.read_only || subscription?.status === 'solo_lectura'),
      refreshSubscription,
      mfaToken,
      isAuthenticated: status === 'authenticated' && Boolean(user),
      signIn,
      completeMfa,
      cancelMfa,
      signOut,
      updatePassword,
      retryBootstrap: bootstrap,
      refreshUser: loadUser,
    }),
    [
      user,
      status,
      initError,
      subscription,
      subscriptionLoading,
      subscriptionError,
      refreshSubscription,
      mfaToken,
      signIn,
      completeMfa,
      cancelMfa,
      signOut,
      updatePassword,
      bootstrap,
      loadUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return context;
}
