// Généré par packages/shared-ui/scripts/generate-theme.mjs depuis docs/identite/tokens.json.
// Ne pas modifier : changer les jetons puis lancer `yarn theme`. Le test du thème échoue si ce fichier dérive.

/** Couleurs : hex sRGB, ou rgba() quand le jeton porte un alpha. */
export const colors = {
  bg: '#0D1017',
  surface: '#171C26',
  surfaceRaised: '#212836',
  border: '#2E3646',
  text: '#F4F1EC',
  textMuted: '#B4BAC6',
  textSubtle: '#8C95A5',
  accent: '#EFAA90',
  accentLight: '#F8D2BF',
  onAccent: '#0D1017',
  focusRing: '#FFFFFF',
  focusFill: '#F4F1EC',
  onFocusFill: '#0D1017',
  danger: '#FF8A8A',
  scrim: 'rgba(13, 16, 23, 0.8)',
  progressTrack: 'rgba(244, 241, 236, 0.28)',
  focusSheen: 'rgba(255, 255, 255, 0.28)',
  material: 'rgba(20, 25, 37, 0.8)',
  materialSolid: 'rgba(23, 28, 38, 0.96)',
  materialEdge: 'rgba(244, 241, 236, 0.12)',
  control: 'rgba(244, 241, 236, 0.14)',
  focusEdge: 'rgba(255, 255, 255, 0.6)',
} as const;

/** Fichiers de police embarqués (src/assets/fonts/<nom>.otf). Le nom sert de fontFamily. */
export const fontFiles = ['Inter-Regular', 'Inter-Medium', 'Inter-SemiBold', 'InterDisplay-SemiBold', 'InterDisplay-Bold'] as const;

/** Variantes OpenType à activer (fontVariant) pour les durées et le code PIN. */
export const fontFeatures = ['tnum'] as const;

/** Styles de texte en ux. letterSpacing est converti de em en ux. */
export const typeScale = {
  code: {
    fontFamily: 'InterDisplay-Bold',
    fontSize: 96,
    lineHeight: 104,
    letterSpacing: 11.52,
  },
  hero: {
    fontFamily: 'InterDisplay-Bold',
    fontSize: 76,
    lineHeight: 84,
    letterSpacing: -0.76,
  },
  display: {
    fontFamily: 'InterDisplay-SemiBold',
    fontSize: 56,
    lineHeight: 64,
  },
  title: {
    fontFamily: 'InterDisplay-SemiBold',
    fontSize: 48,
    lineHeight: 56,
  },
  rowTitle: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 36,
    lineHeight: 44,
  },
  body: {
    fontFamily: 'Inter-Regular',
    fontSize: 30,
    lineHeight: 44,
  },
  label: {
    fontFamily: 'Inter-Medium',
    fontSize: 30,
    lineHeight: 38,
  },
  meta: {
    fontFamily: 'Inter-Medium',
    fontSize: 24,
    lineHeight: 32,
  },
} as const;

/** Espacements en ux, multiples de 8. */
export const space = {
  xs: 8,
  sm: 16,
  md: 24,
  lg: 32,
  xl: 48,
  xxl: 64,
} as const;

/** Rayons en ux. */
export const radius = {
  sm: 8,
  md: 12,
  lg: 20,
  xl: 32,
  pill: 999,
} as const;

/** Écran de référence, zone sûre et grille, en ux. */
export const layout = {
  screen: {
    width: 1920,
    height: 1080,
  },
  safeArea: {
    x: 96,
    y: 54,
  },
  focusInset: 24,
  content: {
    x: 120,
    y: 54,
    width: 1680,
  },
  grid: {
    columns: 12,
    gutter: 24,
    column: 118,
  },
  rowGap: 56,
  rowTitleGap: 24,
  hero: {
    height: 600,
    textColumns: 7,
    summaryLines: 2,
  },
  detail: {
    textColumns: 7,
    summaryLines: 3,
  },
  buttonHeight: 68,
  letter: {
    size: 144,
    border: 1,
  },
  letterRail: {
    left: 1752,
    width: 72,
    step: 32,
  },
  search: {
    key: {
      width: 104,
      height: 76,
      gap: 10,
    },
    columns: 6,
    fieldHeight: 76,
    gap: 80,
    recentMax: 3,
  },
  player: {
    scrimTop: 300,
    scrimBottom: 380,
    icon: 32,
    barHeight: 24,
  },
} as const;

/** Cartes des rangées, en ux. */
export const card = {
  resume: {
    width: 384,
    height: 216,
    gap: 32,
    ratio: '16:9',
  },
  landscape: {
    width: 288,
    height: 162,
    gap: 24,
    ratio: '16:9',
  },
  poster: {
    width: 180,
    height: 270,
    gap: 24,
    ratio: '2:3',
  },
  radius: 12,
  progressHeight: 6,
} as const;

/** Focus : échelle, anneau, ombre, reflet et parallaxe (ux), durée en ms. */
export const focus = {
  scale: 1.1,
  scaleLandscape: 1.12,
  scalePoster: 1.15,
  scaleButton: 1.05,
  pressedScale: 0.97,
  ringWidth: 4,
  ringOffset: 4,
  ringRadius: 20,
  shadow: {
    color: 'rgba(0, 0, 0, 0.7)',
    offsetY: 28,
    blur: 56,
  },
  shadowFallback: 'live',
  sheen: {
    height: 0.5,
    color: 'rgba(255, 255, 255, 0.28)',
    clear: 'rgba(255, 255, 255, 0)',
  },
  parallax: {
    shift: 8,
    overscan: 1.04,
    durationMs: 600,
    enabled: false,
  },
  durationMs: 200,
  easing: 'cubic-bezier(0.2, 0, 0, 1)',
  edge: {
    height: 3,
  },
  dim: {
    opacity: 0.55,
  },
} as const;

