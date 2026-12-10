-- BRAMS sync access for existing projects.
-- BRAMS applicant details are restricted to admin, accountant, and cashier roles.
-- Run this in the Supabase SQL Editor for the project's database.

create table if not exists public.brams (
  id text primary key,
  removed integer not null default 0,
  u bigint not null default 0,
  updated_by uuid references auth.users(id),
  data jsonb not null default '{}'::jsonb
);

alter table public.brams enable row level security;
revoke all on public.brams from anon;
grant select, insert, update, delete on public.brams to authenticated;

drop policy if exists "Authorized staff read brams" on public.brams;
create policy "Authorized staff read brams"
  on public.brams for select
  using (public.current_user_role() in ('admin', 'accountant', 'cashier'));

drop policy if exists "Authorized staff write brams" on public.brams;
create policy "Authorized staff write brams"
  on public.brams for all
  using (public.current_user_role() in ('admin', 'accountant', 'cashier'))
  with check (public.current_user_role() in ('admin', 'accountant', 'cashier'));
