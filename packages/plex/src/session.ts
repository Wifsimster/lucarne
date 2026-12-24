import type { KeyValueStorage, PlexSession } from './types.ts';

export const SESSION_KEY = 'lucarne.plex.session';

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

export function parseSession(raw: string | null): PlexSession | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const { token, server } = value as { token?: unknown; server?: Record<string, unknown> | null };
    if (!isText(token) || typeof server !== 'object' || server === null) return null;
    if (!isText(server.id) || !isText(server.name) || !isText(server.uri) || !isText(server.accessToken)) return null;
    const kind = server.connection;
    const connection = kind === 'local' || kind === 'remote' || kind === 'relay' ? kind : undefined;
    return {
      token,
      server: {
        id: server.id,
        name: server.name,
        uri: server.uri,
        accessToken: server.accessToken,
        ...(connection ? { connection } : {}),
      },
    };
  } catch {
    return null;
  }
}

export async function loadSession(storage: KeyValueStorage): Promise<PlexSession | null> {
  const session = parseSession(await storage.getItem(SESSION_KEY));
  if (!session) await storage.removeItem(SESSION_KEY);
  return session;
}

export async function saveSession(storage: KeyValueStorage, session: PlexSession): Promise<void> {
  await storage.setItem(SESSION_KEY, JSON.stringify(session));
}

export async function clearSession(storage: KeyValueStorage): Promise<void> {
  await storage.removeItem(SESSION_KEY);
}
