import 'react-native';
import * as React from 'react';
import {act, render, screen, within} from '@testing-library/react-native';
import {SpatialNavigationRoot} from 'react-tv-space-navigation';
import {configureRemoteControl} from '@lucarne/shared-ui';
import RemoteControlManager from '@lucarne/shared-ui/src/app/remote-control/RemoteControlManager';
import {
  GRID_COLUMNS,
  LibraryContentView,
} from '@lucarne/shared-ui/src/screens/LibraryContent';

type HwCallback = (component: unknown, event: Record<string, unknown>) => void;

const hardware: {callback?: HwCallback} = {};

jest.mock('react-native/Libraries/TV/TVEventHandler', () => {
  return class {
    enable(_component: unknown, callback: HwCallback) {
      hardware.callback = callback;
    }
    disable() {
      hardware.callback = undefined;
    }
  };
});

jest.mock('@lucarne/shared-ui/src/plex/useLanguageBadges', () => ({
  useLanguageBadges: () => [],
}));

jest.mock('@lucarne/shared-ui/src/components/PlexImage', () => ({
  __esModule: true,
  default: () => null,
}));

jest.setTimeout(60000);

configureRemoteControl();

const TOTAL = GRID_COLUMNS * 30;

const libraryOf = (kind: 'movie' | 'show', count: number) =>
  Array.from({length: count}, (_, i) => ({
    ratingKey: String(i),
    type: kind,
    title:
      i % 3 === 0
        ? 'A.I. Intelligence artificielle, le film de Steven Spielberg'
        : `Titre ${i}`,
    year: 1990 + (i % 30),
    duration: kind === 'movie' ? 7_200_000 : null,
    childCount: kind === 'show' ? 3 : null,
    viewOffset: i % 5 === 0 ? 600_000 : null,
    thumb: `/library/metadata/${i}/thumb/1`,
    media: [],
  }));

const items = libraryOf('movie', TOTAL);

const stateOf = (kind: 'movie' | 'show', count: number) =>
  ({status: 'ready', items: libraryOf(kind, count)}) as never;

const viewOf = (kind: 'movie' | 'show', count: number) => (
  <SpatialNavigationRoot>
    <LibraryContentView
      kind={kind}
      state={stateOf(kind, count)}
      onOpen={jest.fn()}
      onLoadMore={jest.fn()}
      onRetry={jest.fn()}
      onChangeServer={jest.fn()}
    />
  </SpatialNavigationRoot>
);

let clock = 1_000_000;

beforeEach(() => {
  clock += 60_000;
  jest.spyOn(Date, 'now').mockImplementation(() => clock);
});

afterEach(() => {
  jest.restoreAllMocks();
});

const wrappedView = (count: number) => {
  const border = {current: null as null | ((direction: never) => void)};
  return (
    <SpatialNavigationRoot
      onDirectionHandledWithoutMovement={(direction) =>
        border.current?.(direction as never)
      }>
      <LibraryContentView
        kind="movie"
        state={stateOf('movie', count)}
        onOpen={jest.fn()}
        onLoadMore={jest.fn()}
        onRetry={jest.fn()}
        onChangeServer={jest.fn()}
        borderRef={border as never}
      />
    </SpatialNavigationRoot>
  );
};

const send = (eventType: string, eventKeyAction?: number, afterMs = 0) =>
  act(() => {
    clock += afterMs;
    hardware.callback?.(null, {eventType, eventKeyAction});
  });

const press = (eventType: string) => {
  send(eventType, 0);
  send(eventType, 1);
};

const focused = (): number[] =>
  items
    .map((_, i) => i)
    .filter((i) => {
      const nodes = screen.queryAllByTestId(`library-card-${i}`);
      return (
        nodes.length > 0 &&
        within(nodes[0]).queryByTestId('focus-lift') !== null
      );
    });

