-- Discussions: a thread under every statement that has been asked, with
-- nested replies, votes, "changed my mind" marks (Δ), karma and a leaderboard.
--
-- Everyone posts under a generated pseudonym tied to a Supabase anonymous
-- session: no email, no password. BEFORE deploying the front end, turn on
-- Authentication → Sign In / Providers → "Allow anonymous sign-ins".
--
-- The new tables have row-level security on and no policies. The site reads and
-- writes them only through the security-definer functions below, which check
-- who is asking and never reveal who voted for what. Helpers that should not be
-- callable from the browser live in the "private" schema, which the API does
-- not expose.
--
-- Moderation happens in the Table editor → comments: set status to 'removed'
-- to take a comment down, or back to 'visible' to restore one that reports hid.
--
-- Safe to run more than once.

-- Anonymous sign-ins make every visitor an "authenticated" user, so that role
-- must never mean "the team". 20261013 once let it read and moderate every
-- response; 20261014 took that away again. Dropping those policies here too
-- means switching on anonymous sign-ins can never expose reflections.
drop policy if exists "Team may read responses" on responses;
drop policy if exists "Team may moderate responses" on responses;
drop policy if exists "Team may delete responses" on responses;

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text not null,
  slug text not null,
  created_at timestamptz not null default now()
);

create unique index if not exists profiles_slug_key on profiles (slug);

create table if not exists comments (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references questions (id) on delete cascade,
  parent_id uuid references comments (id) on delete cascade,
  -- Null once the author's account is gone; the comment then reads as deleted
  -- but replies to it stay in place.
  author_id uuid references profiles (id) on delete set null,
  body text not null default '',
  stance smallint,
  depth smallint not null default 0,
  status text not null default 'visible',
  ups integer not null default 0,
  downs integer not null default 0,
  deltas integer not null default 0,
  report_count integer not null default 0,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  constraint comments_stance_range check (stance is null or stance between -2 and 2),
  constraint comments_status_values check (status in ('visible', 'hidden', 'removed', 'deleted')),
  constraint comments_body_length check (char_length(body) <= 4000)
);

create index if not exists comments_question_idx on comments (question_id, created_at);
create index if not exists comments_author_idx on comments (author_id, created_at);
create index if not exists comments_parent_idx on comments (parent_id);

