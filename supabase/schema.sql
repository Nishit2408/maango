-- =====================================================================
-- Maango backend for Supabase
-- Run this whole file once: Supabase dashboard > SQL Editor > New query
-- > paste > Run. It is safe to run again; it recreates the functions.
-- =====================================================================

-- gen_random_uuid() is built into Postgres, no extension needed.

-- ---------- small helpers ----------------------------------------------
create or replace function public.today_ist() returns date
language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create or replace function public.round_value(v numeric) returns int
language sql immutable as $$
  select case when v >= 1000 then (round(v / 100) * 100)::int else (round(v / 50) * 50)::int end
$$;

create or replace function public.inr(n int) returns text
language plpgsql immutable as $$
declare s text := abs(coalesce(n, 0))::text; rest text; grp text := '';
begin
  if length(s) <= 3 then return '₹' || case when n < 0 then '-' else '' end || s; end if;
  rest := left(s, length(s) - 3);
  while length(rest) > 2 loop
    grp := ',' || right(rest, 2) || grp;
    rest := left(rest, length(rest) - 2);
  end loop;
  return '₹' || case when n < 0 then '-' else '' end || rest || grp || ',' || right(s, 3);
end $$;

-- Second-hand value: first-year drop, then a yearly drop, by category,
-- adjusted for condition, never below 20% of the new price.
create or replace function public.maango_estimate(p_cat text, p_mrp int, p_age int, p_cond text) returns int
language plpgsql immutable as $$
declare a numeric; b numeric; v numeric; cf numeric;
begin
  if p_mrp is null or p_mrp <= 0 then return 0; end if;
  select x.a, x.b into a, b from (values
    ('camera', .30, .20), ('electronics', .30, .20), ('gaming', .30, .20),
    ('tools', .25, .10), ('kitchen', .25, .10), ('party', .25, .10), ('camping', .25, .10),
    ('travel', .25, .10), ('care', .25, .10), ('music', .25, .10),
    ('fitness', .30, .15), ('kids', .30, .15), ('ethnic', .50, .30)
  ) as x(c, a, b) where x.c = p_cat;
  if a is null then a := .30; b := .15; end if;
  if coalesce(p_age, 0) < 1 then v := p_mrp * (1 - a / 2);
  else v := p_mrp * (1 - a) * power(1 - b, p_age - 1); end if;
  cf := case p_cond when 'Like new' then 1 when 'Used, works well' then .85 else .95 end;
  return public.round_value(greatest(v * cf, p_mrp * 0.2));
end $$;

-- ---------- tables ------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key,
  name text not null default '',
  is_demo boolean not null default false,
  city text not null default 'Bengaluru',
  area text not null default 'Indiranagar',
  spot text not null default '',
  phone_verified boolean not null default false,
  phone_mask text not null default '',
  aadhaar_verified boolean not null default false,
  aadhaar_last4 text not null default '',
  since int not null default extract(year from now())::int,
  demo_rating numeric,
  demo_trips int,
  demo_reply int,
  color text not null default '#e8590c',
  test_level int not null default 0 check (test_level between 0 and 3),
  created_at timestamptz not null default now()
);

create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 80),
  cat text not null default 'other',
  descr text not null default '' check (char_length(descr) <= 400),
  cond text not null default 'Good' check (cond in ('Like new', 'Good', 'Used, works well')),
  mrp int not null check (mrp > 0),
  buy_year int not null,
  est int not null default 0,
  value int not null,
  value_src text not null default 'est' check (value_src in ('est', 'adj', 'proof', 'owner')),
  proof_files int not null default 0,
  trust_discount boolean not null default true,
  day int not null default 0 check (day >= 0),
  week int not null default 0 check (week >= 0),
  min_days int not null default 1 check (min_days between 1 and 30),
  free boolean not null default false,
  city text not null,
  area text not null,
  spot text not null default '',
  lat double precision,
  lng double precision,
  photo_path text,
  rating numeric not null default 0,
  reviews int not null default 0,
  status text not null default 'live' check (status in ('live', 'paused')),
  created_at timestamptz not null default now(),
  constraint value_positive check (value > 0),
  constraint value_cap check (value <= mrp)
);
create index if not exists listings_city_idx on public.listings (city, status);
create index if not exists listings_owner_idx on public.listings (owner_id);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings(id) on delete set null,
  title text not null,
  cat text not null,
  photo_path text,
  owner_id uuid not null references public.profiles(id),
  borrower_id uuid not null references public.profiles(id),
  city text,
  area text,
  start_date date not null,
  end_date date not null,
  days int not null,
  rent int not null,
  fee int not null,
  pay int not null,
  deposit int not null,
  deposit_full int not null,
  deposit_ask boolean not null default false,
  value int not null,
  value_src text not null default 'est',
  mrp int not null,
  free boolean not null default false,
  late_day int not null,
  status text not null default 'requested' check (status in ('requested', 'approved', 'active', 'returning', 'claim', 'review', 'closed', 'lost', 'declined', 'cancelled')),
  hold_method text not null default 'upi' check (hold_method in ('upi', 'card')),
  hold_app text not null default 'gpay',
  hold_status text not null default 'held' check (hold_status in ('held', 'cancelled', 'released', 'partial', 'captured')),
  hold_until date,
  pay_status text not null default 'simulated' check (pay_status in ('simulated', 'pending', 'paid', 'refunded')),
  pay_ref text,
  terms jsonb not null default '[]'::jsonb,
  checkin_photos int not null default 0,
  borrower_ok boolean not null default false,
  late int not null default 0,
  claim_amount int,
  claim_note text,
  claim_photos int,
  claim_at timestamptz,
  claim_status text,
  claim_dispute text,
  claim_decision text,
  settle_damage int,
  settle_late_fee int,
  settle_taken int,
  settle_released int,
  settle_uncovered int,
  review_b_stars int,
  review_b_text text,
  review_o_stars int,
  review_o_text text,
  test_damage boolean not null default false,
  log jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bookings_owner_idx on public.bookings (owner_id);
