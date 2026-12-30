import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';

/** Height the floating tab bar takes at the bottom of a screen, before the phone's own bottom inset. Lists add this as bottom padding. */
export const TAB_BAR_SPACE = 96;

type Props = {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** light: frosted white, for controls on white or light content. dark: smoked glass with white text, for controls over photos. */
  tone?: 'light' | 'dark';
  radius?: number;
  intensity?: number;
};

/**
 * One piece of frosted glass. Used only for the control layer (tab bar, search, pills on photos, bottom bar).
 * iOS and web blur what is behind it. Android shows the same fill without blur, with a firmer tint so text stays readable.
 */
export function Glass({ children, style, tone = 'light', radius = 24, intensity = 40 }: Props) {
  const dark = tone === 'dark';
  const android = Platform.OS === 'android';
  const fill = dark ? (android ? 'rgba(18,22,30,0.62)' : 'rgba(18,22,30,0.36)') : android ? 'rgba(255,255,255,0.94)' : 'rgba(255,255,255,0.68)';
  return (
    <View style={[g.wrap, { borderRadius: radius, borderColor: dark ? 'rgba(255,255,255,0.28)' : 'rgba(70,35,10,0.08)' }, style]}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden', zIndex: -1 }]} pointerEvents="none">
        {android ? null : <BlurView intensity={intensity} tint={dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: fill }]} />
        <View style={[g.sheen, { backgroundColor: dark ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.9)' }]} />
      </View>
      {children}
    </View>
  );
}
const g = StyleSheet.create({
  wrap: { zIndex: 0, borderWidth: 1, shadowColor: '#46230A', shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  sheen: { position: 'absolute', top: 0, left: 12, right: 12, height: 1 },
});