/** Durées des transitions en ms, courbes nommées, et valeurs du mouvement réduit. */
export const motion = {
  easing: {
    douce: 'cubic-bezier(0.2, 0, 0, 1)',
    montee: 'cubic-bezier(0.4, 0, 0.2, 1)',
  },
  focus: {
    durationMs: 200,
    easing: 'douce',
  },
  focusOut: {
    durationMs: 150,
    easing: 'douce',
  },
  press: {
    durationMs: 100,
    easing: 'montee',
  },
  screen: {
    durationMs: 220,
    easing: 'douce',
    rise: 16,
    stagger: 60,
  },
  hero: {
    delayMs: 400,
    durationMs: 400,
    easing: 'montee',
  },
  panel: {
    durationMs: 250,
    slide: 24,
    easing: 'douce',
  },
  skip: {
    fadeMs: 250,
    idleMs: 5000,
    countdownS: 10,
    autoCountdownS: 5,
    easing: 'douce',
  },
  reduced: {
    focusDurationMs: 0,
    crossfadeMs: 120,
    slide: 0,
    parallax: false,
  },
  letter: {
    fadeMs: 150,
    hideMs: 800,
    followMs: 250,
    easing: 'douce',
  },
  pace: {
    fastGapMs: 280,
    settleMs: 320,
  },
  focusFast: {
    inMs: 110,
    outMs: 90,
    easing: 'montee',
  },
  settle: {
    durationMs: 160,
    easing: 'douce',
  },
  rowScroll: {
    durationMs: 240,
    fastMs: 120,
  },
  stackScroll: {
    durationMs: 280,
    fastMs: 160,
  },
  gridScroll: {
    durationMs: 220,
    fastMs: 110,
  },
  heroText: {
    outMs: 120,
    inMs: 200,
    easing: 'montee',
  },
  image: {
    fadeMs: 150,
    minLateMs: 80,
    detailPrefetchMs: 600,
    easing: 'douce',
  },
  sheet: {
    closeMs: 150,
    closeSlide: 12,
    dim: 0.6,
    easing: 'montee',
  },
  progress: {
    revealMs: 450,
    delayMs: 250,
    easing: 'douce',
  },
  player: {
    fadeInMs: 200,
    fadeOutMs: 400,
    easing: 'douce',
  },
} as const;

/** Voiles posés sur les images de fond : axe, et arrêts (offset de 0 à 1, couleur bg ou celle du voile, avec son alpha). */
export const gradient = {
  heroSide: {
    axis: 'x',
    stops: [{
      offset: 0,
      color: 'rgba(13, 16, 23, 0.92)',
    }, {
      offset: 0.58,
      color: 'rgba(13, 16, 23, 0.8)',
    }, {
      offset: 0.86,
      color: 'rgba(13, 16, 23, 0)',
    }],
  },
  heroBottom: {
    axis: 'y',
    stops: [{
      offset: 0.4,
      color: 'rgba(13, 16, 23, 0)',
    }, {
      offset: 0.72,
      color: 'rgba(13, 16, 23, 0.86)',
    }, {
      offset: 1,
      color: 'rgba(13, 16, 23, 1)',
    }],
  },
  playerTop: {
    axis: 'y',
    stops: [{
      offset: 0,
      color: 'rgba(0, 0, 0, 0.72)',
    }, {
      offset: 0.5,
      color: 'rgba(0, 0, 0, 0.6)',
    }, {
      offset: 0.8,
      color: 'rgba(0, 0, 0, 0.18)',
    }, {
      offset: 1,
      color: 'rgba(0, 0, 0, 0)',
    }],
  },
  playerBottom: {
    axis: 'y',
    stops: [{
      offset: 0,
      color: 'rgba(0, 0, 0, 0)',
    }, {
      offset: 0.25,
      color: 'rgba(0, 0, 0, 0.2)',
    }, {
      offset: 0.35,
      color: 'rgba(0, 0, 0, 0.42)',
    }, {
      offset: 0.45,
      color: 'rgba(0, 0, 0, 0.6)',
    }, {
      offset: 1,
      color: 'rgba(0, 0, 0, 0.75)',
    }],
  },
  sheetFade: {
    axis: 'y',
    stops: [{
      offset: 0,
      color: 'rgba(23, 28, 38, 0)',
    }, {
      offset: 0.5,
      color: 'rgba(23, 28, 38, 0.4)',
    }, {
      offset: 1,
      color: 'rgba(23, 28, 38, 1)',
    }],
  },
} as const;

/** Tailles demandées à /photo/:/transcode, en ux. */
export const image = {
  backdrop: {
    width: 1280,
    height: 720,
  },
  backdropBlur: {
    width: 320,
    height: 180,
    blur: 12,
  },
} as const;

/** Ombres des panneaux : couleur rgba, décalage et flou en ux. */
export const elevation = {
  panel: {
    color: 'rgba(0, 0, 0, 0.45)',
    offsetY: 16,
    blur: 48,
  },
} as const;