describe('grille sur Vega : une pression, une rangée', () => {
  it('Bas puis Haut déplacent le focus d’une seule rangée', async () => {
    render(viewOf('movie', TOTAL));
    await screen.findByTestId('library-grid');
    expect(focused()).toEqual([0]);
    press('down');
    expect(focused()).toEqual([GRID_COLUMNS]);
    press('down');
    expect(focused()).toEqual([GRID_COLUMNS * 2]);
    press('up');
    expect(focused()).toEqual([GRID_COLUMNS]);
  });

  it.each([
    ['movie', 'Films'],
    ['show', 'Séries'],
  ] as const)(
    '%s (%s) : descendre puis remonter de 25 rangées passe par chaque rangée, même quand la page suivante arrive',
    async (kind, _label) => {
      const view = render(viewOf(kind, GRID_COLUMNS * 20));
      await screen.findByTestId('library-grid');
      const seen: number[] = [];
      for (let row = 1; row <= 25; row += 1) {
        press('down');
        seen.push(focused()[0]);
        if (row === 12) {
          view.rerender(viewOf(kind, GRID_COLUMNS * 30));
        }
      }
      expect(seen).toEqual(
        Array.from({length: 25}, (_, i) => (i + 1) * GRID_COLUMNS),
      );
      const back: number[] = [];
      for (let row = 24; row >= 0; row -= 1) {
        press('up');
        back.push(focused()[0]);
      }
      expect(back).toEqual(
        Array.from({length: 25}, (_, i) => (24 - i) * GRID_COLUMNS),
      );
    },
  );
});

describe('grille sur Vega : un appui un peu long ne saute pas de rangée', () => {
  it('appui de 250 ms avec un premier repeat : une seule rangée', async () => {
    render(viewOf('movie', TOTAL));
    await screen.findByTestId('library-grid');
    send('down', 0);
    send('down', 0, 250);
    send('down', 1, 20);
    expect(focused()).toEqual([GRID_COLUMNS]);
  });

  it('touche maintenue : le défilement continu reprend après 500 ms', async () => {
    render(viewOf('movie', TOTAL));
    await screen.findByTestId('library-grid');
    send('down', 0);
    send('down', 0, 250);
    send('down', 0, 320);
    send('down', 0, 200);
    send('down', 1, 20);
    expect(focused()).toEqual([GRID_COLUMNS * 3]);
  });
});

describe('télécommande Vega : un appui, une touche', () => {
  const emitted = (
    events: [string, number | undefined, number?][],
  ): string[] => {
    const keys: string[] = [];
    const listener = RemoteControlManager.addNavigationListener((key) =>
      keys.push(key),
    );
    events.forEach(([type, action, after]) => send(type, action, after));
    RemoteControlManager.removeNavigationListener(listener);
    return keys;
  };

  it('appui puis relâchement : une touche', () => {
    expect(
      emitted([
        ['down', 0],
        ['down', 1, 150],
      ]),
    ).toHaveLength(1);
  });

  it('un repeat dans les 500 ms est ignoré', () => {
    expect(
      emitted([
        ['down', 0],
        ['down', 0, 250],
        ['down', 1, 20],
      ]),
    ).toHaveLength(1);
  });

  it('maintenue : une touche à chaque repeat après 500 ms', () => {
    expect(
      emitted([
        ['down', 0],
        ['down', 0, 250],
        ['down', 0, 320],
        ['down', 0, 200],
        ['down', 1, 20],
      ]),
    ).toHaveLength(3);
  });

  it('un nouvel appui après le relâchement repart de zéro', () => {
    expect(
      emitted([
        ['down', 0],
        ['down', 1, 100],
        ['down', 0, 100],
        ['down', 0, 250],
        ['down', 1, 20],
      ]),
    ).toHaveLength(2);
  });

  it('deux touches différentes ne se masquent pas', () => {
    expect(
      emitted([
        ['down', 0],
        ['right', 0, 50],
        ['down', 1, 50],
        ['right', 1, 50],
      ]),
    ).toHaveLength(2);
  });

  it('un relâchement perdu ne bloque pas la touche', () => {
    expect(
      emitted([
        ['down', 0],
        ['down', 0, 5000],
        ['down', 1, 20],
      ]),
    ).toHaveLength(2);
  });

  it('événements sans action : une touche chacun', () => {
    expect(
      emitted([
        ['down', undefined],
        ['down', undefined, 100],
        ['up', undefined, 100],
      ]),
    ).toHaveLength(3);
  });
});

