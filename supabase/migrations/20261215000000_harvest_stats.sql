-- AuraFarm · daily harvest statistics
-- Players are anonymous Supabase users (Auth › Anonymous sign-ins). The browser never reads
-- the results table: it calls two SECURITY DEFINER functions, which validate submissions and
-- return aggregates only.

-- Scoring rules, mirrored from src/config.ts by `npm run stats:seed` (never hand-edited).
create table if not exists public.scoring_config (
  version          int primary key,
  aura_per_answer  int  not null check (aura_per_answer > 0),
  answers_per_rank int  not null check (answers_per_rank > 0),
  rank_names       text[] not null check (array_length(rank_names, 1) >= 2)
);

-- One row per Daily Harvest: its schedule key, how many valid answers each season's
-- category has (a hard ceiling on each season's score), and when it is open.
create table if not exists public.daily_harvests (
  day            int primary key check (day >= 1),
  harvest_key    text not null,
  max_per_season int[] not null check (array_length(max_per_season, 1) = 4),
  opens_at       timestamptz not null,
  closes_at      timestamptz not null check (closes_at > opens_at)
);

create table if not exists public.harvest_results (
  id              uuid primary key,                    -- client result id (idempotency)
  player_id       uuid not null,                       -- auth.uid() of the anonymous player
  day             int  not null references public.daily_harvests (day),
  harvest_id      text generated always as ('d' || day) stored,
  total_correct   int  not null check (total_correct >= 0),
  total_aura      int  not null check (total_aura >= 0),
  final_rank      text not null,
  fall_correct    int  not null check (fall_correct >= 0),
  winter_correct  int  not null check (winter_correct >= 0),
  spring_correct  int  not null check (spring_correct >= 0),
  summer_correct  int  not null check (summer_correct >= 0),
  completed_at    timestamptz not null,
  submitted_at    timestamptz not null default now(),
  scoring_version int  not null references public.scoring_config (version),
  constraint one_result_per_player_per_harvest unique (player_id, day),
  constraint seasons_add_up check (fall_correct + winter_correct + spring_correct + summer_correct = total_correct)
);
-- (player_id, day) is indexed by the unique constraint; stats scan by day and score.
create index if not exists harvest_results_day_score on public.harvest_results (day, total_correct);

-- Submission attempts, for a simple per-player rate limit.
create table if not exists public.harvest_submit_attempts (
  player_id uuid not null,
  at        timestamptz not null default now()
);
create index if not exists harvest_submit_attempts_player_at on public.harvest_submit_attempts (player_id, at);

-- Nobody reads or writes these tables directly: RLS on, no policies, no grants.
alter table public.scoring_config          enable row level security;
alter table public.daily_harvests          enable row level security;
alter table public.harvest_results         enable row level security;
alter table public.harvest_submit_attempts enable row level security;
revoke all on public.scoring_config, public.daily_harvests, public.harvest_results, public.harvest_submit_attempts from anon, authenticated;

-- Rank index (0-based) for a score under a scoring version.
create or replace function public.harvest_rank_level(p_correct int, p_version int)
returns int language sql stable set search_path = public as $$
  select least(p_correct / c.answers_per_rank, array_length(c.rank_names, 1) - 1)
  from public.scoring_config c where c.version = p_version
$$;

-- Validate and store one result for one player. Internal: called by submit_harvest.
-- Raises SQLSTATE 22023 with a reason when the result breaks a rule.
create or replace function public.harvest_store_result(v_uid uuid, p_result jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day     int;
  v_seasons int[];
  v_total   int;
  v_aura    int;
  v_version int;
  v_done    timestamptz;
  v_id      uuid;
  h         public.daily_harvests;
  c         public.scoring_config;
  v_prev    int;
begin
  -- Shape.
  begin
    v_id      := (p_result ->> 'resultId')::uuid;
    v_day     := (p_result ->> 'day')::int;
    v_total   := (p_result ->> 'correct')::int;
    v_aura    := (p_result ->> 'aura')::int;
    v_version := (p_result ->> 'scoringVersion')::int;
    v_done    := to_timestamp(((p_result ->> 'completedAt')::bigint) / 1000.0);
    select array_agg(x::int order by ord) into v_seasons
      from jsonb_array_elements_text(p_result -> 'seasons') with ordinality as t(x, ord);
  exception when others then
    raise exception 'malformed result' using errcode = '22023';
  end;
  if v_id is null or v_day is null or v_total is null or v_aura is null or v_version is null or v_done is null then
    raise exception 'malformed result' using errcode = '22023';
  end if;

  -- Already submitted? Return the stored result untouched.
  select total_correct into v_prev from public.harvest_results where player_id = v_uid and day = v_day;
  if found then
    return jsonb_build_object('status', 'exists', 'correct', v_prev);
  end if;

  -- The Daily Harvest must exist, be open (or have closed within 3 days, for offline
  -- retries) and match the schedule key the client played.
  select * into h from public.daily_harvests where day = v_day;
  if not found or p_result ->> 'harvestId' is distinct from ('d' || v_day) or p_result ->> 'harvestKey' is distinct from h.harvest_key then
    raise exception 'unknown daily harvest' using errcode = '22023';
  end if;
  if now() < h.opens_at or now() > h.closes_at + interval '3 days' then
    raise exception 'daily harvest not open' using errcode = '22023';
  end if;
  if v_done < h.opens_at or v_done > least(now(), h.closes_at) + interval '10 minutes' then
    raise exception 'completion time outside the harvest' using errcode = '22023';
  end if;

  -- Scores.
  select * into c from public.scoring_config where version = v_version;
  if not found or v_version <> (select max(version) from public.scoring_config) then
    raise exception 'unknown scoring version' using errcode = '22023';
  end if;
  if coalesce(array_length(v_seasons, 1), 0) <> 4 then
    raise exception 'need four seasons' using errcode = '22023';
  end if;
  for i in 1..4 loop
    if v_seasons[i] < 0 or v_seasons[i] > h.max_per_season[i] then
      raise exception 'season score out of range' using errcode = '22023';
    end if;
  end loop;
  if v_seasons[1] + v_seasons[2] + v_seasons[3] + v_seasons[4] <> v_total then
    raise exception 'seasons do not add up' using errcode = '22023';
  end if;
  if v_aura <> v_total * c.aura_per_answer then
    raise exception 'aura does not match scoring' using errcode = '22023';
  end if;
  if p_result ->> 'rank' is distinct from c.rank_names[public.harvest_rank_level(v_total, v_version) + 1] then
    raise exception 'rank does not match score' using errcode = '22023';
  end if;

  insert into public.harvest_results (
    id, player_id, day, total_correct, total_aura, final_rank,
    fall_correct, winter_correct, spring_correct, summer_correct, completed_at, scoring_version
  ) values (
    v_id, v_uid, v_day, v_total, v_aura, p_result ->> 'rank',
    v_seasons[1], v_seasons[2], v_seasons[3], v_seasons[4], v_done, v_version
  ) on conflict do nothing;
  if not found then
    return jsonb_build_object('status', 'exists');
  end if;
  return jsonb_build_object('status', 'stored', 'correct', v_total);
end;
$$;

-- Store one completed harvest for the signed-in (anonymous) player. Idempotent: a second
-- call for the same player and day returns {"status":"exists"} and changes nothing.
-- Returns {"status":"stored"|"exists"|"rejected"|"limited", ...}. Rejections are returned
-- rather than raised so the rate-limit bookkeeping below is kept.
create or replace function public.submit_harvest(p_result jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'sign in required' using errcode = '28000';
  end if;

  -- Rate limit: at most 10 submission attempts per player per minute.
  delete from public.harvest_submit_attempts where at < now() - interval '10 minutes';
  if (select count(*) from public.harvest_submit_attempts where player_id = v_uid and at > now() - interval '1 minute') >= 10 then
    return jsonb_build_object('status', 'limited', 'error', 'too many submissions, try again shortly');
  end if;
  insert into public.harvest_submit_attempts (player_id) values (v_uid);

  begin
    return public.harvest_store_result(v_uid, p_result);
  exception when sqlstate '22023' or sqlstate '22P02' or sqlstate '22003' then
    return jsonb_build_object('status', 'rejected', 'error', sqlerrm);
  end;
end;
$$;

-- Aggregate statistics for one Daily Harvest, from the caller's point of view.
-- Returns counts per exact score and per rank, never individual rows or player ids.
create or replace function public.harvest_stats(p_harvest_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_day     int;
  v_version int := (select max(version) from public.scoring_config);
  v_ranks   int := (select array_length(rank_names, 1) from public.scoring_config where version = v_version);
  v_mine    int;
  v_total   int;
  v_below   int;
  v_equal   int;
  v_above   int;
begin
  if p_harvest_id !~ '^d[0-9]{1,6}$' then
    raise exception 'unknown daily harvest' using errcode = '22023';
  end if;
  v_day := substring(p_harvest_id from 2)::int;
  if not exists (select 1 from public.daily_harvests where day = v_day) then
    raise exception 'unknown daily harvest' using errcode = '22023';
  end if;

  select total_correct into v_mine from public.harvest_results where day = v_day and player_id = auth.uid();
  select count(*),
         count(*) filter (where total_correct < v_mine),
         count(*) filter (where total_correct = v_mine),
         count(*) filter (where total_correct > v_mine)
    into v_total, v_below, v_equal, v_above
    from public.harvest_results where day = v_day;

  return jsonb_build_object(
    'harvest_id', p_harvest_id,
    'total', v_total,
    'score_counts', coalesce((
      select jsonb_object_agg(total_correct, n) from (
        select total_correct, count(*) as n from public.harvest_results where day = v_day group by total_correct
      ) s), '{}'::jsonb),
    'rank_counts', (
      select jsonb_agg(coalesce(n, 0) order by lvl) from generate_series(0, v_ranks - 1) lvl
      left join (
        select public.harvest_rank_level(total_correct, v_version) as l, count(*) as n
        from public.harvest_results where day = v_day group by 1
      ) r on r.l = lvl),
    'mean', (select avg(total_correct)::float from public.harvest_results where day = v_day),
    'mine', v_mine,
    -- Comparisons exclude the caller's own row.
    'below', case when v_mine is null then null else v_below end,
    'equal', case when v_mine is null then null else v_equal - 1 end,
    'above', case when v_mine is null then null else v_above end,
    'percentile', case when v_mine is null or v_total <= 1 then null
                       else round(100.0 * v_below / (v_total - 1), 2) end,
    'updated_at', (extract(epoch from now()) * 1000)::bigint
  );
end;
$$;

revoke all on function public.submit_harvest(jsonb), public.harvest_stats(text), public.harvest_rank_level(int, int), public.harvest_store_result(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.submit_harvest(jsonb), public.harvest_stats(text) to authenticated;
