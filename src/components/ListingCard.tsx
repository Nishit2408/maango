import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { AREAS, fmtKm, inr, km } from '@/lib/logic';
import type { Listing, Me } from '@/lib/types';
import { C, Icon, Small, Thumb } from './ui';

export function distanceFrom(me: Me | null, l: Listing) {
  const here = me ? AREAS[me.city]?.[me.area] : undefined;
  return km(here?.[0], here?.[1], l.lat, l.lng);
}

export function Price({ l, size = 16 }: { l: Listing; size?: number }) {
  if (l.free) return <Text style={{ fontSize: size, fontWeight: '800', color: C.green }}>Free to borrow</Text>;
  return (
    <Text style={{ fontSize: size, fontWeight: '800', color: C.ink }}>
      {inr(l.day)}<Text style={{ fontWeight: '500', color: C.muted, fontSize: size - 2 }}> /day</Text>
    </Text>
  );
}

/** Wide row card used in lists. */
export function ListingRow({ l, me }: { l: Listing; me: Me | null }) {
  const router = useRouter();
  const d = distanceFrom(me, l);
  return (
    <Pressable onPress={() => router.push({ pathname: '/item/[id]', params: { id: l.id } })}
      style={({ pressed }) => ({ flexDirection: 'row', gap: 12, backgroundColor: C.card, borderRadius: 18, padding: 10, borderWidth: 0.5, borderColor: C.line, opacity: pressed ? 0.85 : 1 })}>
      <Thumb cat={l.cat} path={l.photo_path} size={92} />
      <View style={{ flex: 1, gap: 3, paddingVertical: 2 }}>
        <Text numberOfLines={2} style={{ fontSize: 15.5, fontWeight: '700', color: C.ink }}>{l.title}</Text>
        <Small numberOfLines={1}>{l.area}{d != null ? ` · ${fmtKm(d)}` : ''}</Small>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 'auto' }}>
          <Price l={l} size={15} />
          {l.reviews > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              <Icon name="star" size={13} color={C.brandDark} />
              <Small style={{ color: C.ink, fontWeight: '600' }}>{Number(l.rating).toFixed(1)} ({l.reviews})</Small>
            </View>
          ) : <Small>New</Small>}
          {l.status === 'paused' ? <Small style={{ color: C.red, fontWeight: '700' }}>Paused</Small> : null}
        </View>
      </View>
    </Pressable>
  );
}

/** Tall card used in horizontal carousels. */
export function ListingTile({ l, me }: { l: Listing; me: Me | null }) {
  const router = useRouter();
  const d = distanceFrom(me, l);
  return (
    <Pressable onPress={() => router.push({ pathname: '/item/[id]', params: { id: l.id } })} style={({ pressed }) => ({ width: 168, gap: 6, opacity: pressed ? 0.85 : 1 })}>
      <Thumb cat={l.cat} path={l.photo_path} size={168} radius={18} />
      <Text numberOfLines={2} style={{ fontSize: 14.5, fontWeight: '700', color: C.ink, minHeight: 38 }}>{l.title}</Text>
      <Price l={l} size={15} />
      <Small numberOfLines={1}>{l.area}{d != null ? ` · ${fmtKm(d)}` : ''}</Small>
    </Pressable>
  );
}
