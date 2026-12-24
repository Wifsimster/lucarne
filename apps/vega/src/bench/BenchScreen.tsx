import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Animated, Image, StyleSheet, Text, View} from 'react-native';
import {
  card,
  colors,
  focus,
  gradientStyle,
  layout,
  radius,
  space,
  textStyle,
  usePlex,
  ux,
} from '@lucarne/shared-ui';
import AccueilScene from './AccueilScene';
import GrilleScene from './GrilleScene';
import {logBench} from './log';
import {blurredUri, redact, watchImage, type Emit} from './watch';
import {SELECTED_SCENE} from './selection';
import {
  ACCUEIL_HOLD_CYCLE,
  CARDS,
  CROSSFADE_EVERY_MS,
  CROSSFADE_MS,
  FOCUS_MS,
  scenesFor,
  SETTLE_MS,
  STEP_MS,
  totalMs,
  type Scene,
  type SceneId,
} from './plan';

const CARD_IMAGES = [
  require('./assets/card1.png'),
  require('./assets/card2.png'),
  require('./assets/card3.png'),
  require('./assets/card4.png'),
  require('./assets/card5.png'),
  require('./assets/card6.png'),
];
const BACKDROP_A = require('./assets/backdrop-a.png');
const BACKDROP_B = require('./assets/backdrop-b.png');
const BLUR_SOURCE = require('./assets/blur-source.png');
const SHADOW_PNG = require('./assets/shadow-card.png');

const SHADOW_MARGIN = focus.shadow.blur * 2;
const SHADOW_WIDTH = card.landscape.width + SHADOW_MARGIN * 2;
const SHADOW_HEIGHT = card.landscape.height + SHADOW_MARGIN * 2;
const ROW_TOP = 400;
const PANEL_HEIGHT = 360;
const PLEX_BLUR = 12;
const PLEX_LOOKUP_MS = 6000;
const BLUR_RADIUS = 12;

const SCENES = scenesFor(SELECTED_SCENE);

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

type ShadowKind = 'none' | 'live' | 'png';

function BenchCard({
  source,
  focused,
  shadow,
}: {
  source: number;
  focused: boolean;
  shadow: ShadowKind;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.timing(scale, {
      toValue: focused ? focus.scale : 1,
      duration: FOCUS_MS,
      useNativeDriver: true,
    }).start();
  }, [focused, scale]);
  const sheen = scale.interpolate({
    inputRange: [1, focus.scale],
    outputRange: [0, 1],
  });
  return (
    <Animated.View
      style={[
        styles.card,
        {transform: [{scale}], zIndex: focused ? 1 : 0},
        focused && shadow === 'live' ? styles.liveShadow : null,
      ]}>
      {shadow === 'png' && (
        <Animated.Image
          source={SHADOW_PNG}
          style={[styles.pngShadow, {opacity: sheen}]}
          resizeMode="stretch"
        />
      )}
      <Image source={source} style={styles.cardImage} resizeMode="cover" />
    </Animated.View>
  );
}

function Row({shadow}: {shadow: ShadowKind}) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const handle = setInterval(
      () => setIndex((value) => (value + 1) % CARDS),
      STEP_MS,
    );
    return () => clearInterval(handle);
  }, []);
  return (
    <View style={styles.row}>
      {CARD_IMAGES.slice(0, CARDS).map((source, position) => (
        <BenchCard
          key={position}
          source={source}
          focused={position === index}
          shadow={shadow}
        />
      ))}
    </View>
  );
}

function Backdrop() {
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let showB = false;
    const handle = setInterval(() => {
      showB = !showB;
      Animated.timing(fade, {
        toValue: showB ? 1 : 0,
        duration: CROSSFADE_MS,
        useNativeDriver: true,
      }).start();
    }, CROSSFADE_EVERY_MS);
    return () => clearInterval(handle);
  }, [fade]);
  return (
    <View style={StyleSheet.absoluteFill}>
      <Image
        source={BACKDROP_A}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
      />
      <Animated.Image
        source={BACKDROP_B}
        style={[StyleSheet.absoluteFill, {opacity: fade}]}
        resizeMode="cover"
      />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, gradientStyle('heroSide')]}
      />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, gradientStyle('heroBottom')]}
      />
    </View>
  );
}

function Pulse() {
  const phase = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(phase, {
        toValue: 1,
        duration: STEP_MS,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [phase]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.pulse, {opacity: phase}]}
    />
  );
}

function Material({
  source,
  blurRadius,
  note,
  onLoad,
  onError,
}: {
  source: unknown;
  blurRadius?: number;
  note: string;
  onLoad?: () => void;
  onError?: (error?: unknown) => void;
}) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Image
        source={BACKDROP_A}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
      />
      <View style={styles.panel}>
        {source ? (
          <Image
            source={source as number}
            blurRadius={blurRadius}
            onLoad={onLoad}
            onError={(event) =>
              onError?.(
                (event as {nativeEvent?: {error?: unknown}}).nativeEvent?.error,
              )
            }
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
          />
        ) : null}
        <View style={[StyleSheet.absoluteFill, styles.tint]} />
        <Text style={styles.panelText}>{note}</Text>
      </View>
      <Pulse />
    </View>
  );
}

interface SceneViewProps {
  id: SceneId;
  plexUri: string | null;
  emit: Emit;
}

function PlexMaterial({uri, emit}: {uri: string | null; emit: Emit}) {
  const watch = useRef<ReturnType<typeof watchImage> | null>(null);
  useEffect(() => {
    if (!uri) return undefined;
    const current = watchImage('material-plex-blur', emit, uri);
    watch.current = current;
    return () => {
      current.cancel();
      watch.current = null;
    };
  }, [uri, emit]);
  return (
    <Material
      source={uri ? {uri} : null}
      onLoad={() => watch.current?.onLoad()}
      onError={(error) => watch.current?.onError(error)}
      note={
        uri
          ? 'Image 320 × 180 floutée par Plex'
          : 'Pas de session Plex : mesure sautée'
      }
    />
  );
}

