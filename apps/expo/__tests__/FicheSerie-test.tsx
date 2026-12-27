import React, { useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, screen, waitFor, within } from '@testing-library/react-native';
import { Image, StyleSheet } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { AccessibilityProvider, PlexProvider, colors, layout, scaledPixels } from '@lucarne/shared-ui';
import { copy } from '@lucarne/shared-ui/src/copy';
import { DetailView, firstSeasonKey } from '@lucarne/shared-ui/src/screens/DetailScreen';
import { EPISODE_LOOKAHEAD, EPISODE_PAGE } from '@lucarne/shared-ui/src/components/EpisodeRail';
import { chipOffset, chipWidth } from '@lucarne/shared-ui/src/screens/SeriesDetail';
import { useBackAction } from '@lucarne/shared-ui/src/hooks/useBackAction';
import type { PlexItem } from '@lucarne/plex';
import { SupportedKeys, expectFocused, holdOk, isFocused, pressSettled as press, tapOk } from '../test-support/remote';
import { expectMicroCopyOf } from '../test-support/microCopy';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

const ART = 'data:image/png;base64,AAAA';
const THUMB = 'data:image/png;base64,BBBB';
const LONG_TITLE =
  'Le long retour des marées sur la Loire et la question jamais posée du grand héritage de la boulangerie';
const LONG_SUMMARY =
  'Jeanne prend la tête du comité des fêtes, et le four tombe en panne la veille du grand repas que tout le village attend depuis des semaines.';

const base: PlexItem = {
  ratingKey: '0',
  type: 'episode',
  title: '',
  year: null,
  summary: '',
  duration: 2520000,
  viewOffset: null,
  viewCount: 0,
  thumb: THUMB,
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
};

const show = (over: Partial<PlexItem> = {}): PlexItem => ({
  ...base,
  ratingKey: '200',
  type: 'show',
  title: 'Les Tilleuls',
  year: 2022,
  genre: 'Comédie dramatique',
  summary: 'Dans un village de la Drôme, une famille tient la dernière boulangerie du canton.',
  art: ART,
  duration: null,
  ...over,
});

const season = (index: number, watched: number, total: number): PlexItem => ({
  ...base,
  ratingKey: `s${index}`,
  type: 'season',
  title: `Saison ${index}`,
  index,
  duration: null,
  leafCount: total,
  viewedLeafCount: watched,
});

const episode = (seasonIndex: number, index: number, over: Partial<PlexItem> = {}): PlexItem => ({
  ...base,
  ratingKey: `e${seasonIndex}-${index}`,
  title: `Titre ${index}`,
  summary: `Résumé ${index}.`,
  index,
  parentIndex: seasonIndex,
  ...over,
});

const episodesOf = (seasonIndex: number, count: number, over: (index: number) => Partial<PlexItem> = () => ({})) =>
  Array.from({ length: count }, (_, i) => episode(seasonIndex, i + 1, over(i + 1)));

const resumeInS2 = (index: number): Partial<PlexItem> =>
  index < 4 ? { viewCount: 1 } : index === 4 ? { viewOffset: 1080000 } : {};

const seasonsOf = (): PlexItem[] => [season(1, 8, 8), season(2, 3, 8), season(3, 0, 8)];
const episodesFor = (key: string): PlexItem[] =>
  key === 's2' ? episodesOf(2, 8, resumeInS2) : episodesOf(Number(key.slice(1)), 6);

const onPlay = jest.fn();
const onEpisode = jest.fn();
const onBack = jest.fn();
const leave = jest.fn(() => false);

function Leave() {
  useBackAction(leave);
  return null;
}

interface HarnessProps {
  item?: PlexItem;
  seasons?: PlexItem[];
  episodes?: (key: string) => PlexItem[];
  resume?: PlexItem | null;
  status?: 'loading' | 'error' | 'ready';
}

