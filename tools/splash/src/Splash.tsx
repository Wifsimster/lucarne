import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import geo from '../../../docs/identite/splash/geometrie.json';

// Animation de démarrage de lucarne, 1920×1080, 30 i/s, 60 images (2,0 s).
// Toute la géométrie vient de docs/identite/splash/geometrie.json (src/build.py, cible splash) :
// la dernière image est donc exactement lucarne-splash-final.svg.

// Images clés (en images, à 30 i/s). Documentées dans docs/identite/systeme-visuel.md.
export const KEYS = {
  appear: [0, 8], // l'équerre éteinte apparaît (surfaceRaised)
  light: [6, 28], // la lumière part du coin et court jusqu'au bout de la barre et du montant
  bloom: [8, 22, 44], // halo diffus sur l'équerre : monte puis s'éteint avant la tenue
  play: [18, 34], // le triangle arrive d'en bas à gauche et se loge sous le coin
  slide: [30, 48], // la marque glisse à gauche, le mot apparaît à sa droite
} as const;
export const DURATION = 60;

// Courbes : sortie douce sans rebond (jeton focus.easing) et montée de lumière symétrique.
const SOFT = Easing.bezier(0.2, 0, 0, 1);
const RISE = Easing.bezier(0.4, 0, 0.2, 1);
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const { colors: c, markBox, playCenter, glow } = geo;
const markCenterX = markBox.x + markBox.width / 2;
const startShift = geo.width / 2 - markCenterX; // marque seule, centrée, avant le glissement
const SHOT = markBox.width * 0.14; // départ du triangle, en bas à gauche de sa place
const RUNS = [
  [geo.bar, geo.barLen],
  [geo.post, geo.postLen],
] as const;

export const Splash: React.FC = () => {
  const frame = useCurrentFrame();
  const lit = interpolate(frame, KEYS.light, [0, 1], { ...clamp, easing: RISE });
  const shift = interpolate(frame, KEYS.slide, [startShift, 0], { ...clamp, easing: SOFT });
  const lighting = frame < KEYS.light[1];
  const shot = interpolate(frame, KEYS.play, [1, 0], { ...clamp, easing: SOFT });

  return (
    <AbsoluteFill style={{ backgroundColor: c.bg }}>
      <svg width={geo.width} height={geo.height} viewBox={`0 0 ${geo.width} ${geo.height}`}>
        <defs>
          <linearGradient id="glow" gradientUnits="userSpaceOnUse" x1={glow.x} y1={glow.y1} x2={glow.x} y2={glow.y2}>
            <stop offset="0" stopColor={c.accentLight} />
            <stop offset="1" stopColor={c.accent} />
          </linearGradient>
          {/* masque de la lumière : deux traits tracés depuis le coin, le long de la barre et du montant */}
          <mask id="run" maskUnits="userSpaceOnUse">
            {RUNS.map(([d, len]) => (
              <path
                key={d}
                d={d}
                fill="none"
                stroke="#fff"
                strokeWidth={geo.stroke * 1.6}
                strokeDasharray={`${len} ${len}`}
                strokeDashoffset={len * (1 - lit)}
              />
            ))}
          </mask>
          <filter id="blur" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation={28} />
          </filter>
        </defs>

        {/* le mot suit la marque, à sa droite, et finit de glisser de 40 px en apparaissant */}
        <path
          d={geo.word}
          fill={c.text}
          style={{
            opacity: interpolate(frame, [KEYS.slide[0] + 4, KEYS.slide[1]], [0, 1], { ...clamp, easing: SOFT }),
            translate: `${shift + interpolate(frame, KEYS.slide, [40, 0], { ...clamp, easing: SOFT })}px 0px`,
          }}
        />

        <g style={{ translate: `${shift}px 0px` }}>
          <path
            d={geo.corner}
            fill={c.accent}
            filter="url(#blur)"
            style={{ opacity: interpolate(frame, KEYS.bloom, [0, 0.45, 0], { ...clamp, easing: RISE }) }}
          />
          <path
            d={geo.corner}
            fill={c.surfaceRaised}
            style={{ opacity: interpolate(frame, KEYS.appear, [0, 1], { ...clamp, easing: SOFT }) }}
          />
          <path d={geo.corner} fill="url(#glow)" mask={lighting ? 'url(#run)' : undefined} />
          <path
            d={geo.play}
            fill="url(#glow)"
            style={{
              transformBox: 'view-box',
              transformOrigin: `${playCenter.x}px ${playCenter.y}px`,
              opacity: interpolate(frame, KEYS.play, [0, 1], { ...clamp, easing: SOFT }),
              translate: `${-SHOT * shot}px ${SHOT * shot}px`,
              scale: 1 - 0.3 * shot,
            }}
          />
        </g>
      </svg>
    </AbsoluteFill>
  );
};
