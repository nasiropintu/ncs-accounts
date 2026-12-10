-- Required once before deploying manage-staff.
alter table public.profiles
  add column if not exists needs_password_change boolean not null default false;
