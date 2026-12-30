import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, Linking, Modal, NativeScrollEvent, NativeSyntheticEvent, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Baby, ChevronDown, ChevronLeft, Clock, Info, MapPin, Navigation, Share2, Star, Ticket, TrainFront } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Coords, Place } from '../types';
import { colors } from '../theme';
import { SUPPORT_EMAIL } from '../config';
import { photos } from '../data/photos';
import { tints } from '../data/tints';
import { DAY_NAMES, FULL_DAY_NAMES, getStatus } from '../lib/status';
import { formatFee, hasPrice } from '../lib/pricing';
import { formatAway } from '../lib/distance';
import { sunTimes, usesSun } from '../lib/sun';
import { formatChecked, formatCount, googleReviewsUrl } from '../lib/rating';
import { Button, NotAvailable, Txt, Unverified } from './ui';
import { PlaceVisual } from './Visual';
import { CommuteCards } from './CommuteCards';
import { CITIES } from '../data/cities';
import { areaLabel, statusText } from './PlaceCard';
import { clock, tr } from '../i18n';
import { inFrame, post, useBarOverlay } from '../lib/bridge';
import { useExtLink } from '../lib/links';
import { shareText } from '../lib/wall';
import { setTopBarColor, topEdgeColor } from '../lib/photo';
import { ShareSheet } from './ShareSheet';
import { Glass } from './Glass';
import { HeartButton, Tap } from './Tap';

type Nearby = { place: Place; km: number };
type Props = { place: Place | null; km: number | null; loc: Coords | null; locState: 'idle' | 'asking' | 'denied' | 'error'; onAllowLocation: () => void; day: number; today: Date | null; saved: boolean; nearby: Nearby[]; onOpenPlace: (id: string) => void; onClose: () => void; onToggleSave: () => void };

const HERO_H = 380;
/** Colours for text on the light page. */
const L = { text: colors.heading, body: colors.text, sub: colors.sub, line: colors.line, chip: colors.fill, chipLine: colors.line, link: colors.primaryText };
const DOT: Record<string, string> = { open: '#7CE0A0', closed: '#dc2626', partial: '#FBBF24', unknown: '#9ca3af' };

