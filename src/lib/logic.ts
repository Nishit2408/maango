// Business rules shown in the app. The database (supabase/schema.sql) enforces
// the same rules, so a changed app can't get around them.
import type { ComponentProps } from 'react';
import type Ionicons from '@expo/vector-icons/Ionicons';

type IconName = ComponentProps<typeof Ionicons>['name'];
export type Cat = { k: string; l: string; tint: string; icon: IconName };

export const CATS: Cat[] = [
  { k: 'camera', l: 'Cameras & drones', tint: '#ffe08a', icon: 'camera-outline' },
  { k: 'tools', l: 'Tools & DIY', tint: '#ffcda6', icon: 'hammer-outline' },
  { k: 'camping', l: 'Trek & camping', tint: '#cde8bd', icon: 'bonfire-outline' },
  { k: 'gaming', l: 'Gaming & VR', tint: '#d3d6ff', icon: 'game-controller-outline' },
  { k: 'party', l: 'Party & events', tint: '#ffc8db', icon: 'balloon-outline' },
  { k: 'kitchen', l: 'Big-batch kitchen', tint: '#ffd9b0', icon: 'restaurant-outline' },
  { k: 'ethnic', l: 'Wedding wear', tint: '#f2c2da', icon: 'shirt-outline' },
  { k: 'electronics', l: 'Electronics', tint: '#c6e1f5', icon: 'tv-outline' },
  { k: 'kids', l: 'Kids & baby', tint: '#fff0a3', icon: 'happy-outline' },
  { k: 'fitness', l: 'Fitness & cycles', tint: '#c4ecdc', icon: 'bicycle-outline' },
  { k: 'music', l: 'Music', tint: '#e1d2ff', icon: 'musical-notes-outline' },
  { k: 'care', l: 'Home & care', tint: '#cfe8ec', icon: 'home-outline' },
  { k: 'travel', l: 'Travel', tint: '#eed9c2', icon: 'airplane-outline' },
  { k: 'other', l: 'Everything else', tint: '#e6e0d2', icon: 'cube-outline' },
];
export const catOf = (k: string) => CATS.find(c => c.k === k) ?? CATS[CATS.length - 1];

export const AREAS: Record<string, Record<string, [number, number]>> = {
  Bengaluru: { Indiranagar: [12.9719, 77.6412], Koramangala: [12.9352, 77.6245], 'HSR Layout': [12.9116, 77.6474], Whitefield: [12.9698, 77.75], Jayanagar: [12.925, 77.5938], 'JP Nagar': [12.9063, 77.5857], Malleshwaram: [13.0031, 77.5643], Bellandur: [12.926, 77.6762] },
  Mumbai: { 'Andheri West': [19.1364, 72.8296], 'Bandra West': [19.0596, 72.8295], Powai: [19.1176, 72.906], 'Thane West': [19.2183, 72.9781], Dadar: [19.0178, 72.8478] },
  'Delhi NCR': { Saket: [28.5245, 77.2066], Dwarka: [28.5921, 77.046], 'Gurugram Sec 56': [28.4231, 77.1067], 'Noida Sec 62': [28.627, 77.3727], 'Lajpat Nagar': [28.5677, 77.2433] },
  Pune: { Kothrud: [18.5074, 73.8077], Baner: [18.559, 73.7868], 'Viman Nagar': [18.5679, 73.9143] },
  Hyderabad: { Gachibowli: [17.4401, 78.3489], 'Banjara Hills': [17.4156, 78.4347], Kondapur: [17.47, 78.358] },
};
export const CITIES = Object.keys(AREAS);
export const CONDS = ['Like new', 'Good', 'Used, works well'] as const;

export const TIERS = [
  null,
  { n: 1, name: 'New', rate: 1, max: 10000, need: 0 },
  { n: 2, name: 'Trusted', rate: 0.5, max: 30000, need: 3 },
  { n: 3, name: 'Proven', rate: 0.25, max: 200000, need: 10 },
] as const;
export const tierOf = (n: number) => TIERS[Math.min(3, Math.max(1, n || 1))]!;
export const UPI_MAX = 10000;

