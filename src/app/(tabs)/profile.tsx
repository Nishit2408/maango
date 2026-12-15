import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Alert } from '@/lib/dialog';
import { Avatar, Button, C, Card, Chip, Divider, Field, H2, H3, Icon, Line, Note, P, Pill, Row, Screen, Small } from '@/components/ui';
import { inr, TIERS, tierOf } from '@/lib/logic';
import { useStore } from '@/lib/store';
import { niceError, paymentsMode, supabase } from '@/lib/supabase';

export default function Profile() {
  const router = useRouter();
  const { me, refreshMe, refreshAll, session, bookings } = useStore();
  const [name, setName] = useState(me?.name ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { if (me) setName(me.name); }, [me]);
  if (!me) return <Screen title="You"><P>Loading…</P></Screen>;
  const t = tierOf(me.tier);
  const next = me.tier < 3 ? TIERS[me.tier + 1]! : null;
  const lent = bookings.filter(b => b.owner_id === session?.user.id && b.status === 'closed');
  const earned = lent.reduce((s, b) => s + Math.round(b.rent * 0.9) + (b.settle_taken ?? 0), 0);

  async function saveName() {
    if (name.trim().length < 2) return;
    setBusy('name');
    const { error } = await supabase.from('profiles').update({ name: name.trim() }).eq('id', me!.id);
    setBusy(null);
    if (error) Alert.alert('Not saved', niceError(error)); else refreshAll();
  }
  async function setLevel(n: number) {
    setBusy(`lv${n}`);
    const { error } = await supabase.rpc('set_test_level', { p_level: n });
    setBusy(null);
    if (error) Alert.alert('Not changed', niceError(error)); else refreshMe();
  }

  return (
    <Screen title="You">
      <Card>
        <Row>
          <Avatar p={me} size={58} />
          <View style={{ flex: 1, gap: 2 }}>
            <H2>{me.name}</H2>
            <Small>{session?.user.email}</Small>
            <Small>{me.area}, {me.city} · since {me.since}</Small>
          </View>
        </Row>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          <Pill icon="call-outline" text={me.phone_verified ? `Phone ${me.phone_mask}` : 'Phone not verified'} tone={me.phone_verified ? 'green' : 'red'} />
          <Pill icon="finger-print-outline" text={me.aadhaar_verified ? `Aadhaar XXXX ${me.aadhaar_last4}` : 'Aadhaar not verified'} tone={me.aadhaar_verified ? 'green' : 'red'} />
        </Row>
        {!me.phone_verified || !me.aadhaar_verified ? <Button title="Get verified" icon="shield-checkmark" onPress={() => router.push('/verify')} /> : null}
        <Row>
          <View style={{ flex: 1 }}><Field value={name} onChangeText={setName} placeholder="Your name" /></View>
          <Button title="Save" kind="ghost" small busy={busy === 'name'} disabled={name.trim() === me.name} onPress={saveName} />
        </Row>
        <Button title={`Area: ${me.area}, ${me.city}`} kind="ghost" icon="location-outline" onPress={() => router.push('/location')} />
      </Card>

      <Card>
        <Row><Icon name="shield-checkmark" color={C.green} size={24} /><H3 style={{ flex: 1 }}>Trust level {me.tier}: {t.name}</H3>{me.test_level ? <Pill text="test" tone="purple" /> : null}</Row>
        <Line label="Deposit you leave" value={t.rate === 1 ? 'Full value' : `${t.rate * 100}% of value`} />
        <Line label="Items worth up to" value={inr(t.max)} />
        <Line label="Out with you right now" value={inr(me.value_out)} />
        <Line label="Clean returns" value={String(me.clean_returns)} />
        {next ? (
          <>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: C.line, overflow: 'hidden' }}>
              <View style={{ width: `${Math.min(100, (me.clean_returns / next.need) * 100)}%`, height: '100%', backgroundColor: C.green }} />
            </View>
            <Small>{Math.max(0, next.need - me.clean_returns)} more on-time return{next.need - me.clean_returns === 1 ? '' : 's'} with no damage to reach Level {next.n}: {next.rate * 100}% deposits, items up to {inr(next.max)}.</Small>
          </>
        ) : <Small>Top level. Owners can still choose to ask for the full value.</Small>}
        <Button title="How deposits work" kind="ghost" small onPress={() => router.push('/how')} />
      </Card>

      <Card>
        <H3>Lending</H3>
        <Line label="Rentals finished" value={String(lent.length)} />
        <Line label="Earned (incl. deposits kept)" value={inr(earned)} />
      </Card>

      <Card style={{ borderColor: C.purple, borderStyle: 'dashed', backgroundColor: '#fcfbff' }}>
        <Row gap={8}><Icon name="flask-outline" color={C.purple} /><Text style={{ fontWeight: '800', color: C.purple }}>Test tools</Text></Row>
        <Small>Pretend you&apos;re already trusted, to see lower deposits and higher limits. Auto uses your real returns.</Small>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {[0, 1, 2, 3].map(n => <Chip key={n} label={n === 0 ? 'Auto' : `Level ${n}`} on={me.test_level === n} onPress={() => setLevel(n)} />)}
        </Row>
        <Divider />
        <Small>Payments: {paymentsMode === 'razorpay' ? 'Razorpay test mode' : 'simulated'} · UPI deposit blocks: simulated</Small>
        <Note tone="purple" icon="people-outline">Two-person test: sign in with a second account in a web browser (press w in the terminal) or on another phone, and rent from each other.</Note>
      </Card>

      <Button title="Sign out" kind="ghost" icon="log-out-outline" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );
}
