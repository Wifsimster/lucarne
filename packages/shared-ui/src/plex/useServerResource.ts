import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlexServerApi } from '@lucarne/plex';
import { usePlex } from './PlexProvider';

export type Resource<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error' };

export interface ResourceState<T> {
  resource: Resource<T>;
  retry: () => void;
}

export function useServerResource<T>(load: (api: PlexServerApi) => Promise<T>, revalidate = 0): ResourceState<T> {
  const { api, reachable, refresh } = usePlex();
  const [resource, setResource] = useState<Resource<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const revalidated = useRef(revalidate);

  useEffect(() => {
    if (!api || !reachable) {
      setResource({ status: 'error' });
      return undefined;
    }
    let active = true;
    const silent = revalidated.current !== revalidate;
    revalidated.current = revalidate;
    if (!silent) setResource({ status: 'loading' });
    load(api).then(
      (data) => {
        if (active) setResource({ status: 'ready', data });
      },
      () => {
        if (active && !silent) setResource({ status: 'error' });
      },
    );
    return () => {
      active = false;
    };
  }, [api, reachable, load, attempt, revalidate]);

  const retry = useCallback(() => {
    setResource({ status: 'loading' });
    void refresh().then(() => setAttempt((value) => value + 1));
  }, [refresh]);

  return { resource, retry };
}

export function useRevalidateOnFocus(isFocused: boolean): number {
  const [count, setCount] = useState(0);
  const wasFocused = useRef(isFocused);
  useEffect(() => {
    if (isFocused && !wasFocused.current) setCount((value) => value + 1);
    wasFocused.current = isFocused;
  }, [isFocused]);
  return count;
}
