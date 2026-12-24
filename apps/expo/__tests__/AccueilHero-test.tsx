import React from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react-native';
import { SpatialNavigationRoot, SpatialNavigationScrollView } from 'react-tv-space-navigation';
import { PlexProvider, layout, motion, scaledPixels, typeScale } from '@lucarne/shared-ui';
import { backdropSignal } from '@lucarne/shared-ui/src/utils/backdropSignal';
import { heroFacts, heroOverline, heroTitle } from '@lucarne/shared-ui/src/components/HomeHero';
import { followsFocus, initialHero, keepHero, topRow } from '@lucarne/shared-ui/src/plex/homeHero';
import {
  HOME_ROWS_OFFSET,
  HomeContentView,
  homeEndPadding,
  homeRowVariants,
  type HomeData,
} from '@lucarne/shared-ui/src/screens/HomeContent';
import { mediaRowHeight } from '@lucarne/shared-ui/src/components/MediaRow';
import { TOP_BAR_BOTTOM } from '@lucarne/shared-ui/src/components/TopBar';
import type { PlexItem } from '@lucarne/plex';
import { SupportedKeys, pressSettled as press } from '../test-support/remote';
import { expectMicroCopyOf } from '../test-support/microCopy';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

const base = {
  type: 'movie',
  year: 2020,
  summary: '',
  duration: 6000000,
  viewOffset: null,
  viewCount: 0,
  thumb: null,
  art: null,
  genre: null,
  contentRating: null,
  index: null,
  parentIndex: null,
  grandparentTitle: null,
  grandparentArt: null,
  media: [],
};

const film = (ratingKey: string, title: string, extra: Partial<PlexItem> = {}): PlexItem =>
  ({
    ...base,
    ratingKey,
    title,
    art: `/art/${ratingKey}`,
    summary: `Résumé de ${title}.`,
    ...extra,
  }) as unknown as PlexItem;

const episode = (ratingKey: string, extra: Partial<PlexItem> = {}): PlexItem =>
  film(ratingKey, 'La fête du village', {
    type: 'episode',
    year: null,
    grandparentTitle: 'Les Tilleuls',
    parentIndex: 2,
    index: 4,
    duration: 2520000,
    viewOffset: 600000,
    ...extra,
  } as Partial<PlexItem>);

const resume = [film('c1', 'Sept lunes'), film('c2', 'Vent d’ouest'), film('c3', 'Minuit passé')];
const onDeck = [film('d1', 'Le Grand Bassin'), film('d2', 'Atlas des marées')];
const recent = [film('r1', 'La Lanterne du phare'), film('r2', 'Les Heures claires')];

const focused = (testID: string) => within(screen.getByTestId(testID)).queryByTestId('focus-lift') !== null;
const hidden = { includeHiddenElements: true };
const part = (name: string) => screen.getByTestId(`home-hero${name}`, hidden);
const heroText = () => part('-title').props.children as string;

function show(data: HomeData) {
  const onBackdrop = jest.fn();
  render(
    <PlexProvider>
      <SpatialNavigationRoot>
        <HomeContentView
          resource={{ status: 'ready', data }}
          onOpen={() => undefined}
          onRetry={() => undefined}
          onChangeServer={() => undefined}
          onBackdrop={onBackdrop}
        />
      </SpatialNavigationRoot>
    </PlexProvider>,
  );
  return onBackdrop;
}

const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
const reveal = async (path: string) => {
  await wait(motion.heroText.outMs);
  act(() => backdropSignal.settle(path));
  await wait(1);
};
const lastCall = (mock: jest.Mock) => mock.mock.calls[mock.mock.calls.length - 1];
const paths = (mock: jest.Mock) => mock.mock.calls.map((call) => call[0]);

