# Maango: borrow instead of buying

A neighbour-to-neighbour rental app for India. Built with **Expo (React Native, SDK 58)** for iPhone and Android, and **Supabase** (Postgres, login, file storage, live updates) as the backend.

**To run it on your iPhone, follow [SETUP.md](SETUP.md).**

## What it does

- **Borrow:** search nearby items, pick dates, sign the rental agreement, pay the rent, and leave a deposit that's *blocked* in your bank (UPI one-time mandate), not paid.
- **Lend:** list an item with a photo. Maango estimates its second-hand value from the price new, age and condition. Owners can go up to 20% above the estimate; beyond that they need a bill photo or the listing openly shows "owner's own value" next to the estimate.
- **Handover:** the borrower confirms the condition, the owner takes photos and enters the borrower's 4-digit code to start the rental.
- **Return:** the owner releases the deposit, or reports damage with a repair quote and photos (never more than the agreed value). The borrower accepts or disputes; Maango decides from the evidence.
- **Not returned:** 3 days after the due date the owner can report it. The full deposit goes to the owner and they get an evidence pack (signed terms, verified identities, handover record) for a police complaint.
- **Trust levels:** Level 1 leaves 100% of the value as deposit (items up to ₹10,000), Level 2 50% (up to ₹30,000, after 3 clean returns), Level 3 25% (up to ₹2,00,000, after 10). UPI blocks go up to ₹10,000; above that a credit card hold is used.
- **Requests:** "Neighbours are looking for" posts, with offers.
- **Chat** per rental, with live updates.

Sample neighbours (in `seed.sql`) answer by themselves, so one person can test every path. Test tools on each rental fast-forward things that take days (late returns, damage, disputes, cancelled UPI blocks).

## What's real and what's simulated

| Part | In this version |
|---|---|
| Accounts, listings, bookings, chat, photos | **Real**, stored in your Supabase project |
| All money and deposit rules | **Real**, enforced inside the database (`booking_action`, `create_booking`), so a modified app can't skip them |
| Who can see what | **Real**, row-level security: people see only their own bookings, never others' phone numbers, Aadhaar digits or handover codes |
| Rent payment | Simulated by default. **Razorpay test mode** works if you deploy the two edge functions (SETUP step 9) |
| UPI deposit block | Simulated. Real blocks need a UPI one-time mandate (Razorpay or Cashfree), activated on a live merchant account |
| Phone OTP | Simulated. Real SMS in India needs a DLT-registered sender and template |
| Aadhaar check | Simulated. Real checks go through DigiLocker or a licensed KYC provider; the app should never store the full Aadhaar number |
| Maango's dispute decisions | Test buttons. A real version needs an admin screen for your team |

## Project map

```
src/app/                 Screens (each file is a screen, Expo Router)
  (tabs)/                Home, Search, Lend, Rentals, You
  item/[id].tsx          Item page, owner controls, "Ankit requests this" test
  checkout.tsx           Dates, price, deposit, agreement, UPI approval
  booking/[id].tsx       The rental: every step, deposit, claims, test tools
  chat/[id].tsx          Chat for one rental
  verify.tsx             Phone + Aadhaar + area (simulated)
  wanted.tsx             Requests from neighbours
src/components/          Shared UI, simulated UPI screen, Razorpay checkout
src/lib/                 Supabase client, data store, business rules (logic.ts)
supabase/schema.sql      Tables, security rules, booking state machine
supabase/seed.sql        Sample neighbours, items and requests
supabase/functions/      Razorpay order + payment check (Deno edge functions)
```

The value estimate, deposit and price rules live in two places that must match: `src/lib/logic.ts` (to show numbers instantly) and `supabase/schema.sql` (to enforce them).

## Before a real launch

1. Remove the test tools: the `demo_*` and `test_*` actions in `booking_action`, `set_test_level`, `simulate_verify`, and the sample neighbours.
2. Real phone OTP (Supabase phone login with an Indian SMS provider + DLT registration).
3. Aadhaar via DigiLocker or a licensed KYC partner; store only the last 4 digits.
4. Real UPI one-time mandates for deposits and live Razorpay keys; add Razorpay webhooks so payments are confirmed even if the app closes.
5. Move bills and damage photos to a **private** storage bucket (they're in a public bucket with unguessable names here).
6. An admin screen for disputes and not-returned reports.
7. Push notifications for requests, approvals and due dates.
8. Terms of service and privacy policy reviewed by a lawyer.
9. Build a real app with EAS (`npx eas-cli@latest build`) for the App Store and Play Store, instead of Expo Go.

## Commands

```
npm install            install
npx expo start         run (scan the QR with your iPhone camera)
npx expo start --tunnel  run when the phone can't reach the computer
npx tsc --noEmit       type check
npx expo lint          lint
```

## Hosting and automatic deploys

- **Backend:** Supabase project in Mumbai (`ap-south-1`, on AWS). Free plan; pauses after a week with no use.
- **Web app:** AWS S3 (private) + CloudFront, created from `infra/aws-web-hosting.yaml`. Costs about $0/month at small traffic. Optional budget email alert.
- **GitHub Actions** (`.github/workflows/deploy.yml`): every push runs the type check, lint and the backend rule tests (`npm test`). A push to `main` also builds the web app and uploads it to AWS. GitHub signs in to AWS with OIDC, so no AWS keys are stored anywhere.
- Deploy settings live in `deploy/config.json` (all public values: role ARN, bucket, distribution, Supabase URL and publishable key).
- On iPhone: open the site in Safari, tap Share > Add to Home Screen.
