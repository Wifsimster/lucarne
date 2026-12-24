#!/usr/bin/env node
// Génère src/theme/tokens.ts et src/theme/fonts.ts à partir de docs/identite/tokens.json,
// copie le logotype de docs/identite/logo/ dans src/assets/images/, et les polices de
// src/assets/fonts/ dans apps/vega/assets/fonts/ (polices embarquées dans le .vpkg).
//
//   node scripts/generate-theme.mjs          écrit les fichiers
//   node scripts/generate-theme.mjs --check  échoue (code 1) si un fichier diffère de sa source
//
// Les jetons et docs/identite/ sont la seule source : on ne modifie jamais ces fichiers à la main.
// Toutes les mesures restent en ux (écran de référence 1920×1080) ; src/theme/index.ts
// les fait passer par scaledPixels.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const TOKENS_PATH = resolve(here, '../../../docs/identite/tokens.json');
export const OUTPUT_PATH = resolve(here, '../src/theme/tokens.ts');
export const FONTS_PATH = resolve(here, '../src/theme/fonts.ts');
// [source dans docs/identite, copie dans shared-ui]
export const COPIED_ASSETS = [
  [
    resolve(here, '../../../docs/identite/logo/lucarne-logo.png'),
    resolve(here, '../src/assets/images/lucarne-logo.png'),
  ],
];
// Vega ne passe pas par expo-font : le moteur de texte de la clé lit les polices de l'appli dans
// <paquet>/assets/fonts (/pkg/assets/fonts), et le nom du fichier sert de fontFamily. On y copie
// donc les polices de shared-ui, avec leur licence.
export const FONTS_DIR = resolve(here, '../src/assets/fonts');
export const VEGA_FONTS_DIR = resolve(here, '../../../apps/vega/assets/fonts');
export function vegaFontAssets(tokens) {
  return [...tokens.font.family.files.map((f) => `${f}.otf`), 'OFL.txt'].map((name) => [
    resolve(FONTS_DIR, name),
    resolve(VEGA_FONTS_DIR, name),
  ]);
}

// Clés de documentation : utiles aux humains, sans valeur dans le code.
const DOC_KEYS = new Set(['usage', 'imageRequest', 'unfocused', 'license', 'source']);

// Graisse CSS -> suffixe du fichier de police (rsms/inter).
const WEIGHT_SUFFIX = { 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold' };

export function hexToRgb(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Couleur invalide « ${hex} » : attendu #RRGGBB`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function colorValue(token, name) {
  if (typeof token?.value !== 'string') throw new Error(`color.${name} : champ value manquant`);
  const hex = token.value.toUpperCase();
  hexToRgb(hex);
  if (token.alpha === undefined) return hex;
  if (typeof token.alpha !== 'number' || token.alpha < 0 || token.alpha > 1) {
    throw new Error(`color.${name} : alpha doit être un nombre entre 0 et 1`);
  }
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${token.alpha})`;
}

export function fontFileFor(family, weight, files) {
  const prefix = family.replace(/\s+/g, '');
  const suffix = WEIGHT_SUFFIX[weight];
  if (!suffix)
    throw new Error(`Graisse ${weight} sans fichier connu (attendu ${Object.keys(WEIGHT_SUFFIX).join(', ')})`);
  const file = `${prefix}-${suffix}`;
  if (!files.includes(file)) {
    throw new Error(
      `Police ${file} (${family} ${weight}) absente de font.family.files : ajouter le fichier ou changer le jeton`,
    );
  }
  return file;
}

// Retire la documentation et aplatit { value, usage } en value.
function strip(node) {
  if (Array.isArray(node)) return node.map(strip);
  if (node === null || typeof node !== 'object') return node;
  const keys = Object.keys(node).filter((k) => !k.startsWith('$') && !DOC_KEYS.has(k));
  if (keys.length === 1 && keys[0] === 'value') return strip(node.value);
  const out = {};
  for (const k of keys) out[k] = strip(node[k]);
  return out;
}

const round = (n) => Math.round(n * 100) / 100;

export function buildTheme(tokens) {
  const colors = {};
  for (const [name, token] of Object.entries(tokens.color)) {
    if (name.startsWith('$')) continue;
    colors[name] = colorValue(token, name);
  }

  const files = tokens.font.family.files;
  const typeScale = {};
  for (const [name, style] of Object.entries(tokens.type)) {
    if (name.startsWith('$')) continue;
    const family = style.family ?? tokens.font.family.value;
    typeScale[name] = {
      fontFamily: fontFileFor(family, style.weight, files),
      fontSize: style.size,
      lineHeight: style.lineHeight,
      ...(style.letterSpacing ? { letterSpacing: round(style.letterSpacing * style.size) } : {}),
    };
  }

  const focus = strip(tokens.focus);
  focus.shadow = {
    ...focus.shadow,
    color: colorValue({ value: tokens.focus.shadow.color, alpha: tokens.focus.shadow.alpha }, 'focus.shadow'),
  };
  delete focus.shadow.alpha;

  const sheen = tokens.color.focusSheen;
  focus.sheen = {
    ...focus.sheen,
    color: colorValue({ value: sheen.value, alpha: sheen.alpha }, 'focusSheen'),
    clear: colorValue({ value: sheen.value, alpha: 0 }, 'focusSheen'),
  };

  const elevation = {};
  for (const [name, level] of Object.entries(tokens.elevation)) {
    if (name.startsWith('$')) continue;
    const { color, alpha, ...measures } = strip(level);
    elevation[name] = { color: colorValue({ value: color, alpha }, `elevation.${name}`), ...measures };
  }

  const gradient = {};
  for (const [name, veil] of Object.entries(tokens.gradient)) {
    if (name.startsWith('$')) continue;
    if (veil.axis !== 'x' && veil.axis !== 'y') throw new Error(`gradient.${name} : axis doit valoir x ou y`);
    gradient[name] = {
      axis: veil.axis,
      stops: veil.stops.map((stop) => {
        if (stop.offset < 0 || stop.offset > 1) throw new Error(`gradient.${name} : offset entre 0 et 1`);
        return {
          offset: stop.offset,
          color: colorValue({ value: veil.color ?? tokens.color.bg.value, alpha: stop.alpha }, `gradient.${name}`),
        };
      }),
    };
  }

  return {
    colors,
    fontFiles: [...files],
    fontFeatures: strip(tokens.font.features),
    typeScale,
    space: strip(tokens.space),
    radius: strip(tokens.radius),
    layout: strip(tokens.layout),
    card: strip(tokens.card),
    focus,
    motion: strip(tokens.motion),
    gradient,
    image: strip(tokens.image),
    elevation,
  };
}

const DOCS = {
  colors: 'Couleurs : hex sRGB, ou rgba() quand le jeton porte un alpha.',
  fontFiles: 'Fichiers de police embarqués (src/assets/fonts/<nom>.otf). Le nom sert de fontFamily.',
  fontFeatures: 'Variantes OpenType à activer (fontVariant) pour les durées et le code PIN.',
  typeScale: 'Styles de texte en ux. letterSpacing est converti de em en ux.',
  space: 'Espacements en ux, multiples de 8.',
  radius: 'Rayons en ux.',
  layout: 'Écran de référence, zone sûre et grille, en ux.',
  card: 'Cartes des rangées, en ux.',
  focus: 'Focus : échelle, anneau, ombre, reflet et parallaxe (ux), durée en ms.',
  motion: 'Durées des transitions en ms, courbes nommées, et valeurs du mouvement réduit.',
  gradient:
    'Voiles posés sur les images de fond : axe, et arrêts (offset de 0 à 1, couleur bg ou celle du voile, avec son alpha).',
  image: 'Tailles demandées à /photo/:/transcode, en ux.',
  elevation: 'Ombres des panneaux : couleur rgba, décalage et flou en ux.',
};

function literal(value, indent) {
  const pad = '  '.repeat(indent);
  if (Array.isArray(value)) return `[${value.map((v) => literal(v, indent)).join(', ')}]`;
  if (value !== null && typeof value === 'object') {
    const lines = Object.entries(value).map(([k, v]) => {
      const key = /^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`;
      return `${pad}  ${key}: ${literal(v, indent + 1)},`;
    });
    return `{\n${lines.join('\n')}\n${pad}}`;
  }
  if (typeof value === 'string') return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  return String(value);
}

