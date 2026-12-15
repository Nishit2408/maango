// Backend rule tests: loads schema.sql + seed.sql into an in-memory Postgres
// (with stand-ins for Supabase's auth and storage) and plays out real rentals.
// Run: npm test
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = p => fileURLToPath(new URL(p, import.meta.url));
const db = new PGlite();
process.on('unhandledRejection', e => { console.log('ERROR:', e.message, e.where || '', e.position ? 'pos ' + e.position : ''); if (e.query && e.position) console.log('near:', e.query.slice(Math.max(0, e.position - 200), +e.position + 80)); process.exit(2); });
const ids = JSON.parse(readFileSync(here('./seed-ids.json'), 'utf8'));
const L = k => ids.listings[k], P = k => ids.people[k];
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m); } };
// --- Supabase stand-ins: roles, auth, storage, realtime publication
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon, public;
create schema storage; create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text, owner uuid);
create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
alter table storage.objects enable row level security;
create publication supabase_realtime;
grant usage on schema public to authenticated, anon;
alter default privileges in schema public grant all on tables to authenticated, anon, service_role;
alter default privileges in schema public grant all on sequences to authenticated, anon, service_role;
alter default privileges in schema public grant execute on functions to authenticated, anon, service_role;
`);
await db.exec(readFileSync(here('../schema.sql'), 'utf8'));
await db.exec(readFileSync(here('../seed.sql'), 'utf8'));
console.log('schema + seed loaded');
// run twice to check it is re-runnable
await db.exec(readFileSync(here('../schema.sql'), 'utf8'));
await db.exec(readFileSync(here('../seed.sql'), 'utf8'));
console.log('re-run ok');
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'priya@test.in', '{"name":"Asha K"}'), ($2, 'ravi@test.in', '{}'), ('33333333-3333-4333-8333-333333333333', 'new@test.in', '{}')`, [A, B]);
const r = await db.query('select id, name from public.profiles where id in ($1,$2) order by name', [A, B]);
ok(r.rows.length === 2 && r.rows[0].name === 'Asha K' && r.rows[1].name === 'ravi', 'sign-up creates profiles: ' + r.rows.map(x => x.name).join(', '));

async function as(uid, sql, params = []) {
  await db.exec('begin');
  try {
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid]);
    await db.exec('set local role authenticated');
    const res = await db.query(sql, params);
    await db.exec('commit'); return res;
  } catch (e) { await db.exec('rollback'); throw e; }
}
async function err(uid, sql, params = []) { try { await as(uid, sql, params); return null; } catch (e) { return e.message; } }
const act = (uid, id, a, p = {}) => as(uid, 'select public.booking_action($1, $2, $3::jsonb)', [id, a, JSON.stringify(p)]);
const bk = async (uid, id) => (await as(uid, 'select * from public.bookings where id = $1', [id])).rows[0];
const tomorrow = (await db.query(`select (public.today_ist() + 1)::text d`)).rows[0].d;

console.log('\n1. Listings, estimates and verification');
const cnt = (await as(A, `select count(*)::int n from public.listings where city = 'Bengaluru'`)).rows[0].n;
ok(cnt === 32, 'Bengaluru listings visible: ' + cnt);
const drill = (await as(A, 'select value, est, value_src, mrp, buy_year from public.listings where id = $1', [L('b04')])).rows[0];
ok(drill.value === drill.est && drill.value_src === 'est', `drill value set from estimate: ₹${drill.value} (new ₹${drill.mrp}, bought ${drill.buy_year})`);
ok(/verify/i.test(await err(A, 'select public.create_booking($1, $2::date, 2)', [L('b04'), tomorrow]) || ''), 'unverified user cannot book');
ok(/10-digit/.test(await err(A, `select public.simulate_verify('12345', 'Indiranagar', 'CMH Road')`) || ''), 'bad phone rejected');
await as(A, `select public.simulate_verify('9876543210', 'Indiranagar', 'CMH Road')`);
const me = (await as(A, 'select public.my_profile() p')).rows[0].p;
ok(me.phone_verified && me.aadhaar_verified && me.tier === 1 && me.phone_mask.endsWith('3210'), 'verified, Level ' + me.tier);
await as(B, `select public.simulate_verify('9123456780', 'Koramangala', '')`);

