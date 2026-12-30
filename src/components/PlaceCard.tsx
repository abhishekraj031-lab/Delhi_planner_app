import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Heart, Star } from 'lucide-react-native';
import type { Place } from '../types';
import { colors } from '../theme';
import { getStatus } from '../lib/status';
import { formatFee } from '../lib/pricing';
import { formatAway } from '../lib/distance';
import { formatCount } from '../lib/rating';
import { Txt, Unverified } from './ui';
import { clock, tr } from '../i18n';
import { PlaceVisual } from './Visual';
import { Glass } from './Glass';

type Props = { place: Place; km: number | null; day: number; today: Date | null; saved: boolean; onOpen: () => void; onToggleSave: () => void };

export const areaLabel = (p: Place) => (p.city === 'bengaluru' ? `${p.area}, ${tr('Bengaluru')}` : ['Noida', 'Gurugram'].includes(p.areaEn ?? p.area) ? p.area : `${p.area}, ${tr('Delhi')}`);


/** Status text for the badge on the photo: "Open till 5pm", "Today closed", etc. */
export function statusText(p: Place, day: number, today: Date | null) {
  const st = getStatus(p, day, today ?? undefined);
  if (st.kind === 'open') return { text: p.hours ? tr('Open till {time}', { time: clock(p.hours[1]) }) : tr('Open'), muted: false, unverified: !!p.hoursUnverified };
  if (st.kind === 'unknown') return { text: tr('Hours not available'), muted: true, unverified: false };
  return { text: st.label, muted: false, unverified: false };
}

/** Premium listing: one big rounded photo, with the details on a smoked-glass panel at the bottom of the photo. */
function PlaceCardBase({ place, km, day, today, saved, onOpen, onToggleSave }: Props) {
  const fee = formatFee(place, day);
  const s = statusText(place, day, today);
  const metro = place.metro ? place.metro.split(' (')[0] : null;
  const free = fee === tr('Free');
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${place.name}. ${s.text}`} style={st.card}>
      <View style={st.photo}>
        <PlaceVisual place={place} height={272} radius={{ borderRadius: 28 }} />
        <Glass tone="dark" radius={16} intensity={30} style={st.badge}>
          <View style={[st.dot, { backgroundColor: s.muted ? '#C9C2BC' : '#7CE0A0' }]} />
          <Txt w="semi" style={{ fontSize: 12, color: colors.white }}>{s.text}</Txt>
          {s.unverified ? <Unverified /> : null}
        </Glass>
        <Pressable onPress={onToggleSave} hitSlop={10} accessibilityRole="button"
          accessibilityLabel={saved ? tr('Remove {name} from saved', { name: place.name }) : tr('Save {name}', { name: place.name })} style={st.heart}>
          <Glass tone="dark" radius={22} intensity={30} style={st.heartGlass}>
            <Heart size={22} color={saved ? '#ff385c' : colors.white} fill={saved ? '#ff385c' : 'transparent'} strokeWidth={2} />
          </Glass>
        </Pressable>
        <Glass tone="dark" radius={22} intensity={40} style={st.panel}>
          <View style={st.titleRow}>
            <Txt w="bold" style={st.name} numberOfLines={1}>{place.name}</Txt>
            {fee ? (
              <View style={st.fee}>
                <Txt w="bold" style={{ fontSize: 13, color: colors.white }}>{free ? tr('Free entry') : `${fee} ${tr('entry fee')}`}</Txt>
                {place.price.unverified ? <Unverified /> : null}
              </View>
            ) : <Txt style={{ fontSize: 12, color: 'rgba(255,255,255,0.8)' }}>{tr('Fee not available')}</Txt>}
          </View>
          <View style={st.metaRow}>
            {place.rating ? (
              <View style={st.rate} accessible accessibilityLabel={tr('Google rating {score} out of 5, {count} reviews', { score: place.rating.score.toFixed(1), count: formatCount(place.rating.count) })}>
                <Star size={13} color="#FFC857" fill="#FFC857" strokeWidth={2} />
                <Txt w="bold" style={{ fontSize: 13, color: colors.white }}>{place.rating.score.toFixed(1)}</Txt>
                <Txt style={st.light}>({formatCount(place.rating.count)})</Txt>
              </View>
            ) : null}
            <Txt style={[st.light, { flex: 1 }]} numberOfLines={1}>
              {[place.area, km != null ? formatAway(km) : null, metro ? tr('{station} metro', { station: metro }) : null].filter(Boolean).join(' · ')}
            </Txt>
          </View>
        </Glass>
      </View>
    </Pressable>
  );
}
export const PlaceCard = React.memo(PlaceCardBase);

const st = StyleSheet.create({
  card: { marginHorizontal: 16, marginTop: 6, marginBottom: 18 },
  photo: { borderRadius: 28, shadowColor: '#46230A', shadowOpacity: 0.2, shadowRadius: 22, shadowOffset: { width: 0, height: 12 }, elevation: 6 },
  heart: { position: 'absolute', top: 10, right: 10 },
  heartGlass: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 14, left: 14, flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '72%', minHeight: 32, paddingHorizontal: 12, paddingVertical: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  panel: { position: 'absolute', left: 10, right: 10, bottom: 10, paddingHorizontal: 16, paddingVertical: 12, gap: 5 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flex: 1, fontSize: 20, lineHeight: 26, color: colors.white, letterSpacing: -0.2 },
  fee: { flexDirection: 'row', alignItems: 'center', minHeight: 28, paddingHorizontal: 11, borderRadius: 14, backgroundColor: colors.primaryText },
  light: { color: 'rgba(255,255,255,0.88)', fontSize: 13, lineHeight: 18 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rate: { flexDirection: 'row', alignItems: 'center', gap: 3 },
});
