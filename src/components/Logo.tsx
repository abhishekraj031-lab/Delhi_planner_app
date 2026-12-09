import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';
import { colors } from '../theme';

/** Ghummakad mark: an arch with a ground line and a sun, drawn in one colour (the sun is lighter). */
export function Logo({ size = 80, color = colors.white }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Ghummakad logo">
      <Path d="M36 82 V52 Q36 34 50 22 Q64 34 64 52 V82" stroke={color} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Path d="M28 84 H72" stroke={color} strokeWidth={7} strokeLinecap="round" fill="none" />
      <Circle cx={50} cy={62} r={7.5} fill={color} opacity={0.6} />
    </Svg>
  );
}
