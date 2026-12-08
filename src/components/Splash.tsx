import React, { useEffect, useMemo, useRef } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Animated, Easing, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { colors } from '../theme';
import { Txt } from './ui';
import { post } from '../lib/bridge';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** The mark: a monument doorway with the sun. In the wordmark it stands in for the first "a". */
const INDIGO = '#1E2A5A';
const ARCH_PATH = 'M10 74 V40 Q10 18 30 4 Q50 18 50 40 V74';
const GROUND_PATH = 'M0 77 H60';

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

const LEFT = 'Ghumm'.split('');
const RIGHT = 'kad'.split('');

/** Launch screen: "Ghumm…kad" rises letter by letter, then the doorway draws itself in the gap, the ground line runs under it and the sun pops in. */
export function Splash({ onDone, ms = 5600 }: { onDone: () => void; ms?: number }) {
  const { width } = useWindowDimensions();
  const k = Math.min((width / 720) * 0.74, 0.55); // everything is laid out on a 720-unit stage
  const T = useRef(new Animated.Value(0)).current;
  const fs = 118 * k;

  const a = useMemo(() => {
    const letter = (idx: number) => {
      const s = 0.3 + idx * 0.07;
      return {
        op: track(T, s, s + 0.2, (t) => prog(t, s, s + 0.2)),
        y: track(T, s, s + 0.45, (t) => (1 - back(prog(t, s, s + 0.45))) * 34 * k),
        sc: track(T, s, s + 0.45, (t) => 0.5 + 0.5 * back(prog(t, s, s + 0.45))),
      };
    };
    const left = LEFT.map((_, i) => letter(i));
    const right = RIGHT.map((_, i) => letter(LEFT.length + 1 + i));
    const arch = track(T, 1.0, 1.9, (t) => 200 * (1 - easeInOut(prog(t, 1.0, 1.9))));
    const ground = track(T, 1.7, 2.1, (t) => 70 * (1 - easeOut(prog(t, 1.7, 2.1))));
    const sun = track(T, 1.9, 2.4, (t) => 10 * Math.max(0, back(prog(t, 1.9, 2.4))));
    const ripple = [2.0, 2.25].map((t0) => ({
      rx: track(T, t0, t0 + 1.0, (t) => (10 + 190 * easeOut(prog(t, t0, t0 + 1.0))) * k),
      ry: track(T, t0, t0 + 1.0, (t) => (4 + 50 * easeOut(prog(t, t0, t0 + 1.0))) * k),
      op: track(T, t0 - 0.01, t0 + 1.0, (t) => { const q = prog(t, t0, t0 + 1.0); return q > 0 && q < 1 ? 0.7 * (1 - q) : 0; }),
    }));
    const out = T.interpolate({ inputRange: [ms - 600, ms], outputRange: [1, 0], extrapolate: 'clamp' });
    return { left, right, arch, ground, sun, ripple, out };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, ms]);

  useEffect(() => {
    post({ dx: 'bar', bg: '#ffffff', fg: '#111216' }); // preview only: colour the phone's status bar to match
    const run = Animated.timing(T, { toValue: ms, duration: ms, easing: Easing.linear, useNativeDriver: false });
    run.start(({ finished }) => { if (finished) { post({ dx: 'bar', bg: '#ffffff', fg: '#111216' }); onDone(); } });
    return () => run.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const AW = 0.62 * fs; // the doorway is as wide as a letter and as tall as the "G" and "d"
  const AH = AW * (80 / 60);
  const BASE = 0.31 * fs; // distance from the bottom of a text line to the baseline
  const RW = AW * 6;
  const RH = AH * 1.6;
  const txt = { fontSize: fs, color: INDIGO, fontFamily: 'Baloo2_800ExtraBold', letterSpacing: -1 * k, lineHeight: fs * 1.3 } as const;
  const L = (c: string, i: number, set: typeof a.left) => (
    <Animated.View key={c + i} style={{ opacity: set[i].op, transform: [{ translateY: set[i].y }, { scale: set[i].sc }] }}>
      <Txt style={txt}>{c}</Txt>
    </Animated.View>
  );
  return (
    <Animated.View accessibilityLabel="Ghummakad" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', opacity: a.out, transform: [{ scale: a.out.interpolate({ inputRange: [0, 1], outputRange: [1.06, 1] }) }] }}>
      <StatusBar style="dark" />
      <View style={{ width: 720 * k, marginTop: -46, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
          {LEFT.map((c, i) => L(c, i, a.left))}
          <View style={{ width: AW, height: AH, marginBottom: BASE - 0.0375 * AH, marginHorizontal: 0.04 * fs }}>
            <Svg width={RW} height={RH} style={{ position: 'absolute', left: (AW - RW) / 2, top: (AH * 77) / 80 - RH / 2 }}>
              {a.ripple.map((r, i) => (
                <AnimatedEllipse key={i} cx={RW / 2} cy={RH / 2} rx={r.rx} ry={r.ry} stroke={colors.primary} strokeWidth={3} fill="none" opacity={r.op} />
              ))}
            </Svg>
            <Svg width={AW} height={AH} viewBox="0 0 60 80" style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
              <AnimatedPath d={ARCH_PATH} stroke={INDIGO} strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" fill="none" strokeDasharray={[200, 200]} strokeDashoffset={a.arch} />
              <AnimatedPath d={GROUND_PATH} stroke={colors.primary} strokeWidth={9} strokeLinecap="round" fill="none" strokeDasharray={[70, 70]} strokeDashoffset={a.ground} />
              <AnimatedCircle cx={30} cy={52} r={a.sun} fill={colors.primary} />
            </Svg>
          </View>
          {RIGHT.map((c, i) => L(c, i, a.right))}
        </View>
      </View>
    </Animated.View>
  );
}
