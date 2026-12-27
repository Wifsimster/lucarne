import type { FetchLike } from '@lucarne/plex';
import type { Installer } from './installer';
import { fetchLatestRelease, isNewer, type Release } from './release';

export const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'current'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'permission'
  | 'installing'
  | 'failed';

export interface UpdateView {
  status: UpdateStatus;
  latest: string | null;
}

interface UpdaterOptions {
  installed: string;
  fetchImpl: FetchLike;
  installer: Installer | null;
  onChange: (view: UpdateView) => void;
  automatic: () => boolean;
  playing: () => boolean;
  now?: () => number;
}

export interface Updater {
  wake: () => Promise<void>;
  leave: () => Promise<void>;
  select: () => Promise<void>;
  view: () => UpdateView;
}

const BUSY: readonly UpdateStatus[] = ['checking', 'downloading', 'installing'];

export function createUpdater({
  installed,
  fetchImpl,
  installer,
  onChange,
  automatic,
  playing,
  now = Date.now,
}: UpdaterOptions): Updater {
  let current: UpdateView = { status: 'idle', latest: null };
  let release: Release | null = null;
  let checkedAt: number | null = null;

  const publish = (status: UpdateStatus, latest = current.latest): void => {
    current = { status, latest };
    onChange(current);
  };

  const check = async (): Promise<void> => {
    publish('checking');
    try {
      release = await fetchLatestRelease(fetchImpl);
    } catch {
      publish('failed');
      return;
    }
    checkedAt = now();
    const usable = isNewer(release.version, installed) && (installer === null || release.apk !== null);
    if (usable) {
      publish('available', release.version);
      return;
    }
    publish('current', null);
    await installer?.discard().catch(() => undefined);
  };

  const download = async (): Promise<void> => {
    if (!installer || !release?.apk) return;
    publish('downloading');
    try {
      await installer.download(release.apk.url, release.apk.sha256);
      publish('ready');
    } catch {
      publish('failed');
    }
  };

  const install = async (interactive: boolean): Promise<void> => {
    if (!installer) return;
    if (!installer.canInstall()) {
      if (!interactive) return;
      publish('permission');
      installer.askPermission();
      return;
    }
    publish('installing');
    try {
      const outcome = await installer.install(interactive);
      publish(outcome === 'installed' ? 'current' : 'ready');
    } catch {
      publish(interactive ? 'failed' : 'ready');
    }
  };

  return {
    view: () => current,
    wake: async () => {
      if (BUSY.includes(current.status)) return;
      if (current.status === 'permission') publish('ready');
      if (!automatic() || playing()) return;
      const due = checkedAt === null || now() - checkedAt >= CHECK_INTERVAL_MS;
      if (due && current.status !== 'ready') await check();
      if (current.status === 'available' && automatic() && !playing()) await download();
    },
    leave: async () => {
      if (current.status === 'ready' && automatic() && !playing()) await install(false);
    },
    select: async () => {
      if (BUSY.includes(current.status)) return;
      if (current.status === 'ready' || current.status === 'permission') {
        await install(true);
        return;
      }
      if (current.status !== 'available') {
        await check();
        return;
      }
      await download();
      if ((current as UpdateView).status === 'ready') await install(true);
    },
  };
}
