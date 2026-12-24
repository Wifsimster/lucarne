// Tests du thème généré : node --test (pas de dépendance).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { buildTheme, expectedOutputs, fontFileFor, hexToRgb, readTokens, renderTheme } from '../generate-theme.mjs';

const tokens = readTokens();

test('src/theme/ et le logo correspondent exactement à docs/identite/', () => {
  for (const [path, content] of expectedOutputs(tokens)) {
    assert.ok(readFileSync(path).equals(content), `${path} a dérivé de docs/identite/. Lancer : yarn theme`);
  }
});

test('un jeton modifié change le thème généré (le test de dérive mord)', () => {
  const changed = structuredClone(tokens);
  changed.color.accent.value = '#123456';
  assert.notEqual(renderTheme(changed), renderTheme(tokens));
  assert.equal(buildTheme(changed).colors.accent, '#123456');
});

test('les couleurs avec alpha deviennent rgba()', () => {
  const { colors, focus } = buildTheme(tokens);
  assert.equal(colors.scrim, 'rgba(13, 16, 23, 0.8)');
  assert.equal(colors.progressTrack, 'rgba(244, 241, 236, 0.28)');
  assert.equal(focus.shadow.color, 'rgba(0, 0, 0, 0.7)');
  assert.equal(colors.material, 'rgba(20, 25, 37, 0.8)');
  assert.equal(colors.control, 'rgba(244, 241, 236, 0.14)');
});

test('chaque style de texte pointe vers une police embarquée', () => {
  const { typeScale, fontFiles } = buildTheme(tokens);
  for (const [name, style] of Object.entries(typeScale)) {
    assert.ok(fontFiles.includes(style.fontFamily), `${name} : ${style.fontFamily} absent de fontFiles`);
    assert.ok(style.fontSize >= 24, `${name} : ${style.fontSize} ux, sous le minimum de 24`);
  }
  assert.throws(() => fontFileFor('Inter', 800, tokens.font.family.files), /Graisse 800/);
  assert.throws(() => fontFileFor('Inter Display', 400, tokens.font.family.files), /absente de font.family.files/);
});

test('les fichiers de police déclarés existent dans src/assets/fonts', () => {
  for (const file of tokens.font.family.files) {
    const url = new URL(`../../src/assets/fonts/${file}.otf`, import.meta.url);
    assert.ok(readFileSync(url).length > 0, `${file}.otf manquant`);
  }
});

// Mêmes formules que docs/identite/src/build.py (WCAG 2.x).
const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (hex) => {
  const [r, g, b] = hexToRgb(hex).map((v) => lin(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('les paires de contraste des jetons passent leur seuil avec les couleurs générées', () => {
  const { colors } = buildTheme(tokens);
  const pairs = tokens.contrast.pairs.filter((p) => colors[p.fg] && colors[p.bg]?.startsWith('#'));
  assert.ok(pairs.length >= 15, `seulement ${pairs.length} paires vérifiables`);
  for (const { fg, bg, min } of pairs) {
    const r = ratio(colors[fg], colors[bg]);
    assert.ok(r >= min, `${fg} sur ${bg} : ${r.toFixed(2)}:1, sous ${min}:1`);
  }
});

test('les nouveaux groupes (gradient, image, elevation, motion, focus) ont la forme attendue', () => {
  const theme = buildTheme(tokens);
  assert.deepEqual(theme.gradient.heroSide, {
    axis: 'x',
    stops: [
      { offset: 0, color: 'rgba(13, 16, 23, 0.92)' },
      { offset: 0.58, color: 'rgba(13, 16, 23, 0.8)' },
      { offset: 0.86, color: 'rgba(13, 16, 23, 0)' },
    ],
  });
  assert.equal(theme.gradient.heroBottom.axis, 'y');
  assert.deepEqual(theme.image.backdropBlur, { width: 320, height: 180, blur: 12 });
  assert.deepEqual(theme.elevation.panel, { color: 'rgba(0, 0, 0, 0.45)', offsetY: 16, blur: 48 });
  assert.equal(theme.focus.parallax.enabled, false);
  assert.equal(theme.focus.shadowFallback, 'live');
  assert.equal(theme.focus.shadow.alpha, undefined);
  assert.equal(theme.motion.easing.douce, 'cubic-bezier(0.2, 0, 0, 1)');
  assert.equal(theme.motion.focus.easing, 'douce');
  assert.equal(theme.motion.reduced.focusDurationMs, 0);
  assert.equal(theme.motion.reduced.parallax, false);
  assert.equal(theme.typeScale.hero.fontFamily, 'InterDisplay-Bold');
  assert.equal(theme.typeScale.hero.letterSpacing, -0.76);
  for (const [name, doc] of [
    ['usage', theme],
    ['$description', theme],
  ]) {
    assert.ok(!JSON.stringify(doc).includes(`"${name}"`), `clé de documentation ${name} dans le thème`);
  }
});

test('un voile mal formé est refusé', () => {
  const broken = structuredClone(tokens);
  broken.gradient.heroSide.axis = 'z';
  assert.throws(() => buildTheme(broken), /axis doit valoir x ou y/);
  const outside = structuredClone(tokens);
  outside.gradient.heroSide.stops[0].offset = 1.2;
  assert.throws(() => buildTheme(outside), /offset entre 0 et 1/);
});

test('les six paires du matériau sont dans la liste des contrastes, et passent', () => {
  const names = tokens.contrast.pairs.map((p) => p.bg);
  for (const prefix of ['material 80 %', 'materialSolid', 'control sur material', 'control sur voile 0,8']) {
    assert.ok(
      names.some((n) => n.startsWith(prefix)),
      `paire « ${prefix} » absente de contrast.pairs`,
    );
  }
  assert.equal(tokens.contrast.pairs.length, new Set(tokens.contrast.pairs.map((p) => `${p.fg}|${p.bg}`)).size);
  assert.ok(tokens.contrast.pairs.every((p) => p.ok && p.ratio >= p.min));
});

test('les ombres PNG ont la taille de leur carte plus la marge de focus.shadow.blur × 2', () => {
  const margin = tokens.focus.shadow.blur * 2;
  for (const variant of ['resume', 'landscape', 'poster']) {
    const png = readFileSync(new URL(`../../src/assets/images/shadow-${variant}.png`, import.meta.url));
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    assert.equal(width, tokens.card[variant].width + margin * 2, `shadow-${variant}.png : largeur`);
    assert.equal(height, tokens.card[variant].height + margin * 2, `shadow-${variant}.png : hauteur`);
  }
});

test('focus.shadowFallback vaut live, image ou none, et les courbes nommées sont des cubic-bezier', () => {
  assert.ok(['live', 'image', 'none'].includes(buildTheme(tokens).focus.shadowFallback));
  for (const [name, curve] of Object.entries(buildTheme(tokens).motion.easing)) {
    assert.match(curve, /^cubic-bezier\((-?[\d.]+, ){3}-?[\d.]+\)$/, `motion.easing.${name}`);
  }
  const { focus } = buildTheme(tokens);
  assert.equal(focus.sheen.color, 'rgba(255, 255, 255, 0.28)');
  assert.equal(focus.sheen.clear, 'rgba(255, 255, 255, 0)');
});
