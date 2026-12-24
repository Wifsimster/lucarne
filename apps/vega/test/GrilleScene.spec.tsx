import 'react-native';
import * as React from 'react';
import {act, render, screen, within} from '@testing-library/react-native';
import {configureRemoteControl} from '@lucarne/shared-ui';
import GrilleScene from '../src/bench/GrilleScene';
import {GRILLE_HOLD_CYCLE, HOLD_GAP_MS} from '../src/bench/plan';

jest.mock('@lucarne/shared-ui/src/plex/useLanguageBadges', () => ({
  useLanguageBadges: () => [],
}));

jest.mock('@lucarne/shared-ui/src/components/PlexImage', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('@lucarne/shared-ui/src/components/icons', () => ({
  SearchIcon: () => null,
  ClockIcon: () => null,
  LogOutIcon: () => null,
  GearIcon: () => null,
}));

jest.setTimeout(60000);

configureRemoteControl();

const focusedRow = (): number | null => {
  const cards = Array.from({length: 40}, (_, index) => index);
  const found = cards.find(
    (index) =>
      screen.queryByTestId(`library-card-${index}`) !== null &&
      within(screen.getByTestId(`library-card-${index}`)).queryByTestId(
        'focus-lift',
      ) !== null,
  );
  return found === undefined ? null : found;
};

describe('scène de banc grille-hold', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('monte la grille de 400 films, focus sur le premier, puis Bas descend à la cadence de la touche tenue', async () => {
    const emit = jest.fn();
    render(<GrilleScene emit={emit} />);
    await act(async () => {});
    expect(focusedRow()).toBe(0);
    await act(
      async () =>
        void jest.advanceTimersByTime(
          GRILLE_HOLD_CYCLE[0].waitMs + HOLD_GAP_MS * 3,
        ),
    );
    const reached = focusedRow();
    expect(reached).not.toBeNull();
    expect(reached as number).toBeGreaterThan(0);
    expect(emit).toHaveBeenCalledWith({kind: 'grille-hold-cycle', cycle: 0});
  });
});
