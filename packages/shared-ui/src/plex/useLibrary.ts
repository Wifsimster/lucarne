import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  letterStarts,
  PAGE_SIZE,
  type LetterStart,
  type LibraryFilter,
  type PlexItem,
  type PlexLibrary,
  type PlexLibraryKind,
  type PlexPage,
} from '@lucarne/plex';
import { extendTo, missingPages, withPage, withWatchState } from './libraryPages';
import { whenStopsSettled } from './playbackProgress';
import { usePlex } from './PlexProvider';
import { copyStamp } from './watchMarks';

export type LibraryState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'missing' }
  | { status: 'ready'; library: PlexLibrary; items: PlexItem[]; total: number };

export interface LibraryActions {
  state: LibraryState;
  letters: readonly LetterStart[];
  loadMore: () => void;
  jumpTo: (index: number) => void;
  fillAround: (index: number) => void;
  refreshItem: (ratingKey: string) => void;
  retry: () => void;
}

const NO_LETTERS: readonly LetterStart[] = [];

export function useLibrary(kind: PlexLibraryKind, filter?: LibraryFilter): LibraryActions {
  const audioLanguage = filter?.audioLanguage;
  const unwatched = filter?.unwatched;
  const sort = filter?.sort;
  const genres = filter?.genres?.join(',');
  const query = useMemo<LibraryFilter | undefined>(() => {
    const next: LibraryFilter = {};
    if (audioLanguage !== undefined) next.audioLanguage = audioLanguage;
    if (unwatched !== undefined) next.unwatched = unwatched;
    if (genres) next.genres = genres.split(',');
    if (sort !== undefined) next.sort = sort;
    return Object.keys(next).length > 0 ? next : undefined;
  }, [audioLanguage, unwatched, genres, sort]);
  const byTitle = sort === undefined || sort === 'title';
  const { api, reachable, refresh } = usePlex();
  const [state, setState] = useState<LibraryState>({ status: 'loading' });
  const [letters, setLetters] = useState(NO_LETTERS);
  const [attempt, setAttempt] = useState(0);
  const current = useRef(state);
  const busy = useRef(false);
  const requested = useRef(new Set<number>());
  const generation = useRef(0);
  current.current = state;

  useEffect(() => {
    generation.current += 1;
    const mine = generation.current;
    busy.current = false;
    requested.current = new Set();
    setLetters(NO_LETTERS);
    if (!api || !reachable) {
      setState({ status: 'error' });
      return undefined;
    }
    setState({ status: 'loading' });
    const loadLetters = async (library: PlexLibrary, page: PlexPage): Promise<void> => {
      if (!byTitle || page.items.length >= page.total) return;
      const starts = letterStarts(await api.letters(library, query), page.total);
      if (generation.current === mine) setLetters(starts);
    };
    api
      .libraries()
      .then(async (libraries) => {
        const library = libraries.find((candidate) => candidate.kind === kind);
        if (!library) return { status: 'missing' } as const;
        const page = await api.libraryPage(library, 0, undefined, query);
        if (generation.current === mine) loadLetters(library, page).catch(() => undefined);
        return { status: 'ready', library, items: page.items, total: page.total } as const;
      })
      .then(
        (next) => {
          if (generation.current === mine) setState(next);
        },
        () => {
          if (generation.current === mine) setState({ status: 'error' });
        },
      );
    return () => {
      generation.current += 1;
    };
  }, [api, reachable, kind, query, byTitle, attempt]);

  const place = useCallback((page: PlexPage) => {
    setState((previous) => (previous.status === 'ready' ? { ...previous, ...withPage(previous, page) } : previous));
  }, []);

  const loadMore = useCallback(() => {
    const snapshot = current.current;
    if (!api || busy.current || snapshot.status !== 'ready' || snapshot.items.length >= snapshot.total) return;
    busy.current = true;
    const mine = generation.current;
    api
      .libraryPage(snapshot.library, snapshot.items.length, undefined, query)
      .then((page) => {
        if (generation.current === mine) place(page);
      })
      .catch(() => undefined)
      .then(() => {
        if (generation.current === mine) busy.current = false;
      });
  }, [api, query, place]);

  const load = useCallback(
    (index: number) => {
      const snapshot = current.current;
      if (!api || snapshot.status !== 'ready') return;
      const mine = generation.current;
      const asked = requested.current;
      for (const offset of missingPages(snapshot, index, PAGE_SIZE)) {
        if (asked.has(offset)) continue;
        asked.add(offset);
        api.libraryPage(snapshot.library, offset, PAGE_SIZE, query).then(
          (page) => {
            if (generation.current === mine) place(page);
          },
          () => asked.delete(offset),
        );
      }
    },
    [api, query, place],
  );

  const fillAround = useCallback(
    (index: number) => {
      const snapshot = current.current;
      if (snapshot.status === 'ready' && snapshot.items.length >= snapshot.total) load(index);
    },
    [load],
  );

  const jumpTo = useCallback(
    (index: number) => {
      const snapshot = current.current;
      if (snapshot.status !== 'ready') return;
      if (index >= snapshot.items.length) {
        setState((previous) =>
          previous.status === 'ready' && previous.items.length < previous.total
            ? { ...previous, items: extendTo(previous.items, previous.total) }
            : previous,
        );
        load(index);
        return;
      }
      fillAround(index);
    },
    [load, fillAround],
  );

  const refreshItem = useCallback(
    (ratingKey: string) => {
      if (!api) return;
      const mine = generation.current;
      whenStopsSettled()
        .then(() => api.metadata(ratingKey))
        .then((fresh) => {
          if (!fresh || generation.current !== mine) return;
          setState((previous) => {
            if (previous.status !== 'ready') return previous;
            const items = withWatchState(previous.items, fresh);
            copyStamp(
              fresh,
              items.find((item) => item.ratingKey === fresh.ratingKey),
            );
            return items === previous.items ? previous : { ...previous, items };
          });
        })
        .catch(() => undefined);
    },
    [api],
  );

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    void refresh().then(() => setAttempt((value) => value + 1));
  }, [refresh]);

  return { state, letters, loadMore, jumpTo, fillAround, refreshItem, retry };
}
