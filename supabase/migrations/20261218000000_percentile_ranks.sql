-- AuraFarm · percentile ranks (scoring version 3)
-- A rank is no longer a fixed score threshold. It is the player's percentile among everyone who
-- completed the same Daily Harvest, worked out in the browser from the score counts that
-- harvest_stats returns (see RANKS in src/config.ts). So a submitted result no longer carries a
-- rank, and each day's counts freeze when it closes: a result sent later (an offline retry) is
-- ranked against the closed day but doesn't change anyone else's percentile.
-- Safe to run more than once.

-- Fixed thresholds are gone: answers_per_rank stays only for the rows of older scoring versions.
alter table public.scoring_config alter column answers_per_rank drop not null;
-- Rows stored from version 3 on have no rank: it depends on everyone else and changes all day.
alter table public.harvest_results alter column final_rank drop not null;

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

  -- Scores. Total correct answers is the whole score: no weighting, no bonuses.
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

  insert into public.harvest_results (
    id, player_id, day, total_correct, total_aura, final_rank,
    fall_correct, winter_correct, spring_correct, summer_correct, completed_at, scoring_version
  ) values (
    v_id, v_uid, v_day, v_total, v_aura, null,
    v_seasons[1], v_seasons[2], v_seasons[3], v_seasons[4], v_done, v_version
  ) on conflict do nothing;
  if not found then
    return jsonb_build_object('status', 'exists');
  end if;
  return jsonb_build_object('status', 'stored', 'correct', v_total);
end;
$$;

-- Aggregate statistics for one Daily Harvest, from the caller's point of view.
-- Returns counts per exact score, never individual rows or player ids. The players counted are
-- those whose result arrived before the harvest closed, plus the caller: once it has closed the
-- counts are final. `final` says whether it has.
create or replace function public.harvest_stats(p_harvest_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_day     int;
  v_close   timestamptz;
  v_uid     uuid := auth.uid();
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
  select closes_at into v_close from public.daily_harvests where day = v_day;
  if not found then
    raise exception 'unknown daily harvest' using errcode = '22023';
  end if;

  select total_correct into v_mine from public.harvest_results where day = v_day and player_id = v_uid;
  select count(*),
         count(*) filter (where total_correct < v_mine),
         count(*) filter (where total_correct = v_mine),
         count(*) filter (where total_correct > v_mine)
    into v_total, v_below, v_equal, v_above
    from public.harvest_results
   where day = v_day and (submitted_at <= v_close or player_id = v_uid);

  return jsonb_build_object(
    'harvest_id', p_harvest_id,
    'total', v_total,
    'score_counts', coalesce((
      select jsonb_object_agg(total_correct, n) from (
        select total_correct, count(*) as n from public.harvest_results
         where day = v_day and (submitted_at <= v_close or player_id = v_uid)
         group by total_correct
      ) s), '{}'::jsonb),
    'mean', (select avg(total_correct)::float from public.harvest_results
              where day = v_day and (submitted_at <= v_close or player_id = v_uid)),
    'mine', v_mine,
    -- Comparisons exclude the caller's own row.
    'below', case when v_mine is null then null else v_below end,
    'equal', case when v_mine is null then null else v_equal - 1 end,
    'above', case when v_mine is null then null else v_above end,
    -- Lower scores plus half of the ties, out of everyone else: equal scores share a percentile.
    'percentile', case when v_mine is null or v_total <= 1 then null
                       else round(100.0 * (v_below + (v_equal - 1) / 2.0) / (v_total - 1), 2) end,
    'final', now() >= v_close,
    'closes_at', (extract(epoch from v_close) * 1000)::bigint,
    'updated_at', (extract(epoch from now()) * 1000)::bigint
  );
end;
$$;

-- The fixed-threshold rank function is no longer used.
drop function if exists public.harvest_rank_level(int, int);

revoke all on function public.submit_harvest(jsonb), public.harvest_stats(text), public.harvest_store_result(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.submit_harvest(jsonb), public.harvest_stats(text) to authenticated;
