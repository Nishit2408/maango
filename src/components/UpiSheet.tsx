import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fmtD, inr } from '@/lib/logic';
import { Button, C, Divider, H2, Icon, Line, Note, P, Row, Small } from './ui';

export const UPI_APPS = [
  { k: 'gpay', l: 'Google Pay', c: '#1a73e8' },
  { k: 'phonepe', l: 'PhonePe', c: '#5f259f' },
  { k: 'paytm', l: 'Paytm', c: '#00b9f1' },
  { k: 'bhim', l: 'BHIM', c: '#e65100' },
];
export const appName = (k: string) => UPI_APPS.find(a => a.k === k)?.l ?? 'UPI app';

type Props = {
  visible: boolean; method: 'upi' | 'card'; app: string; pay: number; block: number; until: string;
  lowBalance: boolean; onApproved: () => Promise<void>; onClose: () => void;
  onUseCard?: () => void; onAskLower?: () => void;
};

/**
 * A stand-in for the bank's own approval screen. In the real app the UPI app
 * (or card page) opens here and the bank blocks the deposit; nothing moves now.
 */
export function UpiSheet({ visible, method, app, pay, block, until, lowBalance, onApproved, onClose, onUseCard, onAskLower }: Props) {
  const [step, setStep] = useState<'review' | 'pin' | 'working' | 'fail' | 'error'>('review');
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const brand = method === 'card' ? { l: 'Card hold', c: C.ink } : (UPI_APPS.find(a => a.k === app) ?? UPI_APPS[0]);

  useEffect(() => { if (visible) { setStep('review'); setPin(''); setErr(''); } }, [visible]);

  async function approve() {
    if (method === 'upi' && lowBalance) { setStep('fail'); return; }
    setStep('working');
    try { await onApproved(); }
    catch (e) { setErr((e as Error).message); setStep('error'); }
  }
  function key(k: string) {
    if (k === 'del') return setPin(p => p.slice(0, -1));
    const next = (pin + k).slice(0, 4);
    setPin(next);
    if (next.length === 4) setTimeout(approve, 250);
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
        <Row style={{ padding: 16, backgroundColor: brand.c }}>
          <Icon name={method === 'card' ? 'card-outline' : 'phone-portrait-outline'} color="#fff" />
          <Text style={{ color: '#fff', fontSize: 18, fontWeight: '800', flex: 1 }}>{brand.l}</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close"><Icon name="close" color="#fff" /></Pressable>
        </Row>
        <View style={{ padding: 20, gap: 14, flex: 1 }}>
          <Note tone="purple" icon="flask-outline">Test mode. This screen stands in for your bank. No money moves.</Note>
          {step === 'review' || step === 'pin' ? (
            <>
              <P>Maango is asking you to approve:</P>
              <View style={{ gap: 8, padding: 14, borderRadius: 14, backgroundColor: '#f6f6f6' }}>
                {pay > 0 ? <Line label="Pay now (rent + fee)" value={inr(pay)} bold /> : null}
                <Line label={method === 'card' ? 'Hold on your card' : 'Block in your bank (UPI)'} value={inr(block)} bold />
                <Small>The block stays in your account until {fmtD(until)} at the latest. Only the part needed for damage or late fees can be taken.</Small>
              </View>
            </>
          ) : null}
          {step === 'review' ? (
            <View style={{ marginTop: 'auto', gap: 10 }}>
              <Button title={method === 'card' ? 'Approve hold' : 'Continue'} kind="dark" onPress={() => (method === 'card' ? approve() : setStep('pin'))} />
            </View>
          ) : null}
          {step === 'pin' ? (
            <View style={{ marginTop: 'auto', gap: 16 }}>
              <Text style={{ textAlign: 'center', fontWeight: '700', fontSize: 16 }}>Enter your 4-digit UPI PIN (any digits)</Text>
              <Row style={{ justifyContent: 'center' }} gap={16}>
                {[0, 1, 2, 3].map(i => <View key={i} style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: i < pin.length ? C.ink : '#ddd' }} />)}
              </Row>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k, i) => (
                  <Pressable key={i} disabled={!k} onPress={() => key(k)} style={({ pressed }) => ({ width: '33%', height: 58, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed && k ? '#f1f1f1' : 'transparent', borderRadius: 12 })}>
                    {k === 'del' ? <Icon name="backspace-outline" size={24} /> : <Text style={{ fontSize: 24, fontWeight: '600' }}>{k}</Text>}
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
          {step === 'working' ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
              <ActivityIndicator size="large" />
              <P>Approving with your bank…</P>
            </View>
          ) : null}
          {step === 'fail' ? (
            <View style={{ gap: 12 }}>
              <Row><Icon name="alert-circle" size={28} color={C.red} /><H2 style={{ flex: 1 }}>Not enough balance</H2></Row>
              <P>Your bank couldn&apos;t block {inr(block)}. Nothing was paid. You can:</P>
              <Divider />
              {onUseCard ? <Button title="Use a credit card hold instead" icon="card-outline" onPress={onUseCard} /> : null}
              {onAskLower ? <Button title="Ask the owner for a lower deposit" kind="ghost" icon="hand-left-outline" onPress={onAskLower} /> : null}
              <Button title="Pick a cheaper item" kind="ghost" onPress={onClose} />
            </View>
          ) : null}
          {step === 'error' ? (
            <View style={{ gap: 12 }}>
              <Note tone="red" icon="alert-circle">{err}</Note>
              <Button title="Close" kind="ghost" onPress={onClose} />
            </View>
          ) : null}
        </View>
      </SafeAreaView>
    </Modal>
  );
}
