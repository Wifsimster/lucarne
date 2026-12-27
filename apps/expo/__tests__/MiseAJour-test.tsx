import React from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FetchLike } from '@lucarne/plex';
import { APP_VERSION } from '@lucarne/shared-ui/src/plex/device';
import { DOWNLOAD_PREFIX, isNewer, parseRelease, RELEASE_URL } from '@lucarne/shared-ui/src/update/release';
import type { Installer } from '@lucarne/shared-ui/src/update/installer';
import { CHECK_INTERVAL_MS, createUpdater, type UpdateView } from '@lucarne/shared-ui/src/update/updater';
import { STARTUP_CHECK_DELAY_MS, UpdateProvider, useUpdate } from '@lucarne/shared-ui/src/update/UpdateProvider';
import { resetPreferencesForTests, setPreference } from '@lucarne/shared-ui/src/settings/preferences';
import { Text } from 'react-native';

const SHA = 'a'.repeat(64);
const apk = (overrides: Record<string, unknown> = {}) => ({
  name: 'lucarne-2.0.0-androidtv.apk',
  state: 'uploaded',
  digest: `sha256:${SHA}`,
  browser_download_url: `${DOWNLOAD_PREFIX}v2.0.0/lucarne-2.0.0-androidtv.apk`,
  ...overrides,
});
const release = (assets: unknown[] = [apk()], tag = 'v99.0.0') => ({ tag_name: tag, assets });

const serving = (json: unknown, ok = true) =>
  jest.fn(async () => ({
    ok,
    status: ok ? 200 : 500,
    json: async () => json,
  })) as unknown as jest.MockedFunction<FetchLike>;

const fakeInstaller = (overrides: Partial<Installer> = {}) => ({
  canInstall: jest.fn(() => true),
  askPermission: jest.fn(),
  download: jest.fn(async () => undefined),
  install: jest.fn(async () => 'prompt' as const),
  discard: jest.fn(async () => undefined),
  ...overrides,
});

describe('version publiée', () => {
  it('compare les numéros, pas les chaînes', () => {
    expect(isNewer('1.10.0', '1.9.9')).toBe(true);
    expect(isNewer('2.0.0', '1.99.99')).toBe(true);
    expect(isNewer('1.3.0', '1.3.0')).toBe(false);
    expect(isNewer('1.2.9', '1.3.0')).toBe(false);
    expect(isNewer('demain', '1.3.0')).toBe(false);
  });

  it('lit la version et le paquet Android', () => {
    expect(parseRelease(release([apk()], 'v2.0.0'))).toEqual({
      version: '2.0.0',
      apk: { url: `${DOWNLOAD_PREFIX}v2.0.0/lucarne-2.0.0-androidtv.apk`, sha256: SHA },
    });
  });

  it.each([
    ['sans empreinte', { digest: null }],
    ['venu d’ailleurs', { browser_download_url: 'https://exemple.test/lucarne.apk' }],
    ['encore en envoi', { state: 'starter' }],
    ['qui n’est pas un APK', { name: 'source.zip' }],
  ])('écarte un paquet %s', (_nom, overrides) => {
    expect(parseRelease(release([apk(overrides)]))?.apk).toBeNull();
  });

  it('refuse une réponse illisible', () => {
    expect(parseRelease(null)).toBeNull();
    expect(parseRelease({ tag_name: 'nightly' })).toBeNull();
  });
});

