import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { Animated, StyleSheet } from 'react-native';
import { DefaultFocus, SpatialNavigationRoot, SpatialNavigationView } from 'react-tv-space-navigation';
import {
  AccessibilityProvider,
  colors,
  configureRemoteControl,
  FocusablePressable,
  focus,
  layout,
  radius,
  scaledPixels,
  type SystemAccessibility,
} from '@lucarne/shared-ui';
import ChoiceButton from '@lucarne/shared-ui/src/components/ChoiceButton';
import RemoteControlManager from '@lucarne/shared-ui/src/app/remote-control/RemoteControlManager';
import { SupportedKeys } from '@lucarne/shared-ui/src/app/remote-control/SupportedKeys';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

configureRemoteControl();

type TestNode = ReturnType<typeof screen.getByRole>;

const system = (reduced: boolean, contrast = false): SystemAccessibility => ({
  reduceMotion: async () => reduced,
  highContrast: async () => contrast,
});

async function renderButtons(reduced: boolean, children: React.ReactNode, contrast = false) {
  render(
    <AccessibilityProvider system={system(reduced, contrast)}>
      <SpatialNavigationRoot>
        <SpatialNavigationView direction="vertical">{children}</SpatialNavigationView>
      </SpatialNavigationRoot>
    </AccessibilityProvider>,
  );
  await act(async () => {});
}

const bodyOf = (name: string): TestNode =>
  screen
    .getByRole('button', { name })
    .findAll(
      (node: TestNode) => (StyleSheet.flatten(node.props?.style)?.transform as unknown[] | undefined)?.length === 1,
    )[0];

const styleOf = (name: string) => StyleSheet.flatten(bodyOf(name).props.style);

const scaleOf = (name: string): number => {
  const scale = (styleOf(name).transform as { scale: { __getValue?: () => number } | number }[])[0].scale;
  return typeof scale === 'number' ? scale : Number(scale.__getValue?.());
};

