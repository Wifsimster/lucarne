import { streamsOf, type PlexItem, type PlexServerApi } from '@lucarne/plex';
import { languageBadges, type LanguageBadge } from './languageBadges';
import { isPlaybackActive, onPlaybackActivityChange } from './playbackActivity';

export const BADGE_CONCURRENCY = 3;

export interface BadgeLoader {
  peek(item: PlexItem): LanguageBadge[] | undefined;
  load(item: PlexItem, signal?: AbortSignal): Promise<LanguageBadge[]>;
}

const NO_BADGES: LanguageBadge[] = [];

const hasStreams = (item: PlexItem): boolean => streamsOf(item).length > 0;

const carriesFiles = (item: PlexItem): boolean => item.type === 'movie' || item.type === 'episode';

interface Entry {
  key: string;
  promise: Promise<LanguageBadge[]>;
  waiters: number;
  started: boolean;
  controller: AbortController;
  settle: (badges: LanguageBadge[]) => void;
  run: () => void;
}

export function createBadgeLoader(api: Pick<PlexServerApi, 'metadata'>): BadgeLoader {
  const known = new Map<string, LanguageBadge[]>();
  const pending = new Map<string, Entry>();
  const queue: Entry[] = [];
  let running = 0;
  let waitingResume: (() => void) | null = null;

  function pump() {
    if (isPlaybackActive()) {
      if (!waitingResume && queue.length > 0) {
        waitingResume = onPlaybackActivityChange((playing) => {
          if (playing) return;
          waitingResume?.();
          waitingResume = null;
          pump();
        });
      }
      return;
    }
    while (running < BADGE_CONCURRENCY && queue.length > 0) {
      const next = queue.pop();
      if (!next) return;
      running += 1;
      next.started = true;
      next.run();
    }
  }

  function discard(entry: Entry) {
    const index = queue.indexOf(entry);
    if (index >= 0) queue.splice(index, 1);
    if (pending.get(entry.key) === entry) pending.delete(entry.key);
    if (entry.started) entry.controller.abort();
    else entry.settle(NO_BADGES);
  }

  function release(entry: Entry) {
    entry.waiters -= 1;
    if (entry.waiters <= 0) discard(entry);
  }

  function peek(item: PlexItem): LanguageBadge[] | undefined {
    if (!carriesFiles(item)) return NO_BADGES;
    if (hasStreams(item)) return languageBadges(streamsOf(item));
    return known.get(item.ratingKey);
  }

  function enqueue(item: PlexItem): Entry {
    const controller = new AbortController();
    let settle: (badges: LanguageBadge[]) => void = () => undefined;
    const promise = new Promise<LanguageBadge[]>((resolve) => {
      settle = resolve;
    });
    const entry: Entry = {
      key: item.ratingKey,
      promise,
      waiters: 0,
      started: false,
      controller,
      settle,
      run: () => {
        api
          .metadata(item.ratingKey, controller.signal)
          .then((full) => (full ? languageBadges(streamsOf(full)) : NO_BADGES))
          .catch(() => (controller.signal.aborted ? null : NO_BADGES))
          .then((badges) => {
            if (badges) known.set(item.ratingKey, badges);
            if (pending.get(item.ratingKey) === entry) pending.delete(item.ratingKey);
            running -= 1;
            settle(badges ?? NO_BADGES);
            pump();
          });
      },
    };
    pending.set(item.ratingKey, entry);
    queue.push(entry);
    return entry;
  }

  function load(item: PlexItem, signal?: AbortSignal): Promise<LanguageBadge[]> {
    const ready = peek(item);
    if (ready) return Promise.resolve(ready);
    if (signal?.aborted) return Promise.resolve(NO_BADGES);
    const entry = pending.get(item.ratingKey) ?? enqueue(item);
    entry.waiters += 1;
    signal?.addEventListener('abort', () => release(entry), { once: true });
    pump();
    return entry.promise;
  }

  return { peek, load };
}
