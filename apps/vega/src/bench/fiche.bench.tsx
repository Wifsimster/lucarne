import React, {useEffect, useState} from 'react';
import {
  Dimensions,
  PixelRatio,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import {colors, layout, space, textStyle, ux} from '@lucarne/shared-ui';
import {
  FilmView,
  Backdrop,
  Material,
  PreviewPlex,
} from '@lucarne/shared-ui/src/dev/fichePreview';
import {FICHE_ART} from './ficheArt.bench';
import {logBench} from './log';

const LAYERS = ['full', 'backdrop', 'material', 'backdrop-material'] as const;
const VARIANTS = [
  ...LAYERS.map((layer) => `local-${layer}`),
  ...LAYERS.map((layer) => `remote-${layer}`),
];
const CYCLE_MS = 20000;
const PANEL_HEIGHT = 168;
const FILM_DURATION_MS = 5880000;
const SERVER = 'http://10.0.2.2:8099';
const REMOTE_ART = '/library/metadata/1/art/1';

const round = (value: number) => Math.round(value * 100) / 100;
const box = (value: {width: number; height: number}) =>
  `${round(value.width)}x${round(value.height)}`;

function diagnostics(
  id: string,
  hook: {width: number; height: number; scale: number; fontScale: number},
  root: string,
) {
  return {
    variant: id,
    window: box(Dimensions.get('window')),
    screen: box(Dimensions.get('screen')),
    pixelRatio: PixelRatio.get(),
    fontScale: PixelRatio.getFontScale(),
    hook: `${box(hook)}@${hook.scale}`,
    ux1: ux(layout.screen.width) / layout.screen.width,
    root,
  };
}

function Variant({
  id,
  onRoot,
}: {
  id: string;
  onRoot: (event: LayoutChangeEvent) => void;
}) {
  const {width, height} = useWindowDimensions();
  const remote = id.startsWith('remote-');
  const layer = id.slice(id.indexOf('-') + 1);
  const art = remote ? REMOTE_ART : FICHE_ART;
  const body =
    layer === 'full' ? (
      <FilmView item={{...ITEM, art}} />
    ) : (
      <View style={{width, height, backgroundColor: colors.bg}}>
        {layer !== 'material' ? (
          <Backdrop path={art} onLayout={onRoot} />
        ) : null}
        {layer !== 'backdrop' ? (
          <View style={styles.dock}>
            <Material
              path={art}
              style={styles.panel}
              size={{
                width: width - 2 * ux(layout.content.x),
                height: ux(PANEL_HEIGHT),
              }}>
              <Text style={styles.label}>material</Text>
            </Material>
          </View>
        ) : null}
      </View>
    );
  return remote ? <PreviewPlex uri={SERVER}>{body}</PreviewPlex> : body;
}

const ITEM = {
  ratingKey: '1',
  type: 'movie',
  title: 'Le chef',
  year: 2012,
  summary: 'Aperçu synthétique de la fiche film, sans session Plex.',
  duration: FILM_DURATION_MS,
  viewOffset: null,
  viewCount: 0,
  thumb: null,
  art: FICHE_ART,
  genre: 'Comédie',
  contentRating: 'Tous publics',
  index: null,
  parentIndex: null,
  parentRatingKey: null,
  parentTitle: null,
  parentThumb: null,
  grandparentRatingKey: null,
  grandparentTitle: null,
  grandparentThumb: null,
  grandparentArt: null,
  leafCount: null,
  viewedLeafCount: null,
  childCount: null,
  media: [],
} as unknown as Parameters<typeof FilmView>[0]['item'];

export default function FichePreview() {
  const [index, setIndex] = useState(0);
  const [root, setRoot] = useState('pending');
  const hook = useWindowDimensions();
  const id = VARIANTS[index];
  const onRoot = (event: LayoutChangeEvent) => {
    const {x, y, width, height} = event.nativeEvent.layout;
    setRoot(`${x},${y} ${round(width)}x${round(height)}`);
  };
  const line = diagnostics(id, hook, root);
  useEffect(() => {
    logBench({scene: 'fiche-diag', ...diagnostics(id, hook, root)});
  }, [id, hook, root]);
  useEffect(() => {
    const timer = setInterval(
      () => setIndex((value) => (value + 1) % VARIANTS.length),
      CYCLE_MS,
    );
    return () => clearInterval(timer);
  }, []);
  useEffect(() => setRoot('pending'), [id]);
  return (
    <View style={styles.root}>
      <Variant key={id} id={id} onRoot={onRoot} />
      <Text style={styles.tag}>{`LUCARNE_BENCH fiche ${id}`}</Text>
      <Text style={styles.diag}>
        {`win ${line.window} scr ${line.screen} pr ${line.pixelRatio} fs ${line.fontScale} hook ${line.hook} ux1 ${round(line.ux1)} root ${root}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: colors.bg},
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: ux(layout.safeArea.y),
    paddingHorizontal: ux(layout.content.x),
  },
  panel: {height: ux(PANEL_HEIGHT)},
  label: {...textStyle('meta'), color: colors.text, padding: ux(space.md)},
  diag: {
    ...textStyle('meta'),
    position: 'absolute',
    left: ux(space.sm),
    bottom: ux(space.xs),
    color: colors.text,
    backgroundColor: colors.bg,
  },
  tag: {
    ...textStyle('meta'),
    position: 'absolute',
    top: ux(space.xs),
    right: ux(space.sm),
    color: colors.text,
  },
});
