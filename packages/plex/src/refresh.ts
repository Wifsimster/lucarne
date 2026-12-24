import { PlexHttpError } from './errors.ts';
import type { PlexClient } from './client.ts';
import type { PlexSession } from './types.ts';

export type RefreshResult =
  | { kind: 'ok'; session: PlexSession; changed: boolean }
  | { kind: 'unreachable'; session: PlexSession }
  | { kind: 'unauthorized' };

export async function refreshSession(
  client: PlexClient,
  session: PlexSession,
  signal?: AbortSignal,
): Promise<RefreshResult> {
  if (await client.probe(session.server.uri, session.server.accessToken, signal)) {
    return { kind: 'ok', session, changed: false };
  }
  try {
    const servers = await client.servers(session.token, signal);
    const server = servers.find((candidate) => candidate.id === session.server.id);
    if (!server || signal?.aborted) return { kind: 'unreachable', session };
    const choice = await client.choose(server, session.token, signal);
    if (!choice) return { kind: 'unreachable', session };
    const { connection } = choice;
    const accessToken = server.accessToken ?? session.token;
    const next: PlexSession = {
      ...session,
      server: { ...session.server, uri: connection.uri, accessToken, connection: choice.kind },
    };
    const changed =
      next.server.uri !== session.server.uri ||
      accessToken !== session.server.accessToken ||
      choice.kind !== session.server.connection;
    return { kind: 'ok', session: next, changed };
  } catch (error) {
    if (error instanceof PlexHttpError && error.isUnauthorized) return { kind: 'unauthorized' };
    return { kind: 'unreachable', session };
  }
}

export async function upgradeConnection(
  client: PlexClient,
  session: PlexSession,
  signal?: AbortSignal,
): Promise<PlexSession | null> {
  if (session.server.connection === 'local') return null;
  try {
    const servers = await client.servers(session.token, signal);
    const server = servers.find((candidate) => candidate.id === session.server.id);
    if (!server || signal?.aborted) return null;
    const choice = await client.choose(server, session.token, signal);
    if (!choice || signal?.aborted) return null;
    const accessToken = server.accessToken ?? session.token;
    const { uri } = choice.connection;
    if (uri === session.server.uri && choice.kind === session.server.connection) return null;
    return { ...session, server: { ...session.server, uri, accessToken, connection: choice.kind } };
  } catch {
    return null;
  }
}
