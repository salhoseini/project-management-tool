import { useCallback, useEffect, useState } from 'react';

const INTERVAL_MS = 3000;

/** Loads data, and keeps reloading it for as long as `isPending` says it is about to change. */
export function usePolling<T>(load: () => Promise<T>, isPending: (data: T) => boolean) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      setData(await load());
      setError('');
    } catch (reason) {
      setError((reason as Error).message);
    }
  }, [load]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const pending = data !== null && isPending(data);
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => void reload(), INTERVAL_MS);
    return () => clearInterval(timer);
  }, [pending, reload]);

  return { data, error, reload };
}
