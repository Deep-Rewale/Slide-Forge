import { useCallback, useEffect, useRef, useState } from 'react';
import { toApiError } from '../services/api.js';

/**
 * Run an async function with explicit loading / success / error state plus
 * retry. Used for every data fetch so pages never improvise their own
 * error handling.
 *
 * `asyncFn` must be referentially stable (wrap it in useCallback).
 */
export default function useAsync(asyncFn, { immediate = true, initialData = null } = {}) {
  const [status, setStatus] = useState(immediate ? 'loading' : 'idle');
  const [data, setData] = useState(initialData);
  const [error, setError] = useState(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const execute = useCallback(
    async (...args) => {
      setStatus('loading');
      setError(null);
      try {
        const result = await asyncFn(...args);
        if (mountedRef.current) {
          setData(result);
          setStatus('success');
        }
        return result;
      } catch (caught) {
        const normalized = toApiError(caught);
        if (mountedRef.current) {
          setError(normalized);
          setStatus('error');
        }
        return null;
      }
    },
    [asyncFn],
  );

  useEffect(() => {
    if (immediate) execute();
  }, [immediate, execute]);

  const reset = useCallback(() => {
    setData(null);
    setError(null);
    setStatus('idle');
  }, []);

  return {
    status,
    data,
    error,
    isLoading: status === 'loading',
    isSuccess: status === 'success',
    isError: status === 'error',
    execute,
    reset,
  };
}