create index if not exists bookings_borrower_idx on public.bookings (borrower_id);

create table if not exists public.booking_secrets (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  otp text not null
);

create table if not exists public.messages (
  id bigserial primary key,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  sender_id uuid,
  body text not null check (char_length(body) between 1 and 600),
  created_at timestamptz not null default now()
);
create index if not exists messages_booking_idx on public.messages (booking_id, id);

create table if not exists public.wanted (
  id uuid primary key default gen_random_uuid(),
  by_id uuid not null references public.profiles(id) on delete cascade,
  text text not null check (char_length(text) between 4 and 140),
  cat text not null default 'other',
  need_by date,
  budget int not null default 0,
  city text not null,
  area text not null,
  lat double precision,
  lng double precision,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.wanted_offers (
  id bigserial primary key,
  wanted_id uuid not null references public.wanted(id) on delete cascade,
  by_id uuid not null references public.profiles(id) on delete cascade,
  note text not null check (char_length(note) between 3 and 300),
  created_at timestamptz not null default now()
);

-- ---------- new users get a profile -----------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(coalesce(new.email, ''), '@', 1), 'Neighbour'))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- listing value rules ------------------------------------------
create or replace function public.listings_before_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare yr int := extract(year from public.today_ist())::int;
begin
  if tg_op = 'INSERT' and not exists (select 1 from public.profiles p where p.id = new.owner_id and (p.is_demo or (p.phone_verified and p.aadhaar_verified))) then
    raise exception 'Verify your phone and Aadhaar before you lend.';
  end if;
  new.est := public.maango_estimate(new.cat, new.mrp, greatest(0, yr - new.buy_year), new.cond);
  if new.value is null or new.value <= 0 then new.value := new.est; end if;
  if new.value > new.mrp then
    raise exception 'The value can''t be more than the price new (%).', public.inr(new.mrp);
  end if;
  if new.value > round(new.est * 1.2) then
    if not ((new.value_src = 'proof' and new.proof_files > 0) or new.value_src = 'owner') then
      raise exception 'This value is well above the estimate. Add proof, or show it openly as your value.';
    end if;
  elsif new.value = new.est then new.value_src := 'est';
  else new.value_src := 'adj';
  end if;
  if new.free then new.day := 0; new.week := 0;
  elsif coalesce(new.day, 0) <= 0 then raise exception 'Set a price per day, or lend it free.';
  end if;
  if not new.free and coalesce(new.week, 0) <= 0 then new.week := new.day * 5; end if;
  if new.week > new.day * 7 then new.week := new.day * 7; end if;
  return new;
end $$;
drop trigger if exists listings_bw on public.listings;
create trigger listings_bw before insert or update of cat, mrp, buy_year, cond, value, value_src, proof_files, day, week, free
  on public.listings for each row execute function public.listings_before_write();

-- ---------- trust levels and deposits -----------------------------------
create or replace function public.tier_rate(t int) returns numeric
language sql immutable as $$ select (case t when 3 then 0.25 when 2 then 0.5 else 1 end)::numeric $$;
create or replace function public.tier_max(t int) returns int
language sql immutable as $$ select case t when 3 then 200000 when 2 then 30000 else 10000 end $$;