function Harness({
  item = show(),
  seasons = seasonsOf(),
  episodes = episodesFor,
  resume = episodesFor('s2')[3],
  status = 'ready',
}: HarnessProps) {
  const [chosen, setChosen] = useState<string | null>(null);
  const key = chosen ?? firstSeasonKey(seasons);
  return (
    <>
      <Leave />
      <DetailView
        item={item}
        seasons={seasons}
        seasonKey={key}
        resume={resume}
        episodes={
          status === 'ready'
            ? { status, data: key ? episodes(key) : [] }
            : ({ status } as { status: 'loading' } | { status: 'error' })
        }
        onSeason={setChosen}
        onEpisode={onEpisode}
        onBack={onBack}
        onRetryEpisodes={jest.fn()}
        onPlay={onPlay}
      />
    </>
  );
}

const system = { reduceMotion: async () => false, highContrast: async () => false };

async function open(props: HarnessProps = {}) {
  const view = render(
    <AccessibilityProvider system={system}>
      <PlexProvider>
        <Harness {...props} />
      </PlexProvider>
    </AccessibilityProvider>,
  );
  await act(async () => {});
  return view;
}

const shownStrings = (): string[] => {
  const out: string[] = [];
  const walk = (node: typeof screen.root | string) => {
    if (typeof node === 'string') {
      out.push(node);
      return;
    }
    const label = node.props?.accessibilityLabel;
    if (typeof label === 'string') out.push(label);
    node.children.forEach(walk);
  };
  walk(screen.root);
  return out.filter((s) => s.trim() !== '');
};

const chipFocused = (label: string): boolean => isFocused(label);

const railData = (): number => screen.UNSAFE_getAllByType(FlashList)[0].props.data.length;
const focusedCards = () => screen.queryAllByTestId('focus-lift');
const cardNames = () =>
  screen
    .queryAllByTestId(/^episode-\d+$/)
    .map((node) => ({
      index: Number(String(node.props.testID).slice('episode-'.length)),
      name: node.props.accessibilityLabel as string,
    }))
    .sort((a, b) => a.index - b.index)
    .map((entry) => entry.name);

