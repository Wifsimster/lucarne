import type { Installer } from './installer';

export type { Installer, InstallOutcome } from './installer';

interface ExpoGlobal {
  expo?: { modules?: Record<string, unknown> };
}

export const installer: Installer | null =
  ((globalThis as ExpoGlobal).expo?.modules?.LucarneUpdater as Installer | undefined) ?? null;
