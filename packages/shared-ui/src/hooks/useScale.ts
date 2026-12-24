import { Dimensions } from 'react-native';
import { layout } from '../theme/tokens';

// Même calcul que react-native-pixel-perfect (repris du modèle Amazon) : rapport des
// diagonales entre l'écran réel et l'écran de référence des jetons (1920×1080).
// Lu une fois au démarrage : une TV ne change pas de résolution en cours de route.
const { width, height } = Dimensions.get('window');
const ratio = Math.hypot(width, height) / Math.hypot(layout.screen.width, layout.screen.height);

/** Convertit une mesure en ux (pixels de l'écran 1920×1080) en pixels de l'écran réel. */
export const scaledPixels = (size: number): number => size * ratio;
