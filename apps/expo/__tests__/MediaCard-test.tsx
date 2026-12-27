import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { Image, StyleSheet } from 'react-native';
import { DefaultFocus, SpatialNavigationRoot, SpatialNavigationView } from 'react-tv-space-navigation';
import {
  AccessibilityProvider,
  configureRemoteControl,
  colors,
  focus,
  layout,
  PlexProvider,
  scaledPixels,
  type SystemAccessibility,
} from '@lucarne/shared-ui';
import { captionShift, cardSize, focusScale } from '@lucarne/shared-ui/src/components/MediaCard';
import MediaCard from '@lucarne/shared-ui/src/components/MediaCard';
import { FocusGroup } from '@lucarne/shared-ui/src/components/FocusGroup';
import type { PlexItem } from '@lucarne/plex';
import RemoteControlManager from '@lucarne/shared-ui/src/app/remote-control/RemoteControlManager';
import { SupportedKeys } from '@lucarne/shared-ui/src/app/remote-control/SupportedKeys';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

configureRemoteControl();

type TestNode = ReturnType<typeof screen.getByRole>;

const item = (key: string, title: string): PlexItem => ({
  ratingKey: key,
  type: 'movie',
  title,
  year: 2001,
  summary: '',
  duration: 5400000,
  viewOffset: 1200000,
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
});

const system = (motion: boolean, contrast: boolean): SystemAccessibility => ({
  reduceMotion: async () => motion,
  highContrast: async () => contrast,
});

async function renderRow(api: SystemAccessibility, onSelect = jest.fn(), variant: 'resume' | 'poster' = 'resume') {
  render(
    <AccessibilityProvider system={api}>
      <PlexProvider>
        <SpatialNavigationRoot>
          <FocusGroup>
            <SpatialNavigationView direction="horizontal">
              <DefaultFocus>
                <MediaCard item={item('1', 'Premier titre')} variant={variant} onSelect={onSelect} testID="card-1" />
              </DefaultFocus>
              <MediaCard item={item('2', 'Second titre')} variant={variant} onSelect={onSelect} testID="card-2" />
            </SpatialNavigationView>
          </FocusGroup>
        </SpatialNavigationRoot>
      </PlexProvider>
    </AccessibilityProvider>,
  );
  await act(async () => {});
  return onSelect;
}

const scaleOf = (testID: string): number => {
  const lift = screen
    .getByTestId(testID)
    .findAll(
      (node: TestNode) => (StyleSheet.flatten(node.props?.style)?.transform as unknown[] | undefined)?.length === 1,
    )[0];
  const transform = StyleSheet.flatten(lift.props.style).transform as {
    scale: { __getValue?: () => number } | number;
  }[];
  const scale = transform[0].scale;
  return typeof scale === 'number' ? scale : Number(scale.__getValue?.());
};

