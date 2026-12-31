# Several companies under one cloud account

1. Supabase -> SQL Editor -> run `supabase/companies.sql` (once).
2. Update the app to the version that contains this file. Open each company once while online.

What you get: every company keeps its own items, parties, invoices, stock and business profile. They all
sync to the same cloud account without mixing. A second phone signed in to the same account sees the
company list under More -> Companies; tap one to open its books.

Before step 1 only the original company syncs. Extra companies stay on the phone (still in backups).

Already mixed up by an earlier version? After running the SQL, open the extra company once while
online (it takes its own records back), then open the original company again (it lets go of them).
Then retype the original company's business name in Business Profile if it was changed.
