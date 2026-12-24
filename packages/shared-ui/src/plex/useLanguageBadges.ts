import { useEffect, useState } from 'react';
import type { PlexItem } from '@lucarne/plex';
import type { LanguageBadge } from './languageBadges';
import { usePlex } from './PlexProvider';

const NONE: LanguageBadge[] = [];

export function useLanguageBadges(item: PlexItem): LanguageBadge[] {
  const { badges: loader } = usePlex();
  const [loaded, setLoaded] = useState<{ key: string; badges: LanguageBadge[] } | null>(null);
  const immediate = loader?.peek(item);

  useEffect(() => {
    if (!loader || immediate) return undefined;
    const controller = new AbortController();
    loader.load(item, controller.signal).then((badges) => {
      if (!controller.signal.aborted) setLoaded({ key: item.ratingKey, badges });
    });
    return () => controller.abort();
  }, [loader, item, immediate]);

  if (immediate) return immediate;
  return loaded && loaded.key === item.ratingKey ? loaded.badges : NONE;
}
