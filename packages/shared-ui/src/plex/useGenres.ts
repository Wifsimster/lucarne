import { useEffect, useState } from 'react';
import type { PlexLibraryKind } from '@lucarne/plex';
import { groupGenres, type LibraryGenre } from './genres';
import { usePlex } from './PlexProvider';

export type GenresState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; genres: readonly LibraryGenre[] };

const LOADING: GenresState = { status: 'loading' };
const ERROR: GenresState = { status: 'error' };

export function useGenres(kind: PlexLibraryKind): GenresState {
  const { api } = usePlex();
  const [state, setState] = useState<GenresState>(LOADING);

  useEffect(() => {
    if (!api) {
      setState(ERROR);
      return undefined;
    }
    let live = true;
    setState(LOADING);
    api
      .libraries()
      .then((libraries) => {
        const library = libraries.find((candidate) => candidate.kind === kind);
        return library ? api.genres(library) : [];
      })
      .then(
        (genres): GenresState => ({ status: 'ready', genres: groupGenres(genres) }),
        (): GenresState => ERROR,
      )
      .then((next) => {
        if (live) setState(next);
      });
    return () => {
      live = false;
    };
  }, [api, kind]);

  return state;
}
