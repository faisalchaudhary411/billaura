-- Billaura: several companies (businesses) under ONE cloud account.
-- Run once in Supabase -> SQL Editor. Safe to run again.
--
-- Every synced record gets a company_id. 'main' = the original company, so all existing rows
-- stay with it. Until this is run, only the original company syncs to the cloud; extra
-- companies are kept on the phone only, so records of different businesses are never mixed.

alter table public.products        add column if not exists company_id text not null default 'main';
alter table public.customers       add column if not exists company_id text not null default 'main';
alter table public.suppliers       add column if not exists company_id text not null default 'main';
alter table public.invoices        add column if not exists company_id text not null default 'main';
alter table public.expenses        add column if not exists company_id text not null default 'main';
alter table public.stock_movements add column if not exists company_id text not null default 'main';
do $$ begin
  if to_regclass('public.purchases') is not null then
    execute 'alter table public.purchases add column if not exists company_id text not null default ''main''';
  end if;
end $$;

create index if not exists products_company_idx        on public.products (shop_id, company_id);
create index if not exists customers_company_idx       on public.customers (shop_id, company_id);
create index if not exists suppliers_company_idx       on public.suppliers (shop_id, company_id);
create index if not exists invoices_company_idx        on public.invoices (shop_id, company_id);
create index if not exists expenses_company_idx        on public.expenses (shop_id, company_id);
create index if not exists stock_movements_company_idx on public.stock_movements (shop_id, company_id);
