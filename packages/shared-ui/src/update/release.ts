import type { FetchLike } from '@lucarne/plex';

const REPOSITORY = 'Wifsimster/lucarne';
export const RELEASE_URL = `https://api.github.com/repos/${REPOSITORY}/releases/latest`;
export const DOWNLOAD_PREFIX = `https://github.com/${REPOSITORY}/releases/download/`;
export const RELEASE_TIMEOUT_MS = 10000;

const VERSION_RE = /^v?(\d+)\.(\d+)\.(\d+)$/;
const DIGEST_RE = /^sha256:([0-9a-f]{64})$/i;

export interface ReleasePackage {
  url: string;
  sha256: string;
}

export interface Release {
  version: string;
  apk: ReleasePackage | null;
}

const partsOf = (version: string): number[] | null => {
  const match = VERSION_RE.exec(version);
  return match ? match.slice(1).map(Number) : null;
};

export function isNewer(candidate: string, installed: string): boolean {
  const next = partsOf(candidate);
  const own = partsOf(installed);
  if (!next || !own) return false;
  const at = next.findIndex((part, index) => part !== own[index]);
  return at >= 0 && (next[at] as number) > (own[at] as number);
}

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

function apkOf(asset: unknown): ReleasePackage | null {
  const { name, browser_download_url: url, digest, state } = record(asset);
  if (typeof name !== 'string' || !name.endsWith('.apk') || state !== 'uploaded') return null;
  if (typeof url !== 'string' || !url.startsWith(DOWNLOAD_PREFIX)) return null;
  const sha256 = typeof digest === 'string' ? DIGEST_RE.exec(digest)?.[1] : undefined;
  return sha256 ? { url, sha256: sha256.toLowerCase() } : null;
}

export function parseRelease(json: unknown): Release | null {
  const { tag_name: tag, assets } = record(json);
  if (typeof tag !== 'string') return null;
  const parts = partsOf(tag);
  if (!parts) return null;
  const apk = Array.isArray(assets) ? (assets.map(apkOf).find((found) => found !== null) ?? null) : null;
  return { version: parts.join('.'), apk };
}

export async function fetchLatestRelease(fetchImpl: FetchLike): Promise<Release> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RELEASE_TIMEOUT_MS);
  try {
    const response = await fetchImpl(RELEASE_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const release = parseRelease(await response.json());
    if (!release) throw new Error('version illisible');
    return release;
  } finally {
    clearTimeout(timer);
  }
}