describe('mise à jour', () => {
  const setup = (options: Partial<Parameters<typeof createUpdater>[0]> = {}) => {
    const views: UpdateView[] = [];
    const installer = fakeInstaller();
    const fetchImpl = serving(release());
    const updater = createUpdater({
      installed: '1.0.0',
      fetchImpl,
      installer,
      onChange: (view) => views.push(view),
      automatic: () => true,
      playing: () => false,
      ...options,
    });
    return { updater, installer, fetchImpl, statuses: () => views.map((view) => view.status) };
  };

  it('télécharge tout seul, puis installe en silence quand l’appli passe en arrière-plan', async () => {
    const { updater, installer, statuses } = setup();
    await updater.wake();
    expect(statuses()).toEqual(['checking', 'available', 'downloading', 'ready']);
    expect(installer.download).toHaveBeenCalledWith(expect.stringContaining(DOWNLOAD_PREFIX), SHA);
    expect(installer.install).not.toHaveBeenCalled();
    await updater.leave();
    expect(installer.install).toHaveBeenCalledWith(false);
  });

  it('ne fait rien seul quand le réglage est coupé, ni pendant une lecture', async () => {
    const off = setup({ automatic: () => false });
    await off.updater.wake();
    expect(off.fetchImpl).not.toHaveBeenCalled();
    const playing = setup({ playing: () => true });
    await playing.updater.wake();
    expect(playing.fetchImpl).not.toHaveBeenCalled();
  });

  it('attend avant de vérifier à nouveau', async () => {
    let time = 0;
    const { updater, fetchImpl } = setup({ installed: '99.0.0', now: () => time });
    await updater.wake();
    await updater.wake();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    time = CHECK_INTERVAL_MS;
    await updater.wake();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('jette le paquet gardé une fois à jour', async () => {
    const { updater, installer } = setup({ installed: '99.0.0' });
    await updater.wake();
    expect(updater.view()).toEqual({ status: 'current', latest: null });
    expect(installer.discard).toHaveBeenCalledTimes(1);
  });

  it('ignore une version dont le paquet n’est pas encore publié', async () => {
    const { updater } = setup({ fetchImpl: serving(release([])) });
    await updater.wake();
    expect(updater.view().status).toBe('current');
  });

  it('à la main : vérifie, puis télécharge et installe au second appui', async () => {
    const { updater, installer } = setup({ automatic: () => false });
    await updater.select();
    expect(updater.view()).toEqual({ status: 'available', latest: '99.0.0' });
    await updater.select();
    expect(installer.install).toHaveBeenCalledWith(true);
  });

  it('demande l’autorisation seulement à la main, et repropose l’installation au retour', async () => {
    const installer = fakeInstaller({ canInstall: jest.fn(() => false) });
    const { updater } = setup({ installer });
    await updater.wake();
    await updater.leave();
    expect(installer.askPermission).not.toHaveBeenCalled();
    await updater.select();
    expect(installer.askPermission).toHaveBeenCalledTimes(1);
    expect(updater.view().status).toBe('permission');
    await updater.wake();
    expect(updater.view().status).toBe('ready');
    expect(installer.install).not.toHaveBeenCalled();
  });

  it('sans installateur (clé Fire TV), annonce la version même sans paquet Android', async () => {
    const { updater } = setup({ installer: null, fetchImpl: serving(release([])) });
    await updater.wake();
    expect(updater.view()).toEqual({ status: 'available', latest: '99.0.0' });
  });

  it.each([
    ['le réseau', { fetchImpl: serving({}, false) }],
    ['le téléchargement', { installer: fakeInstaller({ download: jest.fn(async () => Promise.reject(new Error())) }) }],
  ])('signale un échec de %s sans lever d’erreur', async (_nom, options) => {
    const { updater } = setup(options);
    await updater.wake();
    expect(updater.view().status).toBe('failed');
  });
});

describe('UpdateProvider', () => {
  const Probe = () => <Text>{useUpdate()?.status ?? 'aucune'}</Text>;
  let change: (state: AppStateStatus) => void;

  beforeEach(async () => {
    jest.useFakeTimers();
    await AsyncStorage.clear();
    resetPreferencesForTests();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
      change = listener as typeof change;
      return { remove: jest.fn() } as never;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  const show = async (enabled = true) => {
    const fetchImpl = serving(release());
    const installer = fakeInstaller();
    render(
      <UpdateProvider fetchImpl={fetchImpl} installer={installer} enabled={enabled}>
        <Probe />
      </UpdateProvider>,
    );
    await act(async () => {});
    return { fetchImpl, installer };
  };
  const elapse = () => act(async () => void (await jest.advanceTimersByTimeAsync(STARTUP_CHECK_DELAY_MS)));

  it('vérifie après le démarrage, sans identifiant dans la demande', async () => {
    const { fetchImpl, installer } = await show();
    expect(fetchImpl).not.toHaveBeenCalled();
    await elapse();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toBe(RELEASE_URL);
    expect(fetchImpl.mock.calls[0][1]?.headers).toEqual({ Accept: 'application/vnd.github+json' });
    expect(screen.getByText('ready')).toBeTruthy();
    await act(async () => change('background'));
    expect(installer.install).toHaveBeenCalledWith(false);
  });

  it('respecte le réglage coupé', async () => {
    await setPreference('autoUpdate', false);
    const { fetchImpl } = await show();
    await elapse();
    await act(async () => change('active'));
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('n’existe pas sur le web', async () => {
    const { fetchImpl } = await show(false);
    await elapse();
    expect(screen.getByText('aucune')).toBeTruthy();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('connaît la version installée', () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
