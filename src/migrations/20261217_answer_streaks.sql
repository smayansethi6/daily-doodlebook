-- Streaks: who keeps coming back to answer.
--
-- A day counts for someone when they save an answer that day, in ThinkPhil's
-- day (Dubai, 00:00 GST). The day is recorded in answer_days against their
-- disguised name, never on the response itself: a reflection still carries no
-- name, so the promise on the About page holds.
--
-- The site signs visitors in anonymously just before it saves an answer, so
-- streaks need 20261216_discussions applied and anonymous sign-ins switched on.
-- An answer saved without a session is still saved; it just counts for nobody.
--
-- Run after 20261216_discussions. Safe to run more than once.

create table if not exists answer_days (
  user_id uuid not null references profiles (id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table answer_days enable row level security;
revoke all on answer_days from anon, authenticated;

-- The day is taken from the server clock when the answer arrives, so nobody
-- can claim a day they did not turn up on. Any failure here is swallowed:
-- counting a streak must never stop an answer from being saved.
create or replace function private.log_answer_day()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    begin
      insert into answer_days (user_id, day)
      select p.id, timezone('Asia/Dubai', now())::date
      from profiles p
      where p.id = auth.uid()
      on conflict do nothing;
    exception when others then
      null;
    end;
  end if;
  return null;
end;
$$;

drop trigger if exists responses_log_answer_day on responses;
create trigger responses_log_answer_day
  after insert on responses
  for each row execute function private.log_answer_day();

-- One row per person who has answered on any day:
--   current_streak  consecutive days ending today, or yesterday if today is
--                   not answered yet (the day is not over)
--   best_streak     the longest run ever
--   days_30         days answered in the last 30, today included
--   total_days      every day answered
--   recent          the last 14 days as bits: bit 0 is today, bit 13 is 13 days ago
create or replace function private.streak_stats()
returns table (
  user_id uuid,
  current_streak integer,
  best_streak integer,
  days_30 integer,
  total_days integer,
  recent integer
)
language sql
stable
security definer
set search_path = public
as $$
  with today as (
    select timezone('Asia/Dubai', now())::date as d
  ),
  days as (
    select a.user_id, a.day
    from answer_days a, today
    where a.day <= today.d
  ),
  -- Consecutive days share the same day minus row number: one run each.
  runs as (
    select d.user_id, d.day,
      d.day - (row_number() over (partition by d.user_id order by d.day))::integer as run_id
    from days d
  ),
  islands as (
    select r.user_id, count(*)::integer as len, max(r.day) as last_day
    from runs r
    group by r.user_id, r.run_id
  ),
  streaks as (
    select i.user_id,
      coalesce(max(i.len) filter (where i.last_day >= today.d - 1), 0) as current_streak,
      max(i.len) as best_streak
    from islands i, today
    group by i.user_id
  ),
  counts as (
    select d.user_id,
      (count(*) filter (where d.day > today.d - 30))::integer as days_30,
      count(*)::integer as total_days,
      coalesce(sum(1 << (today.d - d.day)) filter (where d.day > today.d - 14), 0)::integer as recent
    from days d, today
    group by d.user_id
  )
  select s.user_id, s.current_streak, s.best_streak, c.days_30, c.total_days, c.recent
  from streaks s
  join counts c on c.user_id = s.user_id;
$$;

-- Everyone who answered in the last 30 days. Longest current streak first;
-- ties go to whoever answered more of the last 30 days, then to the best run.
create or replace function streak_leaderboard(p_limit integer default 50)
returns table (
  rank bigint,
  handle text,
  slug text,
  current_streak integer,
  best_streak integer,
  days_30 integer,
  total_days integer,
  recent integer,
  is_me boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with ranked as (
    select rank() over (order by s.current_streak desc, s.days_30 desc, s.best_streak desc) as rank,
      p.handle, p.slug, s.current_streak, s.best_streak, s.days_30, s.total_days, s.recent,
      coalesce(s.user_id = auth.uid(), false) as is_me
    from private.streak_stats() s
    join profiles p on p.id = s.user_id
    where s.days_30 > 0
  )
  select * from ranked r
  where r.rank <= greatest(1, least(coalesce(p_limit, 50), 200)) or r.is_me
  order by r.rank, r.handle;
$$;

-- One person's streak, for their profile. No row if they have never answered.
create or replace function profile_streak(p_slug text)
returns table (
  current_streak integer,
  best_streak integer,
  days_30 integer,
  total_days integer,
  recent integer
)
language sql
stable
security definer
set search_path = public
as $$
  select s.current_streak, s.best_streak, s.days_30, s.total_days, s.recent
  from private.streak_stats() s
  join profiles p on p.id = s.user_id
  where p.slug = lower(p_slug);
$$;

revoke all on function private.log_answer_day() from public, anon, authenticated;
revoke all on function private.streak_stats() from public, anon, authenticated;
revoke all on function streak_leaderboard(integer) from public, anon, authenticated;
revoke all on function profile_streak(text) from public, anon, authenticated;

grant execute on function streak_leaderboard(integer) to anon, authenticated;
grant execute on function profile_streak(text) to anon, authenticated;
