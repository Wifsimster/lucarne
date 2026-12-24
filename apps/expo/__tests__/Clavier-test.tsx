import React, { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text, View } from 'react-native';
import { SpatialNavigationRoot, SpatialNavigationView } from 'react-tv-space-navigation';
import FocusablePressable from '@lucarne/shared-ui/src/components/FocusablePressable';
import { SEARCH_MAX_CHARS } from '@lucarne/plex';
import SearchKeyboard from '@lucarne/shared-ui/src/components/SearchKeyboard';
import { applyAction, applyLetter, keyEnabled, webKeyToToken } from '@lucarne/shared-ui/src/components/searchKeys';
import RemoteControlManager from '@lucarne/shared-ui/src/app/remote-control/RemoteControlManager';
import { copy } from '@lucarne/shared-ui/src/copy';
import { expectMicroCopyOf } from '../test-support/microCopy';
import {
  SupportedKeys,
  expectFocused,
  expectNotFocused,
  isFocused,
  press,
  pressAll,
  times,
} from '../test-support/remote';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

const mockLift = jest.fn();
jest.mock('@lucarne/shared-ui/src/components/useLift', () => {
  const actual = jest.requireActual('@lucarne/shared-ui/src/components/useLift');
  return { ...actual, useLift: (...args: unknown[]) => (mockLift(), actual.useLift(...args)) };
});

const { Right, Left, Up, Down, Enter } = SupportedKeys;

interface HarnessProps {
  initial?: string;
  onLeave?: () => void;
  onValue?: (value: string) => void;
  focusKey?: number;
}

function Harness({ initial = '', onLeave, onValue, focusKey }: HarnessProps) {
  const [value, setValue] = useState(initial);
  return (
    <SpatialNavigationRoot>
      <View>
        <SearchKeyboard
          value={value}
          focusKey={focusKey}
          onChange={(next) => {
            onValue?.(next);
            setValue(next);
          }}
          onFocusLeaveRight={onLeave}
        />
        <Text testID="champ">{value}</Text>
      </View>
    </SpatialNavigationRoot>
  );
}

const pressLater = (key: SupportedKeys) => act(async () => RemoteControlManager.emitKeyDown(key));

const champ = () => screen.getByTestId('champ').props.children as string;

