-- Billaura: real staff accounts  (run once in Supabase -> SQL Editor; safe to re-run)
-- Needs the main schema.sql and license.sql to have been run first.
--
-- Idea: every staff member signs in with their OWN login. Their permissions live on the server
-- (profiles.staff_perms) and are enforced by database triggers, so editing the app cannot grant more rights.
-- Staff rows are created only by the "staff" Edge Function (service role), never by the staff themselves.

-- 1) Staff columns on profiles (owner rows keep staff_role = null)
alter table public.profiles add column if not exists staff_role  text;
alter table public.profiles add column if not exists staff_perms text[] not null default '{}';
alter table public.profiles add column if not exists disabled    boolean not null default false;

-- Customers also keep their special prices + credit limit, so they follow the shop to every device
alter table public.customers add column if not exists meta jsonb not null default '{}'::jsonb;

-- 2) Helpers
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select staff_role is not null from public.profiles where id = auth.uid()), false);
$$;
create or replace function public.staff_disabled()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select staff_role is not null and disabled from public.profiles where id = auth.uid()), false);
$$;

-- 3) Nobody can edit their own shop link / staff columns (only the service role or a platform admin)
create or replace function public.guard_profile_columns()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_platform_admin() then return new; end if;
  if tg_op = 'INSERT' then
    if new.staff_role is not null or coalesce(new.disabled, false) or coalesce(array_length(new.staff_perms, 1), 0) > 0 then
      raise exception 'STAFF_DENIED: not allowed' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.staff_role is distinct from old.staff_role
     or new.staff_perms is distinct from old.staff_perms
     or new.disabled is distinct from old.disabled
     or new.shop_id is distinct from old.shop_id
     or to_jsonb(new) -> 'role' is distinct from to_jsonb(old) -> 'role' then
    raise exception 'STAFF_DENIED: not allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_guard_profile_columns on public.profiles;
create trigger trg_guard_profile_columns before insert or update on public.profiles
  for each row execute procedure public.guard_profile_columns();

-- 4) Permission check on every write a staff login makes
create or replace function public.enforce_staff_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  pr   record;
  oldj jsonb;
  newj jsonb;
  ch   text[];
  dt   text;
  ok   boolean := false;
  need text := '';