create table if not exists comment_votes (
  comment_id uuid not null references comments (id) on delete cascade,
  voter_id uuid not null references profiles (id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (comment_id, voter_id)
);

create index if not exists comment_votes_voter_idx on comment_votes (voter_id);

-- One Δ per person per statement: "this changed my mind". Moving it to another
-- comment in the same thread updates the row.
create table if not exists comment_deltas (
  question_id uuid not null references questions (id) on delete cascade,
  giver_id uuid not null references profiles (id) on delete cascade,
  comment_id uuid not null references comments (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (question_id, giver_id)
);

create index if not exists comment_deltas_comment_idx on comment_deltas (comment_id);

create table if not exists comment_reports (
  comment_id uuid not null references comments (id) on delete cascade,
  reporter_id uuid not null references profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, reporter_id)
);

alter table profiles enable row level security;
alter table comments enable row level security;
alter table comment_votes enable row level security;
alter table comment_deltas enable row level security;
alter table comment_reports enable row level security;

-- Supabase grants new public tables to the API roles by default. With RLS on
-- and no policies they are unreadable anyway; revoking makes that explicit.
revoke all on profiles, comments, comment_votes, comment_deltas, comment_reports
  from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Counters kept on each comment, so threads sort without counting votes
-- ---------------------------------------------------------------------------

create or replace function private.count_comment_votes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    update comments
    set ups = ups - (old.value = 1)::int,
        downs = downs - (old.value = -1)::int
    where id = old.comment_id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    update comments
    set ups = ups + (new.value = 1)::int,
        downs = downs + (new.value = -1)::int
    where id = new.comment_id;
  end if;
  return null;
end;
$$;

drop trigger if exists comment_votes_count on comment_votes;
create trigger comment_votes_count
  after insert or update or delete on comment_votes
  for each row execute function private.count_comment_votes();

create or replace function private.count_comment_deltas()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    update comments set deltas = deltas - 1 where id = old.comment_id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    update comments set deltas = deltas + 1 where id = new.comment_id;
  end if;
  return null;
end;
$$;

drop trigger if exists comment_deltas_count on comment_deltas;
create trigger comment_deltas_count
  after insert or update or delete on comment_deltas
  for each row execute function private.count_comment_deltas();

-- ---------------------------------------------------------------------------
-- Karma
--
-- +1 for each upvote and −1 for each downvote from someone else, +2 the first
-- time you join a discussion, +10 for each Δ. Removed or hidden comments earn
-- nothing; a comment its author deleted keeps the votes it had earned.
-- ---------------------------------------------------------------------------

create or replace view private.karma_ledger as
  select c.author_id as user_id, v.value::integer as points, 'vote'::text as kind, v.created_at as earned_at
  from comment_votes v
  join comments c on c.id = v.comment_id
  where c.status in ('visible', 'deleted')
    and c.author_id is not null
    and v.voter_id <> c.author_id
  union all
  select c.author_id, 10, 'delta', d.created_at
  from comment_deltas d
  join comments c on c.id = d.comment_id
  where c.status in ('visible', 'deleted')
    and c.author_id is not null
    and d.giver_id <> c.author_id
  union all
  select first_comment.author_id, 2, 'joined', first_comment.created_at
  from (
    select distinct on (c.author_id, c.question_id) c.author_id, c.created_at
    from comments c
    where c.status = 'visible' and c.author_id is not null
    order by c.author_id, c.question_id, c.created_at
  ) first_comment;

revoke all on private.karma_ledger from public, anon, authenticated;

-- Start of the leaderboard period, in ThinkPhil's day (Dubai). Weeks start on
-- Monday at 00:00 GST.
create or replace function private.period_start(p_period text)
returns timestamptz
language sql
stable
as $$
  select case p_period
    when 'week' then date_trunc('week', timezone('Asia/Dubai', now())) at time zone 'Asia/Dubai'
    when 'month' then date_trunc('month', timezone('Asia/Dubai', now())) at time zone 'Asia/Dubai'
    else '-infinity'::timestamptz
  end;
$$;

-- ---------------------------------------------------------------------------
-- Which statements may be discussed: those served on a day up to today. Future
-- rotation statements stay unseen.
-- ---------------------------------------------------------------------------

create or replace function private.served_questions()
returns table (question_id uuid, asked_on date)
language sql
stable
security definer
set search_path = public
as $$
  with bounds as (
    select
      timezone('Asia/Dubai', now())::date as today,
      coalesce((select qr.starts_on from question_rotation qr), timezone('Asia/Dubai', now())::date) as starts_on
  ),
  days as (
    select d::date as day
    from bounds, generate_series(greatest(bounds.starts_on, bounds.today - 365), bounds.today, interval '1 day') d
  )
  select served.qid, max(days.day)
  from days
  cross join lateral (select question_id_for_date(days.day) as qid) served
  where served.qid is not null
  group by served.qid;
$$;

create or replace function private.question_is_open(p_question_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from private.served_questions() s where s.question_id = p_question_id);
$$;

-- ---------------------------------------------------------------------------
-- Disguised names
-- ---------------------------------------------------------------------------

create or replace function private.generate_handle()
returns table (handle text, slug text)
language plpgsql
volatile
security definer
set search_path = public
as $$
#variable_conflict use_variable
declare
  adjectives text[] := array[
    'Quiet', 'Wandering', 'Patient', 'Restless', 'Lucid', 'Gentle', 'Stubborn', 'Curious',
    'Wry', 'Earnest', 'Midnight', 'Doubting', 'Unhurried', 'Candid', 'Sleepless', 'Careful',
    'Reluctant', 'Hopeful', 'Solitary', 'Amiable', 'Meticulous', 'Bewildered', 'Serene',
    'Radical', 'Modest', 'Peculiar', 'Ardent', 'Brisk', 'Tender', 'Owlish', 'Rainy',
    'Northern', 'Barefoot', 'Sober', 'Kindly', 'Thorny', 'Unruly', 'Steadfast', 'Wistful',
    'Fervent', 'Drowsy', 'Dauntless', 'Wintry', 'Pensive', 'Spirited', 'Mild'
  ];
  nouns text[] := array[
    'Stoic', 'Cynic', 'Skeptic', 'Empiricist', 'Rationalist', 'Epicurean', 'Pyrrhonist',
    'Idealist', 'Realist', 'Nominalist', 'Pragmatist', 'Existentialist', 'Absurdist',
    'Phenomenologist', 'Monist', 'Pluralist', 'Atomist', 'Materialist', 'Mystic',
    'Contrarian', 'Utilitarian', 'Humanist', 'Peripatetic', 'Platonist', 'Logician',
    'Metaphysician', 'Moralist', 'Agnostic', 'Determinist', 'Optimist', 'Pessimist',
    'Gadfly', 'Ethicist', 'Aesthete', 'Ascetic', 'Hedonist'
  ];
  v_handle text;
  v_slug text;
  attempt integer := 0;
begin
  loop
    attempt := attempt + 1;
    v_handle := adjectives[1 + floor(random() * array_length(adjectives, 1))::int]
      || ' ' || nouns[1 + floor(random() * array_length(nouns, 1))::int];
    -- Plain two-word names first; a number once those get crowded.
    if attempt > 6 then
      v_handle := v_handle || ' ' || (10 + floor(random() * 90))::int;
    end if;
    v_slug := lower(replace(v_handle, ' ', '-'));
    exit when not exists (select 1 from profiles p where p.slug = v_slug);
    if attempt >= 60 then
      raise exception 'Could not find a free name. Try again.';
    end if;
  end loop;

  handle := v_handle;
  slug := v_slug;
  return next;
end;
$$;

-- Creates the caller's profile on first use. Names can be swapped freely until
-- the first comment; after that they are fixed, so reputation stays attached.
create or replace function ensure_profile()
returns table (handle text, slug text, can_rename boolean, karma bigint)
language plpgsql
volatile
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_name record;
begin
  if v_uid is null then
    raise exception 'Sign in to take part.' using errcode = '28000';
  end if;

  if not exists (select 1 from profiles p where p.id = v_uid) then
    select * into v_name from private.generate_handle();
    insert into profiles (id, handle, slug)
    values (v_uid, v_name.handle, v_name.slug)
    on conflict (id) do nothing;
  end if;

  return query
  select p.handle, p.slug,
    not exists (select 1 from comments c where c.author_id = p.id),
    coalesce((select sum(l.points) from private.karma_ledger l where l.user_id = p.id), 0)::bigint
  from profiles p
  where p.id = v_uid;
end;
$$;

-- The caller's profile if they have one; no row otherwise. Never creates one.
create or replace function my_profile()
returns table (handle text, slug text, can_rename boolean, karma bigint)
language sql
stable
security definer
set search_path = public
as $$
  select p.handle, p.slug,
    not exists (select 1 from comments c where c.author_id = p.id),
    coalesce((select sum(l.points) from private.karma_ledger l where l.user_id = p.id), 0)::bigint
  from profiles p
  where p.id = auth.uid();
$$;

create or replace function reroll_handle()
returns table (handle text, slug text, can_rename boolean, karma bigint)
language plpgsql
volatile
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_name record;
begin
  if v_uid is null then
    raise exception 'Sign in to take part.' using errcode = '28000';
  end if;
  if exists (select 1 from comments c where c.author_id = v_uid) then
    raise exception 'Your name is fixed once you have posted.';
  end if;

  select * into v_name from private.generate_handle();
  update profiles set handle = v_name.handle, slug = v_name.slug where id = v_uid;

  return query select * from ensure_profile();
end;
$$;

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------

-- Every statement asked so far, newest first, with a little life from its thread.
create or replace function discussion_index(p_limit integer default 400)
returns table (
  question_id uuid,
  question text,
  category text,
  rotation_position integer,
  asked_on date,
  comment_count bigint,
  participant_count bigint,
  delta_count bigint,
  last_activity timestamptz,
  top_comment_id uuid,
  top_excerpt text,
  top_author text,
  top_score integer
)
language sql
stable
security definer
set search_path = public
as $$
  with served as (
    select * from private.served_questions()
  ),
  stats as (
    select c.question_id,
      count(*) as comment_count,
      count(distinct c.author_id) as participant_count,
      sum(c.deltas)::bigint as delta_count,
      max(c.created_at) as last_activity
    from comments c
    where c.status = 'visible' and c.question_id in (select s.question_id from served s)
    group by c.question_id
  ),
  top as (
    select distinct on (c.question_id)
      c.question_id, c.id, left(c.body, 280) as excerpt, p.handle, c.ups - c.downs as score
    from comments c
    join profiles p on p.id = c.author_id
    where c.status = 'visible'
      and c.parent_id is null
      and c.question_id in (select s.question_id from served s)
    order by c.question_id, c.ups - c.downs desc, c.deltas desc, c.created_at
  )
  select s.question_id, q.question, q.category, q.rotation_position, s.asked_on,
    coalesce(st.comment_count, 0), coalesce(st.participant_count, 0), coalesce(st.delta_count, 0),
    st.last_activity, t.id, t.excerpt, t.handle, t.score
  from served s
  join questions q on q.id = s.question_id
  left join stats st on st.question_id = s.question_id
  left join top t on t.question_id = s.question_id
  order by s.asked_on desc
  limit greatest(1, least(coalesce(p_limit, 400), 400));
$$;

-- A thread's heading. For a statement not yet asked, is_open is false and
-- nothing about it is returned.
create or replace function get_thread_meta(p_question_id uuid)
returns table (
  question_id uuid,
  question text,
  category text,
  rotation_position integer,
  stance_enabled boolean,
  stance_label_low text,
  stance_label_high text,
  asked_on date,
  is_open boolean,
  is_today boolean,
  comment_count bigint,
  participant_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with served as (
    select s.asked_on from private.served_questions() s where s.question_id = p_question_id
  )
  select p_question_id,
    q.question, q.category, q.rotation_position,
    q.stance_enabled, q.stance_label_low, q.stance_label_high,
    (select asked_on from served),
    true,
    (select asked_on from served) = timezone('Asia/Dubai', now())::date,
    (select count(*) from comments c where c.question_id = q.id and c.status = 'visible'),
    (select count(distinct c.author_id) from comments c where c.question_id = q.id and c.status = 'visible')
  from questions q
  where q.id = p_question_id and exists (select 1 from served)
  union all
  select p_question_id, null, null, null, null, null, null, null, false, false, 0, 0
  where not exists (select 1 from served);
$$;

-- Every comment in a thread. Comments that are gone come back without author
-- or text, so the page can keep their replies in place; an author still sees
-- their own comment while reports have it hidden.
create or replace function get_thread(p_question_id uuid)
returns table (
  id uuid,
  parent_id uuid,
  author_handle text,
  author_slug text,
  author_karma bigint,
  body text,
  stance smallint,
  status text,
  depth smallint,
  ups integer,
  downs integer,
  deltas integer,
  my_vote smallint,
  my_delta boolean,
  is_mine boolean,
  created_at timestamptz,
  edited_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with thread as (
    select c.*,
      (c.status = 'visible' or (c.status = 'hidden' and c.author_id = auth.uid())) as readable
    from comments c
    where c.question_id = p_question_id
      and (select private.question_is_open(p_question_id))
    order by c.created_at
    limit 2000
  ),
  author_karma as (
    select l.user_id, sum(l.points)::bigint as karma
    from private.karma_ledger l
    where l.user_id in (select t.author_id from thread t)
    group by l.user_id
  )
  select t.id, t.parent_id,
    case when t.readable then p.handle end,
    case when t.readable then p.slug end,
    case when t.readable then coalesce(ak.karma, 0) end,
    case when t.readable then t.body end,
    case when t.readable then t.stance end,
    t.status, t.depth, t.ups, t.downs, t.deltas,
    (select v.value from comment_votes v where v.comment_id = t.id and v.voter_id = auth.uid()),
    exists (select 1 from comment_deltas d where d.comment_id = t.id and d.giver_id = auth.uid()),
    coalesce(t.author_id = auth.uid(), false),
    t.created_at, t.edited_at
  from thread t
  left join profiles p on p.id = t.author_id
  left join author_karma ak on ak.user_id = t.author_id;
$$;

create or replace function leaderboard(p_period text default 'week', p_limit integer default 50)
returns table (
  rank bigint,
  handle text,
  slug text,
  karma bigint,
  comment_count bigint,
  delta_count bigint,
  total_karma bigint,
  is_me boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with totals as (
    select l.user_id,
      sum(l.points)::bigint as karma,
      count(*) filter (where l.kind = 'delta') as delta_count
    from private.karma_ledger l
    where l.earned_at >= private.period_start(p_period)
    group by l.user_id
    having sum(l.points) > 0
  ),
  all_time as (
    select l.user_id, sum(l.points)::bigint as karma
    from private.karma_ledger l
    where l.user_id in (select t.user_id from totals t)
    group by l.user_id
  ),
  activity as (
    select c.author_id, count(*) as n
    from comments c
    where c.status = 'visible' and c.created_at >= private.period_start(p_period)
    group by c.author_id
  ),
  ranked as (
    select rank() over (order by t.karma desc) as rank,
      p.handle, p.slug, t.karma, coalesce(a.n, 0) as comment_count, t.delta_count,
      coalesce(alltime.karma, 0) as total_karma,
      coalesce(t.user_id = auth.uid(), false) as is_me
    from totals t
    join profiles p on p.id = t.user_id
    left join activity a on a.author_id = t.user_id
    left join all_time alltime on alltime.user_id = t.user_id
  )
  select * from ranked r
  where r.rank <= greatest(1, least(coalesce(p_limit, 50), 200)) or r.is_me
  order by r.rank, r.handle;
$$;

create or replace function get_profile(p_slug text)
returns table (
  handle text,
  slug text,
  joined_at timestamptz,
  karma bigint,
  week_karma bigint,
  comment_count bigint,
  delta_count bigint,
  discussion_count bigint,
  is_me boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select p.handle, p.slug, p.created_at,
    coalesce((select sum(l.points) from private.karma_ledger l where l.user_id = p.id), 0)::bigint,
    coalesce((select sum(l.points) from private.karma_ledger l
              where l.user_id = p.id and l.earned_at >= private.period_start('week')), 0)::bigint,
    (select count(*) from comments c where c.author_id = p.id and c.status = 'visible'),
    (select count(*) from private.karma_ledger l where l.user_id = p.id and l.kind = 'delta'),
    (select count(distinct c.question_id) from comments c where c.author_id = p.id and c.status = 'visible'),
    coalesce(p.id = auth.uid(), false)
  from profiles p
  where p.slug = lower(p_slug);
$$;

create or replace function profile_comments(p_slug text, p_limit integer default 30)
returns table (
  id uuid,
  question_id uuid,
  question text,
  rotation_position integer,
  body text,
  score integer,
  deltas integer,
  is_reply boolean,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.question_id, q.question, q.rotation_position, left(c.body, 600),
    c.ups - c.downs, c.deltas, c.parent_id is not null, c.created_at
  from comments c
  join profiles p on p.id = c.author_id
  join questions q on q.id = c.question_id
  where p.slug = lower(p_slug) and c.status = 'visible'
  order by c.created_at desc
  limit greatest(1, least(coalesce(p_limit, 30), 100));
$$;

-- ---------------------------------------------------------------------------
-- Writing
-- ---------------------------------------------------------------------------

create or replace function private.require_profile()
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sign in to take part.' using errcode = '28000';
  end if;
  if not exists (select 1 from profiles p where p.id = v_uid) then
    perform ensure_profile();
  end if;
  return v_uid;
end;
$$;

create or replace function post_comment(
  p_question_id uuid,
  p_parent_id uuid,
  p_body text,
  p_stance smallint default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_uid uuid := private.require_profile();
  v_body text := btrim(coalesce(p_body, ''));
  v_depth smallint := 0;
  v_parent comments%rowtype;
  v_id uuid;
begin
  if char_length(v_body) < 2 then
    raise exception 'Write a little more before posting.';
  end if;
  if char_length(v_body) > 4000 then
    raise exception 'Keep it under 4,000 characters.';
  end if;
  if p_stance is not null and p_stance not between -2 and 2 then
    raise exception 'That stance is not on the scale.';
  end if;
  if not private.question_is_open(p_question_id) then
    raise exception 'This discussion is not open.';
  end if;

  if p_parent_id is not null then
    select * into v_parent from comments c where c.id = p_parent_id;
    if not found or v_parent.question_id <> p_question_id or v_parent.status <> 'visible' then
      raise exception 'That comment can no longer be replied to.';
    end if;
    if v_parent.depth >= 24 then
      raise exception 'This thread is as deep as it goes. Reply further up.';
    end if;
    v_depth := v_parent.depth + 1;
  end if;

  if exists (
    select 1 from comments c
    where c.author_id = v_uid and c.created_at > now() - interval '15 seconds'
  ) then
    raise exception 'Slow down a little. Try again in a few seconds.';
  end if;
  if (
    select count(*) from comments c
    where c.author_id = v_uid and c.created_at > now() - interval '1 day'
  ) >= 60 then
    raise exception 'That is the most anyone can post in a day. Come back tomorrow.';
  end if;

  insert into comments (question_id, parent_id, author_id, body, stance, depth)
  values (p_question_id, p_parent_id, v_uid, v_body, p_stance, v_depth)
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function edit_comment(p_comment_id uuid, p_body text)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_body text := btrim(coalesce(p_body, ''));
begin
  if char_length(v_body) < 2 then
    raise exception 'Write a little more before saving.';
  end if;
  if char_length(v_body) > 4000 then
    raise exception 'Keep it under 4,000 characters.';
  end if;

  update comments
  set body = v_body, edited_at = now()
  where id = p_comment_id and author_id = auth.uid() and status = 'visible';

  if not found then
    raise exception 'That comment cannot be edited.';
  end if;
end;
$$;

create or replace function delete_comment(p_comment_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  update comments
  set status = 'deleted', body = '', edited_at = now()
  where id = p_comment_id and author_id = auth.uid() and status in ('visible', 'hidden');

  if not found then
    raise exception 'That comment cannot be deleted.';
  end if;
end;
$$;

-- p_value is 1, -1, or 0 to take a vote back.
create or replace function vote_comment(p_comment_id uuid, p_value smallint)
returns table (ups integer, downs integer, my_vote smallint)
language plpgsql
volatile
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_uid uuid := private.require_profile();
  v_author uuid;
begin
  if p_value not in (-1, 0, 1) then
    raise exception 'A vote is up, down, or nothing.';
  end if;

  select c.author_id into v_author from comments c where c.id = p_comment_id and c.status = 'visible';
  if not found then
    raise exception 'That comment is no longer here.';
  end if;
  if v_author = v_uid then
    raise exception 'You cannot vote on your own comment.';
  end if;

  if p_value = 0 then
    delete from comment_votes v where v.comment_id = p_comment_id and v.voter_id = v_uid;
  else
    insert into comment_votes (comment_id, voter_id, value)
    values (p_comment_id, v_uid, p_value)
    on conflict (comment_id, voter_id) do update set value = excluded.value, created_at = now();
  end if;

  return query
  select c.ups, c.downs,
    (select v.value from comment_votes v where v.comment_id = c.id and v.voter_id = v_uid)
  from comments c
  where c.id = p_comment_id;
end;
$$;

-- Gives your Δ for this statement to a comment, moves it there from another
-- comment, or takes it back when it is already there.
create or replace function award_delta(p_comment_id uuid)
returns table (deltas integer, my_delta boolean)
language plpgsql
volatile
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_uid uuid := private.require_profile();
  v_comment comments%rowtype;
  v_current uuid;
begin
  select * into v_comment from comments c where c.id = p_comment_id and c.status = 'visible';
  if not found then
    raise exception 'That comment is no longer here.';
  end if;
  if v_comment.author_id = v_uid then
    raise exception 'You cannot change your own mind with your own comment.';
  end if;

  select d.comment_id into v_current
  from comment_deltas d
  where d.question_id = v_comment.question_id and d.giver_id = v_uid;

  if v_current = p_comment_id then
    delete from comment_deltas d
    where d.question_id = v_comment.question_id and d.giver_id = v_uid;
  elsif v_current is not null then
    update comment_deltas d
    set comment_id = p_comment_id, created_at = now()
    where d.question_id = v_comment.question_id and d.giver_id = v_uid;
  else
    insert into comment_deltas (question_id, giver_id, comment_id)
    values (v_comment.question_id, v_uid, p_comment_id);
  end if;

  return query
  select c.deltas,
    exists (select 1 from comment_deltas d where d.comment_id = c.id and d.giver_id = v_uid)
  from comments c
  where c.id = p_comment_id;
end;
$$;

-- Three reports from different people hide a comment until the team looks.
create or replace function report_comment(p_comment_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_uid uuid := private.require_profile();
begin
  insert into comment_reports (comment_id, reporter_id)
  select c.id, v_uid
  from comments c
  where c.id = p_comment_id and c.status = 'visible' and c.author_id is distinct from v_uid
  on conflict do nothing;

  if found then
    update comments
    set report_count = report_count + 1,
        status = case when report_count + 1 >= 3 then 'hidden' else status end
    where id = p_comment_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Your inbox: replies to your comments and Δs they earned, newest first. Who
-- gave a Δ is never shown.
-- ---------------------------------------------------------------------------

create or replace function my_activity(p_limit integer default 50)
returns table (
  kind text,
  comment_id uuid,
  question_id uuid,
  question text,
  rotation_position integer,
  actor_handle text,
  actor_slug text,
  excerpt text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select * from (
    select 'reply'::text, r.id, r.question_id, q.question, q.rotation_position,
      p.handle, p.slug, left(r.body, 200), r.created_at
    from comments mine
    join comments r on r.parent_id = mine.id
    join profiles p on p.id = r.author_id
    join questions q on q.id = r.question_id
    where mine.author_id = auth.uid()
      and r.status = 'visible'
      and r.author_id <> auth.uid()
    union all
    select 'delta'::text, mine.id, mine.question_id, q.question, q.rotation_position,
      null::text, null::text, left(mine.body, 200), d.created_at
    from comment_deltas d
    join comments mine on mine.id = d.comment_id
    join questions q on q.id = mine.question_id
    where mine.author_id = auth.uid()
      and mine.status in ('visible', 'deleted')
      and d.giver_id <> auth.uid()
  ) events
  order by 9 desc
  limit greatest(1, least(coalesce(p_limit, 50), 100));
$$;

-- ---------------------------------------------------------------------------
-- "Did you change your mind?": after reading a discussion, people can move
-- their stance. One row per person per statement keeps where they started and
-- where they are now; moving back to the start removes it.
-- ---------------------------------------------------------------------------

create table if not exists stance_shifts (
  question_id uuid not null references questions (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  from_stance smallint not null check (from_stance between -2 and 2),
  to_stance smallint not null check (to_stance between -2 and 2),
  updated_at timestamptz not null default now(),
  primary key (question_id, user_id)
);

alter table stance_shifts enable row level security;
revoke all on stance_shifts from anon, authenticated;

create or replace function record_stance_shift(p_question_id uuid, p_from smallint, p_to smallint)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_uid uuid := private.require_profile();
begin
  if p_from not between -2 and 2 or p_to not between -2 and 2 then
    raise exception 'That stance is not on the scale.';
  end if;
  if not private.question_is_open(p_question_id) then
    raise exception 'This discussion is not open.';
  end if;

  if p_from = p_to then
    delete from stance_shifts s where s.question_id = p_question_id and s.user_id = v_uid;
  else
    insert into stance_shifts (question_id, user_id, from_stance, to_stance)
    values (p_question_id, v_uid, p_from, p_to)
    on conflict (question_id, user_id)
    do update set to_stance = excluded.to_stance, updated_at = now();
  end if;
end;
$$;

create or replace function stance_shift_counts(p_question_id uuid)
returns table (moved bigint, toward_agree bigint, toward_disagree bigint)
language sql
stable
security definer
set search_path = public
as $$
  select count(*),
    count(*) filter (where s.to_stance > s.from_stance),
    count(*) filter (where s.to_stance < s.from_stance)
  from stance_shifts s
  where s.question_id = p_question_id and s.to_stance <> s.from_stance;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------

revoke all on all functions in schema private from public, anon, authenticated;

revoke all on function ensure_profile() from public, anon, authenticated;
revoke all on function my_profile() from public, anon, authenticated;
revoke all on function reroll_handle() from public, anon, authenticated;
revoke all on function discussion_index(integer) from public, anon, authenticated;
revoke all on function get_thread_meta(uuid) from public, anon, authenticated;
revoke all on function get_thread(uuid) from public, anon, authenticated;
revoke all on function leaderboard(text, integer) from public, anon, authenticated;
revoke all on function get_profile(text) from public, anon, authenticated;
revoke all on function profile_comments(text, integer) from public, anon, authenticated;
revoke all on function post_comment(uuid, uuid, text, smallint) from public, anon, authenticated;
revoke all on function edit_comment(uuid, text) from public, anon, authenticated;
revoke all on function delete_comment(uuid) from public, anon, authenticated;
revoke all on function vote_comment(uuid, smallint) from public, anon, authenticated;
revoke all on function award_delta(uuid) from public, anon, authenticated;
revoke all on function report_comment(uuid) from public, anon, authenticated;
revoke all on function my_activity(integer) from public, anon, authenticated;
revoke all on function record_stance_shift(uuid, smallint, smallint) from public, anon, authenticated;
revoke all on function stance_shift_counts(uuid) from public, anon, authenticated;

grant execute on function discussion_index(integer) to anon, authenticated;
grant execute on function get_thread_meta(uuid) to anon, authenticated;
grant execute on function get_thread(uuid) to anon, authenticated;
grant execute on function leaderboard(text, integer) to anon, authenticated;
grant execute on function get_profile(text) to anon, authenticated;
grant execute on function profile_comments(text, integer) to anon, authenticated;
grant execute on function stance_shift_counts(uuid) to anon, authenticated;

grant execute on function ensure_profile() to authenticated;
grant execute on function my_profile() to authenticated;
grant execute on function reroll_handle() to authenticated;
grant execute on function post_comment(uuid, uuid, text, smallint) to authenticated;
grant execute on function edit_comment(uuid, text) to authenticated;
grant execute on function delete_comment(uuid) to authenticated;
grant execute on function vote_comment(uuid, smallint) to authenticated;
grant execute on function award_delta(uuid) to authenticated;
grant execute on function report_comment(uuid) to authenticated;
grant execute on function my_activity(integer) to authenticated;
grant execute on function record_stance_shift(uuid, smallint, smallint) to authenticated;