describe('fiche série', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    onPlay.mockClear();
    onEpisode.mockClear();
    onBack.mockClear();
    leave.mockClear();
  });

  it('montre le haut de la fiche film, le panneau de matériau, les pastilles et les épisodes de la saison à reprendre', async () => {
    await open();
    expect(screen.getByTestId('backdrop')).toBeTruthy();
    expect(screen.getByTestId('material')).toBeTruthy();
    expect(screen.getByText(copy.detail.showOverline)).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Les Tilleuls' })).toHaveStyle({ fontSize: scaledPixels(76) });
    expect(screen.getByText('3 saisons · 2022 · Comédie dramatique')).toBeTruthy();
    for (const name of ['Saison 1', 'Saison 2', 'Saison 3']) expect(screen.getByRole('button', { name })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Saison 2' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('episode-count')).toHaveTextContent('8 épisodes');
    expect(cardNames()).toHaveLength(8);
    expect(cardNames()[3]).toBe('4 · Titre 4, 42 min · encore 24 min');
    expect(screen.getByTestId('episode-summary')).toHaveTextContent('Résumé 4.');
    expect(screen.queryByTestId('detail-back')).toBeNull();
    expect(screen.queryByTestId('episode-play')).toBeNull();
    expectMicroCopyOf(shownStrings());
  });

  it('met le focus sur Reprendre S2 · É4 et lui donne le rôle de Lire quand rien n’est entamé', async () => {
    await open();
    expectFocused('Reprendre S2 · É4');
    expect(screen.getByRole('button', { name: 'Depuis le début' })).toBeTruthy();
  });

  it('OK sur Reprendre et Depuis le début ouvrent la lecture de l’épisode à reprendre', async () => {
    const resume = episodesFor('s2')[3];
    await open();
    await press(SupportedKeys.Enter);
    expect(onPlay).toHaveBeenLastCalledWith(resume, false);
    await press(SupportedKeys.Right);
    expectFocused('Depuis le début');
    await press(SupportedKeys.Enter);
    expect(onPlay).toHaveBeenLastCalledWith(resume, true);
    expect(onPlay).toHaveBeenCalledTimes(2);
  });

  it('sans épisode entamé : Lire S1 · É1, sans Depuis le début', async () => {
    await open({
      seasons: [season(1, 0, 8)],
      episodes: (key) => episodesOf(Number(key.slice(1)), 8),
      resume: episode(1, 1),
    });
    expectFocused('Lire S1 · É1');
    expect(screen.queryByRole('button', { name: 'Depuis le début' })).toBeNull();
    await press(SupportedKeys.Enter);
    expect(onPlay).toHaveBeenLastCalledWith(episode(1, 1), true);
  });

  it('parcours sans piège : boutons, pastilles, épisodes, et retour', async () => {
    await open();
    expectFocused('Reprendre S2 · É4');
    for (const key of [SupportedKeys.Left, SupportedKeys.Up]) {
      await press(key);
      expectFocused('Reprendre S2 · É4');
    }
    await press(SupportedKeys.Down);
    expect(focusedCards()).toHaveLength(0);
    expect(['Saison 1', 'Saison 2', 'Saison 3'].filter(chipFocused)).toHaveLength(1);
    await press(SupportedKeys.Down);
    expect(focusedCards()).toHaveLength(1);
    await press(SupportedKeys.Right);
    expect(focusedCards()).toHaveLength(1);
    await press(SupportedKeys.Down);
    expect(focusedCards()).toHaveLength(1);
    await press(SupportedKeys.Left);
    await press(SupportedKeys.Up);
    expect(focusedCards()).toHaveLength(0);
    expect(['Saison 1', 'Saison 2', 'Saison 3'].filter(chipFocused)).toHaveLength(1);
    await press(SupportedKeys.Up);
    expect(chipFocused('Saison 1') || chipFocused('Saison 2') || chipFocused('Saison 3')).toBe(false);
    expectFocused('Reprendre S2 · É4');
  });

  it('Bas depuis les boutons tombe sur la pastille choisie, Bas depuis la pastille sur l’épisode à reprendre', async () => {
    await open();
    await press(SupportedKeys.Down);
    expect(chipFocused('Saison 2')).toBe(true);
    expect(chipFocused('Saison 1')).toBe(false);
    await press(SupportedKeys.Down);
    expect(focusedCards()).toHaveLength(1);
    expect(within(screen.getByTestId('episode-3')).queryByTestId('focus-lift')).not.toBeNull();
    expect(screen.getByTestId('episode-summary')).toHaveTextContent('Résumé 4.');
  });

  it('OK sur un épisode le lance à sa position', async () => {
    await open();
    await press(SupportedKeys.Down);
    await press(SupportedKeys.Down);
    await tapOk();
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(onPlay).toHaveBeenLastCalledWith(episodesFor('s2')[3], false);
    expect(onEpisode).not.toHaveBeenCalled();
  });

  it('appui long sur un épisode : ouvre sa fiche, et la rangée le dit', async () => {
    await open();
    expect(screen.getByTestId('episode-hint')).toHaveTextContent(copy.holdHint);
    await press(SupportedKeys.Down);
    await press(SupportedKeys.Down);
    await holdOk();
    expect(onPlay).not.toHaveBeenCalled();
    expect(onEpisode).toHaveBeenCalledTimes(1);
    expect(onEpisode.mock.calls[0][0].ratingKey).toMatch(/^e2-/);
  });

  it('le résumé suit l’épisode qui a le focus', async () => {
    await open();
    await press(SupportedKeys.Down);
    await press(SupportedKeys.Down);
    const first = screen.getByTestId('episode-summary').props.children as string;
    await press(SupportedKeys.Right);
    expect(screen.getByTestId('episode-summary').props.children).not.toBe(first);
  });

  it('changer de saison garde le focus sur la pastille et recharge les épisodes', async () => {
    await open();
    await press(SupportedKeys.Down);
    while (!chipFocused('Saison 3')) await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
    expect(screen.getByRole('button', { name: 'Saison 3' }).props.accessibilityState.selected).toBe(true);
    expect(chipFocused('Saison 3')).toBe(true);
    await waitFor(() => expect(cardNames()).toHaveLength(6));
    expect(screen.getByTestId('episode-count')).toHaveTextContent('6 épisodes');
  });

  it('Retour : des épisodes vers la pastille de la saison choisie, puis hors de la fiche', async () => {
    await open();
    await press(SupportedKeys.Down);
    while (!chipFocused('Saison 3')) await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
    await press(SupportedKeys.Down);
    expect(focusedCards()).toHaveLength(1);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Back);
    expect(focusedCards()).toHaveLength(0);
    expect(chipFocused('Saison 3')).toBe(true);
    expect(leave).not.toHaveBeenCalled();
    await press(SupportedKeys.Back);
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it('Retour depuis les boutons ou les pastilles laisse la navigation revenir à la carte d’origine', async () => {
    await open();
    await press(SupportedKeys.Back);
    expect(leave).toHaveBeenCalledTimes(1);
    await press(SupportedKeys.Down);
    await press(SupportedKeys.Back);
    expect(leave).toHaveBeenCalledTimes(2);
  });

  it('ne lit aucun événement de mise en page et ne pose aucune taille fixe sur les images distantes', async () => {
    await open();
    const root = screen.getByTestId('detail-screen');
    const hasLayout = (node: { props: { onLayout?: unknown } }) => typeof node.props.onLayout === 'function';
    const own = (node: unknown) => hasLayout(node as { props: { onLayout?: unknown } });
    const inLists = new Set(screen.UNSAFE_getAllByType(FlashList).flatMap((list) => list.findAll(own)));
    const outside = [root, ...root.findAll(hasLayout)].filter(hasLayout).filter((node) => !inLists.has(node));
    expect(outside).toHaveLength(0);
    for (const node of screen.UNSAFE_getAllByType(Image)) {
      const style = StyleSheet.flatten(node.props.style);
      expect(typeof style.width === 'number' && style.width > layout.screen.width).toBe(false);
    }
  });

  it('chaque ligne a une hauteur constante, que les épisodes arrivent ou non', async () => {
    const heights = async (status: 'loading' | 'ready' | 'error') => {
      const view = await open({ status });
      const panel = StyleSheet.flatten(screen.getByTestId('detail-seasons').props.style).height;
      const summary = StyleSheet.flatten(screen.getByTestId('episode-summary').props.style).height;
      view.unmount();
      return [panel, summary];
    };
    const ready = await heights('ready');
    expect(await heights('loading')).toEqual(ready);
    expect(await heights('error')).toEqual(ready);
  });

  describe('pire cas', () => {
    it('une seule saison, 40 épisodes : 24 à l’ouverture, la suite arrive à l’approche de la fin', async () => {
      await open({
        seasons: [season(1, 0, 40)],
        episodes: () => episodesOf(1, 40),
        resume: episode(1, 1),
      });
      expect(screen.getAllByRole('button', { name: /^Saison/ })).toHaveLength(1);
      expect(screen.getByTestId('episode-count')).toHaveTextContent('40 épisodes');
      expect(railData()).toBe(EPISODE_PAGE);
      await press(SupportedKeys.Down);
      await press(SupportedKeys.Down);
      for (let i = 0; i < EPISODE_PAGE - EPISODE_LOOKAHEAD - 1; i += 1) await press(SupportedKeys.Right);
      expect(railData()).toBe(EPISODE_PAGE);
      for (let i = 0; i < EPISODE_LOOKAHEAD + 1; i += 1) await press(SupportedKeys.Right);
      expect(railData()).toBe(40);
      expect(focusedCards()).toHaveLength(1);
    });

    it('s’ouvre sur l’épisode à reprendre même après la première page', async () => {
      const resume = episode(1, 30, { viewOffset: 600000 });
      await open({
        seasons: [season(1, 29, 40)],
        episodes: () => episodesOf(1, 40, (i) => (i < 30 ? { viewCount: 1 } : i === 30 ? { viewOffset: 600000 } : {})),
        resume,
      });
      expectFocused('Reprendre S1 · É30');
      expect(screen.getByTestId('episode-summary')).toHaveTextContent('Résumé 30.');
    });

    it('épisode sans image, titres très longs, résumés vides ou longs : rien ne casse, le focus circule', async () => {
      await open({
        seasons: [season(1, 0, 12)],
        episodes: () =>
          episodesOf(1, 12, (i) => ({
            title: i % 2 === 0 ? LONG_TITLE : `Titre ${i}`,
            summary: i % 3 === 0 ? '' : LONG_SUMMARY,
            thumb: i === 2 ? null : THUMB,
          })),
        resume: episode(1, 1),
        item: show({
          title: 'Les Chroniques extraordinaires et méconnues de la Gardienne du Phare de l’Île des Brumes',
          summary: '',
          art: null,
          genre: 'Science-fiction et fantastique',
        }),
      });
      expect(screen.getByRole('header').props.numberOfLines).toBe(2);
      expect(screen.getByTestId('material-solid')).toBeTruthy();
      await press(SupportedKeys.Down);
      await press(SupportedKeys.Down);
      for (let i = 0; i < 4; i += 1) {
        await press(SupportedKeys.Right);
        expect(focusedCards()).toHaveLength(1);
      }
      expect(screen.getByTestId('episode-summary').props.numberOfLines).toBe(1);
      expectMicroCopyOf(shownStrings());
    });

    it('saison sans épisode, série sans saison, serveur muet : un message et un focus', async () => {
      await open({ episodes: () => [] });
      expect(screen.getByText(copy.detail.noEpisode)).toBeTruthy();
      expectFocused('Reprendre S2 · É4');
      await open({ seasons: [], resume: null });
      expect(screen.getByText(copy.detail.noSeason)).toBeTruthy();
      expectFocused(copy.detail.back);
      await press(SupportedKeys.Enter);
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('erreur de chargement des épisodes : message et Réessayer atteignable', async () => {
      await open({ status: 'error' });
      expect(screen.getByTestId('episodes-error')).toBeTruthy();
      await press(SupportedKeys.Down);
      await press(SupportedKeys.Down);
      expectFocused(copy.connexion.retry);
      await press(SupportedKeys.Up);
      expect(chipFocused('Saison 2')).toBe(true);
      expect(chipFocused('Saison 1')).toBe(false);
    });

    it('le défilement des pastilles suit la largeur du libellé, y compris Épisodes spéciaux et 12 saisons', () => {
      expect(chipWidth('Épisodes spéciaux')).toBeGreaterThan(chipWidth('Saison 10'));
      const labels = ['Épisodes spéciaux', ...Array.from({ length: 12 }, (_, i) => `Saison ${i + 1}`)];
      expect(chipOffset(labels, 0)).toBe(0);
      expect(chipOffset(labels, 1)).toBe(0);
      expect(chipOffset(labels, 2)).toBe(chipWidth(labels[0]));
      expect(chipOffset(labels, 12)).toBeGreaterThan(chipOffset(labels, 11));
    });
  });

  it('en Contraste renforcé, le panneau est opaque', async () => {
    render(
      <AccessibilityProvider system={{ reduceMotion: async () => false, highContrast: async () => true }}>
        <PlexProvider>
          <Harness />
        </PlexProvider>
      </AccessibilityProvider>,
    );
    await act(async () => {});
    expect(screen.getByTestId('material-solid')).toBeTruthy();
    expect(within(screen.getByTestId('detail-seasons')).getByText('8 épisodes')).toHaveStyle({
      color: colors.textMuted,
    });
  });
});
