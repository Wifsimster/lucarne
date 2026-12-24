import React from 'react';
import { focusPace } from '@lucarne/shared-ui/src/utils/focusPace';
import { Image } from 'react-native';
import { act, render, screen, waitFor, within } from '@testing-library/react-native';
import { SpatialNavigationRoot } from 'react-tv-space-navigation';
import { AccessibilityProvider, motion, type SystemAccessibility } from '@lucarne/shared-ui';
import Backdrop from '@lucarne/shared-ui/src/components/Backdrop';
import { HomeContentView, type HomeData } from '@lucarne/shared-ui/src/screens/HomeContent';
import { PlexContext, type PlexContextValue } from '@lucarne/shared-ui/src/plex/PlexProvider';
import { backdropSignal } from '@lucarne/shared-ui/src/utils/backdropSignal';
import { forgetPrefetched, prefetchBackdrop } from '@lucarne/shared-ui/src/utils/prefetch';
import type { PlexItem } from '@lucarne/plex';
import { SupportedKeys, pressSettled as press } from '../test-support/remote';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

const target = { uri: 'https://nas.test', token: 'jeton-factice' };

const film = (key: string): PlexItem =>
  ({
    ratingKey: key,
    type: 'movie',
    title: `Film ${key}`,
    year: 2020,
    summary: `Résumé ${key}`,
    duration: 6000000,
    viewOffset: null,
    viewCount: 0,
    thumb: null,
    art: `/art/${key}`,
    genre: null,
    contentRating: null,
    index: null,
    parentIndex: null,
    grandparentTitle: null,
    grandparentArt: null,
    media: [],
  }) as unknown as PlexItem;

const resume = Array.from({ length: 14 }, (_, index) => film(`c${index}`));
const data: HomeData = { resume, onDeck: [], recent: [] };

const plex = { api: { target }, badges: null } as unknown as PlexContextValue;

const system = (reduceMotion: boolean): SystemAccessibility => ({
  reduceMotion: async () => reduceMotion,
  highContrast: async () => false,
});

const hidden = { includeHiddenElements: true };
const heroText = () => screen.getByTestId('home-hero-title', hidden).props.children as string;
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

async function show(reduceMotion = false) {
  render(
    <AccessibilityProvider system={system(reduceMotion)}>
      <PlexContext.Provider value={plex}>
        <SpatialNavigationRoot>
          <HomeContentView
            resource={{ status: 'ready', data }}
            onOpen={() => undefined}
            onRetry={() => undefined}
            onChangeServer={() => undefined}
          />
        </SpatialNavigationRoot>
      </PlexContext.Provider>
    </AccessibilityProvider>,
  );
  await waitFor(() => expect(within(screen.getByTestId('row-resume-0')).queryByTestId('focus-lift')).not.toBeNull());
}

const prefetched = (spy: jest.SpyInstance): string[] =>
  spy.mock.calls.map((call) => decodeURIComponent(String(call[0]).split('url=')[1].split('&')[0]));

let prefetch: jest.SpyInstance;

beforeEach(() => {
  jest.useFakeTimers();
  backdropSignal.reset();
  focusPace.reset();
  forgetPrefetched();
  prefetch = jest.spyOn(Image, 'prefetch').mockResolvedValue(true);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('hero : texte et image d’un seul geste (N1.4)', () => {
  async function rest() {
    await press(SupportedKeys.Right);
    await wait(motion.hero.delayMs);
  }

  it('le texte s’efface, puis le nouveau texte arrive au tour où l’image est chargée, jamais l’ancien texte sous la nouvelle image', async () => {
    await show();
    await rest();
    expect(heroText()).toBe('Film c0');
    await wait(motion.heroText.outMs);
    expect(heroText()).toBe('Film c0');
    act(() => backdropSignal.settle('/art/c1'));
    await wait(1);
    expect(heroText()).toBe('Film c1');
  });

  it('une image déjà chargée : le texte change dès la fin de sa sortie', async () => {
    await show();
    backdropSignal.settle('/art/c1');
    await rest();
    await wait(motion.heroText.outMs);
    expect(heroText()).toBe('Film c1');
  });

  it('image qui n’arrive jamais : le texte change quand même, après l’attente maximale', async () => {
    await show();
    await rest();
    await wait(motion.heroText.outMs + 100);
    expect(heroText()).toBe('Film c0');
    await wait(2000);
    expect(heroText()).toBe('Film c1');
  });

  it('mouvement réduit : fondus de 120 ms', async () => {
    await show(true);
    await rest();
    act(() => backdropSignal.settle('/art/c1'));
    await wait(motion.reduced.crossfadeMs);
    expect(heroText()).toBe('Film c1');
  });
});

describe('préchargement des fonds (N1.4)', () => {
  it('un défilement rapide de 10 cartes ne précharge que les deux voisines de la carte d’arrêt, et son fond de fiche', async () => {
    await show();
    for (let index = 0; index < 10; index += 1) {
      await press(SupportedKeys.Right);
      await wait(50);
    }
    expect(prefetch).not.toHaveBeenCalled();
    await wait(motion.hero.delayMs);
    expect(prefetched(prefetch).sort()).toEqual(['/art/c11', '/art/c9']);
    await wait(motion.image.detailPrefetchMs);
    expect(prefetched(prefetch).sort()).toEqual(['/art/c10', '/art/c11', '/art/c9']);
    await wait(5000);
    expect(prefetch).toHaveBeenCalledTimes(3);
  });

  it('une fois par élément : revenir sur la même carte ne relance rien', async () => {
    await show();
    await press(SupportedKeys.Right);
    await wait(motion.hero.delayMs + motion.image.detailPrefetchMs);
    const first = prefetch.mock.calls.length;
    expect(first).toBeGreaterThan(0);
    await press(SupportedKeys.Left);
    await press(SupportedKeys.Right);
    await wait(motion.hero.delayMs + motion.image.detailPrefetchMs);
    expect(prefetch.mock.calls.length).toBe(first);
  });

  it('au plus 30 clés gardées, et l’adresse est celle que demande le fond', () => {
    for (let index = 0; index < 40; index += 1) prefetchBackdrop(target, `/art/${index}`);
    expect(prefetch).toHaveBeenCalledTimes(40);
    prefetch.mockClear();
    prefetchBackdrop(target, '/art/39');
    expect(prefetch).not.toHaveBeenCalled();
    prefetchBackdrop(target, '/art/0');
    expect(prefetch).toHaveBeenCalledTimes(1);
    const asked = String(prefetch.mock.calls[0][0]);
    render(
      <PlexContext.Provider value={plex}>
        <Backdrop path="/art/0" />
      </PlexContext.Provider>,
    );
    const shown = screen.getByTestId('backdrop-layer').props.source.uri;
    expect(shown).toBe(asked);
  });

  it('mouvement réduit : aucun préchargement', async () => {
    await show(true);
    await press(SupportedKeys.Right);
    await wait(motion.hero.delayMs + motion.image.detailPrefetchMs * 2);
    expect(prefetch).not.toHaveBeenCalled();
  });
});