export const directionsUrl = (p: Place) =>
  Platform.OS === 'ios'
    ? `http://maps.apple.com/?daddr=${p.lat},${p.lng}&q=${encodeURIComponent(p.name)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;

/** The photo has a dark fade at its top edge, so the browser bar takes that darker colour and the two look like one surface. */
function darken(rgb: string, keep: number) {
  const m = rgb.match(/\d+/g);
  if (!m) return '#2b2623';
  return `rgb(${m.slice(0, 3).map((n) => Math.round(Number(n) * keep)).join(', ')})`;
}
/** The dark page colour for a place: taken from its photo, or from the placeholder colour when it has none. */
function tintFor(p: Place): string {
  if (tints[p.id]) return tints[p.id];
  const m = /^#?([0-9a-f]{6})$/i.exec(p.color ?? '');
  if (!m) return '#2b2623';
  const n = parseInt(m[1], 16);
  const ch = (v: number) => Math.round(v * 0.22).toString(16).padStart(2, '0');
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}
/** A shade lighter than a colour: mixes in a little white. */
function lift(hex: string, amount: number) {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const ch = (v: number) => Math.round(v + (255 - v) * amount).toString(16).padStart(2, '0');
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}
/** Melts the bottom of the photo into the page colour: many thin strips whose opacity rises on a smooth curve. */
function Fade({ color, height }: { color: string; height: number }) {
  const strip = 3; // whole pixels, no overlap, so no seams show between strips
  const steps = Math.round(height / strip);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: steps * strip }}>
      {Array.from({ length: steps }).map((_, i) => {
        const t = (i + 0.5) / steps;
        return <View key={i} style={{ height: strip, backgroundColor: color, opacity: Math.min(1, t * t * (3 - 2 * t) * 1.04) }} />;
      })}
    </View>
  );
}
/** The page's own wording for a ticket line: strips a trailing "(counter)" or "(online)" and says which it was. */
function ticketMode(label: string): { name: string; mode: 'counter' | 'online' | null } {
  const m = /^(.*?)\s*\((counter|online)\)\s*$/i.exec(label);
  return m ? { name: m[1], mode: m[2].toLowerCase() as 'counter' | 'online' } : { name: label, mode: null };
}
const isPrice = (v: string) => /^(₹\s?[\d,]+|free)$/i.test(v.trim());

function Notch({ color, side }: { color: string; side: 'top' | 'bottom' }) {
  return <View style={[s.notch, { backgroundColor: color }, side === 'top' ? { top: -9 } : { bottom: -9 }]} />;
}
function TicketCard({ label, sub, value, unverified, bg }: { label: string; sub?: string; value: string; unverified?: boolean; bg: string }) {
  const priced = isPrice(value);
  return (
    <View style={s.ticket}>
      <View style={{ flex: 1, padding: 16, paddingRight: 12, gap: 2, justifyContent: 'center' }}>
        {sub ? <Txt w="bold" style={{ fontSize: 10.5, letterSpacing: 1.3, color: colors.primaryText }}>{sub.toUpperCase()}</Txt> : null}
        <Txt w="bold" style={{ fontSize: 16, lineHeight: 20, color: colors.heading }}>{tr(label)}</Txt>
        {priced ? null : <Txt w="semi" style={{ fontSize: 14, lineHeight: 20, color: colors.text }}>{tr(value)}</Txt>}
        {unverified ? <View style={s.unv}><Txt w="bold" style={{ fontSize: 11, color: '#8a5a00' }}>{tr('Not verified')}</Txt></View> : null}
      </View>
      {priced ? (
        <>
          <View style={s.perf}>{Array.from({ length: 9 }).map((_, i) => <View key={i} style={s.perfDot} />)}</View>
          <View style={s.stub}><Txt w="bold" style={{ fontSize: value.length > 5 ? 26 : 28, color: colors.primaryText }}>{tr(value.trim())}</Txt></View>
          <Notch color={bg} side="top" /><Notch color={bg} side="bottom" />
        </>
      ) : null}
    </View>
  );
}
function Sect({ title, children, gap = 8 }: { title?: string; children: React.ReactNode; gap?: number }) {
  return (
    <View style={{ paddingTop: 18, gap }}>
      {title ? <Txt w="bold" style={{ fontSize: 20, color: L.text }}>{title}</Txt> : null}
      {children}
    </View>
  );
}
/** One fold-out row: title (and a short hint) always visible, the detail opens on tap. */
function Fold({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  const [on, setOn] = useState(false);
  return (
    <View style={s.fold}>
      <Tap onPress={() => setOn(!on)} accessibilityRole="button" accessibilityState={{ expanded: on }} to={0.98} style={{}}>
        <View style={s.foldHead}>
          <Txt w="bold" style={{ fontSize: 16, color: L.text, flex: 1 }}>{title}</Txt>
          {hint ? <Txt style={{ fontSize: 13, color: L.sub }}>{hint}</Txt> : null}
          <View style={{ transform: [{ rotate: on ? '180deg' : '0deg' }] }}><ChevronDown size={20} color={L.sub} strokeWidth={2.2} /></View>
        </View>
      </Tap>
      {on ? <View style={{ gap: 10, paddingBottom: 16 }}>{children}</View> : null}
    </View>
  );
}
function Tile({ icon, label, value, dot }: { icon?: React.ReactNode; label: string; value: string; dot?: string }) {
  return (
    <View style={s.tile} accessible accessibilityLabel={`${label}: ${value}`}>
      {dot ? <View style={[s.dotMark, { backgroundColor: dot }]} /> : icon}
      <Txt w="semi" numberOfLines={1} style={{ fontSize: 13, color: L.text, flexShrink: 1 }}>{value}</Txt>
    </View>
  );
}
const Chip2 = ({ children }: { children: React.ReactNode }) => <View style={s.chip}>{children}</View>;
function AboutText({ text }: { text: string }) {
  const [more, setMore] = useState(false);
  const long = text.length > 150; // about three lines on a phone
  return (
    <View>
      <Txt style={s.body} numberOfLines={more ? undefined : 3}>{text}</Txt>
      {long ? (
        <Tap onPress={() => setMore(!more)} accessibilityRole="button" hitSlop={8} to={0.95} style={{ alignSelf: 'flex-start', marginTop: 4 }}>
          <Txt w="bold" style={{ fontSize: 14, color: L.link }}>{more ? tr('Show less') : tr('Show more')}</Txt>
        </Tap>
      ) : null}
    </View>
  );
}
function Row({ label, value, unverified }: { label: string; value: string; unverified?: boolean }) {
  return (
    <View style={s.row}>
      <Txt style={[s.body, { flex: 1 }]}>{tr(label)}</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', flexShrink: 1 }}>
        {value === 'Not available' ? <NotAvailable size={15} /> : <Txt w="semi" style={[s.body, { textAlign: 'right', flexShrink: 1, color: L.text }]}>{tr(value)}</Txt>}
        {unverified ? <Unverified /> : null}
      </View>
    </View>
  );
}
/** The main call to action: a round-ended orange pill, sized to its label so it sits at the right of the bar. */
function CtaPill({ label, url, onPress }: { label: string; url: string; onPress: () => void }) {
  const ref = useExtLink(url);
  return (
    <View ref={ref}>
      <Tap onPress={onPress} accessibilityRole="link" accessibilityLabel={label} to={0.95} style={{}}>
        <View style={s.cta}><Navigation size={19} color={colors.white} strokeWidth={2.3} /><Txt w="bold" style={{ fontSize: 16, color: colors.white }}>{label}</Txt></View>
      </Tap>
    </View>
  );
}
type TabKey = 'about' | 'hours' | 'tickets' | 'getting';
const TAB_ICON = { about: Info, hours: Clock, tickets: Ticket, getting: Navigation } as const;
function Tabs({ items, active, onPick, compact }: { items: { key: TabKey; label: string; short?: string }[]; active: TabKey; onPick: (k: TabKey) => void; compact?: boolean }) {
  return (
    <View style={s.tabs}>
      {items.map((it) => {
        const on = it.key === active;
        const Icon = TAB_ICON[it.key];
        return (
          <Tap key={it.key} onPress={() => onPick(it.key)} accessibilityRole="tab" accessibilityLabel={it.label} accessibilityState={{ selected: on }} to={0.94} style={{ flex: on ? 1.9 : 1 }}>
            <View style={[s.tab, on && s.tabOn]}>
              <Icon size={on ? 18 : 21} color={on ? colors.primary : colors.sub} strokeWidth={2.2} />
              {on ? <Txt w="bold" numberOfLines={1} style={{ fontSize: 13, color: colors.heading }}>{compact ? it.short ?? it.label : it.label}</Txt> : null}
            </View>
          </Tap>
        );
      })}
    </View>
  );
}
const CircleBtn = ({ children, onPress, label, side, top }: { children: React.ReactNode; onPress: () => void; label: string; side: 'left' | 'right'; top: number }) => (
  <Tap onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={[s.circle, { top, [side]: 16 }]}><Glass tone="dark" radius={22} intensity={30} style={s.circleIn}>{children}</Glass></Tap>
);

export function PlaceDetail({ place, km, loc, locState, onAllowLocation, day, today, saved, nearby, onOpenPlace, onClose, onToggleSave }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [tab, setTab] = useState<TabKey>('about'); // the tab lit up: follows the scroll, and tapping one scrolls to its section
  const [stuck, setStuck] = useState(false);
  const pos = useRef({ frame: 0, tabs: 0, body: 0, about: 0, hours: 0, tickets: 0, getting: 0 });
  const [mode, setMode] = useState<'counter' | 'online'>('online');
  const scroller = useRef<any>(null);
  // Preview only: let the photo run under the phone's status bar, with no white strip above it.
  useBarOverlay(!!place, '#ffffff');
  useEffect(() => {
    if (!place) return;
    // On the live website the browser's top bar takes the photo's top-edge colour, so there is no white strip.
    let live = true;
    const t = setTimeout(() => {
      try {
        const els = (globalThis as any).document?.querySelectorAll(`[aria-label="Photo of ${place.name.replace(/"/g, '\\"')}"] img`);
        const uri = els && els.length ? els[els.length - 1].src : null; // the page on top is the last one drawn
        if (uri) topEdgeColor(uri).then((c) => { if (live) setTopBarColor(c ? darken(c, 0.55) : '#2b2623'); });
      } catch { /* cosmetic only */ }
    }, 450);
    return () => { live = false; clearTimeout(t); setTopBarColor(null); };
  }, [!!place]);
  // Every place opens at the top, on its About tab.
  useEffect(() => { setPage(0); setTab('about'); setStuck(false); setMode('online'); scroller.current?.scrollTo({ y: 0, animated: false }); }, [place?.id]);
  const p = place;
  const bg = useMemo(() => (p ? lift(tintFor(p), 0.9) : '#f5f1ec'), [p?.id]); // pale tint of the photo's own colour
  const panel = '#ffffff';
  if (!p) return null;

  // One photo per place today. Add more entries here later and the swipe + dots appear automatically.
  const images: (typeof photos)[string][] = photos[p.id] ? [photos[p.id]] : [];
  const slides = Math.max(1, images.length);
  const st = getStatus(p, day, today ?? undefined);
  const stText = statusText(p, day, today);
  const open = [1, 2, 3, 4, 5, 6, 0].filter((d) => !(p.closedDays ?? []).includes(d)).map((d) => DAY_NAMES[d]);
  const fee = formatFee(p, day);
  // Quick facts, shown only when the data is known.
  const facts: string[] = [];
  if (hasPrice(p, day) && p.price.weekday.i === 0 && !p.price.unverified) facts.push(tr('Free entry'));
  if (p.closedDays) {
    if (p.closedDays.length === 0) facts.push(tr('Open daily'));
    else if (p.closedDays.length < 7) facts.push(tr('Closed {days}', { days: p.closedDays.map((d) => DAY_NAMES[d]).join(', ') }));
  }
  if (p.metro && !p.metroUnverified) facts.push(tr('Metro: {station}', { station: p.metro.replace(/\s*\(.*\)$/, '') }));
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / width));
  const top = insets.top + 8 + (inFrame ? 53 : 0);
  const tabs: { key: TabKey; label: string; short?: string }[] = [
    { key: 'about', label: tr('About') }, { key: 'hours', label: tr('Hours') }, { key: 'tickets', label: tr('Tickets') }, { key: 'getting', label: tr('Getting there'), short: tr('Reach') },
  ];
  // Ticket lines: when the same fare has a counter and an online price, a switch picks which to show.
  const parsed = p.tickets.map((t) => ({ ...t, ...ticketMode(t.label) }));
  const hasModes = parsed.some((t) => t.mode === 'counter') && parsed.some((t) => t.mode === 'online');
  const shownTickets = parsed.filter((t) => !hasModes || t.mode === null || t.mode === mode);
  const NAV_H = top + 52;
  const mark = (k: 'frame' | 'tabs' | 'body' | TabKey) => (e: LayoutChangeEvent) => { pos.current[k] = e.nativeEvent.layout.y; };
  const secTop = (k: TabKey) => pos.current.frame + pos.current.body + pos.current[k];
  const onMainScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const sticky = y > pos.current.frame + pos.current.tabs - NAV_H + 20;
    if (sticky !== stuck) setStuck(sticky);
    let cur: TabKey = 'about';
    for (const t of tabs) if (secTop(t.key) - NAV_H - 40 <= y) cur = t.key;
    if (cur !== tab) setTab(cur);
  };
  const goTo = (k: TabKey) => {
    setTab(k);
    scroller.current?.scrollTo({ y: Math.max(0, secTop(k) - NAV_H - 8), animated: true });
  };
  // Message for friends and family: only facts we actually have.
  const onShare = async () => {
    const lines = [tr('Check out {name} ({area}) on Ghummakad', { name: p.name, area: p.area })];
    if (p.hoursText) lines.push(`🕐 ${p.hoursText}`);
    if (fee) lines.push(`🎟 ${fee}`);
    if (p.metro) lines.push(`🚇 ${p.metro}`);
    const text = lines.join('\n');
    if ((await shareText(text)) === 'unsupported') setShareMsg(text);
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: bg }}>
        <ScrollView key={p.id} ref={scroller} showsVerticalScrollIndicator={false} onScroll={onMainScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 130 }}>
          {/* Photo */}
          <View style={{ height: HERO_H, backgroundColor: bg }}>
            {slides > 1 ? (
              <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll}>
                {images.map((_, i) => (
                  <View key={i} style={{ width, height: HERO_H }}><PlaceVisual place={p} height={HERO_H} radius={{}} /></View>
                ))}
              </ScrollView>
            ) : (
              <View style={{ width, height: HERO_H }}><PlaceVisual place={p} height={HERO_H} radius={{}} /></View>
            )}
            <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: top + 70, experimental_backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0.55), rgba(0,0,0,0))' }} />
            {slides > 1 ? (
              <View style={s.dots} pointerEvents="none">
                {Array.from({ length: slides }).map((_, i) => <View key={i} style={[s.dot, i === page && s.dotOn]} />)}
              </View>
            ) : null}
          </View>

          {/* Title, tabs and content all sit in one rounded white frame */}
          <View style={[s.frame, { backgroundColor: panel }]} onLayout={mark('frame')}>

          <View style={s.title}>
            <Txt w="bold" style={s.kicker}>{`${tr(p.category)} · ${areaLabel(p)}`.toUpperCase()}</Txt>
            <Txt w="bold" style={s.name}>{p.name}</Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 8 }}>
              {km != null ? <View style={s.meta}><MapPin size={15} color={colors.primary} strokeWidth={2.2} /><Txt w="semi" style={s.metaTxt}>{formatAway(km)}</Txt></View> : null}
              {p.rating ? <View style={s.meta}><Star size={14} color="#E9A100" fill="#E9A100" strokeWidth={1.5} /><Txt w="semi" style={s.metaTxt}>{p.rating.score.toFixed(1)}</Txt></View> : null}
            </View>
          </View>
          <View onLayout={mark('tabs')}><Tabs items={tabs} active={tab} onPick={goTo} /></View>

          <View style={{ paddingHorizontal: 12, paddingBottom: 8 }} onLayout={mark('body')}>
            <View onLayout={mark('about')} style={s.section}>
              <View style={{ paddingTop: 20, gap: 24 }}>
                {p.description ? <AboutText text={p.description} /> : <NotAvailable size={15} />}
                <View style={s.tiles}>
                  {stText.text ? <Tile label={tr('Today')} value={stText.text} dot={DOT[st.kind]} /> : null}
                  {p.duration ? <Tile label={tr('Visit')} value={p.duration} icon={<Clock size={15} color={L.sub} strokeWidth={2.2} />} /> : null}
                  {p.metro && !p.metroUnverified ? <Tile label={tr('Metro')} value={p.metro.replace(/\s*\(.*\)$/, '')} icon={<TrainFront size={15} color={L.sub} strokeWidth={2.2} />} /> : null}
                  {p.kidsFriendly ? <Tile label={tr('Kids')} value={tr('Kid-friendly')} icon={<Baby size={15} color="#16a34a" strokeWidth={2.2} />} /> : null}
                </View>
                <View>
                  {p.thingsToKnow?.length ? (
                    <Fold title={tr('Things to know')}>
                      {p.thingsToKnow.map((t) => <View key={t} style={s.tip}><View style={s.bullet} /><Txt style={[s.body, { flex: 1 }]}>{t}</Txt></View>)}
                    </Fold>
                  ) : null}
                  {p.rating ? (
                    <Fold title={tr('Google rating')} hint={`${p.rating.score.toFixed(1)} · ${formatCount(p.rating.count)}`}>
                      <Txt style={{ fontSize: 13, color: L.sub }}>{tr('{count} Google reviews', { count: formatCount(p.rating.count) })}</Txt>
                      <Txt style={{ fontSize: 12, lineHeight: 18, color: L.sub }}>{tr('Source: {source}. Checked {date}. Ratings change over time.', { source: p.rating.source, date: formatChecked(p.rating.checked) })}</Txt>
                      <Pressable accessibilityRole="link" hitSlop={{ top: 12, bottom: 12 }} onPress={() => Linking.openURL(googleReviewsUrl(p))}>
                        <Txt w="semi" style={{ fontSize: 14, color: L.link, textDecorationLine: 'underline' }}>{tr('See reviews on Google Maps')}</Txt>
                      </Pressable>
                    </Fold>
                  ) : null}
                  {p.rules.length ? (
                    <Fold title={tr('What’s allowed')}>
                      {p.rules.map((r) => <Row key={r.label} label={r.label} value={r.value} />)}
                    </Fold>
                  ) : null}
                  <Fold title={tr('Sources and corrections')}>
                    <Txt style={{ fontSize: 12, lineHeight: 18, color: L.sub }}>
                      {tr('Source: {source}.', { source: p.source })} {p.verifiedNote}
                      {p.photoCredit ? `\n${tr('Photo: {credit} (Wikimedia Commons)', { credit: p.photoCredit })}` : ''}
                      {p.duration && p.durationSource ? `\n${tr('Typical visit time is how long people usually spend here, including walking around. Source: {source}.', { source: p.durationSource })}` : ''}
                      {p.kidsFriendly ? `\n${tr('Kid-friendly: listed by {source}.', { source: p.kidsFriendly })}` : ''}
                    </Txt>
                    <Pressable accessibilityRole="link" hitSlop={{ top: 12, bottom: 12 }} onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Correction: ${p.name}`)}`)}>
                      <Txt style={{ fontSize: 14, color: L.link, textDecorationLine: 'underline' }}>{tr('Report wrong information')}</Txt>
                    </Pressable>
                  </Fold>
                </View>
              </View>
            </View>
            <View style={s.divider} />

            <View onLayout={mark('hours')} style={s.section}>
              <Sect title={tr('Opening hours')}>
                {p.closedDays ? (
                  <>
                    <Row label="Open" value={open.join(', ')} />
                    <Row label="Closed" value={p.closedDays.length ? p.closedDays.map((d) => FULL_DAY_NAMES[d]).join(', ') : 'No weekly closed day'} />
                  </>
                ) : <Row label="Open days" value="Not available" />}
                <View style={s.row}>
                  <Txt style={[s.body, { flex: 1 }]}>{tr('Timing')}</Txt>
                  {p.hoursText ? (
                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', flexShrink: 1 }}>
                      <Txt w="semi" style={[s.body, { textAlign: 'right', flexShrink: 1, color: L.text }]}>{p.hoursText.replace(/ (AM|PM)/g, '\u00a0$1').replace(/ – /g, '\u00a0–\u2060\u00a0')}</Txt>
                      {p.hoursUnverified ? <Unverified /> : null}
                    </View>
                  ) : <NotAvailable size={15} />}
                </View>
                {usesSun(p) ? (() => { const sun = sunTimes(today ?? new Date(), p.city ?? 'delhi'); return (
                  <Txt style={{ fontSize: 13, lineHeight: 19, color: L.sub }}>{tr('Sunrise and sunset change through the year. Today in {city}: sunrise about {rise}, sunset about {set}.', { city: tr(CITIES[p.city ?? 'delhi'].name), rise: clock(sun.rise), set: clock(sun.set) })}</Txt>
                ); })() : null}
                {st.note ? <View style={s.note}><Txt style={{ fontSize: 14, color: colors.warn }}>{st.note}</Txt></View> : null}
              </Sect>
            </View>
            <View style={s.divider} />

            <View onLayout={mark('tickets')} style={s.section}>
              <Sect title={tr('Tickets')} gap={12}>
                {hasModes ? (
                  <View style={s.seg}>
                    {(['counter', 'online'] as const).map((m) => (
                      <Tap key={m} onPress={() => setMode(m)} accessibilityRole="button" accessibilityState={{ selected: mode === m }} to={0.96} style={{ flex: 1 }}>
                        <View style={[s.segIn, mode === m && s.segOn]}>
                          <Txt w={mode === m ? 'bold' : 'semi'} style={{ fontSize: 13, color: mode === m ? colors.heading : colors.sub }}>{m === 'counter' ? tr('Counter') : tr('Online')}</Txt>
                        </View>
                      </Tap>
                    ))}
                  </View>
                ) : null}
                {shownTickets.length
                  ? shownTickets.map((t) => <TicketCard key={t.label} label={t.name} sub={t.mode ? (t.mode === 'online' ? tr('Online price') : tr('Counter price')) : undefined} value={t.value} unverified={t.unverified} bg={panel} />)
                  : <NotAvailable size={15} />}
              </Sect>
            </View>
            <View style={s.divider} />

            <View onLayout={mark('getting')} style={s.section}>
              <Sect>
                <View style={s.whitePanel}><CommuteCards place={p} km={km} from={loc} day={day} locState={locState} onAllowLocation={onAllowLocation} /></View>
              </Sect>
            </View>
            {nearby.length ? (
            <>
            <View style={s.divider} />
                  <View style={{ gap: 12 }}>
                    <Txt w="bold" style={{ fontSize: 20, color: L.text }}>{tr('Nearby places')}</Txt>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }} style={{ marginHorizontal: -18 }}>
                      <View style={{ width: 6 }} />
                      {nearby.map(({ place: n, km: d }) => (
                        <Tap key={n.id} onPress={() => onOpenPlace(n.id)} accessibilityRole="button" accessibilityLabel={tr('Open {name}', { name: n.name })} to={0.96} style={s.near}>
                          <View style={{ borderRadius: 16, overflow: 'hidden' }}><PlaceVisual place={n} height={96} radius={{}} /></View>
                          <Txt w="semi" numberOfLines={1} style={{ fontSize: 14, color: L.text }}>{n.name}</Txt>
                          <Txt numberOfLines={1} style={{ fontSize: 12, color: getStatus(n, day).kind === 'closed' ? '#dc2626' : L.sub }}>{getStatus(n, day).kind === 'closed' ? getStatus(n, day).label : tr('{dist} from here', { dist: d < 1 ? tr('Under 1 km') : tr('{n} km', { n: d.toFixed(1) }) })}</Txt>
                        </Tap>
                      ))}
                      <View style={{ width: 6 }} />
                    </ScrollView>
                  </View>
                            </>
            ) : null}
          </View>
          </View>
        </ScrollView>

        {stuck ? (
          <View style={[s.sticky, { height: NAV_H }]}>
            <View style={{ position: 'absolute', left: 70, right: 70, top: top - 5 }}><Tabs items={tabs} active={tab} onPick={goTo} compact /></View>
          </View>
        ) : null}
        <CircleBtn onPress={onClose} label={tr('Back')} side="left" top={top}><ChevronLeft size={26} color={colors.white} /></CircleBtn>
        <View style={{ position: 'absolute', top, right: 16, flexDirection: 'row', gap: 10 }}>
          {stuck ? null : (
          <Tap onPress={onShare} hitSlop={4} accessibilityRole="button" accessibilityLabel={tr('Share')} style={s.circle2}>
            <Glass tone="dark" radius={22} intensity={30} style={s.circleIn}><Share2 size={20} color={colors.white} strokeWidth={2.2} /></Glass>
          </Tap>
          )}
          <HeartButton saved={saved} onPress={onToggleSave} label={saved ? tr('Remove from saved') : tr('Save place')} />
        </View>

        <ShareSheet text={shareMsg} onClose={() => setShareMsg(null)} />

        {/* Bottom bar */}
        <View pointerEvents="box-none" style={[s.barWrap, { bottom: Math.max(insets.bottom, 10) + 8 }]}>
        <Glass radius={36} style={s.bar}>
          <View style={{ flexShrink: 1 }}>
            <Txt style={{ fontSize: 12, color: L.sub }}>{tr('Entry fee')}</Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {fee ? <Txt w="bold" style={{ fontSize: 20, color: L.text }}>{fee}</Txt> : <NotAvailable size={14} />}
              {fee && p.price.unverified ? <Unverified /> : null}
            </View>
          </View>
          {p.bookUrl
            ? <CtaPill label={tr('Book tickets')} url={p.bookUrl} onPress={() => Linking.openURL(p.bookUrl as string)} />
            : <CtaPill label={tr('Directions')} url={directionsUrl(p)} onPress={() => Linking.openURL(directionsUrl(p))} />}
        </Glass>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  title: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16 },
  kicker: { fontSize: 12, letterSpacing: 1.4, color: colors.sub },
  name: { fontSize: 34, lineHeight: 38, letterSpacing: -0.5, color: colors.heading, marginTop: 4 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaTxt: { fontSize: 14, color: colors.text },
  frame: { marginTop: -56, marginHorizontal: 10, padding: 6, borderRadius: 34, borderWidth: 1, borderColor: colors.line, minHeight: 420, shadowColor: '#46230A', shadowOpacity: 0.08, shadowRadius: 22, shadowOffset: { width: 0, height: 8 } },
  tabs: { flexDirection: 'row', alignItems: 'center', padding: 4, gap: 2, borderRadius: 27, backgroundColor: 'rgba(70,35,10,0.06)' },
  tab: { height: 46, borderRadius: 23, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 6 },
  tabOn: { backgroundColor: 'rgba(255,255,255,0.95)', borderWidth: 1, borderColor: 'rgba(70,35,10,0.08)', shadowColor: '#46230A', shadowOpacity: 0.16, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  body: { fontSize: 15, lineHeight: 24, color: L.body },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, minHeight: 28, paddingVertical: 2 },
  near: { width: 150, gap: 4 },
  sticky: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: 'rgba(255,255,255,0.96)', borderBottomWidth: 1, borderBottomColor: colors.line },
  section: { paddingTop: 4 },
  divider: { height: 1, backgroundColor: L.line, marginTop: 26, marginBottom: 6 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { height: 38, maxWidth: '100%', paddingHorizontal: 13, borderRadius: 19, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: L.chip, borderWidth: 1, borderColor: L.chipLine },
  fold: { borderTopWidth: 1, borderTopColor: L.line },
  foldHead: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  chip: { minHeight: 34, paddingHorizontal: 13, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: L.chip, borderWidth: 1, borderColor: L.chipLine },
  chipTxt: { fontSize: 13, color: '#fff' },
  dotMark: { width: 7, height: 7, borderRadius: 4 },
  tip: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary, marginTop: 9 },
  note: { backgroundColor: '#fef3c7', borderRadius: 10, padding: 10, marginTop: 4 },
  ticket: { flexDirection: 'row', minHeight: 92, borderRadius: 20, backgroundColor: '#FFF3E7', borderWidth: 1, borderColor: colors.primaryLine, shadowColor: '#46230A', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  perf: { width: 2, marginVertical: 14, justifyContent: 'space-between', alignItems: 'center' },
  perfDot: { width: 2, height: 5, borderRadius: 1, backgroundColor: 'rgba(70,35,10,0.28)' },
  stub: { width: 116, alignItems: 'center', justifyContent: 'center' },
  notch: { position: 'absolute', right: 116 - 9, width: 18, height: 18, borderRadius: 9 },
  unv: { alignSelf: 'flex-start', backgroundColor: '#FFE9B8', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2, marginTop: 4 },
  seg: { flexDirection: 'row', padding: 3, borderRadius: 21, backgroundColor: 'rgba(70,35,10,0.06)' },
  segOn: { backgroundColor: colors.white, shadowColor: '#46230A', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  segIn: { height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  whitePanel: { padding: 4 },
  circle: { position: 'absolute', width: 44, height: 44 },
  circle2: { width: 44, height: 44 },
  circleIn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dots: { position: 'absolute', bottom: 60, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.6)' },
  dotOn: { backgroundColor: colors.white, width: 9, height: 9, borderRadius: 5 },
  barWrap: { position: 'absolute', left: 16, right: 16 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, paddingVertical: 8, paddingLeft: 22, paddingRight: 8 },
  cta: { height: 56, paddingHorizontal: 26, borderRadius: 28, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.primary, shadowColor: colors.primary, shadowOpacity: 0.4, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
});
