import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DefaultFocus, SpatialNavigationRoot, SpatialNavigationView } from 'react-tv-space-navigation';
import type { PlexServer } from '@lucarne/plex';
import FocusablePressable from '../components/FocusablePressable';
import Logo from '../components/Logo';
import QrCode from '../components/QrCode';
import { copy } from '../copy';
import type { ConnexionState } from '../plex/useConnexion';
import { usePlex } from '../plex/PlexProvider';
import { useConnexion } from '../plex/useConnexion';
import { colors, layout, space, textStyle, ux } from '../theme';

export const LINK_URL = 'https://plex.tv/link';

const TEXT_COLUMNS = 6;
const textWidth = TEXT_COLUMNS * layout.grid.column + (TEXT_COLUMNS - 1) * layout.grid.gutter;

interface ConnexionViewProps {
  state: ConnexionState;
  onCancel: () => void;
  onChoose: (server: PlexServer) => void;
  onRetry: () => void;
  onChangeServer: () => void;
}

function Message({ title, body }: { title: string; body?: string }) {
  return (
    <>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {body ? <Text style={styles.text}>{body}</Text> : null}
    </>
  );
}

function Body({ state, onCancel, onChoose, onRetry, onChangeServer }: ConnexionViewProps) {
  switch (state.kind) {
    case 'code':
      return (
        <View style={styles.codeRow}>
          <View style={styles.codeColumn}>
            <Message title={copy.connexion.title} body={copy.connexion.instruction} />
            <Text style={styles.code} accessibilityLabel={state.code.split('').join(' ')} testID="connexion-code">
              {state.code}
            </Text>
            <Text style={styles.text}>{copy.connexion.help}</Text>
            <DefaultFocus>
              <FocusablePressable text={copy.connexion.cancel} onSelect={onCancel} testID="connexion-cancel" />
            </DefaultFocus>
          </View>
          <QrCode value={LINK_URL} label={copy.connexion.qr} />
        </View>
      );
    case 'searching':
      return (
        <View style={styles.column}>
          <Message title={copy.connexion.searching} />
          <DefaultFocus>
            <FocusablePressable text={copy.connexion.cancel} onSelect={onCancel} testID="connexion-cancel" />
          </DefaultFocus>
        </View>
      );
    case 'choice':
      return (
        <View style={styles.column}>
          <Message title={copy.connexion.choose} />
          <SpatialNavigationView direction="vertical" style={styles.list}>
            {state.servers.map((server, index) => {
              const button = (
                <FocusablePressable
                  key={server.id}
                  text={server.name}
                  accessibilityLabel={`${server.name}, ${server.owned ? copy.connexion.owned : copy.connexion.shared}`}
                  onSelect={() => onChoose(server)}
                  testID={`connexion-server-${server.id}`}
                />
              );
              return index === 0 ? <DefaultFocus key={server.id}>{button}</DefaultFocus> : button;
            })}
          </SpatialNavigationView>
        </View>
      );
    case 'failed': {
      const message =
        state.reason === 'server'
          ? copy.connexion.serverDown
          : state.reason === 'noServer'
            ? copy.connexion.noServer
            : copy.connexion.network;
      return (
        <View style={styles.column}>
          <Message title={message.title} body={message.body} />
          <SpatialNavigationView direction="horizontal" style={styles.actions}>
            <DefaultFocus>
              <FocusablePressable text={copy.connexion.retry} onSelect={onRetry} testID="connexion-retry" />
            </DefaultFocus>
            {state.canChange ? (
              <FocusablePressable
                text={copy.connexion.changeServer}
                onSelect={onChangeServer}
                testID="connexion-change"
              />
            ) : null}
            <FocusablePressable text={copy.connexion.cancel} onSelect={onCancel} testID="connexion-cancel" />
          </SpatialNavigationView>
        </View>
      );
    }
  }
}

export function ConnexionView(props: ConnexionViewProps) {
  return (
    <SpatialNavigationRoot key={props.state.kind}>
      <View style={styles.screen} testID="connexion-screen">
        <View style={styles.header}>
          <Logo />
        </View>
        <View style={styles.body}>
          <Body {...props} />
        </View>
      </View>
    </SpatialNavigationRoot>
  );
}

interface ConnexionScreenProps {
  navigation?: { goBack: () => void };
}

export default function ConnexionScreen({ navigation }: ConnexionScreenProps = {}) {
  const { client, signIn } = usePlex();
  const connexion = useConnexion(client, (session) => void signIn(session));
  return (
    <ConnexionView
      state={connexion.state}
      onCancel={() => navigation?.goBack()}
      onChoose={connexion.choose}
      onRetry={connexion.retry}
      onChangeServer={connexion.changeServer}
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: ux(layout.content.x),
    paddingVertical: ux(layout.content.y),
  },
  header: {
    height: ux(space.xxl + space.xl),
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    justifyContent: 'center',
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  codeColumn: {
    maxWidth: ux(textWidth),
    alignItems: 'flex-start',
    gap: ux(space.lg),
  },
  column: {
    maxWidth: ux(textWidth),
    alignItems: 'flex-start',
    gap: ux(space.lg),
  },
  list: {
    alignItems: 'flex-start',
    gap: ux(space.md),
  },
  actions: {
    alignItems: 'flex-start',
    gap: ux(space.md),
  },
  title: {
    ...textStyle('title'),
    color: colors.text,
  },
  text: {
    ...textStyle('body'),
    color: colors.textMuted,
  },
  code: {
    ...textStyle('code'),
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
});
