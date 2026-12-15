import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { distanceFrom, ListingTile } from '@/components/ListingCard';
import { Avatar, Button, C, Card, H2, H3, Icon, Note, P, Pill, Row, Small, Thumb } from '@/components/ui';
import { ago, CATS, catOf, inr, STATUS_LABEL } from '@/lib/logic';
import { todo, useStore } from '@/lib/store';

export default function Home() {
  const router = useRouter();
  const { me, listings, bookings, wanted, offers, person, loading, refreshAll, session } = useStore();
  const uid = session?.user.id;
  const verified = !!me?.phone_verified && !!me?.aadhaar_verified;
  const live = listings.filter(l => l.status === 'live' && l.owner_id !== uid && l.city === me?.city);
  const near = [...live].sort((a, b) => (distanceFrom(me, a) ?? 99) - (distanceFrom(me, b) ?? 99)).slice(0, 10);
  const free = live.filter(l => l.free).slice(0, 8);
  const due = bookings.filter(b => todo(b, uid)).slice(0, 3);
  const asks = wanted.filter(w => w.status === 'open').slice(0, 3);
  const first = (me?.name ?? '').split(' ')[0];
  const [installTip, setInstallTip] = useState(shouldShowInstallTip);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40, gap: 18 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={refreshAll} />}>
        <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 14 }}>
          <Row>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.4 }}>Hi{first ? ` ${first}` : ''} 👋</Text>
              <Pressable onPress={() => router.push('/location')} hitSlop={8}>
                <Row gap={4}>
                  <Icon name="location-outline" size={16} color={C.muted} />
                  <Small style={{ fontWeight: '600', color: C.ink }}>{me ? `${me.area}, ${me.city}` : 'Loading…'}</Small>
                  <Icon name="chevron-forward" size={14} color={C.muted} />
                </Row>
              </Pressable>
            </View>
            <Pressable onPress={() => router.push('/profile')}><Avatar p={me} size={42} /></Pressable>
          </Row>
          <Pressable onPress={() => router.push('/explore')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderRadius: 14, height: 50, paddingHorizontal: 14, borderWidth: 1, borderColor: C.line }}>
            <Icon name="search" color={C.muted} />
            <Text style={{ color: C.faint, fontSize: 16 }}>Try &quot;tent for Coorg trip&quot;</Text>
          </Pressable>
          {installTip ? (
            <Card style={{ backgroundColor: C.blueSoft, borderColor: C.blueSoft }}>
              <Row style={{ alignItems: 'flex-start' }}>
                <Icon name="phone-portrait-outline" size={24} color={C.blue} />
                <View style={{ flex: 1, gap: 2 }}>
                  <H3>Put Maango on your Home Screen</H3>
                  <Small>Tap the Share button in Safari, then &quot;Add to Home Screen&quot;. It opens full screen, like an app.</Small>
                </View>
                <Pressable hitSlop={10} accessibilityLabel="Hide tip" onPress={() => { setInstallTip(false); try { localStorage.setItem('maango-install-tip', 'hide'); } catch {} }}>
                  <Icon name="close" color={C.muted} />
                </Pressable>
              </Row>
            </Card>
          ) : null}
          {me && !verified ? (
            <Card onPress={() => router.push('/verify')} style={{ backgroundColor: C.brandSoft, borderColor: C.brand }}>
              <Row>
                <Icon name="shield-checkmark" size={26} color="#8a6400" />
                <View style={{ flex: 1 }}>
                  <H3>Get verified to borrow and lend</H3>
                  <Small>Phone, Aadhaar and your area. Takes a minute.</Small>
                </View>
                <Icon name="chevron-forward" color={C.muted} />
              </Row>
            </Card>
          ) : null}
          {due.map(b => (
            <Card key={b.id} onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })}>
              <Row>
                <Thumb cat={b.cat} path={b.photo_path} size={48} radius={12} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text numberOfLines={1} style={{ fontWeight: '700', fontSize: 15, color: C.ink }}>{b.title}</Text>
                  <Small>{STATUS_LABEL[b.status]} · {b.owner_id === uid ? `lending to ${person(b.borrower_id)?.name ?? '…'}` : `from ${person(b.owner_id)?.name ?? '…'}`}</Small>
                </View>
                <Pill text={todo(b, uid)!} tone="red" />
              </Row>
            </Card>
          ))}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
          {CATS.map(c => (
            <Pressable key={c.k} onPress={() => router.push({ pathname: '/explore', params: { cat: c.k } })} style={{ width: 82, alignItems: 'center', gap: 6 }}>
              <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={c.icon} size={28} color="rgba(29,27,22,0.75)" />
              </View>
              <Small numberOfLines={2} style={{ textAlign: 'center', color: C.ink, fontWeight: '600', fontSize: 12 }}>{c.l}</Small>
            </Pressable>
          ))}
        </ScrollView>

        <Section title="Near you" onMore={() => router.push('/explore')} />
        {near.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 14 }}>
            {near.map(l => <ListingTile key={l.id} l={l} me={me} />)}
          </ScrollView>
        ) : (
          <View style={{ paddingHorizontal: 16 }}>
            <Note>No items in {me?.city ?? 'your city'} yet. Did you run seed.sql? Or be the first: tap Lend.</Note>
          </View>
        )}

        {free.length ? (
          <>
            <Section title="Free from neighbours" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 14 }}>
              {free.map(l => <ListingTile key={l.id} l={l} me={me} />)}
            </ScrollView>
          </>
        ) : null}

        <Section title="Neighbours are looking for" onMore={() => router.push('/wanted')} />
        <View style={{ paddingHorizontal: 16, gap: 10 }}>
          {asks.map(w => {
            const by = person(w.by_id);
            const n = offers.filter(o => o.wanted_id === w.id).length;
            return (
              <Card key={w.id} onPress={() => router.push('/wanted')}>
                <Row style={{ alignItems: 'flex-start' }}>
                  <Avatar p={by} size={34} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={{ fontSize: 15, color: C.ink, fontWeight: '600' }}>{w.text}</Text>
                    <Small>{by?.name ?? '…'} · {w.area} · {ago(w.created_at)}{w.budget ? ` · up to ${inr(w.budget)}/day` : ''}</Small>
                  </View>
                  <Pill text={n ? `${n} offer${n > 1 ? 's' : ''}` : catOf(w.cat).l} tone={n ? 'green' : 'muted'} />
                </Row>
              </Card>
            );
          })}
          <Button title="Ask your neighbours for something" kind="ghost" icon="megaphone-outline" onPress={() => router.push('/wanted')} />
        </View>

        <View style={{ paddingHorizontal: 16 }}>
          <Card onPress={() => router.push('/how')}>
            <Row>
              <Icon name="lock-closed" size={22} color={C.green} />
              <View style={{ flex: 1 }}>
                <H3>Your deposit never leaves your bank</H3>
                <P>It&apos;s blocked with UPI, like a hotel hold, and released when the item is back.</P>
              </View>
              <Icon name="chevron-forward" color={C.muted} />
            </Row>
          </Card>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, onMore }: { title: string; onMore?: () => void }) {
  return (
    <Row style={{ paddingHorizontal: 16, marginBottom: -6 }}>
      <H2 style={{ flex: 1 }}>{title}</H2>
      {onMore ? <Pressable onPress={onMore} hitSlop={10}><Text style={{ color: C.blue, fontWeight: '700' }}>See all</Text></Pressable> : null}
    </Row>
  );
}

/** Only in iPhone Safari, when the web app isn't already on the Home Screen. */
function shouldShowInstallTip() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    const ios = /iPhone|iPad|iPod/.test(window.navigator.userAgent);
    const standalone = (window.navigator as { standalone?: boolean }).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches;
    return ios && !standalone && localStorage.getItem('maango-install-tip') !== 'hide';
  } catch {
    return false;
  }
}
