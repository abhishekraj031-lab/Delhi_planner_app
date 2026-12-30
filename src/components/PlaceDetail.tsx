import React, { useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, Linking, Modal, NativeScrollEvent, NativeSyntheticEvent, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Baby, ChevronLeft, Clock, Heart, Share2, Star } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Coords, Place } from '../types';
import { colors } from '../theme';
import { SUPPORT_EMAIL } from '../config';
import { photos } from '../data/photos';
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
import { shareText } from '../lib/wall';
import { setTopBarColor, topEdgeColor } from '../lib/photo';
import { ShareSheet } from './ShareSheet';
import { Glass } from './Glass';
import { HeartButton, Tap } from './Tap';

type Nearby = { place: Place; km: number };
type Props = { place: Place | null; km: number | null; loc: Coords | null; locState: 'idle' | 'asking' | 'denied' | 'error'; onAllowLocation: () => void; day: number; today: Date | null; saved: boolean; nearby: Nearby[]; onOpenPlace: (id: string) => void; onClose: () => void; onToggleSave: () => void };

const PAGE_BG = '#ffffff';
const HERO_H = 280;
const STATUS_TONE = {
  open: { bg: colors.fill, fg: colors.ink },
  closed: { bg: '#fee2e2', fg: '#991b1b' },
  partial: { bg: '#fef3c7', fg: '#92400e' },
  unknown: { bg: colors.fill, fg: colors.sub },
} as const;

