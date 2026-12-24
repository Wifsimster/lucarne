import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import type { KeyValueStorage } from '@lucarne/plex';
import { storage as defaultStorage } from '../plex/storage';

export const MOTION_KEY = 'lucarne.settings.reduceMotion';
export const CONTRAST_KEY = 'lucarne.settings.highContrast';

const ON = '1';
const OFF = '0';

export interface SystemAccessibility {
  reduceMotion: () => Promise<boolean>;
  highContrast: () => Promise<boolean>;
}

export const SYSTEM_TIMEOUT_MS = 1000;

async function ask(read: () => Promise<boolean>): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const silence = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), SYSTEM_TIMEOUT_MS);
  });
  try {
    return (await Promise.race([read(), silence])) === true;
  } catch {
    return false;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export const systemAccessibility: SystemAccessibility = {
  reduceMotion: () => ask(() => AccessibilityInfo.isReduceMotionEnabled()),
  highContrast: () => ask(() => AccessibilityInfo.isHighTextContrastEnabled()),
};

async function readSetting(storage: KeyValueStorage, key: string): Promise<boolean> {
  try {
    return (await storage.getItem(key)) === ON;
  } catch {
    return false;
  }
}

interface AccessibilityState {
  motionSetting: boolean;
  motionSystem: boolean;
  contrastSetting: boolean;
  contrastSystem: boolean;
}

interface AccessibilityContextValue extends AccessibilityState {
  setMotionSetting: (value: boolean) => void;
  setContrastSetting: (value: boolean) => void;
}

const idle: AccessibilityContextValue = {
  motionSetting: false,
  motionSystem: false,
  contrastSetting: false,
  contrastSystem: false,
  setMotionSetting: () => undefined,
  setContrastSetting: () => undefined,
};

const AccessibilityContext = createContext<AccessibilityContextValue>(idle);

interface AccessibilityProviderProps {
  children: React.ReactNode;
  storage?: KeyValueStorage;
  system?: SystemAccessibility;
}

export function AccessibilityProvider({
  children,
  storage = defaultStorage,
  system = systemAccessibility,
}: AccessibilityProviderProps) {
  const [state, setState] = useState<AccessibilityState>({
    motionSetting: false,
    motionSystem: false,
    contrastSetting: false,
    contrastSystem: false,
  });

  const touched = useRef({ motion: false, contrast: false });

  useEffect(() => {
    let active = true;
    const apply = (patch: Partial<AccessibilityState>) => {
      if (active) setState((previous) => ({ ...previous, ...patch }));
    };
    void readSetting(storage, MOTION_KEY).then((motionSetting) => {
      if (!touched.current.motion) apply({ motionSetting });
    });
    void readSetting(storage, CONTRAST_KEY).then((contrastSetting) => {
      if (!touched.current.contrast) apply({ contrastSetting });
    });
    void ask(system.reduceMotion).then((motionSystem) => apply({ motionSystem }));
    void ask(system.highContrast).then((contrastSystem) => apply({ contrastSystem }));
    return () => {
      active = false;
    };
  }, [storage, system]);

  const persist = useCallback(
    (key: string, value: boolean) => {
      void storage.setItem(key, value ? ON : OFF).catch(() => undefined);
    },
    [storage],
  );

  const setMotionSetting = useCallback(
    (value: boolean) => {
      touched.current.motion = true;
      setState((previous) => ({ ...previous, motionSetting: value }));
      persist(MOTION_KEY, value);
    },
    [persist],
  );

  const setContrastSetting = useCallback(
    (value: boolean) => {
      touched.current.contrast = true;
      setState((previous) => ({ ...previous, contrastSetting: value }));
      persist(CONTRAST_KEY, value);
    },
    [persist],
  );

  const value = useMemo(
    () => ({ ...state, setMotionSetting, setContrastSetting }),
    [state, setMotionSetting, setContrastSetting],
  );

  return <AccessibilityContext.Provider value={value}>{children}</AccessibilityContext.Provider>;
}

export interface MotionPreference {
  reduced: boolean;
  setting: boolean;
  system: boolean;
  setSetting: (value: boolean) => void;
}

export function useMotionPreference(): MotionPreference {
  const { motionSetting, motionSystem, setMotionSetting } = useContext(AccessibilityContext);
  return {
    reduced: motionSetting || motionSystem,
    setting: motionSetting,
    system: motionSystem,
    setSetting: setMotionSetting,
  };
}

export interface ContrastPreference {
  enhanced: boolean;
  setting: boolean;
  system: boolean;
  setSetting: (value: boolean) => void;
}

export function useContrastPreference(): ContrastPreference {
  const { contrastSetting, contrastSystem, setContrastSetting } = useContext(AccessibilityContext);
  return {
    enhanced: contrastSetting || contrastSystem,
    setting: contrastSetting,
    system: contrastSystem,
    setSetting: setContrastSetting,
  };
}