function SceneView({id, plexUri, emit}: SceneViewProps) {
  switch (id) {
    case 'row-plain':
      return <Row shadow="none" />;
    case 'row-shadow-live':
      return <Row shadow="live" />;
    case 'row-shadow-png':
      return <Row shadow="png" />;
    case 'backdrop':
      return <Backdrop />;
    case 'material-blur-radius':
      return (
        <Material
          source={BLUR_SOURCE}
          blurRadius={BLUR_RADIUS}
          note="Image 320 × 180 agrandie, blurRadius"
        />
      );
    case 'material-plex-blur':
      return <PlexMaterial uri={plexUri} emit={emit} />;
    case 'accueil':
      return <AccueilScene emit={emit} />;
    case 'accueil-hold':
      return (
        <AccueilScene
          emit={emit}
          steps={ACCUEIL_HOLD_CYCLE}
          label="accueil-hold"
        />
      );
    case 'grille-hold':
      return <GrilleScene emit={emit} />;
  }
}

export default function BenchScreen() {
  const {status, api, session} = usePlex();
  const [current, setCurrent] = useState<Scene | null>(null);
  const [plexUri, setPlexUri] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const started = useRef(false);
  const [emit, setEmit] = useState<Emit>(() => logBench);
  const plexRef = useRef({api, session});
  plexRef.current = {api, session};

  useEffect(() => {
    if (started.current || status === 'loading') return undefined;
    started.current = true;
    let cancelled = false;
    const run = Date.now().toString(36);
    const emit: Emit = (record) => logBench({...record, run});
    setEmit(() => emit);

    const lookup = async (): Promise<string | null> => {
      const {api: server, session: plex} = plexRef.current;
      if (!server || !plex) return null;
      try {
        const items = await Promise.race([
          server.recentlyAdded(),
          sleep(PLEX_LOOKUP_MS).then(() => []),
        ]);
        const art = items.find((item) => item.art)?.art;
        if (!art) return null;
        return blurredUri(server.target, art, 320, 180, PLEX_BLUR);
      } catch (error) {
        emit({kind: 'error', reason: 'lookup', detail: redact(error)});
        return null;
      }
    };

    const main = async () => {
      const uri = await lookup();
      if (cancelled) return;
      setPlexUri(uri);
      emit({
        kind: 'start',
        scenes: SCENES.map((scene) => scene.id),
        totalMs: totalMs(SCENES),
        plex: uri !== null,
      });
      await sleep(SETTLE_MS);
      for (const scene of SCENES) {
        if (cancelled) return;
        if (scene.id === 'material-plex-blur' && !uri) {
          emit({kind: 'scene', id: scene.id, skipped: 'no-session'});
          continue;
        }
        setCurrent(scene);
        emit({kind: 'scene-start', id: scene.id, durationMs: scene.durationMs});
        await sleep(scene.durationMs);
        emit({kind: 'scene-end', id: scene.id});
      }
      setCurrent(null);
      setDone(true);
      emit({kind: 'end'});
    };
    main().catch((error) =>
      emit({kind: 'error', reason: 'main', detail: redact(error)}),
    );
    return () => {
      cancelled = true;
    };
  }, [status]);

  const content = useMemo(
    () =>
      current ? (
        <SceneView id={current.id} plexUri={plexUri} emit={emit} />
      ) : null,
    [current, plexUri, emit],
  );

  return (
    <View style={styles.screen} testID="bench-screen">
      {content}
      <View style={styles.caption} pointerEvents="none">
        <Text style={styles.title}>
          {current
            ? current.title
            : done
              ? 'Mesure terminée'
              : 'Mesure en cours'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  row: {
    position: 'absolute',
    top: ux(ROW_TOP),
    left: ux(layout.content.x),
    flexDirection: 'row',
  },
  card: {
    width: ux(card.landscape.width),
    height: ux(card.landscape.height),
    marginRight: ux(card.landscape.gap),
    borderRadius: ux(card.radius),
    backgroundColor: colors.surface,
  },
  cardImage: {
    width: '100%',
    height: '100%',
    borderRadius: ux(card.radius),
  },
  liveShadow: {
    shadowColor: focus.shadow.color,
    shadowOpacity: 1,
    shadowOffset: {width: 0, height: ux(focus.shadow.offsetY)},
    shadowRadius: ux(focus.shadow.blur),
  },
  pngShadow: {
    position: 'absolute',
    top: -ux(SHADOW_MARGIN),
    left: -ux(SHADOW_MARGIN),
    width: ux(SHADOW_WIDTH),
    height: ux(SHADOW_HEIGHT),
  },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: ux(PANEL_HEIGHT),
    padding: ux(space.xl),
    borderTopLeftRadius: ux(radius.lg),
    borderTopRightRadius: ux(radius.lg),
    overflow: 'hidden',
  },
  pulse: {
    position: 'absolute',
    top: ux(space.xl),
    right: ux(space.xl),
    width: ux(space.md),
    height: ux(space.md),
    borderRadius: ux(space.md),
    backgroundColor: colors.text,
  },
  tint: {
    backgroundColor: colors.material,
  },
  panelText: {
    ...textStyle('body'),
    color: colors.text,
  },
  caption: {
    position: 'absolute',
    top: ux(space.xl),
    left: ux(layout.content.x),
  },
  title: {
    ...textStyle('title'),
    color: colors.text,
  },
});
