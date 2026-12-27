import { useEffect, useState } from 'react';
import { localDay, nextRelease, showIdOf, type EpisodeRelease, type PlexItem } from '@lucarne/plex';
import { usePlex } from '../plex/PlexProvider';

export function useNextRelease(item: PlexItem | null): EpisodeRelease | null {
  const { api, client, session } = usePlex();
  const token = session?.token ?? null;
  const ratingKey = item?.ratingKey ?? null;
  const [found, setFound] = useState<{ ratingKey: string; release: EpisodeRelease | null } | null>(null);

  useEffect(() => {
    if (!api || !client || !token || !item) return undefined;
    const isEpisode = item.type === 'episode';
    if (!isEpisode && item.type !== 'show') return undefined;
    const showId = showIdOf(isEpisode ? item.grandparentGuid : item.guid);
    if (!showId) return undefined;
    if (isEpisode && (item.index === null || item.parentIndex === null)) return undefined;
    const after = isEpisode ? { season: item.parentIndex ?? 0, episode: item.index ?? 0 } : null;
    let active = true;
    (async () => {
      if (isEpisode && (await api.nextEpisode(item))) return null;
      return nextRelease(await client.releases(token, showId), localDay(new Date()), after);
    })().then(
      (release) => {
        if (active) setFound({ ratingKey: item.ratingKey, release });
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [api, client, token, item]);

  return found && found.ratingKey === ratingKey ? found.release : null;
}
