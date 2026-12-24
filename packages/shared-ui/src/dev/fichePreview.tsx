import React from 'react';
import type { PlexServerApi } from '@lucarne/plex';
import { PlexContext, type PlexContextValue } from '../plex/PlexProvider';

export { default as FilmView } from '../screens/FilmDetail';
export { default as Backdrop } from '../components/Backdrop';
export { default as Material } from '../components/Material';

const noop = async (): Promise<void> => undefined;

export function PreviewPlex({ uri, children }: { uri: string; children: React.ReactNode }) {
  const value = React.useMemo<PlexContextValue>(
    () => ({
      status: 'in',
      session: null,
      client: null,
      api: { target: { uri, token: 'apercu' } } as unknown as PlexServerApi,
      badges: null,
      reachable: true,
      signIn: noop,
      signOut: noop,
      refresh: noop,
    }),
    [uri],
  );
  return <PlexContext.Provider value={value}>{children}</PlexContext.Provider>;
}
