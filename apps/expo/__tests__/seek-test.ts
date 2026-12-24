import { HIDE_CONTROLS_MS, SEEK_STEP_S, seekDelta } from '@lucarne/shared-ui/src/components/player/seek';
import { SupportedKeys } from '@lucarne/shared-ui/src/app/remote-control/SupportedKeys';

describe('seekDelta (lecteur Expo et Vega)', () => {
  it('avance avec Droite et avance rapide, recule avec Gauche et retour rapide', () => {
    expect(seekDelta(SupportedKeys.Right)).toBe(SEEK_STEP_S);
    expect(seekDelta(SupportedKeys.FastForward)).toBe(SEEK_STEP_S);
    expect(seekDelta(SupportedKeys.Left)).toBe(-SEEK_STEP_S);
    expect(seekDelta(SupportedKeys.Rewind)).toBe(-SEEK_STEP_S);
  });

  it('ne déplace pas la lecture pour les autres touches', () => {
    for (const key of [
      SupportedKeys.Up,
      SupportedKeys.Down,
      SupportedKeys.Enter,
      SupportedKeys.Back,
      SupportedKeys.PlayPause,
    ]) {
      expect(seekDelta(key)).toBe(0);
    }
  });

  it('garde des valeurs raisonnables', () => {
    expect(SEEK_STEP_S).toBe(10);
    expect(HIDE_CONTROLS_MS).toBeGreaterThan(0);
  });
});
