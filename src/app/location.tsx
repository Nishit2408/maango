import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Alert } from '@/lib/dialog';
import { Body, Button, Chip, H3, Note, Row } from '@/components/ui';
import { AREAS, CITIES } from '@/lib/logic';
import { useStore } from '@/lib/store';
import { niceError, supabase } from '@/lib/supabase';

export default function Location() {
  const router = useRouter();
  const { me, refreshMe } = useStore();
  const [city, setCity] = useState(me?.city ?? 'Bengaluru');
  const [area, setArea] = useState(me?.area ?? '');
  const [busy, setBusy] = useState(false);
  const areas = Object.keys(AREAS[city] ?? {});

  async function save() {
    setBusy(true);
    const { error } = await supabase.from('profiles').update({ city, area }).eq('id', me!.id);
    setBusy(false);
    if (error) return Alert.alert('Not saved', niceError(error));
    await refreshMe();
    router.back();
  }

  return (
    <Body footer={<Button title="Save" busy={busy} disabled={!areas.includes(area)} onPress={save} />}>
      <H3>City</H3>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {CITIES.map(c => <Chip key={c} label={c} on={city === c} onPress={() => { setCity(c); setArea(Object.keys(AREAS[c])[0]); }} />)}
      </Row>
      <H3>Area</H3>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {areas.map(a => <Chip key={a} label={a} on={area === a} onPress={() => setArea(a)} />)}
      </View>
      <Note>Most sample items are in Bengaluru, with a few in Mumbai, Delhi NCR, Pune and Hyderabad.</Note>
    </Body>
  );
}