create or replace function public.clean_returns(uid uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from bookings
  where borrower_id = uid and status = 'closed' and coalesce(settle_taken, 0) = 0
$$;

create or replace function public.tier_of(uid uuid) returns int
language plpgsql stable security definer set search_path = public as $$
declare t int; c int;
begin
  select test_level into t from profiles where id = uid;
  if coalesce(t, 0) > 0 then return t; end if;
  c := clean_returns(uid);
  return case when c >= 10 then 3 when c >= 3 then 2 else 1 end;
end $$;

create or replace function public.value_out(uid uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(value), 0)::int from bookings
  where borrower_id = uid and status in ('requested', 'approved', 'active', 'returning', 'claim', 'review')
$$;

create or replace function public.deposit_for(p_listing uuid, uid uuid) returns int
language plpgsql stable security definer set search_path = public as $$
declare l listings; r numeric;
begin
  select * into l from listings where id = p_listing;
  if not found then return 0; end if;
  r := case when l.trust_discount then tier_rate(tier_of(uid)) else 1 end;
  return least(l.value, greatest(500, round_value(l.value * r)));
end $$;

-- ---------- booking internals ------------------------------------------
create or replace function public.late_days(b public.bookings) returns int
language sql stable as $$
  select case when b.status = 'active' then greatest(0, public.today_ist() - b.end_date) else b.late end
$$;

create or replace function public._need(ok boolean, msg text) returns void
language plpgsql as $$ begin if not coalesce(ok, false) then raise exception '%', msg; end if; end $$;

create or replace function public._msg(p_id uuid, p_sender uuid, p_body text) returns void
language sql security definer set search_path = public as $$
  insert into messages (booking_id, sender_id, body) values (p_id, p_sender, left(p_body, 600))
$$;

create or replace function public._go(p_id uuid, p_status text) returns void
language sql security definer set search_path = public as $$
  update bookings set status = p_status, updated_at = now(),
    log = log || jsonb_build_object(p_status, to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
  where id = p_id
$$;

-- Works out what comes out of the deposit and records it.
create or replace function public._settle(p_id uuid, p_damage int, p_lost boolean) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; lt int; lfee int; dmg int; want int; taken int;
begin
  select * into b from bookings where id = p_id;
  lt := late_days(b);
  lfee := lt * b.late_day;
  dmg := case when p_lost then b.value else least(coalesce(p_damage, 0), b.value) end;
  want := dmg + lfee;
  taken := least(b.deposit, want);
  update bookings set late = lt, settle_damage = dmg, settle_late_fee = lfee, settle_taken = taken,
    settle_released = b.deposit - taken, settle_uncovered = greatest(0, want - b.deposit),
    hold_status = case when taken >= b.deposit then 'captured' when taken > 0 then 'partial' else 'released' end
  where id = p_id;
end $$;

create or replace function public._first(uid uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(split_part(name, ' ', 1), ''), 'Neighbour') from profiles where id = uid
$$;

create or replace function public._terms(l public.listings, dep int, e date) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_array(
    format('Item: %s. Agreed value %s.', l.title, inr(l.value)),
    format('Return it to %s by evening on %s.', (select name from profiles where id = l.owner_id), to_char(e, 'Dy DD Mon')),
    format('A deposit of %s stays blocked in my bank until the owner confirms the return.', inr(dep)),
    format('Late return: %s for each extra day, taken from the deposit.', inr(case when l.free then 100 else l.day end)),
    format('Damage: I pay the repair quote from an authorised service centre, never more than %s. Normal wear, like light scratches, isn''t damage.', inr(l.value)),
    'We both confirm the condition at handover, and the owner takes photos.',
    'Not returned 3 days after the due date: the full deposit is taken, my account is closed, and the owner may file a police complaint.'
  )
$$;

-- ---------- public functions the app calls ------------------------------
create or replace function public.my_profile() returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(p) || jsonb_build_object('tier', tier_of(p.id), 'clean_returns', clean_returns(p.id), 'value_out', value_out(p.id))
  from profiles p where p.id = auth.uid()
$$;

create or replace function public.simulate_verify(p_phone text, p_area text, p_spot text) returns void
language plpgsql security definer set search_path = public as $$
declare digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  perform _need(auth.uid() is not null, 'Please sign in first.');
  perform _need(digits ~ '^[6-9][0-9]{9}$', 'Enter a 10-digit Indian mobile number.');
  update profiles set phone_verified = true, phone_mask = 'XXXXX X' || right(digits, 4),
    aadhaar_verified = true, aadhaar_last4 = lpad((floor(random() * 9000) + 1000)::int::text, 4, '0'),
    area = coalesce(nullif(p_area, ''), area), spot = left(coalesce(p_spot, ''), 60)
  where id = auth.uid();
end $$;

create or replace function public.set_test_level(p_level int) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _need(p_level between 0 and 3, 'Level must be 0 to 3.');
  update profiles set test_level = p_level where id = auth.uid();
end $$;

create or replace function public.deposit_quote(p_listing uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); l listings; t int;
begin
  select * into l from listings where id = p_listing;
  if not found then return null; end if;
  t := tier_of(me);
  return jsonb_build_object('tier', t, 'deposit', deposit_for(l.id, me), 'value', l.value,
    'locked', l.value > tier_max(t) or value_out(me) + l.value > tier_max(t),
    'over_level', l.value > tier_max(t), 'value_out', value_out(me), 'tier_max', tier_max(t));
end $$;

create or replace function public.create_booking(
  p_listing uuid, p_start date, p_days int,
  p_hold_method text default 'upi', p_app text default 'gpay',
  p_ask int default null, p_borrower uuid default null, p_pay_status text default 'simulated'
) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); l listings; bor uuid; bp profiles; t int; d int; full_dep int; dep int;
  rent int; fee int; e date; bid uuid;
begin
  perform _need(me is not null, 'Please sign in first.');
  select * into l from listings where id = p_listing;
  perform _need(found and l.status = 'live', 'This listing isn''t available any more.');
  if p_borrower is not null and p_borrower <> me then
    perform _need(l.owner_id = me, 'Only the owner can simulate a borrower.');
    perform _need(exists (select 1 from profiles where id = p_borrower and is_demo), 'Only sample borrowers can be simulated.');
    bor := p_borrower;
  else
    bor := me;
    perform _need(l.owner_id <> me, 'You can''t borrow your own item.');
  end if;
  select * into bp from profiles where id = bor;
  perform _need(bp.is_demo or (bp.phone_verified and bp.aadhaar_verified), 'Verify your phone and Aadhaar first.');
  d := greatest(coalesce(p_days, 1), l.min_days);
  perform _need(d <= 30, 'You can borrow for up to 30 days at a time.');
  perform _need(p_start is not null and p_start >= today_ist(), 'Pick a start date from today onwards.');
  t := tier_of(bor);
  perform _need(l.value <= tier_max(t), format('This item needs a higher trust level. You''re Level %s.', t));
  perform _need(value_out(bor) + l.value <= tier_max(t), format('Return something first. Level %s allows %s of items at a time.', t, inr(tier_max(t))));
  full_dep := deposit_for(l.id, bor);
  dep := full_dep;
  if p_ask is not null then
    perform _need(p_ask >= ceil(full_dep * 0.5) and p_ask < full_dep,
      format('Ask for between %s and %s.', inr(ceil(full_dep * 0.5)::int), inr(full_dep - 1)));
    dep := p_ask;
  end if;
  perform _need(p_hold_method in ('upi', 'card'), 'Unknown deposit method.');
  perform _need(not (p_hold_method = 'upi' and dep > 10000), 'UPI blocks go up to ₹10,000. Use a card hold for this one.');
  perform _need(p_pay_status in ('simulated', 'pending'), 'Unknown payment status.');
  if l.free then rent := 0; fee := 0;
  else
    rent := least(d * l.day, (d / 7) * l.week + (d % 7) * l.day);
    fee := greatest(19, round(rent * 0.05)::int);
  end if;
  e := p_start + (d - 1);
  insert into bookings (listing_id, title, cat, photo_path, owner_id, borrower_id, city, area, start_date, end_date, days,
    rent, fee, pay, deposit, deposit_full, deposit_ask, value, value_src, mrp, free, late_day, hold_method, hold_app,
    hold_until, pay_status, terms, log)
  values (l.id, l.title, l.cat, l.photo_path, l.owner_id, bor, l.city, l.area, p_start, e, d,
    rent, fee, rent + fee, dep, full_dep, dep < full_dep, l.value, l.value_src, l.mrp, l.free,
    case when l.free then 100 else l.day end, p_hold_method, left(coalesce(p_app, 'gpay'), 20),
    e + 3, p_pay_status, _terms(l, dep, e),
    jsonb_build_object('requested', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')))
  returning id into bid;
  insert into booking_secrets (booking_id, otp) values (bid, lpad((floor(random() * 9000) + 1000)::int::text, 4, '0'));
  perform _msg(bid, bor, format('Hi %s! I''d like to borrow this from %s to %s.%s', _first(l.owner_id),
    to_char(p_start, 'Dy DD Mon'), to_char(e, 'Dy DD Mon'),
    case when dep < full_dep then format(' Could you accept a %s deposit instead of %s?', inr(dep), inr(full_dep)) else '' end));
  return bid;
end $$;

-- Every change to a booking goes through here, so the rules can't be skipped.
create or replace function public.booking_action(p_id uuid, p_action text, p_payload jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); b bookings; own boolean; bor boolean; o_demo boolean; b_demo boolean;
  n int; amt int; txt text; code text; lt int; v text; o profiles;
  dmg_note text;
begin
  perform _need(me is not null, 'Please sign in first.');
  select * into b from bookings where id = p_id for update;
  perform _need(found, 'Booking not found.');
  own := b.owner_id = me; bor := b.borrower_id = me;
  perform _need(own or bor, 'This isn''t your booking.');
  select is_demo into o_demo from profiles where id = b.owner_id;
  select is_demo into b_demo from profiles where id = b.borrower_id;
  lt := late_days(b);

  case p_action
  when 'accept' then
    perform _need(own and b.status = 'requested', 'Only the owner can accept a new request.');
    perform _need(b.pay_status <> 'pending', 'Wait until the borrower''s payment goes through.');
    perform _go(p_id, 'approved');
    perform _msg(p_id, me, 'Accepted! See you at handover. Bring your code.');
  when 'decline' then
    perform _need(own and b.status = 'requested', 'Only the owner can decline a new request.');
    perform _go(p_id, 'declined');
    update bookings set hold_status = 'released', pay_status = case when pay_status = 'paid' then 'refunded' else pay_status end where id = p_id;
    perform _msg(p_id, me, 'Sorry, I can''t lend it those days.');
  when 'cancel' then
    perform _need(bor and b.status = 'requested', 'You can cancel only before the owner accepts.');
    perform _go(p_id, 'cancelled');
    update bookings set hold_status = 'released', pay_status = case when pay_status = 'paid' then 'refunded' else pay_status end where id = p_id;
    perform _msg(p_id, me, 'I''ve cancelled this request.');
  when 'confirm_condition' then
    perform _need(bor and b.status = 'approved', 'Confirm the condition at handover.');
    update bookings set borrower_ok = coalesce((p_payload ->> 'ok')::boolean, true), updated_at = now() where id = p_id;
  when 'add_photos' then
    perform _need(own and b.status in ('approved', 'active'), 'Add condition photos at handover.');
    n := least(greatest(coalesce((p_payload ->> 'n')::int, 0), 0), 20);
    update bookings set checkin_photos = checkin_photos + n, updated_at = now() where id = p_id;
  when 'start' then
    perform _need(own and b.status = 'approved', 'Only the owner starts the rental, at handover.');
    select otp into code from booking_secrets where booking_id = p_id;
    perform _need(coalesce(p_payload ->> 'code', '') = code, 'That code doesn''t match. Ask them to check their app.');
    update bookings set borrower_ok = borrower_ok or b_demo where id = p_id;
    perform _go(p_id, 'active');
    perform _msg(p_id, me, format('Handed over with %s condition photo(s). Enjoy!', b.checkin_photos));
  when 'return' then
    perform _need(bor and b.status = 'active', 'You can mark it returned while you have it.');
    update bookings set late = lt where id = p_id;
    perform _go(p_id, 'returning');
    perform _msg(p_id, me, 'I''ve returned it. Thanks!');
  when 'back' then
    perform _need(own and b.status = 'active', 'Only the owner can confirm it''s back.');
    update bookings set late = lt where id = p_id;
    perform _go(p_id, 'returning');
    perform _msg(p_id, me, 'It''s back with me. I''ll check it today.');
  when 'fine' then
    perform _need(own and b.status = 'returning', 'Only the owner can release the deposit after checking.');
    perform _settle(p_id, 0, false);
    perform _go(p_id, 'closed');
    perform _msg(p_id, me, case when b.late > 0 then format('All fine. %s late fee taken, the rest of your deposit released.', inr(b.late * b.late_day)) else 'All fine. Your deposit is released, thanks!' end);
  when 'claim' then
    perform _need(own and b.status = 'returning', 'Report damage while checking the returned item.');
    amt := coalesce((p_payload ->> 'amount')::int, 0);
    txt := trim(coalesce(p_payload ->> 'note', ''));
    perform _need(amt > 0, 'Enter the repair cost from the quote.');
    perform _need(char_length(txt) >= 5, 'Say what''s damaged, in a few words.');
    amt := least(amt, b.value);
    update bookings set claim_amount = amt, claim_note = left(txt, 300), claim_photos = coalesce((p_payload ->> 'photos')::int, 0),
      claim_at = now(), claim_status = 'pending' where id = p_id;
    perform _go(p_id, 'claim');
    perform _msg(p_id, me, format('I found damage: %s Repair cost %s.', left(txt, 200), inr(amt)));
  when 'accept_claim' then
    perform _need(bor and b.status = 'claim', 'There''s no claim to accept.');
    perform _settle(p_id, b.claim_amount, false);
    update bookings set claim_status = 'accepted' where id = p_id;
    perform _go(p_id, 'closed');
    perform _msg(p_id, me, format('I accept the claim. %s can be taken from my deposit.', inr(b.claim_amount)));
  when 'dispute' then
    perform _need(bor and b.status = 'claim', 'There''s no claim to dispute.');
    txt := trim(coalesce(p_payload ->> 'text', ''));
    perform _need(char_length(txt) >= 5, 'Say why you disagree.');
    update bookings set claim_dispute = left(txt, 300), claim_status = 'disputed' where id = p_id;
    perform _go(p_id, 'review');
    perform _msg(p_id, me, 'I''ve disputed the claim: ' || left(txt, 200));
  when 'report_lost' then
    perform _need(own and b.status = 'active', 'Only the owner can report it.');
    perform _need(lt >= 3, 'You can report it 3 days after the due date.');
    perform _settle(p_id, 0, true);
    perform _go(p_id, 'lost');
    perform _msg(p_id, me, 'I''ve reported this as not returned.');
  when 'cancel_hold' then
    perform _need((bor or (own and b_demo)) and b.status = 'active', 'Only the borrower can cancel their block.');
    update bookings set hold_status = 'cancelled', updated_at = now() where id = p_id;
    perform _msg(p_id, b.borrower_id, 'Cancelled my UPI deposit block from my UPI app.');
  when 'reapprove_hold' then
    perform _need((bor or (own and b_demo)) and b.status = 'active', 'Only the borrower can re-approve the block.');
    update bookings set hold_status = 'held', updated_at = now() where id = p_id;
    perform _msg(p_id, b.borrower_id, 'I''ve re-approved the deposit block.');
  when 'rate' then
    perform _need(b.status = 'closed', 'You can rate after the rental is settled.');
    n := coalesce((p_payload ->> 'stars')::int, 0);
    perform _need(n between 1 and 5, 'Pick 1 to 5 stars.');
    txt := left(trim(coalesce(p_payload ->> 'text', '')), 300);
    if bor then
      perform _need(b.review_b_stars is null, 'You''ve already rated this.');
      update bookings set review_b_stars = n, review_b_text = txt where id = p_id;
      update listings set rating = round(((rating * reviews) + n) / (reviews + 1), 1), reviews = reviews + 1 where id = b.listing_id;
    else
      perform _need(b.review_o_stars is null, 'You''ve already rated this.');
      update bookings set review_o_stars = n, review_o_text = txt where id = p_id;
    end if;

  -- ---- sample-neighbour behaviour, so one person can test both sides ----
  when 'demo_step' then
    if bor and o_demo then
      select * into o from profiles where id = b.owner_id;
      if b.status = 'requested' then
        if b.deposit_ask and b.deposit < b.deposit_full * 0.6 then
          perform _go(p_id, 'declined');
          update bookings set hold_status = 'released' where id = p_id;
          perform _msg(p_id, b.owner_id, format('Sorry, I need at least %s blocked for this one.', inr(round_value(b.deposit_full * 0.6))));
        else
          perform _go(p_id, 'approved');
          perform _msg(p_id, b.owner_id, format('%sI''m at %s, %s. Come by after 6 pm and show me your code.',
            case when b.deposit_ask then format('OK, %s works since you''re verified. ', inr(b.deposit)) else 'Hi! Yes, it''s free those days. ' end, o.spot, o.area));
        end if;
      elsif b.status = 'returning' then
        if b.test_damage then
          amt := least(b.value, greatest(300, round_value(b.value * 0.25)));
          dmg_note := case b.cat when 'camera' then 'Lens has a new scratch' when 'tools' then 'One part is cracked'
            when 'camping' then 'A pole is bent' when 'gaming' then 'One controller''s stick drifts now' when 'party' then 'Two chair legs are bent'
            when 'kitchen' then 'The handle is broken' when 'ethnic' then 'There''s a stain on the dupatta' when 'electronics' then 'The remote is missing'
            when 'kids' then 'The canopy is torn' when 'fitness' then 'The belt is torn' when 'music' then 'The neck is cracked'
            when 'care' then 'The hose is split' when 'travel' then 'A wheel snapped off' else 'It''s broken' end;
          update bookings set claim_amount = amt, claim_note = format('%s. The service centre quoted %s.', dmg_note, inr(amt)), claim_photos = 2,
            claim_at = now(), claim_status = 'pending' where id = p_id;
          perform _go(p_id, 'claim');
          perform _msg(p_id, b.owner_id, format('I checked it and found damage: %s. The service centre quoted %s.', dmg_note, inr(amt)));
        else
          perform _settle(p_id, 0, false);
          perform _go(p_id, 'closed');
          perform _msg(p_id, b.owner_id, case when b.late > 0 then format('Got it back fine. %s late fee taken, the rest released.', inr(b.late * b.late_day)) else 'Got it back in good shape. Deposit released, thank you!' end);
        end if;
      elsif b.status = 'active' and lt >= 3 and b.hold_status = 'held' then
        perform _settle(p_id, 0, true);
        perform _go(p_id, 'lost');
        perform _msg(p_id, b.owner_id, 'It''s 3 days past the due date and you haven''t replied. I''ve reported it as not returned.');
      end if;
    end if;
  when 'demo_reply' then
    if (bor and o_demo) or (own and b_demo) then
      if (select sender_id from messages where booking_id = p_id order by id desc limit 1) = me then
        perform _msg(p_id, case when bor then b.owner_id else b.borrower_id end,
          (array['Sure, that works for me.', 'Yes, it''s cleaned and ready.', 'No problem. Ring the bell when you''re here.', 'Perfect, see you then.'])[1 + floor(random() * 4)::int]);
      end if;
    end if;
  when 'demo_pickup' then
    perform _need(bor and o_demo and b.status = 'approved' and b.borrower_ok, 'Confirm the condition first.');
    update bookings set checkin_photos = greatest(checkin_photos, 3) where id = p_id;
    perform _go(p_id, 'active');
    perform _msg(p_id, b.owner_id, format('I took 3 condition photos and entered your code. It''s all yours till %s.', to_char(b.end_date, 'Dy DD Mon')));

  -- ---- test tools (prototype only; remove before launch) ----
  when 'test_late' then
    perform _need(b.status = 'active', 'Only an active rental can be late.');
    n := least(greatest(coalesce((p_payload ->> 'days')::int, 2), 1), 10);
    update bookings set end_date = today_ist() - n, start_date = today_ist() - n - (days - 1), updated_at = now() where id = p_id;
  when 'test_return_damage' then
    perform _need(bor and o_demo and b.status = 'active', 'Only for sample owners.');
    update bookings set late = lt, test_damage = true where id = p_id;
    perform _go(p_id, 'returning');
    perform _msg(p_id, me, 'I''ve returned it. Thanks!');
  when 'test_borrower_return' then
    perform _need(own and b_demo and b.status = 'active', 'Only for sample borrowers.');
    update bookings set late = lt where id = p_id;
    perform _go(p_id, 'returning');
    perform _msg(p_id, b.borrower_id, 'I''ve returned it. Thanks!');
  when 'test_borrower_accept' then
    perform _need(own and b_demo and b.status = 'claim', 'Only for sample borrowers.');
    perform _settle(p_id, b.claim_amount, false);
    update bookings set claim_status = 'accepted' where id = p_id;
    perform _go(p_id, 'closed');
    perform _msg(p_id, b.borrower_id, format('OK, I accept. Take %s from my deposit.', inr(b.claim_amount)));
  when 'test_borrower_dispute' then
    perform _need(own and b_demo and b.status = 'claim', 'Only for sample borrowers.');
    update bookings set claim_dispute = 'That mark was there when I picked it up. It shows in the handover photos.', claim_status = 'disputed' where id = p_id;
    perform _go(p_id, 'review');
    perform _msg(p_id, b.borrower_id, 'I disagree. That mark was there when I picked it up.');
  when 'test_decide' then
    perform _need(b.status = 'review', 'There''s nothing to decide.');
    v := coalesce(p_payload ->> 'v', 'none');
    amt := case v when 'pay' then b.claim_amount when 'split' then round(b.claim_amount / 2.0)::int else 0 end;
    txt := case v when 'pay' then format('the photos show new damage, so the borrower pays %s', inr(amt))
      when 'split' then format('the evidence is unclear, so the cost is split and the borrower pays %s', inr(amt))
      else 'the damage was there at pickup, so there''s no charge' end;
    perform _settle(p_id, amt, false);
    update bookings set claim_status = 'decided', claim_decision = txt where id = p_id;
    perform _go(p_id, 'closed');
    perform _msg(p_id, null, format('Maango''s decision: %s.', txt));
  else
    raise exception 'Unknown action %.', p_action;
  end case;
end $$;

-- The borrower sees their own handover code. In test mode the owner of a
-- sample borrower's booking can see it too.
create or replace function public.handover_code(p_id uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare b bookings; c text;
begin
  select * into b from bookings where id = p_id;
  if not found then return null; end if;
  if b.borrower_id = auth.uid() and b.borrower_ok then
    select otp into c from booking_secrets where booking_id = p_id; return c;
  end if;
  if b.owner_id = auth.uid() and exists (select 1 from profiles where id = b.borrower_id and is_demo) then
    select otp into c from booking_secrets where booking_id = p_id; return c;
  end if;
  return null;
end $$;

-- ---------- who can touch which table ------------------------------------
-- Spelled out so it works even if the project doesn't add default grants.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.listings, public.wanted to authenticated;
grant select, insert on public.messages, public.wanted_offers to authenticated;
grant select on public.bookings to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ---------- row level security ----------------------------------------
alter table public.profiles enable row level security;
alter table public.listings enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_secrets enable row level security;
alter table public.messages enable row level security;
alter table public.wanted enable row level security;
alter table public.wanted_offers enable row level security;

drop policy if exists "profiles readable" on public.profiles;
create policy "profiles readable" on public.profiles for select to authenticated using (true);
drop policy if exists "profiles self update" on public.profiles;
create policy "profiles self update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- Others see only public columns; private fields come from my_profile().
revoke select, update, insert, delete on public.profiles from anon, authenticated;
grant select (id, name, is_demo, city, area, spot, phone_verified, aadhaar_verified, since, demo_rating, demo_trips, demo_reply, color, created_at) on public.profiles to authenticated;
grant update (name, city, area, spot) on public.profiles to authenticated;

drop policy if exists "listings readable" on public.listings;
create policy "listings readable" on public.listings for select to authenticated using (status = 'live' or owner_id = auth.uid());
drop policy if exists "listings insert own" on public.listings;
create policy "listings insert own" on public.listings for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists "listings update own" on public.listings;
create policy "listings update own" on public.listings for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "listings delete own" on public.listings;
create policy "listings delete own" on public.listings for delete to authenticated using (owner_id = auth.uid());
revoke update on public.listings from authenticated;
grant update (title, cat, descr, cond, mrp, buy_year, value, value_src, proof_files, trust_discount, day, week, min_days, free, photo_path, status, spot) on public.listings to authenticated;

drop policy if exists "bookings for the two people" on public.bookings;
create policy "bookings for the two people" on public.bookings for select to authenticated using (auth.uid() in (owner_id, borrower_id));
revoke insert, update, delete on public.bookings from anon, authenticated;
revoke all on public.booking_secrets from anon, authenticated;

drop policy if exists "messages for the two people" on public.messages;
create policy "messages for the two people" on public.messages for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id and auth.uid() in (b.owner_id, b.borrower_id)));
drop policy if exists "messages send own" on public.messages;
create policy "messages send own" on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and exists (select 1 from public.bookings b where b.id = booking_id and auth.uid() in (b.owner_id, b.borrower_id) and b.status not in ('declined', 'cancelled', 'lost')));
revoke update, delete on public.messages from anon, authenticated;

drop policy if exists "wanted readable" on public.wanted;
create policy "wanted readable" on public.wanted for select to authenticated using (true);
drop policy if exists "wanted insert own" on public.wanted;
create policy "wanted insert own" on public.wanted for insert to authenticated with check (by_id = auth.uid());
drop policy if exists "wanted update own" on public.wanted;
create policy "wanted update own" on public.wanted for update to authenticated using (by_id = auth.uid()) with check (by_id = auth.uid());
drop policy if exists "wanted delete own" on public.wanted;
create policy "wanted delete own" on public.wanted for delete to authenticated using (by_id = auth.uid());

drop policy if exists "offers readable" on public.wanted_offers;
create policy "offers readable" on public.wanted_offers for select to authenticated using (true);
drop policy if exists "offers insert own" on public.wanted_offers;
create policy "offers insert own" on public.wanted_offers for insert to authenticated with check (by_id = auth.uid());

-- Only these functions can be called from the app.
revoke execute on all functions in schema public from public, anon;
grant execute on function public.my_profile(), public.simulate_verify(text, text, text), public.set_test_level(int),
  public.deposit_quote(uuid), public.create_booking(uuid, date, int, text, text, int, uuid, text),
  public.booking_action(uuid, text, jsonb), public.handover_code(uuid), public.maango_estimate(text, int, int, text),
  public.today_ist(), public.inr(int), public.round_value(numeric), public.tier_rate(int), public.tier_max(int)
  to authenticated;
revoke execute on function public._need(boolean, text), public._msg(uuid, uuid, text), public._go(uuid, text),
  public._settle(uuid, int, boolean), public.clean_returns(uuid), public.tier_of(uuid), public.value_out(uuid),
  public.deposit_for(uuid, uuid), public._first(uuid), public._terms(public.listings, int, date), public.handle_new_user()
  from authenticated;

-- ---------- live updates ------------------------------------------------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.bookings; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.messages; exception when duplicate_object then null; end;
  end if;
end $$;

-- ---------- photo storage ------------------------------------------------
insert into storage.buckets (id, name, public) values ('photos', 'photos', true) on conflict (id) do nothing;
drop policy if exists "photos upload own folder" on storage.objects;
create policy "photos upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "photos read" on storage.objects;
create policy "photos read" on storage.objects for select using (bucket_id = 'photos');
