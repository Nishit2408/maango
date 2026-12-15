import * as Clipboard from 'expo-clipboard';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Share, Text, TextInput, View } from 'react-native';
import { Alert } from '@/lib/dialog';
import { RazorpaySheet } from '@/components/RazorpaySheet';
import { appName } from '@/components/UpiSheet';
import { Avatar, Body, Button, C, Card, Divider, Field, H2, H3, Icon, type IconName, Line, Note, P, Pill, Row, Small, Stars, Thumb } from '@/components/ui';
import { addDays, daysBetween, fmtD, fmtTime, inr, STATUS_LABEL, todayIST } from '@/lib/logic';
import { pickPhotos } from '@/lib/photos';
import { useStore } from '@/lib/store';
import { niceError, paymentsMode, supabase, uploadPhoto } from '@/lib/supabase';
import type { Booking, Message } from '@/lib/types';

const TONE: Record<string, 'muted' | 'green' | 'red' | 'blue' | 'brand' | 'purple'> = {
  requested: 'brand', approved: 'blue', active: 'blue', returning: 'brand', claim: 'red', review: 'purple',
  closed: 'green', lost: 'red', declined: 'muted', cancelled: 'muted',
};

export default function BookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { bookings, session, person, act, refreshBookings } = useStore();
  const uid = session?.user.id;
  const [fetched, setFetched] = useState<Booking | null>(null);
  const b = bookings.find(x => x.id === id) ?? fetched;
  const [busy, setBusy] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [codeIn, setCodeIn] = useState('');
  const [last, setLast] = useState<Message | null>(null);
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimAmt, setClaimAmt] = useState('');
  const [claimNote, setClaimNote] = useState('');
  const [claimPics, setClaimPics] = useState(0);
  const [disputeText, setDisputeText] = useState('');
  const [stars, setStars] = useState(0);
  const [review, setReview] = useState('');
  const [payFor, setPayFor] = useState<string | null>(null);
  const [showTerms, setShowTerms] = useState(false);
  const demoRan = useRef<string>('');

  useEffect(() => {
    if (!bookings.find(x => x.id === id)) supabase.from('bookings').select('*').eq('id', id).maybeSingle().then(({ data }) => setFetched(data as Booking | null));
  }, [id, bookings]);

  const own = b?.owner_id === uid;
  const other = person(own ? b?.borrower_id : b?.owner_id);
  const otherDemo = !!other?.is_demo;

  const loadExtras = useCallback(async () => {
    if (!b) return;
    const { data: c } = await supabase.rpc('handover_code', { p_id: b.id });
    setCode((c as string | null) ?? null);
    const { data: m } = await supabase.from('messages').select('*').eq('booking_id', b.id).order('id', { ascending: false }).limit(1);
    setLast(((m ?? []) as Message[])[0] ?? null);
  }, [b]);
  useEffect(() => { loadExtras(); }, [loadExtras, b?.updated_at, b?.borrower_ok]);

  // Sample owners answer by themselves a moment after you act.
  useEffect(() => {
    if (!b || own || !otherDemo) return;
    const waiting = (b.status === 'requested' && b.pay_status !== 'pending') || b.status === 'returning';
    const key = `${b.id}:${b.status}`;
    if (!waiting || demoRan.current === key) return;
    demoRan.current = key;
    const t = setTimeout(() => { act(b.id, 'demo_step').catch(e => Alert.alert('Sample owner', niceError(e))); }, 2500);
    return () => clearTimeout(t);
  }, [b, own, otherDemo, act]);

  if (!b) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator /></View>;

  const today = todayIST();
  const lateNow = b.status === 'active' ? Math.max(0, daysBetween(b.end_date, today)) : b.late;
  const otherFirst = other?.name?.split(' ')[0] ?? (own ? 'the borrower' : 'the owner');

  async function run(action: string, payload: Record<string, unknown> = {}, label = action) {
    setBusy(label);
    try { await act(b!.id, action, payload); await loadExtras(); }
    catch (e) { Alert.alert('Not done', niceError(e)); }
    finally { setBusy(null); }
  }
  async function addPhotos(kind: 'checkin' | 'claim') {
    const uris = await pickPhotos({ multiple: true, title: kind === 'checkin' ? 'Condition photos' : 'Damage photos' });
    if (!uris.length) return;
    setBusy('photos');
    try {
      for (const u of uris) await uploadPhoto(u, `bookings/${b!.id}`);
      if (kind === 'checkin') await act(b!.id, 'add_photos', { n: uris.length });
      else setClaimPics(n => n + uris.length);
    } catch (e) { Alert.alert('Upload failed', niceError(e)); }
    finally { setBusy(null); }
  }
  async function shareEvidence() {
    const lines = [
      `Maango rental ${b!.id.slice(0, 8).toUpperCase()}: ${b!.title}`,
      `Owner: ${person(b!.owner_id)?.name}. Borrower: ${person(b!.borrower_id)?.name} (phone and Aadhaar verified).`,
      `Dates: ${fmtD(b!.start_date)} to ${fmtD(b!.end_date)}. Agreed value ${inr(b!.value)}.`,
      `Agreement accepted ${b!.log.requested ? new Date(b!.log.requested).toLocaleString('en-IN') : ''}.`,
      `Handover: ${b!.checkin_photos} condition photo(s), borrower confirmed condition: ${b!.borrower_ok ? 'yes' : 'no'}.`,
      b!.claim_note ? `Damage claim: ${b!.claim_note} (${inr(b!.claim_amount)}, ${b!.claim_photos ?? 0} photo(s)).` : '',
      b!.claim_dispute ? `Borrower's reply: ${b!.claim_dispute}` : '',
      b!.status === 'lost' ? `Not returned ${b!.late} days after the due date. Deposit of ${inr(b!.settle_taken)} taken; ${inr(b!.settle_uncovered)} still owed.` : '',
      'Terms:', ...b!.terms.map((t, i) => `${i + 1}. ${t}`),
    ].filter(Boolean);
    try { await Share.share({ message: lines.join('\n') }); }
    catch {
      await Clipboard.setStringAsync(lines.join('\n'));
      Alert.alert('Copied', 'The evidence pack is copied. Paste it into an email or message.');
    }
  }

  const steps: { k: string; l: string; on: boolean }[] = b.status === 'lost'
    ? [{ k: 'requested', l: 'Requested', on: true }, { k: 'approved', l: 'Accepted', on: true }, { k: 'active', l: 'Handed over', on: true }, { k: 'lost', l: 'Not returned', on: true }]
    : [
      { k: 'requested', l: 'Requested', on: true },
      { k: 'approved', l: 'Accepted', on: !!b.log.approved },
      { k: 'active', l: 'Handed over', on: !!b.log.active },
      { k: 'returning', l: 'Returned', on: !!b.log.returning },
      { k: 'closed', l: 'Settled', on: b.status === 'closed' },
    ];

  // ---------- the main thing to do right now ----------
  let panel: ReactNode = null;
  if (b.status === 'requested') {
    panel = own ? (
      <Card>
        <H3>{otherFirst} wants to borrow this</H3>
        <P>{fmtD(b.start_date)} to {fmtD(b.end_date)} · you earn {inr(Math.round(b.rent * 0.9))}</P>
        {b.deposit_ask ? <Note>They asked for a lower deposit: {inr(b.deposit)} instead of {inr(b.deposit_full)}. Accepting means you agree to it.</Note> : null}
        {b.pay_status === 'pending' ? <Note tone="blue" icon="time-outline">Waiting for their payment to go through.</Note> : null}
        <Row>
          <Button title="Decline" kind="ghost" style={{ flex: 1 }} busy={busy === 'decline'} onPress={() => run('decline')} />
          <Button title="Accept" style={{ flex: 1 }} busy={busy === 'accept'} disabled={b.pay_status === 'pending'} onPress={() => run('accept')} />
        </Row>
      </Card>
    ) : (
      <Card>
        {b.pay_status === 'pending' ? (
          <>
            <H3>Finish paying {inr(b.pay)}</H3>
            <P>The owner sees your request once the payment goes through.</P>
            <Button title={`Pay ${inr(b.pay)} with Razorpay`} onPress={() => setPayFor(b.id)} />
          </>
        ) : (
          <>
            <Row>{otherDemo ? <ActivityIndicator /> : <Icon name="time-outline" color={C.muted} />}<H3 style={{ flex: 1 }}>Waiting for {otherFirst} to accept</H3></Row>
            <P>Your {inr(b.deposit)} is blocked. If they decline, it&apos;s released straight away.</P>
          </>
        )}
        <Button title="Cancel request" kind="ghost" busy={busy === 'cancel'} onPress={() => run('cancel')} />
      </Card>
    );
  } else if (b.status === 'approved') {
    panel = own ? (
      <Card>
        <H3>Hand over to {otherFirst}</H3>
        <P>1. Take photos of the item together. 2. Ask for their 4-digit code and enter it. That starts the rental.</P>
        <Button title={b.checkin_photos ? `${b.checkin_photos} condition photo${b.checkin_photos > 1 ? 's' : ''} · add more` : 'Take condition photos'} kind="ghost" icon="camera-outline" busy={busy === 'photos'} onPress={() => addPhotos('checkin')} />
        <TextInput value={codeIn} onChangeText={t => setCodeIn(t.replace(/\D/g, '').slice(0, 4))} placeholder="4-digit code" keyboardType="number-pad" maxLength={4} placeholderTextColor={C.faint}
          style={{ width: '100%', height: 56, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, fontSize: 24, letterSpacing: codeIn ? 10 : 0, textAlign: 'center', color: C.ink }} />
        <Button title="Start rental" busy={busy === 'start'} disabled={codeIn.length !== 4} onPress={() => run('start', { code: codeIn }, 'start')} />
        {b.checkin_photos === 0 ? <Small>Photos protect you if there&apos;s damage later.</Small> : null}
        {otherDemo && code ? <Note tone="purple" icon="flask-outline">Test mode: {otherFirst}&apos;s code is {code}.</Note> : null}
      </Card>
    ) : (
      <Card>
        <H3>Pick it up from {otherFirst}</H3>
        <P>{person(b.owner_id)?.spot ? `${person(b.owner_id)?.spot}, ` : ''}{b.area}. Check the item together before you take it.</P>
        {!b.borrower_ok ? (
          <>
            <Note>Look for scratches, missing parts and that it switches on. Anything already wrong? Tell the owner in chat first so it&apos;s on record.</Note>
            <Button title="Item matches the listing" icon="checkmark-circle" busy={busy === 'confirm_condition'} onPress={() => run('confirm_condition', { ok: true })} />
          </>
        ) : (
          <>
            <Small>Show this code to {otherFirst}. Only share it once you have the item.</Small>
            <Text style={{ fontSize: 44, fontWeight: '900', letterSpacing: 14, textAlign: 'center', color: C.ink, paddingVertical: 6 }}>{code ?? '····'}</Text>
            {otherDemo ? <Button title={`Meet ${otherFirst}: they enter your code`} kind="soft" icon="key-outline" busy={busy === 'demo_pickup'} onPress={() => run('demo_pickup')} /> : null}
          </>
        )}
      </Card>
    );
  } else if (b.status === 'active') {
    const left = daysBetween(today, b.end_date);
    panel = (
      <Card style={lateNow > 0 ? { borderColor: C.red } : undefined}>
        <H3>{lateNow > 0 ? `${lateNow} day${lateNow > 1 ? 's' : ''} late` : left === 0 ? 'Due back today' : `Due back ${fmtD(b.end_date)}`}</H3>
        {lateNow > 0 ? <P>Late fee so far: {inr(lateNow * b.late_day)} ({inr(b.late_day)}/day), taken from the deposit.{lateNow >= 3 ? ' It can now be reported as not returned.' : ''}</P>
          : <P>{left > 0 ? `${left} day${left > 1 ? 's' : ''} left. ` : ''}Late returns cost {inr(b.late_day)} a day.</P>}
        {own ? (
          <>
            <Button title="It's back with me" icon="return-down-back-outline" busy={busy === 'back'} onPress={() => run('back')} />
            {lateNow >= 3 ? <Button title="Report as not returned" kind="danger" icon="flag-outline" busy={busy === 'report_lost'} onPress={() => Alert.alert('Report as not returned?', `The full deposit of ${inr(b.deposit)} goes to you, ${otherFirst}'s account is closed, and you get an evidence pack for a police complaint.`, [{ text: 'Not yet', style: 'cancel' }, { text: 'Report', style: 'destructive', onPress: () => run('report_lost') }])} /> : null}
          </>
        ) : <Button title="I've returned it" icon="return-down-back-outline" busy={busy === 'return'} onPress={() => run('return')} />}
        {b.hold_status === 'cancelled' ? (
          <Note tone="red" icon="warning-outline">
            {own ? `${otherFirst} cancelled the deposit block from their UPI app. Maango has asked them to re-approve it and warned them it breaks the agreement.` : 'You cancelled your deposit block. Please re-approve it: cancelling breaks the agreement and can close your account.'}
          </Note>
        ) : null}
      </Card>
    );
  } else if (b.status === 'returning') {
    panel = own ? (
      <Card>
        <H3>Check the item today</H3>
        <P>Is everything like it was at handover? Compare with your {b.checkin_photos} condition photo{b.checkin_photos === 1 ? '' : 's'}.</P>
        {!claimOpen ? (
          <>
            <Button title={b.late > 0 ? `All fine · take ${inr(b.late * b.late_day)} late fee` : 'All fine · release deposit'} icon="checkmark-circle" busy={busy === 'fine'} onPress={() => run('fine')} />
            <Button title="Report damage" kind="danger" icon="warning-outline" onPress={() => setClaimOpen(true)} />
          </>
        ) : (
          <View style={{ gap: 10 }}>
            <Field label="What's damaged?" value={claimNote} onChangeText={setClaimNote} placeholder="The lens has a new scratch" multiline />
            <Field label={`Repair cost from a service centre (max ${inr(b.value)})`} value={claimAmt} onChangeText={t => setClaimAmt(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="1500" />
            <Button title={claimPics ? `${claimPics} photo${claimPics > 1 ? 's' : ''} added · add more` : 'Add photos of the damage'} kind="ghost" icon="camera-outline" busy={busy === 'photos'} onPress={() => addPhotos('claim')} />
            <Small>Normal wear isn&apos;t damage. {otherFirst} can accept or dispute; Maango decides from the photos if you don&apos;t agree.</Small>
            <Row>
              <Button title="Back" kind="ghost" style={{ flex: 1 }} onPress={() => setClaimOpen(false)} />
              <Button title="Send claim" style={{ flex: 1 }} busy={busy === 'claim'} onPress={() => run('claim', { amount: Number(claimAmt), note: claimNote, photos: claimPics })} />
            </Row>
          </View>
        )}
      </Card>
    ) : (
      <Card>
        <Row>{otherDemo ? <ActivityIndicator /> : <Icon name="time-outline" color={C.muted} />}<H3 style={{ flex: 1 }}>{otherFirst} is checking the item</H3></Row>
        <P>Your deposit is released as soon as they confirm it&apos;s fine{b.late > 0 ? `, minus ${inr(b.late * b.late_day)} for ${b.late} late day${b.late > 1 ? 's' : ''}` : ''}.</P>
      </Card>
    );
  } else if (b.status === 'claim') {
    panel = (
      <Card style={{ borderColor: C.red }}>
        <H3>Damage reported: {inr(b.claim_amount)}</H3>
        <P style={{ color: C.ink }}>&quot;{b.claim_note}&quot;</P>
        <Small>{b.claim_photos ?? 0} photo{b.claim_photos === 1 ? '' : 's'} · never more than the agreed value {inr(b.value)}</Small>
        {own ? <Note icon="time-outline">Waiting for {otherFirst} to accept or dispute.</Note> : (
          <>
            <Button title={`Accept · ${inr(Math.min(b.deposit, (b.claim_amount ?? 0) + b.late * b.late_day))} from deposit`} busy={busy === 'accept_claim'} onPress={() => run('accept_claim')} />
            <Field value={disputeText} onChangeText={setDisputeText} placeholder="Why you disagree, e.g. the mark was there at pickup" multiline />
            <Button title="Dispute" kind="ghost" busy={busy === 'dispute'} onPress={() => run('dispute', { text: disputeText })} />
            <Small>Maango compares the handover photos, the claim photos and your chat, then decides within 48 hours.</Small>
          </>
        )}
      </Card>
    );
  } else if (b.status === 'review') {
    panel = (
      <Card style={{ borderColor: C.purple }}>
        <H3>Maango is reviewing</H3>
        <P>Claim: {inr(b.claim_amount)} for &quot;{b.claim_note}&quot;</P>
        <P>Borrower: &quot;{b.claim_dispute}&quot;</P>
        <Small>The deposit stays blocked until a decision. Use the test tools below to decide as Maango.</Small>
      </Card>
    );
  } else if (b.status === 'closed' || b.status === 'lost') {
    const rated = own ? b.review_o_stars : b.review_b_stars;
    panel = (
      <>
        {b.claim_decision ? <Note tone="purple" icon="information-circle-outline">Maango&apos;s decision: {b.claim_decision}.</Note> : null}
        {b.status === 'lost' ? (
          <Card style={{ borderColor: C.red }}>
            <H3>Reported as not returned</H3>
            <P>{own ? `The full deposit of ${inr(b.settle_taken)} comes to you. ` : `Your deposit of ${inr(b.settle_taken)} was taken. `}{b.settle_uncovered ? `${inr(b.settle_uncovered)} of late fees is still owed.` : ''}</P>
            <Button title="Share evidence pack" kind="ghost" icon="document-text-outline" onPress={shareEvidence} />
            <Small>Useful for a police complaint (criminal breach of trust, BNS section 316). Includes the signed terms, verified identities and handover record.</Small>
          </Card>
        ) : null}
        {b.status === 'closed' && rated == null ? (
          <Card>
            <H3>How was {otherFirst}?</H3>
            <Stars value={stars} onChange={setStars} />
            <Field value={review} onChangeText={setReview} placeholder={own ? 'Returned on time, took good care of it' : 'Item was exactly as described'} multiline />
            <Button title="Send rating" disabled={!stars} busy={busy === 'rate'} onPress={() => run('rate', { stars, text: review })} />
          </Card>
        ) : null}
      </>
    );
  } else {
    panel = <Note icon="information-circle-outline">{b.status === 'declined' ? 'The owner declined. Your deposit block was released.' : 'Cancelled. Your deposit block was released.'}</Note>;
  }

  // ---------- test tools ----------
  const tools: { t: string; a: string; p?: Record<string, unknown>; icon?: IconName }[] = [];
  if (b.status === 'active') {
    tools.push({ t: 'Make it 2 days late', a: 'test_late', p: { days: 2 }, icon: 'time-outline' });
    tools.push({ t: 'Make it 4 days late', a: 'test_late', p: { days: 4 }, icon: 'time-outline' });
    if (!own && otherDemo) tools.push({ t: 'Return it damaged (owner will claim)', a: 'test_return_damage', icon: 'warning-outline' });
    if (!own && otherDemo && lateNow >= 3 && b.hold_status === 'held') tools.push({ t: `${otherFirst} reports it not returned`, a: 'demo_step', icon: 'flag-outline' });
    if (own && otherDemo) tools.push({ t: `${otherFirst} returns it`, a: 'test_borrower_return', icon: 'return-down-back-outline' });
    if (!own || otherDemo) tools.push(b.hold_status === 'cancelled'
      ? { t: own ? `${otherFirst} re-approves the block` : 'Re-approve my UPI block', a: 'reapprove_hold', icon: 'refresh-outline' }
      : { t: own ? `${otherFirst} cancels the block in their UPI app` : 'Cancel my UPI block from my UPI app', a: 'cancel_hold', icon: 'close' });
  }
  if (b.status === 'claim' && own && otherDemo) {
    tools.push({ t: `${otherFirst} accepts the claim`, a: 'test_borrower_accept', icon: 'checkmark-circle' });
    tools.push({ t: `${otherFirst} disputes it`, a: 'test_borrower_dispute', icon: 'chatbubbles-outline' });
  }
  if (b.status === 'review') {
    tools.push({ t: 'Decide: borrower pays', a: 'test_decide', p: { v: 'pay' }, icon: 'scale-outline' });
    tools.push({ t: 'Decide: split the cost', a: 'test_decide', p: { v: 'split' }, icon: 'scale-outline' });
    tools.push({ t: 'Decide: no charge', a: 'test_decide', p: { v: 'none' }, icon: 'scale-outline' });
  }

  const holdLabel = { held: 'Blocked', cancelled: 'Block cancelled', released: 'Released', partial: 'Partly taken', captured: 'Taken' }[b.hold_status];

  return (
    <>
      <Stack.Screen options={{ title: own ? 'Lending' : 'Borrowing' }} />
      <RazorpaySheet bookingId={payFor} onDone={(ok, msg) => { setPayFor(null); refreshBookings(); if (!ok && msg) Alert.alert('Payment not finished', msg); }} />
      <Body>
        <Row style={{ alignItems: 'flex-start' }}>
          <Thumb cat={b.cat} path={b.photo_path} size={64} />
          <View style={{ flex: 1, gap: 4 }}>
            <H2 style={{ fontSize: 19 }}>{b.title}</H2>
            <Pill text={STATUS_LABEL[b.status]} tone={TONE[b.status]} />
            <Small>{fmtD(b.start_date)} to {fmtD(b.end_date)} · {b.days} day{b.days > 1 ? 's' : ''}</Small>
          </View>
        </Row>

        <Card onPress={() => router.push({ pathname: '/chat/[id]', params: { id: b.id } })}>
          <Row>
            <Avatar p={other} size={42} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontWeight: '700', fontSize: 15.5, color: C.ink }}>{other?.name ?? '…'}{other?.is_demo ? ' · sample' : ''}</Text>
              <Small numberOfLines={1}>{last ? `${last.sender_id === uid ? 'You: ' : ''}${last.body}` : own ? 'Borrower' : 'Owner'}</Small>
            </View>
            {last ? <Small>{fmtTime(last.created_at)}</Small> : null}
            <Icon name="chatbubble-ellipses-outline" color={C.blue} />
          </Row>
        </Card>

        <Row gap={0} style={{ justifyContent: 'space-between', alignItems: 'flex-start', paddingHorizontal: 4 }}>
          {steps.map((st, i) => (
            <View key={st.k} style={{ alignItems: 'center', flex: 1, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%' }}>
                <View style={{ flex: 1, height: 2, backgroundColor: i === 0 ? 'transparent' : st.on ? C.green : C.line }} />
                <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: st.on ? (st.k === 'lost' ? C.red : C.green) : C.line }}>
                  {st.on ? <Icon name={st.k === 'lost' ? 'close' : 'checkmark'} size={14} color="#fff" /> : null}
                </View>
                <View style={{ flex: 1, height: 2, backgroundColor: i === steps.length - 1 ? 'transparent' : steps[i + 1].on ? C.green : C.line }} />
              </View>
              <Text style={{ fontSize: 11.5, color: st.on ? C.ink : C.faint, fontWeight: '600', textAlign: 'center' }}>{st.l}</Text>
            </View>
          ))}
        </Row>

        {panel}

        <Card>
          <Row><H3 style={{ flex: 1 }}>Deposit</H3><Pill text={holdLabel} tone={b.hold_status === 'held' ? 'blue' : b.hold_status === 'released' ? 'green' : b.hold_status === 'cancelled' ? 'red' : 'brand'} /></Row>
          <Line label={`${b.hold_method === 'upi' ? `UPI block · ${appName(b.hold_app)}` : 'Card hold'}${b.deposit_ask ? ' (lower deposit agreed)' : ''}`} value={inr(b.deposit)} bold />
          {b.settle_taken != null ? (
            <>
              <Divider />
              {b.settle_late_fee ? <Line label={`Late fee (${b.late} day${b.late > 1 ? 's' : ''} × ${inr(b.late_day)})`} value={inr(b.settle_late_fee)} /> : null}
              {b.settle_damage ? <Line label={b.status === 'lost' ? 'Item not returned (agreed value)' : 'Damage'} value={inr(b.settle_damage)} /> : null}
              <Line label={own ? 'You receive' : 'Taken from deposit'} value={inr(b.settle_taken)} bold tone={b.settle_taken ? C.red : C.ink} />
              <Line label="Released back" value={inr(b.settle_released)} bold tone={C.green} />
              {b.settle_uncovered ? <Line label="Still owed (above the deposit)" value={inr(b.settle_uncovered)} tone={C.red} /> : null}
            </>
          ) : <Small>Stays in {own ? `${otherFirst}'s` : 'your'} bank. Released by {fmtD(b.hold_until)} at the latest unless there&apos;s a claim.</Small>}
          <Divider />
          {b.free ? <Line label="Rent" value="Free" /> : <>
            <Line label={own ? 'Rent' : 'You paid (rent + fee)'} value={inr(own ? b.rent : b.pay)} />
            {own ? <Line label="You earn (90%)" value={inr(Math.round(b.rent * 0.9))} bold /> : null}
            <Small>{b.pay_status === 'paid' ? `Paid with Razorpay${b.pay_ref ? ` · ${b.pay_ref}` : ''}` : b.pay_status === 'pending' ? 'Payment pending' : b.pay_status === 'refunded' ? 'Refunded' : paymentsMode === 'razorpay' ? 'Simulated payment' : 'Simulated payment (test mode)'}</Small>
          </>}
        </Card>

        <Card>
          <Pressable onPress={() => setShowTerms(!showTerms)}>
            <Row><Icon name="document-text-outline" /><H3 style={{ flex: 1 }}>Signed agreement</H3><Icon name={showTerms ? 'chevron-back' : 'chevron-forward'} color={C.muted} /></Row>
          </Pressable>
          {showTerms ? b.terms.map((t, i) => <Small key={i} style={{ color: C.ink }}>{i + 1}. {t}</Small>) : (
            <Small>Value {inr(b.value)} · late fee {inr(b.late_day)}/day · {b.checkin_photos} handover photo{b.checkin_photos === 1 ? '' : 's'} · condition {b.borrower_ok ? 'confirmed' : 'not confirmed yet'}</Small>
          )}
          {['claim', 'review', 'lost'].includes(b.status) ? <Button title="Share evidence pack" kind="ghost" small icon="document-text-outline" onPress={shareEvidence} /> : null}
        </Card>

        {tools.length ? (
          <Card style={{ borderColor: C.purple, borderStyle: 'dashed', backgroundColor: '#fcfbff' }}>
            <Row gap={8}><Icon name="flask-outline" color={C.purple} /><Text style={{ fontWeight: '800', color: C.purple }}>Test tools</Text></Row>
            <Small>Shortcuts to try situations that would take days in real life.</Small>
            {tools.map(x => <Button key={x.t} title={x.t} kind="ghost" small icon={x.icon} busy={busy === x.t} onPress={() => run(x.a, x.p, x.t)} />)}
          </Card>
        ) : null}
        <Small style={{ textAlign: 'center' }}>Booking {b.id.slice(0, 8).toUpperCase()} · hold until {fmtD(addDays(b.end_date, 3))}</Small>
      </Body>
    </>
  );
}