console.log('\n2. Rental with a late return');
const b1 = (await as(A, 'select public.create_booking($1, $2::date, 2) id', [L('b04'), tomorrow])).rows[0].id;
let b = await bk(A, b1);
ok(b.status === 'requested' && b.deposit === drill.value && b.pay === b.rent + b.fee && b.rent === 300, `requested: pay ₹${b.pay}, deposit ₹${b.deposit} (100% at Level 1)`);
ok((await as(A, 'select public.handover_code($1) c', [b1])).rows[0].c === null, 'code hidden before condition is confirmed');
ok(/owner/i.test(await err(A, 'select public.booking_action($1, $2)', [b1, 'accept']) || ''), 'borrower cannot accept own request');
await act(A, b1, 'demo_step'); b = await bk(A, b1);
ok(b.status === 'approved', 'sample owner accepted');
await act(A, b1, 'confirm_condition', { ok: true });
const code = (await as(A, 'select public.handover_code($1) c', [b1])).rows[0].c;
ok(/^\d{4}$/.test(code), 'code shown after confirming condition');
await act(A, b1, 'demo_pickup'); await act(A, b1, 'test_late', { days: 2 });
b = await bk(A, b1); ok(b.status === 'active', 'active, now 2 days late');
await act(A, b1, 'return'); await act(A, b1, 'demo_step'); b = await bk(A, b1);
ok(b.status === 'closed' && b.late === 2 && b.settle_late_fee === 300 && b.settle_taken === 300 && b.settle_released === b.deposit - 300 && b.hold_status === 'partial', `settled: late fee ₹${b.settle_late_fee}, released ₹${b.settle_released}`);
await act(A, b1, 'rate', { stars: 5, text: 'Great drill' });
ok(/already/.test(await err(A, 'select public.booking_action($1, $2, $3::jsonb)', [b1, 'rate', '{"stars":4}']) || ''), 'cannot rate twice');

console.log('\n3. Damage claim, dispute, split decision');
const b2 = (await as(A, 'select public.create_booking($1, $2::date, 1) id', [L('b05'), tomorrow])).rows[0].id;
await act(A, b2, 'demo_step'); await act(A, b2, 'confirm_condition'); await act(A, b2, 'demo_pickup');
await act(A, b2, 'test_return_damage'); await act(A, b2, 'demo_step'); b = await bk(A, b2);
ok(b.status === 'claim' && b.claim_amount > 0 && b.claim_amount <= b.value, `claim ₹${b.claim_amount}: ${b.claim_note}`);
await act(A, b2, 'dispute', { text: 'It was already bent at pickup.' });
await act(A, b2, 'test_decide', { v: 'split' }); b = await bk(A, b2);
ok(b.status === 'closed' && b.settle_damage === Math.round(b.claim_amount / 2) && b.settle_released === b.deposit - b.settle_taken, `split: ₹${b.settle_damage} taken, ₹${b.settle_released} released`);

console.log('\n4. Trust levels and limits');
ok(/higher trust level/.test(await err(A, 'select public.create_booking($1, $2::date, 1)', [L('b01'), tomorrow]) || ''), 'Sony camera locked at Level 1');
await as(A, 'select public.set_test_level(3)');
ok(/UPI blocks go up to/.test(await err(A, `select public.create_booking($1, $2::date, 1, 'upi')`, [L('b01'), tomorrow]) || 'none'), 'UPI block over ₹10,000 refused');
const sony = (await as(A, `select public.create_booking($1, $2::date, 1, 'card') id`, [L('b01'), tomorrow])).rows[0].id;
b = await bk(A, sony);
ok(b.deposit === Math.min(b.value, Math.max(500, Math.round(b.value * 0.25 / 100) * 100)), `Level 3 deposit ₹${b.deposit} of value ₹${b.value}`);
ok(/Return something first/.test(await err(A, `select public.create_booking($1, $2::date, 1, 'card')`, [L('b01'), tomorrow]) || 'none'), 'total value out capped by level');
await act(A, sony, 'cancel'); await as(A, 'select public.set_test_level(0)');

