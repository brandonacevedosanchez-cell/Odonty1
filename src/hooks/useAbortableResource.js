import { useCallback, useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../utils/errors.js';

/**
 * Recurso asíncrono con cancelación real (AbortSignal).
 * Cada recarga aborta la petición anterior y descarta respuestas obsoletas.
 *
 * `refreshIntervalMs`: refresco silencioso periódico.
 * `refreshOnVisible`: refresca al volver a la pestaña (visibilitychange).
 * Ambos cancelan la petición anterior para no duplicar llamadas.
 */
export function useAbortableResource(
  loader,
  { enabled = true, deps = [], refreshIntervalMs = 0, refreshOnVisible = false } = {},
) {
  const [state, setState] = useState({
    data: null,
    loading: Boolean(enabled),
    error: '',
    errorObject: null,
  });
  const requestId = useRef(0);
  const controllerRef = useRef(null);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const run = useCallback(async ({ silent = false } = {}) => {
    const id = ++requestId.current;
    controllerRef.current?.abort();

    if (!enabledRef.current) {
      setState({ data: null, loading: false, error: '', errorObject: null });
      return;
    }

    const controller = new AbortController();
    controllerRef.current = controller;
    setState((current) => (
      silent && current.data !== null
        ? current
        : { ...current, loading: true, error: '', errorObject: null }
    ));

    try {
      const data = await loaderRef.current({ signal: controller.signal });
      if (id === requestId.current) {
        setState({ data, loading: false, error: '', errorObject: null });
      }
    } catch (error) {
      if (id !== requestId.current) return;
      if (error?.code === 'ABORTED' || error?.name === 'AbortError') return;
      setState((current) => {
        // Un refresco silencioso no borra lo que ya se está mostrando.
        if (silent && current.data !== null) return current;
        return {
          ...current,
          loading: false,
          error: getErrorMessage(error),
          errorObject: error,
        };
      });
    }
  }, []);

  useEffect(() => {
    run();
    return () => {
      requestId.current += 1;
      controllerRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, enabled, ...deps]);

  useEffect(() => {
    if (!enabled || !refreshIntervalMs) return undefined;
    const timer = setInterval(() => {
      run({ silent: true });
    }, refreshIntervalMs);
    return () => clearInterval(timer);
  }, [enabled, refreshIntervalMs, run]);

  useEffect(() => {
    if (!enabled || !refreshOnVisible || typeof document === 'undefined') return undefined;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') run({ silent: true });
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [enabled, refreshOnVisible, run]);

  return { ...state, reload: run };
}
