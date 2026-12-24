export type SceneId =
  | 'row-plain'
  | 'row-shadow-live'
  | 'row-shadow-png'
  | 'backdrop'
  | 'material-blur-radius'
  | 'material-plex-blur'
  | 'accueil'
  | 'accueil-hold'
  | 'grille-hold';

export interface Scene {
  id: SceneId;
  durationMs: number;
  title: string;
}

export const ROW_MS = 30000;
export const STILL_MS = 15000;
export const STEP_MS = 600;
export const FOCUS_MS = 200;
export const CROSSFADE_MS = 400;
export const CROSSFADE_EVERY_MS = 3000;
export const CARDS = 6;
export const SETTLE_MS = 3000;

export const PLAN: readonly Scene[] = [
  {
    id: 'row-plain',
    durationMs: ROW_MS,
    title: 'Rangée sans ombre, échelle 1,10',
  },
  {id: 'row-shadow-live', durationMs: ROW_MS, title: 'Rangée, ombre vivante'},
  {id: 'row-shadow-png', durationMs: ROW_MS, title: 'Rangée, ombre en PNG'},
  {
    id: 'backdrop',
    durationMs: STILL_MS,
    title: 'Fond 1280 × 720, deux voiles, fondu enchaîné',
  },
  {
    id: 'material-blur-radius',
    durationMs: STILL_MS,
    title: 'Matériau, blurRadius local',
  },
  {
    id: 'material-plex-blur',
    durationMs: STILL_MS,
    title: 'Matériau, flou de Plex (blur=12)',
  },
  {
    id: 'accueil',
    durationMs: ROW_MS,
    title: '',
  },
];

export type AccueilKey = 'up' | 'down' | 'left' | 'right';

export interface AccueilStep {
  key: AccueilKey;
  waitMs: number;
}

export const ACCUEIL_RESET_MS = 300;
export const ACCUEIL_STEP_MS = 2000;

const reset = (key: AccueilKey): AccueilStep => ({
  key,
  waitMs: ACCUEIL_RESET_MS,
});
const settle = (key: AccueilKey): AccueilStep => ({
  key,
  waitMs: ACCUEIL_STEP_MS,
});

export const ACCUEIL_CYCLE: readonly AccueilStep[] = [
  reset('up'),
  reset('up'),
  reset('up'),
  reset('up'),
  settle('down'),
  settle('right'),
  settle('right'),
  settle('left'),
  settle('left'),
  settle('down'),
  settle('right'),
  settle('left'),
  settle('down'),
];

export const HOLD_GAP_MS = 120;
export const HOLD_SILENCE_MS = 3000;
export const ACCUEIL_HOLD_RIGHT_MS = 6000;
export const ACCUEIL_HOLD_DOWN_MS = 3000;
export const GRILLE_HOLD_DOWN_MS = 8000;
export const GRILLE_HOLD_UP_MS = 8000;
export const GRILLE_HOLD_SILENCE_MS = 2000;

export const HOLD_SCENES: readonly Scene[] = [
  {id: 'accueil-hold', durationMs: ROW_MS, title: ''},
  {id: 'grille-hold', durationMs: ROW_MS, title: ''},
];

export type HoldKey = AccueilKey;

export interface HoldStep {
  key: HoldKey;
  waitMs: number;
}

export const holdRun = (
  key: HoldKey,
  durationMs: number,
  gapMs = HOLD_GAP_MS,
): HoldStep[] =>
  Array.from({length: Math.round(durationMs / gapMs)}, () => ({
    key,
    waitMs: gapMs,
  }));

const hold = (key: HoldKey, waitMs: number): HoldStep => ({key, waitMs});

export const ACCUEIL_HOLD_CYCLE: readonly HoldStep[] = [
  ...ACCUEIL_CYCLE.slice(0, 4),
  settle('down'),
  ...holdRun('right', ACCUEIL_HOLD_RIGHT_MS),
  hold('left', HOLD_SILENCE_MS),
  ...holdRun('down', ACCUEIL_HOLD_DOWN_MS),
  hold('up', HOLD_SILENCE_MS),
];

export const GRILLE_HOLD_CYCLE: readonly HoldStep[] = [
  hold('down', GRILLE_HOLD_SILENCE_MS),
  ...holdRun('down', GRILLE_HOLD_DOWN_MS),
  hold('down', GRILLE_HOLD_SILENCE_MS),
  ...holdRun('up', GRILLE_HOLD_UP_MS),
  hold('up', GRILLE_HOLD_SILENCE_MS),
];

export const GRILLE_HOLD_MOVIES = 400;

export const totalMs = (plan: readonly Scene[] = PLAN): number =>
  SETTLE_MS + plan.reduce((sum, scene) => sum + scene.durationMs, 0);

export const SELECTED_MS = 120000;

export function scenesFor(selected: string | null): readonly Scene[] {
  if (selected === null) return PLAN;
  const scene = [...PLAN, ...HOLD_SCENES].find(
    (entry) => entry.id === selected,
  );
  if (!scene) throw new Error(`scène inconnue : ${selected}`);
  return [{...scene, durationMs: SELECTED_MS}];
}