console.log('\n5. Asking for a lower deposit');
ok(/Ask for between/.test(await err(A, 'select public.create_booking($1, $2::date, 1, $3, $4, 100)', [L('b08'), tomorrow, 'upi', 'gpay']) || ''), 'too-low ask refused');
const full = (await as(A, 'select public.deposit_quote($1) q', [L('b08')])).rows[0].q.deposit;
const b3 = (await as(A, 'select public.create_booking($1, $2::date, 1, $3, $4, $5) id', [L('b08'), tomorrow, 'upi', 'gpay', Math.ceil(full * 0.55)])).rows[0].id;
await act(A, b3, 'demo_step'); b = await bk(A, b3);
ok(b.status === 'declined' && b.hold_status === 'released', `ask at 55% of ₹${full} declined by sample owner`);
const b4 = (await as(A, 'select public.create_booking($1, $2::date, 1, $3, $4, $5) id', [L('b08'), tomorrow, 'upi', 'gpay', Math.ceil(full * 0.8)])).rows[0].id;
await act(A, b4, 'demo_step'); b = await bk(A, b4);
ok(b.status === 'approved' && b.deposit_ask, 'ask at 80% accepted');

console.log('\n6. Lending: value rules');
ok(/Verify your phone/.test(await err('33333333-3333-4333-8333-333333333333', `insert into public.listings (owner_id, title, cat, mrp, buy_year, day, city, area) values ($1, 'Test drill', 'tools', 6000, 2024, 100, 'Bengaluru', 'HSR Layout')`, ['33333333-3333-4333-8333-333333333333']) || ''), 'unverified user cannot lend');
const ins = `insert into public.listings (owner_id, title, cat, mrp, buy_year, value, value_src, proof_files, day, city, area) values ($1, 'Bosch cordless drill', 'tools', 6000, 2024, $2, $3, $4, 160, 'Bengaluru', 'Koramangala') returning id, value, est, value_src`;
ok(/more than the price new/.test(await err(B, ins, [B, 8000, 'adj', 0]) || ''), 'value above price new refused');
ok(/well above the estimate/.test(await err(B, ins, [B, 5000, 'adj', 0]) || ''), 'value 30% above estimate needs proof or open label');
ok(/well above/.test(await err(B, ins, [B, 5000, 'proof', 0]) || ''), 'proof needs files');
const mine = (await as(B, ins, [B, 5000, 'owner', 0])).rows[0];
ok(mine.value === 5000 && mine.value_src === 'owner', `listed openly as owner's value ₹${mine.value} (estimate ₹${mine.est})`);
const adj = (await as(B, ins, [B, 4000, 'est', 0])).rows[0];
ok(adj.value_src === 'adj', 'small adjustment marked adj');
ok(/denied|permission/.test(await err(B, 'update public.listings set rating = 5 where id = $1', [mine.id]) || ''), 'owner cannot fake ratings');
ok(/row-level|violates/.test(await err(A, ins, [B, 4000, 'est', 0]) || ''), 'cannot list as someone else');

