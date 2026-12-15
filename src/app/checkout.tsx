import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { Alert } from '@/lib/dialog';
import { RazorpaySheet } from '@/components/RazorpaySheet';
import { appName, UPI_APPS, UpiSheet } from '@/components/UpiSheet';
import { Body, Button, C, Card, Chip, Divider, H3, Icon, Line, Note, P, Row, Small, Stepper, Thumb } from '@/components/ui';
import { addDays, fmtD, inr, quote, roundV, todayIST, UPI_MAX } from '@/lib/logic';
import { useStore } from '@/lib/store';
import { niceError, paymentsMode, supabase } from '@/lib/supabase';
import type { DepositQuote, Listing } from '@/lib/types';

export default function Checkout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { listings, person, refreshBookings, refreshMe } = useStore();
  const [l, setL] = useState<Listing | undefined>(() => listings.find(x => x.id === id));
  const [dq, setDq] = useState<DepositQuote | null>(null);
  const today = todayIST();
  const [start, setStart] = useState(addDays(today, 1));
  const [days, setDays] = useState(Math.max(2, l?.min_days ?? 1));
  const [method, setMethod] = useState<'upi' | 'card'>('upi');
  const [app, setApp] = useState('gpay');
  const [askOn, setAskOn] = useState(false);
  const [ask, setAsk] = useState(0);
  const [agree, setAgree] = useState(false);
  const [lowBal, setLowBal] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [payFor, setPayFor] = useState<string | null>(null);

  useEffect(() => {
    supabase.from('listings').select('*').eq('id', id).maybeSingle().then(({ data }) => {
      if (data) { setL(data as Listing); setDays(d => Math.max(d, (data as Listing).min_days)); }
    });
    supabase.rpc('deposit_quote', { p_listing: id }).then(({ data }) => { if (data) setDq(data as DepositQuote); });
  }, [id]);

  const full = dq?.deposit ?? 0;
  const askMin = Math.ceil(full * 0.5);
  useEffect(() => { if (full) setAsk(roundV(full * 0.7)); }, [full]);
  const deposit = askOn ? Math.min(Math.max(ask, askMin), full - 1) : full;
  useEffect(() => { if (deposit > UPI_MAX) setMethod('card'); }, [deposit]);

  const dates = useMemo(() => Array.from({ length: 21 }, (_, i) => addDays(today, i)), [today]);
  if (!l || !dq) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator /></View>;
  const owner = person(l.owner_id);
  const q = quote(l.day, l.week, days, l.free);
  const end = addDays(start, days - 1);
  const lateDay = l.free ? 100 : l.day;
  const terms = [
    `Item: ${l.title}. Agreed value ${inr(l.value)}.`,
    `Return it to ${owner?.name ?? 'the owner'} by evening on ${fmtD(end)}.`,
    `A deposit of ${inr(deposit)} stays blocked in my bank until the owner confirms the return.`,
    `Late return: ${inr(lateDay)} for each extra day, taken from the deposit.`,
    `Damage: I pay the repair quote from an authorised service centre, never more than ${inr(l.value)}. Normal wear, like light scratches, isn't damage.`,
    'We both confirm the condition at handover, and the owner takes photos.',
    'Not returned 3 days after the due date: the full deposit is taken, my account is closed, and the owner may file a police complaint.',
  ];

  async function create() {
    const useRazorpay = paymentsMode === 'razorpay' && q.pay > 0;
    const { data, error } = await supabase.rpc('create_booking', {
      p_listing: l!.id, p_start: start, p_days: days, p_hold_method: method, p_app: app,
      p_ask: askOn ? deposit : null, p_pay_status: useRazorpay ? 'pending' : 'simulated',
    });
    if (error) throw new Error(niceError(error));
    await Promise.all([refreshBookings(), refreshMe()]);
    setSheet(false);
    if (useRazorpay) setPayFor(data as string);
    else router.replace({ pathname: '/booking/[id]', params: { id: data as string } });
  }

  const footer = (
    <View style={{ gap: 8 }}>
      <Button
        title={q.pay > 0 ? `Pay ${inr(q.pay)} · block ${inr(deposit)}` : `Block ${inr(deposit)} and request`}
        disabled={!agree} onPress={() => setSheet(true)}
      />
      {!agree ? <Small style={{ textAlign: 'center' }}>Tick the agreement above to continue</Small> : null}
    </View>
  );

  return (
    <Body footer={footer}>
      <Row>
        <Thumb cat={l.cat} path={l.photo_path} size={56} radius={14} />
        <View style={{ flex: 1 }}>
          <H3 numberOfLines={2}>{l.title}</H3>
          <Small>from {owner?.name} · {l.area}</Small>
        </View>
      </Row>

      <Card>
        <H3>When?</H3>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {dates.map(d => {
            const on = d === start;
            const label = d === today ? 'Today' : d === addDays(today, 1) ? 'Tomorrow' : fmtD(d).split(' ')[0];
            return (
              <Pressable key={d} onPress={() => setStart(d)} style={{ width: 66, paddingVertical: 10, borderRadius: 14, alignItems: 'center', backgroundColor: on ? C.ink : C.card, borderWidth: 1, borderColor: on ? C.ink : C.line }}>
                <Text style={{ fontSize: 12, color: on ? '#fff' : C.muted, fontWeight: '600' }}>{label}</Text>
                <Text style={{ fontSize: 20, fontWeight: '800', color: on ? '#fff' : C.ink }}>{d.slice(8, 10).replace(/^0/, '')}</Text>
                <Text style={{ fontSize: 12, color: on ? '#fff' : C.muted }}>{fmtD(d).split(' ')[2]}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Row style={{ justifyContent: 'space-between' }}>
          <View><Text style={{ fontWeight: '700', color: C.ink }}>For how long?</Text><Small>{fmtD(start)} to {fmtD(end)}</Small></View>
          <Stepper value={days} onChange={setDays} min={l.min_days} max={30} suffix={days === 1 ? ' day' : ' days'} />
        </Row>
      </Card>

      <Card>
        <H3>Pay now</H3>
        {l.free ? <Line label="Free to borrow" value="₹0" /> : (
          <>
            <Line label={days >= 7 && l.week < l.day * 7 ? `${days} days (weekly price applied)` : `${inr(l.day)} × ${days} day${days > 1 ? 's' : ''}`} value={inr(q.rent)} />
            <Line label="Maango service fee" value={inr(q.fee)} />
            <Divider />
            <Line label="Total" value={inr(q.pay)} bold />
            <Small>{paymentsMode === 'razorpay' ? 'Paid through Razorpay test mode.' : 'Test mode: payment is simulated.'} The owner gets 90% of the rent.</Small>
          </>
        )}
      </Card>

      <Card>
        <Row><H3 style={{ flex: 1 }}>Deposit</H3><Text style={{ fontWeight: '800', fontSize: 17, color: C.green }}>{inr(deposit)}</Text></Row>
        <P>Blocked, not paid. It stays in your bank and is released when {owner?.name?.split(' ')[0] ?? 'the owner'} confirms the item is back. Level {dq.tier}: {full < l.value ? `${inr(full)} instead of the full ${inr(l.value)}` : 'full value until you build trust'}.</P>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          <Chip label="UPI block" icon="phone-portrait-outline" on={method === 'upi'} onPress={() => deposit <= UPI_MAX ? setMethod('upi') : Alert.alert('UPI blocks go up to ₹10,000', 'Use a card hold for this deposit, or ask for a lower one.')} />
          <Chip label="Credit card hold" icon="card-outline" on={method === 'card'} onPress={() => setMethod('card')} />
        </Row>
        {method === 'upi' ? (
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {UPI_APPS.map(a => <Chip key={a.k} label={a.l} on={app === a.k} onPress={() => setApp(a.k)} />)}
          </Row>
        ) : <Small>The card is held, not charged, until the return is confirmed.</Small>}
        <Divider />
        <Row>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700', color: C.ink }}>Ask for a lower deposit</Text>
            <Small>The owner can say yes or no. At least half.</Small>
          </View>
          <Switch value={askOn} onValueChange={setAskOn} disabled={full <= 500} />
        </Row>
        {askOn ? (
          <Row style={{ justifyContent: 'space-between' }}>
            <Small>Between {inr(askMin)} and {inr(full - 1)}</Small>
            <Row gap={8}>
              <Button small kind="ghost" title="−₹100" onPress={() => setAsk(a => Math.max(askMin, a - 100))} />
              <Text style={{ fontWeight: '800', minWidth: 70, textAlign: 'center', color: C.ink }}>{inr(deposit)}</Text>
              <Button small kind="ghost" title="+₹100" onPress={() => setAsk(a => Math.min(full - 1, a + 100))} />
            </Row>
          </Row>
        ) : null}
      </Card>

      <Card>
        <H3>Rental agreement</H3>
        {terms.map((t, i) => (
          <Row key={i} style={{ alignItems: 'flex-start' }} gap={8}>
            <Text style={{ color: C.muted, width: 16 }}>{i + 1}.</Text><Text style={{ flex: 1, color: C.ink, fontSize: 14.5, lineHeight: 20 }}>{t}</Text>
          </Row>
        ))}
        <Pressable onPress={() => setAgree(!agree)} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingTop: 6 }}>
          <Icon name={agree ? 'checkbox' : 'square-outline'} size={26} color={agree ? C.green : C.muted} />
          <Text style={{ flex: 1, fontWeight: '600', color: C.ink }}>I agree. Signed with my verified phone and Aadhaar.</Text>
        </Pressable>
      </Card>

      <Card style={{ borderColor: C.purple, borderStyle: 'dashed' }}>
        <Row>
          <Icon name="flask-outline" color={C.purple} />
          <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: C.purple }}>Test: my bank balance is low</Text><Small>See what happens when the UPI block fails.</Small></View>
          <Switch value={lowBal} onValueChange={setLowBal} />
        </Row>
      </Card>
      {paymentsMode === 'razorpay' && q.pay > 0 ? <Note tone="blue">After the deposit step, Razorpay opens for the rent. Use a test card or UPI from SETUP.md step 9.</Note> : null}

      <UpiSheet
        visible={sheet} method={method} app={app} pay={paymentsMode === 'razorpay' ? 0 : q.pay} block={deposit} until={addDays(end, 3)}
        lowBalance={lowBal} onApproved={create} onClose={() => setSheet(false)}
        onUseCard={() => { setLowBal(false); setMethod('card'); setSheet(false); Alert.alert('Switched to a card hold', `Tap the button again to hold ${inr(deposit)} on your card.`); }}
        onAskLower={full > 500 ? () => { setLowBal(false); setAskOn(true); setSheet(false); } : undefined}
      />
      <RazorpaySheet bookingId={payFor} onDone={(paid, msg) => {
        const bid = payFor!;
        setPayFor(null);
        refreshBookings();
        if (!paid && msg) Alert.alert('Payment not finished', msg);
        router.replace({ pathname: '/booking/[id]', params: { id: bid } });
      }} />
      <Small style={{ textAlign: 'center' }}>Paying with {method === 'upi' ? appName(app) : 'a card'}. Deposit released by {fmtD(addDays(end, 3))} at the latest.</Small>
    </Body>
  );
}
