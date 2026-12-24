import React from 'react';
import { act, render, screen, within } from '@testing-library/react-native';
import { FlashList } from '@shopify/flash-list';
import { ScrollView, StyleSheet, type StyleProp, type TextStyle } from 'react-native';
import { SpatialNavigationRoot } from 'react-tv-space-navigation';
import {
  AccessibilityProvider,
  colors,
  layout,
  PlexProvider,
  scaledPixels,
  space,
  typeScale,
} from '@lucarne/shared-ui';
import { copy } from '@lucarne/shared-ui/src/copy';
import ChoiceButton from '@lucarne/shared-ui/src/components/ChoiceButton';
import { HERO_HEIGHT } from '@lucarne/shared-ui/src/components/HomeHero';
import { cardHeight, cardSize } from '@lucarne/shared-ui/src/components/MediaCard';
import MediaRow, { mediaRowHeight, ROW_OVERLAP, rowEndPadding } from '@lucarne/shared-ui/src/components/MediaRow';
import RecentRow from '@lucarne/shared-ui/src/components/RecentRow';
import { SkeletonDetail, SkeletonGrid, SkeletonHome, SkeletonRow } from '@lucarne/shared-ui/src/components/Skeletons';
import { fileSummary, type CardVariant } from '@lucarne/shared-ui/src/format';
import { DetailView } from '@lucarne/shared-ui/src/screens/DetailScreen';
import type { PlexItem } from '@lucarne/plex';
import { buttonOf } from '../test-support/remote';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

const ART = 'data:image/png;base64,AAAA';
const noop = () => undefined;

const film = (over: Partial<PlexItem> = {}): PlexItem => ({
  ratingKey: '1',
  type: 'movie',
  title: 'La fête du village',
  year: 2019,
  summary: 'Un résumé.',
  duration: 6720000,
  viewOffset: null,
  viewCount: 0,
  thumb: null,
  art: null,
  genre: null,
  contentRating: null,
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
  ...over,
});

const films = Array.from({ length: 12 }, (_, index) => film({ ratingKey: String(index + 1), title: `Film ${index}` }));
const season = (index: number) => film({ ratingKey: `s${index}`, type: 'season', title: `Saison ${index}`, index });

type Flat = TextStyle & {
  paddingRight: number;
  paddingBottom: number;
  paddingTop: number;
  height: number;
  marginTop: number;
};

const flat = (node: { props: { style?: unknown } }) =>
  StyleSheet.flatten(node.props.style as StyleProp<TextStyle>) as Flat;

async function show(node: React.ReactNode, root = true) {
  render(
    <AccessibilityProvider system={{ reduceMotion: async () => false, highContrast: async () => false }}>
      <PlexProvider>
        {root ? <SpatialNavigationRoot>{node as React.ReactElement}</SpatialNavigationRoot> : node}
      </PlexProvider>
    </AccessibilityProvider>,
  );
  await act(async () => {});
}

const detail = (item: PlexItem, episodes: React.ComponentProps<typeof DetailView>['episodes']) => (
  <DetailView
    item={item}
    seasons={item.type === 'show' ? [season(1), season(2)] : []}
    seasonKey="s1"
    episodes={episodes}
    onSeason={noop}
    onEpisode={noop}
    onBack={noop}
    onRetryEpisodes={noop}
  />
);

