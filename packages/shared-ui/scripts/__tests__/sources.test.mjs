// Garde-fous statiques sur le code des écrans (node --test, sans dépendance) :
// - aucune couleur en dur hors du thème généré : tout vient de docs/identite/tokens.json ;
// - aucune taille en dur : les mesures passent par un jeton (ux(space.lg), textStyle('body')…) ;
// - aucun vouvoiement dans les chaînes du code (identite.md : « On tutoie ») ;
// - les couleurs des fichiers de configuration (app.json, index.html) sont celles des jetons.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildTheme, readTokens } from '../generate-theme.mjs';
import {
  codeLines,
  COLOR_RE,
  DURATION_RE,
  ENGLISH_RE,
  NON_NATIVE_DRIVER_RE,
  SCALED_LITERAL_RE,
  SIZE_RE,
  stringsOf,
  VOUS_RE,
} from './source-rules.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../..');
const { colors } = buildTheme(readTokens());

// Code qui rend quelque chose à l'écran. Le thème généré et les gestionnaires vidéo du modèle
// Amazon (sans interface) sont hors du périmètre.
const SOURCE_DIRS = ['packages/shared-ui/src', 'apps/vega/src'];
const SOURCE_FILES = ['apps/expo/App.tsx'];
const EXCLUDED = [/\/theme\/tokens\.ts$/, /\/theme\/fonts\.ts$/, /\/utils\//, /\/dev\/Apercu\.tsx$/];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

const files = [...SOURCE_DIRS.flatMap((d) => walk(resolve(root, d))), ...SOURCE_FILES.map((f) => resolve(root, f))]
  .filter((f) => !EXCLUDED.some((re) => re.test(f)))
  .map((path) => ({ path: relative(root, path), lines: readFileSync(path, 'utf8').split('\n') }));

function findAll(re) {
  const hits = [];
  for (const file of files) {
    for (const [n, line] of codeLines(file.lines)) {
      if (re.test(line)) hits.push(`${file.path}:${n}: ${line.trim()}`);
    }
  }
  return hits;
}

const SUBTLE_ON_PLAIN = [
  'packages/shared-ui/src/components/ChoiceButton.tsx',
  'packages/shared-ui/src/components/LetterRail.tsx',
  'packages/shared-ui/src/components/SearchKeyboard.tsx',
];

test('textSubtle reste sur les fonds unis : pastilles, rail A à Z, touches éteintes', () => {
  const hits = findAll(/colors\.textSubtle/).map((hit) => hit.split(':')[0]);
  assert.deepEqual([...new Set(hits)].sort(), SUBTLE_ON_PLAIN);
});

test('le périmètre couvre les écrans et composants', () => {
  const paths = files.map((f) => f.path);
  for (const p of [
    'packages/shared-ui/src/screens/HelloScreen.tsx',
    'packages/shared-ui/src/components/FocusablePressable.tsx',
    'packages/shared-ui/src/components/player/VideoOverlay.tsx',
  ]) {
    assert.ok(paths.includes(p), `${p} absent du périmètre`);
  }
});

test('aucune couleur en dur dans les écrans : seulement colors.* des jetons', () => {
  assert.deepEqual(findAll(COLOR_RE), [], 'couleur en dur : utiliser colors.<jeton>');
});

test('aucune taille en dur dans les écrans : chaque mesure passe par un jeton', () => {
  assert.deepEqual(findAll(SCALED_LITERAL_RE), [], 'mesure en dur passée à ux() : utiliser un jeton');
  assert.deepEqual(findAll(SIZE_RE), [], 'mesure en dur : utiliser ux(<jeton>)');
});

test('aucune durée en dur dans les écrans : motion.* ou une constante nommée', () => {
  assert.deepEqual(findAll(DURATION_RE), []);
});

test('aucune animation hors du pilote natif : transform et opacity seulement', () => {
  assert.deepEqual(findAll(NON_NATIVE_DRIVER_RE), []);
});

test('aucun vouvoiement dans les chaînes du code (on tutoie)', () => {
  const hits = [];
  for (const file of files) {
    for (const [n, line] of codeLines(file.lines)) {
      for (const s of stringsOf(line)) {
        if (VOUS_RE.test(s)) hits.push(`${file.path}:${n}: vouvoiement : ${s}`);
      }
    }
  }
  assert.deepEqual(hits, []);
});

// Les règles mordent : chaque cas « refusé » doit être détecté, chaque cas « permis » non.
const CASES = [
  [
    'couleur',
    COLOR_RE,
    ["backgroundColor: '#000',", "color: 'white',", "fill: 'rgba(0, 0, 0, 0.5)',", "color = 'red'"],
    ['backgroundColor: colors.bg,', "backgroundColor: 'transparent',", "testID: 'hello-screen',"],
  ],
  [
    'ux() littéral',
    SCALED_LITERAL_RE,
    ['height: ux(24),', 'marginEnd: scaledPixels(20),', 'width: ux(h * 2),'],
    ['height: ux(space.md),', 'width: ux(h * RATIO),', 'gap: ux(space.xxl + space.xl),'],
  ],
  [
    'taille',
    SIZE_RE,
    [
      'fontSize: 28,',
      'borderWidth: 0.5,',
      'marginEnd: -4,',
      'transform: [{ translateX: 4 }],',
      'shadowRadius: 12,',
      'elevation: 3,',
      '<ActivityIndicator size={24} />',
      'end: 96,',
    ],
    ['top: 0,', 'margin: 0.0,', 'height: ux(space.md),', 'size="large"', 'borderRadius: ux(radius.md),', 'flex: 1,'],
  ],
  [
    'durée',
    DURATION_RE,
    ['duration: 300,', '    }, 5000);', 'delay: 150,'],
    ['duration: motion.screen.durationMs,', '    }, HIDE_CONTROLS_MS);', 'duration: number;'],
  ],
  [
    'pilote natif',
    NON_NATIVE_DRIVER_RE,
    ['useNativeDriver: false,', '      useNativeDriver : false', 'toValue: 1, useNativeDriver:false'],
    ['useNativeDriver: true,', 'useNativeDriver: NATIVE_DRIVER,', 'useNativeDriver: Platform.OS !== "web"'],
  ],
  [
    'vouvoiement',
    VOUS_RE,
    [
      'Ouvrez plex.tv/link',
      'Veuillez patienter',
      'Vérifiez votre réseau',
      'Cliquez ici',
      'Réessayez',
      'Vous êtes relié',
    ],
    ['Ouvre plex.tv/link', 'Vérifie que l’ordinateur est allumé', 'Réessayer', 'Choisis un film', 'Tu es relié'],
  ],
  [
    'anglais',
    ENGLISH_RE,
    ['Play', 'Continue Watching', 'Movies', 'TV Shows', 'OK', 'Exit', 'Live'],
    ['Reprendre', 'Quitter', 'Commencer', 'Films', 'Séries', 'À suivre', 'Pause'],
  ],
];

for (const [name, re, refused, allowed] of CASES) {
  test(`la règle « ${name} » mord`, () => {
    for (const line of refused) assert.ok(re.test(line), `${name} : « ${line} » devrait être refusé`);
    for (const line of allowed) assert.ok(!re.test(line), `${name} : « ${line} » devrait passer`);
  });
}

test('les commentaires ne comptent pas, le code après un bloc oui', () => {
  const lines = [
    '  // #FFFFFF en commentaire',
    '  /* fontSize: 28',
    "  */ color: 'white',",
    "  url: 'https://x', // 24 px",
  ];
  const hits = codeLines(lines).filter(([, l]) => COLOR_RE.test(l) || SIZE_RE.test(l));
  assert.deepEqual(
    hits.map(([n]) => n),
    [3],
  );
});

for (const name of ['Ecrans-test.tsx', 'Navigation-test.tsx']) {
  test(`le test de rendu (${name}) applique les mêmes règles de micro-copie`, () => {
    const rendu = readFileSync(resolve(root, 'apps/expo/__tests__', name), 'utf8');
    assert.ok(rendu.includes(VOUS_RE.source), `VOUVOIEMENT de ${name} diffère de VOUS_RE`);
    assert.ok(rendu.includes(ENGLISH_RE.source), `ANGLAIS de ${name} diffère de ENGLISH_RE`);
  });
}

test('les couleurs de app.json et du gabarit web sont celles des jetons', () => {
  const app = JSON.parse(readFileSync(resolve(root, 'apps/expo/app.json'), 'utf8')).expo;
  assert.equal(app.backgroundColor.toUpperCase(), colors.bg);
  assert.equal(app.web.backgroundColor.toUpperCase(), colors.bg);
  const html = readFileSync(resolve(root, 'apps/expo/public/index.html'), 'utf8');
  const hexes = [...html.matchAll(/#[0-9a-fA-F]{6}\b/g)].map(([h]) => h.toUpperCase());
  assert.ok(hexes.length > 0);
  for (const hex of hexes) assert.equal(hex, colors.bg, `index.html : ${hex} n'est pas colors.bg`);
  assert.match(html, /<html lang="fr">/, 'index.html doit déclarer la langue française');
});
