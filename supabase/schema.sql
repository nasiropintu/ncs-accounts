-- ============================================================================
-- NCS Accounts — Phase 1 Supabase Schema & Role-Based RLS
-- ============================================================================
-- Roles:
--   admin      : Full access to all tables, staff profiles, and shop settings
--   accountant : Read/write accounts, ledger, wallets, day close/reopen, counts
--   cashier    : Create/read POS bills, entries, tasks, ledger entries
--   keeper     : Manage products and stock moves
-- ============================================================================

-- 1. Staff Profiles (linked 1:1 to auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  email text unique,
  full_name text not null,
  role text not null check (role in ('admin', 'accountant', 'cashier', 'keeper')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Helper functions (SECURITY DEFINER avoids recursive RLS checks on profiles)
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.profiles
  where id = auth.uid()
    and active = true
  limit 1;
$$;

create or replace function public.is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and active = true
  );
$$;

-- Profiles RLS
drop policy if exists "Staff can read own profile" on public.profiles;
create policy "Staff can read own profile"
  on public.profiles for select
  using (auth.uid() = id or public.current_user_role() = 'admin');

drop policy if exists "Admin can manage profiles" on public.profiles;
create policy "Admin can manage profiles"
  on public.profiles for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- ============================================================================
-- 2. Core Synced Collections (matching COLS in src/js/01-core.js)
--    Each row preserves client `id` (bigint/text) and monotonic `u` (bigint).
-- ============================================================================

create table if not exists public.entries (
  id text primary key,
  d text not null,
  t text,
  type text not null,
  "desc" text,
  cat text,
  pay text,
  amt numeric(14,2) not null default 0,
  act numeric(14,2),
  adj integer,
  w text,
  cu text,
  party text,
  phone text,
  lk bigint,
  void boolean not null default false,
  vr text,
  removed integer not null default 0,
  by_name text,
  u bigint not null,
  updated_by uuid references auth.users(id),
  data jsonb not null default '{}'::jsonb
);
create index if not exists idx_entries_u on public.entries(u);
create index if not exists idx_entries_d on public.entries(d);

create table if not exists public.bills (
  id text primary key,
  d text,
  t text,
  total numeric(14,2) not null default 0,
  void boolean not null default false,
  removed integer not null default 0,
  u bigint not null,
  updated_by uuid references auth.users(id),
  data jsonb not null default '{}'::jsonb
);
create index if not exists idx_bills_u on public.bills(u);

create table if not exists public.products (
  id text primary key,
  name text not null,
  barcode text,
  buy numeric(14,2) not null default 0,
  price numeric(14,2) not null default 0,
  del boolean not null default false,
  removed integer not null default 0,
  u bigint not null,
  updated_by uuid references auth.users(id),
  data jsonb not null default '{}'::jsonb
);
create index if not exists idx_products_u on public.products(u);

create table if not exists public.moves (
  id text primary key,
  d text,
  pid bigint,
  qty numeric(14,3) not null default 0,
  removed integer not null default 0,
  u bigint not null,
  updated_by uuid references auth.users(id),
  data jsonb not null default '{}'::jsonb
);
create index if not exists idx_moves_u on public.moves(u);

create table if not exists public.customers (
  id text primary key,
  name text not null,
  phone text,
  parent bigint,
  del integer not null default 0,
  removed integer not null default 0,
  u bigint not null,
  updated_by uuid references auth.users(id),
  data jsonb not null default '{}'::jsonb
);
create index if not exists idx_customers_u on public.customers(u);

create table if not exists public.ledger_tx (
  id text primary key,
  c bigint,
  d text,
  dir text,
  amt numeric(14,2) not null default 0,
  w text,
  src bigint,
  lnk boolean not null default false,
  void boolean not null default false,
  removed integer not null default 0,
  u bigint not null,
  updated_by uuid references auth.users(id),
  data jsonb not null default '{}'::jsonb
);
create index if not exists idx_ledger_tx_u on public.ledger_tx(u);

create table if not exists public.attachments (
  id text primary key,
  removed integer not null default 0,
  u bigint not null,
  updated_by uuid references auth.users(id),
  data jsonb not null default '{}'::jsonb
);
create index if not exists idx_attachments_u on public.attachments(u);

create table if not exists public.tasks (
  id text primary key,
  removed integer not null default 0,
  u bigint not null,
  updated_by uuid references auth.users(id),
  data jsonb not null default '{}'::jsonb
);
create index if not exists idx_tasks_u on public.tasks(u);

-- ============================================================================
-- 3. Keyed / Metadata Tables (days, wallets, counts, pending, history, settings)
-- ============================================================================

create table if not exists public.days (
  d text primary key,
  u bigint not null default 0,
  updated_by uuid references auth.users(id),
  data jsonb not null default '{}'::jsonb
);

create table if not exists public.wallet_dates (
  d text primary key,
  u bigint not null default 0,
  updated_by uuid references auth.users(id),
  data jsonb not null default '{}'::jsonb
);

create table if not exists public.wallet_manual (
  wallet_key text primary key,
  balance numeric(14,2) not null default 0,
  u bigint not null default 0,
  updated_by uuid references auth.users(id)
);

create table if not exists public.counts (
  id bigint primary key,
  at bigint,
  data jsonb not null default '{}'::jsonb
);

create table if not exists public.pending_items (
  id text primary key,
  u bigint not null default 0,
  data jsonb not null default '{}'::jsonb
);

create table if not exists public.history_items (
  id text primary key,
  u bigint not null default 0,
  data jsonb not null default '{}'::jsonb
);

create table if not exists public.audit_log (
  i double precision primary key,
  ts text,
  u_name text,
  action text,
  details text,
  created_at timestamptz not null default now()
);

create table if not exists public.shop_settings (
  id integer primary key check (id = 1),
  start_cash numeric(14,2) not null default 0,
  epoch bigint not null default 0,
  drawer_base jsonb,
  cat_imported integer not null default 0,
  reboot_n bigint not null default 0,
  reboot_at bigint not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.shop_settings (id) values (1) on conflict (id) do nothing;

-- ============================================================================
-- 4. Enable Row-Level Security on All Data Tables
-- ============================================================================

alter table public.entries enable row level security;
alter table public.bills enable row level security;
alter table public.products enable row level security;
alter table public.moves enable row level security;
alter table public.customers enable row level security;
alter table public.ledger_tx enable row level security;
alter table public.attachments enable row level security;
alter table public.tasks enable row level security;
alter table public.days enable row level security;
alter table public.wallet_dates enable row level security;
alter table public.wallet_manual enable row level security;
alter table public.counts enable row level security;
alter table public.pending_items enable row level security;
alter table public.history_items enable row level security;
alter table public.audit_log enable row level security;
alter table public.shop_settings enable row level security;

-- Read access for all active staff
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'entries','bills','products','moves','customers','ledger_tx',
    'attachments','tasks','days','wallet_dates','wallet_manual',
    'counts','pending_items','history_items','audit_log','shop_settings'
  ]
  loop
    execute format('drop policy if exists "Active staff read %I" on public.%I;', tbl, tbl);
    execute format('create policy "Active staff read %I" on public.%I for select using (public.is_active_staff());', tbl, tbl);
  end loop;
end $$;

-- Operational write policies (Cashier + Accountant + Admin)
drop policy if exists "POS and accounting write entries" on public.entries;
create policy "POS and accounting write entries"
  on public.entries for insert
  with check (public.current_user_role() in ('admin', 'accountant', 'cashier'));

drop policy if exists "Accountant and admin update entries" on public.entries;
create policy "Accountant and admin update entries"
  on public.entries for update
  using (public.current_user_role() in ('admin', 'accountant'))
  with check (public.current_user_role() in ('admin', 'accountant'));

drop policy if exists "POS and accounting write bills" on public.bills;
create policy "POS and accounting write bills"
  on public.bills for all
  using (public.current_user_role() in ('admin', 'accountant', 'cashier'))
  with check (public.current_user_role() in ('admin', 'accountant', 'cashier'));

drop policy if exists "POS and accounting write customers" on public.customers;
create policy "POS and accounting write customers"
  on public.customers for all
  using (public.current_user_role() in ('admin', 'accountant', 'cashier'))
  with check (public.current_user_role() in ('admin', 'accountant', 'cashier'));

drop policy if exists "POS and accounting write ledger_tx" on public.ledger_tx;
create policy "POS and accounting write ledger_tx"
  on public.ledger_tx for all
  using (public.current_user_role() in ('admin', 'accountant', 'cashier'))
  with check (public.current_user_role() in ('admin', 'accountant', 'cashier'));

drop policy if exists "Staff write tasks" on public.tasks;
create policy "Staff write tasks"
  on public.tasks for all
  using (public.is_active_staff())
  with check (public.is_active_staff());

drop policy if exists "Staff write audit_log" on public.audit_log;
create policy "Staff write audit_log"
  on public.audit_log for insert
  with check (public.is_active_staff());

-- Stock tables (Keeper + Accountant + Admin)
drop policy if exists "Stock write products" on public.products;
create policy "Stock write products"
  on public.products for all
  using (public.current_user_role() in ('admin', 'accountant', 'keeper'))
  with check (public.current_user_role() in ('admin', 'accountant', 'keeper'));

drop policy if exists "Stock write moves" on public.moves;
create policy "Stock write moves"
  on public.moves for all
  using (public.current_user_role() in ('admin', 'accountant', 'keeper', 'cashier'))
  with check (public.current_user_role() in ('admin', 'accountant', 'keeper', 'cashier'));

-- Accounting & closing tables (Accountant + Admin)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'attachments','days','wallet_dates','wallet_manual','counts','pending_items','history_items'
  ]
  loop
    execute format('drop policy if exists "Accounting write %I" on public.%I;', tbl, tbl);
    execute format(
      'create policy "Accounting write %I" on public.%I for all using (public.current_user_role() in (''admin'',''accountant'')) with check (public.current_user_role() in (''admin'',''accountant''));',
      tbl, tbl
    );
  end loop;
end $$;

-- Shop settings (Admin only)
drop policy if exists "Admin write shop_settings" on public.shop_settings;
create policy "Admin write shop_settings"
  on public.shop_settings for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- ============================================================================
-- 5. Grants for Supabase Data API roles (authenticated & service_role)
-- ============================================================================
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_active_staff() to authenticated;

-- ============================================================================
-- 6. Enable Realtime Replication
-- ============================================================================
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'entries','bills','products','moves','customers','ledger_tx',
    'tasks','days','wallet_dates','wallet_manual','counts'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I;', tbl);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;
