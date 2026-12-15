import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Alert } from '@/lib/dialog';
import { distanceFrom, Price } from '@/components/ListingCard';
import { Avatar, Body, Button, C, Card, Divider, H2, H3, Icon, Line, Note, P, Pill, Row, Small, Thumb } from '@/components/ui';
import { addDays, catOf, fmtKm, inr, tierOf, todayIST, UPI_MAX, VALUE_LABEL } from '@/lib/logic';
import { useStore } from '@/lib/store';
import { niceError, supabase } from '@/lib/supabase';
import type { DepositQuote, Listing } from '@/lib/types';

export default function Item() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { listings, me, person, session, refreshListings, refreshBookings } = useStore();
  const [l, setL] = useState<Listing | undefined>(() => listings.find(x => x.id === id));
  const [dq, setDq] = useState<DepositQuote | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const uid = session?.user.id;
  const mine = l?.owner_id === uid;
  const owner = person(l?.owner_id);

  const load = useCallback(async () => {
    const { data } = await supabase.from('listings').select('*').eq('id', id).maybeSingle();
    if (data) setL(data as Listing);
    const { data: q } = await supabase.rpc('deposit_quote', { p_listing: id });
    if (q) setDq(q as DepositQuote);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (!l) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator /></View>;
  const verified = !!me?.phone_verified && !!me?.aadhaar_verified;
  const d = distanceFrom(me, l);
  const tier = tierOf(dq?.tier ?? me?.tier ?? 1);

  async function setStatus(status: 'live' | 'paused') {
    setBusy('status');
    const { error } = await supabase.from('listings').update({ status }).eq('id', l!.id);
    setBusy(null);
    if (error) return Alert.alert('Couldn\'t update', niceError(error));
    await load(); refreshListings();
  }
  function remove() {
    Alert.alert('Delete this listing?', 'Past rentals stay in your history.', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        const { error } = await supabase.from('listings').delete().eq('id', l!.id);
        if (error) return Alert.alert('Couldn\'t delete', niceError(error));
        await refreshListings(); router.back();
      } },
    ]);
  }
  async function testRequest() {
    setBusy('test');
    try {
      const { data: demo } = await supabase.from('profiles').select('id, name').eq('is_demo', true).eq('name', 'Ankit R.').maybeSingle();
      if (!demo) throw new Error('Sample borrower not found. Run seed.sql in Supabase.');
      const { data: dep } = await supabase.rpc('deposit_quote', { p_listing: l!.id });
      const method = ((dep as DepositQuote | null)?.deposit ?? 0) > UPI_MAX ? 'card' : 'upi';
      const { data: bid, error } = await supabase.rpc('create_booking', {
        p_listing: l!.id, p_start: addDays(todayIST(), 1), p_days: Math.max(2, l!.min_days), p_hold_method: method, p_app: 'phonepe', p_borrower: demo.id,
      });
      if (error) throw error;
      await refreshBookings();
      router.push({ pathname: '/booking/[id]', params: { id: bid as string } });
    } catch (e) { Alert.alert('Couldn\'t create test request', niceError(e)); }
    finally { setBusy(null); }
  }

  const footer = mine ? null : !verified ? (
    <Button title="Get verified to book" icon="shield-checkmark" onPress={() => router.push('/verify')} />
  ) : dq?.locked ? (
    <Button title={dq.over_level ? `Needs Level ${dq.value > 30000 ? 3 : 2}` : 'Return something first'} kind="ghost" icon="lock-closed" disabled />
  ) : (
    <Row>
      <View style={{ flex: 1 }}><Price l={l} size={18} />{!l.free && l.week ? <Small>{inr(l.week)} for a week</Small> : null}</View>
      <Button title="Choose dates" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/checkout', params: { id: l.id } })} />
    </Row>
  );

  return (
    <>
      <Stack.Screen options={{ title: catOf(l.cat).l }} />
      <Body footer={footer}>
        <Thumb cat={l.cat} path={l.photo_path} size="100%" radius={20} />
        <View style={{ gap: 6 }}>
          <H2>{l.title}</H2>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            <Price l={l} size={17} />
            {l.reviews > 0 ? <Pill icon="star" text={`${Number(l.rating).toFixed(1)} · ${l.reviews} reviews`} tone="brand" /> : <Pill text="New listing" />}
            <Pill text={l.cond} />
            {l.status === 'paused' ? <Pill text="Paused" tone="red" /> : null}
          </Row>
          <Row gap={4}>
            <Icon name="location-outline" size={16} color={C.muted} />
            <Small>{l.spot ? `${l.spot}, ` : ''}{l.area}{d != null ? ` · ${fmtKm(d)} away` : ''} · pickup from owner</Small>
          </Row>
        </View>
        {l.descr ? <P style={{ color: C.ink }}>{l.descr}</P> : null}

        <Card>
          <Row>
            <Avatar p={owner} size={46} />
            <View style={{ flex: 1, gap: 2 }}>
              <H3>{owner?.name ?? 'Owner'}{mine ? ' (you)' : ''}</H3>
              <Small>
                {owner?.phone_verified ? 'Phone ✓  ' : ''}{owner?.aadhaar_verified ? 'Aadhaar ✓  ' : ''}On Maango since {owner?.since}
              </Small>
              {owner?.demo_trips ? <Small>{owner.demo_trips} rentals · ★ {owner.demo_rating} · replies in ~{owner.demo_reply} min</Small> : null}
            </View>
          </Row>
          {owner?.is_demo ? <Note tone="purple" icon="flask-outline">Sample neighbour. They reply on their own so you can test the whole rental alone.</Note> : null}
        </Card>

        <Card>
          <H3>Value and deposit</H3>
          <Line label="Agreed value" value={inr(l.value)} bold />
          <Small>
            {VALUE_LABEL[l.value_src]}. New price {inr(l.mrp)}, bought {l.buy_year}.
            {l.value_src === 'owner' ? ` Maango's estimate is ${inr(l.est)}.` : ''}
            {l.value_src === 'proof' ? ` The owner added ${l.proof_files} bill photo${l.proof_files > 1 ? 's' : ''}.` : ''}
          </Small>
          <Divider />
          {mine ? (
            <Small>Borrowers pay this much at most if it&apos;s damaged or not returned. Their deposit depends on their trust level{l.trust_discount ? '' : ' (you turned off trust discounts, so it\'s always the full value)'}.</Small>
          ) : dq ? (
            <>
              <Line label={`Your deposit (Level ${dq.tier}, ${tier.name})`} value={inr(dq.deposit)} bold tone={C.green} />
              <Small>
                {dq.deposit > UPI_MAX ? 'Held on your credit card, not charged (UPI blocks go up to ₹10,000).' : 'Blocked in your bank with UPI, not paid.'}
                {dq.deposit < dq.value ? ` Your trust level cuts it from ${inr(dq.value)}.` : ''}
              </Small>
              {dq.locked ? (
                <Note tone="red" icon="lock-closed">
                  {dq.over_level
                    ? `Level ${dq.tier} lets you borrow items worth up to ${inr(dq.tier_max)}. Return items on time to level up.`
                    : `You already have ${inr(dq.value_out)} of items out. Level ${dq.tier} allows ${inr(dq.tier_max)} at a time.`}
                </Note>
              ) : null}
            </>
          ) : <ActivityIndicator />}
        </Card>

        {mine ? (
          <Card>
            <H3>Your listing</H3>
            <Row>
              {l.status === 'live'
                ? <Button title="Pause" kind="ghost" icon="pause-circle-outline" style={{ flex: 1 }} busy={busy === 'status'} onPress={() => setStatus('paused')} />
                : <Button title="Make live" icon="play-circle-outline" style={{ flex: 1 }} busy={busy === 'status'} onPress={() => setStatus('live')} />}
              <Button title="Delete" kind="danger" icon="trash-outline" style={{ flex: 1 }} onPress={remove} />
            </Row>
            <Divider />
            <Row gap={8}><Icon name="flask-outline" color={C.purple} /><Text style={{ fontWeight: '700', color: C.purple }}>Test the owner side</Text></Row>
            <Small>Get a booking request from Ankit R., a sample borrower. You accept it, hand over, check the return and settle the deposit.</Small>
            <Button title="Ankit requests this" kind="soft" icon="hand-left-outline" busy={busy === 'test'} onPress={testRequest} disabled={l.status !== 'live'} />
          </Card>
        ) : null}
        <Small style={{ textAlign: 'center' }}>Min {l.min_days} day{l.min_days > 1 ? 's' : ''} · late return {inr(l.free ? 100 : l.day)}/day · listed {new Date(l.created_at).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</Small>
      </Body>
    </>
  );
}
