import { Easing, Platform, type TextStyle } from 'react-native';
import { scaledPixels } from '../hooks/useScale';
import { focus, gradient, motion, typeScale } from './tokens';

export * from './tokens';
export { fontSources } from './fonts';

export const ux = (value: number): number => scaledPixels(value);

export type TextVariant = keyof typeof typeScale;

const WEB_FALLBACK = 'system-ui, sans-serif';
const family = (name: string): string => (Platform.OS === 'web' ? `${name}, ${WEB_FALLBACK}` : name);

export const SEMIBOLD_FAMILY = family('Inter-SemiBold');

export function textStyle(variant: TextVariant): TextStyle {
  const style: { fontFamily: string; fontSize: number; lineHeight: number; letterSpacing?: number } =
    typeScale[variant];
  return {
    fontFamily: family(style.fontFamily),
    fontSize: ux(style.fontSize),
    lineHeight: ux(style.lineHeight),
    ...(style.letterSpacing !== undefined ? { letterSpacing: ux(style.letterSpacing) } : {}),
  };
}

const HERO_DESCENDER_ROOM = 8;

export const heroTitleStyle = (): TextStyle => ({
  ...textStyle('hero'),
  paddingBottom: ux(HERO_DESCENDER_ROOM),
  marginBottom: -ux(HERO_DESCENDER_ROOM),
});

export type GradientName = keyof typeof gradient;

const PERCENT = 100;

export function gradientImage(name: GradientName): string {
  const veil = gradient[name];
  const direction = veil.axis === 'x' ? 'to right' : 'to bottom';
  const stops = veil.stops.map((stop) => `${stop.color} ${Math.round(stop.offset * PERCENT)}%`);
  return `linear-gradient(${direction}, ${stops.join(', ')})`;
}

export interface GradientStyle {
  experimental_backgroundImage: string;
  backgroundImage?: string;
}

export const gradientStyle = (name: GradientName): GradientStyle => {
  const image = gradientImage(name);
  return Platform.OS === 'web'
    ? { experimental_backgroundImage: image, backgroundImage: image }
    : { experimental_backgroundImage: image };
};

export type EasingName = keyof typeof motion.easing;

const BEZIER = /^cubic-bezier\(([^)]+)\)$/;

export function easing(name: EasingName): (value: number) => number {
  const match = BEZIER.exec(motion.easing[name]);
  if (!match) throw new Error(`motion.easing.${name} : cubic-bezier attendu`);
  const [x1, y1, x2, y2] = match[1].split(',').map(Number);
  return Easing.bezier(x1, y1, x2, y2);
}

export const sheenImage = `linear-gradient(to bottom, ${focus.sheen.color} 0%, ${focus.sheen.clear} 100%)`;

export const SHADOW_MARGIN = focus.shadow.blur * 2;
