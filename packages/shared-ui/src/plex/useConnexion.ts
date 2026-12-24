import { useCallback, useEffect, useRef, useState } from 'react';
import {
  PinAbortedError,
  PinExpiredError,
  PlexHttpError,
  rankConnections,
  waitForToken,
  type PlexClient,
  type PlexServer,
  type PlexSession,
} from '@lucarne/plex';

export type ConnexionFailure = 'network' | 'noServer' | 'server';

export type ConnexionState =
  | { kind: 'code'; code: string }
  | { kind: 'searching' }
  | { kind: 'choice'; servers: PlexServer[] }
  | { kind: 'failed'; reason: ConnexionFailure; canChange: boolean };

export interface ConnexionActions {
  state: ConnexionState;
  choose: (server: PlexServer) => void;
  retry: () => void;
  changeServer: () => void;
}

export function useConnexion(client: PlexClient | null, onLinked: (session: PlexSession) => void): ConnexionActions {
  const [state, setState] = useState<ConnexionState>({ kind: 'searching' });
  const [attempt, setAttempt] = useState(0);
  const token = useRef<string | null>(null);
  const servers = useRef<PlexServer[]>([]);
  const selected = useRef<PlexServer | null>(null);
  const alive = useRef(true);
  const linked = useRef(onLinked);
  linked.current = onLinked;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const connectTo = useCallback(
    async (server: PlexServer) => {
      if (!client || !token.current) return;
      selected.current = server;
      setState({ kind: 'searching' });
      try {
        const choice = await client.choose(server, token.current);
        if (!alive.current) return;
        if (!choice) {
          setState({ kind: 'failed', reason: 'server', canChange: servers.current.length > 1 });
          return;
        }
        linked.current({
          token: token.current,
          server: {
            id: server.id,
            name: server.name,
            uri: choice.connection.uri,
            accessToken: server.accessToken ?? token.current,
            connection: choice.kind,
          },
        });
      } catch {
        if (alive.current) setState({ kind: 'failed', reason: 'server', canChange: servers.current.length > 1 });
      }
    },
    [client],
  );

  const findServers = useCallback(async () => {
    if (!client || !token.current) return;
    setState({ kind: 'searching' });
    try {
      const all = await client.servers(token.current);
      if (!alive.current) return;
      servers.current = all.filter((server) => rankConnections(server.connections).length > 0);
      if (servers.current.length === 0) {
        setState({ kind: 'failed', reason: 'noServer', canChange: false });
      } else if (servers.current.length === 1) {
        await connectTo(servers.current[0]);
      } else {
        setState({ kind: 'choice', servers: servers.current });
      }
    } catch (error) {
      if (!alive.current) return;
      const unauthorized = error instanceof PlexHttpError && error.isUnauthorized;
      if (unauthorized) token.current = null;
      setState({ kind: 'failed', reason: 'network', canChange: false });
    }
  }, [client, connectTo]);

  useEffect(() => {
    if (!client) return undefined;
    const controller = new AbortController();
    token.current = null;
    (async () => {
      setState({ kind: 'searching' });
      while (!controller.signal.aborted) {
        try {
          const pin = await client.createPin();
          if (controller.signal.aborted) return;
          setState({ kind: 'code', code: pin.code });
          token.current = await waitForToken(client, pin, { signal: controller.signal });
          await findServers();
          return;
        } catch (error) {
          if (error instanceof PinAbortedError || controller.signal.aborted) return;
          if (!(error instanceof PinExpiredError)) {
            setState({ kind: 'failed', reason: 'network', canChange: false });
            return;
          }
        }
      }
    })();
    return () => controller.abort();
  }, [client, attempt, findServers]);

  const choose = useCallback((server: PlexServer) => void connectTo(server), [connectTo]);

  const retry = useCallback(() => {
    if (token.current && selected.current && servers.current.length > 0) {
      void connectTo(selected.current);
    } else if (token.current) {
      void findServers();
    } else {
      setAttempt((value) => value + 1);
    }
  }, [connectTo, findServers]);

  const changeServer = useCallback(() => {
    setState({ kind: 'choice', servers: servers.current });
  }, []);

  return { state, choose, retry, changeServer };
}