console.log('\n7. Owner side with a sample borrower, not returned');
const ankit = P('demo-ankit');
const b5 = (await as(B, 'select public.create_booking($1, $2::date, 2, $3, $4, null, $5) id', [mine.id, tomorrow, 'upi', 'phonepe', ankit])).rows[0].id;
await act(B, b5, 'accept');
const acode = (await as(B, 'select public.handover_code($1) c', [b5])).rows[0].c;
ok(/^\d{4}$/.test(acode), 'owner can see sample borrower code (test mode)');
await act(B, b5, 'add_photos', { n: 3 });
ok(/doesn't match/.test(await err(B, 'select public.booking_action($1, $2, $3::jsonb)', [b5, 'start', '{"code":"0000"}']) || ''), 'wrong code refused');
await act(B, b5, 'start', { code: acode });
ok(/3 days/.test(await err(B, 'select public.booking_action($1, $2)', [b5, 'report_lost']) || ''), 'cannot report lost before 3 days late');
await act(B, b5, 'test_late', { days: 4 }); await act(B, b5, 'report_lost'); b = await bk(B, b5);
ok(b.status === 'lost' && b.settle_taken === b.deposit && b.settle_uncovered === b.value + b.late * b.late_day - b.deposit && b.hold_status === 'captured', `lost: ₹${b.settle_taken} taken, ₹${b.settle_uncovered} uncovered`);

console.log('\n8. Owner side: damage, borrower disputes, Maango decides');
const b6 = (await as(B, 'select public.create_booking($1, $2::date, 2, $3, $4, null, $5) id', [mine.id, tomorrow, 'upi', 'phonepe', ankit])).rows[0].id;
await act(B, b6, 'accept'); const c6 = (await as(B, 'select public.handover_code($1) c', [b6])).rows[0].c;
await act(B, b6, 'start', { code: c6 }); await act(B, b6, 'cancel_hold'); b = await bk(B, b6);
ok(b.hold_status === 'cancelled', 'sample borrower cancelled block'); await act(B, b6, 'reapprove_hold');
await act(B, b6, 'test_borrower_return');
await act(B, b6, 'claim', { amount: 99999, note: 'Chuck is cracked, quote attached', photos: 2 }); b = await bk(B, b6);
ok(b.status === 'claim' && b.claim_amount === b.value, 'claim capped at agreed value ₹' + b.claim_amount);
await act(B, b6, 'test_borrower_dispute'); await act(B, b6, 'test_decide', { v: 'pay' }); b = await bk(B, b6);
ok(b.status === 'closed' && b.settle_taken === Math.min(b.deposit, b.value), 'decided: borrower pays ₹' + b.settle_taken);

console.log('\n9. Privacy and security rules');
ok((await as(A, 'select count(*)::int n from public.bookings where id = $1', [b5])).rows[0].n === 0, "A can't see B's bookings");
ok(/denied|permission/.test(await err(A, `update public.bookings set status = 'closed' where id = $1`, [b1]) || ''), "can't change a booking directly");
ok(/denied|permission/.test(await err(A, 'select otp from public.booking_secrets') || ''), "can't read handover codes table");
ok(/denied|permission/.test(await err(A, 'select phone_mask from public.profiles') || ''), "can't read others' phone or Aadhaar digits");
ok(/denied|permission/.test(await err(A, 'update public.profiles set phone_verified = true where id = $1', [A]) || ''), "can't self-verify without the flow");
ok(/This isn't your booking/.test(await err(A, 'select public.booking_action($1, $2)', [b5, 'accept']) || ''), "can't act on others' bookings");
ok(/row-level|violates/.test(await err(A, 'insert into public.messages (booking_id, sender_id, body) values ($1, $2, $3)', [b5, A, 'hi']) || ''), "can't message into others' bookings");
await as(A, 'insert into public.messages (booking_id, sender_id, body) values ($1, $2, $3)', [b4, A, 'Coming at 7']);
await act(A, b4, 'demo_reply');
const ms = (await as(A, 'select sender_id, body from public.messages where booking_id = $1 order by id', [b4])).rows;
ok(ms.length >= 4 && ms[ms.length - 1].sender_id !== A, 'messages and sample reply work: ' + ms[ms.length - 1].body);
ok(/denied|permission/.test(await err(A, 'select public._settle($1, 0, false)', [b1]) || ''), 'internal functions blocked');
const profs = (await as(A, `select name, phone_verified from public.profiles where is_demo limit 2`)).rows;
ok(profs.length === 2, 'public profile columns readable');
await as(A, `insert into public.wanted (by_id, text, cat, city, area) values ($1, 'Tabla for Saturday', 'music', 'Bengaluru', 'Indiranagar')`, [A]);
const offs = (await as(B, `select count(*)::int n from public.wanted_offers`)).rows[0].n;
ok(offs === 1, 'wanted + offers readable');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
