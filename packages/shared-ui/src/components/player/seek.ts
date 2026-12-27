import { SupportedKeys } from '../../app/remote-control/SupportedKeys';

/** Délai avant de masquer les commandes du lecteur après la dernière touche, en ms. */
export const HIDE_CONTROLS_MS = 5000;

/** Saut d'une flèche ou d'une touche avance/retour rapide, en secondes. */
export const SEEK_STEP_S = 10;

/**
 * Déplacement dans la vidéo pour une touche, en secondes : + pour avancer, - pour reculer,
 * 0 si la touche ne déplace pas la lecture. Partagé par PlayerScreen.tsx et PlayerScreen.vega.tsx.
 */
export function seekDelta(key: SupportedKeys, stepS: number = SEEK_STEP_S): number {
  switch (key) {
    case SupportedKeys.Right:
    case SupportedKeys.FastForward:
      return stepS;
    case SupportedKeys.Left:
    case SupportedKeys.Rewind:
      return -stepS;
    default:
      return 0;
  }
}
