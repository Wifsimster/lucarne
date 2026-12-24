import React, {useCallback, useEffect, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import type {PlexItem} from '@lucarne/plex';
import RemoteControlManager from '@lucarne/shared-ui/src/app/remote-control/RemoteControlManager';
import {SupportedKeys} from '@lucarne/shared-ui/src/app/remote-control/SupportedKeys';
import {
  HomeContentView,
  type HomeData,
} from '@lucarne/shared-ui/src/screens/HomeContent';
import {
  MainView,
  type HomeBackdropState,
} from '@lucarne/shared-ui/src/screens/HomeScreen';
import {ACCUEIL_ARTS} from './accueilArt.bench';
import {ACCUEIL_CYCLE, type AccueilKey, type AccueilStep} from './plan';
import type {Emit} from './watch';

const noop = () => undefined;
const EPISODE_MS = 3000000;
const WATCHED_MS = 1080000;

const KEYS: Record<AccueilKey, SupportedKeys> = {
  up: SupportedKeys.Up,
  down: SupportedKeys.Down,
  left: SupportedKeys.Left,
  right: SupportedKeys.Right,
};

const base = {
  type: 'episode',
  title: 'La fête du village',
  year: null,
  summary:
    'Le village prépare sa fête d’été et Jeanne doit choisir entre la boulangerie de sa mère et le poste qu’on lui offre en ville.',
  duration: EPISODE_MS,
  viewOffset: WATCHED_MS,
  viewCount: 0,
  genre: null,
  contentRating: null,
  index: 4,
  parentIndex: 2,
  parentRatingKey: null,
  parentTitle: null,
  parentThumb: null,
  grandparentRatingKey: null,
  grandparentThumb: null,
  grandparentArt: null,
  leafCount: null,
  viewedLeafCount: null,
  childCount: null,
  media: [],
};

const art = (index: number): string =>
  ACCUEIL_ARTS[index % ACCUEIL_ARTS.length];

const episode = (prefix: string, title: string, index: number): PlexItem =>
  ({
    ...base,
    ratingKey: `${prefix}${index}`,
    grandparentTitle: title,
    thumb: art(index),
    art: art(index),
  }) as unknown as PlexItem;

const movie = (title: string, index: number): PlexItem =>
  ({
    ...base,
    ratingKey: `r${index}`,
    type: 'movie',
    title,
    year: 2019,
    viewOffset: null,
    grandparentTitle: null,
    index: null,
    parentIndex: null,
    thumb: art(index),
    art: art(index),
  }) as unknown as PlexItem;

const RESUME = [
  'Les Tilleuls',
  'Vent d’ouest',
  'Le Grand Bassin',
  'Minuit passé',
  'Atlas des marées',
];
const ON_DECK = [
  'Sept lunes',
  'Les Heures claires',
  'La Lanterne',
  'Le Phare',
  'Rivages',
];
const RECENT = ['Sept lunes', 'Le chef', 'Rivages', 'Atlas'];

const DATA: HomeData = {
  resume: RESUME.map((title, index) => episode('c', title, index)),
  onDeck: ON_DECK.map((title, index) => episode('d', title, index + 1)),
  recent: RECENT.map((title, index) => movie(title, index + 2)),
};

const NO_BACKDROP: HomeBackdropState = {path: null, dim: false};

interface AccueilSceneProps {
  emit: Emit;
  steps?: readonly AccueilStep[];
  label?: string;
}

export default function AccueilScene({
  emit,
  steps = ACCUEIL_CYCLE,
  label = 'accueil',
}: AccueilSceneProps) {
  const [backdrop, setBackdrop] = useState<HomeBackdropState>(NO_BACKDROP);
  const onBackdrop = useCallback(
    (path: string | null, dim: boolean) => setBackdrop({path, dim}),
    [],
  );

  useEffect(() => {
    let step = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const next = () => {
      const {key, waitMs} = steps[step % steps.length];
      if (step % steps.length === 0) {
        emit({kind: `${label}-cycle`, cycle: step / steps.length});
      }
      step += 1;
      RemoteControlManager.emitKeyDown(KEYS[key]);
      timer = setTimeout(next, waitMs);
    };
    timer = setTimeout(next, steps[0].waitMs);
    return () => {
      if (timer !== null) clearTimeout(timer);
    };
  }, [emit, steps, label]);

  return (
    <View style={StyleSheet.absoluteFill} testID={`bench-${label}`}>
      <MainView
        tab="home"
        onTab={noop}
        onSignOut={noop}
        onSettings={noop}
        backdrop={backdrop}>
        <HomeContentView
          resource={{status: 'ready', data: DATA}}
          onOpen={noop}
          onRetry={noop}
          onChangeServer={noop}
          onBackdrop={onBackdrop}
        />
      </MainView>
    </View>
  );
}
