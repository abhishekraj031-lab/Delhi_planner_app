import React, { useMemo, useState } from 'react';
import { Modal, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Dome, MapPin, Search, Trees, X } from 'lucide-react-native';
import { colors } from '../theme';
import { CITY_LIST } from '../data/cities';
import type { City } from '../types';
import { Txt } from './ui';
import { tr } from '../i18n';

// Same icon style as the home header: outline icon (lucide), ink, on a soft fill circle.
const LOOK: Record<City, { Icon: any; sub: string }> = {
  delhi: { Icon: Dome, sub: 'Delhi, Noida, Gurugram' },
  bengaluru: { Icon: Trees, sub: 'Bengaluru' },
};

/** Full-screen "Select city" page, shown on the first visit and whenever the city is changed. */
export function CityPage({ visible, current, onPick, onClose, onLocation }: { visible: boolean; current: City | null; onPick: (c: City) => void; onClose?: () => void; onLocation?: () => void }) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const list = useMemo(() => CITY_LIST.filter((c) => !q.trim() || `${c.name} ${c.short} ${LOOK[c.id].sub}`.toLowerCase().includes(q.trim().toLowerCase())), [q]);
  if (!visible) return null;
  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={() => { if (onClose && current) onClose(); }}>
    <View accessibilityViewIsModal style={{ flex: 1, backgroundColor: colors.white, paddingTop: insets.top + 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, minHeight: 44 }}>
        <Txt w="bold" style={{ fontSize: 24, flex: 1 }}>{tr('Select city')}</Txt>
        {onClose && current ? (
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('Close')} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' }}>
            <X size={20} color={colors.ink} />
          </Pressable>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, marginHorizontal: 20, marginTop: 14, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: '#E3E3E3' }}>
        <Search size={20} color={colors.sub} />
        <TextInput value={q} onChangeText={setQ} placeholder={tr('Search for your city')} placeholderTextColor={colors.sub} accessibilityLabel={tr('Search for your city')} style={{ flex: 1, fontSize: 16, color: colors.ink }} />
      </View>
      <Txt w="bold" style={{ fontSize: 16, marginHorizontal: 20, marginTop: 24, marginBottom: 12 }}>{tr('Popular cities')}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingHorizontal: 20 }}>
        {list.map((c) => {
          const on = current === c.id; const look = LOOK[c.id];
          return (
            <Pressable key={c.id} onPress={() => onPick(c.id)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={tr(c.short)}
              style={({ pressed }) => ({ width: '47%', borderRadius: 18, borderWidth: on ? 2 : 1, borderColor: on ? colors.primary : '#E3E3E3', overflow: 'hidden', opacity: pressed ? 0.85 : 1 })}>
              <View style={{ height: 96, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' }}>
                  <look.Icon size={30} color={colors.ink} />
                </View>
                {on ? <View style={{ position: 'absolute', top: 8, right: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}><Check size={15} color={colors.white} /></View> : null}
              </View>
              <View style={{ padding: 12, gap: 2 }}>
                <Txt w="bold" style={{ fontSize: 16 }}>{tr(c.short)}</Txt>
                <Txt numberOfLines={1} style={{ fontSize: 12, color: colors.sub }}>{tr(look.sub)}</Txt>
              </View>
            </Pressable>
          );
        })}
      </View>
      {list.length === 0 ? <Txt style={{ color: colors.sub, marginHorizontal: 20 }}>{tr('No city found. More cities are coming soon.')}</Txt> : null}
      <Txt style={{ color: colors.sub, fontSize: 13, marginHorizontal: 20, marginTop: 24 }}>{tr('More cities are coming soon.')}</Txt>
      {onLocation && current ? (
        <Pressable onPress={onLocation} accessibilityRole="button" accessibilityLabel={tr('Set area or use current location')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 20, marginTop: 24, minHeight: 48 }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' }}><MapPin size={20} color={colors.ink} /></View>
          <Txt w="semi" style={{ fontSize: 15, color: colors.primaryText }}>{tr('Set area or use current location')}</Txt>
        </Pressable>
      ) : null}
    </View>
    </Modal>
  );
}
