export type InstallOutcome = 'installed' | 'prompt' | 'refused';

export interface Installer {
  canInstall(): boolean;
  askPermission(): void;
  download(url: string, sha256: string): Promise<void>;
  install(interactive: boolean): Promise<InstallOutcome>;
  discard(): Promise<void>;
}

export const installer: Installer | null = null;