describe('hero de l’accueil : choix de l’élément', () => {
  it('prend la première carte de la première rangée remplie', () => {
    expect(initialHero({ resume, onDeck, recent })).toEqual({ row: 'resume', item: resume[0] });
    expect(initialHero({ resume: [], onDeck, recent })).toEqual({ row: 'onDeck', item: onDeck[0] });
    expect(initialHero({ resume: [], onDeck: [], recent })).toEqual({ row: 'recent', item: recent[0] });
    expect(initialHero({ resume: [], onDeck: [], recent: [] })).toBeNull();
    expect(topRow({ resume: [], onDeck: [], recent: [] })).toBeNull();
  });

  it('ne suit le focus que dans Reprendre et À suivre', () => {
    const rows = { resume, onDeck, recent };
    expect(followsFocus(rows, 'resume')).toBe(true);
    expect(followsFocus(rows, 'onDeck')).toBe(true);
    expect(followsFocus(rows, 'recent')).toBe(false);
    expect(followsFocus({ resume: [], onDeck: [], recent }, 'recent')).toBe(false);
  });

  it('garde l’élément montré au rechargement, sinon revient au premier', () => {
    const current = { row: 'onDeck' as const, item: onDeck[1] };
    expect(keepHero({ resume, onDeck, recent }, current)).toBe(current);
    const reloaded = { ...onDeck[1] };
    expect(keepHero({ resume, onDeck: [onDeck[0], reloaded], recent }, current)).toEqual({
      row: 'onDeck',
      item: reloaded,
    });
    expect(keepHero({ resume, onDeck: [onDeck[0]], recent }, current)).toEqual({ row: 'resume', item: resume[0] });
    expect(keepHero({ resume, onDeck, recent }, { row: 'recent', item: recent[0] })).toEqual({
      row: 'resume',
      item: resume[0],
    });
  });

  it('écrit le sur-titre, le titre et la ligne de faits', () => {
    const tilleuls = episode('e1');
    expect(heroOverline({ row: 'resume', item: tilleuls })).toBe('Reprendre · Série');
    expect(heroTitle(tilleuls)).toBe('Les Tilleuls');
    expect(heroFacts(tilleuls)).toBe('S2 · É4 · La fête du village · encore 32 min');
    expect(heroOverline({ row: 'onDeck', item: resume[0] })).toBe('À suivre · Film');
    expect(heroFacts(resume[0])).toBe('2020 · 1 h 40');
    expect(heroFacts(film('s', 'Série', { type: 'show', year: null } as Partial<PlexItem>))).toBe('');
    expect(heroTitle(episode('e2', { grandparentTitle: null } as Partial<PlexItem>))).toBe('La fête du village');
    expect(heroFacts(episode('e2', { grandparentTitle: null } as Partial<PlexItem>))).toBe('S2 · É4 · encore 32 min');
  });
});

describe('hero de l’accueil : écran', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    backdropSignal.reset();
  });
  afterEach(() => jest.useRealTimers());

  it('montre d’abord la première carte de Reprendre, sans attendre, et reste décoratif', async () => {
    const onBackdrop = show({ resume, onDeck, recent });
    await waitFor(() => expect(focused('row-resume-0')).toBe(true));
    expect(heroText()).toBe('Sept lunes');
    expect(part('-overline').props.children).toBe('Reprendre · Film');
    expect(part('-summary').props.children).toBe('Résumé de Sept lunes.');
    expect(lastCall(onBackdrop)).toEqual(['/art/c1', false]);
    const hero = part('');
    expect(hero.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(hero.props.accessibilityElementsHidden).toBe(true);
    await wait(motion.hero.delayMs * 2);
    expect(heroText()).toBe('Sept lunes');
    expectMicroCopyOf([
      heroOverline({ row: 'resume', item: resume[0] }),
      heroOverline({ row: 'onDeck', item: episode('e') }),
      heroOverline({ row: 'recent', item: recent[0] }),
    ]);
  });

  it('suit la carte qui a le focus après le délai d’arrêt, pas avant', async () => {
    const onBackdrop = show({ resume, onDeck, recent });
    await waitFor(() => expect(focused('row-resume-0')).toBe(true));
    await press(SupportedKeys.Right);
    expect(focused('row-resume-1')).toBe(true);
    await wait(motion.hero.delayMs - 1);
    expect(heroText()).toBe('Sept lunes');
    await wait(1);
    expect(lastCall(onBackdrop)).toEqual(['/art/c2', false]);
    expect(heroText()).toBe('Sept lunes');
    await reveal('/art/c2');
    expect(heroText()).toBe('Vent d’ouest');
  });

  it('ne change pas pendant un défilement rapide : une seule image demandée, celle de l’arrêt', async () => {
    const onBackdrop = show({ resume, onDeck, recent });
    await waitFor(() => expect(focused('row-resume-0')).toBe(true));
    await press(SupportedKeys.Right);
    await wait(motion.hero.delayMs / 2);
    await press(SupportedKeys.Right);
    await wait(motion.hero.delayMs / 2);
    expect(heroText()).toBe('Sept lunes');
    await press(SupportedKeys.Left);
    await wait(motion.hero.delayMs / 2);
    await press(SupportedKeys.Right);
    await wait(motion.hero.delayMs - 1);
    expect(heroText()).toBe('Sept lunes');
    await wait(1);
    await reveal('/art/c3');
    expect(heroText()).toBe('Minuit passé');
    expect(paths(onBackdrop)).not.toContain('/art/c2');
    expect([...new Set(paths(onBackdrop))]).toEqual(['/art/c1', '/art/c3']);
  });

  it('À suivre : les rangées montent, le fond se voile et le hero suit ; Ajoutés récemment ne le change pas', async () => {
    const onBackdrop = show({ resume, onDeck, recent });
    await waitFor(() => expect(focused('row-resume-0')).toBe(true));
    await press(SupportedKeys.Down);
    expect(focused('row-on-deck-0')).toBe(true);
    expect(lastCall(onBackdrop)).toEqual(['/art/c1', true]);
    await wait(motion.hero.delayMs);
    await reveal('/art/d1');
    expect(heroText()).toBe('Le Grand Bassin');
    expect(lastCall(onBackdrop)).toEqual(['/art/d1', true]);
    await press(SupportedKeys.Down);
    expect(focused('row-recent-0')).toBe(true);
    await press(SupportedKeys.Right);
    await wait(motion.hero.delayMs * 2);
    expect(heroText()).toBe('Le Grand Bassin');
    expect(lastCall(onBackdrop)).toEqual(['/art/d1', true]);
    await press(SupportedKeys.Up);
    await press(SupportedKeys.Up);
    expect(focused('row-resume-0')).toBe(true);
    expect(lastCall(onBackdrop)).toEqual(['/art/d1', false]);
    await wait(motion.hero.delayMs);
    expect(lastCall(onBackdrop)).toEqual(['/art/c1', false]);
  });

  it('quitter une rangée suivie pour Ajoutés récemment avant le délai annule le changement', async () => {
    const onBackdrop = show({ resume: [], onDeck, recent });
    await waitFor(() => expect(focused('row-on-deck-0')).toBe(true));
    await press(SupportedKeys.Right);
    await wait(motion.hero.delayMs / 2);
    await press(SupportedKeys.Down);
    await wait(motion.hero.delayMs * 2);
    expect(heroText()).toBe('Le Grand Bassin');
    expect(paths(onBackdrop)).not.toContain('/art/d2');
  });

  it('sans Reprendre ni À suivre : le premier élément d’Ajoutés récemment, qui ne bouge pas', async () => {
    const onBackdrop = show({ resume: [], onDeck: [], recent });
    await waitFor(() => expect(focused('row-recent-0')).toBe(true));
    expect(heroText()).toBe('La Lanterne du phare');
    expect(part('-overline').props.children).toBe('Ajoutés récemment · Film');
    await press(SupportedKeys.Right);
    await wait(motion.hero.delayMs * 2);
    expect(heroText()).toBe('La Lanterne du phare');
    expect(lastCall(onBackdrop)).toEqual(['/art/r1', false]);
  });

  it('accueil vide : ni hero ni image de fond', async () => {
    const onBackdrop = show({ resume: [], onDeck: [], recent: [] });
    await wait(motion.hero.delayMs);
    expect(screen.queryByTestId('home-hero', hidden)).toBeNull();
    expect(screen.getByTestId('row-resume-empty')).toBeTruthy();
    expect(lastCall(onBackdrop)).toEqual([null, false]);
  });

  it('élément sans image de fond ni résumé : le hero garde sa place, sans image', async () => {
    const bare = film('n1', 'Sans image', { art: null, summary: '' } as Partial<PlexItem>);
    const onBackdrop = show({ resume: [bare], onDeck: [], recent: [] });
    await waitFor(() => expect(focused('row-resume-0')).toBe(true));
    expect(heroText()).toBe('Sans image');
    expect(part('-summary').props.children).toBe('');
    expect(lastCall(onBackdrop)).toEqual([null, false]);
  });

  it('rend le fond à l’écran d’avant en quittant l’accueil', async () => {
    const onBackdrop = show({ resume, onDeck, recent });
    await waitFor(() => expect(focused('row-resume-0')).toBe(true));
    screen.unmount();
    expect(lastCall(onBackdrop)).toEqual([null, false]);
  });
});