begin
  if auth.uid() is null then return coalesce(new, old); end if;           -- service role / SQL editor
  select staff_role, staff_perms, disabled into pr from public.profiles where id = auth.uid();
  if pr.staff_role is null then return coalesce(new, old); end if;        -- owner or admin: unrestricted
  if coalesce(pr.disabled, false) then
    raise exception 'STAFF_DENIED: this staff account is disabled' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then
    raise exception 'STAFF_DENIED: staff cannot permanently delete records' using errcode = '42501';
  end if;

  newj := to_jsonb(new);
  if tg_op = 'UPDATE' then
    oldj := to_jsonb(old);
  else
    execute format('select to_jsonb(t) from public.%I t where id = $1', tg_table_name) into oldj using new.id;
  end if;

  -- deleting / restoring needs the "delete" permission
  if ((newj ->> 'deleted_at') is not null and (oldj is null or (oldj ->> 'deleted_at') is null))
     or (oldj is not null and (oldj ->> 'deleted_at') is not null and (newj ->> 'deleted_at') is null) then
    if not ('delete' = any (pr.staff_perms)) then
      raise exception 'STAFF_DENIED: you are not allowed to delete or restore records' using errcode = '42501';
    end if;
    return new;
  end if;

  -- which columns actually change (all of them, for a brand-new row)
  if oldj is null then
    select array_agg(k) into ch from jsonb_object_keys(newj) k;
  else
    select coalesce(array_agg(k), '{}') into ch from jsonb_object_keys(newj) k where (newj -> k) is distinct from (oldj -> k);
  end if;
  if oldj is not null and coalesce(array_length(ch, 1), 0) = 0 then return new; end if;

  -- Without the "discount" permission: no discount, no catalog item below its price, and the total must add up
  if tg_table_name = 'invoices' and not ('discount' = any (pr.staff_perms))
     and coalesce(newj ->> 'doc_type', 'sale') in ('sale', 'estimate', 'quotation', 'order', 'proforma', '')
     and (oldj is null or ch && array['items', 'meta', 'total']) then
    declare
      m    jsonb := coalesce(newj -> 'meta', '{}'::jsonb);
      it   jsonb;
      sub  numeric := 0;
      lim  numeric;
      pp   numeric;
      pid  text;
    begin
      if coalesce(nullif(m ->> 'discount', '')::numeric, 0) > 0.001 then
        raise exception 'STAFF_DENIED: you are not allowed to give a discount' using errcode = '42501';
      end if;
      for it in select * from jsonb_array_elements(case when jsonb_typeof(newj -> 'items') = 'array' then newj -> 'items' else '[]'::jsonb end) loop
        sub := sub + coalesce(nullif(it ->> 'price', '')::numeric, 0) * coalesce(nullif(it ->> 'qty', '')::numeric, 0);
        pid := nullif(it ->> 'productId', '');
        if pid is not null then
          select price into lim from public.products where id = pid and shop_id = (select shop_id from public.profiles where id = auth.uid());
          if lim is not null then
            select nullif(c.meta -> 'prices' ->> pid, '')::numeric into pp from public.customers c where c.id = newj ->> 'customer_id';
            if pp is not null then lim := least(lim, pp); end if;
            if coalesce(nullif(it ->> 'price', '')::numeric, 0) < lim - 0.001 then
              raise exception 'STAFF_DENIED: you are not allowed to sell % below its price', coalesce(it ->> 'name', 'an item') using errcode = '42501';
            end if;
          end if;
        end if;
      end loop;
      -- total = items - discount + tax (unless tax is already inside the prices) + charges + round-off
      if abs(coalesce((newj ->> 'total')::numeric, 0)
           - (sub - coalesce(nullif(m ->> 'discount', '')::numeric, 0)
                  + case when coalesce((m ->> 'inclTax')::boolean, false) then 0 else coalesce(nullif(m ->> 'tax', '')::numeric, 0) end
                  + coalesce(nullif(m ->> 'charges', '')::numeric, 0) + coalesce(nullif(m ->> 'roundOff', '')::numeric, 0))) > 0.06 then
        raise exception 'STAFF_DENIED: the bill total does not match its items' using errcode = '42501';
      end if;
    end;
  end if;

  if tg_table_name = 'products' then
    if oldj is not null and ch <@ array['stock', 'updated_at'] then
      ok := pr.staff_perms && array['sales', 'returns', 'purchases', 'items_edit'];   -- stock moves with sales / returns / purchases
      need := 'sales, returns, purchases or items_edit';
    else
      ok := 'items_edit' = any (pr.staff_perms); need := 'items_edit';
    end if;
  elsif tg_table_name = 'customers' then
    ok := pr.staff_perms && array['parties', 'sales']; need := 'parties';
  elsif tg_table_name = 'suppliers' then
    ok := pr.staff_perms && array['purchases', 'parties']; need := 'purchases';
  elsif tg_table_name = 'invoices' then
    dt := coalesce(newj ->> 'doc_type', 'sale');
    if dt = 'return' then
      ok := 'returns' = any (pr.staff_perms); need := 'returns';
    elsif oldj is not null and ch <@ array['paid_amount', 'payment_status', 'meta', 'updated_at'] then
      ok := pr.staff_perms && array['sales', 'receive_payment']; need := 'sales or receive_payment';
    elsif dt in ('sale', 'estimate', 'quotation', 'order', 'proforma', '') then
      ok := 'sales' = any (pr.staff_perms); need := 'sales';
    else
      ok := pr.staff_perms && array['sales', 'receive_payment']; need := 'sales or receive_payment';
    end if;
  elsif tg_table_name = 'purchases' then
    ok := 'purchases' = any (pr.staff_perms); need := 'purchases';
  elsif tg_table_name = 'expenses' then
    ok := 'expenses' = any (pr.staff_perms); need := 'expenses';
  elsif tg_table_name = 'stock_movements' then
    ok := pr.staff_perms && array['items_edit', 'sales', 'returns', 'purchases']; need := 'items_edit or sales';
  else
    ok := false; need := 'owner';
  end if;

  if not ok then
    raise exception 'STAFF_DENIED: your role does not allow this (needs %)', need using errcode = '42501';
  end if;
  return new;
