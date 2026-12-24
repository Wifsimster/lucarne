// Règles des garde-fous statiques (sources.test.mjs), dans un module à part pour qu'un test les
// éprouve sur des cas qui doivent échouer et des cas qui doivent passer.

// 'transparent' reste permis : c'est l'absence de couleur.
const NAMED_COLORS = 'black|white|red|green|blue|gray|grey|yellow|orange|purple|pink';
export const COLOR_RE = new RegExp(
  `#[0-9a-fA-F]{3,8}\\b|\\b(rgba?|hsla?)\\(|(color|Color)\\s*[:=]\\s*['"](${NAMED_COLORS})['"]`,
);

// ux(24), scaledPixels(20), ux(h * 2) : un nombre dans l'appel. ux(space.md), ux(h * RATIO) passent.
export const SCALED_LITERAL_RE = /\b(ux|scaledPixels)\([^)]*?(?<![\w.])\d/;

// Nombre non nul : 0 et 0.0 restent permis (absence de mesure), 0.5 et 4 non.
const NON_ZERO = '-?(?!0(?:\\.0+)?(?![\\d.]))\\.?\\d';
const SIZE_PROPS =
  'fontSize|lineHeight|letterSpacing|width|height|minWidth|maxWidth|minHeight|maxHeight|' +
  'margin\\w*|padding\\w*|gap|rowGap|columnGap|top|bottom|left|right|start|end|inset\\w*|' +
  'border\\w*Radius|border\\w*Width|translateX|translateY|shadowRadius|elevation|size';
// fontSize: 28, borderWidth: 0.5, translateX: 4 (styles), size={24}, width={20} (props JSX).
export const SIZE_RE = new RegExp(`\\b(${SIZE_PROPS})\\s*(:\\s*|=\\{\\s*)${NON_ZERO}`);

// duration: 300 (Animated), setTimeout(…, 300) : durée nommée ou jeton motion.*.
export const DURATION_RE = new RegExp(
  `\\b(duration|delay)\\s*:\\s*${NON_ZERO}|\\}\\s*,\\s*${NON_ZERO}[\\d.]*\\s*\\)\\s*;?\\s*$`,
);

// useNativeDriver: false : animer width, height ou une marge passe par le fil JS ; transform et opacity seulement.
export const NON_NATIVE_DRIVER_RE = /useNativeDriver\s*:\s*false/;

// Vouvoiement et impératifs à la 2e personne du pluriel les plus courants dans une interface.
// Bornes Unicode (flag u) : \b de JavaScript ne voit pas « ê » comme une lettre.
export const VOUS_RE =
  /(?<![\p{L}\d_])(vous|votre|vos|êtes|pouvez|veuillez|ouvrez|saisissez|tapez|choisissez|vérifiez|scannez|appuyez|cliquez|sélectionnez|entrez|réessayez|connectez|patientez)(?![\p{L}\d_])/iu;

// Mots anglais des modèles d'interface (le modèle Amazon affichait Play, Exit, Settings…).
export const ENGLISH_RE =
  /\b(play\w*|exit|back|start|stop|cancel|retry|settings|home|loading|error|close|next|previous|skip|resume|search|watch\w*|movies?|shows?|library|login|sign in|yes|done|enter|ok|live|trailers?)\b/i;

/** Lignes de code seules : les commentaires peuvent citer des valeurs (« #FFFFFF », « 24 px »). */
export function codeLines(lines) {
  let inBlock = false;
  return lines.map((raw, i) => {
    let line = raw;
    if (inBlock) {
      const end = line.indexOf('*/');
      if (end === -1) return [i + 1, ''];
      line = line.slice(end + 2);
      inBlock = false;
    }
    line = line.replace(/\/\*.*?\*\//g, '');
    const start = line.indexOf('/*');
    if (start !== -1) {
      line = line.slice(0, start);
      inBlock = true;
    }
    return [i + 1, line.replace(/(^|[^:])\/\/.*$/, '$1')];
  });
}

/** Chaînes d'une ligne de code : littéraux '…', "…", `…` et texte JSX entre > et <. */
export function stringsOf(line) {
  const out = [...line.matchAll(/(['"`])((?:\\.|(?!\1).)*)\1/g)].map(([, , s]) => s);
  const jsxText = line.match(/>([^<>{}]+)</);
  if (jsxText) out.push(jsxText[1]);
  return out;
}
