-- One row per account: the profile answers, plan and companion that used to
-- live only on the phone, so signing in on a new phone skips setup. Written by
-- src/store/setupSync.ts; shape and rules in docs/account-setup.md.
--
-- Holds health information (injuries, disabilities, weight), so it is private
-- to its owner and goes when the account does.

create table if not exists public.user_setup (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) < 500000),
  -- When the user last changed it, by their phone's clock (ms). Decides which
  -- phone wins when two have both changed.
  changed_at bigint not null default 0,
  -- Set by the server on every write; the app treats it as a revision.
  updated_at timestamptz not null default now()
);

alter table public.user_setup enable row level security;

revoke all on public.user_setup from anon;
grant select, insert, update on public.user_setup to authenticated;
grant select, insert, update, delete on public.user_setup to service_role;

drop policy if exists "user_setup select own" on public.user_setup;
create policy "user_setup select own" on public.user_setup
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "user_setup insert own" on public.user_setup;
create policy "user_setup insert own" on public.user_setup
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "user_setup update own" on public.user_setup;
create policy "user_setup update own" on public.user_setup
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.touch_user_setup() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;
revoke execute on function public.touch_user_setup() from public, anon, authenticated;

drop trigger if exists user_setup_touch on public.user_setup;
create trigger user_setup_touch before insert or update on public.user_setup
  for each row execute function public.touch_user_setup();