describe('carte qui se soulève', () => {
  it('entoure d’un liseré blanc la seule carte qui a le focus', async () => {
    await renderRow(system(false, false));
    expect(screen.getAllByTestId('focus-lift')).toHaveLength(1);
    expect(screen.getAllByTestId('focus-ring')).toHaveLength(1);
    const ring = StyleSheet.flatten(screen.getByTestId('focus-ring').props.style);
    expect(ring.borderColor).toBe(colors.focusRing);
    expect(ring.top).toBeCloseTo(-scaledPixels(focus.border.outset));
  });

  it('écarte l’anneau de la carte en Contraste renforcé', async () => {
    await renderRow(system(false, true));
    expect(screen.getAllByTestId('focus-ring')).toHaveLength(1);
    const ring = StyleSheet.flatten(screen.getByTestId('focus-ring').props.style);
    expect(ring.top).toBeCloseTo(-scaledPixels(focus.ringOffset + focus.ringWidth));
    expect(screen.getAllByTestId('focus-lift')).toHaveLength(1);
  });

  it('change d’échelle sans animation en mouvement réduit, et revient à 1 en perdant le focus', async () => {
    await renderRow(system(true, false));
    expect(scaleOf('card-1')).toBeCloseTo(focus.scale);
    expect(scaleOf('card-2')).toBeCloseTo(1);
    await act(async () => RemoteControlManager.emitKeyDown(SupportedKeys.Right));
    expect(scaleOf('card-1')).toBeCloseTo(1);
    expect(scaleOf('card-2')).toBeCloseTo(focus.scale);
  });

  it.each([true, false])('OK sélectionne la carte (mouvement réduit : %s)', async (reduced) => {
    const onSelect = await renderRow(system(reduced, false));
    await act(async () => RemoteControlManager.emitKeyDown(SupportedKeys.Enter));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0].ratingKey).toBe('1');
  });

  it('décale la légende de la moitié de l’agrandissement, et de l’anneau en Contraste renforcé', () => {
    const { height } = cardSize('resume');
    expect(captionShift('resume', false)).toBeCloseTo(((focus.scale - 1) / 2) * height);
    expect(captionShift('resume', true)).toBeGreaterThan(captionShift('resume', false));
  });

  it('garde une ombre par variante de carte, au choix du jeton', () => {
    expect(['live', 'image', 'none']).toContain(focus.shadowFallback);
  });

  it('pose l’ombre vivante dans un calque qui suit le reflet, par défaut (jeton live)', async () => {
    expect(focus.shadowFallback).toBe('live');
    await renderRow(system(false, false));
    const lift = screen.getByTestId('focus-lift');
    const layer = lift.findAll((node: TestNode) => StyleSheet.flatten(node.props?.style)?.shadowColor !== undefined)[0];
    const style = StyleSheet.flatten(layer.props.style);
    expect(style.shadowColor).toBe(focus.shadow.color);
    expect(style.shadowOpacity).toBe(1);
    expect(StyleSheet.flatten(lift.props.style).shadowColor).toBeUndefined();
  });

  it('pose l’ombre en PNG, sans ombre vivante, quand le jeton vaut image', async () => {
    jest.replaceProperty(focus as { shadowFallback: string }, 'shadowFallback', 'image');
    await renderRow(system(false, false));
    const lift = StyleSheet.flatten(screen.getByTestId('focus-lift').props.style);
    expect(lift.shadowColor).toBeUndefined();
    expect(screen.UNSAFE_getAllByType(Image).length).toBeGreaterThan(0);
    jest.restoreAllMocks();
  });
});

