// Checks Razorpay's payment signature and marks the booking as paid.
// Deploy it the same way as razorpay-order, with the name razorpay-verify.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function hmacHex(secret: string, msg: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
    if (!keySecret) return json({ error: 'RAZORPAY_KEY_SECRET is not set.' }, 500);
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY')!);
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: auth } = await admin.auth.getUser(token);
    if (!auth?.user) return json({ error: 'Please sign in again.' }, 401);

    const { booking_id, razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json();
    const { data: b } = await admin.from('bookings').select('id, borrower_id, pay_ref, pay_status').eq('id', booking_id).maybeSingle();
    if (!b || b.borrower_id !== auth.user.id) return json({ error: 'Booking not found.' }, 404);
    if (b.pay_status === 'paid') return json({ ok: true });
    if (!razorpay_order_id || razorpay_order_id !== b.pay_ref) return json({ error: 'This payment is for a different order.' }, 400);

    const expected = await hmacHex(keySecret, `${razorpay_order_id}|${razorpay_payment_id}`);
    if (!same(expected, String(razorpay_signature ?? ''))) return json({ error: 'Payment signature didn\'t match.' }, 400);

    await admin.from('bookings').update({ pay_status: 'paid', pay_ref: razorpay_payment_id }).eq('id', b.id);
    await admin.from('messages').insert({ booking_id: b.id, sender_id: null, body: 'Payment received through Razorpay (test mode).' });
    return json({ ok: true });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
