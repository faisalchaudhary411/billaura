# Billaura staff accounts: one-time setup

Until both steps are done the app keeps working; the "Staff accounts" screen will say it is not set up yet.

1. **SQL.** Supabase → SQL Editor → run `supabase/staff.sql` (safe to re-run). It adds staff columns and the server-side permission checks.
2. **Edge Function.** Supabase → Edge Functions → *Create function* named `staff` → paste `functions/staff/index.ts` → Deploy. Keep "Verify JWT" ON. No secrets needed.
3. Open the app as the owner → Menu → **Staff Accounts** → *Add staff*.

How it works: each staff member signs in with their own email and password. Their permissions are stored on the server and checked by database triggers, so editing the app cannot give them more rights. Disabling a staff member blocks their reads and writes at once and bans the login.

What the server enforces for a staff login:
- **Writes:** every permission (sales, returns, payments, delete, items, parties, purchases, expenses, settings).
- **Reads:** a table is returned only if the role has a permission that needs it. A cashier does not receive expenses or purchases; a storekeeper does not receive invoices or expenses.
- **Prices:** without the "change price, discount & tax" permission a bill cannot carry a discount, cannot price a catalogue item below its price (or the customer's special price), and its total must add up.

Known limits:
- A cashier still receives all invoices and the item cost price, because billing needs them. Hiding costs completely would need a bigger redesign.
- A staff member without the discount permission can still type a one-off custom line (an item not in the catalogue) at any price; the server cannot judge a price it has no reference for.
- Tax rate changes are not checked, only that the total matches the bill's own tax figure.