describe('focus lisible à 3 m', () => {
  const opacityOf = (testID: string): number => {
    const root = screen.getByTestId(testID).findAll((node: TestNode) => {
      const value = StyleSheet.flatten(node.props?.style)?.opacity as
        | { __getValue?: () => number }
        | number
        | undefined;
      return value !== undefined;
    })[0];
    const value = StyleSheet.flatten(root.props.style).opacity as { __getValue?: () => number } | number;
    return typeof value === 'number' ? value : Number(value.__getValue?.());
  };

  it('soulève plus les affiches que les cartes de reprise', () => {
    expect(focusScale('poster')).toBeGreaterThan(focusScale('landscape'));
    expect(focusScale('landscape')).toBeGreaterThan(focusScale('resume'));
    expect(focusScale('poster')).toBeGreaterThanOrEqual(1.15);
  });

  it('garde l’agrandissement des affiches dans la marge entre cartes et entre rangées', () => {
    const { width, height, gap } = cardSize('poster');
    expect(((focusScale('poster') - 1) / 2) * width).toBeLessThan(gap);
    expect(((focusScale('poster') - 1) / 2) * height).toBeLessThanOrEqual(layout.focusInset);
  });

  it.each(['resume', 'landscape', 'poster'] as const)(
    'garde la légende et l’anneau dans la réserve de focus en Contraste renforcé (%s)',
    (variant) => {
      expect(captionShift(variant, true)).toBeLessThanOrEqual(layout.focusInset);
      expect(captionShift(variant, false)).toBeLessThanOrEqual(layout.focusInset);
      expect(focusScale(variant, true)).toBeLessThanOrEqual(focusScale(variant));
    },
  );

  it('plafonne l’affiche à environ 1,11 avec l’anneau et garde 1,15 sans anneau', () => {
    expect(focusScale('poster', true)).toBeCloseTo(1.111, 2);
    expect(focusScale('poster')).toBeCloseTo(1.15);
  });

  it('rend la carte focalisée à l’échelle plafonnée en Contraste renforcé', async () => {
    await renderRow(system(true, true), jest.fn(), 'poster');
    expect(scaleOf('card-1')).toBeCloseTo(focusScale('poster', true));
  });

  it('libère le groupe quand la carte focalisée est démontée', async () => {
    const api = system(true, false);
    const tree = (second: boolean) => (
      <AccessibilityProvider system={api}>
        <PlexProvider>
          <SpatialNavigationRoot>
            <FocusGroup>
              <SpatialNavigationView direction="horizontal">
                <MediaCard item={item('2', 'Second titre')} variant="resume" onSelect={jest.fn()} testID="card-2" />
                {second && (
                  <DefaultFocus>
                    <MediaCard
                      item={item('1', 'Premier titre')}
                      variant="resume"
                      onSelect={jest.fn()}
                      testID="card-1"
                    />
                  </DefaultFocus>
                )}
              </SpatialNavigationView>
            </FocusGroup>
          </SpatialNavigationRoot>
        </PlexProvider>
      </AccessibilityProvider>
    );
    const view = render(tree(true));
    await act(async () => {});
    expect(opacityOf('card-2')).toBeCloseTo(focus.dim.opacity);
    view.rerender(tree(false));
    await act(async () => {});
    expect(opacityOf('card-2')).toBeCloseTo(1);
  });

  it('agrandit l’affiche qui a le focus à son échelle propre', async () => {
    await renderRow(system(true, false), jest.fn(), 'poster');
    expect(scaleOf('card-1')).toBeCloseTo(focusScale('poster'));
    expect(scaleOf('card-2')).toBeCloseTo(1);
  });

  it('atténue les cartes voisines tant qu’une carte du groupe a le focus, pas la carte focalisée', async () => {
    await renderRow(system(true, false));
    expect(opacityOf('card-1')).toBeCloseTo(1);
    expect(opacityOf('card-2')).toBeCloseTo(focus.dim.opacity);
    await act(async () => RemoteControlManager.emitKeyDown(SupportedKeys.Right));
    expect(opacityOf('card-1')).toBeCloseTo(focus.dim.opacity);
    expect(opacityOf('card-2')).toBeCloseTo(1);
  });

  it('ne change aucune dimension au focus : seulement transform et opacité', async () => {
    await renderRow(system(true, false), jest.fn(), 'poster');
    const rest = StyleSheet.flatten(screen.getByTestId('card-2').props.style);
    const before = JSON.stringify(rest);
    await act(async () => RemoteControlManager.emitKeyDown(SupportedKeys.Right));
    expect(JSON.stringify(StyleSheet.flatten(screen.getByTestId('card-2').props.style))).toBe(before);
  });

  it.each(['resume', 'landscape', 'poster'] as const)('garde le liseré dans la réserve de focus (%s)', (variant) => {
    const { height } = cardSize(variant);
    const reach = (height / 2 + focus.border.outset) * focusScale(variant) - height / 2;
    expect(reach).toBeLessThanOrEqual(layout.focusInset);
  });

  it('garde le reflet et l’ombre renforcés par rapport à tvOS de base', () => {
    expect(focus.shadow.offsetY).toBeGreaterThanOrEqual(28);
    expect(focus.shadow.blur).toBeGreaterThanOrEqual(56);
  });
});

describe('légende de la carte', () => {
  const titleStyle = (title: string) => StyleSheet.flatten(screen.getByText(title).props.style);

  it('passe le titre en semi-gras avec le focus, et garde la même police au repos', async () => {
    await renderRow(system(true, false));
    expect(titleStyle('Premier titre').fontFamily).toContain('SemiBold');
    expect(titleStyle('Second titre').fontFamily).not.toContain('SemiBold');
  });

  it('cache la ligne de métadonnées de la carte au repos', async () => {
    await renderRow(system(true, false));
    const rest = screen.getAllByText(/encore|min/).map((node) => StyleSheet.flatten(node.props.style).opacity);
    expect(rest).toContain(0);
  });
});