describe('FocusablePressable', () => {
  const noop = jest.fn();

  it('a le rayon radius.lg et la hauteur layout.buttonHeight', async () => {
    await renderButtons(true, <FocusablePressable text="Réessayer" onSelect={noop} />);
    const style = styleOf('Réessayer');
    expect(style.borderRadius).toBeCloseTo(scaledPixels(radius.lg));
    expect(style.height).toBeCloseTo(scaledPixels(layout.buttonHeight));
  });

  it('repose sur surfaceRaised en fond uni, sur control sur une image', async () => {
    await renderButtons(
      true,
      <>
        <DefaultFocus>
          <FocusablePressable text="Premier" onSelect={noop} />
        </DefaultFocus>
        <FocusablePressable text="Sur fond uni" onSelect={noop} />
        <FocusablePressable text="Sur image" surface="image" onSelect={noop} />
      </>,
    );
    expect(styleOf('Sur fond uni').backgroundColor).toBe(colors.surfaceRaised);
    expect(styleOf('Sur image').backgroundColor).toBe(colors.control);
    expect(styleOf('Premier').backgroundColor).toBe(colors.focusFill);
  });

  it('anime l’échelle par une valeur simple, sans Animated.multiply ni interpolation (nœud natif Vega)', async () => {
    await renderButtons(true, <FocusablePressable text="Valeur" onSelect={noop} />);
    const scale = (styleOf('Valeur').transform as { scale: unknown }[])[0].scale;
    expect(scale).toBeInstanceOf(Animated.Value);
  });

  it('passe à focus.scaleButton avec le focus (mouvement réduit : sans animation), et revient à 1', async () => {
    await renderButtons(
      true,
      <>
        <DefaultFocus>
          <FocusablePressable text="Un" onSelect={noop} />
        </DefaultFocus>
        <FocusablePressable text="Deux" onSelect={noop} />
      </>,
    );
    expect(scaleOf('Un')).toBeCloseTo(focus.scaleButton);
    expect(scaleOf('Deux')).toBeCloseTo(1);
    await act(async () => RemoteControlManager.emitKeyDown(SupportedKeys.Down));
    expect(scaleOf('Un')).toBeCloseTo(1);
    expect(scaleOf('Deux')).toBeCloseTo(focus.scaleButton);
  });

  it.each([true, false])('OK déclenche l’action (mouvement réduit : %s)', async (reduced) => {
    const onSelect = jest.fn();
    await renderButtons(
      reduced,
      <DefaultFocus>
        <FocusablePressable text="Valider" onSelect={onSelect} />
      </DefaultFocus>,
    );
    await act(async () => RemoteControlManager.emitKeyDown(SupportedKeys.Enter));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});

describe('ChoiceButton', () => {
  const noop = jest.fn();

  it('garde le soulignement accent de l’onglet actif, sans fond, et le perd avec le focus', async () => {
    await renderButtons(
      true,
      <>
        <DefaultFocus>
          <ChoiceButton variant="tab" text="Films" selected={false} onSelect={noop} />
        </DefaultFocus>
        <ChoiceButton variant="tab" text="Séries" selected onSelect={noop} />
      </>,
    );
    expect(styleOf('Séries').borderBottomColor).toBe(colors.accent);
    expect(styleOf('Séries').backgroundColor).toBeUndefined();
    expect(styleOf('Films').backgroundColor).toBe(colors.focusFill);
    expect(styleOf('Films').borderBottomColor).toBe('transparent');
    await act(async () => RemoteControlManager.emitKeyDown(SupportedKeys.Down));
    expect(styleOf('Séries').backgroundColor).toBe(colors.focusFill);
  });

  it('a la même forme que les boutons, sur fond opaque', async () => {
    await renderButtons(
      true,
      <>
        <DefaultFocus>
          <ChoiceButton variant="chip" text="Saison 1" selected={false} onSelect={noop} />
        </DefaultFocus>
        <ChoiceButton variant="chip" text="Saison 2" selected={false} onSelect={noop} />
      </>,
    );
    expect(styleOf('Saison 2').backgroundColor).toBe(colors.surfaceRaised);
    expect(styleOf('Saison 2').borderRadius).toBeCloseTo(scaledPixels(radius.lg));
    expect(styleOf('Saison 2').height).toBeCloseTo(scaledPixels(layout.buttonHeight));
    expect(scaleOf('Saison 1')).toBeCloseTo(focus.scaleButton);
  });
});

const luminance = (hex: string): number => {
  const [red, green, blue] = [1, 3, 5]
    .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

const contrastRatio = (first: string, second: string): number => {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
};

const MIN_TEXT_CONTRAST = 4.5;

const labelColorOf = (name: string): string | undefined =>
  screen
    .getByRole('button', { name })
    .findAll((node: TestNode) => typeof node.props?.children === 'string')
    .map((node: TestNode) => StyleSheet.flatten(node.props.style)?.color)
    .find((color: unknown) => typeof color === 'string');

describe('libellé d’un bouton qui a le focus', () => {
  const noop = jest.fn();

  it('garde le contraste minimal entre onFocusFill et focusFill', () => {
    expect(contrastRatio(colors.onFocusFill, colors.focusFill)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });

  it.each([
    ['contraste normal', false],
    ['contraste renforcé', true],
  ])('est sombre sur le fond clair du focus, boutons et pastilles (%s)', async (_mode, contrast) => {
    await renderButtons(
      true,
      <>
        <DefaultFocus>
          <FocusablePressable text="Réduire les animations : désactivé" onSelect={noop} />
        </DefaultFocus>
        <FocusablePressable text="Sur image" surface="image" onSelect={noop} />
        <ChoiceButton variant="tab" text="Films" selected onSelect={noop} />
        <ChoiceButton variant="chip" text="Saison 2" selected onSelect={noop} />
        <ChoiceButton variant="chip" text="Saison 3" selected={false} onSelect={noop} />
      </>,
      contrast,
    );
    const names = ['Réduire les animations : désactivé', 'Sur image', 'Films', 'Saison 2', 'Saison 3'];
    for (const name of names) {
      if (name !== names[0]) await act(async () => RemoteControlManager.emitKeyDown(SupportedKeys.Down));
      expect(styleOf(name).backgroundColor).toBe(colors.focusFill);
      expect(labelColorOf(name)).toBe(colors.onFocusFill);
    }
  });

  it('retrouve la couleur de repos en perdant le focus', async () => {
    await renderButtons(
      true,
      <>
        <DefaultFocus>
          <FocusablePressable text="Premier" onSelect={noop} />
        </DefaultFocus>
        <FocusablePressable text="Second" onSelect={noop} />
      </>,
    );
    expect(labelColorOf('Premier')).toBe(colors.onFocusFill);
    expect(labelColorOf('Second')).toBe(colors.text);
    await act(async () => RemoteControlManager.emitKeyDown(SupportedKeys.Down));
    expect(labelColorOf('Premier')).toBe(colors.text);
    expect(labelColorOf('Second')).toBe(colors.onFocusFill);
  });
});
