import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import { Heart } from 'lucide-react-native';
import { colors } from '../theme';
import { Glass } from './Glass';

const NATIVE = process.env.EXPO_OS !== 'web';

/** A Pressable that shrinks a little under the finger and springs back, so every icon button answers the tap. */
export function Tap({ children, style, to = 0.88, ...rest }: Omit<PressableProps, 'children' | 'style'> & { children?: React.ReactNode; style?: StyleProp<ViewStyle>; to?: number }) {
  const v = useRef(new Animated.Value(1)).current;
  const go = (x: number) => Animated.spring(v, { toValue: x, useNativeDriver: NATIVE, speed: 40, bounciness: x === 1 ? 10 : 0 }).start();
  return (
    <Pressable {...rest} onPressIn={(e) => { go(to); rest.onPressIn?.(e); }} onPressOut={(e) => { go(1); rest.onPressOut?.(e); }} style={style}>
      <Animated.View style={{ transform: [{ scale: v }] }}>{children}</Animated.View>
    </Pressable>
  );
}

/** Glass heart that pops when a place gets saved. */
export function HeartButton({ saved, onPress, label, style }: { saved: boolean; onPress: () => void; label: string; style?: StyleProp<ViewStyle> }) {
  const pop = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (saved) Animated.sequence([
      Animated.spring(pop, { toValue: 1.35, useNativeDriver: NATIVE, speed: 50, bounciness: 0 }),
      Animated.spring(pop, { toValue: 1, useNativeDriver: NATIVE, speed: 20, bounciness: 16 }),
    ]).start();
  }, [saved, pop]);
  return (
    <Tap onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={label} style={style} to={0.85}>
      <Glass tone="dark" radius={22} intensity={30} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={{ transform: [{ scale: pop }] }}>
          <Heart size={22} color={saved ? '#ff385c' : colors.white} fill={saved ? '#ff385c' : 'transparent'} strokeWidth={2} />
        </Animated.View>
      </Glass>
    </Tap>
  );
}
