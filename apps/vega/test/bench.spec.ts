import {
  ACCUEIL_CYCLE,
  ACCUEIL_HOLD_CYCLE,
  GRILLE_HOLD_CYCLE,
  GRILLE_HOLD_MOVIES,
  HOLD_GAP_MS,
  HOLD_SCENES,
  ACCUEIL_STEP_MS,
  PLAN,
  SELECTED_MS,
  scenesFor,
  totalMs,
} from '../src/bench/plan';

function sourceExts(bench: string | undefined): string[] {
  return require('../bench-exts')(
    bench === undefined ? {} : {LUCARNE_BENCH: bench},
  );
}

describe('écran de mesure (ticket 07.1)', () => {
  it('est absent du build de production : le module par défaut ne donne aucun écran', () => {
    expect(require('../src/bench').BenchScreen).toBeNull();
  });

  it('n’entre dans le paquet que si LUCARNE_BENCH=1', () => {
    expect(sourceExts(undefined)).toEqual([]);
    expect(sourceExts('0')).toEqual([]);
    expect(sourceExts('1')).toEqual(['bench.tsx', 'bench.ts']);
  });

  it('le module du build de mesure expose l’écran', () => {
    expect(typeof require('../src/bench/index.bench').BenchScreen).toBe(
      'function',
    );
  });

  it('chaque scène a un identifiant unique et la durée totale reste sous 3 minutes', () => {
    const ids = PLAN.map((scene) => scene.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(totalMs()).toBeLessThanOrEqual(180000);
  });

  it('sans sélection, toutes les scènes jouent ; avec une sélection, une seule scène dure SELECTED_MS', () => {
    expect(require('../src/bench/selection').SELECTED_SCENE).toBeNull();
    expect(scenesFor(null)).toBe(PLAN);
    const only = scenesFor('backdrop');
    expect(only.map((scene) => scene.id)).toEqual(['backdrop']);
    expect(only[0].durationMs).toBe(SELECTED_MS);
    expect(() => scenesFor('inconnue')).toThrow('scène inconnue');
  });

  it('scène accueil : chaque cycle repart de la barre du haut, revient à sa carte de départ et laisse au hero le temps de changer', () => {
    expect(PLAN.map((scene) => scene.id)).toContain('accueil');
    const keys = ACCUEIL_CYCLE.map((step) => step.key);
    expect(keys.slice(0, 4)).toEqual(['up', 'up', 'up', 'up']);
    expect(keys[4]).toBe('down');
    expect(keys.filter((key) => key === 'right')).toHaveLength(3);
    expect(keys.filter((key) => key === 'left')).toHaveLength(3);
    expect(keys.filter((key) => key === 'down')).toHaveLength(3);
    const hero = require('@lucarne/shared-ui').motion.hero;
    expect(ACCUEIL_STEP_MS).toBeGreaterThan(hero.delayMs + hero.durationMs);
    const cycleMs = ACCUEIL_CYCLE.reduce((sum, step) => sum + step.waitMs, 0);
    expect(cycleMs).toBeLessThan(PLAN[PLAN.length - 1].durationMs);
  });

  it('scènes accueil-hold et grille-hold : hors du plan par défaut, sélectionnables seules, touche tenue à 120 ms', () => {
    expect(HOLD_SCENES.map((scene) => scene.id)).toEqual([
      'accueil-hold',
      'grille-hold',
    ]);
    expect(PLAN.map((scene) => scene.id)).not.toContain('accueil-hold');
    expect(PLAN.map((scene) => scene.id)).not.toContain('grille-hold');
    expect(scenesFor('accueil-hold')[0].durationMs).toBe(SELECTED_MS);
    expect(scenesFor('grille-hold')[0].durationMs).toBe(SELECTED_MS);
    expect(HOLD_GAP_MS).toBe(120);
    const right = ACCUEIL_HOLD_CYCLE.filter((step) => step.key === 'right');
    expect(right).toHaveLength(50);
    expect(right.every((step) => step.waitMs === HOLD_GAP_MS)).toBe(true);
    const down = ACCUEIL_HOLD_CYCLE.filter((step) => step.key === 'down');
    expect(down.length).toBeGreaterThan(25);
    const gridDown = GRILLE_HOLD_CYCLE.filter((step) => step.key === 'down');
    const gridUp = GRILLE_HOLD_CYCLE.filter((step) => step.key === 'up');
    expect(gridDown.length * HOLD_GAP_MS).toBeGreaterThanOrEqual(8000);
    expect(gridUp.length * HOLD_GAP_MS).toBeGreaterThanOrEqual(8000);
    expect(GRILLE_HOLD_MOVIES).toBe(400);
  });

  it('les scènes de maintien restent hors du paquet de production : le module de mesure seul les importe', () => {
    expect(require('../src/bench').BenchScreen).toBeNull();
  });
});
