import React from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react-native';
import { SpatialNavigationRoot, DefaultFocus } from 'react-tv-space-navigation';
import { parseItem, type PlexItem } from '@lucarne/plex';
import { copy } from '@lucarne/shared-ui/src/copy';
import MediaCard from '@lucarne/shared-ui/src/components/MediaCard';
import {
  progressOf,
  rememberProgress,
  resetProgress,
  settledProgress,
} from '@lucarne/shared-ui/src/plex/playbackProgress';
import { resetKnownItems } from '@lucarne/shared-ui/src/plex/knownItems';
import { resetWatchMarks } from '@lucarne/shared-ui/src/plex/watchMarks';
import HomeScreen from '@lucarne/shared-ui/src/screens/HomeScreen';
import { OK_HOLD_MS } from '@lucarne/shared-ui/src/utils/okHold';
import RemoteControlManager from '@lucarne/shared-ui/src/app/remote-control/RemoteControlManager';
import { holdOk, press, pressSettled, SupportedKeys, tapOk } from '../test-support/remote';

const mockNavigate = jest.fn();
const mockApi = { continueWatching: jest.fn(), onDeck: jest.fn(), recentlyAdded: jest.fn() };

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
  useIsFocused: () => true,
}));
jest.mock('@lucarne/shared-ui/src/plex/PlexProvider', () => ({
  ...jest.requireActual('@lucarne/shared-ui/src/plex/PlexProvider'),
  usePlex: () => ({
    api: mockApi,
    reachable: true,
    refresh: jest.fn(async () => undefined),
    signOut: jest.fn(),
    badges: null,
  }),
}));

const make = (ratingKey: string, type: string, extra: object = {}): PlexItem =>
  parseItem({ ratingKey, type, title: `Titre ${ratingKey}`, duration: 3000000, ...extra }) as PlexItem;

const focused = (testID: string) => within(screen.getByTestId(testID)).queryByTestId('focus-lift') !== null;

const openHome = async () => {
  render(<HomeScreen />);
  await waitFor(() => expect(focused('row-resume-0')).toBe(true));
};

beforeEach(() => {
  jest.clearAllMocks();
  resetProgress();
  resetWatchMarks();
  resetKnownItems();
  mockApi.continueWatching.mockResolvedValue([make('1', 'episode', { viewOffset: 60000 })]);
  mockApi.onDeck.mockResolvedValue([make('2', 'episode'), make('3', 'show')]);
  mockApi.recentlyAdded.mockResolvedValue([make('4', 'movie')]);
});

describe('accueil : lecture en un appui', () => {
  it('OK sur Reprendre lance la lecture à la position gardée', async () => {
    await openHome();
    expect(screen.getAllByText(copy.holdHint)).toHaveLength(1);
    await tapOk();
    expect(mockNavigate.mock.calls).toEqual([['Player', { ratingKey: '1', offsetMs: 60000 }]]);
  });

  it('la position du dernier arrêt passe avant celle de la liste', async () => {
    await openHome();
    rememberProgress('1', 900000, 3000000);
    await tapOk();
    expect(mockNavigate).toHaveBeenLastCalledWith('Player', { ratingKey: '1', offsetMs: 900000 });
  });

  it('appui long : ouvre la fiche, une seule fois', async () => {
    await openHome();
    await holdOk();
    expect(mockNavigate.mock.calls).toEqual([['Detail', { ratingKey: '1' }]]);
  });

  it('À suivre lance un épisode, ouvre la fiche d’une série ; Ajoutés récemment ouvre la fiche', async () => {
    await openHome();
    await pressSettled(SupportedKeys.Down);
    await tapOk();
    expect(mockNavigate).toHaveBeenLastCalledWith('Player', { ratingKey: '2', offsetMs: 0 });
    await pressSettled(SupportedKeys.Right);
    await tapOk();
    expect(mockNavigate).toHaveBeenLastCalledWith('Detail', { ratingKey: '3' });
    await pressSettled(SupportedKeys.Down);
    await pressSettled(SupportedKeys.Enter);
    expect(mockNavigate).toHaveBeenLastCalledWith('Detail', { ratingKey: '4' });
  });
});

describe('appui court et appui long sur une carte', () => {
  const onSelect = jest.fn();
  const onLongSelect = jest.fn();
  const up = () => act(() => RemoteControlManager.emitKeyUp(SupportedKeys.Enter));
  const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));

  const cards = () => (
    <SpatialNavigationRoot>
      <DefaultFocus>
        <MediaCard
          item={make('9', 'episode')}
          variant="resume"
          onSelect={onSelect}
          onLongSelect={onLongSelect}
          testID="carte"
        />
      </DefaultFocus>
      <MediaCard item={make('10', 'movie')} variant="resume" onSelect={onSelect} testID="simple" />
    </SpatialNavigationRoot>
  );

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    up();
    jest.useRealTimers();
  });

  it('n’agit qu’au relâchement', () => {
    render(cards());
    press(SupportedKeys.Enter);
    expect(onSelect).not.toHaveBeenCalled();
    up();
    expect(onSelect).toHaveBeenCalledTimes(1);
    wait(OK_HOLD_MS * 2);
    expect(onLongSelect).not.toHaveBeenCalled();
  });

  it('touche tenue : une fiche, et les répétitions sont ignorées jusqu’au relâchement', () => {
    render(cards());
    press(SupportedKeys.Enter);
    wait(OK_HOLD_MS);
    expect(onLongSelect).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 20; i += 1) {
      wait(100);
      press(SupportedKeys.Enter);
    }
    up();
    expect(onSelect).not.toHaveBeenCalled();
    expect(onLongSelect).toHaveBeenCalledTimes(1);
    press(SupportedKeys.Enter);
    up();
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('relâchement perdu : OK répond de nouveau après un silence', () => {
    render(cards());
    press(SupportedKeys.Enter);
    wait(OK_HOLD_MS);
    wait(1000);
    press(SupportedKeys.Enter);
    up();
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('quitter la carte annule l’appui en cours', () => {
    render(cards());
    press(SupportedKeys.Enter);
    press(SupportedKeys.Down);
    wait(OK_HOLD_MS * 2);
    up();
    expect(onSelect).not.toHaveBeenCalled();
    expect(onLongSelect).not.toHaveBeenCalled();
  });

  it('une carte sans appui long répond tout de suite', () => {
    render(cards());
    press(SupportedKeys.Down);
    press(SupportedKeys.Enter);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('lecteur d’écran : l’action ouvre la fiche', () => {
    render(cards());
    const card = screen.getByTestId('carte');
    act(() => card.props.onAccessibilityAction({ nativeEvent: { actionName: 'longpress' } }));
    expect(onLongSelect).toHaveBeenCalledTimes(1);
  });
});

it('settledProgress n’oublie que ce qui n’a pas changé depuis', () => {
  rememberProgress('a', 1, 10);
  rememberProgress('b', 1, 10);
  const forget = settledProgress();
  rememberProgress('b', 2, 10);
  forget();
  expect(progressOf('a')).toBeNull();
  expect(progressOf('b')?.positionMs).toBe(2);
});
