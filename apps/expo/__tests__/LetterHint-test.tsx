import React from 'react';
import { act, render, renderHook, screen } from '@testing-library/react-native';
import { Animated, StyleSheet } from 'react-native';
import { AccessibilityProvider } from '@lucarne/shared-ui/src/accessibility/AccessibilityProvider';
import LetterIndicator from '@lucarne/shared-ui/src/components/LetterIndicator';
import { LETTER_HIDE_MS, useLetterHint } from '@lucarne/shared-ui/src/hooks/useLetterHint';
import { colors, motion } from '@lucarne/shared-ui/src/theme';

describe('useLetterHint', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('masque la lettre 800 ms après le dernier déplacement', () => {
    expect(LETTER_HIDE_MS).toBe(motion.letter.hideMs);
    expect(LETTER_HIDE_MS).toBe(800);
    const { result } = renderHook(() => useLetterHint());
    expect(result.current.visible).toBe(false);
    expect(result.current.letter).toBeNull();
    act(() => result.current.show('B'));
    expect(result.current).toMatchObject({ letter: 'B', visible: true });
    act(() => jest.advanceTimersByTime(LETTER_HIDE_MS - 1));
    expect(result.current.visible).toBe(true);
    act(() => jest.advanceTimersByTime(1));
    expect(result.current.visible).toBe(false);
  });

  it('relance le délai à chaque déplacement et suit la lettre', () => {
    const { result } = renderHook(() => useLetterHint());
    act(() => result.current.show('B'));
    act(() => jest.advanceTimersByTime(600));
    act(() => result.current.show('C'));
    act(() => jest.advanceTimersByTime(600));
    expect(result.current).toMatchObject({ letter: 'C', visible: true });
    act(() => jest.advanceTimersByTime(200));
    expect(result.current.visible).toBe(false);
  });

  it('ne montre rien pour une lettre inconnue et ne laisse aucun minuteur après démontage', () => {
    const { result, unmount } = renderHook(() => useLetterHint());
    act(() => result.current.show('A'));
    act(() => result.current.show(null));
    expect(result.current.visible).toBe(false);
    act(() => result.current.show('D'));
    unmount();
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe('LetterIndicator', () => {
  const settled = (system: { reduceMotion: boolean; highContrast: boolean }) => {
    const provider = {
      reduceMotion: async () => system.reduceMotion,
      highContrast: async () => system.highContrast,
    };
    const storage = { getItem: async () => null, setItem: async () => undefined } as never;
    return (letter: string | null, visible: boolean) => (
      <AccessibilityProvider storage={storage} system={provider}>
        <LetterIndicator letter={letter} visible={visible} />
      </AccessibilityProvider>
    );
  };

  const HIDDEN = { includeHiddenElements: true };
  const indicator = () => screen.getByTestId('letter-indicator', HIDDEN);

  it('n’affiche rien sans lettre', async () => {
    render(settled({ reduceMotion: false, highContrast: false })(null, true));
    expect(screen.queryByTestId('letter-indicator', HIDDEN)).toBeNull();
  });

  it('mouvement réduit : aucun fondu, la valeur saute à 0 ou 1', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    const setValue = jest.spyOn(Animated.Value.prototype, 'setValue');
    const view = settled({ reduceMotion: true, highContrast: false });
    const { rerender } = render(view('E', false));
    await act(async () => undefined);
    timing.mockClear();
    rerender(view('E', true));
    await act(async () => undefined);
    expect(screen.getByTestId('letter-indicator-text', HIDDEN).props.children).toBe('E');
    expect(setValue).toHaveBeenLastCalledWith(1);
    rerender(view('E', false));
    await act(async () => undefined);
    expect(setValue).toHaveBeenLastCalledWith(0);
    expect(timing).not.toHaveBeenCalled();
    timing.mockRestore();
    setValue.mockRestore();
  });

  it('mouvement normal : fondu de 150 ms', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    const view = settled({ reduceMotion: false, highContrast: false });
    const { rerender } = render(view('E', false));
    await act(async () => undefined);
    rerender(view('E', true));
    await act(async () => undefined);
    expect(timing).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 1, duration: motion.letter.fadeMs }),
    );
    expect(motion.letter.fadeMs).toBe(150);
    timing.mockRestore();
  });

  it('contraste renforcé : fond plein et contour blanc', async () => {
    render(settled({ reduceMotion: true, highContrast: true })('A', true));
    await act(async () => undefined);
    const style = StyleSheet.flatten(indicator().props.style);
    expect(style.backgroundColor).toBe(colors.bg);
    expect(style.borderColor).toBe(colors.focusRing);
  });

  it('ne capte ni focus ni lecteur d’écran', async () => {
    render(settled({ reduceMotion: true, highContrast: false })('A', true));
    await act(async () => undefined);
    expect(indicator().props.pointerEvents).toBe('none');
    expect(indicator().props.importantForAccessibility).toBe('no-hide-descendants');
    expect(indicator().props.accessibilityElementsHidden).toBe(true);
    expect(indicator().props.accessible).toBe(false);
    expect(screen.queryByTestId('letter-indicator')).toBeNull();
    expect(screen.queryByText('A')).toBeNull();
  });
});