describe('grille sur Vega : retour à la ligne sans plantage', () => {
  it('Droite en fin de rangée passe à la rangée suivante', async () => {
    render(wrappedView(GRID_COLUMNS * 3));
    await screen.findByTestId('library-grid');
    for (let i = 0; i < GRID_COLUMNS - 1; i += 1) press('right');
    expect(focused()).toEqual([GRID_COLUMNS - 1]);
    press('right');
    expect(focused()).toEqual([GRID_COLUMNS]);
  });

  it('Droite sur la dernière affiche montée de 320 ne plante pas', async () => {
    render(wrappedView(320));
    await screen.findByTestId('library-grid');
    for (let row = 0; row < 5; row += 1) press('down');
    for (let i = 0; i < GRID_COLUMNS - 1; i += 1) press('right');
    const before = focused();
    expect(before).toHaveLength(1);
    expect(() => press('right')).not.toThrow();
    const after = focused();
    expect(after.length).toBeLessThanOrEqual(1);
    if (after.length === 1) expect(after[0]).toBe(before[0] + 1);
    press('down');
    expect(focused()).toHaveLength(1);
  });
});

describe('grille sur Vega : journal LUCARNE_NAV', () => {
  const navLines = (spy: jest.SpyInstance) =>
    spy.mock.calls
      .map((call) => String(call[0]))
      .filter((line) => line.startsWith('LUCARNE_NAV '))
      .map((line) => JSON.parse(line.slice('LUCARNE_NAV '.length)));

  it('une ligne par déplacement, avec la touche, l’appui et les cases', async () => {
    const info = jest
      .spyOn(console, 'info')
      .mockImplementation(() => undefined);
    render(viewOf('movie', TOTAL));
    await screen.findByTestId('library-grid');
    info.mockClear();
    send('down', 0);
    send('down', 1, 120);
    send('down', 0, 100);
    send('down', 1, 120);
    const moves = navLines(info).filter((line) => line.to !== undefined);
    expect(moves).toHaveLength(2);
    expect(moves[0]).toMatchObject({
      key: 'Down',
      source: 'remote',
      action: 'down',
      from: '0:0',
      to: '1:0',
      rows: 1,
    });
    expect(moves[1]).toMatchObject({from: '1:0', to: '2:0', rows: 1});
    expect(moves[1].press).toBe(moves[0].press + 1);
    expect(moves[0].ms).toBeGreaterThanOrEqual(0);
    expect(JSON.stringify(moves)).not.toMatch(/Film|Titre|ratingKey/);
  });

  it('un repeat ignoré est journalisé sans déplacement', async () => {
    const info = jest
      .spyOn(console, 'info')
      .mockImplementation(() => undefined);
    render(viewOf('movie', TOTAL));
    await screen.findByTestId('library-grid');
    info.mockClear();
    send('down', 0);
    send('down', 0, 250);
    send('down', 1, 20);
    const lines = navLines(info);
    expect(
      lines.filter((line) => line.action === 'ignored-repeat'),
    ).toHaveLength(1);
    expect(lines.filter((line) => line.to !== undefined)).toHaveLength(1);
  });
});

describe('grille et lecteur : même livraison Vega', () => {
  it('appui, repeats, relâchement : le lecteur reçoit tout, la grille filtre le premier repeat', async () => {
    render(viewOf('movie', TOTAL));
    await screen.findByTestId('library-grid');
    const downs: string[] = [];
    const ups: string[] = [];
    const down = RemoteControlManager.addKeydownListener((key) =>
      downs.push(key),
    );
    const up = RemoteControlManager.addKeyupListener((key) => ups.push(key));
    send('down', 0);
    send('down', 0, 250);
    send('down', 0, 320);
    send('down', 0, 200);
    send('down', 1, 20);
    RemoteControlManager.removeKeydownListener(down);
    RemoteControlManager.removeKeyupListener(up);
    expect(downs).toHaveLength(4);
    expect(ups).toHaveLength(1);
    expect(focused()).toEqual([GRID_COLUMNS * 3]);
  });

  it('un relâchement perdu : l’appui suivant compte comme un nouvel appui', async () => {
    render(viewOf('movie', TOTAL));
    await screen.findByTestId('library-grid');
    send('down', 0);
    send('down', 0, 5000);
    send('down', 0, 250);
    send('down', 1, 20);
    expect(focused()).toEqual([GRID_COLUMNS * 2]);
  });
});
