import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

/** False until the .env file has real values in it. */
export const configured = /^https?:\/\/[^\s]+$/.test(url) && !url.includes('YOUR-PROJECT') && key.length > 20 && !key.includes('xxxx');
export const paymentsMode: 'simulated' | 'razorpay' = process.env.EXPO_PUBLIC_PAYMENTS === 'razorpay' ? 'razorpay' : 'simulated';

export const supabase = createClient(configured ? url : 'https://placeholder.supabase.co', configured ? key : 'placeholder-key', {
  auth: {
    storage: Platform.OS === 'web' && typeof window === 'undefined' ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Keep the login fresh only while the app is open on screen.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', state => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

export function photoUrl(path?: string | null) {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  return supabase.storage.from('photos').getPublicUrl(path).data.publicUrl;
}

/** Uploads a picked photo to the user's own folder and returns its storage path. */
export async function uploadPhoto(uri: string, folder: string) {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error('Please sign in first.');
  let body: ArrayBuffer | Blob;
  let contentType: string;
  if (Platform.OS === 'web') {
    // Browsers give blob: or data: URLs, so read the type from the file itself.
    const blob = await (await fetch(uri)).blob();
    body = blob;
    contentType = blob.type || 'image/jpeg';
  } else {
    const ext = (uri.split('?')[0].split('.').pop() || 'jpg').toLowerCase();
    contentType = ext === 'png' ? 'image/png' : ext === 'heic' ? 'image/heic' : 'image/jpeg';
    body = await (await fetch(uri)).arrayBuffer();
  }
  const ext = contentType === 'image/png' ? 'png' : contentType === 'image/heic' ? 'heic' : contentType === 'image/webp' ? 'webp' : 'jpg';
  const path = `${auth.user.id}/${folder}/${Date.now()}-${Math.round(Math.random() * 1e6)}.${ext}`;
  const { error } = await supabase.storage.from('photos').upload(path, body, { contentType });
  if (error) throw new Error(error.message);
  return path;
}

/** Postgres errors come back with our own plain-English messages. */
export function niceError(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  if (/Invalid login credentials/i.test(m)) return 'That email and password don\'t match.';
  if (/User already registered/i.test(m)) return 'That email already has an account. Sign in instead.';
  if (/Password should be at least/i.test(m)) return 'Use a password with at least 6 characters.';
  if (/Email not confirmed/i.test(m)) return 'Confirm your email first, or turn off "Confirm email" in Supabase (see SETUP.md).';
  if (/Network request failed|Failed to fetch/i.test(m)) return 'Can\'t reach the server. Check your internet and the Supabase URL in .env.';
  if (/Could not find the function|schema cache/i.test(m)) return 'The database isn\'t set up yet. Run schema.sql in Supabase (SETUP.md step 3).';
  return m;
}
