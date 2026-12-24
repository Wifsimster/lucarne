import type { PlexConnection, PlexPin, PlexResource, PlexServer } from './types.ts';

type Dict = Record<string, unknown>;

const isDict = (value: unknown): value is Dict => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);
const flag = (value: unknown): boolean => value === true;
const count = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const optionalText = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);

export function parsePin(raw: unknown): PlexPin {
  if (!isDict(raw) || typeof raw.id !== 'number' || typeof raw.code !== 'string') {
    throw new Error('Réponse PIN inattendue');
  }
  return {
    id: raw.id,
    code: raw.code,
    authToken: optionalText(raw.authToken),
    expiresIn: count(raw.expiresIn),
  };
}

function parseConnection(raw: unknown): PlexConnection | null {
  if (!isDict(raw) || typeof raw.uri !== 'string') return null;
  return {
    protocol: text(raw.protocol),
    address: text(raw.address),
    port: count(raw.port),
    uri: raw.uri,
    local: flag(raw.local),
    relay: flag(raw.relay),
  };
}

function parseResource(raw: unknown): PlexResource | null {
  if (!isDict(raw) || typeof raw.name !== 'string' || typeof raw.clientIdentifier !== 'string') return null;
  const connections = Array.isArray(raw.connections) ? raw.connections : [];
  return {
    name: raw.name,
    clientIdentifier: raw.clientIdentifier,
    provides: text(raw.provides),
    owned: flag(raw.owned),
    accessToken: optionalText(raw.accessToken),
    connections: connections.map(parseConnection).filter((c): c is PlexConnection => c !== null),
  };
}

export function parseResources(raw: unknown): PlexResource[] {
  if (!Array.isArray(raw)) throw new Error('Réponse des ressources inattendue');
  return raw.map(parseResource).filter((r): r is PlexResource => r !== null);
}

export const isServer = (resource: PlexResource): boolean =>
  resource.provides.split(',').some((part) => part.trim() === 'server');

export function serversOf(resources: PlexResource[]): PlexServer[] {
  return resources.filter(isServer).map((resource) => ({
    id: resource.clientIdentifier,
    name: resource.name,
    owned: resource.owned,
    accessToken: resource.accessToken,
    connections: resource.connections,
  }));
}
