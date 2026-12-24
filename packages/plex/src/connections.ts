import type { PlexConnection } from './types.ts';

export type ConnectionKind = 'local' | 'remote' | 'relay';

export const RELAY_RETRY_DELAY_MS = 500;

export function connectionKind(connection: PlexConnection): ConnectionKind {
  if (connection.relay) return 'relay';
  return connection.local ? 'local' : 'remote';
}

const priority = (connection: PlexConnection): number => {
  const kind = connectionKind(connection);
  if (kind === 'local') return 0;
  return kind === 'remote' ? 1 : 2;
};

export function rankConnections(connections: PlexConnection[]): PlexConnection[] {
  const seen = new Set<string>();
  return connections
    .filter((connection) => connection.uri.startsWith('https://'))
    .filter((connection) => {
      if (seen.has(connection.uri)) return false;
      seen.add(connection.uri);
      return true;
    })
    .sort((a, b) => priority(a) - priority(b));
}

export type Probe = (connection: PlexConnection, signal: AbortSignal) => Promise<boolean>;

export interface ConnectionChoice {
  connection: PlexConnection;
  kind: ConnectionKind;
  latencyMs: number;
}

async function raceTier(
  tier: PlexConnection[],
  answers: Array<Promise<number | null>>,
): Promise<ConnectionChoice | null> {
  if (tier.length === 0) return null;
  return new Promise((resolve) => {
    let remaining = tier.length;
    let settled = false;
    tier.forEach((connection, index) => {
      void answers[index]?.then((latencyMs) => {
        if (settled) return;
        if (latencyMs !== null) {
          settled = true;
          resolve({ connection, kind: connectionKind(connection), latencyMs });
          return;
        }
        remaining -= 1;
        if (remaining === 0) resolve(null);
      });
    });
  });
}

async function firstAnswer(
  ranked: PlexConnection[],
  probe: Probe,
  signal: AbortSignal | undefined,
  now: () => number,
): Promise<ConnectionChoice | null> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) return null;
  signal?.addEventListener('abort', abort);
  const started = now();
  const answers = ranked.map((connection) =>
    probe(connection, controller.signal)
      .then((ok) => (ok ? now() - started : null))
      .catch(() => null),
  );
  try {
    let offset = 0;
    while (offset < ranked.length) {
      const kind = connectionKind(ranked[offset] as PlexConnection);
      let end = offset + 1;
      while (end < ranked.length && connectionKind(ranked[end] as PlexConnection) === kind) end += 1;
      const winner = await raceTier(ranked.slice(offset, end), answers.slice(offset, end));
      if (winner !== null) return winner;
      offset = end;
    }
    return null;
  } finally {
    signal?.removeEventListener('abort', abort);
    controller.abort();
  }
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export async function chooseConnection(
  connections: PlexConnection[],
  probe: Probe,
  signal?: AbortSignal,
  now: () => number = Date.now,
  retryDelayMs: number = RELAY_RETRY_DELAY_MS,
): Promise<ConnectionChoice | null> {
  const ranked = rankConnections(connections);
  const choice = await firstAnswer(ranked, probe, signal, now);
  if (choice === null || choice.kind !== 'relay') return choice;
  const direct = ranked.filter((connection) => !connection.relay);
  if (direct.length === 0 || signal?.aborted) return choice;
  await wait(retryDelayMs);
  if (signal?.aborted) return choice;
  return (await firstAnswer(direct, probe, signal, now)) ?? choice;
}

export async function selectConnection(
  connections: PlexConnection[],
  probe: Probe,
  signal?: AbortSignal,
): Promise<PlexConnection | null> {
  return (await chooseConnection(connections, probe, signal))?.connection ?? null;
}
