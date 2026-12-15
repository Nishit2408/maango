import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { niceError, supabase } from '@/lib/supabase';
import { Button, C, Icon, Note, P, Row } from './ui';

type Order = { order_id: string; key_id: string; amount: number; name: string; email: string; title: string };

/**
 * Razorpay's checkout page inside a WebView (works in Expo Go). The order is
 * made by the razorpay-order edge function and the signature is checked by
 * razorpay-verify, so the secret key never touches the phone.
 */
export function RazorpaySheet({ bookingId, onDone }: { bookingId: string | null; onDone: (paid: boolean, msg?: string) => void }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [err, setErr] = useState('');
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    setOrder(null); setErr('');
    if (!bookingId) return;
    supabase.functions.invoke('razorpay-order', { body: { booking_id: bookingId } }).then(({ data, error }) => {
      if (error || !data?.order_id) setErr(data?.error ?? niceError(error ?? 'Could not start payment.') + ' Did you deploy the razorpay-order function (SETUP.md step 9)?');
      else setOrder(data as Order);
    });
  }, [bookingId]);

  async function onMessage(raw: string) {
    let m: { ok: boolean; razorpay_payment_id?: string; razorpay_order_id?: string; razorpay_signature?: string; error?: string };
    try { m = JSON.parse(raw); } catch { return; }
    if (!m.ok) { onDone(false, m.error ?? 'Payment cancelled. You can pay from the rental page.'); return; }
    setVerifying(true);
    const { data, error } = await supabase.functions.invoke('razorpay-verify', { body: { booking_id: bookingId, ...m } });
    setVerifying(false);
    if (error || !data?.ok) onDone(false, data?.error ?? niceError(error ?? 'Payment could not be verified.'));
    else onDone(true);
  }

  const html = order ? `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<script src="https://checkout.razorpay.com/v1/checkout.js"></script></head>
<body style="font-family:-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;height:90vh;color:#555">Opening Razorpay…
<script>
function send(x){window.ReactNativeWebView.postMessage(JSON.stringify(x));}
var rzp = new Razorpay({
  key: ${JSON.stringify(order.key_id)}, order_id: ${JSON.stringify(order.order_id)}, amount: ${order.amount}, currency: 'INR',
  name: 'Maango', description: ${JSON.stringify(order.title.slice(0, 60))},
  prefill: { name: ${JSON.stringify(order.name)}, email: ${JSON.stringify(order.email)} },
  theme: { color: '#FFC21A' },
  handler: function (r) { send({ ok: true, razorpay_payment_id: r.razorpay_payment_id, razorpay_order_id: r.razorpay_order_id, razorpay_signature: r.razorpay_signature }); },
  modal: { ondismiss: function () { send({ ok: false, error: 'Payment cancelled. You can pay from the rental page.' }); } }
});
rzp.on('payment.failed', function (r) { send({ ok: false, error: (r.error && r.error.description) || 'Payment failed.' }); });
rzp.open();
</script></body></html>` : '';

  return (
    <Modal visible={!!bookingId} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => onDone(false, 'Payment cancelled.')}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
        <Row style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: C.line }}>
          <Text style={{ flex: 1, fontSize: 17, fontWeight: '800' }}>Pay with Razorpay (test mode)</Text>
          <Pressable onPress={() => onDone(false, 'Payment cancelled. You can pay from the rental page.')} hitSlop={12}><Icon name="close" /></Pressable>
        </Row>
        {err ? (
          <View style={{ padding: 20, gap: 12 }}>
            <Note tone="red" icon="alert-circle">{err}</Note>
            <Button title="Close" kind="ghost" onPress={() => onDone(false, err)} />
          </View>
        ) : !order || verifying ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            <ActivityIndicator size="large" /><P>{verifying ? 'Checking the payment…' : 'Starting payment…'}</P>
          </View>
        ) : (
          <WebView
            source={{ html, baseUrl: 'https://checkout.razorpay.com' }} originWhitelist={['*']} javaScriptEnabled
            onMessage={e => onMessage(e.nativeEvent.data)} setSupportMultipleWindows={false}
            onShouldStartLoadWithRequest={req => {
              if (/^(https?|about|data|blob):/.test(req.url)) return true;
              Linking.openURL(req.url).catch(() => {}); // upi:// and bank app links
              return false;
            }}
          />
        )}
      </SafeAreaView>
    </Modal>
  );
}
