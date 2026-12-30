import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Heart } from 'lucide-react-native';
import { colors } from '../theme';

const NATIVE = process.env.EXPO_OS !== 'web';

/** 0 to 1 and back to 0, forever, easing both ways. `ms` is one full trip each way. */
export function useSway(ms: number, delay = 0) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
      Animated.timing(v, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
    ]));
    const t = setTimeout(() => loop.start(), delay);
    return () => { clearTimeout(t); loop.stop(); };
  }, [v, ms, delay]);
  return v;
}

/**
 * A heart that looks solid: stacked layers give it thickness, it turns slowly from side to side and floats,
 * and a soft shadow underneath shrinks as it rises.
 */
export function Heart3D({ size = 96 }: { size?: number }) {
  const t = useSway(2600);
  const LAYERS = 8;
  const rot = t.interpolate({ inputRange: [0, 1], outputRange: ['-32deg', '32deg'] });
  const lift = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -10, 0] });
  const shadowScale = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.8, 1] });
  return (
    <View style={{ width: size * 1.6, height: size * 1.6, alignItems: 'center', justifyContent: 'center' }} accessible={false}>
      <Animated.View style={[s.shadow, { width: size * 0.9, transform: [{ scaleX: shadowScale }] }]} />
      <Animated.View style={{ width: size, height: size, transform: [{ perspective: 600 }, { translateY: lift }, { rotateY: rot }] }}>
        {Array.from({ length: LAYERS }).map((_, i) => {
          const top = i === LAYERS - 1;
          const shade = ['#8F3407', '#9C3A08', '#AA4009', '#B8470B', '#C74E0C', '#D9560F', '#E85F13', colors.primary][i];
          const dx = t.interpolate({ inputRange: [0, 1], outputRange: [(LAYERS - 1 - i) * 1.6, -(LAYERS - 1 - i) * 1.6] });
          return (
            <Animated.View key={i} style={[StyleSheet.absoluteFill, { transform: [{ translateX: dx }], alignItems: 'center', justifyContent: 'center' }]}>
              <Heart size={size} color={shade} fill={shade} strokeWidth={top ? 0 : 1} />
            </Animated.View>
          );
        })}
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
          <View style={[s.shine, { width: size * 0.16, height: size * 0.1, left: size * 0.22, top: size * 0.2 }]} />
        </View>
      </Animated.View>
    </View>
  );
}

/** Anything that bobs gently, each with its own timing so a group of them never moves in step. */
export function Bob({ children, ms = 2200, delay = 0, dy = 8, style }: { children: React.ReactNode; ms?: number; delay?: number; dy?: number; style?: object }) {
  const t = useSway(ms, delay);
  return <Animated.View style={[style, { transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -dy] }) }] }]}>{children}</Animated.View>;
}
const s = StyleSheet.create({
  shadow: { position: 'absolute', bottom: 6, height: 14, borderRadius: 40, backgroundColor: 'rgba(70,35,10,0.16)' },
  shine: { position: 'absolute', borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.55)', transform: [{ rotate: '-30deg' }] },
});
