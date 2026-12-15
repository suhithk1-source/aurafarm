-- AuraFarm statistics: paste this whole file into Supabase › SQL Editor › Run.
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
begin;
insert into public.scoring_config (version, aura_per_answer, answers_per_rank, rank_names) values (2, 100, 5, array['Aura Bankruptcy', 'Aura Peasant', 'Aura Apprentice', 'Aura Harvester', 'Aura Merchant', 'Aura Lord', 'Aura Emperor', 'Aura Messiah', 'The Chosen One'])
  on conflict (version) do update set aura_per_answer = excluded.aura_per_answer, answers_per_rank = excluded.answers_per_rank, rank_names = excluded.rank_names;
insert into public.daily_harvests (day, harvest_key, max_per_season, opens_at, closes_at) values
  (1, 't1', array[51, 11, 17, 10], '2026-12-01T00:00:00.000Z', '2026-12-02T00:00:00.000Z'),
  (2, 't2', array[151, 14, 17, 25], '2026-12-02T00:00:00.000Z', '2026-12-03T00:00:00.000Z'),
  (3, 't3', array[32, 12, 25, 18], '2026-12-03T00:00:00.000Z', '2026-12-04T00:00:00.000Z'),
  (4, 't4', array[38, 8, 14, 14], '2026-12-04T00:00:00.000Z', '2026-12-05T00:00:00.000Z'),
  (5, 't5', array[13, 7, 21, 47], '2026-12-05T00:00:00.000Z', '2026-12-06T00:00:00.000Z'),
  (6, 't6', array[12, 10, 8, 15], '2026-12-06T00:00:00.000Z', '2026-12-07T00:00:00.000Z'),
  (7, 't7', array[45, 23, 9, 35], '2026-12-07T00:00:00.000Z', '2026-12-08T00:00:00.000Z'),
  (8, 't8', array[31, 32, 50, 9], '2026-12-08T00:00:00.000Z', '2026-12-09T00:00:00.000Z'),
  (9, 't9', array[54, 66, 24, 20], '2026-12-09T00:00:00.000Z', '2026-12-10T00:00:00.000Z'),
  (10, 't10', array[118, 13, 13, 7], '2026-12-10T00:00:00.000Z', '2026-12-11T00:00:00.000Z'),
  (11, 't11', array[9, 13, 7, 13], '2026-12-11T00:00:00.000Z', '2026-12-12T00:00:00.000Z'),
  (12, 't12', array[30, 8, 35, 13], '2026-12-12T00:00:00.000Z', '2026-12-13T00:00:00.000Z'),
  (13, 't13', array[55, 31, 27, 7], '2026-12-13T00:00:00.000Z', '2026-12-14T00:00:00.000Z'),
  (14, 't14', array[30, 14, 49, 21], '2026-12-14T00:00:00.000Z', '2026-12-15T00:00:00.000Z'),
  (15, 't15', array[50, 20, 27, 28], '2026-12-15T00:00:00.000Z', '2026-12-16T00:00:00.000Z'),
  (16, 't16', array[64, 26, 14, 10], '2026-12-16T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  (17, 't17', array[11, 12, 19, 88], '2026-12-17T00:00:00.000Z', '2026-12-18T00:00:00.000Z'),
  (18, 't18', array[13, 18, 11, 37], '2026-12-18T00:00:00.000Z', '2026-12-19T00:00:00.000Z'),
  (19, 't19', array[9, 22, 8, 30], '2026-12-19T00:00:00.000Z', '2026-12-20T00:00:00.000Z'),
  (20, 't20', array[8, 7, 32, 12], '2026-12-20T00:00:00.000Z', '2026-12-21T00:00:00.000Z'),
  (21, 't21', array[7, 7, 41, 16], '2026-12-21T00:00:00.000Z', '2026-12-22T00:00:00.000Z'),
  (22, 't22', array[12, 11, 20, 14], '2026-12-22T00:00:00.000Z', '2026-12-23T00:00:00.000Z'),
  (23, 't23', array[38, 12, 10, 25], '2026-12-23T00:00:00.000Z', '2026-12-24T00:00:00.000Z'),
  (24, 't24', array[151, 18, 18, 23], '2026-12-24T00:00:00.000Z', '2026-12-25T00:00:00.000Z'),
  (25, 't25', array[32, 53, 39, 12], '2026-12-25T00:00:00.000Z', '2026-12-26T00:00:00.000Z'),
  (26, 't26', array[12, 7, 8, 22], '2026-12-26T00:00:00.000Z', '2026-12-27T00:00:00.000Z'),
  (27, 't27', array[12, 14, 20, 6], '2026-12-27T00:00:00.000Z', '2026-12-28T00:00:00.000Z'),
  (28, 't28', array[13, 27, 17, 13], '2026-12-28T00:00:00.000Z', '2026-12-29T00:00:00.000Z'),
  (29, 't29', array[45, 10, 17, 10], '2026-12-29T00:00:00.000Z', '2026-12-30T00:00:00.000Z'),
  (30, 't30', array[30, 7, 25, 18], '2026-12-30T00:00:00.000Z', '2026-12-31T00:00:00.000Z'),
  (31, 't31', array[118, 8, 9, 15], '2026-12-31T00:00:00.000Z', '2027-01-01T00:00:00.000Z'),
  (32, 't32', array[51, 66, 35, 47], '2027-01-01T00:00:00.000Z', '2027-01-02T00:00:00.000Z'),
  (33, 't33', array[31, 32, 13, 9], '2027-01-02T00:00:00.000Z', '2027-01-03T00:00:00.000Z'),
  (34, 't34', array[30, 26, 50, 7], '2027-01-03T00:00:00.000Z', '2027-01-04T00:00:00.000Z'),
  (35, 't35', array[50, 23, 24, 25], '2027-01-04T00:00:00.000Z', '2027-01-05T00:00:00.000Z'),
  (36, 't36', array[64, 13, 14, 14], '2027-01-05T00:00:00.000Z', '2027-01-06T00:00:00.000Z'),
  (37, 't37', array[9, 8, 21, 20], '2027-01-06T00:00:00.000Z', '2027-01-07T00:00:00.000Z'),
  (38, 't38', array[55, 18, 49, 35], '2027-01-07T00:00:00.000Z', '2027-01-08T00:00:00.000Z'),
  (39, 't39', array[12, 13, 7, 13], '2027-01-08T00:00:00.000Z', '2027-01-09T00:00:00.000Z'),
  (40, 't40', array[54, 12, 27, 7], '2027-01-09T00:00:00.000Z', '2027-01-10T00:00:00.000Z'),
  (41, 't41', array[8, 31, 27, 13], '2027-01-10T00:00:00.000Z', '2027-01-11T00:00:00.000Z'),
  (42, 't42', array[13, 14, 8, 28], '2027-01-11T00:00:00.000Z', '2027-01-12T00:00:00.000Z'),
  (43, 't43', array[11, 20, 19, 10], '2027-01-12T00:00:00.000Z', '2027-01-13T00:00:00.000Z'),
  (44, 't44', array[9, 12, 20, 21], '2027-01-13T00:00:00.000Z', '2027-01-14T00:00:00.000Z'),
  (45, 't45', array[7, 11, 14, 30], '2027-01-14T00:00:00.000Z', '2027-01-15T00:00:00.000Z'),
  (46, 't46', array[151, 22, 41, 37], '2027-01-15T00:00:00.000Z', '2027-01-16T00:00:00.000Z'),
  (47, 't47', array[32, 7, 11, 88], '2027-01-16T00:00:00.000Z', '2027-01-17T00:00:00.000Z'),
  (48, 't48', array[12, 7, 39, 16], '2027-01-17T00:00:00.000Z', '2027-01-18T00:00:00.000Z'),
  (49, 't49', array[13, 14, 32, 25], '2027-01-18T00:00:00.000Z', '2027-01-19T00:00:00.000Z'),
  (50, 't50', array[45, 32, 10, 12], '2027-01-19T00:00:00.000Z', '2027-01-20T00:00:00.000Z'),
  (51, 't51', array[38, 27, 18, 12], '2027-01-20T00:00:00.000Z', '2027-01-21T00:00:00.000Z'),
  (52, 't52', array[30, 7, 17, 14], '2027-01-21T00:00:00.000Z', '2027-01-22T00:00:00.000Z'),
  (53, 't53', array[118, 7, 25, 6], '2027-01-22T00:00:00.000Z', '2027-01-23T00:00:00.000Z'),
  (54, 't54', array[31, 18, 8, 22], '2027-01-23T00:00:00.000Z', '2027-01-24T00:00:00.000Z'),
  (55, 't55', array[50, 53, 13, 23], '2027-01-24T00:00:00.000Z', '2027-01-25T00:00:00.000Z'),
  (56, 't56', array[9, 10, 20, 15], '2027-01-25T00:00:00.000Z', '2027-01-26T00:00:00.000Z'),
  (57, 't57', array[64, 8, 17, 13], '2027-01-26T00:00:00.000Z', '2027-01-27T00:00:00.000Z'),
  (58, 't58', array[30, 26, 50, 9], '2027-01-27T00:00:00.000Z', '2027-01-28T00:00:00.000Z'),
  (59, 't59', array[12, 18, 9, 10], '2027-01-28T00:00:00.000Z', '2027-01-29T00:00:00.000Z'),
  (60, 't60', array[12, 66, 7, 18], '2027-01-29T00:00:00.000Z', '2027-01-30T00:00:00.000Z'),
  (61, 't61', array[8, 31, 21, 47], '2027-01-30T00:00:00.000Z', '2027-01-31T00:00:00.000Z'),
  (62, 't62', array[51, 8, 24, 25], '2027-01-31T00:00:00.000Z', '2027-02-01T00:00:00.000Z'),
  (63, 't63', array[7, 13, 35, 7], '2027-02-01T00:00:00.000Z', '2027-02-02T00:00:00.000Z'),
  (64, 't64', array[13, 12, 14, 35], '2027-02-02T00:00:00.000Z', '2027-02-03T00:00:00.000Z'),
  (65, 't65', array[11, 23, 20, 14], '2027-02-03T00:00:00.000Z', '2027-02-04T00:00:00.000Z'),
  (66, 't66', array[151, 20, 27, 20], '2027-02-04T00:00:00.000Z', '2027-02-05T00:00:00.000Z'),
  (67, 't67', array[45, 13, 8, 13], '2027-02-05T00:00:00.000Z', '2027-02-06T00:00:00.000Z'),
  (68, 't68', array[13, 12, 14, 7], '2027-02-06T00:00:00.000Z', '2027-02-07T00:00:00.000Z'),
  (69, 't69', array[55, 14, 49, 28], '2027-02-07T00:00:00.000Z', '2027-02-08T00:00:00.000Z'),
  (70, 't70', array[30, 14, 27, 13], '2027-02-08T00:00:00.000Z', '2027-02-09T00:00:00.000Z'),
  (71, 't71', array[118, 7, 19, 30], '2027-02-09T00:00:00.000Z', '2027-02-10T00:00:00.000Z'),
  (72, 't72', array[32, 7, 11, 21], '2027-02-10T00:00:00.000Z', '2027-02-11T00:00:00.000Z'),
  (73, 't73', array[50, 11, 10, 10], '2027-02-11T00:00:00.000Z', '2027-02-12T00:00:00.000Z'),
  (74, 't74', array[12, 7, 18, 16], '2027-02-12T00:00:00.000Z', '2027-02-13T00:00:00.000Z'),
  (75, 't75', array[54, 26, 41, 37], '2027-02-13T00:00:00.000Z', '2027-02-14T00:00:00.000Z'),
  (76, 't76', array[31, 22, 8, 88], '2027-02-14T00:00:00.000Z', '2027-02-15T00:00:00.000Z'),
  (77, 't77', array[9, 7, 13, 12], '2027-02-15T00:00:00.000Z', '2027-02-16T00:00:00.000Z'),
  (78, 't78', array[9, 10, 17, 25], '2027-02-16T00:00:00.000Z', '2027-02-17T00:00:00.000Z'),
  (79, 't79', array[38, 18, 39, 23], '2027-02-17T00:00:00.000Z', '2027-02-18T00:00:00.000Z'),
  (80, 't80', array[12, 31, 32, 22], '2027-02-18T00:00:00.000Z', '2027-02-19T00:00:00.000Z'),
  (81, 't81', array[51, 32, 7, 13], '2027-02-19T00:00:00.000Z', '2027-02-20T00:00:00.000Z'),
  (82, 't82', array[30, 8, 25, 15], '2027-02-20T00:00:00.000Z', '2027-02-21T00:00:00.000Z'),
  (83, 't83', array[8, 27, 9, 12], '2027-02-21T00:00:00.000Z', '2027-02-22T00:00:00.000Z'),
  (84, 't84', array[64, 18, 20, 14], '2027-02-22T00:00:00.000Z', '2027-02-23T00:00:00.000Z'),
  (85, 't85', array[7, 8, 24, 18], '2027-02-23T00:00:00.000Z', '2027-02-24T00:00:00.000Z'),
  (86, 't86', array[13, 20, 21, 6], '2027-02-24T00:00:00.000Z', '2027-02-25T00:00:00.000Z'),
  (87, 't87', array[13, 13, 17, 47], '2027-02-25T00:00:00.000Z', '2027-02-26T00:00:00.000Z'),
  (88, 't88', array[45, 66, 50, 9], '2027-02-26T00:00:00.000Z', '2027-02-27T00:00:00.000Z'),
  (89, 't89', array[151, 53, 35, 14], '2027-02-27T00:00:00.000Z', '2027-02-28T00:00:00.000Z'),
  (90, 't90', array[11, 12, 14, 10], '2027-02-28T00:00:00.000Z', '2027-03-01T00:00:00.000Z'),
  (91, 't91', array[32, 12, 14, 7], '2027-03-01T00:00:00.000Z', '2027-03-02T00:00:00.000Z'),
  (92, 't92', array[118, 13, 8, 7], '2027-03-02T00:00:00.000Z', '2027-03-03T00:00:00.000Z'),
  (93, 't93', array[12, 7, 20, 25], '2027-03-03T00:00:00.000Z', '2027-03-04T00:00:00.000Z'),
  (94, 't94', array[50, 7, 19, 35], '2027-03-04T00:00:00.000Z', '2027-03-05T00:00:00.000Z'),
  (95, 't95', array[30, 26, 49, 13], '2027-03-05T00:00:00.000Z', '2027-03-06T00:00:00.000Z'),
  (96, 't96', array[9, 14, 27, 13], '2027-03-06T00:00:00.000Z', '2027-03-07T00:00:00.000Z'),
  (97, 't97', array[12, 23, 27, 28], '2027-03-07T00:00:00.000Z', '2027-03-08T00:00:00.000Z'),
  (98, 't98', array[12, 14, 8, 20], '2027-03-08T00:00:00.000Z', '2027-03-09T00:00:00.000Z'),
  (99, 't99', array[31, 22, 13, 10], '2027-03-09T00:00:00.000Z', '2027-03-10T00:00:00.000Z'),
  (100, 't100', array[30, 10, 10, 21], '2027-03-10T00:00:00.000Z', '2027-03-11T00:00:00.000Z'),
  (101, 't101', array[55, 7, 17, 30], '2027-03-11T00:00:00.000Z', '2027-03-12T00:00:00.000Z'),
  (102, 't102', array[54, 11, 18, 37], '2027-03-12T00:00:00.000Z', '2027-03-13T00:00:00.000Z'),
  (103, 't103', array[38, 32, 39, 16], '2027-03-13T00:00:00.000Z', '2027-03-14T00:00:00.000Z'),
  (104, 't104', array[7, 31, 11, 88], '2027-03-14T00:00:00.000Z', '2027-03-15T00:00:00.000Z'),
  (105, 't105', array[8, 7, 41, 12], '2027-03-15T00:00:00.000Z', '2027-03-16T00:00:00.000Z'),
  (106, 't106', array[13, 18, 7, 12], '2027-03-16T00:00:00.000Z', '2027-03-17T00:00:00.000Z'),
  (107, 't107', array[45, 8, 32, 25], '2027-03-17T00:00:00.000Z', '2027-03-18T00:00:00.000Z'),
  (108, 't108', array[64, 27, 24, 23], '2027-03-18T00:00:00.000Z', '2027-03-19T00:00:00.000Z'),
  (109, 't109', array[9, 8, 9, 13], '2027-03-19T00:00:00.000Z', '2027-03-20T00:00:00.000Z'),
  (110, 't110', array[32, 18, 25, 14], '2027-03-20T00:00:00.000Z', '2027-03-21T00:00:00.000Z'),
  (111, 't111', array[13, 66, 50, 18], '2027-03-21T00:00:00.000Z', '2027-03-22T00:00:00.000Z'),
  (112, 't112', array[118, 12, 20, 15], '2027-03-22T00:00:00.000Z', '2027-03-23T00:00:00.000Z'),
  (113, 't113', array[151, 13, 21, 22], '2027-03-23T00:00:00.000Z', '2027-03-24T00:00:00.000Z'),
  (114, 't114', array[50, 20, 35, 9], '2027-03-24T00:00:00.000Z', '2027-03-25T00:00:00.000Z'),
  (115, 't115', array[11, 12, 14, 47], '2027-03-25T00:00:00.000Z', '2027-03-26T00:00:00.000Z'),
  (116, 't116', array[9, 13, 17, 7], '2027-03-26T00:00:00.000Z', '2027-03-27T00:00:00.000Z'),
  (117, 't117', array[30, 26, 14, 14], '2027-03-27T00:00:00.000Z', '2027-03-28T00:00:00.000Z'),
  (118, 't118', array[30, 53, 8, 25], '2027-03-28T00:00:00.000Z', '2027-03-29T00:00:00.000Z'),
  (119, 't119', array[12, 7, 27, 6], '2027-03-29T00:00:00.000Z', '2027-03-30T00:00:00.000Z'),
  (120, 't120', array[51, 7, 8, 13], '2027-03-30T00:00:00.000Z', '2027-03-31T00:00:00.000Z'),
  (121, 't121', array[31, 22, 27, 10], '2027-03-31T00:00:00.000Z', '2027-04-01T00:00:00.000Z'),
  (122, 't122', array[8, 14, 19, 35], '2027-04-01T00:00:00.000Z', '2027-04-02T00:00:00.000Z'),
  (123, 't123', array[12, 7, 20, 13], '2027-04-02T00:00:00.000Z', '2027-04-03T00:00:00.000Z'),
  (124, 't124', array[7, 14, 17, 20], '2027-04-03T00:00:00.000Z', '2027-04-04T00:00:00.000Z'),
  (125, 't125', array[45, 10, 18, 7], '2027-04-04T00:00:00.000Z', '2027-04-05T00:00:00.000Z'),
  (126, 't126', array[12, 11, 13, 28], '2027-04-05T00:00:00.000Z', '2027-04-06T00:00:00.000Z'),
  (127, 't127', array[32, 23, 49, 21], '2027-04-06T00:00:00.000Z', '2027-04-07T00:00:00.000Z'),
  (128, 't128', array[55, 32, 39, 88], '2027-04-07T00:00:00.000Z', '2027-04-08T00:00:00.000Z'),
  (129, 't129', array[54, 31, 7, 37], '2027-04-08T00:00:00.000Z', '2027-04-09T00:00:00.000Z'),
  (130, 't130', array[38, 8, 10, 10], '2027-04-09T00:00:00.000Z', '2027-04-10T00:00:00.000Z'),
  (131, 't131', array[64, 8, 41, 16], '2027-04-10T00:00:00.000Z', '2027-04-11T00:00:00.000Z'),
  (132, 't132', array[13, 20, 11, 30], '2027-04-11T00:00:00.000Z', '2027-04-12T00:00:00.000Z'),
  (133, 't133', array[118, 18, 9, 12], '2027-04-12T00:00:00.000Z', '2027-04-13T00:00:00.000Z'),
  (134, 't134', array[50, 18, 32, 12], '2027-04-13T00:00:00.000Z', '2027-04-14T00:00:00.000Z'),
  (135, 't135', array[151, 66, 25, 14], '2027-04-14T00:00:00.000Z', '2027-04-15T00:00:00.000Z'),
  (136, 't136', array[9, 7, 35, 25], '2027-04-15T00:00:00.000Z', '2027-04-16T00:00:00.000Z'),
  (137, 't137', array[13, 13, 24, 18], '2027-04-16T00:00:00.000Z', '2027-04-17T00:00:00.000Z'),
  (138, 't138', array[11, 27, 20, 13], '2027-04-17T00:00:00.000Z', '2027-04-18T00:00:00.000Z'),
  (139, 't139', array[12, 53, 50, 22], '2027-04-18T00:00:00.000Z', '2027-04-19T00:00:00.000Z'),
  (140, 't140', array[31, 12, 17, 23], '2027-04-19T00:00:00.000Z', '2027-04-20T00:00:00.000Z'),
  (141, 't141', array[30, 13, 8, 9], '2027-04-20T00:00:00.000Z', '2027-04-21T00:00:00.000Z'),
  (142, 't142', array[12, 12, 21, 47], '2027-04-21T00:00:00.000Z', '2027-04-22T00:00:00.000Z'),
  (143, 't143', array[30, 7, 27, 6], '2027-04-22T00:00:00.000Z', '2027-04-23T00:00:00.000Z'),
  (144, 't144', array[7, 7, 27, 15], '2027-04-23T00:00:00.000Z', '2027-04-24T00:00:00.000Z'),
  (145, 't145', array[8, 26, 14, 7], '2027-04-24T00:00:00.000Z', '2027-04-25T00:00:00.000Z'),
  (146, 't146', array[9, 7, 8, 10], '2027-04-25T00:00:00.000Z', '2027-04-26T00:00:00.000Z'),
  (147, 't147', array[45, 10, 14, 35], '2027-04-26T00:00:00.000Z', '2027-04-27T00:00:00.000Z'),
  (148, 't148', array[32, 22, 17, 14], '2027-04-27T00:00:00.000Z', '2027-04-28T00:00:00.000Z'),
  (149, 't149', array[38, 14, 20, 13], '2027-04-28T00:00:00.000Z', '2027-04-29T00:00:00.000Z'),
  (150, 't150', array[50, 8, 19, 25], '2027-04-29T00:00:00.000Z', '2027-04-30T00:00:00.000Z'),
  (151, 't151', array[9, 11, 13, 7], '2027-04-30T00:00:00.000Z', '2027-05-01T00:00:00.000Z'),
  (152, 't152', array[118, 23, 7, 20], '2027-05-01T00:00:00.000Z', '2027-05-02T00:00:00.000Z'),
  (153, 't153', array[64, 14, 39, 13], '2027-05-02T00:00:00.000Z', '2027-05-03T00:00:00.000Z'),
  (154, 't154', array[51, 32, 49, 28], '2027-05-03T00:00:00.000Z', '2027-05-04T00:00:00.000Z'),
  (155, 't155', array[13, 18, 41, 88], '2027-05-04T00:00:00.000Z', '2027-05-05T00:00:00.000Z'),
  (156, 't156', array[31, 8, 18, 16], '2027-05-05T00:00:00.000Z', '2027-05-06T00:00:00.000Z'),
  (157, 't157', array[12, 18, 10, 30], '2027-05-06T00:00:00.000Z', '2027-05-07T00:00:00.000Z'),
  (158, 't158', array[12, 20, 9, 21], '2027-05-07T00:00:00.000Z', '2027-05-08T00:00:00.000Z'),
  (159, 't159', array[55, 31, 24, 37], '2027-05-08T00:00:00.000Z', '2027-05-09T00:00:00.000Z'),
  (160, 't160', array[151, 13, 35, 14], '2027-05-09T00:00:00.000Z', '2027-05-10T00:00:00.000Z'),
  (161, 't161', array[12, 53, 25, 25], '2027-05-10T00:00:00.000Z', '2027-05-11T00:00:00.000Z'),
  (162, 't162', array[30, 12, 11, 10], '2027-05-11T00:00:00.000Z', '2027-05-12T00:00:00.000Z'),
  (163, 't163', array[13, 66, 32, 13], '2027-05-12T00:00:00.000Z', '2027-05-13T00:00:00.000Z'),
  (164, 't164', array[8, 7, 20, 12], '2027-05-13T00:00:00.000Z', '2027-05-14T00:00:00.000Z'),
  (165, 't165', array[7, 13, 17, 23], '2027-05-14T00:00:00.000Z', '2027-05-15T00:00:00.000Z'),
  (166, 't166', array[11, 27, 50, 22], '2027-05-15T00:00:00.000Z', '2027-05-16T00:00:00.000Z'),
  (167, 't167', array[54, 10, 8, 12], '2027-05-16T00:00:00.000Z', '2027-05-17T00:00:00.000Z'),
  (168, 't168', array[30, 7, 27, 18], '2027-05-17T00:00:00.000Z', '2027-05-18T00:00:00.000Z'),
  (169, 't169', array[45, 12, 14, 47], '2027-05-18T00:00:00.000Z', '2027-05-19T00:00:00.000Z'),
  (170, 't170', array[32, 7, 27, 6], '2027-05-19T00:00:00.000Z', '2027-05-20T00:00:00.000Z'),
  (171, 't171', array[38, 26, 14, 10], '2027-05-20T00:00:00.000Z', '2027-05-21T00:00:00.000Z'),
  (172, 't172', array[50, 7, 21, 7], '2027-05-21T00:00:00.000Z', '2027-05-22T00:00:00.000Z'),
  (173, 't173', array[9, 8, 8, 9], '2027-05-22T00:00:00.000Z', '2027-05-23T00:00:00.000Z'),
  (174, 't174', array[118, 14, 7, 15], '2027-05-23T00:00:00.000Z', '2027-05-24T00:00:00.000Z'),
  (175, 't175', array[31, 23, 13, 14], '2027-05-24T00:00:00.000Z', '2027-05-25T00:00:00.000Z'),
  (176, 't176', array[12, 11, 17, 13], '2027-05-25T00:00:00.000Z', '2027-05-26T00:00:00.000Z'),
  (177, 't177', array[13, 18, 19, 35], '2027-05-26T00:00:00.000Z', '2027-05-27T00:00:00.000Z'),
  (178, 't178', array[64, 12, 20, 7], '2027-05-27T00:00:00.000Z', '2027-05-28T00:00:00.000Z'),
  (179, 't179', array[12, 22, 41, 25], '2027-05-28T00:00:00.000Z', '2027-05-29T00:00:00.000Z'),
  (180, 't180', array[7, 8, 10, 20], '2027-05-29T00:00:00.000Z', '2027-05-30T00:00:00.000Z'),
  (181, 't181', array[9, 32, 49, 30], '2027-05-30T00:00:00.000Z', '2027-05-31T00:00:00.000Z'),
  (182, 't182', array[51, 20, 39, 28], '2027-05-31T00:00:00.000Z', '2027-06-01T00:00:00.000Z'),
  (183, 't183', array[151, 31, 24, 16], '2027-06-01T00:00:00.000Z', '2027-06-02T00:00:00.000Z'),
  (184, 't184', array[30, 18, 25, 13], '2027-06-02T00:00:00.000Z', '2027-06-03T00:00:00.000Z'),
  (185, 't185', array[45, 53, 35, 88], '2027-06-03T00:00:00.000Z', '2027-06-04T00:00:00.000Z'),
  (186, 't186', array[13, 13, 18, 14], '2027-06-04T00:00:00.000Z', '2027-06-05T00:00:00.000Z'),
  (187, 't187', array[8, 13, 11, 10], '2027-06-05T00:00:00.000Z', '2027-06-06T00:00:00.000Z'),
  (188, 't188', array[118, 14, 9, 37], '2027-06-06T00:00:00.000Z', '2027-06-07T00:00:00.000Z'),
  (189, 't189', array[30, 66, 32, 12], '2027-06-07T00:00:00.000Z', '2027-06-08T00:00:00.000Z'),
  (190, 't190', array[11, 7, 20, 21], '2027-06-08T00:00:00.000Z', '2027-06-09T00:00:00.000Z'),
  (191, 't191', array[32, 10, 14, 13], '2027-06-09T00:00:00.000Z', '2027-06-10T00:00:00.000Z'),
  (192, 't192', array[38, 27, 50, 23], '2027-06-10T00:00:00.000Z', '2027-06-11T00:00:00.000Z'),
  (193, 't193', array[12, 8, 27, 25], '2027-06-11T00:00:00.000Z', '2027-06-12T00:00:00.000Z'),
  (194, 't194', array[9, 7, 8, 18], '2027-06-12T00:00:00.000Z', '2027-06-13T00:00:00.000Z'),
  (195, 't195', array[50, 7, 14, 22], '2027-06-13T00:00:00.000Z', '2027-06-14T00:00:00.000Z'),
  (196, 't196', array[12, 26, 17, 6], '2027-06-14T00:00:00.000Z', '2027-06-15T00:00:00.000Z'),
  (197, 't197', array[31, 23, 8, 7], '2027-06-15T00:00:00.000Z', '2027-06-16T00:00:00.000Z'),
  (198, 't198', array[13, 12, 27, 12], '2027-06-16T00:00:00.000Z', '2027-06-17T00:00:00.000Z'),
  (199, 't199', array[7, 7, 21, 10], '2027-06-17T00:00:00.000Z', '2027-06-18T00:00:00.000Z'),
  (200, 't200', array[55, 11, 13, 47], '2027-06-18T00:00:00.000Z', '2027-06-19T00:00:00.000Z'),
  (201, 't201', array[64, 8, 7, 9], '2027-06-19T00:00:00.000Z', '2027-06-20T00:00:00.000Z'),
  (202, 't202', array[12, 14, 19, 35], '2027-06-20T00:00:00.000Z', '2027-06-21T00:00:00.000Z'),
  (203, 't203', array[8, 18, 49, 15], '2027-06-21T00:00:00.000Z', '2027-06-22T00:00:00.000Z'),
  (204, 't204', array[118, 20, 17, 13], '2027-06-22T00:00:00.000Z', '2027-06-23T00:00:00.000Z'),
  (205, 't205', array[151, 22, 20, 14], '2027-06-23T00:00:00.000Z', '2027-06-24T00:00:00.000Z'),
  (206, 't206', array[54, 12, 39, 30], '2027-06-24T00:00:00.000Z', '2027-06-25T00:00:00.000Z'),
  (207, 't207', array[13, 32, 24, 7], '2027-06-25T00:00:00.000Z', '2027-06-26T00:00:00.000Z'),
  (208, 't208', array[30, 31, 10, 13], '2027-06-26T00:00:00.000Z', '2027-06-27T00:00:00.000Z'),
  (209, 't209', array[30, 18, 41, 28], '2027-06-27T00:00:00.000Z', '2027-06-28T00:00:00.000Z'),
  (210, 't210', array[9, 13, 18, 25], '2027-06-28T00:00:00.000Z', '2027-06-29T00:00:00.000Z'),
  (211, 't211', array[45, 66, 9, 16], '2027-06-29T00:00:00.000Z', '2027-06-30T00:00:00.000Z'),
  (212, 't212', array[32, 7, 11, 20], '2027-06-30T00:00:00.000Z', '2027-07-01T00:00:00.000Z'),
  (213, 't213', array[50, 12, 32, 12], '2027-07-01T00:00:00.000Z', '2027-07-02T00:00:00.000Z'),
  (214, 't214', array[9, 53, 25, 88], '2027-07-02T00:00:00.000Z', '2027-07-03T00:00:00.000Z'),
  (215, 't215', array[7, 14, 35, 10], '2027-07-03T00:00:00.000Z', '2027-07-04T00:00:00.000Z'),
  (216, 't216', array[12, 13, 20, 14], '2027-07-04T00:00:00.000Z', '2027-07-05T00:00:00.000Z'),
  (217, 't217', array[8, 10, 14, 37], '2027-07-05T00:00:00.000Z', '2027-07-06T00:00:00.000Z'),
  (218, 't218', array[38, 27, 50, 23], '2027-07-06T00:00:00.000Z', '2027-07-07T00:00:00.000Z'),
  (219, 't219', array[11, 7, 8, 18], '2027-07-07T00:00:00.000Z', '2027-07-08T00:00:00.000Z'),
  (220, 't220', array[118, 11, 14, 21], '2027-07-08T00:00:00.000Z', '2027-07-09T00:00:00.000Z'),
  (221, 't221', array[31, 7, 27, 13], '2027-07-09T00:00:00.000Z', '2027-07-10T00:00:00.000Z'),
  (222, 't222', array[13, 8, 17, 25], '2027-07-10T00:00:00.000Z', '2027-07-11T00:00:00.000Z'),
  (223, 't223', array[64, 23, 8, 7], '2027-07-11T00:00:00.000Z', '2027-07-12T00:00:00.000Z'),
  (224, 't224', array[51, 26, 13, 22], '2027-07-12T00:00:00.000Z', '2027-07-13T00:00:00.000Z'),
  (225, 't225', array[13, 18, 39, 9], '2027-07-13T00:00:00.000Z', '2027-07-14T00:00:00.000Z'),
  (226, 't226', array[151, 14, 21, 10], '2027-07-14T00:00:00.000Z', '2027-07-15T00:00:00.000Z'),
  (227, 't227', array[12, 7, 19, 6], '2027-07-15T00:00:00.000Z', '2027-07-16T00:00:00.000Z'),
  (228, 't228', array[45, 12, 27, 47], '2027-07-16T00:00:00.000Z', '2027-07-17T00:00:00.000Z'),
  (229, 't229', array[12, 8, 7, 14], '2027-07-17T00:00:00.000Z', '2027-07-18T00:00:00.000Z'),
  (230, 't230', array[30, 22, 24, 12], '2027-07-18T00:00:00.000Z', '2027-07-19T00:00:00.000Z'),
  (231, 't231', array[9, 7, 20, 7], '2027-07-19T00:00:00.000Z', '2027-07-20T00:00:00.000Z'),
  (232, 't232', array[50, 18, 49, 35], '2027-07-20T00:00:00.000Z', '2027-07-21T00:00:00.000Z'),
  (233, 't233', array[7, 32, 18, 15], '2027-07-21T00:00:00.000Z', '2027-07-22T00:00:00.000Z'),
  (234, 't234', array[55, 20, 17, 13], '2027-07-22T00:00:00.000Z', '2027-07-23T00:00:00.000Z'),
  (235, 't235', array[32, 31, 11, 28], '2027-07-23T00:00:00.000Z', '2027-07-24T00:00:00.000Z'),
  (236, 't236', array[30, 12, 9, 13], '2027-07-24T00:00:00.000Z', '2027-07-25T00:00:00.000Z'),
  (237, 't237', array[12, 66, 10, 30], '2027-07-25T00:00:00.000Z', '2027-07-26T00:00:00.000Z'),
  (238, 't238', array[11, 13, 20, 16], '2027-07-26T00:00:00.000Z', '2027-07-27T00:00:00.000Z'),
  (239, 't239', array[118, 53, 41, 25], '2027-07-27T00:00:00.000Z', '2027-07-28T00:00:00.000Z'),
  (240, 't240', array[8, 7, 32, 12], '2027-07-28T00:00:00.000Z', '2027-07-29T00:00:00.000Z'),
  (241, 't241', array[30, 14, 35, 10], '2027-07-29T00:00:00.000Z', '2027-07-30T00:00:00.000Z'),
  (242, 't242', array[12, 8, 14, 20], '2027-07-30T00:00:00.000Z', '2027-07-31T00:00:00.000Z'),
  (243, 't243', array[45, 7, 25, 88], '2027-07-31T00:00:00.000Z', '2027-08-01T00:00:00.000Z'),
  (244, 't244', array[54, 11, 8, 23], '2027-08-01T00:00:00.000Z', '2027-08-02T00:00:00.000Z'),
  (245, 't245', array[9, 10, 13, 14], '2027-08-02T00:00:00.000Z', '2027-08-03T00:00:00.000Z'),
  (246, 't246', array[151, 13, 50, 18], '2027-08-03T00:00:00.000Z', '2027-08-04T00:00:00.000Z'),
  (247, 't247', array[38, 18, 14, 25], '2027-08-04T00:00:00.000Z', '2027-08-05T00:00:00.000Z'),
  (248, 't248', array[64, 23, 39, 7], '2027-08-05T00:00:00.000Z', '2027-08-06T00:00:00.000Z'),
  (249, 't249', array[7, 7, 21, 13], '2027-08-06T00:00:00.000Z', '2027-08-07T00:00:00.000Z'),
  (250, 't250', array[31, 26, 19, 37], '2027-08-07T00:00:00.000Z', '2027-08-08T00:00:00.000Z'),
  (251, 't251', array[13, 14, 27, 9], '2027-08-08T00:00:00.000Z', '2027-08-09T00:00:00.000Z'),
  (252, 't252', array[13, 27, 8, 22], '2027-08-09T00:00:00.000Z', '2027-08-10T00:00:00.000Z'),
  (253, 't253', array[50, 8, 17, 21], '2027-08-10T00:00:00.000Z', '2027-08-11T00:00:00.000Z'),
  (254, 't254', array[9, 12, 18, 47], '2027-08-11T00:00:00.000Z', '2027-08-12T00:00:00.000Z'),
  (255, 't255', array[12, 22, 20, 6], '2027-08-12T00:00:00.000Z', '2027-08-13T00:00:00.000Z'),
  (256, 't256', array[51, 32, 24, 12], '2027-08-13T00:00:00.000Z', '2027-08-14T00:00:00.000Z'),
  (257, 't257', array[55, 66, 7, 14], '2027-08-14T00:00:00.000Z', '2027-08-15T00:00:00.000Z'),
  (258, 't258', array[30, 31, 27, 10], '2027-08-15T00:00:00.000Z', '2027-08-16T00:00:00.000Z'),
  (259, 't259', array[11, 7, 17, 15], '2027-08-16T00:00:00.000Z', '2027-08-17T00:00:00.000Z'),
  (260, 't260', array[32, 12, 11, 13], '2027-08-17T00:00:00.000Z', '2027-08-18T00:00:00.000Z'),
  (261, 't261', array[8, 20, 49, 13], '2027-08-18T00:00:00.000Z', '2027-08-19T00:00:00.000Z'),
  (262, 't262', array[30, 13, 35, 7], '2027-08-19T00:00:00.000Z', '2027-08-20T00:00:00.000Z'),
  (263, 't263', array[9, 11, 10, 35], '2027-08-20T00:00:00.000Z', '2027-08-21T00:00:00.000Z'),
  (264, 't264', array[118, 18, 41, 28], '2027-08-21T00:00:00.000Z', '2027-08-22T00:00:00.000Z'),
  (265, 't265', array[12, 53, 20, 12], '2027-08-22T00:00:00.000Z', '2027-08-23T00:00:00.000Z'),
  (266, 't266', array[45, 7, 9, 16], '2027-08-23T00:00:00.000Z', '2027-08-24T00:00:00.000Z'),
  (267, 't267', array[12, 10, 50, 10], '2027-08-24T00:00:00.000Z', '2027-08-25T00:00:00.000Z'),
  (268, 't268', array[38, 18, 32, 30], '2027-08-25T00:00:00.000Z', '2027-08-26T00:00:00.000Z'),
  (269, 't269', array[151, 7, 13, 25], '2027-08-26T00:00:00.000Z', '2027-08-27T00:00:00.000Z'),
  (270, 't270', array[7, 8, 14, 25], '2027-08-27T00:00:00.000Z', '2027-08-28T00:00:00.000Z'),
  (271, 't271', array[12, 7, 8, 18], '2027-08-28T00:00:00.000Z', '2027-08-29T00:00:00.000Z'),
  (272, 't272', array[50, 14, 39, 20], '2027-08-29T00:00:00.000Z', '2027-08-30T00:00:00.000Z'),
  (273, 't273', array[54, 26, 25, 88], '2027-08-30T00:00:00.000Z', '2027-08-31T00:00:00.000Z'),
  (274, 't274', array[12, 13, 17, 23], '2027-08-31T00:00:00.000Z', '2027-09-01T00:00:00.000Z'),
  (275, 't275', array[31, 14, 14, 7], '2027-09-01T00:00:00.000Z', '2027-09-02T00:00:00.000Z'),
  (276, 't276', array[64, 12, 20, 9], '2027-09-02T00:00:00.000Z', '2027-09-03T00:00:00.000Z'),
  (277, 't277', array[13, 8, 21, 21], '2027-09-03T00:00:00.000Z', '2027-09-04T00:00:00.000Z'),
  (278, 't278', array[30, 31, 8, 14], '2027-09-04T00:00:00.000Z', '2027-09-05T00:00:00.000Z'),
  (279, 't279', array[13, 32, 19, 6], '2027-09-05T00:00:00.000Z', '2027-09-06T00:00:00.000Z'),
  (280, 't280', array[11, 27, 27, 37], '2027-09-06T00:00:00.000Z', '2027-09-07T00:00:00.000Z'),
  (281, 't281', array[30, 22, 18, 13], '2027-09-07T00:00:00.000Z', '2027-09-08T00:00:00.000Z'),
  (282, 't282', array[32, 23, 17, 14], '2027-09-08T00:00:00.000Z', '2027-09-09T00:00:00.000Z'),
  (283, 't283', array[8, 66, 11, 22], '2027-09-09T00:00:00.000Z', '2027-09-10T00:00:00.000Z'),
  (284, 't284', array[55, 11, 24, 47], '2027-09-10T00:00:00.000Z', '2027-09-11T00:00:00.000Z'),
  (285, 't285', array[51, 12, 35, 10], '2027-09-11T00:00:00.000Z', '2027-09-12T00:00:00.000Z'),
  (286, 't286', array[9, 7, 7, 13], '2027-09-12T00:00:00.000Z', '2027-09-13T00:00:00.000Z'),
  (287, 't287', array[118, 20, 27, 12], '2027-09-13T00:00:00.000Z', '2027-09-14T00:00:00.000Z'),
  (288, 't288', array[38, 13, 10, 35], '2027-09-14T00:00:00.000Z', '2027-09-15T00:00:00.000Z'),
  (289, 't289', array[45, 18, 20, 13], '2027-09-15T00:00:00.000Z', '2027-09-16T00:00:00.000Z'),
  (290, 't290', array[12, 18, 50, 15], '2027-09-16T00:00:00.000Z', '2027-09-17T00:00:00.000Z'),
  (291, 't291', array[9, 8, 41, 12], '2027-09-17T00:00:00.000Z', '2027-09-18T00:00:00.000Z'),
  (292, 't292', array[12, 26, 49, 7], '2027-09-18T00:00:00.000Z', '2027-09-19T00:00:00.000Z'),
  (293, 't293', array[12, 10, 8, 10], '2027-09-19T00:00:00.000Z', '2027-09-20T00:00:00.000Z'),
  (294, 't294', array[151, 7, 13, 16], '2027-09-20T00:00:00.000Z', '2027-09-21T00:00:00.000Z'),
  (295, 't295', array[50, 13, 32, 28], '2027-09-21T00:00:00.000Z', '2027-09-22T00:00:00.000Z'),
  (296, 't296', array[7, 12, 14, 20], '2027-09-22T00:00:00.000Z', '2027-09-23T00:00:00.000Z'),
  (297, 't297', array[32, 53, 39, 25], '2027-09-23T00:00:00.000Z', '2027-09-24T00:00:00.000Z'),
  (298, 't298', array[8, 14, 9, 25], '2027-09-24T00:00:00.000Z', '2027-09-25T00:00:00.000Z'),
  (299, 't299', array[30, 7, 25, 30], '2027-09-25T00:00:00.000Z', '2027-09-26T00:00:00.000Z'),
  (300, 't300', array[30, 7, 17, 21], '2027-09-26T00:00:00.000Z', '2027-09-27T00:00:00.000Z'),
  (301, 't301', array[54, 31, 8, 88], '2027-09-27T00:00:00.000Z', '2027-09-28T00:00:00.000Z'),
  (302, 't302', array[31, 32, 18, 18], '2027-09-28T00:00:00.000Z', '2027-09-29T00:00:00.000Z'),
  (303, 't303', array[11, 14, 14, 23], '2027-09-29T00:00:00.000Z', '2027-09-30T00:00:00.000Z'),
  (304, 't304', array[13, 22, 20, 6], '2027-09-30T00:00:00.000Z', '2027-10-01T00:00:00.000Z'),
  (305, 't305', array[13, 8, 24, 9], '2027-10-01T00:00:00.000Z', '2027-10-02T00:00:00.000Z'),
  (306, 't306', array[64, 12, 19, 7], '2027-10-02T00:00:00.000Z', '2027-10-03T00:00:00.000Z'),
  (307, 't307', array[9, 11, 21, 14], '2027-10-03T00:00:00.000Z', '2027-10-04T00:00:00.000Z'),
  (308, 't308', array[118, 7, 11, 22], '2027-10-04T00:00:00.000Z', '2027-10-05T00:00:00.000Z'),
  (309, 't309', array[38, 23, 27, 10], '2027-10-05T00:00:00.000Z', '2027-10-06T00:00:00.000Z'),
  (310, 't310', array[12, 27, 35, 47], '2027-10-06T00:00:00.000Z', '2027-10-07T00:00:00.000Z'),
  (311, 't311', array[55, 66, 7, 13], '2027-10-07T00:00:00.000Z', '2027-10-08T00:00:00.000Z'),
  (312, 't312', array[12, 20, 17, 14], '2027-10-08T00:00:00.000Z', '2027-10-09T00:00:00.000Z'),
  (313, 't313', array[9, 18, 20, 12], '2027-10-09T00:00:00.000Z', '2027-10-10T00:00:00.000Z'),
  (314, 't314', array[51, 8, 50, 35], '2027-10-10T00:00:00.000Z', '2027-10-11T00:00:00.000Z'),
  (315, 't315', array[45, 13, 41, 37], '2027-10-11T00:00:00.000Z', '2027-10-12T00:00:00.000Z'),
  (316, 't316', array[7, 26, 49, 13], '2027-10-12T00:00:00.000Z', '2027-10-13T00:00:00.000Z'),
  (317, 't317', array[32, 10, 13, 13], '2027-10-13T00:00:00.000Z', '2027-10-14T00:00:00.000Z'),
  (318, 't318', array[151, 12, 25, 15], '2027-10-14T00:00:00.000Z', '2027-10-15T00:00:00.000Z'),
  (319, 't319', array[50, 7, 27, 12], '2027-10-15T00:00:00.000Z', '2027-10-16T00:00:00.000Z'),
  (320, 't320', array[8, 14, 9, 7], '2027-10-16T00:00:00.000Z', '2027-10-17T00:00:00.000Z'),
  (321, 't321', array[30, 13, 8, 16], '2027-10-17T00:00:00.000Z', '2027-10-18T00:00:00.000Z'),
  (322, 't322', array[118, 32, 10, 25], '2027-10-18T00:00:00.000Z', '2027-10-19T00:00:00.000Z'),
  (323, 't323', array[30, 31, 14, 10], '2027-10-19T00:00:00.000Z', '2027-10-20T00:00:00.000Z'),
  (324, 't324', array[31, 53, 39, 25], '2027-10-20T00:00:00.000Z', '2027-10-21T00:00:00.000Z'),
  (325, 't325', array[12, 7, 32, 28], '2027-10-21T00:00:00.000Z', '2027-10-22T00:00:00.000Z'),
  (326, 't326', array[11, 12, 17, 88], '2027-10-22T00:00:00.000Z', '2027-10-23T00:00:00.000Z'),
  (327, 't327', array[9, 18, 8, 20], '2027-10-23T00:00:00.000Z', '2027-10-24T00:00:00.000Z'),
  (328, 't328', array[12, 11, 19, 23], '2027-10-24T00:00:00.000Z', '2027-10-25T00:00:00.000Z'),
  (329, 't329', array[13, 8, 14, 6], '2027-10-25T00:00:00.000Z', '2027-10-26T00:00:00.000Z'),
  (330, 't330', array[64, 7, 24, 21], '2027-10-26T00:00:00.000Z', '2027-10-27T00:00:00.000Z'),
  (331, 't331', array[13, 22, 18, 30], '2027-10-27T00:00:00.000Z', '2027-10-28T00:00:00.000Z'),
  (332, 't332', array[38, 20, 11, 14], '2027-10-28T00:00:00.000Z', '2027-10-29T00:00:00.000Z'),
  (333, 't333', array[45, 13, 27, 18], '2027-10-29T00:00:00.000Z', '2027-10-30T00:00:00.000Z'),
  (334, 't334', array[32, 18, 35, 9], '2027-10-30T00:00:00.000Z', '2027-10-31T00:00:00.000Z'),
  (335, 't335', array[7, 8, 21, 10], '2027-10-31T00:00:00.000Z', '2027-11-01T00:00:00.000Z'),
  (336, 't336', array[50, 14, 20, 12], '2027-11-01T00:00:00.000Z', '2027-11-02T00:00:00.000Z'),
  (337, 't337', array[151, 27, 7, 47], '2027-11-02T00:00:00.000Z', '2027-11-03T00:00:00.000Z'),
  (338, 't338', array[118, 23, 17, 22], '2027-11-03T00:00:00.000Z', '2027-11-04T00:00:00.000Z'),
  (339, 't339', array[8, 7, 41, 14], '2027-11-04T00:00:00.000Z', '2027-11-05T00:00:00.000Z'),
  (340, 't340', array[12, 66, 25, 7], '2027-11-05T00:00:00.000Z', '2027-11-06T00:00:00.000Z'),
  (341, 't341', array[54, 26, 49, 13], '2027-11-06T00:00:00.000Z', '2027-11-07T00:00:00.000Z'),
  (342, 't342', array[9, 10, 50, 35], '2027-11-07T00:00:00.000Z', '2027-11-08T00:00:00.000Z'),
  (343, 't343', array[51, 14, 20, 13], '2027-11-08T00:00:00.000Z', '2027-11-09T00:00:00.000Z'),
  (344, 't344', array[31, 7, 10, 37], '2027-11-09T00:00:00.000Z', '2027-11-10T00:00:00.000Z'),
  (345, 't345', array[55, 12, 13, 12], '2027-11-10T00:00:00.000Z', '2027-11-11T00:00:00.000Z'),
  (346, 't346', array[12, 32, 9, 7], '2027-11-11T00:00:00.000Z', '2027-11-12T00:00:00.000Z'),
  (347, 't347', array[30, 13, 8, 13], '2027-11-12T00:00:00.000Z', '2027-11-13T00:00:00.000Z'),
  (348, 't348', array[9, 8, 27, 25], '2027-11-13T00:00:00.000Z', '2027-11-14T00:00:00.000Z'),
  (349, 't349', array[30, 31, 39, 15], '2027-11-14T00:00:00.000Z', '2027-11-15T00:00:00.000Z'),
  (350, 't350', array[45, 7, 8, 16], '2027-11-15T00:00:00.000Z', '2027-11-16T00:00:00.000Z'),
  (351, 't351', array[12, 11, 32, 25], '2027-11-16T00:00:00.000Z', '2027-11-17T00:00:00.000Z'),
  (352, 't352', array[64, 12, 14, 10], '2027-11-17T00:00:00.000Z', '2027-11-18T00:00:00.000Z'),
  (353, 't353', array[7, 18, 17, 20], '2027-11-18T00:00:00.000Z', '2027-11-19T00:00:00.000Z'),
  (354, 't354', array[13, 13, 19, 88], '2027-11-19T00:00:00.000Z', '2027-11-20T00:00:00.000Z'),
  (355, 't355', array[151, 53, 35, 28], '2027-11-20T00:00:00.000Z', '2027-11-21T00:00:00.000Z'),
  (356, 't356', array[11, 22, 27, 23], '2027-11-21T00:00:00.000Z', '2027-11-22T00:00:00.000Z'),
  (357, 't357', array[38, 20, 24, 9], '2027-11-22T00:00:00.000Z', '2027-11-23T00:00:00.000Z'),
  (358, 't358', array[13, 8, 14, 21], '2027-11-23T00:00:00.000Z', '2027-11-24T00:00:00.000Z'),
  (359, 't359', array[50, 66, 21, 6], '2027-11-24T00:00:00.000Z', '2027-11-25T00:00:00.000Z'),
  (360, 't360', array[8, 7, 18, 30], '2027-11-25T00:00:00.000Z', '2027-11-26T00:00:00.000Z'),
  (361, 't361', array[32, 10, 11, 10], '2027-11-26T00:00:00.000Z', '2027-11-27T00:00:00.000Z'),
  (362, 't362', array[118, 7, 41, 18], '2027-11-27T00:00:00.000Z', '2027-11-28T00:00:00.000Z'),
  (363, 't363', array[12, 18, 7, 22], '2027-11-28T00:00:00.000Z', '2027-11-29T00:00:00.000Z'),
  (364, 't364', array[31, 14, 20, 14], '2027-11-29T00:00:00.000Z', '2027-11-30T00:00:00.000Z'),
  (365, 't365', array[30, 26, 49, 14], '2027-11-30T00:00:00.000Z', '2027-12-01T00:00:00.000Z'),
  (366, 't366', array[30, 27, 25, 7], '2027-12-01T00:00:00.000Z', '2027-12-02T00:00:00.000Z'),
  (367, 't367', array[45, 23, 17, 47], '2027-12-02T00:00:00.000Z', '2027-12-03T00:00:00.000Z'),
  (368, 't368', array[9, 14, 10, 13], '2027-12-03T00:00:00.000Z', '2027-12-04T00:00:00.000Z'),
  (369, 't369', array[12, 7, 50, 12], '2027-12-04T00:00:00.000Z', '2027-12-05T00:00:00.000Z'),
  (370, 't370', array[12, 12, 13, 7], '2027-12-05T00:00:00.000Z', '2027-12-06T00:00:00.000Z'),
  (371, 't371', array[51, 18, 20, 12], '2027-12-06T00:00:00.000Z', '2027-12-07T00:00:00.000Z'),
  (372, 't372', array[55, 13, 39, 35], '2027-12-07T00:00:00.000Z', '2027-12-08T00:00:00.000Z'),
  (373, 't373', array[54, 32, 8, 25], '2027-12-08T00:00:00.000Z', '2027-12-09T00:00:00.000Z'),
  (374, 't374', array[64, 8, 8, 15], '2027-12-09T00:00:00.000Z', '2027-12-10T00:00:00.000Z'),
  (375, 't375', array[7, 7, 32, 13], '2027-12-10T00:00:00.000Z', '2027-12-11T00:00:00.000Z'),
  (376, 't376', array[151, 11, 14, 37], '2027-12-11T00:00:00.000Z', '2027-12-12T00:00:00.000Z'),
  (377, 't377', array[50, 12, 9, 13], '2027-12-12T00:00:00.000Z', '2027-12-13T00:00:00.000Z'),
  (378, 't378', array[8, 13, 27, 20], '2027-12-13T00:00:00.000Z', '2027-12-14T00:00:00.000Z'),
  (379, 't379', array[12, 20, 35, 16], '2027-12-14T00:00:00.000Z', '2027-12-15T00:00:00.000Z'),
  (380, 't380', array[32, 31, 19, 88], '2027-12-15T00:00:00.000Z', '2027-12-16T00:00:00.000Z'),
  (381, 't381', array[9, 8, 24, 10], '2027-12-16T00:00:00.000Z', '2027-12-17T00:00:00.000Z'),
  (382, 't382', array[13, 7, 17, 23], '2027-12-17T00:00:00.000Z', '2027-12-18T00:00:00.000Z'),
  (383, 't383', array[11, 66, 27, 9], '2027-12-18T00:00:00.000Z', '2027-12-19T00:00:00.000Z'),
  (384, 't384', array[13, 53, 18, 6], '2027-12-19T00:00:00.000Z', '2027-12-20T00:00:00.000Z'),
  (385, 't385', array[38, 7, 41, 21], '2027-12-20T00:00:00.000Z', '2027-12-21T00:00:00.000Z'),
  (386, 't386', array[118, 10, 14, 25], '2027-12-21T00:00:00.000Z', '2027-12-22T00:00:00.000Z'),
  (387, 't387', array[45, 22, 20, 30], '2027-12-22T00:00:00.000Z', '2027-12-23T00:00:00.000Z'),
  (388, 't388', array[30, 14, 11, 28], '2027-12-23T00:00:00.000Z', '2027-12-24T00:00:00.000Z'),
  (389, 't389', array[31, 14, 7, 22], '2027-12-24T00:00:00.000Z', '2027-12-25T00:00:00.000Z'),
  (390, 't390', array[30, 26, 21, 10], '2027-12-25T00:00:00.000Z', '2027-12-26T00:00:00.000Z'),
  (391, 't391', array[12, 18, 49, 14], '2027-12-26T00:00:00.000Z', '2027-12-27T00:00:00.000Z'),
  (392, 't392', array[9, 27, 25, 13], '2027-12-27T00:00:00.000Z', '2027-12-28T00:00:00.000Z'),
  (393, 't393', array[7, 23, 17, 47], '2027-12-28T00:00:00.000Z', '2027-12-29T00:00:00.000Z'),
  (394, 't394', array[151, 32, 50, 18], '2027-12-29T00:00:00.000Z', '2027-12-30T00:00:00.000Z'),
  (395, 't395', array[64, 12, 10, 7], '2027-12-30T00:00:00.000Z', '2027-12-31T00:00:00.000Z'),
  (396, 't396', array[50, 18, 20, 14], '2027-12-31T00:00:00.000Z', '2028-01-01T00:00:00.000Z'),
  (397, 't397', array[55, 7, 13, 35], '2028-01-01T00:00:00.000Z', '2028-01-02T00:00:00.000Z'),
  (398, 't398', array[8, 8, 8, 7], '2028-01-02T00:00:00.000Z', '2028-01-03T00:00:00.000Z'),
  (399, 't399', array[32, 11, 8, 15], '2028-01-03T00:00:00.000Z', '2028-01-04T00:00:00.000Z'),
  (400, 't400', array[12, 13, 39, 12], '2028-01-04T00:00:00.000Z', '2028-01-05T00:00:00.000Z'),
  (401, 't401', array[12, 12, 32, 12], '2028-01-05T00:00:00.000Z', '2028-01-06T00:00:00.000Z'),
  (402, 't402', array[118, 20, 35, 13], '2028-01-06T00:00:00.000Z', '2028-01-07T00:00:00.000Z'),
  (403, 't403', array[45, 66, 27, 20], '2028-01-07T00:00:00.000Z', '2028-01-08T00:00:00.000Z'),
  (404, 't404', array[30, 13, 14, 13], '2028-01-08T00:00:00.000Z', '2028-01-09T00:00:00.000Z'),
  (405, 't405', array[7, 53, 9, 37], '2028-01-09T00:00:00.000Z', '2028-01-10T00:00:00.000Z'),
  (406, 't406', array[30, 7, 24, 16], '2028-01-10T00:00:00.000Z', '2028-01-11T00:00:00.000Z'),
  (407, 't407', array[12, 7, 19, 25], '2028-01-11T00:00:00.000Z', '2028-01-12T00:00:00.000Z'),
  (408, 't408', array[151, 10, 17, 88], '2028-01-12T00:00:00.000Z', '2028-01-13T00:00:00.000Z'),
  (409, 't409', array[54, 31, 20, 30], '2028-01-13T00:00:00.000Z', '2028-01-14T00:00:00.000Z'),
  (410, 't410', array[13, 7, 27, 23], '2028-01-14T00:00:00.000Z', '2028-01-15T00:00:00.000Z'),
  (411, 't411', array[31, 22, 18, 21], '2028-01-15T00:00:00.000Z', '2028-01-16T00:00:00.000Z'),
  (412, 't412', array[38, 8, 11, 10], '2028-01-16T00:00:00.000Z', '2028-01-17T00:00:00.000Z'),
  (413, 't413', array[11, 14, 41, 6], '2028-01-17T00:00:00.000Z', '2028-01-18T00:00:00.000Z'),
  (414, 't414', array[13, 14, 17, 9], '2028-01-18T00:00:00.000Z', '2028-01-19T00:00:00.000Z'),
  (415, 't415', array[9, 18, 25, 14], '2028-01-19T00:00:00.000Z', '2028-01-20T00:00:00.000Z'),
  (416, 't416', array[64, 26, 14, 10], '2028-01-20T00:00:00.000Z', '2028-01-21T00:00:00.000Z'),
  (417, 't417', array[32, 27, 50, 28], '2028-01-21T00:00:00.000Z', '2028-01-22T00:00:00.000Z'),
  (418, 't418', array[51, 12, 7, 25], '2028-01-22T00:00:00.000Z', '2028-01-23T00:00:00.000Z'),
  (419, 't419', array[8, 11, 21, 22], '2028-01-23T00:00:00.000Z', '2028-01-24T00:00:00.000Z'),
  (420, 't420', array[9, 32, 49, 13], '2028-01-24T00:00:00.000Z', '2028-01-25T00:00:00.000Z'),
  (421, 't421', array[50, 8, 13, 15], '2028-01-25T00:00:00.000Z', '2028-01-26T00:00:00.000Z'),
  (422, 't422', array[12, 7, 10, 35], '2028-01-26T00:00:00.000Z', '2028-01-27T00:00:00.000Z'),
  (423, 't423', array[118, 13, 32, 47], '2028-01-27T00:00:00.000Z', '2028-01-28T00:00:00.000Z'),
  (424, 't424', array[30, 23, 8, 7], '2028-01-28T00:00:00.000Z', '2028-01-29T00:00:00.000Z'),
  (425, 't425', array[7, 20, 39, 7], '2028-01-29T00:00:00.000Z', '2028-01-30T00:00:00.000Z'),
  (426, 't426', array[45, 66, 20, 18], '2028-01-30T00:00:00.000Z', '2028-01-31T00:00:00.000Z'),
  (427, 't427', array[30, 12, 27, 14], '2028-01-31T00:00:00.000Z', '2028-02-01T00:00:00.000Z'),
  (428, 't428', array[151, 13, 14, 37], '2028-02-01T00:00:00.000Z', '2028-02-02T00:00:00.000Z'),
  (429, 't429', array[38, 18, 8, 13], '2028-02-02T00:00:00.000Z', '2028-02-03T00:00:00.000Z'),
  (430, 't430', array[12, 7, 35, 13], '2028-02-03T00:00:00.000Z', '2028-02-04T00:00:00.000Z'),
  (431, 't431', array[55, 10, 24, 12], '2028-02-04T00:00:00.000Z', '2028-02-05T00:00:00.000Z'),
  (432, 't432', array[9, 8, 19, 12], '2028-02-05T00:00:00.000Z', '2028-02-06T00:00:00.000Z'),
  (433, 't433', array[32, 14, 17, 20], '2028-02-06T00:00:00.000Z', '2028-02-07T00:00:00.000Z'),
  (434, 't434', array[50, 7, 9, 21], '2028-02-07T00:00:00.000Z', '2028-02-08T00:00:00.000Z'),
  (435, 't435', array[12, 7, 27, 23], '2028-02-08T00:00:00.000Z', '2028-02-09T00:00:00.000Z'),
  (436, 't436', array[118, 31, 18, 16], '2028-02-09T00:00:00.000Z', '2028-02-10T00:00:00.000Z'),
  (437, 't437', array[13, 53, 17, 30], '2028-02-10T00:00:00.000Z', '2028-02-11T00:00:00.000Z'),
  (438, 't438', array[64, 18, 20, 9], '2028-02-11T00:00:00.000Z', '2028-02-12T00:00:00.000Z'),
  (439, 't439', array[12, 32, 11, 25], '2028-02-12T00:00:00.000Z', '2028-02-13T00:00:00.000Z'),
  (440, 't440', array[31, 14, 41, 88], '2028-02-13T00:00:00.000Z', '2028-02-14T00:00:00.000Z'),
  (441, 't441', array[30, 22, 25, 10], '2028-02-14T00:00:00.000Z', '2028-02-15T00:00:00.000Z'),
  (442, 't442', array[8, 11, 21, 6], '2028-02-15T00:00:00.000Z', '2028-02-16T00:00:00.000Z'),
  (443, 't443', array[13, 27, 7, 28], '2028-02-16T00:00:00.000Z', '2028-02-17T00:00:00.000Z'),
  (444, 't444', array[11, 26, 50, 14], '2028-02-17T00:00:00.000Z', '2028-02-18T00:00:00.000Z'),
  (445, 't445', array[45, 12, 14, 13], '2028-02-18T00:00:00.000Z', '2028-02-19T00:00:00.000Z'),
  (446, 't446', array[12, 13, 32, 25], '2028-02-19T00:00:00.000Z', '2028-02-20T00:00:00.000Z'),
  (447, 't447', array[54, 8, 49, 10], '2028-02-20T00:00:00.000Z', '2028-02-21T00:00:00.000Z'),
  (448, 't448', array[51, 7, 8, 47], '2028-02-21T00:00:00.000Z', '2028-02-22T00:00:00.000Z'),
  (449, 't449', array[7, 20, 10, 7], '2028-02-22T00:00:00.000Z', '2028-02-23T00:00:00.000Z'),
  (450, 't450', array[9, 66, 13, 22], '2028-02-23T00:00:00.000Z', '2028-02-24T00:00:00.000Z'),
  (451, 't451', array[38, 12, 39, 35], '2028-02-24T00:00:00.000Z', '2028-02-25T00:00:00.000Z'),
  (452, 't452', array[151, 7, 20, 15], '2028-02-25T00:00:00.000Z', '2028-02-26T00:00:00.000Z'),
  (453, 't453', array[30, 8, 24, 18], '2028-02-26T00:00:00.000Z', '2028-02-27T00:00:00.000Z'),
  (454, 't454', array[9, 10, 27, 14], '2028-02-27T00:00:00.000Z', '2028-02-28T00:00:00.000Z'),
  (455, 't455', array[32, 13, 8, 13], '2028-02-28T00:00:00.000Z', '2028-02-29T00:00:00.000Z'),
  (456, 't456', array[50, 14, 27, 7], '2028-02-29T00:00:00.000Z', '2028-03-01T00:00:00.000Z'),
  (457, 't457', array[118, 32, 14, 20], '2028-03-01T00:00:00.000Z', '2028-03-02T00:00:00.000Z'),
  (458, 't458', array[12, 23, 35, 37], '2028-03-02T00:00:00.000Z', '2028-03-03T00:00:00.000Z'),
  (459, 't459', array[45, 18, 9, 23], '2028-03-03T00:00:00.000Z', '2028-03-04T00:00:00.000Z'),
  (460, 't460', array[13, 7, 18, 12], '2028-03-04T00:00:00.000Z', '2028-03-05T00:00:00.000Z'),
  (461, 't461', array[64, 18, 19, 13], '2028-03-05T00:00:00.000Z', '2028-03-06T00:00:00.000Z'),
  (462, 't462', array[30, 31, 17, 30], '2028-03-06T00:00:00.000Z', '2028-03-07T00:00:00.000Z'),
  (463, 't463', array[8, 7, 17, 16], '2028-03-07T00:00:00.000Z', '2028-03-08T00:00:00.000Z'),
  (464, 't464', array[12, 11, 20, 9], '2028-03-08T00:00:00.000Z', '2028-03-09T00:00:00.000Z'),
  (465, 't465', array[7, 12, 11, 25], '2028-03-09T00:00:00.000Z', '2028-03-10T00:00:00.000Z'),
  (466, 't466', array[31, 22, 41, 21], '2028-03-10T00:00:00.000Z', '2028-03-11T00:00:00.000Z'),
  (467, 't467', array[151, 13, 21, 12], '2028-03-11T00:00:00.000Z', '2028-03-12T00:00:00.000Z'),
  (468, 't468', array[13, 26, 32, 88], '2028-03-12T00:00:00.000Z', '2028-03-13T00:00:00.000Z'),
  (469, 't469', array[11, 8, 14, 10], '2028-03-13T00:00:00.000Z', '2028-03-14T00:00:00.000Z'),
  (470, 't470', array[32, 53, 49, 6], '2028-03-14T00:00:00.000Z', '2028-03-15T00:00:00.000Z'),
  (471, 't471', array[38, 27, 7, 13], '2028-03-15T00:00:00.000Z', '2028-03-16T00:00:00.000Z'),
  (472, 't472', array[50, 20, 25, 14], '2028-03-16T00:00:00.000Z', '2028-03-17T00:00:00.000Z'),
  (473, 't473', array[30, 66, 10, 28], '2028-03-17T00:00:00.000Z', '2028-03-18T00:00:00.000Z'),
  (474, 't474', array[13, 14, 50, 25], '2028-03-18T00:00:00.000Z', '2028-03-19T00:00:00.000Z'),
  (475, 't475', array[55, 7, 39, 22], '2028-03-19T00:00:00.000Z', '2028-03-20T00:00:00.000Z'),
  (476, 't476', array[45, 7, 8, 18], '2028-03-20T00:00:00.000Z', '2028-03-21T00:00:00.000Z'),
  (477, 't477', array[12, 12, 20, 10], '2028-03-21T00:00:00.000Z', '2028-03-22T00:00:00.000Z'),
  (478, 't478', array[54, 8, 13, 47], '2028-03-22T00:00:00.000Z', '2028-03-23T00:00:00.000Z'),
  (479, 't479', array[9, 10, 27, 7], '2028-03-23T00:00:00.000Z', '2028-03-24T00:00:00.000Z'),
  (480, 't480', array[118, 13, 24, 15], '2028-03-24T00:00:00.000Z', '2028-03-25T00:00:00.000Z'),
  (481, 't481', array[12, 18, 35, 35], '2028-03-25T00:00:00.000Z', '2028-03-26T00:00:00.000Z'),
  (482, 't482', array[64, 23, 8, 14], '2028-03-26T00:00:00.000Z', '2028-03-27T00:00:00.000Z'),
  (483, 't483', array[7, 18, 18, 13], '2028-03-27T00:00:00.000Z', '2028-03-28T00:00:00.000Z'),
  (484, 't484', array[9, 14, 27, 37], '2028-03-28T00:00:00.000Z', '2028-03-29T00:00:00.000Z'),
  (485, 't485', array[12, 32, 19, 13], '2028-03-29T00:00:00.000Z', '2028-03-30T00:00:00.000Z'),
  (486, 't486', array[8, 12, 14, 23], '2028-03-30T00:00:00.000Z', '2028-03-31T00:00:00.000Z'),
  (487, 't487', array[30, 7, 9, 12], '2028-03-31T00:00:00.000Z', '2028-04-01T00:00:00.000Z'),
  (488, 't488', array[151, 11, 41, 7], '2028-04-01T00:00:00.000Z', '2028-04-02T00:00:00.000Z'),
  (489, 't489', array[32, 7, 11, 30], '2028-04-02T00:00:00.000Z', '2028-04-03T00:00:00.000Z'),
  (490, 't490', array[30, 13, 17, 25], '2028-04-03T00:00:00.000Z', '2028-04-04T00:00:00.000Z'),
  (491, 't491', array[50, 22, 20, 20], '2028-04-04T00:00:00.000Z', '2028-04-05T00:00:00.000Z'),
  (492, 't492', array[45, 31, 17, 9], '2028-04-05T00:00:00.000Z', '2028-04-06T00:00:00.000Z'),
  (493, 't493', array[118, 26, 14, 12], '2028-04-06T00:00:00.000Z', '2028-04-07T00:00:00.000Z'),
  (494, 't494', array[12, 8, 25, 16], '2028-04-07T00:00:00.000Z', '2028-04-08T00:00:00.000Z'),
  (495, 't495', array[31, 66, 32, 13], '2028-04-08T00:00:00.000Z', '2028-04-09T00:00:00.000Z'),
  (496, 't496', array[38, 20, 21, 21], '2028-04-09T00:00:00.000Z', '2028-04-10T00:00:00.000Z'),
  (497, 't497', array[11, 7, 39, 14], '2028-04-10T00:00:00.000Z', '2028-04-11T00:00:00.000Z'),
  (498, 't498', array[9, 53, 49, 88], '2028-04-11T00:00:00.000Z', '2028-04-12T00:00:00.000Z'),
  (499, 't499', array[13, 7, 10, 6], '2028-04-12T00:00:00.000Z', '2028-04-13T00:00:00.000Z'),
  (500, 't500', array[13, 27, 7, 10], '2028-04-13T00:00:00.000Z', '2028-04-14T00:00:00.000Z'),
  (501, 't501', array[12, 14, 8, 28], '2028-04-14T00:00:00.000Z', '2028-04-15T00:00:00.000Z'),
  (502, 't502', array[51, 18, 35, 22], '2028-04-15T00:00:00.000Z', '2028-04-16T00:00:00.000Z'),
  (503, 't503', array[55, 10, 50, 25], '2028-04-16T00:00:00.000Z', '2028-04-17T00:00:00.000Z'),
  (504, 't504', array[64, 12, 20, 18], '2028-04-17T00:00:00.000Z', '2028-04-18T00:00:00.000Z'),
  (505, 't505', array[7, 8, 27, 47], '2028-04-18T00:00:00.000Z', '2028-04-19T00:00:00.000Z'),
  (506, 't506', array[54, 13, 13, 35], '2028-04-19T00:00:00.000Z', '2028-04-20T00:00:00.000Z'),
  (507, 't507', array[151, 32, 19, 14], '2028-04-20T00:00:00.000Z', '2028-04-21T00:00:00.000Z'),
  (508, 't508', array[8, 23, 24, 7], '2028-04-21T00:00:00.000Z', '2028-04-22T00:00:00.000Z'),
  (509, 't509', array[30, 14, 41, 15], '2028-04-22T00:00:00.000Z', '2028-04-23T00:00:00.000Z'),
  (510, 't510', array[32, 18, 9, 10], '2028-04-23T00:00:00.000Z', '2028-04-24T00:00:00.000Z'),
  (511, 't511', array[45, 12, 18, 7], '2028-04-24T00:00:00.000Z', '2028-04-25T00:00:00.000Z'),
  (512, 't512', array[30, 11, 8, 13], '2028-04-25T00:00:00.000Z', '2028-04-26T00:00:00.000Z'),
  (513, 't513', array[50, 8, 14, 25], '2028-04-26T00:00:00.000Z', '2028-04-27T00:00:00.000Z'),
  (514, 't514', array[118, 31, 17, 13], '2028-04-27T00:00:00.000Z', '2028-04-28T00:00:00.000Z'),
  (515, 't515', array[38, 7, 27, 37], '2028-04-28T00:00:00.000Z', '2028-04-29T00:00:00.000Z'),
  (516, 't516', array[12, 13, 11, 20], '2028-04-29T00:00:00.000Z', '2028-04-30T00:00:00.000Z'),
  (517, 't517', array[9, 7, 14, 30], '2028-04-30T00:00:00.000Z', '2028-05-01T00:00:00.000Z'),
  (518, 't518', array[12, 26, 17, 23], '2028-05-01T00:00:00.000Z', '2028-05-02T00:00:00.000Z'),
  (519, 't519', array[31, 7, 20, 9], '2028-05-02T00:00:00.000Z', '2028-05-03T00:00:00.000Z'),
  (520, 't520', array[7, 22, 25, 12], '2028-05-03T00:00:00.000Z', '2028-05-04T00:00:00.000Z'),
  (521, 't521', array[13, 7, 32, 13], '2028-05-04T00:00:00.000Z', '2028-05-05T00:00:00.000Z'),
  (522, 't522', array[13, 66, 21, 88], '2028-05-05T00:00:00.000Z', '2028-05-06T00:00:00.000Z'),
  (523, 't523', array[12, 53, 39, 12], '2028-05-06T00:00:00.000Z', '2028-05-07T00:00:00.000Z'),
  (524, 't524', array[151, 20, 49, 16], '2028-05-07T00:00:00.000Z', '2028-05-08T00:00:00.000Z'),
  (525, 't525', array[11, 12, 10, 21], '2028-05-08T00:00:00.000Z', '2028-05-09T00:00:00.000Z'),
  (526, 't526', array[64, 14, 7, 28], '2028-05-09T00:00:00.000Z', '2028-05-10T00:00:00.000Z'),
  (527, 't527', array[9, 8, 8, 10], '2028-05-10T00:00:00.000Z', '2028-05-11T00:00:00.000Z'),
  (528, 't528', array[51, 18, 50, 22], '2028-05-11T00:00:00.000Z', '2028-05-12T00:00:00.000Z'),
  (529, 't529', array[30, 10, 13, 18], '2028-05-12T00:00:00.000Z', '2028-05-13T00:00:00.000Z'),
  (530, 't530', array[45, 14, 35, 14], '2028-05-13T00:00:00.000Z', '2028-05-14T00:00:00.000Z'),
  (531, 't531', array[32, 13, 27, 6], '2028-05-14T00:00:00.000Z', '2028-05-15T00:00:00.000Z'),
  (532, 't532', array[8, 27, 41, 25], '2028-05-15T00:00:00.000Z', '2028-05-16T00:00:00.000Z'),
  (533, 't533', array[55, 11, 20, 7], '2028-05-16T00:00:00.000Z', '2028-05-17T00:00:00.000Z'),
  (534, 't534', array[54, 12, 9, 47], '2028-05-17T00:00:00.000Z', '2028-05-18T00:00:00.000Z'),
  (535, 't535', array[118, 32, 24, 10], '2028-05-18T00:00:00.000Z', '2028-05-19T00:00:00.000Z'),
  (536, 't536', array[50, 8, 18, 7], '2028-05-19T00:00:00.000Z', '2028-05-20T00:00:00.000Z'),
  (537, 't537', array[30, 13, 8, 15], '2028-05-20T00:00:00.000Z', '2028-05-21T00:00:00.000Z'),
  (538, 't538', array[31, 26, 19, 14], '2028-05-21T00:00:00.000Z', '2028-05-22T00:00:00.000Z'),
  (539, 't539', array[9, 7, 17, 35], '2028-05-22T00:00:00.000Z', '2028-05-23T00:00:00.000Z'),
  (540, 't540', array[12, 20, 14, 25], '2028-05-23T00:00:00.000Z', '2028-05-24T00:00:00.000Z'),
  (541, 't541', array[7, 31, 11, 13], '2028-05-24T00:00:00.000Z', '2028-05-25T00:00:00.000Z'),
  (542, 't542', array[38, 7, 27, 13], '2028-05-25T00:00:00.000Z', '2028-05-26T00:00:00.000Z'),
  (543, 't543', array[13, 66, 14, 37], '2028-05-26T00:00:00.000Z', '2028-05-27T00:00:00.000Z'),
  (544, 't544', array[13, 23, 17, 12], '2028-05-27T00:00:00.000Z', '2028-05-28T00:00:00.000Z'),
  (545, 't545', array[151, 18, 20, 20], '2028-05-28T00:00:00.000Z', '2028-05-29T00:00:00.000Z'),
  (546, 't546', array[12, 7, 25, 9], '2028-05-29T00:00:00.000Z', '2028-05-30T00:00:00.000Z'),
  (547, 't547', array[64, 8, 32, 23], '2028-05-30T00:00:00.000Z', '2028-05-31T00:00:00.000Z'),
  (548, 't548', array[30, 12, 21, 30], '2028-05-31T00:00:00.000Z', '2028-06-01T00:00:00.000Z'),
  (549, 't549', array[11, 7, 39, 13], '2028-06-01T00:00:00.000Z', '2028-06-02T00:00:00.000Z'),
  (550, 't550', array[45, 53, 8, 12], '2028-06-02T00:00:00.000Z', '2028-06-03T00:00:00.000Z'),
  (551, 't551', array[8, 22, 7, 21], '2028-06-03T00:00:00.000Z', '2028-06-04T00:00:00.000Z'),
  (552, 't552', array[50, 10, 10, 88], '2028-06-04T00:00:00.000Z', '2028-06-05T00:00:00.000Z'),
  (553, 't553', array[32, 18, 49, 18], '2028-06-05T00:00:00.000Z', '2028-06-06T00:00:00.000Z'),
  (554, 't554', array[118, 14, 35, 22], '2028-06-06T00:00:00.000Z', '2028-06-07T00:00:00.000Z'),
  (555, 't555', array[12, 14, 41, 10], '2028-06-07T00:00:00.000Z', '2028-06-08T00:00:00.000Z'),
  (556, 't556', array[30, 11, 50, 16], '2028-06-08T00:00:00.000Z', '2028-06-09T00:00:00.000Z'),
  (557, 't557', array[12, 27, 9, 28], '2028-06-09T00:00:00.000Z', '2028-06-10T00:00:00.000Z'),
  (558, 't558', array[9, 13, 24, 14], '2028-06-10T00:00:00.000Z', '2028-06-11T00:00:00.000Z'),
  (559, 't559', array[9, 12, 20, 6], '2028-06-11T00:00:00.000Z', '2028-06-12T00:00:00.000Z'),
  (560, 't560', array[31, 13, 27, 25], '2028-06-12T00:00:00.000Z', '2028-06-13T00:00:00.000Z'),
  (561, 't561', array[51, 26, 18, 47], '2028-06-13T00:00:00.000Z', '2028-06-14T00:00:00.000Z'),
  (562, 't562', array[54, 8, 13, 10], '2028-06-14T00:00:00.000Z', '2028-06-15T00:00:00.000Z'),
  (563, 't563', array[38, 32, 8, 15], '2028-06-15T00:00:00.000Z', '2028-06-16T00:00:00.000Z'),
  (564, 't564', array[7, 7, 19, 7], '2028-06-16T00:00:00.000Z', '2028-06-17T00:00:00.000Z'),
  (565, 't565', array[13, 66, 27, 7], '2028-06-17T00:00:00.000Z', '2028-06-18T00:00:00.000Z'),
  (566, 't566', array[30, 31, 14, 13], '2028-06-18T00:00:00.000Z', '2028-06-19T00:00:00.000Z'),
  (567, 't567', array[151, 20, 17, 25], '2028-06-19T00:00:00.000Z', '2028-06-20T00:00:00.000Z'),
  (568, 't568', array[64, 18, 17, 37], '2028-06-20T00:00:00.000Z', '2028-06-21T00:00:00.000Z'),
  (569, 't569', array[55, 7, 20, 12], '2028-06-21T00:00:00.000Z', '2028-06-22T00:00:00.000Z'),
  (570, 't570', array[12, 7, 25, 13], '2028-06-22T00:00:00.000Z', '2028-06-23T00:00:00.000Z'),
  (571, 't571', array[13, 8, 11, 14], '2028-06-23T00:00:00.000Z', '2028-06-24T00:00:00.000Z'),
  (572, 't572', array[45, 10, 14, 35], '2028-06-24T00:00:00.000Z', '2028-06-25T00:00:00.000Z'),
  (573, 't573', array[8, 23, 7, 13], '2028-06-25T00:00:00.000Z', '2028-06-26T00:00:00.000Z'),
  (574, 't574', array[50, 18, 39, 9], '2028-06-26T00:00:00.000Z', '2028-06-27T00:00:00.000Z'),
  (575, 't575', array[11, 12, 32, 23], '2028-06-27T00:00:00.000Z', '2028-06-28T00:00:00.000Z'),
  (576, 't576', array[32, 14, 21, 20], '2028-06-28T00:00:00.000Z', '2028-06-29T00:00:00.000Z'),
  (577, 't577', array[118, 14, 8, 12], '2028-06-29T00:00:00.000Z', '2028-06-30T00:00:00.000Z'),
  (578, 't578', array[12, 53, 49, 88], '2028-06-30T00:00:00.000Z', '2028-07-01T00:00:00.000Z'),
  (579, 't579', array[30, 22, 24, 30], '2028-07-01T00:00:00.000Z', '2028-07-02T00:00:00.000Z'),
  (580, 't580', array[9, 11, 10, 10], '2028-07-02T00:00:00.000Z', '2028-07-03T00:00:00.000Z'),
  (581, 't581', array[31, 7, 50, 21], '2028-07-03T00:00:00.000Z', '2028-07-04T00:00:00.000Z'),
  (582, 't582', array[7, 26, 35, 18], '2028-07-04T00:00:00.000Z', '2028-07-05T00:00:00.000Z'),
  (583, 't583', array[64, 27, 41, 22], '2028-07-05T00:00:00.000Z', '2028-07-06T00:00:00.000Z'),
  (584, 't584', array[12, 13, 20, 6], '2028-07-06T00:00:00.000Z', '2028-07-07T00:00:00.000Z'),
  (585, 't585', array[12, 32, 9, 14], '2028-07-07T00:00:00.000Z', '2028-07-08T00:00:00.000Z'),
  (586, 't586', array[9, 13, 8, 25], '2028-07-08T00:00:00.000Z', '2028-07-09T00:00:00.000Z'),
  (587, 't587', array[30, 7, 13, 16], '2028-07-09T00:00:00.000Z', '2028-07-10T00:00:00.000Z'),
  (588, 't588', array[38, 12, 18, 15], '2028-07-10T00:00:00.000Z', '2028-07-11T00:00:00.000Z'),
  (589, 't589', array[13, 8, 19, 28], '2028-07-11T00:00:00.000Z', '2028-07-12T00:00:00.000Z'),
  (590, 't590', array[13, 7, 14, 7], '2028-07-12T00:00:00.000Z', '2028-07-13T00:00:00.000Z'),
  (591, 't591', array[151, 66, 27, 10], '2028-07-13T00:00:00.000Z', '2028-07-14T00:00:00.000Z'),
  (592, 't592', array[45, 18, 20, 13], '2028-07-14T00:00:00.000Z', '2028-07-15T00:00:00.000Z'),
  (593, 't593', array[54, 8, 27, 37], '2028-07-15T00:00:00.000Z', '2028-07-16T00:00:00.000Z'),
  (594, 't594', array[8, 10, 11, 47], '2028-07-16T00:00:00.000Z', '2028-07-17T00:00:00.000Z'),
  (595, 't595', array[50, 31, 17, 7], '2028-07-17T00:00:00.000Z', '2028-07-18T00:00:00.000Z'),
  (596, 't596', array[12, 18, 17, 14], '2028-07-18T00:00:00.000Z', '2028-07-19T00:00:00.000Z'),
  (597, 't597', array[51, 20, 7, 25], '2028-07-19T00:00:00.000Z', '2028-07-20T00:00:00.000Z'),
  (598, 't598', array[55, 7, 25, 35], '2028-07-20T00:00:00.000Z', '2028-07-21T00:00:00.000Z'),
  (599, 't599', array[118, 12, 32, 12], '2028-07-21T00:00:00.000Z', '2028-07-22T00:00:00.000Z'),
  (600, 't600', array[9, 14, 21, 13], '2028-07-22T00:00:00.000Z', '2028-07-23T00:00:00.000Z'),
  (601, 't601', array[32, 26, 49, 13], '2028-07-23T00:00:00.000Z', '2028-07-24T00:00:00.000Z'),
  (602, 't602', array[12, 11, 14, 23], '2028-07-24T00:00:00.000Z', '2028-07-25T00:00:00.000Z'),
  (603, 't603', array[30, 23, 39, 20], '2028-07-25T00:00:00.000Z', '2028-07-26T00:00:00.000Z'),
  (604, 't604', array[7, 22, 8, 12], '2028-07-26T00:00:00.000Z', '2028-07-27T00:00:00.000Z'),
  (605, 't605', array[12, 8, 35, 9], '2028-07-27T00:00:00.000Z', '2028-07-28T00:00:00.000Z'),
  (606, 't606', array[30, 13, 10, 88], '2028-07-28T00:00:00.000Z', '2028-07-29T00:00:00.000Z'),
  (607, 't607', array[11, 53, 50, 10], '2028-07-29T00:00:00.000Z', '2028-07-30T00:00:00.000Z'),
  (608, 't608', array[64, 14, 24, 30], '2028-07-30T00:00:00.000Z', '2028-07-31T00:00:00.000Z'),
  (609, 't609', array[31, 13, 41, 14], '2028-07-31T00:00:00.000Z', '2028-08-01T00:00:00.000Z'),
  (610, 't610', array[38, 7, 20, 21], '2028-08-01T00:00:00.000Z', '2028-08-02T00:00:00.000Z'),
  (611, 't611', array[13, 27, 13, 22], '2028-08-02T00:00:00.000Z', '2028-08-03T00:00:00.000Z'),
  (612, 't612', array[13, 7, 14, 6], '2028-08-03T00:00:00.000Z', '2028-08-04T00:00:00.000Z'),
  (613, 't613', array[12, 66, 8, 25], '2028-08-04T00:00:00.000Z', '2028-08-05T00:00:00.000Z'),
  (614, 't614', array[151, 32, 9, 16], '2028-08-05T00:00:00.000Z', '2028-08-06T00:00:00.000Z'),
  (615, 't615', array[9, 7, 18, 28], '2028-08-06T00:00:00.000Z', '2028-08-07T00:00:00.000Z'),
  (616, 't616', array[8, 12, 27, 18], '2028-08-07T00:00:00.000Z', '2028-08-08T00:00:00.000Z'),
  (617, 't617', array[50, 10, 7, 15], '2028-08-08T00:00:00.000Z', '2028-08-09T00:00:00.000Z'),
  (618, 't618', array[45, 20, 19, 10], '2028-08-09T00:00:00.000Z', '2028-08-10T00:00:00.000Z'),
  (619, 't619', array[32, 8, 27, 13], '2028-08-10T00:00:00.000Z', '2028-08-11T00:00:00.000Z'),
  (620, 't620', array[118, 7, 11, 37], '2028-08-11T00:00:00.000Z', '2028-08-12T00:00:00.000Z'),
  (621, 't621', array[12, 18, 20, 7], '2028-08-12T00:00:00.000Z', '2028-08-13T00:00:00.000Z'),
  (622, 't622', array[11, 12, 17, 47], '2028-08-13T00:00:00.000Z', '2028-08-14T00:00:00.000Z'),
  (623, 't623', array[54, 26, 17, 25], '2028-08-14T00:00:00.000Z', '2028-08-15T00:00:00.000Z'),
  (624, 't624', array[30, 18, 49, 7], '2028-08-15T00:00:00.000Z', '2028-08-16T00:00:00.000Z'),
  (625, 't625', array[9, 31, 32, 12], '2028-08-16T00:00:00.000Z', '2028-08-17T00:00:00.000Z'),
  (626, 't626', array[7, 13, 39, 13], '2028-08-17T00:00:00.000Z', '2028-08-18T00:00:00.000Z'),
  (627, 't627', array[31, 14, 14, 35], '2028-08-18T00:00:00.000Z', '2028-08-19T00:00:00.000Z'),
  (628, 't628', array[12, 23, 25, 14], '2028-08-19T00:00:00.000Z', '2028-08-20T00:00:00.000Z'),
  (629, 't629', array[151, 11, 21, 23], '2028-08-20T00:00:00.000Z', '2028-08-21T00:00:00.000Z'),
  (630, 't630', array[51, 8, 35, 13], '2028-08-21T00:00:00.000Z', '2028-08-22T00:00:00.000Z'),
  (631, 't631', array[30, 22, 8, 12], '2028-08-22T00:00:00.000Z', '2028-08-23T00:00:00.000Z'),
  (632, 't632', array[8, 53, 50, 20], '2028-08-23T00:00:00.000Z', '2028-08-24T00:00:00.000Z'),
  (633, 't633', array[64, 7, 20, 88], '2028-08-24T00:00:00.000Z', '2028-08-25T00:00:00.000Z'),
  (634, 't634', array[55, 13, 8, 30], '2028-08-25T00:00:00.000Z', '2028-08-26T00:00:00.000Z'),
  (635, 't635', array[13, 66, 10, 22], '2028-08-26T00:00:00.000Z', '2028-08-27T00:00:00.000Z'),
  (636, 't636', array[38, 7, 24, 14], '2028-08-27T00:00:00.000Z', '2028-08-28T00:00:00.000Z'),
  (637, 't637', array[50, 10, 14, 21], '2028-08-28T00:00:00.000Z', '2028-08-29T00:00:00.000Z'),
  (638, 't638', array[12, 27, 9, 25], '2028-08-29T00:00:00.000Z', '2028-08-30T00:00:00.000Z'),
  (639, 't639', array[13, 20, 41, 9], '2028-08-30T00:00:00.000Z', '2028-08-31T00:00:00.000Z'),
  (640, 't640', array[32, 14, 7, 10], '2028-08-31T00:00:00.000Z', '2028-09-01T00:00:00.000Z'),
  (641, 't641', array[11, 32, 19, 6], '2028-09-01T00:00:00.000Z', '2028-09-02T00:00:00.000Z'),
  (642, 't642', array[12, 7, 13, 28], '2028-09-02T00:00:00.000Z', '2028-09-03T00:00:00.000Z'),
  (643, 't643', array[45, 8, 18, 15], '2028-09-03T00:00:00.000Z', '2028-09-04T00:00:00.000Z'),
  (644, 't644', array[118, 18, 20, 10], '2028-09-04T00:00:00.000Z', '2028-09-05T00:00:00.000Z'),
  (645, 't645', array[30, 12, 27, 18], '2028-09-05T00:00:00.000Z', '2028-09-06T00:00:00.000Z'),
  (646, 't646', array[31, 7, 17, 16], '2028-09-06T00:00:00.000Z', '2028-09-07T00:00:00.000Z'),
  (647, 't647', array[151, 26, 27, 13], '2028-09-07T00:00:00.000Z', '2028-09-08T00:00:00.000Z'),
  (648, 't648', array[12, 12, 17, 7], '2028-09-08T00:00:00.000Z', '2028-09-09T00:00:00.000Z'),
  (649, 't649', array[9, 13, 11, 47], '2028-09-09T00:00:00.000Z', '2028-09-10T00:00:00.000Z'),
  (650, 't650', array[7, 18, 32, 37], '2028-09-10T00:00:00.000Z', '2028-09-11T00:00:00.000Z'),
  (651, 't651', array[30, 13, 25, 7], '2028-09-11T00:00:00.000Z', '2028-09-12T00:00:00.000Z'),
  (652, 't652', array[12, 14, 14, 25], '2028-09-12T00:00:00.000Z', '2028-09-13T00:00:00.000Z'),
  (653, 't653', array[8, 23, 49, 23], '2028-09-13T00:00:00.000Z', '2028-09-14T00:00:00.000Z'),
  (654, 't654', array[50, 8, 35, 13], '2028-09-14T00:00:00.000Z', '2028-09-15T00:00:00.000Z'),
  (655, 't655', array[9, 31, 8, 12], '2028-09-15T00:00:00.000Z', '2028-09-16T00:00:00.000Z'),
  (656, 't656', array[54, 11, 39, 14], '2028-09-16T00:00:00.000Z', '2028-09-17T00:00:00.000Z'),
  (657, 't657', array[38, 53, 50, 13], '2028-09-17T00:00:00.000Z', '2028-09-18T00:00:00.000Z'),
  (658, 't658', array[64, 66, 21, 35], '2028-09-18T00:00:00.000Z', '2028-09-19T00:00:00.000Z'),
  (659, 't659', array[13, 7, 20, 14], '2028-09-19T00:00:00.000Z', '2028-09-20T00:00:00.000Z'),
  (660, 't660', array[45, 27, 24, 20], '2028-09-20T00:00:00.000Z', '2028-09-21T00:00:00.000Z'),
  (661, 't661', array[13, 22, 41, 88], '2028-09-21T00:00:00.000Z', '2028-09-22T00:00:00.000Z'),
  (662, 't662', array[51, 20, 8, 12], '2028-09-22T00:00:00.000Z', '2028-09-23T00:00:00.000Z'),
  (663, 't663', array[118, 10, 19, 22], '2028-09-23T00:00:00.000Z', '2028-09-24T00:00:00.000Z'),
  (664, 't664', array[11, 32, 10, 30], '2028-09-24T00:00:00.000Z', '2028-09-25T00:00:00.000Z'),
  (665, 't665', array[32, 7, 7, 21], '2028-09-25T00:00:00.000Z', '2028-09-26T00:00:00.000Z'),
  (666, 't666', array[31, 18, 13, 25], '2028-09-26T00:00:00.000Z', '2028-09-27T00:00:00.000Z'),
  (667, 't667', array[12, 8, 20, 15], '2028-09-27T00:00:00.000Z', '2028-09-28T00:00:00.000Z'),
  (668, 't668', array[30, 12, 9, 9], '2028-09-28T00:00:00.000Z', '2028-09-29T00:00:00.000Z'),
  (669, 't669', array[30, 13, 14, 10], '2028-09-29T00:00:00.000Z', '2028-09-30T00:00:00.000Z'),
  (670, 't670', array[8, 14, 27, 28], '2028-09-30T00:00:00.000Z', '2028-10-01T00:00:00.000Z'),
  (671, 't671', array[151, 7, 18, 18], '2028-10-01T00:00:00.000Z', '2028-10-02T00:00:00.000Z'),
  (672, 't672', array[9, 26, 27, 10], '2028-10-02T00:00:00.000Z', '2028-10-03T00:00:00.000Z'),
  (673, 't673', array[55, 12, 17, 6], '2028-10-03T00:00:00.000Z', '2028-10-04T00:00:00.000Z'),
  (674, 't674', array[38, 7, 17, 47], '2028-10-04T00:00:00.000Z', '2028-10-05T00:00:00.000Z'),
  (675, 't675', array[12, 14, 25, 13], '2028-10-05T00:00:00.000Z', '2028-10-06T00:00:00.000Z'),
  (676, 't676', array[7, 18, 11, 7], '2028-10-06T00:00:00.000Z', '2028-10-07T00:00:00.000Z'),
  (677, 't677', array[12, 13, 35, 7], '2028-10-07T00:00:00.000Z', '2028-10-08T00:00:00.000Z'),
  (678, 't678', array[50, 7, 49, 16], '2028-10-08T00:00:00.000Z', '2028-10-09T00:00:00.000Z'),
  (679, 't679', array[45, 31, 32, 37], '2028-10-09T00:00:00.000Z', '2028-10-10T00:00:00.000Z'),
  (680, 't680', array[13, 23, 50, 23], '2028-10-10T00:00:00.000Z', '2028-10-11T00:00:00.000Z'),
  (681, 't681', array[118, 8, 14, 25], '2028-10-11T00:00:00.000Z', '2028-10-12T00:00:00.000Z'),
  (682, 't682', array[64, 66, 21, 14], '2028-10-12T00:00:00.000Z', '2028-10-13T00:00:00.000Z'),
  (683, 't683', array[32, 11, 39, 13], '2028-10-13T00:00:00.000Z', '2028-10-14T00:00:00.000Z'),
  (684, 't684', array[11, 27, 8, 35], '2028-10-14T00:00:00.000Z', '2028-10-15T00:00:00.000Z'),
  (685, 't685', array[30, 53, 41, 12], '2028-10-15T00:00:00.000Z', '2028-10-16T00:00:00.000Z'),
  (686, 't686', array[31, 22, 24, 12], '2028-10-16T00:00:00.000Z', '2028-10-17T00:00:00.000Z'),
  (687, 't687', array[9, 8, 20, 13], '2028-10-17T00:00:00.000Z', '2028-10-18T00:00:00.000Z'),
  (688, 't688', array[13, 20, 8, 14], '2028-10-18T00:00:00.000Z', '2028-10-19T00:00:00.000Z'),
  (689, 't689', array[12, 10, 19, 30], '2028-10-19T00:00:00.000Z', '2028-10-20T00:00:00.000Z'),
  (690, 't690', array[54, 32, 7, 20], '2028-10-20T00:00:00.000Z', '2028-10-21T00:00:00.000Z'),
  (691, 't691', array[8, 13, 13, 15], '2028-10-21T00:00:00.000Z', '2028-10-22T00:00:00.000Z'),
  (692, 't692', array[30, 7, 10, 21], '2028-10-22T00:00:00.000Z', '2028-10-23T00:00:00.000Z'),
  (693, 't693', array[151, 12, 20, 9], '2028-10-23T00:00:00.000Z', '2028-10-24T00:00:00.000Z'),
  (694, 't694', array[38, 14, 27, 88], '2028-10-24T00:00:00.000Z', '2028-10-25T00:00:00.000Z'),
  (695, 't695', array[9, 14, 27, 25], '2028-10-25T00:00:00.000Z', '2028-10-26T00:00:00.000Z'),
  (696, 't696', array[50, 7, 9, 22], '2028-10-26T00:00:00.000Z', '2028-10-27T00:00:00.000Z'),
  (697, 't697', array[12, 26, 17, 10], '2028-10-27T00:00:00.000Z', '2028-10-28T00:00:00.000Z'),
  (698, 't698', array[13, 12, 14, 6], '2028-10-28T00:00:00.000Z', '2028-10-29T00:00:00.000Z'),
  (699, 't699', array[45, 13, 18, 18], '2028-10-29T00:00:00.000Z', '2028-10-30T00:00:00.000Z'),
  (700, 't700', array[118, 18, 35, 28], '2028-10-30T00:00:00.000Z', '2028-10-31T00:00:00.000Z'),
  (701, 't701', array[51, 7, 25, 13], '2028-10-31T00:00:00.000Z', '2028-11-01T00:00:00.000Z'),
  (702, 't702', array[55, 7, 17, 10], '2028-11-01T00:00:00.000Z', '2028-11-02T00:00:00.000Z'),
  (703, 't703', array[7, 18, 49, 7], '2028-11-02T00:00:00.000Z', '2028-11-03T00:00:00.000Z'),
  (704, 't704', array[8, 31, 32, 47], '2028-11-03T00:00:00.000Z', '2028-11-04T00:00:00.000Z'),
  (705, 't705', array[30, 66, 14, 7], '2028-11-04T00:00:00.000Z', '2028-11-05T00:00:00.000Z'),
  (706, 't706', array[64, 8, 21, 37], '2028-11-05T00:00:00.000Z', '2028-11-06T00:00:00.000Z'),
  (707, 't707', array[151, 8, 11, 25], '2028-11-06T00:00:00.000Z', '2028-11-07T00:00:00.000Z'),
  (708, 't708', array[32, 10, 39, 16], '2028-11-07T00:00:00.000Z', '2028-11-08T00:00:00.000Z'),
  (709, 't709', array[31, 53, 50, 14], '2028-11-08T00:00:00.000Z', '2028-11-09T00:00:00.000Z'),
  (710, 't710', array[11, 23, 41, 23], '2028-11-09T00:00:00.000Z', '2028-11-10T00:00:00.000Z'),
  (711, 't711', array[12, 11, 8, 12], '2028-11-10T00:00:00.000Z', '2028-11-11T00:00:00.000Z'),
  (712, 't712', array[12, 13, 20, 13], '2028-11-11T00:00:00.000Z', '2028-11-12T00:00:00.000Z'),
  (713, 't713', array[30, 27, 7, 30], '2028-11-12T00:00:00.000Z', '2028-11-13T00:00:00.000Z'),
  (714, 't714', array[9, 32, 13, 12], '2028-11-13T00:00:00.000Z', '2028-11-14T00:00:00.000Z'),
  (715, 't715', array[50, 20, 19, 20], '2028-11-14T00:00:00.000Z', '2028-11-15T00:00:00.000Z'),
  (716, 't716', array[13, 22, 24, 13], '2028-11-15T00:00:00.000Z', '2028-11-16T00:00:00.000Z'),
  (717, 't717', array[54, 7, 8, 35], '2028-11-16T00:00:00.000Z', '2028-11-17T00:00:00.000Z'),
  (718, 't718', array[38, 12, 27, 9], '2028-11-17T00:00:00.000Z', '2028-11-18T00:00:00.000Z'),
  (719, 't719', array[9, 14, 20, 14], '2028-11-18T00:00:00.000Z', '2028-11-19T00:00:00.000Z'),
  (720, 't720', array[45, 13, 35, 15], '2028-11-19T00:00:00.000Z', '2028-11-20T00:00:00.000Z'),
  (721, 't721', array[118, 7, 10, 22], '2028-11-20T00:00:00.000Z', '2028-11-21T00:00:00.000Z'),
  (722, 't722', array[12, 26, 17, 21], '2028-11-21T00:00:00.000Z', '2028-11-22T00:00:00.000Z'),
  (723, 't723', array[8, 12, 27, 6], '2028-11-22T00:00:00.000Z', '2028-11-23T00:00:00.000Z'),
  (724, 't724', array[30, 14, 25, 88], '2028-11-23T00:00:00.000Z', '2028-11-24T00:00:00.000Z'),
  (725, 't725', array[13, 7, 18, 10], '2028-11-24T00:00:00.000Z', '2028-11-25T00:00:00.000Z'),
  (726, 't726', array[151, 18, 9, 28], '2028-11-25T00:00:00.000Z', '2028-11-26T00:00:00.000Z'),
  (727, 't727', array[51, 66, 49, 25], '2028-11-26T00:00:00.000Z', '2028-11-27T00:00:00.000Z'),
  (728, 't728', array[64, 8, 17, 18], '2028-11-27T00:00:00.000Z', '2028-11-28T00:00:00.000Z'),
  (729, 't729', array[32, 7, 50, 7], '2028-11-28T00:00:00.000Z', '2028-11-29T00:00:00.000Z'),
  (730, 't730', array[7, 18, 14, 47], '2028-11-29T00:00:00.000Z', '2028-11-30T00:00:00.000Z'),
  (731, 't731', array[30, 10, 14, 13], '2028-11-30T00:00:00.000Z', '2028-12-01T00:00:00.000Z'),
  (732, 't732', array[12, 31, 21, 37], '2028-12-01T00:00:00.000Z', '2028-12-02T00:00:00.000Z'),
  (733, 't733', array[9, 11, 32, 10], '2028-12-02T00:00:00.000Z', '2028-12-03T00:00:00.000Z'),
  (734, 't734', array[45, 13, 8, 16], '2028-12-03T00:00:00.000Z', '2028-12-04T00:00:00.000Z'),
  (735, 't735', array[31, 8, 11, 7], '2028-12-04T00:00:00.000Z', '2028-12-05T00:00:00.000Z'),
  (736, 't736', array[11, 53, 39, 12], '2028-12-05T00:00:00.000Z', '2028-12-06T00:00:00.000Z'),
  (737, 't737', array[50, 23, 7, 20], '2028-12-06T00:00:00.000Z', '2028-12-07T00:00:00.000Z'),
  (738, 't738', array[38, 27, 13, 14], '2028-12-07T00:00:00.000Z', '2028-12-08T00:00:00.000Z'),
  (739, 't739', array[55, 32, 41, 25], '2028-12-08T00:00:00.000Z', '2028-12-09T00:00:00.000Z'),
  (740, 't740', array[118, 7, 20, 13], '2028-12-09T00:00:00.000Z', '2028-12-10T00:00:00.000Z'),
  (741, 't741', array[12, 12, 27, 23], '2028-12-10T00:00:00.000Z', '2028-12-11T00:00:00.000Z'),
  (742, 't742', array[9, 13, 20, 13], '2028-12-11T00:00:00.000Z', '2028-12-12T00:00:00.000Z'),
  (743, 't743', array[13, 20, 24, 15], '2028-12-12T00:00:00.000Z', '2028-12-13T00:00:00.000Z'),
  (744, 't744', array[54, 7, 8, 12], '2028-12-13T00:00:00.000Z', '2028-12-14T00:00:00.000Z'),
  (745, 't745', array[12, 12, 19, 30], '2028-12-14T00:00:00.000Z', '2028-12-15T00:00:00.000Z'),
  (746, 't746', array[151, 26, 27, 35], '2028-12-15T00:00:00.000Z', '2028-12-16T00:00:00.000Z'),
  (747, 't747', array[30, 14, 35, 14], '2028-12-16T00:00:00.000Z', '2028-12-17T00:00:00.000Z'),
  (748, 't748', array[8, 8, 10, 6], '2028-12-17T00:00:00.000Z', '2028-12-18T00:00:00.000Z'),
  (749, 't749', array[7, 66, 49, 9], '2028-12-18T00:00:00.000Z', '2028-12-19T00:00:00.000Z'),
  (750, 't750', array[30, 10, 17, 88], '2028-12-19T00:00:00.000Z', '2028-12-20T00:00:00.000Z'),
  (751, 't751', array[9, 22, 25, 22], '2028-12-20T00:00:00.000Z', '2028-12-21T00:00:00.000Z'),
  (752, 't752', array[13, 14, 18, 28], '2028-12-21T00:00:00.000Z', '2028-12-22T00:00:00.000Z'),
  (753, 't753', array[64, 18, 50, 25], '2028-12-22T00:00:00.000Z', '2028-12-23T00:00:00.000Z'),
  (754, 't754', array[32, 11, 32, 21], '2028-12-23T00:00:00.000Z', '2028-12-24T00:00:00.000Z'),
  (755, 't755', array[12, 7, 21, 10], '2028-12-24T00:00:00.000Z', '2028-12-25T00:00:00.000Z'),
  (756, 't756', array[45, 18, 9, 7], '2028-12-25T00:00:00.000Z', '2028-12-26T00:00:00.000Z'),
  (757, 't757', array[31, 7, 17, 47], '2028-12-26T00:00:00.000Z', '2028-12-27T00:00:00.000Z'),
  (758, 't758', array[118, 31, 8, 16], '2028-12-27T00:00:00.000Z', '2028-12-28T00:00:00.000Z'),
  (759, 't759', array[50, 13, 39, 18], '2028-12-28T00:00:00.000Z', '2028-12-29T00:00:00.000Z'),
  (760, 't760', array[11, 32, 14, 12], '2028-12-29T00:00:00.000Z', '2028-12-30T00:00:00.000Z'),
  (761, 't761', array[151, 27, 7, 20], '2028-12-30T00:00:00.000Z', '2028-12-31T00:00:00.000Z'),
  (762, 't762', array[38, 8, 14, 13], '2028-12-31T00:00:00.000Z', '2029-01-01T00:00:00.000Z'),
  (763, 't763', array[13, 53, 41, 10], '2029-01-01T00:00:00.000Z', '2029-01-02T00:00:00.000Z'),
  (764, 't764', array[12, 7, 11, 14], '2029-01-02T00:00:00.000Z', '2029-01-03T00:00:00.000Z'),
  (765, 't765', array[8, 23, 27, 37], '2029-01-03T00:00:00.000Z', '2029-01-04T00:00:00.000Z'),
  (766, 't766', array[51, 12, 13, 23], '2029-01-04T00:00:00.000Z', '2029-01-05T00:00:00.000Z'),
  (767, 't767', array[55, 13, 20, 7], '2029-01-05T00:00:00.000Z', '2029-01-06T00:00:00.000Z'),
  (768, 't768', array[30, 26, 27, 30], '2029-01-06T00:00:00.000Z', '2029-01-07T00:00:00.000Z'),
  (769, 't769', array[9, 7, 20, 13], '2029-01-07T00:00:00.000Z', '2029-01-08T00:00:00.000Z'),
  (770, 't770', array[12, 20, 10, 25], '2029-01-08T00:00:00.000Z', '2029-01-09T00:00:00.000Z'),
  (771, 't771', array[64, 12, 24, 15], '2029-01-09T00:00:00.000Z', '2029-01-10T00:00:00.000Z'),
  (772, 't772', array[7, 8, 19, 12], '2029-01-10T00:00:00.000Z', '2029-01-11T00:00:00.000Z'),
  (773, 't773', array[30, 14, 8, 13], '2029-01-11T00:00:00.000Z', '2029-01-12T00:00:00.000Z'),
  (774, 't774', array[9, 22, 49, 6], '2029-01-12T00:00:00.000Z', '2029-01-13T00:00:00.000Z'),
  (775, 't775', array[54, 66, 35, 35], '2029-01-13T00:00:00.000Z', '2029-01-14T00:00:00.000Z'),
  (776, 't776', array[13, 7, 18, 14], '2029-01-14T00:00:00.000Z', '2029-01-15T00:00:00.000Z'),
  (777, 't777', array[32, 14, 25, 28], '2029-01-15T00:00:00.000Z', '2029-01-16T00:00:00.000Z'),
  (778, 't778', array[45, 10, 50, 9], '2029-01-16T00:00:00.000Z', '2029-01-17T00:00:00.000Z'),
  (779, 't779', array[118, 11, 17, 21], '2029-01-17T00:00:00.000Z', '2029-01-18T00:00:00.000Z'),
  (780, 't780', array[50, 18, 9, 88], '2029-01-18T00:00:00.000Z', '2029-01-19T00:00:00.000Z'),
  (781, 't781', array[12, 18, 39, 22], '2029-01-19T00:00:00.000Z', '2029-01-20T00:00:00.000Z'),
  (782, 't782', array[151, 31, 8, 7], '2029-01-20T00:00:00.000Z', '2029-01-21T00:00:00.000Z'),
  (783, 't783', array[8, 13, 32, 10], '2029-01-21T00:00:00.000Z', '2029-01-22T00:00:00.000Z'),
  (784, 't784', array[31, 7, 17, 25], '2029-01-22T00:00:00.000Z', '2029-01-23T00:00:00.000Z'),
  (785, 't785', array[38, 8, 41, 18], '2029-01-23T00:00:00.000Z', '2029-01-24T00:00:00.000Z'),
  (786, 't786', array[11, 32, 21, 12], '2029-01-24T00:00:00.000Z', '2029-01-25T00:00:00.000Z'),
  (787, 't787', array[12, 7, 27, 16], '2029-01-25T00:00:00.000Z', '2029-01-26T00:00:00.000Z'),
  (788, 't788', array[13, 12, 11, 10], '2029-01-26T00:00:00.000Z', '2029-01-27T00:00:00.000Z'),
  (789, 't789', array[64, 7, 14, 47], '2029-01-27T00:00:00.000Z', '2029-01-28T00:00:00.000Z'),
  (790, 't790', array[7, 8, 14, 14], '2029-01-28T00:00:00.000Z', '2029-01-29T00:00:00.000Z'),
  (791, 't791', array[12, 53, 20, 7], '2029-01-29T00:00:00.000Z', '2029-01-30T00:00:00.000Z'),
  (792, 't792', array[30, 27, 7, 30], '2029-01-30T00:00:00.000Z', '2029-01-31T00:00:00.000Z'),
  (793, 't793', array[9, 23, 13, 13], '2029-01-31T00:00:00.000Z', '2029-02-01T00:00:00.000Z'),
  (794, 't794', array[32, 26, 27, 20], '2029-02-01T00:00:00.000Z', '2029-02-02T00:00:00.000Z'),
  (795, 't795', array[55, 14, 20, 13], '2029-02-02T00:00:00.000Z', '2029-02-03T00:00:00.000Z'),
  (796, 't796', array[51, 12, 8, 37], '2029-02-03T00:00:00.000Z', '2029-02-04T00:00:00.000Z'),
  (797, 't797', array[13, 13, 10, 23], '2029-02-04T00:00:00.000Z', '2029-02-05T00:00:00.000Z'),
  (798, 't798', array[50, 20, 19, 12], '2029-02-05T00:00:00.000Z', '2029-02-06T00:00:00.000Z'),
  (799, 't799', array[30, 22, 24, 25], '2029-02-06T00:00:00.000Z', '2029-02-07T00:00:00.000Z'),
  (800, 't800', array[45, 7, 35, 14], '2029-02-07T00:00:00.000Z', '2029-02-08T00:00:00.000Z')
  on conflict (day) do update set harvest_key = excluded.harvest_key, max_per_season = excluded.max_per_season, opens_at = excluded.opens_at, closes_at = excluded.closes_at;
commit;