describe('texte posé sur une image ou sur le matériau', () => {
  it('un onglet au repos est en textMuted, une pastille sur fond opaque reste en textSubtle', async () => {
    await show(
      <>
        <ChoiceButton variant="tab" text="Films" selected={false} onSelect={noop} />
        <ChoiceButton variant="chip" text="Non vus" selected={false} onSelect={noop} />
      </>,
    );
    expect(flat(screen.getByText('Films')).color).toBe(colors.textMuted);
    expect(flat(screen.getByText('Non vus')).color).toBe(colors.textSubtle);
    expect(flat(buttonOf('Non vus')).backgroundColor).toBe(colors.surfaceRaised);
  });

  it('la ligne de détail d’une carte est en textMuted', async () => {
    await show(<MediaRow title="Rangée" items={films} variant="poster" onSelect={noop} />);
    expect(flat(screen.getAllByText('2019', { includeHiddenElements: true })[0]).color).toBe(colors.textMuted);
  });

  it('les boutons d’une fiche sans image prennent le fond uni, avec image le fond translucide', async () => {
    const item = film({ viewOffset: 2472000 });
    await show(detail(item, { status: 'ready', data: [] }), false);
    expect(flat(buttonOf(copy.detail.fromStart)).backgroundColor).toBe(colors.surfaceRaised);
    screen.unmount();
    await show(detail({ ...item, art: ART }, { status: 'ready', data: [] }), false);
    expect(flat(buttonOf(copy.detail.fromStart)).backgroundColor).toBe(colors.control);
  });

  it('une recherche récente a le même fond que les autres boutons sur fond uni', async () => {
    await show(<RecentRow text="vent" onSelect={noop} />);
    expect(flat(buttonOf('vent')).backgroundColor).toBe(colors.surfaceRaised);
  });
});

describe('zone sûre et alignements', () => {
  it.each<[CardVariant, boolean]>([
    ['resume', true],
    ['landscape', true],
    ['poster', true],
    ['poster', false],
  ])('la dernière carte d’une rangée %s s’arrête à la marge (virtualisée : %s)', async (variant, virtualized) => {
    await show(<MediaRow title="Rangée" items={films} variant={variant} onSelect={noop} virtualized={virtualized} />);
    const list = virtualized ? screen.UNSAFE_getByType(FlashList) : screen.UNSAFE_getByType(ScrollView);
    const { paddingRight } = StyleSheet.flatten(list.props.contentContainerStyle);
    expect(paddingRight + scaledPixels(cardSize(variant).gap)).toBeCloseTo(scaledPixels(layout.content.x));
    expect(rowEndPadding(variant)).toBeGreaterThan(0);
  });

  it('les pastilles de saison commencent à la même marge que le reste et gardent l’écart des autres pastilles', async () => {
    await show(detail(film({ type: 'show', art: ART }), { status: 'ready', data: [film({ type: 'episode' })] }), false);
    const chips = screen
      .UNSAFE_getAllByType(ScrollView)
      .find((node) => within(node).queryByTestId('season-1') !== null);
    expect(StyleSheet.flatten(chips?.props.contentContainerStyle).paddingLeft).toBeCloseTo(
      scaledPixels(layout.content.x),
    );
    let slot = screen.getByTestId('season-1').parent;
    while (slot && flat(slot)?.marginRight === undefined) slot = slot.parent;
    expect(flat(slot!).marginRight).toBeCloseTo(scaledPixels(space.sm));
  });

  it('le résumé de l’épisode reste dans la zone sûre du bas', async () => {
    await show(detail(film({ type: 'show', art: ART }), { status: 'ready', data: [film({ type: 'episode' })] }), false);
    const { height } = flat(screen.getByTestId('detail-seasons'));
    const { paddingTop } = flat(screen.getByTestId('detail-seasons'));
    const rows = [
      layout.buttonHeight + space.sm,
      cardHeight('resume', 1) + ROW_OVERLAP,
      space.xs + typeScale.meta.lineHeight,
    ].reduce((sum, value) => sum + scaledPixels(value), paddingTop);
    expect(height - rows).toBeCloseTo(scaledPixels(layout.safeArea.y));
  });

  it('un titre d’une ligne garde l’année juste dessous : aucune hauteur fixe sur le titre', async () => {
    await show(<MediaRow title="Rangée" items={films} variant="poster" onSelect={noop} />);
    const title = screen.getByText('Film 0');
    expect(title.props.numberOfLines).toBe(2);
    expect(flat(title).height).toBeUndefined();
  });

  it('le sur-titre d’une fiche film est dans le même bloc que le titre', async () => {
    await show(detail(film(), { status: 'ready', data: [] }), false);
    const block = screen.getByTestId('detail-overline').parent?.parent;
    expect(within(block!).getByRole('header', { name: 'La fête du village' })).toBeTruthy();
  });

  it('un titre hero laisse la place des jambages sans décaler la suite', async () => {
    await show(detail(film(), { status: 'ready', data: [] }), false);
    const { paddingBottom, marginBottom } = flat(screen.getByRole('header', { name: 'La fête du village' }));
    expect(paddingBottom).toBeGreaterThan(0);
    expect(marginBottom).toBe(-paddingBottom);
  });
});

