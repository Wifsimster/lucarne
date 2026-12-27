import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import type { FetchLike } from '@lucarne/plex';
import { APP_VERSION } from '../plex/device';
import { isPlaybackActive } from '../plex/playbackActivity';
import { loadPreferences, preferences, usePreferences } from '../settings/preferences';
import { installer as deviceInstaller, type Installer } from './installer';
import { createUpdater, type UpdateView } from './updater';

export const STARTUP_CHECK_DELAY_MS = 8000;

export interface UpdateContextValue extends UpdateView {
  installable: boolean;
  select: () => void;
}

const UpdateContext = createContext<UpdateContextValue | null>(null);

const defaultFetch: FetchLike = (url, init) => fetch(url, init);

interface UpdateProviderProps {
  children: React.ReactNode;
  fetchImpl?: FetchLike;
  installer?: Installer | null;
  enabled?: boolean;
}

export function UpdateProvider({
  children,
  fetchImpl = defaultFetch,
  installer = deviceInstaller,
  enabled = Platform.OS !== 'web',
}: UpdateProviderProps) {
  const [view, setView] = useState<UpdateView>({ status: 'idle', latest: null });
  const { autoUpdate } = usePreferences();
  const active = useRef(true);
  const updater = useMemo(
    () =>
      createUpdater({
        installed: APP_VERSION,
        fetchImpl,
        installer,
        onChange: (next) => {
          if (active.current) setView(next);
        },
        automatic: () => preferences().autoUpdate,
        playing: isPlaybackActive,
      }),
    [fetchImpl, installer],
  );

  useEffect(() => {
    active.current = true;
    if (!enabled) return undefined;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void updater.wake();
      else if (state === 'background') void updater.leave();
    });
    return () => {
      active.current = false;
      subscription.remove();
    };
  }, [enabled, updater]);

  useEffect(() => {
    if (!enabled || !autoUpdate) return undefined;
    const timer = setTimeout(() => void loadPreferences().then(() => updater.wake()), STARTUP_CHECK_DELAY_MS);
    return () => clearTimeout(timer);
  }, [enabled, autoUpdate, updater]);

  const value = useMemo<UpdateContextValue | null>(
    () => (enabled ? { ...view, installable: installer !== null, select: () => void updater.select() } : null),
    [enabled, view, installer, updater],
  );
  return <UpdateContext.Provider value={value}>{children}</UpdateContext.Provider>;
}

export const useUpdate = (): UpdateContextValue | null => useContext(UpdateContext);