describe('clavier de recherche : parcours', () => {
  it('donne le focus à A au départ', () => {
    render(<Harness />);
    expectFocused('A');
  });

  it('5 appuis à droite atteignent F, le suivant ne bouge pas et prévient la sortie à droite', async () => {
    const onLeave = jest.fn();
    render(<Harness onLeave={onLeave} />);
    for (let i = 0; i < 5; i += 1) await pressLater(Right);
    expectFocused('F');
    expect(onLeave).not.toHaveBeenCalled();
    await pressLater(Right);
    expectFocused('F');
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('ne prévient pas la sortie à droite en arrivant sur la touche du bord', async () => {
    const onLeave = jest.fn();
    render(<Harness onLeave={onLeave} />);
    for (let i = 0; i < 5; i += 1) await pressLater(Right);
    expectFocused('F');
    expect(onLeave).not.toHaveBeenCalled();
  });

  it('de A, 6 appuis vers le bas atteignent Espace, le suivant ne bouge pas', () => {
    render(<Harness initial="a" />);
    pressAll(times(Down, 6));
    expectFocused('Espace');
    press(Down);
    expectFocused('Espace');
  });

  it('sans piège de focus : de la touche la plus basse, on remonte et on revient à A', () => {
    render(<Harness initial="a" />);
    pressAll(times(Down, 6));
    pressAll(times(Right, 2));
    expectFocused('Tout effacer');
    pressAll(times(Up, 6));
    pressAll(times(Left, 6));
    expectFocused('A');
  });

  it('garde la colonne en descendant et prend la touche large sous elle', () => {
    render(<Harness initial="a" />);
    pressAll(times(Right, 4));
    pressAll(times(Down, 6));
    expectFocused('Tout effacer');
  });

  it('revient à la dernière touche quittée par la droite', () => {
    render(
      <SpatialNavigationRoot>
        <SpatialNavigationView direction="horizontal">
          <SearchKeyboard value="" onChange={() => {}} />
          <FocusablePressable text="Résultat" onSelect={() => {}} />
        </SpatialNavigationView>
      </SpatialNavigationRoot>,
    );
    pressAll([...times(Down, 2), ...times(Right, 5)]);
    expectFocused('R');
    press(Right);
    expectFocused('Résultat');
    press(Left);
    expectFocused('R');
  });
});

describe('clavier de recherche : saisie', () => {
  it('OK sur E, T, E donne ete', () => {
    const onValue = jest.fn();
    render(<Harness onValue={onValue} />);
    pressAll(times(Right, 4));
    press(Enter);
    pressAll([...times(Down, 3), ...times(Left, 3)]);
    expectFocused('T');
    press(Enter);
    pressAll([...times(Up, 3), ...times(Right, 3)]);
    expectFocused('E');
    press(Enter);
    expect(champ()).toBe('ete');
    expect(onValue.mock.calls.map((c) => c[0])).toEqual(['e', 'et', 'ete']);
  });

  it('Espace est éteint en début de saisie, nommé et sorti de la navigation', () => {
    render(<Harness />);
    expect(screen.getByTestId('key-space').props.accessibilityState).toEqual({ disabled: true });
    pressAll(times(Down, 6));
    expectFocused('4');
    press(Down);
    expectFocused('4');
    expect(champ()).toBe('');
  });

  it('Espace après une lettre ajoute une espace, puis s’éteint et le focus passe à A', () => {
    render(<Harness initial="ab" />);
    pressAll(times(Down, 6));
    expectFocused('Espace');
    press(Enter);
    expect(champ()).toBe('ab ');
    expectFocused('A');
    expect(keyEnabled('space', 'ab ')).toBe(false);
  });

  it('Supprimer retire la dernière lettre, Tout effacer vide le champ', () => {
    render(<Harness initial="abc" />);
    pressAll([...times(Down, 6), Right]);
    expectFocused('Supprimer');
    press(Enter);
    expect(champ()).toBe('ab');
    expectFocused('Supprimer');
    press(Right);
    expectFocused('Tout effacer');
    press(Enter);
    expect(champ()).toBe('');
    expectFocused('A');
  });

  it('Supprimer s’éteint quand le champ devient vide, et le focus revient sur A', () => {
    render(<Harness initial="a" />);
    pressAll([...times(Down, 6), Right]);
    press(Enter);
    expect(champ()).toBe('');
    expectFocused('A');
    expect(screen.getByTestId('key-delete').props.accessibilityState).toEqual({ disabled: true });
    expect(screen.getByTestId('key-clear').props.accessibilityState).toEqual({ disabled: true });
  });

  it('garde le focus sur Supprimer quand seule Espace change d’état', () => {
    render(<Harness initial="ab " />);
    pressAll([...times(Down, 6)]);
    expect(isFocused('Supprimer')).toBe(true);
    press(Enter);
    expect(champ()).toBe('ab');
    expectFocused('Supprimer');
  });

  it('les lettres restent sans effet à 60 caractères', () => {
    render(<Harness initial={'a'.repeat(SEARCH_MAX_CHARS)} />);
    press(Enter);
    expect(champ()).toHaveLength(SEARCH_MAX_CHARS);
    expect(applyLetter('a'.repeat(SEARCH_MAX_CHARS), 'B')).toBe('a'.repeat(SEARCH_MAX_CHARS));
    expect(applyAction('a'.repeat(SEARCH_MAX_CHARS), 'space')).toBe('a'.repeat(SEARCH_MAX_CHARS));
  });

  it('une frappe très rapide (20 OK dans une boucle) donne la bonne chaîne', () => {
    render(<Harness />);
    act(() => {
      for (let i = 0; i < 20; i += 1) press(Enter);
    });
    expect(champ()).toBe('a'.repeat(20));
  });

  it('un seul bouton nommé par action, avec son nom lu', () => {
    render(<Harness initial="a" />);
    expect(screen.getAllByRole('button')).toHaveLength(36 + 3);
    for (const name of ['A', 'Z', '0', '9', 'Espace', 'Supprimer la dernière lettre', 'Tout effacer']) {
      expect(screen.getAllByLabelText(name)).toHaveLength(1);
    }
  });

  it('respecte la micro-copie', () => {
    render(<Harness initial="a" />);
    const labels = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel as string);
    expectMicroCopyOf(labels);
    expectMicroCopyOf(Object.values(copy.search.keys).flatMap((k) => [k.label, k.name]));
  });

  it('ne redessine pas les touches de lettres quand la saisie change', () => {
    render(<Harness />);
    press(Enter);
    const before = mockLift.mock.calls.length;
    press(Enter);
    press(Enter);
    expect(champ()).toBe('aaa');
    expect(mockLift.mock.calls.length - before).toBe(0);
  });

  it('une première lettre ne redessine que les trois touches du bas', () => {
    render(<Harness />);
    const before = mockLift.mock.calls.length;
    press(Enter);
    expect(mockLift.mock.calls.length - before).toBeLessThanOrEqual(3);
  });

  it('la touche focus se redessine seule quand le focus bouge', () => {
    render(<Harness />);
    const before = mockLift.mock.calls.length;
    press(Right);
    expect(mockLift.mock.calls.length - before).toBeLessThanOrEqual(2);
    expectNotFocused('A');
  });
});

describe('activation par le lecteur d’écran', () => {
  it('20 activations d’affilée (la première donne le focus) donnent 19 lettres et ne relisent pas nativeEvent après le retour du gestionnaire', () => {
    render(<Harness />);
    const events: { nativeEvent: { actionName: string } | null }[] = [];
    for (let i = 0; i < 20; i += 1) {
      const event: { nativeEvent: { actionName: string } | null } = { nativeEvent: { actionName: 'activate' } };
      events.push(event);
      fireEvent(screen.getByRole('button', { name: 'E' }), 'accessibilityAction', event);
      event.nativeEvent = null;
    }
    expect(champ()).toBe('e'.repeat(19));
  });
});

describe('saisie au clavier physique et règles pures', () => {
  it('traduit les touches du web', () => {
    const base = { ctrlKey: false, metaKey: false, altKey: false };
    expect(webKeyToToken({ ...base, key: 'e' })).toBe('E');
    expect(webKeyToToken({ ...base, key: '7' })).toBe('7');
    expect(webKeyToToken({ ...base, key: ' ' })).toBe('space');
    expect(webKeyToToken({ ...base, key: 'Backspace' })).toBe('delete');
    expect(webKeyToToken({ ...base, key: 'Enter' })).toBeNull();
    expect(webKeyToToken({ ...base, key: 'é' })).toBeNull();
    expect(webKeyToToken({ ...base, ctrlKey: true, key: 'a' })).toBeNull();
  });

  it('règles : espace, suppression, effacement', () => {
    expect(applyAction('', 'space')).toBe('');
    expect(applyAction('a ', 'space')).toBe('a ');
    expect(applyAction('a', 'space')).toBe('a ');
    expect(applyAction('', 'delete')).toBe('');
    expect(applyAction('ab', 'delete')).toBe('a');
    expect(applyAction('ab', 'clear')).toBe('');
    expect(applyLetter('a', 'B')).toBe('ab');
    expect(applyLetter('', '7')).toBe('7');
  });
});

describe('clavier de recherche : retour du focus', () => {
  it('un changement de focusKey ramène le focus sur la dernière touche', () => {
    const view = render(<Harness focusKey={0} />);
    pressAll(times(Right, 2));
    expectFocused('C');
    view.rerender(<Harness focusKey={1} />);
    expectFocused('C');
  });
});