end;
$$;

-- 4b) What a staff login may READ (rows they have no permission for simply come back empty)
create or replace function public.staff_can_read(tbl text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select case
      when p.staff_role is null then true
      when coalesce(p.disabled, false) then false
      else p.staff_perms && case tbl
        when 'products'        then array['items_view', 'items_edit', 'sales', 'returns', 'purchases', 'reports']
        when 'customers'       then array['parties', 'sales', 'returns', 'receive_payment', 'reports']
        when 'suppliers'       then array['purchases', 'parties', 'reports']
        when 'invoices'        then array['sales', 'returns', 'receive_payment', 'reports']
        when 'purchases'       then array['purchases', 'reports', 'banks']
        when 'expenses'        then array['expenses', 'reports', 'banks']
        when 'stock_movements' then array['items_view', 'items_edit', 'sales', 'returns', 'purchases', 'reports']
        else array[]::text[] end
    end from public.profiles p where p.id = auth.uid()), true);
$$;

do $$
declare t text;
begin
  foreach t in array array['products', 'customers', 'suppliers', 'invoices', 'purchases', 'expenses', 'stock_movements'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists trg_enforce_staff_write on public.%I', t);
      execute format('create trigger trg_enforce_staff_write before insert or update or delete on public.%I for each row execute procedure public.enforce_staff_write()', t);
      execute format('drop policy if exists staff_active on public.%I', t);
      execute format('drop policy if exists staff_read on public.%I', t);
      execute format('create policy staff_read on public.%I as restrictive for select to authenticated using ((select public.staff_can_read(%L)))', t, t);
    end if;
  end loop;
end $$;

-- 5) Business profile / plan (shops row): staff may only add their own gate passes, challans and counters
create or replace function public.enforce_staff_shop()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  pr record;
  keep jsonb;
begin
  if auth.uid() is null then return new; end if;
  select staff_role, staff_perms, disabled into pr from public.profiles where id = auth.uid();
  if pr.staff_role is null then return new; end if;
  if coalesce(pr.disabled, false) then
    raise exception 'STAFF_DENIED: this staff account is disabled' using errcode = '42501';
  end if;
  if 'settings' = any (pr.staff_perms) then
    -- may edit the business profile, but never the plan, status or name columns
    keep := new.settings;
    new := old;
    new.settings := keep;
    return new;
  end if;
  keep := coalesce(old.settings, '{}'::jsonb);
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into keep
    from jsonb_each(coalesce(new.settings, '{}'::jsonb)) e
   where e.key in ('gatePasses', 'challans', 'gpCounter', 'dcCounter', 'bookings', 'bkCounter', 'updatedAt');
  keep := coalesce(old.settings, '{}'::jsonb) || keep;
  new := old;
  new.settings := keep;
  return new;
end;
$$;
drop trigger if exists trg_enforce_staff_shop on public.shops;
create trigger trg_enforce_staff_shop before update on public.shops
  for each row execute procedure public.enforce_staff_shop();

do $$
begin
  if to_regclass('public.shops') is not null then
    drop policy if exists staff_active on public.shops;
    create policy staff_active on public.shops as restrictive for select to authenticated using ((select not public.staff_disabled()));
  end if;
end $$;

-- 6) Owner-only tables: staff logins can never touch them
do $$
declare r record;
begin
  for r in select * from (values
    ('payment_requests', 'all'), ('store_coupons', 'all'), ('store_orders', 'update'),
    ('public_stores', 'insert'), ('public_stores', 'update'), ('public_stores', 'delete')) v(tbl, cmd)
  loop
    if to_regclass('public.' || r.tbl) is not null then
      execute format('drop policy if exists owner_only_%s on public.%I', r.cmd, r.tbl);
      execute format('create policy owner_only_%s on public.%I as restrictive for %s to authenticated %s (%s)',
        r.cmd, r.tbl, r.cmd,
        case when r.cmd = 'insert' then 'with check' else 'using' end,
        '(select not public.is_staff())');
    end if;
  end loop;
end $$;
