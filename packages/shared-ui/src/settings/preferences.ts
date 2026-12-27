import { useSyncExternalStore } from 'react';
import type { KeyValueStorage } from '@lucarne/plex';
import { storage as defaultStorage } from '../plex/storage';

export const PREFERENCES_KEY = 'lucarne.settings.preferences';

export const QUALITY_CHOICES = ['auto', '1080', '720', '480'] as const;
export const SEEK_CHOICES = [10, 15, 30] as const;

export type QualityChoice = (typeof QUALITY_CHOICES)[number];
export type SeekChoice = (typeof SEEK_CHOICES)[number];

export interface Preferences {
  autoSkip: boolean;
  autoNext: boolean;
  quality: QualityChoice;
  seekStepS: SeekChoice;
  autoUpdate: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  autoSkip: true,
  autoNext: true,
  quality: 'auto',
  seekStepS: 10,
  autoUpdate: true,
};

const QUALITY_KBPS: Record<QualityChoice, number | null> = { auto: null, '1080': 8000, '720': 4000, '480': 1000 };

export const qualityCapKbps = (choice: QualityChoice): number | null => QUALITY_KBPS[choice];

export function nextChoice<T>(choices: readonly T[], current: T): T {
  return choices[(choices.indexOf(current) + 1) % choices.length] as T;
}

const pick = <T>(choices: readonly T[], value: unknown, fallback: T): T =>
  choices.includes(value as T) ? (value as T) : fallback;

const flag = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback);

export function parsePreferences(raw: string | null): Preferences {
  if (!raw) return DEFAULT_PREFERENCES;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_PREFERENCES;
    const stored = parsed as Record<string, unknown>;
    return {
      autoSkip: flag(stored.autoSkip, DEFAULT_PREFERENCES.autoSkip),
      autoNext: flag(stored.autoNext, DEFAULT_PREFERENCES.autoNext),
      quality: pick(QUALITY_CHOICES, stored.quality, DEFAULT_PREFERENCES.quality),
      seekStepS: pick(SEEK_CHOICES, stored.seekStepS, DEFAULT_PREFERENCES.seekStepS),
      autoUpdate: flag(stored.autoUpdate, DEFAULT_PREFERENCES.autoUpdate),
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

let current: Preferences = DEFAULT_PREFERENCES;
let changed: Partial<Preferences> = {};
let loaded: Promise<Preferences> | null = null;
const listeners = new Set<() => void>();

const publish = (next: Preferences): void => {
  current = next;
  listeners.forEach((listener) => listener());
};

export const preferences = (): Preferences => current;

export function loadPreferences(storage: KeyValueStorage = defaultStorage): Promise<Preferences> {
  if (!loaded) {
    loaded = storage.getItem(PREFERENCES_KEY).then(
      (raw) => {
        publish({ ...parsePreferences(raw), ...changed });
        return current;
      },
      () => current,
    );
  }
  return loaded;
}

export async function setPreference<K extends keyof Preferences>(
  key: K,
  value: Preferences[K],
  storage: KeyValueStorage = defaultStorage,
): Promise<void> {
  changed = { ...changed, [key]: value };
  publish({ ...current, [key]: value });
  await loadPreferences(storage);
  await storage.setItem(PREFERENCES_KEY, JSON.stringify(current)).catch(() => undefined);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  void loadPreferences();
  return () => {
    listeners.delete(listener);
  };
}

export const usePreferences = (): Preferences => useSyncExternalStore(subscribe, preferences, preferences);

export function resetPreferencesForTests(): void {
  changed = {};
  loaded = null;
  current = DEFAULT_PREFERENCES;
}
