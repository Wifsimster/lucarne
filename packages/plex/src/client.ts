import { chooseConnection, type ConnectionChoice } from './connections.ts';
import { PlexHttpError } from './errors.ts';
import { parsePin, parseResources, serversOf } from './parse.ts';
import { loadReleases, PLEX_METADATA, RELEASES_CACHE_TTL_MS, type EpisodeRelease } from './releases.ts';
import type { FetchLike, PlexConnection, PlexDevice, PlexPin, PlexResource, PlexServer } from './types.ts';

export const PLEX_TV = 'https://plex.tv';
export const PROBE_TIMEOUT_MS = 4000;
export const REQUEST_TIMEOUT_MS = 10000;

export function plexHeaders(device: PlexDevice, clientId: string, token?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Plex-Product': device.product,
    'X-Plex-Version': device.version,
    'X-Plex-Client-Identifier': clientId,
    'X-Plex-Platform': device.platform,
    'X-Plex-Platform-Version': device.platformVersion,
    'X-Plex-Device': device.device,
    'X-Plex-Device-Name': device.deviceName,
  };
  if (token) headers['X-Plex-Token'] = token;
  return headers;
}

export interface PlexClientOptions {
  fetch: FetchLike;
  device: PlexDevice;
  clientId: string;
  plexTv?: string;
  probeTimeoutMs?: number;
  requestTimeoutMs?: number;
}

export interface PlexClient {
  createPin(): Promise<PlexPin>;
  checkPin(pin: PlexPin): Promise<PlexPin>;
  resources(token: string, signal?: AbortSignal): Promise<PlexResource[]>;
  servers(token: string, signal?: AbortSignal): Promise<PlexServer[]>;
  probe(uri: string, token: string, signal?: AbortSignal): Promise<boolean>;
  connect(server: PlexServer, token: string, signal?: AbortSignal): Promise<PlexConnection | null>;
  choose(server: PlexServer, token: string, signal?: AbortSignal): Promise<ConnectionChoice | null>;
  releases(token: string, showId: string): Promise<EpisodeRelease[]>;
}

export function createPlexClient(options: PlexClientOptions): PlexClient {
  const { device, clientId, probeTimeoutMs = PROBE_TIMEOUT_MS, requestTimeoutMs = REQUEST_TIMEOUT_MS } = options;
  const plexTv = (options.plexTv ?? PLEX_TV).replace(/\/+$/, '');

  async function bounded<T>(
    request: (signal: AbortSignal) => Promise<T>,
    timeoutMs: number,
    signal?: AbortSignal,
  ): Promise<T> {
    const controller = new AbortController();
    let abort = () => {};
    const deadline = new Promise<never>((_resolve, reject) => {
      abort = () => {
        reject(new Error('Requête Plex interrompue'));
        controller.abort();
      };
    });
    const timer = setTimeout(abort, timeoutMs);
    signal?.addEventListener('abort', abort);
    if (signal?.aborted) abort();
    try {
      return await Promise.race([deadline, request(controller.signal)]);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }

  async function getJson(url: string, init: { method?: string; token?: string | null; signal?: AbortSignal }) {
    return bounded(
      async (signal) => {
        const response = await options.fetch(url, {
          method: init.method ?? 'GET',
          headers: plexHeaders(device, clientId, init.token),
          signal,
        });
        if (!response.ok) throw new PlexHttpError(response.status);
        return response.json();
      },
      requestTimeoutMs,
      init.signal,
    );
  }

  async function probe(uri: string, token: string, signal?: AbortSignal): Promise<boolean> {
    if (signal?.aborted) return false;
    try {
      return await bounded(
        async (probeSignal) => {
          const response = await options.fetch(`${uri.replace(/\/+$/, '')}/identity`, {
            headers: plexHeaders(device, clientId, token),
            signal: probeSignal,
          });
          return response.ok;
        },
        probeTimeoutMs,
        signal,
      );
    } catch {
      return false;
    }
  }

  const releasesCache = new Map<string, { value: EpisodeRelease[]; expiresAt: number }>();

  const client: PlexClient = {
    async createPin() {
      return parsePin(await getJson(`${plexTv}/api/v2/pins`, { method: 'POST' }));
    },
    async checkPin(pin) {
      const query = `code=${encodeURIComponent(pin.code)}`;
      return parsePin(await getJson(`${plexTv}/api/v2/pins/${pin.id}?${query}`, {}));
    },
    async resources(token, signal) {
      return parseResources(
        await getJson(`${plexTv}/api/v2/resources?includeHttps=1&includeRelay=1`, { token, signal }),
      );
    },
    async servers(token, signal) {
      return serversOf(await client.resources(token, signal));
    },
    probe,
    choose(server, token, signal) {
      const serverToken = server.accessToken ?? token;
      return chooseConnection(
        server.connections,
        (connection, probeSignal) => probe(connection.uri, serverToken, probeSignal),
        signal,
      );
    },
    async connect(server, token, signal) {
      return (await client.choose(server, token, signal))?.connection ?? null;
    },
    async releases(token, showId) {
      const cached = releasesCache.get(showId);
      if (cached && cached.expiresAt > Date.now()) return cached.value;
      const value = await loadReleases((path) => getJson(`${PLEX_METADATA}${path}`, { token }), showId);
      releasesCache.set(showId, { value, expiresAt: Date.now() + RELEASES_CACHE_TTL_MS });
      return value;
    },
  };
  return client;
}