const DEPR: Record<string, [number, number]> = {
  camera: [0.3, 0.2], electronics: [0.3, 0.2], gaming: [0.3, 0.2],
  tools: [0.25, 0.1], kitchen: [0.25, 0.1], party: [0.25, 0.1], camping: [0.25, 0.1],
  travel: [0.25, 0.1], care: [0.25, 0.1], music: [0.25, 0.1],
  fitness: [0.3, 0.15], kids: [0.3, 0.15], ethnic: [0.5, 0.3],
};
const COND_F: Record<string, number> = { 'Like new': 1, Good: 0.95, 'Used, works well': 0.85 };

export const roundV = (v: number) => (v >= 1000 ? Math.round(v / 100) * 100 : Math.round(v / 50) * 50);

/** Fair second-hand value: same formula as maango_estimate() in the database. */
export function estimate(cat: string, mrp: number, age: number, cond: string) {
  if (!mrp || mrp <= 0) return 0;
  const [a, b] = DEPR[cat] ?? [0.3, 0.15];
  const v = age < 1 ? mrp * (1 - a / 2) : mrp * (1 - a) * Math.pow(1 - b, age - 1);
  return roundV(Math.max(v * (COND_F[cond] ?? 0.95), mrp * 0.2));
}

export function depositFor(value: number, tier: number, trustDiscount = true) {
  const rate = trustDiscount ? tierOf(tier).rate : 1;
  return Math.min(value, Math.max(500, roundV(value * rate)));
}

export function quote(day: number, week: number, days: number, free: boolean) {
  if (free) return { rent: 0, fee: 0, pay: 0 };
  const rent = Math.min(days * day, Math.floor(days / 7) * week + (days % 7) * day);
  const fee = Math.max(19, Math.round(rent * 0.05));
  return { rent, fee, pay: rent + fee };
}

export function inr(n: number | null | undefined) {
  const v = Math.round(n ?? 0);
  const s = Math.abs(v).toString();
  const last = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${v < 0 ? '-' : ''}₹${rest ? rest + ',' + last : last}`;
}

/** Today's date in India as YYYY-MM-DD. */
export function todayIST() {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}
export function addDays(iso: string, n: number) {
  const d = new Date(iso.slice(0, 10) + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b.slice(0, 10) + 'T00:00:00Z') - Date.parse(a.slice(0, 10) + 'T00:00:00Z')) / 86400000);
}
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function fmtD(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso.slice(0, 10) + 'T00:00:00Z');
  return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
}
export function fmtTime(ts: string) {
  const d = new Date(new Date(ts).getTime() + 5.5 * 3600 * 1000);
  const h = d.getUTCHours(), m = d.getUTCMinutes();
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
export function ago(ts: string) {
  const s = (Date.now() - new Date(ts).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export function km(lat1?: number | null, lng1?: number | null, lat2?: number | null, lng2?: number | null) {
  if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return null;
  const R = 6371, r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r, dLng = (lng2 - lng1) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
export const fmtKm = (d: number | null) => (d == null ? '' : d < 1 ? `${Math.max(100, Math.round(d * 10) * 100)} m` : `${d < 10 ? d.toFixed(1) : Math.round(d)} km`);

export const VALUE_LABEL: Record<string, string> = {
  est: "Maango's estimate",
  adj: 'Adjusted by owner',
  proof: 'Backed by a bill',
  owner: "Owner's own value",
};

const STOP = new Set(['a', 'an', 'the', 'for', 'and', 'or', 'with', 'to', 'of', 'in', 'on', 'my', 'me', 'i', 'need', 'want', 'looking', 'rent', 'borrow', 'some', 'any', 'near']);
export function matches(text: string, q: string) {
  const words = q.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w));
  if (!words.length) return true;
  const t = text.toLowerCase();
  return words.every(w => t.includes(w) || (w.endsWith('s') && t.includes(w.slice(0, -1))));
}

export const STATUS_LABEL: Record<string, string> = {
  requested: 'Waiting for owner', approved: 'Accepted', active: 'With borrower', returning: 'Being checked',
  claim: 'Damage reported', review: 'Maango reviewing', closed: 'Done', lost: 'Not returned',
  declined: 'Declined', cancelled: 'Cancelled',
};
