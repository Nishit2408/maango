// Creates a Razorpay order for a booking's rent + fee.
// Deploy: Supabase dashboard > Edge Functions > Deploy a new function > Via Editor,
// name it razorpay-order, paste this file, Deploy. Needs secrets RAZORPAY_KEY_ID
// and RAZORPAY_KEY_SECRET (Edge Functions > Secrets). See SETUP.md step 9.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const keyId = Deno.env.get('RAZORPAY_KEY_ID');
    const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
    if (!keyId || !keySecret) return json({ error: 'Razorpay keys are not set. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Edge Functions > Secrets.' }, 500);
    if (!keyId.startsWith('rzp_test_')) return json({ error: 'Use Razorpay TEST keys (they start with rzp_test_) while testing.' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY')!);
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: auth } = await admin.auth.getUser(token);
    if (!auth?.user) return json({ error: 'Please sign in again.' }, 401);

    const { booking_id } = await req.json();
    const { data: b } = await admin.from('bookings').select('id, borrower_id, pay, pay_status, title, status').eq('id', booking_id).maybeSingle();
    if (!b || b.borrower_id !== auth.user.id) return json({ error: 'Booking not found.' }, 404);
    if (b.pay_status !== 'pending' || b.status !== 'requested') return json({ error: 'This booking doesn\'t need a payment.' }, 400);
    if (b.pay <= 0) return json({ error: 'Nothing to pay for this booking.' }, 400);

    const r = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + btoa(`${keyId}:${keySecret}`) },
      body: JSON.stringify({ amount: b.pay * 100, currency: 'INR', receipt: b.id.slice(0, 40), notes: { booking_id: b.id } }),
    });
    const order = await r.json();
    if (!r.ok) return json({ error: order?.error?.description ?? 'Razorpay refused the order.' }, 502);
    await admin.from('bookings').update({ pay_ref: order.id }).eq('id', b.id);

    const { data: p } = await admin.from('profiles').select('name').eq('id', auth.user.id).maybeSingle();
    return json({ order_id: order.id, key_id: keyId, amount: order.amount, name: p?.name ?? '', email: auth.user.email ?? '', title: b.title });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
