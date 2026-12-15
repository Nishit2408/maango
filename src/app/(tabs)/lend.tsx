import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { Alert } from '@/lib/dialog';
import { ListingRow } from '@/components/ListingCard';
import { Button, C, Card, Chip, Divider, Field, H2, H3, Icon, Label, Line, Note, P, Row, Screen, Small, Stepper } from '@/components/ui';
import { AREAS, CATS, CONDS, depositFor, estimate, inr, todayIST } from '@/lib/logic';
import { pickPhotos } from '@/lib/photos';
import { useStore } from '@/lib/store';
import { niceError, supabase, uploadPhoto } from '@/lib/supabase';
import type { Listing } from '@/lib/types';

const YEAR = Number(todayIST().slice(0, 4));
const num = (t: string) => Number(t.replace(/\D/g, '') || 0);

export default function Lend() {
  const router = useRouter();
  const { me, listings, session, refreshListings } = useStore();
  const mine = listings.filter(l => l.owner_id === session?.user.id);
  const verified = !!me?.phone_verified && !!me?.aadhaar_verified;

  const [photo, setPhoto] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [cat, setCat] = useState('tools');
  const [cond, setCond] = useState<string>('Good');
  const [mrp, setMrp] = useState('');
  const [year, setYear] = useState(YEAR - 1);
  const [valueText, setValueText] = useState('');
  const [mode, setMode] = useState<'normal' | 'proof' | 'owner'>('normal');
  const [proofs, setProofs] = useState<string[]>([]);
  const [trust, setTrust] = useState(true);
  const [free, setFree] = useState(false);
  const [day, setDay] = useState('');
  const [week, setWeek] = useState('');
  const [minDays, setMinDays] = useState(1);
  const [spot, setSpot] = useState(me?.spot ?? '');
  const [descr, setDescr] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(mine.length === 0);

  const newPrice = num(mrp);
  const est = estimate(cat, newPrice, Math.max(0, YEAR - year), cond);
  const value = valueText ? num(valueText) : est;
  const high = est > 0 && value > Math.round(est * 1.2);
  const tooHigh = newPrice > 0 && value > newPrice;
  const suggest = Math.max(50, Math.round((value * 0.02) / 10) * 10);

  function reset() {
    setPhoto(null); setTitle(''); setMrp(''); setValueText(''); setMode('normal'); setProofs([]);
    setDay(''); setWeek(''); setDescr(''); setFree(false); setMinDays(1);
  }

  async function publish() {
    if (!verified) return router.push('/verify');
    if (title.trim().length < 3) return Alert.alert('Add a title', 'Say what it is, e.g. "Bosch drill with bits".');
    if (!newPrice) return Alert.alert('Add the price new', 'What it costs new today, roughly. It sets the value.');
    if (tooHigh) return Alert.alert('Value too high', `The value can't be more than the price new (${inr(newPrice)}).`);
    if (high && mode === 'normal') return Alert.alert('Value is well above the estimate', 'Add a photo of the bill, or show it openly as your own value.');
    if (high && mode === 'proof' && !proofs.length) return Alert.alert('Add the bill', 'Add at least one photo of the bill or invoice.');
    if (!free && num(day) <= 0) return Alert.alert('Set a price', 'Add a price per day, or turn on "Lend it free".');
    setBusy(true);
    try {
      const photoPath = photo ? await uploadPhoto(photo, 'listings') : null;
      for (const p of proofs) await uploadPhoto(p, 'proofs');
      const [lat, lng] = areaLatLng(me?.city, me?.area);
      const { data, error } = await supabase.from('listings').insert({
        owner_id: session!.user.id, title: title.trim(), cat, cond, descr: descr.trim(), mrp: newPrice, buy_year: year,
        value, value_src: high ? (mode === 'proof' ? 'proof' : 'owner') : 'adj', proof_files: proofs.length, trust_discount: trust,
        day: free ? 0 : num(day), week: free ? 0 : num(week) || num(day) * 5, min_days: minDays, free,
        city: me!.city, area: me!.area, spot: spot.trim(), lat, lng, photo_path: photoPath,
      }).select().single();
      if (error) throw error;
      await refreshListings();
      reset(); setOpen(false);
      router.push({ pathname: '/item/[id]', params: { id: (data as Listing).id } });
    } catch (e) { Alert.alert('Couldn\'t publish', niceError(e)); }
    finally { setBusy(false); }
  }

  return (
    <Screen title="Lend">
      {mine.length ? (
        <View style={{ gap: 10 }}>
          <H3>Your items ({mine.length})</H3>
          {mine.map(l => <ListingRow key={l.id} l={l} me={me} />)}
        </View>
      ) : <P>Earn from things you rarely use. You keep 90% of the rent, and the borrower&apos;s deposit covers damage.</P>}

      {!verified ? (
        <Note icon="shield-checkmark">Only verified neighbours can lend. <Text onPress={() => router.push('/verify')} style={{ fontWeight: '800', color: C.blue }}>Get verified</Text></Note>
      ) : null}

      {!open ? <Button title="List a new item" icon="add" onPress={() => setOpen(true)} /> : (
        <Card style={{ gap: 14 }}>
          <H2>New item</H2>
          <Pressable onPress={async () => { const [u] = await pickPhotos({ title: 'Item photo' }); if (u) setPhoto(u); }}
            style={{ height: 170, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.line, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: C.bg }}>
            {photo ? <Image source={{ uri: photo }} style={{ width: '100%', height: '100%' }} /> : (
              <><Icon name="camera-outline" size={32} color={C.muted} /><Small>Add a photo (optional)</Small></>
            )}
          </Pressable>
          <Field label="What is it?" value={title} onChangeText={setTitle} placeholder="Bosch cordless drill with bits" maxLength={80} />
          <View style={{ gap: 6 }}>
            <Label>Category</Label>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {CATS.map(c => <Chip key={c.k} label={c.l} icon={c.icon} on={cat === c.k} onPress={() => setCat(c.k)} />)}
            </ScrollView>
          </View>
          <View style={{ gap: 6 }}>
            <Label>Condition</Label>
            <Row gap={8} style={{ flexWrap: 'wrap' }}>{CONDS.map(c => <Chip key={c} label={c} on={cond === c} onPress={() => setCond(c)} />)}</Row>
          </View>
          <Row style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}><Field label="Price new (₹)" value={mrp} onChangeText={t => setMrp(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="6000" /></View>
            <View style={{ gap: 6 }}><Label>Year bought</Label><Stepper value={year} onChange={setYear} min={YEAR - 15} max={YEAR} /></View>
          </Row>

          <View style={{ gap: 8, padding: 12, borderRadius: 14, backgroundColor: C.bg }}>
            <Line label="Maango's estimate today" value={est ? inr(est) : '—'} bold />
            <Small>From the price new, age and condition. Borrowers never pay more than the agreed value for damage or loss.</Small>
            <Field label="Agreed value (₹)" value={valueText} onChangeText={t => { setValueText(t.replace(/\D/g, '')); }} keyboardType="number-pad" placeholder={est ? String(est) : 'Estimate'} />
            {tooHigh ? <Note tone="red" icon="alert-circle">Can&apos;t be more than the price new.</Note> : null}
            {high && !tooHigh ? (
              <View style={{ gap: 8 }}>
                <Note tone="blue">That&apos;s more than 20% above the estimate. Choose one:</Note>
                <Row gap={8} style={{ flexWrap: 'wrap' }}>
                  <Chip label="I have the bill" icon="receipt-outline" on={mode === 'proof'} onPress={() => setMode('proof')} />
                  <Chip label="Show as my own value" icon="eye-outline" on={mode === 'owner'} onPress={() => setMode('owner')} />
                </Row>
                {mode === 'proof' ? <Button small kind="ghost" icon="document-attach-outline" title={proofs.length ? `${proofs.length} bill photo${proofs.length > 1 ? 's' : ''} · add more` : 'Add bill or invoice photo'}
                  onPress={async () => { const u = await pickPhotos({ multiple: true, title: 'Bill or invoice' }); setProofs(p => [...p, ...u]); }} /> : null}
                {mode === 'owner' ? <Small>Borrowers will see &quot;Owner&apos;s own value {inr(value)} · Maango estimate {inr(est)}&quot; and decide for themselves.</Small> : null}
              </View>
            ) : null}
            <Divider />
            <Row>
              <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: C.ink }}>Lower deposits for trusted borrowers</Text>
                <Small>Level 2 blocks {inr(depositFor(value, 2))}, Level 3 {inr(depositFor(value, 3))}. Off: always {inr(value)}.</Small></View>
              <Switch value={trust} onValueChange={setTrust} />
            </Row>
          </View>

          <Row>
            <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: C.ink }}>Lend it free</Text><Small>Neighbours still leave a deposit.</Small></View>
            <Switch value={free} onValueChange={setFree} />
          </Row>
          {!free ? (
            <Row style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}><Field label="Per day (₹)" value={day} onChangeText={t => setDay(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder={String(suggest)} hint={value ? `Suggested ${inr(suggest)}` : undefined} /></View>
              <View style={{ flex: 1 }}><Field label="Per week (₹)" value={week} onChangeText={t => setWeek(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder={String((num(day) || suggest) * 5)} hint="Optional" /></View>
            </Row>
          ) : null}
          <Row style={{ justifyContent: 'space-between' }}><Label>Minimum days</Label><Stepper value={minDays} onChange={setMinDays} min={1} max={14} /></Row>
          <Field label={`Pickup spot in ${me?.area ?? 'your area'}`} value={spot} onChangeText={setSpot} placeholder="Near the metro station" hint="Shown to borrowers. Your exact address is shared only after you accept." />
          <Field label="Details" value={descr} onChangeText={setDescr} placeholder="What's included, how to use it, anything to know" multiline maxLength={400} />
          <Row>
            <Button title="Cancel" kind="ghost" style={{ flex: 1 }} onPress={() => { reset(); setOpen(false); }} />
            <Button title={verified ? 'Publish' : 'Verify to publish'} style={{ flex: 2 }} busy={busy} onPress={publish} />
          </Row>
        </Card>
      )}
    </Screen>
  );
}

function areaLatLng(city?: string, area?: string): [number | null, number | null] {
  // Small random offset so neighbours' pins don't sit exactly on top of each other.
  const p = city && area ? AREAS[city]?.[area] : undefined;
  if (!p) return [null, null];
  return [p[0] + (Math.random() - 0.5) * 0.01, p[1] + (Math.random() - 0.5) * 0.01];
}
