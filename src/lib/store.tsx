import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import type { Booking, Listing, Me, Offer, Profile, Wanted } from './types';

type Store = {
  ready: boolean;
  session: Session | null;
  me: Me | null;
  people: Record<string, Profile>;
  listings: Listing[];
  bookings: Booking[];
  wanted: Wanted[];
  offers: Offer[];
  loading: boolean;
  error: string | null;
  refreshMe: () => Promise<void>;
  refreshListings: () => Promise<void>;
  refreshBookings: () => Promise<void>;
  refreshWanted: () => Promise<void>;
  refreshAll: () => Promise<void>;
  person: (id?: string | null) => Profile | undefined;
  /** Runs a booking action on the server, then reloads bookings. */
  act: (id: string, action: string, payload?: Record<string, unknown>) => Promise<void>;
};

const Ctx = createContext<Store | null>(null);
const PROFILE_COLS = 'id, name, is_demo, city, area, spot, phone_verified, aadhaar_verified, since, demo_rating, demo_trips, demo_reply, color';

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [people, setPeople] = useState<Record<string, Profile>>({});
  const [listings, setListings] = useState<Listing[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [wanted, setWanted] = useState<Wanted[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uid = session?.user.id;
  const city = me?.city;
  const peopleRef = useRef(people);
  useEffect(() => { peopleRef.current = people; }, [people]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); }).catch(() => setReady(true));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const loadPeople = useCallback(async (ids: (string | null | undefined)[]) => {
    const need = [...new Set(ids.filter((x): x is string => !!x && !peopleRef.current[x]))];
    if (!need.length) return;
    const { data } = await supabase.from('profiles').select(PROFILE_COLS).in('id', need);
    if (data) setPeople(p => { const n = { ...p }; for (const r of data as Profile[]) n[r.id] = r; return n; });
  }, []);

  const refreshMe = useCallback(async () => {
    if (!uid) { setMe(null); return; }
    const { data, error: e } = await supabase.rpc('my_profile');
    if (e) { setError(e.message); return; }
    if (data) {
      setMe(data as Me);
      setPeople(p => ({ ...p, [(data as Me).id]: data as Me }));
    }
  }, [uid]);

  const refreshListings = useCallback(async () => {
    if (!uid || !city) return;
    const { data, error: e } = await supabase.from('listings').select('*')
      .or(`city.eq.${JSON.stringify(city)},owner_id.eq.${uid}`).order('created_at', { ascending: false }).limit(300);
    if (e) { setError(e.message); return; }
    setListings((data ?? []) as Listing[]);
    await loadPeople((data ?? []).map(l => (l as Listing).owner_id));
  }, [uid, city, loadPeople]);

  const refreshBookings = useCallback(async () => {
    if (!uid) return;
    const { data, error: e } = await supabase.from('bookings').select('*').order('created_at', { ascending: false }).limit(200);
    if (e) { setError(e.message); return; }
    const rows = (data ?? []) as Booking[];
    setBookings(rows);
    await loadPeople(rows.flatMap(b => [b.owner_id, b.borrower_id]));
  }, [uid, loadPeople]);

  const refreshWanted = useCallback(async () => {
    if (!uid || !city) return;
    const { data } = await supabase.from('wanted').select('*').eq('city', city).order('created_at', { ascending: false }).limit(100);
    const rows = (data ?? []) as Wanted[];
    setWanted(rows);
    if (rows.length) {
      const { data: o } = await supabase.from('wanted_offers').select('*').in('wanted_id', rows.map(w => w.id)).order('id');
      setOffers((o ?? []) as Offer[]);
      await loadPeople([...rows.map(w => w.by_id), ...((o ?? []) as Offer[]).map(x => x.by_id)]);
    } else setOffers([]);
  }, [uid, city, loadPeople]);

  const refreshAll = useCallback(async () => {
    setLoading(true); setError(null);
    try { await Promise.all([refreshMe(), refreshListings(), refreshBookings(), refreshWanted()]); }
    finally { setLoading(false); }
  }, [refreshMe, refreshListings, refreshBookings, refreshWanted]);

  // Load my profile as soon as I'm signed in; the rest follows once the city is known.
  useEffect(() => {
    if (!uid) { setMe(null); setListings([]); setBookings([]); setWanted([]); setPeople({}); return; }
    refreshMe();
  }, [uid, refreshMe]);
  useEffect(() => { if (uid && city) { refreshListings(); refreshWanted(); } }, [uid, city, refreshListings, refreshWanted]);
  useEffect(() => { if (uid) refreshBookings(); }, [uid, refreshBookings]);

  // Live updates: the database only sends rows this user is allowed to see.
  useEffect(() => {
    if (!uid) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { clearTimeout(t); t = setTimeout(() => { refreshBookings(); refreshMe(); }, 300); };
    const ch = supabase.channel('my-bookings')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, soon)
      .subscribe();
    return () => { clearTimeout(t); supabase.removeChannel(ch); };
  }, [uid, refreshBookings, refreshMe]);

  const act = useCallback(async (id: string, action: string, payload: Record<string, unknown> = {}) => {
    const { error: e } = await supabase.rpc('booking_action', { p_id: id, p_action: action, p_payload: payload });
    if (e) throw new Error(e.message);
    await Promise.all([refreshBookings(), refreshMe()]);
  }, [refreshBookings, refreshMe]);

  const person = useCallback((id?: string | null) => (id ? people[id] : undefined), [people]);

  const value = useMemo<Store>(() => ({
    ready, session, me, people, listings, bookings, wanted, offers, loading, error,
    refreshMe, refreshListings, refreshBookings, refreshWanted, refreshAll, person, act,
  }), [ready, session, me, people, listings, bookings, wanted, offers, loading, error,
    refreshMe, refreshListings, refreshBookings, refreshWanted, refreshAll, person, act]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}

/** What needs this user's attention on a booking, if anything. */
export function todo(b: Booking, uid?: string) {
  const own = b.owner_id === uid;
  if (own) {
    if (b.status === 'requested' && b.pay_status !== 'pending') return 'Reply to request';
    if (b.status === 'approved') return 'Hand over';
    if (b.status === 'returning') return 'Check the item';
  } else {
    if (b.status === 'requested' && b.pay_status === 'pending') return 'Finish payment';
    if (b.status === 'approved' && !b.borrower_ok) return 'Confirm condition';
    if (b.status === 'claim') return 'Reply to claim';
    if (b.status === 'active' && b.end_date <= new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10)) return 'Return today';
  }
  if (b.status === 'closed' && (own ? b.review_o_stars == null : b.review_b_stars == null)) return 'Rate';
  return null;
}
