# Run Maango on your iPhone

This guide gets the app running on your own iPhone, connected to your own backend.
No coding needed: you'll copy, paste and click. Set aside about 40 minutes the first time.

**What you need**

- A Mac or Windows computer
- Your iPhone, on the **same Wi-Fi** as the computer
- Free accounts at **supabase.com** (the backend) and **expo.dev** (runs the app on your phone)

---

## Step 1. Install Node.js on your computer

1. Go to **nodejs.org** and download the version marked **LTS**. Install it like any other program.
2. Open a terminal:
   - **Mac:** press Cmd + Space, type `Terminal`, press Enter.
   - **Windows:** press the Windows key, type `PowerShell`, press Enter.
3. Type this and press Enter:

   ```
   node -v
   ```

   You should see a version number like `v24.x.x`. If you get "command not found", restart the computer and try again.

## Step 2. Unzip the project and install its parts

1. Unzip `maango-app.zip` somewhere easy, like your Desktop.
2. In the terminal, go into the folder. Type `cd ` (with a space after it), drag the **maango-app** folder into the terminal window, then press Enter.
3. Install everything the app needs (takes 1 to 3 minutes):

   ```
   npm install
   ```

   Yellow "warn" lines are normal. Red "ERR!" lines are not; see Troubleshooting at the end.

## Step 3. Create your backend on Supabase

1. Go to **supabase.com**, sign up, and click **New project**.
2. Name it `maango`, make up a database password (save it somewhere), and pick the region **South Asia (Mumbai)**. Click **Create new project** and wait about 2 minutes.
3. In the left sidebar, open **SQL Editor**, then click **New query** (or the + button).
4. On your computer, open the file `maango-app/supabase/schema.sql` in a text editor (Mac: TextEdit, Windows: Notepad). Select all, copy, and paste it into the Supabase query box. Click **Run**.
   - If Supabase warns that the query has "destructive operations", click **Run this query**. That's expected: it only clears old copies of the rules.
   - You should see **Success. No rows returned**.
5. Click **New query** again. Do the same with `supabase/seed.sql`. This adds 25 sample neighbours and 54 sample items (most in Bengaluru) so the app isn't empty.

## Step 4. Let people sign in without email confirmation

While testing, you don't want to wait for confirmation emails.

1. In the left sidebar, open **Authentication**, then **Sign In / Providers**.
2. Open **Email**, turn **off** "Confirm email", and click **Save**.

## Step 5. Connect the app to your backend

1. In Supabase, click the **Connect** button at the top (or go to **Project Settings > API Keys**).
2. You need two values:
   - **Project URL**: looks like `https://abcdefghijkl.supabase.co`
   - **Publishable key**: starts with `sb_publishable_`. (If your project only shows an "anon" key, click **Create new API keys** first.)
3. In the terminal (still inside the maango-app folder), make your settings file:
   - **Mac:**
     ```
     cp .env.example .env
     open -e .env
     ```
   - **Windows:**
     ```
     copy .env.example .env
     notepad .env
     ```
4. Replace the two example values with yours, then save and close. It should look like this, with your own values:

   ```
   EXPO_PUBLIC_SUPABASE_URL=https://abcdefghijkl.supabase.co
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_AbCd...
   EXPO_PUBLIC_PAYMENTS=simulated
   ```

   The publishable key is safe to put in an app. **Never** put the secret key (`sb_secret_...`) in this file.

## Step 6. Set up Expo Go on your iPhone

