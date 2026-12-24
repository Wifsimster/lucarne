import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { SpatialNavigationRoot } from 'react-tv-space-navigation';
import { AccessibilityProvider, PlexProvider } from '@lucarne/shared-ui';
import Clock, { MINUTE_MS } from '@lucarne/shared-ui/src/components/Clock';
import MediaCard from '@lucarne/shared-ui/src/components/MediaCard';
import { formatTimeOfDay } from '@lucarne/shared-ui/src/format';
import { PLACEHOLDER } from '@lucarne/shared-ui/src/plex/placeholder';
import { isWatched, watchedState } from '@lucarne/shared-ui/src/plex/watched';
import { copy } from '@lucarne/shared-ui/src/copy';
import type { PlexItem } from '@lucarne/plex';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

const film = (over: Partial<PlexItem> = {}): PlexItem => ({
  ...PLACEHOLDER,
  ratingKey: '1',
  type: 'movie',
  title: 'Cap Finistère',
  year: 2001,
  ...over,
});
const show = (leafCount: number | null, viewedLeafCount: number | null) =>
  film({ type: 'show', title: 'Les Tilleuls', leafCount, viewedLeafCount });

async function renderCard(item: PlexItem) {
  render(
    <AccessibilityProvider system={{ reduceMotion: async () => true, highContrast: async () => false }}>
      <PlexProvider>
        <SpatialNavigationRoot>
          <MediaCard item={item} variant="poster" onSelect={jest.fn()} testID="card" />
        </SpatialNavigationRoot>
      </PlexProvider>
    </AccessibilityProvider>,
  );
  await act(async () => {});
}

const hidden = { includeHiddenElements: true };
const nameOf = () => screen.getByRole('button').props.accessibilityLabel;

describe('état vu d’un élément', () => {
  it('un film est vu dès une lecture, une série quand tous ses épisodes le sont', () => {
    expect(isWatched(film({ viewCount: 1 }))).toBe(true);
    expect(isWatched(film({ viewCount: 0 }))).toBe(false);
    expect(isWatched(show(8, 8))).toBe(true);
    expect(isWatched(show(8, 7))).toBe(false);
    expect(isWatched(show(0, 0))).toBe(false);
  });

  it('compte les épisodes à voir, jamais pour un film ni sans nombre du serveur', () => {
    expect(watchedState(show(14, 4))).toEqual({ watched: false, left: 10 });
    expect(watchedState(show(null, null))).toEqual({ watched: false, left: 0 });
    expect(watchedState(film({ viewCount: 0 }))).toEqual({ watched: false, left: 0 });
  });
});

describe('marque sur l’affiche', () => {
  it('film vu : une coche, dite dans le nom de la carte', async () => {
    await renderCard(film({ viewCount: 2 }));
    expect(screen.getByTestId('mark-watched', hidden)).toBeTruthy();
    expect(nameOf()).toBe('Cap Finistère, 2001, vu');
  });

  it('film non vu : aucune marque', async () => {
    await renderCard(film());
    expect(screen.queryByTestId('mark-watched', hidden)).toBeNull();
    expect(screen.queryByTestId('mark-left', hidden)).toBeNull();
    expect(nameOf()).toBe('Cap Finistère, 2001');
  });

  it('série entamée : le nombre d’épisodes à voir, avec le bon accord', async () => {
    await renderCard(show(1240, 6));
    expect(screen.getByText('1\u202f234', hidden)).toBeTruthy();
    expect(nameOf()).toContain(copy.cards.left('1\u202f234', true));
    screen.unmount();
    await renderCard(show(8, 7));
    expect(nameOf()).toContain(copy.cards.left('1', false));
  });

  it('série entièrement vue : une coche', async () => {
    await renderCard(show(8, 8));
    expect(screen.getByTestId('mark-watched', hidden)).toBeTruthy();
    expect(nameOf()).toContain(copy.cards.watchedShow);
  });

  it('carte pas encore chargée : aucune marque, et son nom le dit', async () => {
    await renderCard(PLACEHOLDER);
    expect(screen.queryByTestId('mark-watched', hidden)).toBeNull();
    expect(screen.queryByTestId('mark-left', hidden)).toBeNull();
    expect(nameOf()).toBe(copy.loading);
  });
});

describe('heure de la barre du haut', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('écrit l’heure comme le lecteur', () => {
    expect(formatTimeOfDay(new Date(2026, 11, 23, 21, 8))).toBe('21 h 08');
    expect(formatTimeOfDay(new Date(2026, 11, 23, 0, 0))).toBe('0 h 00');
  });

  it('change au début de la minute, puis chaque minute, et s’arrête au démontage', () => {
    jest.setSystemTime(new Date(2026, 11, 23, 21, 8, 40));
    render(<Clock />);
    const shown = () => screen.getByTestId('top-bar-clock').props.children;
    expect(shown()).toBe('21 h 08');
    act(() => jest.advanceTimersByTime(19999));
    expect(shown()).toBe('21 h 08');
    act(() => jest.advanceTimersByTime(1));
    expect(shown()).toBe('21 h 09');
    act(() => jest.advanceTimersByTime(MINUTE_MS));
    expect(shown()).toBe('21 h 10');
    screen.unmount();
    expect(jest.getTimerCount()).toBe(0);
  });
});
