import { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { Alert } from '@/lib/dialog';
import { Avatar, Body, Button, C, Card, Chip, Field, H3, Label, Note, P, Pill, Row, Small } from '@/components/ui';
import { addDays, ago, CATS, catOf, fmtD, inr, todayIST } from '@/lib/logic';
import { useStore } from '@/lib/store';
import { niceError, supabase } from '@/lib/supabase';

export default function WantedScreen() {
  const { me, wanted, offers, person, session, refreshWanted } = useStore();
  const uid = session?.user.id;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [cat, setCat] = useState('other');
  const [budget, setBudget] = useState('');
  const [inDays, setInDays] = useState(7);
  const [offerFor, setOfferFor] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const verified = !!me?.phone_verified && !!me?.aadhaar_verified;

  async function post() {
    if (text.trim().length < 4) return Alert.alert('Say what you need', 'e.g. "Tent for 4 people, 2 nights in Coorg"');
    setBusy(true);
    const { error } = await supabase.from('wanted').insert({
      by_id: uid, text: text.trim(), cat, budget: Number(budget || 0), need_by: addDays(todayIST(), inDays), city: me!.city, area: me!.area,
    });
    setBusy(false);
    if (error) return Alert.alert('Not posted', niceError(error));
    setText(''); setBudget(''); setOpen(false); refreshWanted();
  }
  async function offer(wid: string) {
    if (note.trim().length < 3) return;
    setBusy(true);
    const { error } = await supabase.from('wanted_offers').insert({ wanted_id: wid, by_id: uid, note: note.trim() });
    setBusy(false);
    if (error) return Alert.alert('Not sent', niceError(error));
    setNote(''); setOfferFor(null); refreshWanted();
  }
  async function close(wid: string) {
    const { error } = await supabase.from('wanted').update({ status: 'closed' }).eq('id', wid);
    if (error) Alert.alert('Not closed', niceError(error)); else refreshWanted();
  }

  return (
    <Body>
      <P>Can&apos;t find it? Ask. Neighbours in {me?.city} who have one can offer it to you.</P>
      {!open ? <Button title="Ask for something" icon="megaphone-outline" onPress={() => setOpen(true)} disabled={!verified} /> : (
        <Card>
          <Field label="What do you need?" value={text} onChangeText={setText} placeholder="Tent for 4 people, 2 nights in Coorg" multiline maxLength={140} />
          <Label>Category</Label>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {CATS.map(c => <Chip key={c.k} label={c.l} on={cat === c.k} onPress={() => setCat(c.k)} />)}
          </ScrollView>
          <Row style={{ alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}><Field label="Budget per day (₹)" value={budget} onChangeText={t => setBudget(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="Optional" /></View>
            <View style={{ flex: 1, gap: 6 }}>
              <Label>Needed by</Label>
              <Row gap={6}>{[3, 7, 14].map(n => <Chip key={n} label={fmtD(addDays(todayIST(), n)).replace(/^\w+ /, '')} on={inDays === n} onPress={() => setInDays(n)} />)}</Row>
            </View>
          </Row>
          <Row>
            <Button title="Cancel" kind="ghost" style={{ flex: 1 }} onPress={() => setOpen(false)} />
            <Button title="Post" style={{ flex: 1 }} busy={busy} onPress={post} />
          </Row>
        </Card>
      )}
      {!verified ? <Note icon="shield-checkmark">Get verified (You tab) to ask or offer.</Note> : null}

      {wanted.map(w => {
        const by = person(w.by_id);
        const os = offers.filter(o => o.wanted_id === w.id);
        const mine = w.by_id === uid;
        return (
          <Card key={w.id} style={w.status === 'closed' ? { opacity: 0.6 } : undefined}>
            <Row style={{ alignItems: 'flex-start' }}>
              <Avatar p={by} size={38} />
              <View style={{ flex: 1, gap: 3 }}>
                <H3 style={{ fontSize: 16 }}>{w.text}</H3>
                <Small>{mine ? 'You' : by?.name} · {w.area} · {ago(w.created_at)}</Small>
                <Row gap={6} style={{ flexWrap: 'wrap' }}>
                  <Pill text={catOf(w.cat).l} />
                  {w.need_by ? <Pill text={`by ${fmtD(w.need_by)}`} tone="blue" /> : null}
                  {w.budget ? <Pill text={`up to ${inr(w.budget)}/day`} tone="green" /> : null}
                  {w.status === 'closed' ? <Pill text="Found" tone="muted" /> : null}
                </Row>
              </View>
            </Row>
            {os.map(o => (
              <Row key={o.id} style={{ alignItems: 'flex-start', paddingLeft: 8 }}>
                <Avatar p={person(o.by_id)} size={26} />
                <View style={{ flex: 1, backgroundColor: C.bg, borderRadius: 12, padding: 10 }}>
                  <Small style={{ color: C.ink, fontWeight: '700' }}>{o.by_id === uid ? 'You' : person(o.by_id)?.name}</Small>
                  <Small style={{ color: C.ink }}>{o.note}</Small>
                </View>
              </Row>
            ))}
            {w.status === 'open' && !mine && verified ? (offerFor === w.id ? (
              <Row>
                <TextInput value={note} onChangeText={setNote} placeholder="I have one, ₹150/day. List it and I'll accept." placeholderTextColor={C.faint}
                  style={{ flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: C.line, paddingHorizontal: 12, color: C.ink, backgroundColor: C.card }} />
                <Button title="Send" small busy={busy} onPress={() => offer(w.id)} />
              </Row>
            ) : <Button title="I have this" kind="ghost" small onPress={() => { setOfferFor(w.id); setNote(''); }} />) : null}
            {mine && w.status === 'open' ? <Button title="Mark as found" kind="ghost" small onPress={() => close(w.id)} /> : null}
          </Card>
        );
      })}
      {!wanted.length ? <Small style={{ textAlign: 'center' }}>No requests in {me?.city} yet.</Small> : null}
    </Body>
  );
}
