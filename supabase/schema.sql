-- Pickwise: tables for account sync and the daily leaderboard.
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to run again.

-- 1. Account sync: one row per user holding their pools, history, bests, dailies and board name.
create table if not exists public.user_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.user_state enable row level security;
drop policy if exists "read own state" on public.user_state;
drop policy if exists "insert own state" on public.user_state;
drop policy if exists "update own state" on public.user_state;
create policy "read own state" on public.user_state for select to authenticated using ((select auth.uid()) = user_id);
create policy "insert own state" on public.user_state for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own state" on public.user_state for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- 2. Daily leaderboard: one row per user per daily (date|mode|role|difficulty).
create table if not exists public.daily_scores (
  user_id uuid not null references auth.users (id) on delete cascade,
  daily_key text not null check (char_length(daily_key) <= 60),
  points int not null check (points between 0 and 2000),
  grades text not null default '' check (grades ~ '^[SABCDF]{0,5}$'),
  name text not null check (char_length(name) between 1 and 20),
  grp text check (grp is null or grp ~ '^[A-Z0-9]{1,12}$'),
  updated_at timestamptz not null default now(),
  primary key (user_id, daily_key)
);
create index if not exists daily_scores_board on public.daily_scores (daily_key, grp, points desc);
alter table public.daily_scores enable row level security;
drop policy if exists "signed-in users read the board" on public.daily_scores;
drop policy if exists "insert own score" on public.daily_scores;
drop policy if exists "update own score" on public.daily_scores;
create policy "signed-in users read the board" on public.daily_scores for select to authenticated using (true);
create policy "insert own score" on public.daily_scores for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own score" on public.daily_scores for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- 3. Anonymous usage counts: one row per day and event ("mode:endless", "mode:quiz", ...) with a running total.
-- Nothing about the player is stored: no user id, no IP, no device id. The site calls bump_usage() once per
-- mode per browser session, and only when "Share anonymous usage counts" is on in Settings.
-- Only accounts with the dev role can read the totals (Daily answers page). Nobody can write rows directly.
create table if not exists public.usage_daily (
  day date not null default current_date,
  event text not null check (event ~ '^[a-z0-9:_-]{1,40}$'),
  n bigint not null default 0,
  primary key (day, event)
);
alter table public.usage_daily enable row level security;
drop policy if exists "dev reads usage" on public.usage_daily;
create policy "dev reads usage" on public.usage_daily for select to authenticated
  using ((select auth.jwt()) -> 'app_metadata' ->> 'role' = 'dev');
create or replace function public.bump_usage(ev text) returns void
language sql security definer set search_path = public as $$
  insert into public.usage_daily (day, event, n) values (current_date, ev, 1)
  on conflict (day, event) do update set n = usage_daily.n + 1;
$$;
revoke all on function public.bump_usage(text) from public;
grant execute on function public.bump_usage(text) to anon, authenticated;