describe('épisodes injoignables', () => {
  it('dit la panne en titre, à la marge de l’écran, avec Réessayer', async () => {
    await show(detail(film({ type: 'show', art: ART }), { status: 'error' }), false);
    expect(screen.getByRole('header', { name: copy.connexion.serverDown.title })).toBeTruthy();
    expect(flat(screen.getByTestId('episodes-error')).paddingHorizontal).toBeCloseTo(scaledPixels(layout.content.x));
    let above = screen.getByTestId('episodes-error').parent;
    while (above && above.props.testID !== 'detail-seasons') {
      if (above.props.testID !== 'episodes-error') expect(flat(above)?.paddingHorizontal).toBeUndefined();
      above = above.parent;
    }
    expect(above).not.toBeNull();
  });
});

describe('squelettes calés sur l’écran qu’ils remplacent', () => {
  const heightOf = (node: { props: { style?: unknown } }) => flat(node).height as number;

  it('une rangée en attente a la hauteur d’une vraie rangée', async () => {
    await show(<SkeletonRow variant="poster" titleLines={1} />, false);
    const row = screen.getByTestId('skeleton-row');
    const cards = row.children[1] as typeof row;
    const total = flat(row).marginTop + scaledPixels(typeScale.rowTitle.lineHeight) + heightOf(cards);
    expect(total).toBeCloseTo(scaledPixels(mediaRowHeight('poster', 1)));
  });

  it('l’accueil en attente réserve la place du hero avant la première rangée', async () => {
    await show(<SkeletonHome />, false);
    const loading = screen.getByTestId('loading');
    expect(loading.props.accessibilityLabel).toBe(copy.loading);
    expect(heightOf(loading.children[0] as typeof loading)).toBeCloseTo(scaledPixels(HERO_HEIGHT));
    expect(within(loading).getAllByTestId('skeleton-row')).toHaveLength(2);
  });

  it('la grille en attente a le pas des rangées de la grille', async () => {
    await show(<SkeletonGrid />, false);
    for (const row of screen.getByTestId('loading').children as ReturnType<typeof screen.getByTestId>[]) {
      expect(heightOf(row)).toBeCloseTo(scaledPixels(cardHeight('poster') + layout.focusInset));
    }
  });

  it('la fiche en attente est annoncée et posée en bas du bloc de texte', async () => {
    await show(<SkeletonDetail bottom={352} />, false);
    const loading = screen.getByTestId('loading');
    expect(loading.props.accessibilityLabel).toBe(copy.loading);
    expect(flat(loading).paddingBottom).toBeCloseTo(scaledPixels(352));
  });
});

describe('mêmes mots pour la même chose', () => {
  it('le bouton qui ramène en arrière s’appelle Revenir partout', () => {
    expect(new Set([copy.settings.back, copy.detail.back, copy.player.back])).toEqual(new Set(['Revenir']));
  });

  it.each([
    ['h264', '1080p · H.264 · MP4'],
    ['hevc', '1080p · HEVC · MP4'],
    ['av1', '1080p · AV1 · MP4'],
    ['mpeg2video', '1080p · MPEG-2 · MP4'],
  ])('nomme le codec %s comme les messages du lecteur', (videoCodec, expected) => {
    const media = [{ videoResolution: '1080', videoCodec, container: 'mp4', parts: [] }];
    expect(fileSummary(film({ media: media as unknown as PlexItem['media'] }))).toBe(expected);
  });
});
