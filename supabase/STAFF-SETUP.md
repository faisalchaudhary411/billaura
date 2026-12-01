# Billaura staff accounts: one-time setup

Until both steps are done the app keeps working; the "Staff accounts" screen will say it is not set up yet.

1. **SQL.** Supabase → SQL Editor → run `supabase/staff.sql` (safe to re-run). It adds staff columns and the server-side permission checks.
2. **Edge Function.** Supabase → Edge Functions → *Create function* named `staff` → paste `functions/staff/index.ts` → Deploy. Keep "Verify JWT" ON. No secrets needed.
3. Open the app as the owner → Menu → **Staff Accounts** → *Add staff*.

How it works: each staff member signs in with their own email and password. Their permissions are stored on the server and checked by database triggers, so editing the app cannot give them more rights. Disabling a staff member blocks their reads and writes at once and bans the login.

Limits: staff can still read the shop's data that their phone syncs (screens are hidden in the app, but the data reaches the phone). Writes are fully enforced. The "change price/discount" permission is enforced in the app only.
