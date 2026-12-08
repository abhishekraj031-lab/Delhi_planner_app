import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Animated, Easing, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { colors } from '../theme';
import { Txt } from './ui';
import { post } from '../lib/bridge';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedRect = Animated.createAnimatedComponent(Rect);

/** The mark: a monument doorway with the sun, on indigo. */
const INDIGO = '#1E2A5A';
const ARCH_PATH = 'M45 122 V82 Q45 52 80 30 Q115 52 115 82 V122';
const GROUND_PATH = 'M30 122 H130';

const cl = (x: number) => Math.min(1, Math.max(0, x));
const prog = (t: number, a: number, b: number) => cl((t - a) / (b - a));
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const back = (x: number) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

/** Samples a function of time (seconds) into an animated value that follows the timeline, between a and b. */
function track(T: Animated.Value, a: number, b: number, fn: (t: number) => number | string, step = 1 / 30) {
  const n = Math.max(2, Math.ceil((b - a) / step));
  const ts: number[] = []; const vs: (number | string)[] = [];
  for (let i = 0; i <= n; i++) { const t = a + ((b - a) * i) / n; ts.push(t * 1000); vs.push(fn(t)); }
  return T.interpolate({ inputRange: ts, outputRange: vs as number[], extrapolate: 'clamp' });
}

const WORD = 'Ghummakad'.split('');

/** Launch screen: the arch tile appears, the doorway draws itself and the sun pops, then the mark slides left as "Ghummakad" unfolds beside it letter by letter. */
export function Splash({ onDone, ms = 5600 }: { onDone: () => void; ms?: number }) {
  const { width } = useWindowDimensions();
  const k = Math.min((width / 720) * 0.74, 0.55); // everything is laid out on a 720-unit stage
  const T = useRef(new Animated.Value(0)).current;
  const GAP = 24 * k;
  const [ww, setWw] = useState(0); // measured width of the wordmark
  const shift = ((ww || 500 * k) + GAP) / 2; // how far right the mark starts so it is centred alone

  const a = useMemo(() => {
    const scale = track(T, 1.3, 1.85, (t) => { const q = prog(t, 1.3, 1.8); return 1 + 0.14 * Math.sin(Math.PI * easeOut(q)) * (1 - q * 0.3); });
    const tileOp = track(T, 0.1, 0.4, (t) => prog(t, 0.1, 0.4));
    const arch = track(T, 0.5, 1.3, (t) => 200 * (1 - easeInOut(prog(t, 0.5, 1.3))));
    const ground = track(T, 1.15, 1.5, (t) => 100 * (1 - easeOut(prog(t, 1.15, 1.5))));
    const sun = track(T, 1.3, 1.8, (t) => 14 * Math.max(0, back(prog(t, 1.3, 1.8))));
    const slide = track(T, 2.0, 2.75, (t) => shift * (1 - easeInOut(prog(t, 2.0, 2.75))));
    const ripple = [1.35, 1.55].map((t0) => ({
      rx: track(T, t0, t0 + 0.9, (t) => 10 + 190 * easeOut(prog(t, t0, t0 + 0.9))),
      ry: track(T, t0, t0 + 0.9, (t) => 4 + 56 * easeOut(prog(t, t0, t0 + 0.9))),
      op: track(T, t0 - 0.01, t0 + 0.9, (t) => { const q = prog(t, t0, t0 + 0.9); return q > 0 && q < 1 ? 0.7 * (1 - q) : 0; }),
    }));
    const letters = WORD.map((_, i) => {
      const s = 2.35 + i * 0.05;
      return {
        op: track(T, s, s + 0.2, (t) => prog(t, s, s + 0.2)),
        y: track(T, s, s + 0.45, (t) => (1 - back(prog(t, s, s + 0.45))) * 30 * k),
        x: track(T, s, s + 0.45, (t) => (1 - easeOut(prog(t, s, s + 0.45))) * -26 * k),
        sc: track(T, s, s + 0.45, (t) => 0.5 + 0.5 * back(prog(t, s, s + 0.45))),
      };
    });
    const out = T.interpolate({ inputRange: [ms - 600, ms], outputRange: [1, 0], extrapolate: 'clamp' });
    return { tileOp, arch, ground, sun, scale, slide, ripple, letters, out };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, ms, shift]);

  useEffect(() => {
    post({ dx: 'bar', bg: '#ffffff', fg: '#111216' }); // preview only: colour the phone's status bar to match
    const run = Animated.timing(T, { toValue: ms, duration: ms, easing: Easing.linear, useNativeDriver: false });
    run.start(({ finished }) => { if (finished) { post({ dx: 'bar', bg: '#ffffff', fg: '#111216' }); onDone(); } });
    return () => run.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const S = 720 * k;
  const M = 180 * k;
  return (
    <Animated.View accessibilityLabel="Ghummakad" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', opacity: a.out, transform: [{ scale: a.out.interpolate({ inputRange: [0, 1], outputRange: [1.06, 1] }) }] }}>
      <StatusBar style="dark" />
      <View style={{ width: S, height: S, marginTop: -46, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={S} height={S} viewBox="0 0 720 720" style={{ position: 'absolute', left: 0, top: 0 }}>
          {a.ripple.map((r, i) => (
            <AnimatedEllipse key={i} cx={360} cy={432} rx={r.rx} ry={r.ry} stroke={colors.primary} strokeWidth={4} fill="none" opacity={r.op} />
          ))}
        </Svg>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Animated.View style={{ width: M, height: M, transform: [{ translateX: a.slide }, { scale: a.scale }], transformOrigin: '50% 85%' }}>
            <Svg width={M} height={M} viewBox="0 0 160 160">
              <AnimatedRect x={0} y={0} width={160} height={160} rx={36} fill={INDIGO} opacity={a.tileOp} />
              <AnimatedPath d={ARCH_PATH} stroke="#ffffff" strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" fill="none" strokeDasharray={[200, 200]} strokeDashoffset={a.arch} />
              <AnimatedPath d={GROUND_PATH} stroke={colors.primary} strokeWidth={9} strokeLinecap="round" fill="none" strokeDasharray={[100, 100]} strokeDashoffset={a.ground} />
              <AnimatedCircle cx={80} cy={90} r={a.sun} fill={colors.primary} />
            </Svg>
          </Animated.View>
          <View onLayout={(e) => setWw(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', marginLeft: GAP }}>
            {WORD.map((c, i) => (
              <Animated.View key={i} style={{ opacity: a.letters[i].op, transform: [{ translateX: a.letters[i].x }, { translateY: a.letters[i].y }, { scale: a.letters[i].sc }] }}>
                <Txt style={{ fontSize: 96 * k, color: INDIGO, fontFamily: 'Baloo2_800ExtraBold', letterSpacing: -1 * k, lineHeight: 124 * k }}>{c}</Txt>
              </Animated.View>
            ))}
          </View>
        </View>
      </View>
    </Animated.View>
  );
}
