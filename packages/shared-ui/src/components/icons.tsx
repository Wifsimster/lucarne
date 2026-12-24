import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';
import { ux } from '../theme';

const BOX = 24;
const STROKE = 2.4;

interface IconProps {
  size: number;
  color: string;
}

export function SearchIcon({ size, color }: IconProps) {
  return (
    <Svg width={ux(size)} height={ux(size)} viewBox={`0 0 ${BOX} ${BOX}`} accessible={false}>
      <Circle cx={10.5} cy={10.5} r={6.5} stroke={color} strokeWidth={STROKE} fill="none" />
      <Path d="M15.5 15.5 L21 21" stroke={color} strokeWidth={STROKE} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

export function ClockIcon({ size, color }: IconProps) {
  return (
    <Svg width={ux(size)} height={ux(size)} viewBox={`0 0 ${BOX} ${BOX}`} accessible={false}>
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={STROKE} fill="none" />
      <Path d="M12 7 V12 H16" stroke={color} strokeWidth={STROKE} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

export function LogOutIcon({ size, color }: IconProps) {
  return (
    <Svg width={ux(size)} height={ux(size)} viewBox={`0 0 ${BOX} ${BOX}`} accessible={false}>
      <Path
        d="M10 4 H5 V20 H10"
        stroke={color}
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <Path
        d="M10 12 H21 M17 8 L21 12 L17 16"
        stroke={color}
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

export function GearIcon({ size, color }: IconProps) {
  const teeth = Array.from({ length: 6 }, (_, i) => {
    const angle = (i * Math.PI) / 3;
    const x1 = 12 + Math.cos(angle) * 7.5;
    const y1 = 12 + Math.sin(angle) * 7.5;
    const x2 = 12 + Math.cos(angle) * 10.6;
    const y2 = 12 + Math.sin(angle) * 10.6;
    return `M${x1.toFixed(2)} ${y1.toFixed(2)} L${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }).join(' ');
  return (
    <Svg width={ux(size)} height={ux(size)} viewBox={`0 0 ${BOX} ${BOX}`} accessible={false}>
      <Circle cx={12} cy={12} r={6.5} stroke={color} strokeWidth={STROKE} fill="none" />
      <Circle cx={12} cy={12} r={2.6} stroke={color} strokeWidth={STROKE} fill="none" />
      <Path d={teeth} stroke={color} strokeWidth={4.2} strokeLinecap="butt" fill="none" />
    </Svg>
  );
}

export function PlayIcon({ size, color }: IconProps) {
  return (
    <Svg width={ux(size)} height={ux(size)} viewBox={`0 0 ${BOX} ${BOX}`} accessible={false}>
      <Path
        d="M7.5 4.6 C7.5 3.8 8.4 3.3 9.1 3.7 L19.6 10.6 C20.2 11 20.2 12 19.6 12.4 L9.1 19.3 C8.4 19.7 7.5 19.2 7.5 18.4 Z"
        fill={color}
      />
    </Svg>
  );
}

export function PauseIcon({ size, color }: IconProps) {
  return (
    <Svg width={ux(size)} height={ux(size)} viewBox={`0 0 ${BOX} ${BOX}`} accessible={false}>
      <Path d="M8 5.5 V18.5 M16 5.5 V18.5" stroke={color} strokeWidth={4.2} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

export function SubtitlesIcon({ size, color }: IconProps) {
  return (
    <Svg width={ux(size)} height={ux(size)} viewBox={`0 0 ${BOX} ${BOX}`} accessible={false}>
      <Path
        d="M5.5 5 H18.5 A3 3 0 0 1 21.5 8 V16 A3 3 0 0 1 18.5 19 H5.5 A3 3 0 0 1 2.5 16 V8 A3 3 0 0 1 5.5 5 Z"
        stroke={color}
        strokeWidth={STROKE}
        fill="none"
      />
      <Path
        d="M6.5 14.5 H10.5 M13.5 14.5 H17.5 M6.5 10.5 H13 M16 10.5 H17.5"
        stroke={color}
        strokeWidth={STROKE}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

export function NextIcon({ size, color }: IconProps) {
  return (
    <Svg width={ux(size)} height={ux(size)} viewBox={`0 0 ${BOX} ${BOX}`} accessible={false}>
      <Path
        d="M5 5.4 C5 4.6 5.9 4.1 6.6 4.6 L15.2 11.2 C15.8 11.6 15.8 12.4 15.2 12.8 L6.6 19.4 C5.9 19.9 5 19.4 5 18.6 Z"
        fill={color}
      />
      <Path d="M18.5 5.5 V18.5" stroke={color} strokeWidth={3} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

export function CheckIcon({ size, color }: IconProps) {
  return (
    <Svg width={ux(size)} height={ux(size)} viewBox={`0 0 ${BOX} ${BOX}`} accessible={false}>
      <Path
        d="M5 12.5 L10 17.5 L19 7"
        stroke={color}
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}
