import React, {useEffect, useMemo} from 'react';
import {StyleSheet, View} from 'react-native';
import type {PlexItem, PlexLibrary} from '@lucarne/plex';
import RemoteControlManager from '@lucarne/shared-ui/src/app/remote-control/RemoteControlManager';
import {SupportedKeys} from '@lucarne/shared-ui/src/app/remote-control/SupportedKeys';
import {LibraryContentView} from '@lucarne/shared-ui/src/screens/LibraryContent';
import {MainView} from '@lucarne/shared-ui/src/screens/HomeScreen';
import {ACCUEIL_ARTS} from './accueilArt.bench';
import {GRILLE_HOLD_CYCLE, GRILLE_HOLD_MOVIES, type AccueilKey} from './plan';
import type {Emit} from './watch';

const noop = () => undefined;
const MOVIE_MS = 5400000;

const KEYS: Record<AccueilKey, SupportedKeys> = {
  up: SupportedKeys.Up,
  down: SupportedKeys.Down,
  left: SupportedKeys.Left,
  right: SupportedKeys.Right,
};

const movie = (index: number): PlexItem =>
  ({
    ratingKey: `g${index}`,
    type: 'movie',
    title: `Film ${index + 1}`,
    year: 1990 + (index % 30),
    summary: '',
    duration: MOVIE_MS,
    viewOffset: null,
    viewCount: 0,
    thumb: ACCUEIL_ARTS[index % ACCUEIL_ARTS.length],
    art: ACCUEIL_ARTS[index % ACCUEIL_ARTS.length],
    genre: null,
    contentRating: null,
    index: null,
    parentIndex: null,
    parentRatingKey: null,
    parentTitle: null,
    parentThumb: null,
    grandparentRatingKey: null,
    grandparentTitle: null,
    grandparentThumb: null,
    grandparentArt: null,
    leafCount: null,
    viewedLeafCount: null,
    childCount: null,
    media: [],
  }) as unknown as PlexItem;

export default function GrilleScene({emit}: {emit: Emit}) {
  const items = useMemo(
    () => Array.from({length: GRILLE_HOLD_MOVIES}, (_, index) => movie(index)),
    [],
  );
  const state = useMemo(
    () => ({
      status: 'ready' as const,
      library: {key: 'bench', title: 'Films', kind: 'movie'} as PlexLibrary,
      items,
      total: items.length,
    }),
    [items],
  );

  useEffect(() => {
    let step = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const next = () => {
      const {key, waitMs} = GRILLE_HOLD_CYCLE[step % GRILLE_HOLD_CYCLE.length];
      if (step % GRILLE_HOLD_CYCLE.length === 0) {
        emit({
          kind: 'grille-hold-cycle',
          cycle: step / GRILLE_HOLD_CYCLE.length,
        });
      }
      step += 1;
      RemoteControlManager.emitKeyDown(KEYS[key]);
      timer = setTimeout(next, waitMs);
    };
    timer = setTimeout(next, GRILLE_HOLD_CYCLE[0].waitMs);
    return () => {
      if (timer !== null) clearTimeout(timer);
    };
  }, [emit]);

  return (
    <View style={StyleSheet.absoluteFill} testID="bench-grille-hold">
      <MainView tab="movies" onTab={noop} onSignOut={noop} onSettings={noop}>
        <LibraryContentView
          kind="movie"
          state={state}
          onOpen={noop}
          onLoadMore={noop}
          onRetry={noop}
          onChangeServer={noop}
        />
      </MainView>
    </View>
  );
}
