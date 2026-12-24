import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import {
  AccessibilityProvider,
  useContrastPreference,
  useMotionPreference,
  type SystemAccessibility,
} from '@lucarne/shared-ui';
import { CONTRAST_KEY, MOTION_KEY } from '@lucarne/shared-ui/src/accessibility/AccessibilityProvider';

const system = (motion: boolean | Error, contrast: boolean | Error): SystemAccessibility => ({
  reduceMotion: () => (motion instanceof Error ? Promise.reject(motion) : Promise.resolve(motion)),
  highContrast: () => (contrast instanceof Error ? Promise.reject(contrast) : Promise.resolve(contrast)),
});

const wrapperFor =
  (api: SystemAccessibility) =>
  ({ children }: { children: React.ReactNode }) => (
    <AccessibilityProvider system={api}>{children}</AccessibilityProvider>
  );

const useBoth = () => ({ motion: useMotionPreference(), contrast: useContrastPreference() });

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('réduire les animations', () => {
  it('reste désactivé sans réglage ni réponse du système', async () => {
    const { result } = renderHook(useBoth, { wrapper: wrapperFor(system(false, false)) });
    await act(async () => {});
    expect(result.current.motion).toMatchObject({ reduced: false, setting: false, system: false });
  });

  it('suit le réglage de lucarne, lu au démarrage', async () => {
    await AsyncStorage.setItem(MOTION_KEY, '1');
    const { result } = renderHook(useBoth, { wrapper: wrapperFor(system(false, false)) });
    await waitFor(() => expect(result.current.motion.reduced).toBe(true));
    expect(result.current.motion).toMatchObject({ setting: true, system: false });
  });

  it('suit le système quand il répond oui, même sans réglage', async () => {
    const { result } = renderHook(useBoth, { wrapper: wrapperFor(system(true, false)) });
    await waitFor(() => expect(result.current.motion.reduced).toBe(true));
    expect(result.current.motion).toMatchObject({ setting: false, system: true });
  });

  it('retombe sur le réglage quand l’API du système rejette (Vega)', async () => {
    const { result } = renderHook(useBoth, { wrapper: wrapperFor(system(new Error('non implémenté'), false)) });
    await act(async () => {});
    expect(result.current.motion.reduced).toBe(false);
    await act(async () => result.current.motion.setSetting(true));
    expect(result.current.motion).toMatchObject({ reduced: true, setting: true, system: false });
  });

  it('garde le réglage dans AsyncStorage, et un réglage coupé ne masque pas le système', async () => {
    const { result } = renderHook(useBoth, { wrapper: wrapperFor(system(true, false)) });
    await waitFor(() => expect(result.current.motion.system).toBe(true));
    await act(async () => result.current.motion.setSetting(true));
    expect(await AsyncStorage.getItem(MOTION_KEY)).toBe('1');
    await act(async () => result.current.motion.setSetting(false));
    expect(await AsyncStorage.getItem(MOTION_KEY)).toBe('0');
    expect(result.current.motion.reduced).toBe(true);
  });

  it('un stockage qui échoue ne casse pas le réglage de la session', async () => {
    const broken = {
      getItem: () => Promise.reject(new Error('disque')),
      setItem: () => Promise.reject(new Error('disque')),
      removeItem: () => Promise.reject(new Error('disque')),
    };
    const { result } = renderHook(useBoth, {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <AccessibilityProvider storage={broken} system={system(false, false)}>
          {children}
        </AccessibilityProvider>
      ),
    });
    await act(async () => {});
    await act(async () => result.current.motion.setSetting(true));
    expect(result.current.motion.reduced).toBe(true);
  });
});

describe('contraste renforcé', () => {
  it('suit le réglage seul, le système seul, et retombe sur le réglage si l’API rejette', async () => {
    await AsyncStorage.setItem(CONTRAST_KEY, '1');
    const only = renderHook(useBoth, { wrapper: wrapperFor(system(false, new Error('absent'))) });
    await waitFor(() => expect(only.result.current.contrast.enhanced).toBe(true));
    expect(only.result.current.contrast).toMatchObject({ setting: true, system: false });
    await AsyncStorage.clear();
    const sys = renderHook(useBoth, { wrapper: wrapperFor(system(false, true)) });
    await waitFor(() => expect(sys.result.current.contrast.enhanced).toBe(true));
    expect(sys.result.current.contrast).toMatchObject({ setting: false, system: true });
  });

  it('est indépendant du mouvement et s’enregistre à part', async () => {
    const { result } = renderHook(useBoth, { wrapper: wrapperFor(system(false, false)) });
    await act(async () => {});
    await act(async () => result.current.contrast.setSetting(true));
    expect(result.current.contrast.enhanced).toBe(true);
    expect(result.current.motion.reduced).toBe(false);
    expect(await AsyncStorage.getItem(CONTRAST_KEY)).toBe('1');
    expect(await AsyncStorage.getItem(MOTION_KEY)).toBeNull();
  });
});

describe('sans fournisseur', () => {
  it('les deux préférences restent désactivées', () => {
    const { result } = renderHook(useBoth);
    expect(result.current.motion.reduced).toBe(false);
    expect(result.current.contrast.enhanced).toBe(false);
  });
});

describe('API système muette', () => {
  const silent: SystemAccessibility = {
    reduceMotion: () => new Promise<boolean>(() => undefined),
    highContrast: () => new Promise<boolean>(() => undefined),
  };

  it('charge quand même les réglages enregistrés, sans attendre le système', async () => {
    await AsyncStorage.setItem(MOTION_KEY, '1');
    await AsyncStorage.setItem(CONTRAST_KEY, '1');
    const { result } = renderHook(useBoth, { wrapper: wrapperFor(silent) });
    await waitFor(() => expect(result.current.motion.reduced).toBe(true));
    expect(result.current.contrast.enhanced).toBe(true);
    await waitFor(() => expect(result.current.motion.system).toBe(false), { timeout: 2500 });
  });

  it('ne laisse pas la lecture du stockage écraser un réglage changé entre-temps', async () => {
    await AsyncStorage.setItem(MOTION_KEY, '1');
    const { result } = renderHook(useBoth, { wrapper: wrapperFor(silent) });
    await act(async () => result.current.motion.setSetting(false));
    await act(async () => {});
    expect(result.current.motion.setting).toBe(false);
  });
});