describe('défilement de l’accueil : fin de la liste', () => {
  const viewport = layout.screen.height - TOP_BAR_BOTTOM;
  const head = layout.rowGap - layout.focusInset + typeScale.rowTitle.lineHeight;

  it('liste les rangées remplies dans l’ordre', () => {
    expect(homeRowVariants({ resume, onDeck, recent })).toEqual(['resume', 'landscape', 'poster']);
    expect(homeRowVariants({ resume: [], onDeck, recent: [] })).toEqual(['landscape']);
    expect(homeRowVariants({ resume: [], onDeck: [], recent: [] })).toEqual([]);
  });

  it('laisse l’avant-dernière rangée monter jusqu’à son titre, pour ne pas couper la légende de la rangée du dessus', () => {
    const padding = homeEndPadding(['resume', 'landscape', 'poster']);
    expect(padding).toBeGreaterThan(0);
    const above = mediaRowHeight('resume');
    const content = above + mediaRowHeight('landscape') + mediaRowHeight('poster') + padding;
    expect(content - viewport).toBe(above + head - HOME_ROWS_OFFSET);
  });

  it('n’ajoute rien pour une seule rangée, ni quand les deux dernières dépassent déjà l’écran', () => {
    expect(homeEndPadding([])).toBe(0);
    expect(homeEndPadding(['poster'])).toBe(0);
    expect(homeEndPadding(['poster', 'poster'])).toBe(0);
  });

  it('pose la réserve en bas de la liste défilante', async () => {
    show({ resume, onDeck, recent });
    await waitFor(() => expect(focused('row-resume-0')).toBe(true));
    const scroll = screen.UNSAFE_getByType(SpatialNavigationScrollView);
    expect(scroll.props.contentContainerStyle.paddingBottom).toBeCloseTo(
      scaledPixels(homeEndPadding(['resume', 'landscape', 'poster'])),
    );
  });
});
