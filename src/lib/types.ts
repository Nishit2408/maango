export type Profile = {
  id: string; name: string; is_demo: boolean; city: string; area: string; spot: string;
  phone_verified: boolean; aadhaar_verified: boolean; since: number;
  demo_rating: number | null; demo_trips: number | null; demo_reply: number | null; color: string;
};
export type Me = Profile & {
  phone_mask: string; aadhaar_last4: string; test_level: number;
  tier: number; clean_returns: number; value_out: number;
};
export type ValueSrc = 'est' | 'adj' | 'proof' | 'owner';
export type Listing = {
  id: string; owner_id: string; title: string; cat: string; descr: string; cond: string;
  mrp: number; buy_year: number; est: number; value: number; value_src: ValueSrc; proof_files: number;
  trust_discount: boolean; day: number; week: number; min_days: number; free: boolean;
  city: string; area: string; spot: string; lat: number | null; lng: number | null;
  photo_path: string | null; rating: number; reviews: number; status: 'live' | 'paused'; created_at: string;
};
export type Status = 'requested' | 'approved' | 'active' | 'returning' | 'claim' | 'review' | 'closed' | 'lost' | 'declined' | 'cancelled';
export type Booking = {
  id: string; listing_id: string | null; title: string; cat: string; photo_path: string | null;
  owner_id: string; borrower_id: string; city: string; area: string;
  start_date: string; end_date: string; days: number; rent: number; fee: number; pay: number;
  deposit: number; deposit_full: number; deposit_ask: boolean; value: number; value_src: ValueSrc; mrp: number;
  free: boolean; late_day: number; status: Status;
  hold_method: 'upi' | 'card'; hold_app: string; hold_status: 'held' | 'cancelled' | 'released' | 'partial' | 'captured';
  hold_until: string; pay_status: 'simulated' | 'pending' | 'paid' | 'refunded'; pay_ref: string | null;
  terms: string[]; checkin_photos: number; borrower_ok: boolean; late: number;
  claim_amount: number | null; claim_note: string | null; claim_photos: number | null; claim_status: string | null;
  claim_dispute: string | null; claim_decision: string | null;
  settle_damage: number | null; settle_late_fee: number | null; settle_taken: number | null;
  settle_released: number | null; settle_uncovered: number | null;
  review_b_stars: number | null; review_b_text: string | null; review_o_stars: number | null; review_o_text: string | null;
  test_damage: boolean; log: Record<string, string>; created_at: string; updated_at: string;
};
export type Message = { id: number; booking_id: string; sender_id: string | null; body: string; created_at: string };
export type Wanted = {
  id: string; by_id: string; text: string; cat: string; need_by: string | null; budget: number;
  city: string; area: string; lat: number | null; lng: number | null; status: 'open' | 'closed'; created_at: string;
};
export type Offer = { id: number; wanted_id: string; by_id: string; note: string; created_at: string };
export type DepositQuote = {
  tier: number; deposit: number; value: number; locked: boolean; over_level: boolean; value_out: number; tier_max: number;
};
