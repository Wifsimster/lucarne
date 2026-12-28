import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearSession,
  createPlexClient,
  createPlexServerApi,
  loadClientId,
  loadSession,
  refreshSession,
  saveSession,
  upgradeConnection,
  type FetchLike,
  type KeyValueStorage,
  type PlexClient,
  type PlexDevice,
  type PlexServerApi,
  type PlexSession,
  type RefreshResult,
} from '@lucarne/plex';
import { createBadgeLoader, type BadgeLoader } from './badgeLoader';
import { defaultDevice } from './device';
import { resetKnownItems } from './knownItems';
import { isPlaybackActive } from './playbackActivity';
import { RECENT_SEARCHES_KEY } from './recentSearches';
import { clearSeriesTracks } from './seriesTracks';
import { storage as defaultStorage } from './storage';
import { resetWatchMarks, withStamps } from './watchMarks';
import { loadPlaybackCaps } from '../utils/playbackCaps';

export type PlexStatus = 'loading' | 'out' | 'in';

export const STARTUP_TIMEOUT_MS = 8000;

export interface PlexContextValue {
  status: PlexStatus;
  session: PlexSession | null;
  client: PlexClient | null;
  api: PlexServerApi | null;
  badges: BadgeLoader | null;
  reachable: boolean;
  signIn: (session: PlexSession) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

export const PlexContext = createContext<PlexContextValue | null>(null);

const defaultFetch: FetchLike = (url, init) => fetch(url, init);

interface PlexProviderProps {
  children: React.ReactNode;
  storage?: KeyValueStorage;
  fetchImpl?: FetchLike;
  device?: PlexDevice;
}

export function PlexProvider({
  children,
  storage = defaultStorage,
  fetchImpl = defaultFetch,
  device,
}: PlexProviderProps) {
  const [clientId, setClientId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [session, setSession] = useState<PlexSession | null>(null);
  const [probed, setProbed] = useState(false);
  const [reachable, setReachable] = useState(true);
  const plexDevice = useMemo(() => device ?? defaultDevice(), [device]);
  const sessionRef = useRef<PlexSession | null>(null);
  sessionRef.current = session;
  const hasSession = session !== null;

  useEffect(() => {
    let active = true;
    Promise.all([loadClientId(storage), loadSession(storage)])
      .then(([id, stored]) => {
        if (!active) return;
        setClientId(id);
        setSession(stored);
        setLoaded(true);
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [storage]);

  const client = useMemo(
    () => (clientId ? createPlexClient({ fetch: fetchImpl, device: plexDevice, clientId }) : null),
    [clientId, fetchImpl, plexDevice],
  );

  const check = useCallback(
    async (current: PlexSession, signal?: AbortSignal): Promise<'ok' | 'unreachable' | 'unauthorized'> => {
      if (!client) return 'unreachable';
      const controller = new AbortController();
      const abort = () => controller.abort();
      signal?.addEventListener('abort', abort);
      const timer = setTimeout(abort, STARTUP_TIMEOUT_MS);
      try {
        const timedOut = new Promise<RefreshResult>((resolve) =>
          controller.signal.addEventListener('abort', () => resolve({ kind: 'unreachable', session: current })),
        );
        const result = await Promise.race([refreshSession(client, current, controller.signal), timedOut]);
        if (result.kind === 'unauthorized') return 'unauthorized';
        if (result.kind === 'ok' && result.changed) {
          await saveSession(storage, result.session);
          if (!signal?.aborted) setSession(result.session);
        }
        return result.kind;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
      }
    },
    [client, storage],
  );

  useEffect(() => {
    const current = sessionRef.current;
    if (!loaded || !client || !hasSession || !current || probed) return undefined;
    const controller = new AbortController();
    check(current, controller.signal)
      .then(async (outcome) => {
        if (controller.signal.aborted) return;
        if (outcome === 'unauthorized') {
          await clearSession(storage);
          setSession(null);
        }
        setReachable(outcome === 'ok');
        setProbed(true);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setReachable(false);
        setProbed(true);
      });
    return () => controller.abort();
  }, [loaded, client, hasSession, probed, check, storage]);

  useEffect(() => {
    if (!probed || !reachable || !hasSession) return;
    void loadPlaybackCaps().catch(() => undefined);
  }, [probed, reachable, hasSession]);

  useEffect(() => {
    const current = sessionRef.current;
    if (!probed || !reachable || !client || !current || current.server.connection === 'local') return undefined;
    const controller = new AbortController();
    upgradeConnection(client, current, controller.signal)
      .then(async (next) => {
        if (!next || controller.signal.aborted || sessionRef.current?.server.id !== current.server.id) return;
        await saveSession(storage, next);
        if (isPlaybackActive()) return;
        if (controller.signal.aborted || sessionRef.current?.server.id !== current.server.id) return;
        setSession(next);
      })
      .catch(() => undefined);
    return () => {
      controller.abort();
    };
  }, [probed, reachable, client, storage]);

  const signIn = useCallback(
    async (next: PlexSession) => {
      await saveSession(storage, next);
      setSession(next);
      setReachable(true);
      setProbed(true);
    },
    [storage],
  );

  const signOut = useCallback(async () => {
    await clearSession(storage);
    await storage.removeItem(RECENT_SEARCHES_KEY).catch(() => undefined);
    await clearSeriesTracks(storage);
    resetWatchMarks();
    resetKnownItems();
    setSession(null);
    setProbed(false);
    setReachable(true);
  }, [storage]);

  const refresh = useCallback(async () => {
    const current = sessionRef.current;
    if (!current) return;
    try {
      const outcome = await check(current);
      if (outcome === 'unauthorized') {
        await clearSession(storage);
        setSession(null);
        setProbed(false);
        return;
      }
      setReachable(outcome === 'ok');
    } catch {
      setReachable(false);
    }
  }, [check, storage]);

  const api = useMemo(
    () =>
      clientId && session
        ? withStamps(
            createPlexServerApi({
              fetch: fetchImpl,
              device: plexDevice,
              clientId,
              target: {
                uri: session.server.uri,
                token: session.server.accessToken,
                connection: session.server.connection,
              },
            }),
          )
        : null,
    [clientId, session, fetchImpl, plexDevice],
  );

  const badges = useMemo(() => (api ? createBadgeLoader(api) : null), [api]);

  const value = useMemo<PlexContextValue>(() => {
    const status: PlexStatus = !loaded || (session && !probed) ? 'loading' : session ? 'in' : 'out';
    return { status, session, client, api, badges, reachable, signIn, signOut, refresh };
  }, [loaded, session, probed, client, api, badges, reachable, signIn, signOut, refresh]);

  return <PlexContext.Provider value={value}>{children}</PlexContext.Provider>;
}

export function usePlex(): PlexContextValue {
  const value = useContext(PlexContext);
  if (!value) throw new Error('usePlex doit être utilisé sous PlexProvider');
  return value;
}