1. On your iPhone, install **Expo Go** from the App Store (it's free).
2. On your computer, create a free account at **expo.dev/signup**.
3. In the terminal, log in with that account:

   ```
   npx expo login
   ```

   If it asks to install anything, type `y` and press Enter.
4. On the iPhone, open Expo Go, tap the **avatar icon** in the top-right corner, and log in with the **same** Expo account. Expo Go only opens projects when you're logged in on both sides.

## Step 7. Start the app

1. In the terminal:

   ```
   npx expo start --clear
   ```

   After a moment a big **QR code** appears in the terminal.
2. Open the iPhone **Camera** app and point it at the QR code. Tap the yellow **Open in Expo Go** banner.
3. The first load takes up to a minute. Then you'll see the Maango sign-in screen.

**Phone can't connect?** Office and college Wi-Fi often block it. Stop the server with Ctrl + C, then run:

```
npx expo start --tunnel --clear
```

Type `y` if it asks to install `@expo/ngrok`. Scan the new QR code.

Keep the terminal window open while you use the app. When you change something on the computer, the app on your phone updates by itself. To stop, press Ctrl + C.

## Step 8. Try it

**Borrow something (about 3 minutes)**

1. Tap **New here** and create an account with any email and a password (6+ characters).
2. Tap the yellow **Get verified** card. Enter any 10-digit mobile starting with 6 to 9. The test SMS code is shown on screen. Continue with DigiLocker (test), then pick your area.
3. Search for **drill** and open the **Bosch impact drill**. Tap **Choose dates**, tick the agreement, and tap **Pay … · block …**. Enter any 4 digits as your UPI PIN.
4. The sample owner accepts in a few seconds. Tap **Item matches the listing**, then **Meet Ramesh**. You now have the drill.
5. Under **Test tools**, tap **Make it 2 days late**, then **I've returned it**. Watch the late fee come out of the deposit and the rest get released. Rate the owner.

**Other things to try**

- On the booking screen: **Test: my bank balance is low** (checkout), **Return it damaged**, then **Dispute** and let "Maango" decide.
- **Lend tab:** list something of your own. Try typing a value far above the estimate to see the bill / "own value" rule. On your item, tap **Ankit requests this** to play the owner: accept, enter his code (shown in test mode), then use the test tools to have him return it, cancel his UPI block, or report damage.
- **You tab:** switch your trust level to see deposits drop from 100% to 50% to 25%.

**Two real people:** while `npx expo start` is running, press `w` in the terminal. The app opens in your computer's web browser. Sign up there with a second email and rent from each other. (Camera and photo pickers only work on the phone.)

## Step 9 (optional). Real test payments with Razorpay

By default, the rent payment is simulated. To try Razorpay's real checkout in test mode (no real money):

1. Sign up at **razorpay.com**. In the dashboard, switch to **Test Mode**, then go to **Account & Settings > API Keys** (under Website and app settings) and click **Generate Key**. You get a **Key ID** (starts with `rzp_test_`) and a **Key Secret**. Download or copy the secret right away: Razorpay shows it only once.
2. In Supabase, open **Edge Functions > Secrets** and add two secrets:
   - `RAZORPAY_KEY_ID` = your Key ID
   - `RAZORPAY_KEY_SECRET` = your Key Secret
3. In Supabase, open **Edge Functions**, click **Deploy a new function**, choose **Via Editor**. Name it exactly `razorpay-order`. Delete the example code, paste in everything from `supabase/functions/razorpay-order/index.ts`, and click **Deploy**.
4. Do the same with the name `razorpay-verify` and the file `supabase/functions/razorpay-verify/index.ts`.
5. For **each** of the two functions, open its details and turn **off** JWT verification ("Verify JWT with legacy secret"). The functions check who's signed in themselves; leaving this on can cause "Invalid JWT" errors with new projects.
6. In your `.env` file, change the last line to `EXPO_PUBLIC_PAYMENTS=razorpay`. Stop the server (Ctrl + C) and run `npx expo start --clear` again.
7. Book something. After the UPI deposit step, Razorpay opens. Pay with UPI ID `success@razorpay`, or a test card such as `4386 2894 0766 0153` with any future expiry date and any CVV.

The UPI deposit **block** stays simulated even with Razorpay on. Real blocks need a one-time UPI mandate, which Razorpay activates on a live account after review.

## Troubleshooting

| What you see | What to do |
|---|---|
| "Almost there" screen in the app | `.env` is missing or still has example values. Redo Step 5, then `npx expo start --clear`. |
| "The database isn't set up yet" | Run `schema.sql` in the Supabase SQL Editor (Step 3). |
| Home says "No items in your city" | Run `seed.sql` (Step 3). Or change your area to Bengaluru from the You tab. |
| "Confirm your email first" | Turn off "Confirm email" (Step 4), then sign up with a new email. |
| Expo Go asks you to log in | Log in on both sides with the same account (Step 6). |
| "Project is incompatible with this version of Expo Go" | Update Expo Go in the App Store. This project uses Expo SDK 58. |
| QR code opens but loading fails or times out | Use `npx expo start --tunnel --clear` (Step 7). Check the phone isn't on mobile data. |
| `npm install` shows red ERR! lines | Check Node is the LTS version (`node -v`), then delete the `node_modules` folder and run `npm install` again. |
| Razorpay says "function not found" or "Invalid JWT" | Check the function names are exactly `razorpay-order` and `razorpay-verify`, and that JWT verification is off (Step 9). |
| Something else | In the terminal, press `r` to reload the app. Look at the terminal for a red error message. |

## Starting fresh

To wipe all test rentals and start over, run this in the Supabase SQL Editor:

```sql
delete from public.bookings;
delete from public.wanted_offers where by_id not in (select id from public.profiles where is_demo);
delete from public.wanted where by_id not in (select id from public.profiles where is_demo);
```
