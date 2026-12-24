import {act, render} from '@testing-library/react-native';
import React from 'react';
import {Text} from 'react-native';
import {PlexProvider, usePlex} from '@lucarne/shared-ui/src/plex/PlexProvider';
import {
  isPlaybackActive,
  resetPlaybackActivity,
  setPlaybackActive,
} from '@lucarne/shared-ui/src/plex/playbackActivity';

const mockUpgrade = jest.fn();
jest.mock('@lucarne/plex', () => ({
  ...jest.requireActual('@lucarne/plex'),
  refreshSession: jest.fn(async (_c: unknown, session: unknown) => ({
    kind: 'ok',
    session,
    changed: false,
  })),
  upgradeConnection: (...args: unknown[]) => mockUpgrade(...args),
}));

const relay = {
  token: 'a',
  server: {
    id: 's',
    name: 'NAS',
    uri: 'https://relay:1',
    accessToken: 't',
    connection: 'relay',
  },
};
const local = {
  ...relay,
  server: {...relay.server, uri: 'https://local:2', connection: 'local'},
};

const memory = () => {
  const data = new Map<string, string>([
    ['lucarne.plex.session', JSON.stringify(relay)],
  ]);
  return {
    getItem: async (key: string) => data.get(key) ?? null,
    setItem: async (key: string, value: string) => void data.set(key, value),
    removeItem: async (key: string) => void data.delete(key),
  };
};

const uri = {current: ''};
function Probe() {
  uri.current = usePlex().api?.target?.uri ?? '';
  return <Text>x</Text>;
}

const settle = async () => {
  await act(async () => {
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
  });
};

describe('upgradeConnection', () => {
  beforeEach(() => {
    mockUpgrade.mockReset();
    mockUpgrade.mockResolvedValue(local);
    resetPlaybackActivity();
  });

  it('applique la meilleure connexion tout de suite quand rien ne joue', async () => {
    render(
      <PlexProvider storage={memory()} fetchImpl={jest.fn() as never}>
        <Probe />
      </PlexProvider>,
    );
    await settle();
    expect(uri.current).toBe('https://local:2');
  });

  it('ne change pas d’api quand une lecture était active, même après son arrêt, et garde la meilleure session', async () => {
    setPlaybackActive(true);
    const storage = memory();
    render(
      <PlexProvider storage={storage} fetchImpl={jest.fn() as never}>
        <Probe />
      </PlexProvider>,
    );
    await settle();
    expect(mockUpgrade).toHaveBeenCalled();
    expect(uri.current).toBe('https://relay:1');
    act(() => setPlaybackActive(false));
    await settle();
    expect(uri.current).toBe('https://relay:1');
    expect(
      JSON.parse((await storage.getItem('lucarne.plex.session')) ?? '{}').server
        .uri,
    ).toBe('https://local:2');
  });
});

describe('activité de lecture', () => {
  beforeEach(() => resetPlaybackActivity());

  it('reste active quand le nouveau lecteur monte avant que l’ancien ne démonte', () => {
    setPlaybackActive(true);
    setPlaybackActive(true);
    setPlaybackActive(false);
    expect(isPlaybackActive()).toBe(true);
    setPlaybackActive(false);
    expect(isPlaybackActive()).toBe(false);
  });

  it('ne passe pas sous zéro', () => {
    setPlaybackActive(false);
    setPlaybackActive(true);
    expect(isPlaybackActive()).toBe(true);
  });
});
