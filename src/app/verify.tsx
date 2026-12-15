import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Alert } from '@/lib/dialog';
import { Body, Button, C, Card, Chip, Field, H2, Icon, Note, P, Row, Small } from '@/components/ui';
import { AREAS } from '@/lib/logic';
import { useStore } from '@/lib/store';
import { niceError, supabase } from '@/lib/supabase';

type Step = 'phone' | 'otp' | 'aadhaar' | 'area';

export default function Verify() {
  const router = useRouter();
  const { me, refreshAll } = useStore();
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [sent, setSent] = useState('');
  const [otp, setOtp] = useState('');
  const [area, setArea] = useState(me?.area ?? '');
  const [spot, setSpot] = useState(me?.spot ?? '');
  const [busy, setBusy] = useState(false);
  const areas = Object.keys(AREAS[me?.city ?? 'Bengaluru'] ?? {});
  const order: Step[] = ['phone', 'otp', 'aadhaar', 'area'];

  async function finish() {
    setBusy(true);
    const { error } = await supabase.rpc('simulate_verify', { p_phone: phone, p_area: area, p_spot: spot });
    setBusy(false);
    if (error) return Alert.alert('Not verified', niceError(error));
    await refreshAll();
    router.back();
  }

  return (
    <Body>
      <Row gap={6}>
        {order.map((s, i) => <View key={s} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: order.indexOf(step) >= i ? C.green : C.line }} />)}
      </Row>
      <Note tone="purple" icon="flask-outline">Test mode: the SMS and Aadhaar check are simulated. The live app sends a real OTP and checks Aadhaar through DigiLocker.</Note>

      {step === 'phone' ? (
        <Card>
          <H2>Your mobile number</H2>
          <P>Owners see that it&apos;s verified, never the number itself.</P>
          <Row>
            <View style={{ height: 48, borderRadius: 12, borderWidth: 1, borderColor: C.line, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: C.bg }}><Small style={{ fontSize: 16, color: C.ink }}>+91</Small></View>
            <View style={{ flex: 1 }}><Field value={phone} onChangeText={t => setPhone(t.replace(/\D/g, '').slice(0, 10))} keyboardType="phone-pad" placeholder="98765 43210" textContentType="telephoneNumber" /></View>
          </Row>
          <Button title="Send code" disabled={!/^[6-9]\d{9}$/.test(phone)} onPress={() => { setSent(String(Math.floor(100000 + Math.random() * 900000))); setStep('otp'); }} />
        </Card>
      ) : null}

      {step === 'otp' ? (
        <Card>
          <H2>Enter the 6-digit code</H2>
          <P>Sent to +91 {phone.slice(0, 5)} {phone.slice(5)}</P>
          <Note tone="blue" icon="chatbubble-ellipses-outline">Test SMS: your Maango code is {sent}</Note>
          <Field value={otp} onChangeText={t => setOtp(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" placeholder="••••••" textContentType="oneTimeCode" style={{ fontSize: 22, letterSpacing: 6, textAlign: 'center' }} />
          <Button title="Verify" disabled={otp.length !== 6} onPress={() => (otp === sent ? setStep('aadhaar') : Alert.alert('Wrong code', 'Check the code and try again.'))} />
          <Button title="Change number" kind="ghost" small onPress={() => { setOtp(''); setStep('phone'); }} />
        </Card>
      ) : null}

      {step === 'aadhaar' ? (
        <Card>
          <H2>Confirm your Aadhaar</H2>
          <P>Through DigiLocker: you sign in to your own DigiLocker and share only your name and the last 4 digits. Maango never sees or stores your full Aadhaar number.</P>
          <Row><Icon name="checkmark-circle" color={C.green} /><Small style={{ flex: 1 }}>Name matches your account</Small></Row>
          <Row><Icon name="checkmark-circle" color={C.green} /><Small style={{ flex: 1 }}>Helps owners trust you, and lets them file a police complaint if something isn&apos;t returned</Small></Row>
          <Button title="Continue with DigiLocker (test)" icon="finger-print-outline" onPress={() => setStep('area')} />
        </Card>
      ) : null}

      {step === 'area' ? (
        <Card>
          <H2>Where are you in {me?.city}?</H2>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {areas.map(a => <Chip key={a} label={a} on={area === a} onPress={() => setArea(a)} />)}
          </ScrollView>
          <Field label="Landmark or block (optional)" value={spot} onChangeText={setSpot} placeholder="6th Block, near Forum" hint="Shown on your listings. Your exact address is shared only with people you rent to." />
          <Button title="Finish" disabled={!area} busy={busy} onPress={finish} />
          <Small>Wrong city? Change it from your profile.</Small>
        </Card>
      ) : null}
    </Body>
  );
}
