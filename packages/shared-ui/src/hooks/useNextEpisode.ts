import { useEffect, useRef, useState } from 'react';
import type { PlexItem } from '@lucarne/plex';
import { usePlex } from '../plex/PlexProvider';
import { playerLog } from '../utils/playerLog';

export function useNextEpisode(item: PlexItem | null): PlexItem | null {
  const { api } = usePlex();
  const [next, setNext] = useState<PlexItem | null>(null);
  const held = useRef<PlexItem | null>(null);
  if (item) held.current = item;
  const current = held.current;
  const ratingKey = current?.ratingKey ?? null;
  const wanted = current?.type === 'episode';

  useEffect(() => {
    const target = held.current;
    if (!api || !wanted || !target) return undefined;
    let active = true;
    api
      .nextEpisode(target)
      .then((found) => {
        if (!active) return;
        playerLog('next-episode', { found: found !== null });
        setNext(found);
      })
      .catch((error: unknown) => {
        if (active) playerLog('next-episode', { found: false, message: String(error) });
      });
    return () => {
      active = false;
    };
  }, [api, ratingKey, wanted]);

  return next;
}
