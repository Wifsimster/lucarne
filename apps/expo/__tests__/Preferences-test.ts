import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PlexMarker } from '@lucarne/plex';
import { SupportedKeys } from '@lucarne/shared-ui/src/app/remote-control/SupportedKeys';
import { createScrubber, SCRUB_COMMIT_MS } from '@lucarne/shared-ui/src/components/player/scrub';
import { seekDelta } from '@lucarne/shared-ui/src/components/player/seek';
import { createSkipPrompt } from '@lucarne/shared-ui/src/components/player/skipPrompt';
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  nextChoice,
  parsePreferences,
  preferences,
  PREFERENCES_KEY,
  QUALITY_CHOICES,
  qualityCapKbps,
  resetPreferencesForTests,
  setPreference,
} from '@lucarne/shared-ui/src/settings/preferences';

beforeEach(async () => {
  await AsyncStorage.clear();
  resetPreferencesForTests();
});

describe('préférences', () => {
  it('garde un choix d’un lancement à l’autre', async () => {
    await setPreference('quality', '720');
    await setPreference('autoNext', false);
    resetPreferencesForTests();
    expect(preferences()).toEqual(DEFAULT_PREFERENCES);
    expect(await loadPreferences()).toEqual({ ...DEFAULT_PREFERENCES, quality: '720', autoNext: false });
  });

  it('ne perd pas les choix enregistrés quand on en change un avant la lecture', async () => {
    await AsyncStorage.setItem(PREFERENCES_KEY, JSON.stringify({ seekStepS: 30, autoSkip: false }));
    await setPreference('autoSkip', true);
    expect(preferences()).toEqual({ ...DEFAULT_PREFERENCES, seekStepS: 30, autoSkip: true });
  });

  it.each([null, '', '{', '[]', 'null', '{"quality":"8k","seekStepS":7,"autoSkip":"non"}'])(
    'revient aux valeurs de départ pour %p',
    (raw) => expect(parsePreferences(raw)).toEqual(DEFAULT_PREFERENCES),
  );

  it('fait le tour des choix', () => {
    expect(nextChoice(QUALITY_CHOICES, 'auto')).toBe('1080');
    expect(nextChoice(QUALITY_CHOICES, '480')).toBe('auto');
    expect(qualityCapKbps('auto')).toBeNull();
    expect(qualityCapKbps('480')).toBe(1000);
  });
});

describe('préférences du lecteur', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('avance du pas choisi', () => {
    expect(seekDelta(SupportedKeys.Right, 30)).toBe(30);
    expect(seekDelta(SupportedKeys.Left, 15)).toBe(-15);
    const onCommit = jest.fn();
    const scrubber = createScrubber({
      getBaseS: () => 100,
      getDurationS: () => 1000,
      onChange: jest.fn(),
      onCommit,
      tapStepS: () => 30,
    });
    scrubber.press(1);
    scrubber.release(1);
    jest.advanceTimersByTime(SCRUB_COMMIT_MS);
    expect(onCommit).toHaveBeenCalledWith(130);
  });

  it('sans enchaînement, propose l’épisode suivant mais ne le lance pas', () => {
    const credits: PlexMarker = { type: 'credits', startMs: 0, endMs: 60000 };
    const onNext = jest.fn();
    const skip = createSkipPrompt({ onChange: jest.fn(), onNext, autoNext: () => false });
    skip.sync([credits], 1000, true);
    expect(skip.view()).toMatchObject({ kind: 'next', visible: true, countdownS: null });
    jest.advanceTimersByTime(60000);
    expect(onNext).not.toHaveBeenCalled();
    skip.dispose();
  });
});