export const directionsUrl = (p: Place) =>
  Platform.OS === 'ios'
    ? `http://maps.apple.com/?daddr=${p.lat},${p.lng}&q=${encodeURIComponent(p.name)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;


function Card({ title, children, onLayout }: { title?: string; children: React.ReactNode; onLayout?: (e: LayoutChangeEvent) => void }) {
  return (
    <View style={s.card} onLayout={onLayout}>
      {title ? <Txt w="bold" style={s.cardTitle}>{title}</Txt> : null}
      {children}
    </View>
  );
}
type NavItem = { key: string; label: string };
/** The photo has a dark fade at its top edge, so the browser bar takes that darker colour and the two look like one surface. */
function darken(rgb: string, keep: number) {
  const m = rgb.match(/\d+/g);
  if (!m) return '#2b2623';
  return `rgb(${m.slice(0, 3).map((n) => Math.round(Number(n) * keep)).join(', ')})`;
}
function PillNav({ items, active, onPick }: { items: NavItem[]; active: string; onPick: (k: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.navRow}>
      {items.map((it) => {
        const on = it.key === active;
        return (
          <Pressable key={it.key} onPress={() => onPick(it.key)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[s.navPill, on && s.navPillOn]}>
            <Txt w={on ? 'bold' : 'semi'} style={{ fontSize: 13, color: on ? colors.white : colors.text }}>{it.label}</Txt>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
function AboutText({ text }: { text: string }) {
  const [more, setMore] = useState(false);
  const long = text.length > 150; // about three lines on a phone
  return (
    <View>
      <Txt style={s.body} numberOfLines={more ? undefined : 3}>{text}</Txt>
      {long ? (
        <Tap onPress={() => setMore(!more)} accessibilityRole="button" hitSlop={8} to={0.95} style={{ alignSelf: 'flex-start', marginTop: 4 }}>
          <Txt w="bold" style={{ fontSize: 14, color: colors.primaryText }}>{more ? tr('Show less') : tr('Show more')}</Txt>
        </Tap>
      ) : null}
    </View>
  );
}
const Body = ({ children }: { children: React.ReactNode }) => <Txt style={s.body}>{children}</Txt>;
function Row({ label, value, unverified }: { label: string; value: string; unverified?: boolean }) {
  return (
    <View style={s.row}>
      <Txt style={[s.body, { flex: 1 }]}>{tr(label)}</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', flexShrink: 1 }}>
        {value === 'Not available' ? <NotAvailable size={15} /> : <Txt w="semi" style={[s.body, { textAlign: 'right', flexShrink: 1 }]}>{tr(value)}</Txt>}
        {unverified ? <Unverified /> : null}
      </View>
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
  const scroller = useRef<any>(null);
  // Every place opens at the top; the person scrolls down themselves.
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
  useEffect(() => { setPage(0); scroller.current?.scrollTo({ y: 0, animated: false }); }, [place?.id]);
  const ys = useRef<Record<string, number>>({});
  const [activeSec, setActiveSec] = useState('about');
  const [stuck, setStuck] = useState(false);
  useEffect(() => { ys.current = {}; setActiveSec('about'); setStuck(false); }, [place?.id]);
  const p = place;
  if (!p) return null;

  // One photo per place today. Add more entries here later and the swipe + dots appear automatically.
  const images: (typeof photos)[string][] = photos[p.id] ? [photos[p.id]] : [];
  const slides = Math.max(1, images.length);
  const st = getStatus(p, day, today ?? undefined);
  const tone = STATUS_TONE[st.kind];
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
  // Section pills: each section reports where it sits, tapping a pill scrolls there, scrolling lights the pill up.
  const mark = (k: string) => (e: LayoutChangeEvent) => { ys.current[k] = e.nativeEvent.layout.y; };
  const SHEET_Y = HERO_H - 24 + 16;
  const navItems: NavItem[] = [
    { key: 'about', label: tr('About') }, { key: 'hours', label: tr('Opening hours') }, { key: 'tickets', label: tr('Tickets') },
    { key: 'getting', label: tr('Getting there') },
    ...(p.rating ? [{ key: 'rating', label: tr('Google rating') }] : []),
    ...(nearby.length ? [{ key: 'nearby', label: tr('Nearby places') }] : []),
  ];
  const NAV_H = top + 52;
  const onMainScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const st = y > HERO_H - NAV_H;
    if (st !== stuck) setStuck(st);
    let cur = navItems[0].key;
    for (const it of navItems) { const at = ys.current[it.key]; if (at != null && SHEET_Y + at - NAV_H - 24 <= y) cur = it.key; }
    if (cur !== activeSec) setActiveSec(cur);
  };
  const goTo = (k: string) => {
    const at = ys.current[k];
    if (at == null) return;
    setActiveSec(k);
    scroller.current?.scrollTo({ y: Math.max(0, SHEET_Y + at - NAV_H - 8), animated: true });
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
      <View style={{ flex: 1, backgroundColor: PAGE_BG }}>
        <ScrollView key={p.id} ref={scroller} showsVerticalScrollIndicator={false} onScroll={onMainScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 120 }}>
          {/* Photos */}
          <View style={{ height: HERO_H, backgroundColor: '#e9e9ef' }}>
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll} scrollEnabled={slides > 1}>
              {(images.length ? images : [null]).map((_, i) => (
                <View key={i} style={{ width, height: HERO_H }}>
                  <PlaceVisual place={p} height={HERO_H} radius={{}} />
                </View>
              ))}
            </ScrollView>
            <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: top + 70, experimental_backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0.55), rgba(0,0,0,0))' }} />
            {slides > 1 ? (
              <View style={s.dots} pointerEvents="none">
                {Array.from({ length: slides }).map((_, i) => <View key={i} style={[s.dot, i === page && s.dotOn]} />)}
              </View>
            ) : null}
          </View>

          {/* Content */}
          <View style={s.sheet}>
            <View style={s.cards}>
              <Card>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                  <Txt w="bold" style={{ flex: 1, fontSize: 24, lineHeight: 30 }}>{p.name}</Txt>
                  <Tap onPress={onShare} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Share')} style={{}}>
                    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' }}><Share2 size={20} color={colors.ink} strokeWidth={2.2} /></View>
                  </Tap>
                </View>
                <Txt style={{ fontSize: 15, color: colors.sub, marginTop: -4 }}>{areaLabel(p)}{km != null ? ` · ${formatAway(km)}` : ''}</Txt>
              </Card>

              <View style={{ marginHorizontal: -16 }}><PillNav items={navItems} active={activeSec} onPick={goTo} /></View>

              <Card title={tr('About')} onLayout={mark('about')}>
                {p.description ? <AboutText text={p.description} /> : <NotAvailable size={15} />}
                <View style={s.chips}>
                  <View style={[s.pill, { backgroundColor: tone.bg, flexDirection: 'row', alignItems: 'center' }]}>
                    <Txt w="semi" style={{ fontSize: 13, color: tone.fg }}>{stText.text}</Txt>
                    {stText.unverified ? <Unverified /> : null}
                  </View>
                  {p.duration ? (
                    <View style={[s.pill, { backgroundColor: colors.fill, flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                      <Clock size={14} color={colors.ink} strokeWidth={2.2} />
                      <Txt w="semi" style={{ fontSize: 13 }}>{tr('Typical visit: {time}', { time: p.duration })}</Txt>
                    </View>
                  ) : null}
                  {p.kidsFriendly ? (
                    <View style={[s.pill, { backgroundColor: '#dcfce7', flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                      <Baby size={15} color="#166534" strokeWidth={2.2} />
                      <Txt w="semi" style={{ fontSize: 13, color: '#166534' }}>{tr('Kid-friendly')}</Txt>
                    </View>
                  ) : null}
                  {facts.map((f) => (
                    <View key={f} style={[s.pill, { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line }]}>
                      <Txt w="semi" style={{ fontSize: 13 }}>{f}</Txt>
                    </View>
                  ))}
                </View>
              </Card>

              {p.thingsToKnow?.length ? (
                <Card title={tr('Things to know')}>
                  {p.thingsToKnow.map((t) => (
                    <View key={t} style={s.tip}><View style={s.bullet} /><Txt style={[s.body, { flex: 1 }]}>{t}</Txt></View>
                  ))}
                </Card>
              ) : null}

              <Card title={tr('Opening hours')} onLayout={mark('hours')}>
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
                      <Txt w="semi" style={[s.body, { textAlign: 'right', flexShrink: 1 }]}>{p.hoursText.replace(/ (AM|PM)/g, '\u00a0$1').replace(/ – /g, '\u00a0–\u2060\u00a0')}</Txt>
                      {p.hoursUnverified ? <Unverified /> : null}
                    </View>
                  ) : <NotAvailable size={15} />}
                </View>
                {usesSun(p) ? (() => { const sun = sunTimes(today ?? new Date(), p.city ?? 'delhi'); return (
                  <Txt style={{ fontSize: 13, lineHeight: 19, color: colors.sub }}>{tr('Sunrise and sunset change through the year. Today in {city}: sunrise about {rise}, sunset about {set}.', { city: tr(CITIES[p.city ?? 'delhi'].name), rise: clock(sun.rise), set: clock(sun.set) })}</Txt>
                ); })() : null}
                {st.note ? <View style={s.note}><Txt style={{ fontSize: 14, color: colors.warn }}>{st.note}</Txt></View> : null}
              </Card>

              <Card title={tr('Tickets')} onLayout={mark('tickets')}>
                {p.tickets.length ? p.tickets.map((t) => <Row key={t.label} label={t.label} value={t.value} unverified={t.unverified} />) : <NotAvailable size={15} />}
              </Card>


              <View onLayout={mark('getting')}><CommuteCards place={p} km={km} from={loc} day={day} locState={locState} onAllowLocation={onAllowLocation} /></View>

              {p.rating ? (
              <Card title={tr('Google rating')} onLayout={mark('rating')}>
                {p.rating ? (
                  <>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Txt w="bold" style={{ fontSize: 34, lineHeight: 40 }}>{p.rating.score.toFixed(1)}</Txt>
                      <View style={{ gap: 2 }}>
                        <View style={{ flexDirection: 'row', gap: 2 }}>
                          {[1, 2, 3, 4, 5].map((i) => (
                            <Star key={i} size={16} color={colors.ink} strokeWidth={2}
                              fill={p.rating!.score >= i - 0.25 ? colors.ink : 'transparent'} />
                          ))}
                        </View>
                        <Txt style={{ fontSize: 13, color: colors.sub }}>{tr('{count} Google reviews', { count: formatCount(p.rating.count) })}</Txt>
                      </View>
                    </View>
                    <Txt style={{ fontSize: 12, lineHeight: 18, color: colors.sub }}>
                      {tr('Source: {source}. Checked {date}. Ratings change over time.', { source: p.rating.source, date: formatChecked(p.rating.checked) })}
                    </Txt>
                  </>
                ) : <NotAvailable size={15} />}
                <Pressable accessibilityRole="link" hitSlop={{ top: 12, bottom: 12 }} onPress={() => Linking.openURL(googleReviewsUrl(p))}>
                  <Txt w="semi" style={{ fontSize: 14, color: colors.secondary, textDecorationLine: 'underline' }}>{tr('See reviews on Google Maps')}</Txt>
                </Pressable>
              </Card>
              ) : null}

              <Card title={tr('What’s allowed')}>
                {p.rules.length ? p.rules.map((r) => <Row key={r.label} label={r.label} value={r.value} />) : <NotAvailable size={15} />}
              </Card>

              <Card>
                <Txt style={{ fontSize: 12, lineHeight: 18, color: colors.sub }}>
                  {tr('Source: {source}.', { source: p.source })} {p.verifiedNote}
                  {p.photoCredit ? `\n${tr('Photo: {credit} (Wikimedia Commons)', { credit: p.photoCredit })}` : ''}
                  {p.duration && p.durationSource ? `\n${tr('Typical visit time is how long people usually spend here, including walking around. Source: {source}.', { source: p.durationSource })}` : ''}
                  {p.kidsFriendly ? `\n${tr('Kid-friendly: listed by {source}.', { source: p.kidsFriendly })}` : ''}
                </Txt>
                <Pressable accessibilityRole="link" hitSlop={{ top: 12, bottom: 12 }} onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Correction: ${p.name}`)}`)}>
                  <Txt style={{ fontSize: 14, color: colors.primary, textDecorationLine: 'underline' }}>{tr('Report wrong information')}</Txt>
                </Pressable>
              </Card>
              {nearby.length ? (
                <Card title={tr('Nearby places')} onLayout={mark('nearby')}>
                  <Txt style={{ fontSize: 13, color: colors.sub }}>{tr('Close by, so you can visit more than one in a day.')}</Txt>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingTop: 4 }}>
                    {nearby.map(({ place: n, km: d }) => (
                      <Pressable key={n.id} onPress={() => onOpenPlace(n.id)} accessibilityRole="button" accessibilityLabel={tr('Open {name}', { name: n.name })}
                        style={({ pressed }) => [s.near, { opacity: pressed ? 0.7 : 1 }]}>
                        <View style={{ borderRadius: 12, overflow: 'hidden' }}><PlaceVisual place={n} height={84} radius={{}} /></View>
                        <Txt w="semi" numberOfLines={1} style={{ fontSize: 14 }}>{n.name}</Txt>
                        <Txt numberOfLines={1} style={{ fontSize: 12, color: colors.sub }}>{tr('{dist} from here', { dist: d < 1 ? tr('Under 1 km') : tr('{n} km', { n: d.toFixed(1) }) })}</Txt>
                        {getStatus(n, day).kind === 'closed' ? <Txt w="semi" numberOfLines={1} style={{ fontSize: 12, color: STATUS_TONE.closed.fg }}>{getStatus(n, day).label}</Txt> : null}
                      </Pressable>
                    ))}
                  </ScrollView>
                </Card>
              ) : null}

            </View>
          </View>
        </ScrollView>

        {stuck ? (
          <View style={[s.sticky, { height: NAV_H }]}>
            <View style={{ position: 'absolute', left: 68, right: 68, top: top + 4 }}>
              <PillNav items={navItems} active={activeSec} onPick={goTo} />
            </View>
          </View>
        ) : null}
        <CircleBtn onPress={onClose} label={tr('Back')} side="left" top={top}><ChevronLeft size={26} color={colors.white} /></CircleBtn>
        <HeartButton saved={saved} onPress={onToggleSave} style={{ position: 'absolute', top, right: 16 }} label={saved ? tr('Remove from saved') : tr('Save place')} />

        <ShareSheet text={shareMsg} onClose={() => setShareMsg(null)} />

        {/* Bottom bar */}
        <View pointerEvents="box-none" style={[s.barWrap, { bottom: Math.max(insets.bottom, 10) + 8 }]}>
        <Glass radius={36} style={s.bar}>
          <View style={{ flexShrink: 1 }}>
            <Txt style={{ fontSize: 12, color: colors.sub }}>{tr('Entry fee')}</Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {fee ? <Txt w="bold" style={{ fontSize: 20 }}>{fee}</Txt> : <NotAvailable size={14} />}
              {fee && p.price.unverified ? <Unverified /> : null}
            </View>
          </View>
          <View style={{ flex: 1, flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
            {p.bookUrl
              ? <View style={{ flex: 1 }}><Button label={tr('Book tickets')} url={p.bookUrl} onPress={() => Linking.openURL(p.bookUrl as string)} /></View>
              : <View style={{ flex: 1 }}><Button label={tr('Directions')} url={directionsUrl(p)} onPress={() => Linking.openURL(directionsUrl(p))} /></View>}
          </View>
        </Glass>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  navRow: { gap: 8, paddingHorizontal: 16, paddingVertical: 4 },
  navPill: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center', backgroundColor: colors.fill, borderWidth: 1, borderColor: colors.line },
  navPillOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  sticky: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.line },
  sheet: { marginTop: -24, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: PAGE_BG, paddingTop: 16 },
  cards: { paddingHorizontal: 16 },
  card: { paddingVertical: 20, gap: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
  cardTitle: { fontSize: 18, color: colors.ink },
  body: { fontSize: 15, lineHeight: 22, color: colors.heading },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, minHeight: 28, paddingVertical: 2 },
  near: { width: 150, gap: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  pill: { minHeight: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: 'center' },
  tip: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary, marginTop: 9 },
  note: { backgroundColor: '#fef3c7', borderRadius: 10, padding: 10, marginTop: 4 },
  circle: { position: 'absolute', width: 44, height: 44 },
  circleIn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dots: { position: 'absolute', bottom: 36, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.6)' },
  dotOn: { backgroundColor: colors.white, width: 9, height: 9, borderRadius: 5 },
  barWrap: { position: 'absolute', left: 16, right: 16 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 8, paddingLeft: 20, paddingRight: 8 },
});