export function renderTheme(tokens) {
  const theme = buildTheme(tokens);
  const blocks = Object.entries(theme).map(
    ([name, value]) => `/** ${DOCS[name]} */\nexport const ${name} = ${literal(value, 0)} as const;\n`,
  );
  return [
    '// Généré par packages/shared-ui/scripts/generate-theme.mjs depuis docs/identite/tokens.json.',
    '// Ne pas modifier : changer les jetons puis lancer `yarn theme`. Le test du thème échoue si ce fichier dérive.',
    '',
    blocks.join('\n'),
  ].join('\n');
}

export function renderFonts(tokens) {
  const lines = tokens.font.family.files.map((f) => `  '${f}': require('../assets/fonts/${f}.otf'),`);
  return [
    '// Généré par packages/shared-ui/scripts/generate-theme.mjs depuis docs/identite/tokens.json (font.family.files).',
    '// Ne pas modifier : changer les jetons puis lancer `yarn theme`.',
    '',
    '/** Sources des polices, à passer à useFonts() (expo-font). La clé sert de fontFamily. */',
    'export const fontSources = {',
    ...lines,
    '} as const;',
    '',
  ].join('\n');
}

/** Liste [chemin, contenu attendu] de tout ce que le script produit. */
export function expectedOutputs(tokens) {
  return [
    [OUTPUT_PATH, Buffer.from(renderTheme(tokens))],
    [FONTS_PATH, Buffer.from(renderFonts(tokens))],
    ...[...COPIED_ASSETS, ...vegaFontAssets(tokens)].map(([src, dest]) => [dest, readFileSync(src)]),
  ];
}

export function readTokens(path = TOKENS_PATH) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function readOrEmpty(path) {
  try {
    return readFileSync(path);
  } catch {
    return Buffer.alloc(0); // fichier absent : traité comme une dérive
  }
}

function main() {
  const outputs = expectedOutputs(readTokens());
  if (process.argv.includes('--check')) {
    const drifted = outputs.filter(([path, content]) => !readOrEmpty(path).equals(content)).map(([p]) => p);
    if (drifted.length) {
      console.error(`Dérive par rapport à docs/identite/ :\n  ${drifted.join('\n  ')}\nLancer : yarn theme`);
      process.exit(1);
    }
    console.log('Thème à jour avec docs/identite/.');
    return;
  }
  for (const [path, content] of outputs) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
    console.log(`Écrit ${path}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
