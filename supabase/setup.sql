-- AuraFarm (fresh project): paste this whole file into Supabase › SQL Editor › Run.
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

-- AuraFarm · answer validation (question bank + shared answer database)
-- The answer checker (Edge Function `validate-answer`) reads question criteria from here, never
-- from the browser, and stores every decision it makes so each answer is judged once for everyone.
-- Players never read or write these tables directly. They call answer_judgements(day) for the
-- decisions on today's questions; the checker calls validator_context / validator_record with the
-- service role. Nothing here identifies a player: decisions are keyed by question and answer only.

-- The question bank, mirrored from src/bank by `npm run stats:seed` (upserted, never hand-edited).
create table if not exists public.bank_questions (
  id              text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
  prompt          text not null,
  criteria        text not null,
  mode            text not null check (mode in ('open', 'closed')),
  examples        text[] not null default '{}',   -- a few accepted answers, to calibrate the judge
  counterexamples text[] not null default '{}',   -- a few rejected ones
  updated_at      timestamptz not null default now()
);

-- Which four questions each Daily Harvest asks, in season order (also from `npm run stats:seed`).
create table if not exists public.daily_questions (
  day          int primary key references public.daily_harvests (day) on delete cascade,
  question_ids text[] not null check (array_length(question_ids, 1) = 4)
);

-- The shared answer database. One row per (question, answer key); answer_key is the game's
-- comparison key, so "Red mugs" and "mug" share a row.
create table if not exists public.answer_judgements (
  question_id   text not null references public.bank_questions (id) on delete cascade,
  answer_key    text not null check (length(answer_key) between 1 and 100),
  subject       text not null check (length(subject) between 1 and 80),  -- the answer that was judged
  canonical     text check (length(canonical) <= 80),
  decision      text not null check (decision in ('accept', 'reject', 'uncertain')),
  explanation   text check (length(explanation) <= 200),
  verify        boolean not null default false,       -- the judge asked for a human to check
  source        text not null default 'ai' check (source in ('ai', 'review')),
  model         text,
  review_status text not null default 'auto' check (review_status in ('auto', 'approved', 'overruled')),
  times_seen    int not null default 1,
  created_at    timestamptz not null default now(),
  reviewed_at   timestamptz,
  primary key (question_id, answer_key)
);
create index if not exists answer_judgements_review on public.answer_judgements (review_status, verify, created_at);

-- Checker calls per player per minute (rate limit). Rows older than a day are pruned as it runs.
create table if not exists public.validator_calls (
  player_id uuid not null,
  at        timestamptz not null default now()
);
create index if not exists validator_calls_player_at on public.validator_calls (player_id, at);

alter table public.bank_questions    enable row level security;
alter table public.daily_questions   enable row level security;
alter table public.answer_judgements enable row level security;
alter table public.validator_calls   enable row level security;
revoke all on public.bank_questions, public.daily_questions, public.answer_judgements, public.validator_calls from anon, authenticated;

-- A decision counts for everyone when an editor approved or overruled it, or when the judge was
-- confident (accept/reject without asking for a check).
create or replace function public.judgement_is_settled(j public.answer_judgements)
returns boolean language sql immutable as $$
  select j.decision in ('accept', 'reject') and (j.review_status <> 'auto' or not j.verify)
$$;

-- For the checker (service role): everything it needs in one round trip. Records the call for the
-- rate limit, checks the question is on that day's harvest while it's open, returns the question
-- and any settled decision for this answer key.
create or replace function public.validator_context(p_uid uuid, p_day int, p_question text, p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_calls int;
  v_q     public.bank_questions;
  v_j     public.answer_judgements;
begin
  delete from public.validator_calls where player_id = p_uid and at < now() - interval '1 day';
  insert into public.validator_calls (player_id) values (p_uid);
  select count(*) into v_calls from public.validator_calls where player_id = p_uid and at > now() - interval '1 minute';
  if v_calls > 60 then return jsonb_build_object('error', 'rate'); end if;

  if not exists (
    select 1 from public.daily_questions d join public.daily_harvests h using (day)
    where d.day = p_day and p_question = any (d.question_ids)
      and now() between h.opens_at - interval '1 hour' and h.closes_at + interval '1 day'
  ) then
    return jsonb_build_object('error', 'not_today');
  end if;

  select * into v_q from public.bank_questions where id = p_question;
  if not found then return jsonb_build_object('error', 'not_today'); end if;

  select * into v_j from public.answer_judgements where question_id = p_question and answer_key = p_key;
  if found then
    update public.answer_judgements set times_seen = times_seen + 1 where question_id = p_question and answer_key = p_key;
  end if;

  return jsonb_strip_nulls(jsonb_build_object(
    'question', jsonb_build_object('id', v_q.id, 'prompt', v_q.prompt, 'criteria', v_q.criteria, 'mode', v_q.mode,
                                   'examples', to_jsonb(v_q.examples), 'counterexamples', to_jsonb(v_q.counterexamples)),
    'judgement', case when v_j.question_id is not null and public.judgement_is_settled(v_j) then
                   jsonb_strip_nulls(jsonb_build_object('decision', v_j.decision, 'canonical', v_j.canonical, 'explanation', v_j.explanation))
                 end
  ));
end;
$$;

-- For the checker (service role): store a new decision. An existing row (a concurrent check, or
-- an editor's decision) is kept as it is.
create or replace function public.validator_record(
  p_question text, p_key text, p_subject text, p_decision text, p_canonical text,
  p_explanation text, p_verify boolean, p_model text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.answer_judgements (question_id, answer_key, subject, canonical, decision, explanation, verify, source, model)
  values (p_question, left(p_key, 100), left(p_subject, 80), left(p_canonical, 80), p_decision, left(p_explanation, 200), p_verify, 'ai', p_model)
  on conflict (question_id, answer_key) do nothing
$$;

-- For players: the settled decisions on one harvest's questions, so answers the checker has
-- already judged count instantly. Only for harvests that have opened.
create or replace function public.answer_judgements(p_day int)
returns table (question_id text, answer_key text, decision text, canonical text)
language sql
stable
security definer
set search_path = public
as $$
  select j.question_id, j.answer_key, j.decision, j.canonical
  from public.daily_questions d
  join public.daily_harvests h using (day)
  join public.answer_judgements j on j.question_id = any (d.question_ids)
  where d.day = p_day and h.opens_at <= now() + interval '1 hour'
    and public.judgement_is_settled(j)
  limit 5000
$$;

-- For editors (SQL editor): decisions waiting for a human, most-seen first.
create or replace view public.answer_review_queue
with (security_invoker = true) as
  select question_id, answer_key, subject, decision, canonical, explanation, verify, times_seen, created_at
  from public.answer_judgements
  where review_status = 'auto' and (verify or decision = 'uncertain')
  order by times_seen desc, created_at;
revoke all on public.answer_review_queue from anon, authenticated;

-- For editors: settle one answer.  select public.review_answer('kit-handle', 'raw:mug', 'accept');
create or replace function public.review_answer(p_question text, p_key text, p_decision text, p_canonical text default null)
returns void
language sql
security definer
set search_path = public
as $$
  update public.answer_judgements
  set decision = p_decision,
      canonical = coalesce(p_canonical, canonical),
      review_status = case when p_decision = decision then 'approved' else 'overruled' end,
      source = 'review',
      reviewed_at = now()
  where question_id = p_question and answer_key = p_key
$$;

revoke all on function public.validator_context(uuid, int, text, text) from public, anon, authenticated;
revoke all on function public.validator_record(text, text, text, text, text, text, boolean, text) from public, anon, authenticated;
revoke all on function public.review_answer(text, text, text, text) from public, anon, authenticated;
revoke all on function public.judgement_is_settled(public.answer_judgements) from public, anon, authenticated;
grant execute on function public.validator_context(uuid, int, text, text) to service_role;
grant execute on function public.validator_record(text, text, text, text, text, text, boolean, text) to service_role;
revoke all on function public.answer_judgements(int) from public;
grant execute on function public.answer_judgements(int) to anon, authenticated;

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

begin;
insert into public.scoring_config (version, aura_per_answer, answers_per_rank, rank_names) values (3, 100, null, array['Aura Bankruptcy', 'Aura Peasant', 'Aura Apprentice', 'Aura Harvester', 'Aura Merchant', 'Aura Lord', 'Aura Emperor', 'Aura Messiah', 'The Chosen One'])
  on conflict (version) do update set aura_per_answer = excluded.aura_per_answer, answers_per_rank = excluded.answers_per_rank, rank_names = excluded.rank_names;
insert into public.daily_harvests (day, harvest_key, max_per_season, opens_at, closes_at) values
  (1, 't1', array[51, 11, 17, 10], '2026-12-01T05:00:00.000Z', '2026-12-02T05:00:00.000Z'),
  (2, 't2', array[151, 14, 17, 25], '2026-12-02T05:00:00.000Z', '2026-12-03T05:00:00.000Z'),
  (3, 't3', array[32, 12, 25, 18], '2026-12-03T05:00:00.000Z', '2026-12-04T05:00:00.000Z'),
  (4, 't4', array[38, 8, 14, 14], '2026-12-04T05:00:00.000Z', '2026-12-05T05:00:00.000Z'),
  (5, 't5', array[13, 7, 21, 47], '2026-12-05T05:00:00.000Z', '2026-12-06T05:00:00.000Z'),
  (6, 't6', array[12, 10, 8, 15], '2026-12-06T05:00:00.000Z', '2026-12-07T05:00:00.000Z'),
  (7, 't7', array[45, 23, 9, 35], '2026-12-07T05:00:00.000Z', '2026-12-08T05:00:00.000Z'),
  (8, 't8', array[31, 32, 50, 9], '2026-12-08T05:00:00.000Z', '2026-12-09T05:00:00.000Z'),
  (9, 't9', array[54, 66, 24, 20], '2026-12-09T05:00:00.000Z', '2026-12-10T05:00:00.000Z'),
  (10, 't10', array[118, 13, 13, 7], '2026-12-10T05:00:00.000Z', '2026-12-11T05:00:00.000Z'),
  (11, 't11', array[9, 13, 7, 13], '2026-12-11T05:00:00.000Z', '2026-12-12T05:00:00.000Z'),
  (12, 't12', array[30, 8, 35, 13], '2026-12-12T05:00:00.000Z', '2026-12-13T05:00:00.000Z'),
  (13, 't13', array[55, 31, 27, 7], '2026-12-13T05:00:00.000Z', '2026-12-14T05:00:00.000Z'),
  (14, 't14', array[30, 14, 49, 21], '2026-12-14T05:00:00.000Z', '2026-12-15T05:00:00.000Z'),
  (15, 't15', array[50, 20, 27, 28], '2026-12-15T05:00:00.000Z', '2026-12-16T05:00:00.000Z'),
  (16, 'q16', array[17, 150, 150, 150], '2026-12-16T05:00:00.000Z', '2026-12-17T05:00:00.000Z'),
  (17, 'q17', array[150, 150, 150, 150], '2026-12-17T05:00:00.000Z', '2026-12-18T05:00:00.000Z'),
  (18, 'q18', array[150, 150, 27, 150], '2026-12-18T05:00:00.000Z', '2026-12-19T05:00:00.000Z'),
  (19, 'q19', array[150, 150, 150, 150], '2026-12-19T05:00:00.000Z', '2026-12-20T05:00:00.000Z'),
  (20, 'q20', array[64, 150, 150, 150], '2026-12-20T05:00:00.000Z', '2026-12-21T05:00:00.000Z'),
  (21, 'q21', array[150, 150, 150, 45], '2026-12-21T05:00:00.000Z', '2026-12-22T05:00:00.000Z'),
  (22, 'q22', array[150, 150, 150, 150], '2026-12-22T05:00:00.000Z', '2026-12-23T05:00:00.000Z'),
  (23, 'q23', array[150, 50, 150, 150], '2026-12-23T05:00:00.000Z', '2026-12-24T05:00:00.000Z'),
  (24, 'q24', array[13, 150, 150, 150], '2026-12-24T05:00:00.000Z', '2026-12-25T05:00:00.000Z'),
  (25, 'q25', array[150, 150, 150, 32], '2026-12-25T05:00:00.000Z', '2026-12-26T05:00:00.000Z'),
  (26, 'q26', array[150, 55, 150, 150], '2026-12-26T05:00:00.000Z', '2026-12-27T05:00:00.000Z'),
  (27, 'q27', array[150, 28, 150, 150], '2026-12-27T05:00:00.000Z', '2026-12-28T05:00:00.000Z'),
  (28, 'q28', array[150, 150, 150, 150], '2026-12-28T05:00:00.000Z', '2026-12-29T05:00:00.000Z'),
  (29, 'q29', array[150, 150, 150, 31], '2026-12-29T05:00:00.000Z', '2026-12-30T05:00:00.000Z'),
  (30, 'q30', array[150, 150, 53, 150], '2026-12-30T05:00:00.000Z', '2026-12-31T05:00:00.000Z'),
  (31, 'q31', array[150, 51, 150, 150], '2026-12-31T05:00:00.000Z', '2027-01-01T05:00:00.000Z'),
  (32, 'q32', array[53, 150, 30, 150], '2027-01-01T05:00:00.000Z', '2027-01-02T05:00:00.000Z'),
  (33, 'q33', array[150, 150, 150, 26], '2027-01-02T05:00:00.000Z', '2027-01-03T05:00:00.000Z'),
  (34, 'q34', array[45, 150, 151, 150], '2027-01-03T05:00:00.000Z', '2027-01-04T05:00:00.000Z'),
  (35, 'q35', array[150, 21, 48, 150], '2027-01-04T05:00:00.000Z', '2027-01-05T05:00:00.000Z'),
  (36, 'q36', array[54, 150, 150, 150], '2027-01-05T05:00:00.000Z', '2027-01-06T05:00:00.000Z'),
  (37, 'q37', array[150, 54, 150, 30], '2027-01-06T05:00:00.000Z', '2027-01-07T05:00:00.000Z'),
  (38, 'q38', array[150, 150, 23, 150], '2027-01-07T05:00:00.000Z', '2027-01-08T05:00:00.000Z'),
  (39, 'q39', array[150, 27, 150, 150], '2027-01-08T05:00:00.000Z', '2027-01-09T05:00:00.000Z'),
  (40, 'q40', array[42, 150, 150, 150], '2027-01-09T05:00:00.000Z', '2027-01-10T05:00:00.000Z'),
  (41, 'q41', array[150, 150, 150, 98], '2027-01-10T05:00:00.000Z', '2027-01-11T05:00:00.000Z'),
  (42, 'q42', array[150, 150, 70, 150], '2027-01-11T05:00:00.000Z', '2027-01-12T05:00:00.000Z'),
  (43, 'q43', array[150, 65, 150, 150], '2027-01-12T05:00:00.000Z', '2027-01-13T05:00:00.000Z'),
  (44, 'q44', array[34, 150, 150, 150], '2027-01-13T05:00:00.000Z', '2027-01-14T05:00:00.000Z'),
  (45, 'q45', array[150, 150, 150, 27], '2027-01-14T05:00:00.000Z', '2027-01-15T05:00:00.000Z'),
  (46, 'q46', array[150, 150, 64, 150], '2027-01-15T05:00:00.000Z', '2027-01-16T05:00:00.000Z'),
  (47, 'q47', array[150, 150, 150, 150], '2027-01-16T05:00:00.000Z', '2027-01-17T05:00:00.000Z'),
  (48, 'q48', array[50, 150, 150, 150], '2027-01-17T05:00:00.000Z', '2027-01-18T05:00:00.000Z'),
  (49, 'q49', array[150, 150, 150, 45], '2027-01-18T05:00:00.000Z', '2027-01-19T05:00:00.000Z'),
  (50, 'q50', array[150, 150, 32, 150], '2027-01-19T05:00:00.000Z', '2027-01-20T05:00:00.000Z'),
  (51, 'q51', array[55, 13, 150, 150], '2027-01-20T05:00:00.000Z', '2027-01-21T05:00:00.000Z'),
  (52, 'q52', array[150, 150, 150, 150], '2027-01-21T05:00:00.000Z', '2027-01-22T05:00:00.000Z'),
  (53, 'q53', array[150, 150, 150, 31], '2027-01-22T05:00:00.000Z', '2027-01-23T05:00:00.000Z'),
  (54, 'q54', array[150, 150, 53, 150], '2027-01-23T05:00:00.000Z', '2027-01-24T05:00:00.000Z'),
  (55, 'q55', array[150, 26, 150, 150], '2027-01-24T05:00:00.000Z', '2027-01-25T05:00:00.000Z'),
  (56, 'q56', array[51, 150, 150, 45], '2027-01-25T05:00:00.000Z', '2027-01-26T05:00:00.000Z'),
  (57, 'q57', array[150, 30, 150, 53], '2027-01-26T05:00:00.000Z', '2027-01-27T05:00:00.000Z'),
  (58, 'q58', array[150, 150, 21, 150], '2027-01-27T05:00:00.000Z', '2027-01-28T05:00:00.000Z'),
  (59, 'q59', array[150, 48, 150, 150], '2027-01-28T05:00:00.000Z', '2027-01-29T05:00:00.000Z'),
  (60, 'q60', array[151, 150, 150, 150], '2027-01-29T05:00:00.000Z', '2027-01-30T05:00:00.000Z'),
  (61, 'q61', array[150, 150, 150, 54], '2027-01-30T05:00:00.000Z', '2027-01-31T05:00:00.000Z'),
  (62, 'q62', array[150, 150, 23, 150], '2027-01-31T05:00:00.000Z', '2027-02-01T05:00:00.000Z'),
  (63, 'q63', array[150, 54, 150, 150], '2027-02-01T05:00:00.000Z', '2027-02-02T05:00:00.000Z'),
  (64, 'q64', array[30, 150, 150, 150], '2027-02-02T05:00:00.000Z', '2027-02-03T05:00:00.000Z'),
  (65, 'q65', array[150, 150, 42, 27], '2027-02-03T05:00:00.000Z', '2027-02-04T05:00:00.000Z'),
  (66, 'q66', array[150, 150, 98, 150], '2027-02-04T05:00:00.000Z', '2027-02-05T05:00:00.000Z'),
  (67, 'q67', array[150, 150, 150, 64], '2027-02-05T05:00:00.000Z', '2027-02-06T05:00:00.000Z'),
  (68, 'q68', array[150, 150, 150, 150], '2027-02-06T05:00:00.000Z', '2027-02-07T05:00:00.000Z'),
  (69, 'q69', array[150, 150, 150, 17], '2027-02-07T05:00:00.000Z', '2027-02-08T05:00:00.000Z'),
  (70, 'q70', array[150, 150, 65, 150], '2027-02-08T05:00:00.000Z', '2027-02-09T05:00:00.000Z'),
  (71, 'q71', array[150, 70, 150, 150], '2027-02-09T05:00:00.000Z', '2027-02-10T05:00:00.000Z'),
  (72, 'q72', array[50, 150, 150, 150], '2027-02-10T05:00:00.000Z', '2027-02-11T05:00:00.000Z'),
  (73, 'q73', array[150, 150, 150, 27], '2027-02-11T05:00:00.000Z', '2027-02-12T05:00:00.000Z'),
  (74, 'q74', array[150, 150, 28, 150], '2027-02-12T05:00:00.000Z', '2027-02-13T05:00:00.000Z'),
  (75, 'q75', array[150, 150, 150, 150], '2027-02-13T05:00:00.000Z', '2027-02-14T05:00:00.000Z'),
  (76, 'q76', array[45, 150, 31, 150], '2027-02-14T05:00:00.000Z', '2027-02-15T05:00:00.000Z'),
  (77, 'q77', array[150, 150, 150, 32], '2027-02-15T05:00:00.000Z', '2027-02-16T05:00:00.000Z'),
  (78, 'q78', array[150, 55, 13, 150], '2027-02-16T05:00:00.000Z', '2027-02-17T05:00:00.000Z'),
  (79, 'q79', array[150, 53, 150, 150], '2027-02-17T05:00:00.000Z', '2027-02-18T05:00:00.000Z'),
  (80, 'q80', array[26, 150, 150, 150], '2027-02-18T05:00:00.000Z', '2027-02-19T05:00:00.000Z'),
  (81, 'q81', array[150, 150, 150, 45], '2027-02-19T05:00:00.000Z', '2027-02-20T05:00:00.000Z'),
  (82, 'q82', array[150, 150, 30, 150], '2027-02-20T05:00:00.000Z', '2027-02-21T05:00:00.000Z'),
  (83, 'q83', array[150, 51, 150, 150], '2027-02-21T05:00:00.000Z', '2027-02-22T05:00:00.000Z'),
  (84, 'q84', array[53, 150, 150, 150], '2027-02-22T05:00:00.000Z', '2027-02-23T05:00:00.000Z'),
  (85, 'q85', array[150, 150, 48, 21], '2027-02-23T05:00:00.000Z', '2027-02-24T05:00:00.000Z'),
  (86, 'q86', array[150, 150, 151, 150], '2027-02-24T05:00:00.000Z', '2027-02-25T05:00:00.000Z'),
  (87, 'q87', array[150, 54, 150, 150], '2027-02-25T05:00:00.000Z', '2027-02-26T05:00:00.000Z'),
  (88, 'q88', array[54, 150, 150, 150], '2027-02-26T05:00:00.000Z', '2027-02-27T05:00:00.000Z'),
  (89, 'q89', array[150, 150, 150, 30], '2027-02-27T05:00:00.000Z', '2027-02-28T05:00:00.000Z'),
  (90, 'q90', array[150, 150, 23, 27], '2027-02-28T05:00:00.000Z', '2027-03-01T05:00:00.000Z'),
  (91, 'q91', array[150, 34, 150, 150], '2027-03-01T05:00:00.000Z', '2027-03-02T05:00:00.000Z'),
  (92, 'q92', array[42, 150, 150, 150], '2027-03-02T05:00:00.000Z', '2027-03-03T05:00:00.000Z'),
  (93, 'q93', array[150, 150, 150, 98], '2027-03-03T05:00:00.000Z', '2027-03-04T05:00:00.000Z'),
  (94, 'q94', array[150, 150, 64, 150], '2027-03-04T05:00:00.000Z', '2027-03-05T05:00:00.000Z'),
  (95, 'q95', array[150, 150, 150, 150], '2027-03-05T05:00:00.000Z', '2027-03-06T05:00:00.000Z'),
  (96, 'q96', array[27, 150, 150, 150], '2027-03-06T05:00:00.000Z', '2027-03-07T05:00:00.000Z'),
  (97, 'q97', array[150, 150, 150, 65], '2027-03-07T05:00:00.000Z', '2027-03-08T05:00:00.000Z'),
  (98, 'q98', array[50, 150, 70, 150], '2027-03-08T05:00:00.000Z', '2027-03-09T05:00:00.000Z'),
  (99, 'q99', array[150, 55, 150, 150], '2027-03-09T05:00:00.000Z', '2027-03-10T05:00:00.000Z'),
  (100, 'q100', array[150, 150, 150, 150], '2027-03-10T05:00:00.000Z', '2027-03-11T05:00:00.000Z'),
  (101, 'q101', array[150, 150, 150, 31], '2027-03-11T05:00:00.000Z', '2027-03-12T05:00:00.000Z'),
  (102, 'q102', array[150, 150, 45, 150], '2027-03-12T05:00:00.000Z', '2027-03-13T05:00:00.000Z'),
  (103, 'q103', array[150, 32, 150, 150], '2027-03-13T05:00:00.000Z', '2027-03-14T05:00:00.000Z'),
  (104, 'q104', array[13, 150, 150, 53], '2027-03-14T05:00:00.000Z', '2027-03-15T04:00:00.000Z'),
  (105, 'q105', array[150, 150, 150, 17], '2027-03-15T04:00:00.000Z', '2027-03-16T04:00:00.000Z'),
  (106, 'q106', array[150, 45, 26, 150], '2027-03-16T04:00:00.000Z', '2027-03-17T04:00:00.000Z'),
  (107, 'q107', array[150, 53, 150, 150], '2027-03-17T04:00:00.000Z', '2027-03-18T04:00:00.000Z'),
  (108, 'q108', array[30, 150, 150, 150], '2027-03-18T04:00:00.000Z', '2027-03-19T04:00:00.000Z'),
  (109, 'q109', array[150, 150, 150, 51], '2027-03-19T04:00:00.000Z', '2027-03-20T04:00:00.000Z'),
  (110, 'q110', array[150, 150, 54, 150], '2027-03-20T04:00:00.000Z', '2027-03-21T04:00:00.000Z'),
  (111, 'q111', array[150, 28, 150, 150], '2027-03-21T04:00:00.000Z', '2027-03-22T04:00:00.000Z'),
  (112, 'q112', array[21, 151, 150, 150], '2027-03-22T04:00:00.000Z', '2027-03-23T04:00:00.000Z'),
  (113, 'q113', array[150, 150, 150, 48], '2027-03-23T04:00:00.000Z', '2027-03-24T04:00:00.000Z'),
  (114, 'q114', array[30, 150, 27, 150], '2027-03-24T04:00:00.000Z', '2027-03-25T04:00:00.000Z'),
  (115, 'q115', array[150, 23, 54, 150], '2027-03-25T04:00:00.000Z', '2027-03-26T04:00:00.000Z'),
  (116, 'q116', array[150, 150, 150, 150], '2027-03-26T04:00:00.000Z', '2027-03-27T04:00:00.000Z'),
  (117, 'q117', array[150, 150, 42, 150], '2027-03-27T04:00:00.000Z', '2027-03-28T04:00:00.000Z'),
  (118, 'q118', array[150, 150, 98, 150], '2027-03-28T04:00:00.000Z', '2027-03-29T04:00:00.000Z'),
  (119, 'q119', array[150, 150, 150, 150], '2027-03-29T04:00:00.000Z', '2027-03-30T04:00:00.000Z'),
  (120, 'q120', array[64, 150, 150, 150], '2027-03-30T04:00:00.000Z', '2027-03-31T04:00:00.000Z'),
  (121, 'q121', array[150, 150, 150, 27], '2027-03-31T04:00:00.000Z', '2027-04-01T04:00:00.000Z'),
  (122, 'q122', array[150, 150, 65, 150], '2027-04-01T04:00:00.000Z', '2027-04-02T04:00:00.000Z'),
  (123, 'q123', array[150, 55, 150, 150], '2027-04-02T04:00:00.000Z', '2027-04-03T04:00:00.000Z'),
  (124, 'q124', array[50, 150, 150, 150], '2027-04-03T04:00:00.000Z', '2027-04-04T04:00:00.000Z'),
  (125, 'q125', array[150, 150, 150, 70], '2027-04-04T04:00:00.000Z', '2027-04-05T04:00:00.000Z'),
  (126, 'q126', array[150, 150, 31, 150], '2027-04-05T04:00:00.000Z', '2027-04-06T04:00:00.000Z'),
  (127, 'q127', array[150, 32, 150, 150], '2027-04-06T04:00:00.000Z', '2027-04-07T04:00:00.000Z'),
  (128, 'q128', array[45, 150, 150, 150], '2027-04-07T04:00:00.000Z', '2027-04-08T04:00:00.000Z'),
  (129, 'q129', array[150, 150, 150, 34], '2027-04-08T04:00:00.000Z', '2027-04-09T04:00:00.000Z'),
  (130, 'q130', array[150, 150, 13, 150], '2027-04-09T04:00:00.000Z', '2027-04-10T04:00:00.000Z'),
  (131, 'q131', array[150, 53, 150, 150], '2027-04-10T04:00:00.000Z', '2027-04-11T04:00:00.000Z'),
  (132, 'q132', array[45, 150, 53, 150], '2027-04-11T04:00:00.000Z', '2027-04-12T04:00:00.000Z'),
  (133, 'q133', array[150, 150, 150, 26], '2027-04-12T04:00:00.000Z', '2027-04-13T04:00:00.000Z'),
  (134, 'q134', array[21, 150, 30, 150], '2027-04-13T04:00:00.000Z', '2027-04-14T04:00:00.000Z'),
  (135, 'q135', array[150, 51, 150, 54], '2027-04-14T04:00:00.000Z', '2027-04-15T04:00:00.000Z'),
  (136, 'q136', array[151, 150, 150, 150], '2027-04-15T04:00:00.000Z', '2027-04-16T04:00:00.000Z'),
  (137, 'q137', array[150, 150, 150, 48], '2027-04-16T04:00:00.000Z', '2027-04-17T04:00:00.000Z'),
  (138, 'q138', array[150, 150, 17, 150], '2027-04-17T04:00:00.000Z', '2027-04-18T04:00:00.000Z'),
  (139, 'q139', array[150, 27, 150, 23], '2027-04-18T04:00:00.000Z', '2027-04-19T04:00:00.000Z'),
  (140, 'q140', array[30, 150, 150, 150], '2027-04-19T04:00:00.000Z', '2027-04-20T04:00:00.000Z'),
  (141, 'q141', array[150, 150, 150, 98], '2027-04-20T04:00:00.000Z', '2027-04-21T04:00:00.000Z'),
  (142, 'q142', array[150, 150, 54, 150], '2027-04-21T04:00:00.000Z', '2027-04-22T04:00:00.000Z'),
  (143, 'q143', array[150, 150, 150, 150], '2027-04-22T04:00:00.000Z', '2027-04-23T04:00:00.000Z'),
  (144, 'q144', array[150, 150, 150, 150], '2027-04-23T04:00:00.000Z', '2027-04-24T04:00:00.000Z'),
  (145, 'q145', array[150, 150, 150, 42], '2027-04-24T04:00:00.000Z', '2027-04-25T04:00:00.000Z'),
  (146, 'q146', array[150, 150, 64, 150], '2027-04-25T04:00:00.000Z', '2027-04-26T04:00:00.000Z'),
  (147, 'q147', array[150, 27, 150, 150], '2027-04-26T04:00:00.000Z', '2027-04-27T04:00:00.000Z'),
  (148, 'q148', array[55, 150, 150, 150], '2027-04-27T04:00:00.000Z', '2027-04-28T04:00:00.000Z'),
  (149, 'q149', array[150, 150, 150, 50], '2027-04-28T04:00:00.000Z', '2027-04-29T04:00:00.000Z'),
  (150, 'q150', array[150, 150, 65, 150], '2027-04-29T04:00:00.000Z', '2027-04-30T04:00:00.000Z'),
  (151, 'q151', array[150, 28, 150, 70], '2027-04-30T04:00:00.000Z', '2027-05-01T04:00:00.000Z'),
  (152, 'q152', array[32, 150, 150, 150], '2027-05-01T04:00:00.000Z', '2027-05-02T04:00:00.000Z'),
  (153, 'q153', array[150, 150, 150, 31], '2027-05-02T04:00:00.000Z', '2027-05-03T04:00:00.000Z'),
  (154, 'q154', array[150, 13, 150, 150], '2027-05-03T04:00:00.000Z', '2027-05-04T04:00:00.000Z'),
  (155, 'q155', array[150, 45, 150, 150], '2027-05-04T04:00:00.000Z', '2027-05-05T04:00:00.000Z'),
  (156, 'q156', array[26, 150, 45, 150], '2027-05-05T04:00:00.000Z', '2027-05-06T04:00:00.000Z'),
  (157, 'q157', array[150, 150, 150, 53], '2027-05-06T04:00:00.000Z', '2027-05-07T04:00:00.000Z'),
  (158, 'q158', array[150, 150, 151, 150], '2027-05-07T04:00:00.000Z', '2027-05-08T04:00:00.000Z'),
  (159, 'q159', array[150, 53, 30, 150], '2027-05-08T04:00:00.000Z', '2027-05-09T04:00:00.000Z'),
  (160, 'q160', array[51, 150, 150, 150], '2027-05-09T04:00:00.000Z', '2027-05-10T04:00:00.000Z'),
  (161, 'q161', array[150, 150, 150, 34], '2027-05-10T04:00:00.000Z', '2027-05-11T04:00:00.000Z'),
  (162, 'q162', array[150, 150, 21, 54], '2027-05-11T04:00:00.000Z', '2027-05-12T04:00:00.000Z'),
  (163, 'q163', array[150, 48, 150, 150], '2027-05-12T04:00:00.000Z', '2027-05-13T04:00:00.000Z'),
  (164, 'q164', array[27, 150, 150, 150], '2027-05-13T04:00:00.000Z', '2027-05-14T04:00:00.000Z'),
  (165, 'q165', array[150, 150, 150, 98], '2027-05-14T04:00:00.000Z', '2027-05-15T04:00:00.000Z'),
  (166, 'q166', array[150, 150, 23, 150], '2027-05-15T04:00:00.000Z', '2027-05-16T04:00:00.000Z'),
  (167, 'q167', array[150, 30, 150, 150], '2027-05-16T04:00:00.000Z', '2027-05-17T04:00:00.000Z'),
  (168, 'q168', array[54, 150, 150, 150], '2027-05-17T04:00:00.000Z', '2027-05-18T04:00:00.000Z'),
  (169, 'q169', array[150, 150, 150, 17], '2027-05-18T04:00:00.000Z', '2027-05-19T04:00:00.000Z'),
  (170, 'q170', array[150, 150, 150, 150], '2027-05-19T04:00:00.000Z', '2027-05-20T04:00:00.000Z'),
  (171, 'q171', array[150, 64, 150, 150], '2027-05-20T04:00:00.000Z', '2027-05-21T04:00:00.000Z'),
  (172, 'q172', array[27, 150, 150, 150], '2027-05-21T04:00:00.000Z', '2027-05-22T04:00:00.000Z'),
  (173, 'q173', array[150, 150, 150, 42], '2027-05-22T04:00:00.000Z', '2027-05-23T04:00:00.000Z'),
  (174, 'q174', array[150, 150, 50, 150], '2027-05-23T04:00:00.000Z', '2027-05-24T04:00:00.000Z'),
  (175, 'q175', array[150, 55, 150, 150], '2027-05-24T04:00:00.000Z', '2027-05-25T04:00:00.000Z'),
  (176, 'q176', array[70, 150, 150, 31], '2027-05-25T04:00:00.000Z', '2027-05-26T04:00:00.000Z'),
  (177, 'q177', array[150, 150, 150, 150], '2027-05-26T04:00:00.000Z', '2027-05-27T04:00:00.000Z'),
  (178, 'q178', array[150, 150, 65, 150], '2027-05-27T04:00:00.000Z', '2027-05-28T04:00:00.000Z'),
  (179, 'q179', array[150, 32, 13, 150], '2027-05-28T04:00:00.000Z', '2027-05-29T04:00:00.000Z'),
  (180, 'q180', array[28, 150, 150, 150], '2027-05-29T04:00:00.000Z', '2027-05-30T04:00:00.000Z'),
  (181, 'q181', array[150, 150, 150, 151], '2027-05-30T04:00:00.000Z', '2027-05-31T04:00:00.000Z'),
  (182, 'q182', array[150, 150, 26, 53], '2027-05-31T04:00:00.000Z', '2027-06-01T04:00:00.000Z'),
  (183, 'q183', array[150, 45, 150, 150], '2027-06-01T04:00:00.000Z', '2027-06-02T04:00:00.000Z'),
  (184, 'q184', array[45, 150, 150, 150], '2027-06-02T04:00:00.000Z', '2027-06-03T04:00:00.000Z'),
  (185, 'q185', array[150, 150, 150, 53], '2027-06-03T04:00:00.000Z', '2027-06-04T04:00:00.000Z'),
  (186, 'q186', array[150, 150, 30, 150], '2027-06-04T04:00:00.000Z', '2027-06-05T04:00:00.000Z'),
  (187, 'q187', array[150, 51, 150, 150], '2027-06-05T04:00:00.000Z', '2027-06-06T04:00:00.000Z'),
  (188, 'q188', array[54, 150, 150, 150], '2027-06-06T04:00:00.000Z', '2027-06-07T04:00:00.000Z'),
  (189, 'q189', array[150, 150, 150, 34], '2027-06-07T04:00:00.000Z', '2027-06-08T04:00:00.000Z'),
  (190, 'q190', array[150, 150, 48, 150], '2027-06-08T04:00:00.000Z', '2027-06-09T04:00:00.000Z'),
  (191, 'q191', array[150, 21, 150, 150], '2027-06-09T04:00:00.000Z', '2027-06-10T04:00:00.000Z'),
  (192, 'q192', array[27, 150, 150, 30], '2027-06-10T04:00:00.000Z', '2027-06-11T04:00:00.000Z'),
  (193, 'q193', array[150, 150, 150, 98], '2027-06-11T04:00:00.000Z', '2027-06-12T04:00:00.000Z'),
  (194, 'q194', array[150, 150, 23, 150], '2027-06-12T04:00:00.000Z', '2027-06-13T04:00:00.000Z'),
  (195, 'q195', array[150, 54, 150, 150], '2027-06-13T04:00:00.000Z', '2027-06-14T04:00:00.000Z'),
  (196, 'q196', array[27, 150, 150, 150], '2027-06-14T04:00:00.000Z', '2027-06-15T04:00:00.000Z'),
  (197, 'q197', array[150, 150, 150, 150], '2027-06-15T04:00:00.000Z', '2027-06-16T04:00:00.000Z'),
  (198, 'q198', array[150, 150, 64, 150], '2027-06-16T04:00:00.000Z', '2027-06-17T04:00:00.000Z'),
  (199, 'q199', array[150, 42, 150, 150], '2027-06-17T04:00:00.000Z', '2027-06-18T04:00:00.000Z'),
  (200, 'q200', array[50, 150, 150, 150], '2027-06-18T04:00:00.000Z', '2027-06-19T04:00:00.000Z'),
  (201, 'q201', array[150, 150, 150, 55], '2027-06-19T04:00:00.000Z', '2027-06-20T04:00:00.000Z'),
  (202, 'q202', array[150, 150, 70, 150], '2027-06-20T04:00:00.000Z', '2027-06-21T04:00:00.000Z'),
  (203, 'q203', array[150, 31, 32, 150], '2027-06-21T04:00:00.000Z', '2027-06-22T04:00:00.000Z'),
  (204, 'q204', array[65, 150, 150, 150], '2027-06-22T04:00:00.000Z', '2027-06-23T04:00:00.000Z'),
  (205, 'q205', array[150, 150, 150, 45], '2027-06-23T04:00:00.000Z', '2027-06-24T04:00:00.000Z'),
  (206, 'q206', array[150, 150, 13, 53], '2027-06-24T04:00:00.000Z', '2027-06-25T04:00:00.000Z'),
  (207, 'q207', array[150, 26, 150, 150], '2027-06-25T04:00:00.000Z', '2027-06-26T04:00:00.000Z'),
  (208, 'q208', array[151, 150, 150, 150], '2027-06-26T04:00:00.000Z', '2027-06-27T04:00:00.000Z'),
  (209, 'q209', array[150, 150, 150, 45], '2027-06-27T04:00:00.000Z', '2027-06-28T04:00:00.000Z'),
  (210, 'q210', array[150, 150, 53, 150], '2027-06-28T04:00:00.000Z', '2027-06-29T04:00:00.000Z'),
  (211, 'q211', array[150, 17, 150, 150], '2027-06-29T04:00:00.000Z', '2027-06-30T04:00:00.000Z'),
  (212, 'q212', array[30, 150, 150, 150], '2027-06-30T04:00:00.000Z', '2027-07-01T04:00:00.000Z'),
  (213, 'q213', array[150, 150, 150, 54], '2027-07-01T04:00:00.000Z', '2027-07-02T04:00:00.000Z'),
  (214, 'q214', array[150, 150, 51, 150], '2027-07-02T04:00:00.000Z', '2027-07-03T04:00:00.000Z'),
  (215, 'q215', array[150, 48, 150, 150], '2027-07-03T04:00:00.000Z', '2027-07-04T04:00:00.000Z'),
  (216, 'q216', array[23, 150, 150, 150], '2027-07-04T04:00:00.000Z', '2027-07-05T04:00:00.000Z'),
  (217, 'q217', array[150, 27, 150, 21], '2027-07-05T04:00:00.000Z', '2027-07-06T04:00:00.000Z'),
  (218, 'q218', array[150, 150, 30, 150], '2027-07-06T04:00:00.000Z', '2027-07-07T04:00:00.000Z'),
  (219, 'q219', array[150, 98, 150, 150], '2027-07-07T04:00:00.000Z', '2027-07-08T04:00:00.000Z'),
  (220, 'q220', array[54, 150, 150, 150], '2027-07-08T04:00:00.000Z', '2027-07-09T04:00:00.000Z'),
  (221, 'q221', array[150, 150, 150, 27], '2027-07-09T04:00:00.000Z', '2027-07-10T04:00:00.000Z'),
  (222, 'q222', array[150, 150, 50, 150], '2027-07-10T04:00:00.000Z', '2027-07-11T04:00:00.000Z'),
  (223, 'q223', array[150, 64, 150, 150], '2027-07-11T04:00:00.000Z', '2027-07-12T04:00:00.000Z'),
  (224, 'q224', array[42, 150, 150, 150], '2027-07-12T04:00:00.000Z', '2027-07-13T04:00:00.000Z'),
  (225, 'q225', array[150, 150, 150, 28], '2027-07-13T04:00:00.000Z', '2027-07-14T04:00:00.000Z'),
  (226, 'q226', array[55, 150, 150, 150], '2027-07-14T04:00:00.000Z', '2027-07-15T04:00:00.000Z'),
  (227, 'q227', array[150, 70, 150, 150], '2027-07-15T04:00:00.000Z', '2027-07-16T04:00:00.000Z'),
  (228, 'q228', array[45, 150, 150, 150], '2027-07-16T04:00:00.000Z', '2027-07-17T04:00:00.000Z'),
  (229, 'q229', array[150, 150, 150, 31], '2027-07-17T04:00:00.000Z', '2027-07-18T04:00:00.000Z'),
  (230, 'q230', array[150, 150, 32, 150], '2027-07-18T04:00:00.000Z', '2027-07-19T04:00:00.000Z'),
  (231, 'q231', array[150, 65, 150, 150], '2027-07-19T04:00:00.000Z', '2027-07-20T04:00:00.000Z'),
  (232, 'q232', array[53, 150, 150, 150], '2027-07-20T04:00:00.000Z', '2027-07-21T04:00:00.000Z'),
  (233, 'q233', array[150, 150, 150, 151], '2027-07-21T04:00:00.000Z', '2027-07-22T04:00:00.000Z'),
  (234, 'q234', array[150, 13, 26, 150], '2027-07-22T04:00:00.000Z', '2027-07-23T04:00:00.000Z'),
  (235, 'q235', array[150, 54, 150, 150], '2027-07-23T04:00:00.000Z', '2027-07-24T04:00:00.000Z'),
  (236, 'q236', array[34, 150, 150, 150], '2027-07-24T04:00:00.000Z', '2027-07-25T04:00:00.000Z'),
  (237, 'q237', array[150, 150, 150, 53], '2027-07-25T04:00:00.000Z', '2027-07-26T04:00:00.000Z'),
  (238, 'q238', array[150, 150, 30, 150], '2027-07-26T04:00:00.000Z', '2027-07-27T04:00:00.000Z'),
  (239, 'q239', array[150, 45, 150, 150], '2027-07-27T04:00:00.000Z', '2027-07-28T04:00:00.000Z'),
  (240, 'q240', array[51, 150, 150, 150], '2027-07-28T04:00:00.000Z', '2027-07-29T04:00:00.000Z'),
  (241, 'q241', array[150, 150, 150, 48], '2027-07-29T04:00:00.000Z', '2027-07-30T04:00:00.000Z'),
  (242, 'q242', array[150, 150, 23, 27], '2027-07-30T04:00:00.000Z', '2027-07-31T04:00:00.000Z'),
  (243, 'q243', array[150, 30, 150, 150], '2027-07-31T04:00:00.000Z', '2027-08-01T04:00:00.000Z'),
  (244, 'q244', array[98, 150, 150, 150], '2027-08-01T04:00:00.000Z', '2027-08-02T04:00:00.000Z'),
  (245, 'q245', array[150, 150, 150, 21], '2027-08-02T04:00:00.000Z', '2027-08-03T04:00:00.000Z'),
  (246, 'q246', array[150, 150, 54, 150], '2027-08-03T04:00:00.000Z', '2027-08-04T04:00:00.000Z'),
  (247, 'q247', array[150, 50, 150, 150], '2027-08-04T04:00:00.000Z', '2027-08-05T04:00:00.000Z'),
  (248, 'q248', array[64, 150, 150, 150], '2027-08-05T04:00:00.000Z', '2027-08-06T04:00:00.000Z'),
  (249, 'q249', array[150, 150, 150, 27], '2027-08-06T04:00:00.000Z', '2027-08-07T04:00:00.000Z'),
  (250, 'q250', array[150, 150, 42, 150], '2027-08-07T04:00:00.000Z', '2027-08-08T04:00:00.000Z'),
  (251, 'q251', array[150, 55, 150, 150], '2027-08-08T04:00:00.000Z', '2027-08-09T04:00:00.000Z'),
  (252, 'q252', array[70, 150, 150, 150], '2027-08-09T04:00:00.000Z', '2027-08-10T04:00:00.000Z'),
  (253, 'q253', array[150, 150, 150, 31], '2027-08-10T04:00:00.000Z', '2027-08-11T04:00:00.000Z'),
  (254, 'q254', array[150, 45, 150, 150], '2027-08-11T04:00:00.000Z', '2027-08-12T04:00:00.000Z'),
  (255, 'q255', array[150, 53, 150, 150], '2027-08-12T04:00:00.000Z', '2027-08-13T04:00:00.000Z'),
  (256, 'q256', array[65, 150, 150, 150], '2027-08-13T04:00:00.000Z', '2027-08-14T04:00:00.000Z'),
  (257, 'q257', array[150, 150, 150, 151], '2027-08-14T04:00:00.000Z', '2027-08-15T04:00:00.000Z'),
  (258, 'q258', array[150, 150, 32, 150], '2027-08-15T04:00:00.000Z', '2027-08-16T04:00:00.000Z'),
  (259, 'q259', array[150, 26, 13, 150], '2027-08-16T04:00:00.000Z', '2027-08-17T04:00:00.000Z'),
  (260, 'q260', array[17, 150, 150, 54], '2027-08-17T04:00:00.000Z', '2027-08-18T04:00:00.000Z'),
  (261, 'q261', array[150, 150, 150, 53], '2027-08-18T04:00:00.000Z', '2027-08-19T04:00:00.000Z'),
  (262, 'q262', array[150, 45, 150, 150], '2027-08-19T04:00:00.000Z', '2027-08-20T04:00:00.000Z'),
  (263, 'q263', array[150, 51, 150, 150], '2027-08-20T04:00:00.000Z', '2027-08-21T04:00:00.000Z'),
  (264, 'q264', array[30, 150, 150, 150], '2027-08-21T04:00:00.000Z', '2027-08-22T04:00:00.000Z'),
  (265, 'q265', array[150, 150, 150, 23], '2027-08-22T04:00:00.000Z', '2027-08-23T04:00:00.000Z'),
  (266, 'q266', array[150, 150, 48, 150], '2027-08-23T04:00:00.000Z', '2027-08-24T04:00:00.000Z'),
  (267, 'q267', array[150, 98, 150, 150], '2027-08-24T04:00:00.000Z', '2027-08-25T04:00:00.000Z'),
  (268, 'q268', array[27, 150, 150, 150], '2027-08-25T04:00:00.000Z', '2027-08-26T04:00:00.000Z'),
  (269, 'q269', array[150, 150, 150, 30], '2027-08-26T04:00:00.000Z', '2027-08-27T04:00:00.000Z'),
  (270, 'q270', array[150, 150, 150, 150], '2027-08-27T04:00:00.000Z', '2027-08-28T04:00:00.000Z'),
  (271, 'q271', array[150, 21, 50, 150], '2027-08-28T04:00:00.000Z', '2027-08-29T04:00:00.000Z'),
  (272, 'q272', array[54, 150, 150, 150], '2027-08-29T04:00:00.000Z', '2027-08-30T04:00:00.000Z'),
  (273, 'q273', array[150, 150, 150, 64], '2027-08-30T04:00:00.000Z', '2027-08-31T04:00:00.000Z'),
  (274, 'q274', array[150, 150, 27, 150], '2027-08-31T04:00:00.000Z', '2027-09-01T04:00:00.000Z'),
  (275, 'q275', array[150, 70, 150, 150], '2027-09-01T04:00:00.000Z', '2027-09-02T04:00:00.000Z'),
  (276, 'q276', array[42, 150, 150, 150], '2027-09-02T04:00:00.000Z', '2027-09-03T04:00:00.000Z'),
  (277, 'q277', array[150, 150, 150, 28], '2027-09-03T04:00:00.000Z', '2027-09-04T04:00:00.000Z'),
  (278, 'q278', array[150, 150, 55, 150], '2027-09-04T04:00:00.000Z', '2027-09-05T04:00:00.000Z'),
  (279, 'q279', array[150, 45, 150, 150], '2027-09-05T04:00:00.000Z', '2027-09-06T04:00:00.000Z'),
  (280, 'q280', array[31, 150, 150, 150], '2027-09-06T04:00:00.000Z', '2027-09-07T04:00:00.000Z'),
  (281, 'q281', array[150, 150, 53, 65], '2027-09-07T04:00:00.000Z', '2027-09-08T04:00:00.000Z'),
  (282, 'q282', array[150, 150, 151, 150], '2027-09-08T04:00:00.000Z', '2027-09-09T04:00:00.000Z'),
  (283, 'q283', array[150, 32, 150, 150], '2027-09-09T04:00:00.000Z', '2027-09-10T04:00:00.000Z'),
  (284, 'q284', array[13, 150, 54, 150], '2027-09-10T04:00:00.000Z', '2027-09-11T04:00:00.000Z'),
  (285, 'q285', array[150, 150, 150, 53], '2027-09-11T04:00:00.000Z', '2027-09-12T04:00:00.000Z'),
  (286, 'q286', array[150, 150, 45, 150], '2027-09-12T04:00:00.000Z', '2027-09-13T04:00:00.000Z'),
  (287, 'q287', array[150, 26, 150, 150], '2027-09-13T04:00:00.000Z', '2027-09-14T04:00:00.000Z'),
  (288, 'q288', array[30, 150, 150, 150], '2027-09-14T04:00:00.000Z', '2027-09-15T04:00:00.000Z'),
  (289, 'q289', array[150, 150, 150, 51], '2027-09-15T04:00:00.000Z', '2027-09-16T04:00:00.000Z'),
  (290, 'q290', array[150, 27, 23, 150], '2027-09-16T04:00:00.000Z', '2027-09-17T04:00:00.000Z'),
  (291, 'q291', array[150, 48, 150, 150], '2027-09-17T04:00:00.000Z', '2027-09-18T04:00:00.000Z'),
  (292, 'q292', array[98, 150, 150, 150], '2027-09-18T04:00:00.000Z', '2027-09-19T04:00:00.000Z'),
  (293, 'q293', array[150, 150, 150, 34], '2027-09-19T04:00:00.000Z', '2027-09-20T04:00:00.000Z'),
  (294, 'q294', array[150, 150, 30, 150], '2027-09-20T04:00:00.000Z', '2027-09-21T04:00:00.000Z'),
  (295, 'q295', array[150, 150, 150, 150], '2027-09-21T04:00:00.000Z', '2027-09-22T04:00:00.000Z'),
  (296, 'q296', array[21, 150, 150, 150], '2027-09-22T04:00:00.000Z', '2027-09-23T04:00:00.000Z'),
  (297, 'q297', array[150, 150, 150, 54], '2027-09-23T04:00:00.000Z', '2027-09-24T04:00:00.000Z'),
  (298, 'q298', array[150, 150, 64, 150], '2027-09-24T04:00:00.000Z', '2027-09-25T04:00:00.000Z'),
  (299, 'q299', array[150, 50, 150, 150], '2027-09-25T04:00:00.000Z', '2027-09-26T04:00:00.000Z'),
  (300, 'q300', array[70, 150, 150, 150], '2027-09-26T04:00:00.000Z', '2027-09-27T04:00:00.000Z'),
  (301, 'q301', array[150, 150, 27, 42], '2027-09-27T04:00:00.000Z', '2027-09-28T04:00:00.000Z'),
  (302, 'q302', array[150, 150, 17, 150], '2027-09-28T04:00:00.000Z', '2027-09-29T04:00:00.000Z'),
  (303, 'q303', array[150, 55, 150, 150], '2027-09-29T04:00:00.000Z', '2027-09-30T04:00:00.000Z'),
  (304, 'q304', array[31, 150, 150, 150], '2027-09-30T04:00:00.000Z', '2027-10-01T04:00:00.000Z'),
  (305, 'q305', array[150, 150, 150, 151], '2027-10-01T04:00:00.000Z', '2027-10-02T04:00:00.000Z'),
  (306, 'q306', array[150, 150, 45, 150], '2027-10-02T04:00:00.000Z', '2027-10-03T04:00:00.000Z'),
  (307, 'q307', array[150, 53, 150, 150], '2027-10-03T04:00:00.000Z', '2027-10-04T04:00:00.000Z'),
  (308, 'q308', array[65, 150, 150, 150], '2027-10-04T04:00:00.000Z', '2027-10-05T04:00:00.000Z'),
  (309, 'q309', array[150, 150, 150, 32], '2027-10-05T04:00:00.000Z', '2027-10-06T04:00:00.000Z'),
  (310, 'q310', array[150, 13, 54, 150], '2027-10-06T04:00:00.000Z', '2027-10-07T04:00:00.000Z'),
  (311, 'q311', array[150, 53, 150, 150], '2027-10-07T04:00:00.000Z', '2027-10-08T04:00:00.000Z'),
  (312, 'q312', array[26, 150, 150, 23], '2027-10-08T04:00:00.000Z', '2027-10-09T04:00:00.000Z'),
  (313, 'q313', array[150, 150, 150, 45], '2027-10-09T04:00:00.000Z', '2027-10-10T04:00:00.000Z'),
  (314, 'q314', array[150, 150, 28, 30], '2027-10-10T04:00:00.000Z', '2027-10-11T04:00:00.000Z'),
  (315, 'q315', array[150, 27, 150, 51], '2027-10-11T04:00:00.000Z', '2027-10-12T04:00:00.000Z'),
  (316, 'q316', array[48, 150, 150, 150], '2027-10-12T04:00:00.000Z', '2027-10-13T04:00:00.000Z'),
  (317, 'q317', array[98, 150, 150, 150], '2027-10-13T04:00:00.000Z', '2027-10-14T04:00:00.000Z'),
  (318, 'q318', array[150, 150, 150, 150], '2027-10-14T04:00:00.000Z', '2027-10-15T04:00:00.000Z'),
  (319, 'q319', array[150, 30, 150, 150], '2027-10-15T04:00:00.000Z', '2027-10-16T04:00:00.000Z'),
  (320, 'q320', array[21, 150, 150, 150], '2027-10-16T04:00:00.000Z', '2027-10-17T04:00:00.000Z'),
  (321, 'q321', array[150, 150, 150, 34], '2027-10-17T04:00:00.000Z', '2027-10-18T04:00:00.000Z'),
  (322, 'q322', array[150, 150, 64, 150], '2027-10-18T04:00:00.000Z', '2027-10-19T04:00:00.000Z'),
  (323, 'q323', array[150, 54, 150, 150], '2027-10-19T04:00:00.000Z', '2027-10-20T04:00:00.000Z'),
  (324, 'q324', array[50, 150, 150, 150], '2027-10-20T04:00:00.000Z', '2027-10-21T04:00:00.000Z'),
  (325, 'q325', array[150, 150, 150, 42], '2027-10-21T04:00:00.000Z', '2027-10-22T04:00:00.000Z'),
  (326, 'q326', array[150, 150, 70, 150], '2027-10-22T04:00:00.000Z', '2027-10-23T04:00:00.000Z'),
  (327, 'q327', array[150, 27, 150, 150], '2027-10-23T04:00:00.000Z', '2027-10-24T04:00:00.000Z'),
  (328, 'q328', array[55, 150, 150, 150], '2027-10-24T04:00:00.000Z', '2027-10-25T04:00:00.000Z'),
  (329, 'q329', array[150, 150, 150, 45], '2027-10-25T04:00:00.000Z', '2027-10-26T04:00:00.000Z'),
  (330, 'q330', array[150, 150, 31, 150], '2027-10-26T04:00:00.000Z', '2027-10-27T04:00:00.000Z'),
  (331, 'q331', array[150, 150, 151, 150], '2027-10-27T04:00:00.000Z', '2027-10-28T04:00:00.000Z'),
  (332, 'q332', array[150, 150, 150, 65], '2027-10-28T04:00:00.000Z', '2027-10-29T04:00:00.000Z'),
  (333, 'q333', array[150, 150, 150, 53], '2027-10-29T04:00:00.000Z', '2027-10-30T04:00:00.000Z'),
  (334, 'q334', array[150, 150, 54, 53], '2027-10-30T04:00:00.000Z', '2027-10-31T04:00:00.000Z'),
  (335, 'q335', array[150, 32, 23, 150], '2027-10-31T04:00:00.000Z', '2027-11-01T04:00:00.000Z'),
  (336, 'q336', array[13, 150, 150, 150], '2027-11-01T04:00:00.000Z', '2027-11-02T04:00:00.000Z'),
  (337, 'q337', array[150, 51, 150, 26], '2027-11-02T04:00:00.000Z', '2027-11-03T04:00:00.000Z'),
  (338, 'q338', array[150, 150, 48, 150], '2027-11-03T04:00:00.000Z', '2027-11-04T04:00:00.000Z'),
  (339, 'q339', array[150, 27, 45, 150], '2027-11-04T04:00:00.000Z', '2027-11-05T04:00:00.000Z'),
  (340, 'q340', array[30, 150, 150, 150], '2027-11-05T04:00:00.000Z', '2027-11-06T04:00:00.000Z'),
  (341, 'q341', array[150, 150, 150, 150], '2027-11-06T04:00:00.000Z', '2027-11-07T04:00:00.000Z'),
  (342, 'q342', array[150, 150, 150, 150], '2027-11-07T04:00:00.000Z', '2027-11-08T05:00:00.000Z'),
  (343, 'q343', array[150, 98, 150, 150], '2027-11-08T05:00:00.000Z', '2027-11-09T05:00:00.000Z'),
  (344, 'q344', array[64, 150, 150, 150], '2027-11-09T05:00:00.000Z', '2027-11-10T05:00:00.000Z'),
  (345, 'q345', array[150, 150, 150, 30], '2027-11-10T05:00:00.000Z', '2027-11-11T05:00:00.000Z'),
  (346, 'q346', array[150, 21, 17, 150], '2027-11-11T05:00:00.000Z', '2027-11-12T05:00:00.000Z'),
  (347, 'q347', array[150, 54, 150, 150], '2027-11-12T05:00:00.000Z', '2027-11-13T05:00:00.000Z'),
  (348, 'q348', array[50, 150, 150, 150], '2027-11-13T05:00:00.000Z', '2027-11-14T05:00:00.000Z'),
  (349, 'q349', array[150, 70, 150, 150], '2027-11-14T05:00:00.000Z', '2027-11-15T05:00:00.000Z'),
  (350, 'q350', array[150, 150, 27, 150], '2027-11-15T05:00:00.000Z', '2027-11-16T05:00:00.000Z'),
  (351, 'q351', array[150, 28, 150, 150], '2027-11-16T05:00:00.000Z', '2027-11-17T05:00:00.000Z'),
  (352, 'q352', array[42, 150, 150, 150], '2027-11-17T05:00:00.000Z', '2027-11-18T05:00:00.000Z'),
  (353, 'q353', array[150, 150, 150, 31], '2027-11-18T05:00:00.000Z', '2027-11-19T05:00:00.000Z'),
  (354, 'q354', array[150, 150, 45, 150], '2027-11-19T05:00:00.000Z', '2027-11-20T05:00:00.000Z'),
  (355, 'q355', array[150, 55, 150, 150], '2027-11-20T05:00:00.000Z', '2027-11-21T05:00:00.000Z'),
  (356, 'q356', array[53, 150, 53, 150], '2027-11-21T05:00:00.000Z', '2027-11-22T05:00:00.000Z'),
  (357, 'q357', array[150, 150, 23, 54], '2027-11-22T05:00:00.000Z', '2027-11-23T05:00:00.000Z'),
  (358, 'q358', array[150, 150, 150, 150], '2027-11-23T05:00:00.000Z', '2027-11-24T05:00:00.000Z'),
  (359, 'q359', array[150, 151, 65, 150], '2027-11-24T05:00:00.000Z', '2027-11-25T05:00:00.000Z'),
  (360, 'q360', array[13, 150, 26, 150], '2027-11-25T05:00:00.000Z', '2027-11-26T05:00:00.000Z'),
  (361, 'q361', array[150, 150, 150, 32], '2027-11-26T05:00:00.000Z', '2027-11-27T05:00:00.000Z'),
  (362, 'q362', array[150, 150, 51, 150], '2027-11-27T05:00:00.000Z', '2027-11-28T05:00:00.000Z'),
  (363, 'q363', array[150, 34, 150, 150], '2027-11-28T05:00:00.000Z', '2027-11-29T05:00:00.000Z'),
  (364, 'q364', array[45, 150, 150, 150], '2027-11-29T05:00:00.000Z', '2027-11-30T05:00:00.000Z'),
  (365, 'q365', array[150, 150, 150, 48], '2027-11-30T05:00:00.000Z', '2027-12-01T05:00:00.000Z'),
  (366, 'q366', array[150, 150, 30, 150], '2027-12-01T05:00:00.000Z', '2027-12-02T05:00:00.000Z'),
  (367, 'q367', array[150, 27, 150, 150], '2027-12-02T05:00:00.000Z', '2027-12-03T05:00:00.000Z'),
  (368, 'q368', array[150, 150, 150, 150], '2027-12-03T05:00:00.000Z', '2027-12-04T05:00:00.000Z'),
  (369, 'q369', array[150, 150, 150, 98], '2027-12-04T05:00:00.000Z', '2027-12-05T05:00:00.000Z'),
  (370, 'q370', array[150, 150, 64, 150], '2027-12-05T05:00:00.000Z', '2027-12-06T05:00:00.000Z'),
  (371, 'q371', array[150, 30, 150, 150], '2027-12-06T05:00:00.000Z', '2027-12-07T05:00:00.000Z'),
  (372, 'q372', array[21, 150, 150, 150], '2027-12-07T05:00:00.000Z', '2027-12-08T05:00:00.000Z'),
  (373, 'q373', array[150, 150, 54, 150], '2027-12-08T05:00:00.000Z', '2027-12-09T05:00:00.000Z'),
  (374, 'q374', array[150, 50, 17, 150], '2027-12-09T05:00:00.000Z', '2027-12-10T05:00:00.000Z'),
  (375, 'q375', array[150, 27, 150, 150], '2027-12-10T05:00:00.000Z', '2027-12-11T05:00:00.000Z'),
  (376, 'q376', array[70, 150, 150, 150], '2027-12-11T05:00:00.000Z', '2027-12-12T05:00:00.000Z'),
  (377, 'q377', array[150, 150, 150, 42], '2027-12-12T05:00:00.000Z', '2027-12-13T05:00:00.000Z'),
  (378, 'q378', array[150, 150, 31, 150], '2027-12-13T05:00:00.000Z', '2027-12-14T05:00:00.000Z'),
  (379, 'q379', array[150, 45, 150, 53], '2027-12-14T05:00:00.000Z', '2027-12-15T05:00:00.000Z'),
  (380, 'q380', array[55, 150, 150, 150], '2027-12-15T05:00:00.000Z', '2027-12-16T05:00:00.000Z'),
  (381, 'q381', array[150, 54, 150, 23], '2027-12-16T05:00:00.000Z', '2027-12-17T05:00:00.000Z'),
  (382, 'q382', array[150, 150, 151, 150], '2027-12-17T05:00:00.000Z', '2027-12-18T05:00:00.000Z'),
  (383, 'q383', array[150, 53, 150, 150], '2027-12-18T05:00:00.000Z', '2027-12-19T05:00:00.000Z'),
  (384, 'q384', array[65, 150, 150, 150], '2027-12-19T05:00:00.000Z', '2027-12-20T05:00:00.000Z'),
  (385, 'q385', array[150, 150, 150, 150], '2027-12-20T05:00:00.000Z', '2027-12-21T05:00:00.000Z'),
  (386, 'q386', array[150, 150, 32, 150], '2027-12-21T05:00:00.000Z', '2027-12-22T05:00:00.000Z'),
  (387, 'q387', array[150, 26, 150, 150], '2027-12-22T05:00:00.000Z', '2027-12-23T05:00:00.000Z'),
  (388, 'q388', array[13, 150, 150, 150], '2027-12-23T05:00:00.000Z', '2027-12-24T05:00:00.000Z'),
  (389, 'q389', array[150, 150, 150, 51], '2027-12-24T05:00:00.000Z', '2027-12-25T05:00:00.000Z'),
  (390, 'q390', array[150, 150, 48, 150], '2027-12-25T05:00:00.000Z', '2027-12-26T05:00:00.000Z'),
  (391, 'q391', array[150, 45, 150, 150], '2027-12-26T05:00:00.000Z', '2027-12-27T05:00:00.000Z'),
  (392, 'q392', array[30, 150, 150, 150], '2027-12-27T05:00:00.000Z', '2027-12-28T05:00:00.000Z'),
  (393, 'q393', array[150, 150, 150, 64], '2027-12-28T05:00:00.000Z', '2027-12-29T05:00:00.000Z'),
  (394, 'q394', array[150, 150, 98, 150], '2027-12-29T05:00:00.000Z', '2027-12-30T05:00:00.000Z'),
  (395, 'q395', array[150, 27, 150, 54], '2027-12-30T05:00:00.000Z', '2027-12-31T05:00:00.000Z'),
  (396, 'q396', array[21, 150, 150, 27], '2027-12-31T05:00:00.000Z', '2028-01-01T05:00:00.000Z'),
  (397, 'q397', array[150, 150, 150, 30], '2028-01-01T05:00:00.000Z', '2028-01-02T05:00:00.000Z'),
  (398, 'q398', array[150, 150, 150, 150], '2028-01-02T05:00:00.000Z', '2028-01-03T05:00:00.000Z'),
  (399, 'q399', array[150, 50, 150, 150], '2028-01-03T05:00:00.000Z', '2028-01-04T05:00:00.000Z'),
  (400, 'q400', array[70, 150, 150, 150], '2028-01-04T05:00:00.000Z', '2028-01-05T05:00:00.000Z'),
  (401, 'q401', array[150, 31, 150, 42], '2028-01-05T05:00:00.000Z', '2028-01-06T05:00:00.000Z'),
  (402, 'q402', array[150, 150, 54, 150], '2028-01-06T05:00:00.000Z', '2028-01-07T05:00:00.000Z'),
  (403, 'q403', array[150, 55, 150, 150], '2028-01-07T05:00:00.000Z', '2028-01-08T05:00:00.000Z'),
  (404, 'q404', array[28, 150, 45, 150], '2028-01-08T05:00:00.000Z', '2028-01-09T05:00:00.000Z'),
  (405, 'q405', array[150, 150, 150, 53], '2028-01-09T05:00:00.000Z', '2028-01-10T05:00:00.000Z'),
  (406, 'q406', array[150, 151, 23, 150], '2028-01-10T05:00:00.000Z', '2028-01-11T05:00:00.000Z'),
  (407, 'q407', array[150, 65, 150, 150], '2028-01-11T05:00:00.000Z', '2028-01-12T05:00:00.000Z'),
  (408, 'q408', array[53, 150, 150, 150], '2028-01-12T05:00:00.000Z', '2028-01-13T05:00:00.000Z'),
  (409, 'q409', array[150, 150, 150, 150], '2028-01-13T05:00:00.000Z', '2028-01-14T05:00:00.000Z'),
  (410, 'q410', array[150, 150, 26, 51], '2028-01-14T05:00:00.000Z', '2028-01-15T05:00:00.000Z'),
  (411, 'q411', array[150, 32, 150, 150], '2028-01-15T05:00:00.000Z', '2028-01-16T05:00:00.000Z'),
  (412, 'q412', array[150, 150, 150, 48], '2028-01-16T05:00:00.000Z', '2028-01-17T05:00:00.000Z'),
  (413, 'q413', array[150, 150, 150, 13], '2028-01-17T05:00:00.000Z', '2028-01-18T05:00:00.000Z'),
  (414, 'q414', array[150, 150, 150, 64], '2028-01-18T05:00:00.000Z', '2028-01-19T05:00:00.000Z'),
  (415, 'q415', array[150, 150, 150, 150], '2028-01-19T05:00:00.000Z', '2028-01-20T05:00:00.000Z'),
  (416, 'q416', array[54, 150, 150, 150], '2028-01-20T05:00:00.000Z', '2028-01-21T05:00:00.000Z'),
  (417, 'q417', array[150, 150, 150, 45], '2028-01-21T05:00:00.000Z', '2028-01-22T05:00:00.000Z'),
  (418, 'q418', array[150, 150, 34, 27], '2028-01-22T05:00:00.000Z', '2028-01-23T05:00:00.000Z'),
  (419, 'q419', array[150, 30, 150, 150], '2028-01-23T05:00:00.000Z', '2028-01-24T05:00:00.000Z'),
  (420, 'q420', array[150, 150, 150, 150], '2028-01-24T05:00:00.000Z', '2028-01-25T05:00:00.000Z'),
  (421, 'q421', array[150, 150, 150, 98], '2028-01-25T05:00:00.000Z', '2028-01-26T05:00:00.000Z'),
  (422, 'q422', array[150, 150, 27, 150], '2028-01-26T05:00:00.000Z', '2028-01-27T05:00:00.000Z'),
  (423, 'q423', array[150, 50, 150, 150], '2028-01-27T05:00:00.000Z', '2028-01-28T05:00:00.000Z'),
  (424, 'q424', array[21, 150, 150, 30], '2028-01-28T05:00:00.000Z', '2028-01-29T05:00:00.000Z'),
  (425, 'q425', array[150, 150, 150, 55], '2028-01-29T05:00:00.000Z', '2028-01-30T05:00:00.000Z'),
  (426, 'q426', array[70, 150, 31, 150], '2028-01-30T05:00:00.000Z', '2028-01-31T05:00:00.000Z'),
  (427, 'q427', array[150, 54, 150, 150], '2028-01-31T05:00:00.000Z', '2028-02-01T05:00:00.000Z'),
  (428, 'q428', array[17, 150, 53, 150], '2028-02-01T05:00:00.000Z', '2028-02-02T05:00:00.000Z'),
  (429, 'q429', array[150, 150, 150, 42], '2028-02-02T05:00:00.000Z', '2028-02-03T05:00:00.000Z'),
  (430, 'q430', array[150, 150, 45, 150], '2028-02-03T05:00:00.000Z', '2028-02-04T05:00:00.000Z'),
  (431, 'q431', array[150, 150, 150, 53], '2028-02-04T05:00:00.000Z', '2028-02-05T05:00:00.000Z'),
  (432, 'q432', array[151, 150, 150, 150], '2028-02-05T05:00:00.000Z', '2028-02-06T05:00:00.000Z'),
  (433, 'q433', array[150, 150, 150, 150], '2028-02-06T05:00:00.000Z', '2028-02-07T05:00:00.000Z'),
  (434, 'q434', array[150, 150, 23, 65], '2028-02-07T05:00:00.000Z', '2028-02-08T05:00:00.000Z'),
  (435, 'q435', array[150, 26, 150, 150], '2028-02-08T05:00:00.000Z', '2028-02-09T05:00:00.000Z'),
  (436, 'q436', array[51, 150, 150, 150], '2028-02-09T05:00:00.000Z', '2028-02-10T05:00:00.000Z'),
  (437, 'q437', array[150, 150, 150, 32], '2028-02-10T05:00:00.000Z', '2028-02-11T05:00:00.000Z'),
  (438, 'q438', array[150, 150, 48, 150], '2028-02-11T05:00:00.000Z', '2028-02-12T05:00:00.000Z'),
  (439, 'q439', array[150, 13, 150, 150], '2028-02-12T05:00:00.000Z', '2028-02-13T05:00:00.000Z'),
  (440, 'q440', array[28, 150, 150, 150], '2028-02-13T05:00:00.000Z', '2028-02-14T05:00:00.000Z'),
  (441, 'q441', array[150, 150, 150, 64], '2028-02-14T05:00:00.000Z', '2028-02-15T05:00:00.000Z'),
  (442, 'q442', array[150, 150, 54, 150], '2028-02-15T05:00:00.000Z', '2028-02-16T05:00:00.000Z'),
  (443, 'q443', array[150, 45, 150, 150], '2028-02-16T05:00:00.000Z', '2028-02-17T05:00:00.000Z'),
  (444, 'q444', array[27, 150, 150, 150], '2028-02-17T05:00:00.000Z', '2028-02-18T05:00:00.000Z'),
  (445, 'q445', array[150, 150, 150, 30], '2028-02-18T05:00:00.000Z', '2028-02-19T05:00:00.000Z'),
  (446, 'q446', array[98, 150, 50, 150], '2028-02-19T05:00:00.000Z', '2028-02-20T05:00:00.000Z'),
  (447, 'q447', array[150, 150, 150, 150], '2028-02-20T05:00:00.000Z', '2028-02-21T05:00:00.000Z'),
  (448, 'q448', array[27, 55, 150, 150], '2028-02-21T05:00:00.000Z', '2028-02-22T05:00:00.000Z'),
  (449, 'q449', array[150, 150, 150, 21], '2028-02-22T05:00:00.000Z', '2028-02-23T05:00:00.000Z'),
  (450, 'q450', array[150, 150, 34, 150], '2028-02-23T05:00:00.000Z', '2028-02-24T05:00:00.000Z'),
  (451, 'q451', array[150, 30, 150, 150], '2028-02-24T05:00:00.000Z', '2028-02-25T05:00:00.000Z'),
  (452, 'q452', array[31, 150, 150, 150], '2028-02-25T05:00:00.000Z', '2028-02-26T05:00:00.000Z'),
  (453, 'q453', array[150, 150, 150, 54], '2028-02-26T05:00:00.000Z', '2028-02-27T05:00:00.000Z'),
  (454, 'q454', array[150, 150, 53, 70], '2028-02-27T05:00:00.000Z', '2028-02-28T05:00:00.000Z'),
  (455, 'q455', array[150, 42, 150, 150], '2028-02-28T05:00:00.000Z', '2028-02-29T05:00:00.000Z'),
  (456, 'q456', array[45, 150, 150, 150], '2028-02-29T05:00:00.000Z', '2028-03-01T05:00:00.000Z'),
  (457, 'q457', array[150, 150, 150, 53], '2028-03-01T05:00:00.000Z', '2028-03-02T05:00:00.000Z'),
  (458, 'q458', array[150, 150, 151, 150], '2028-03-02T05:00:00.000Z', '2028-03-03T05:00:00.000Z'),
  (459, 'q459', array[150, 150, 150, 150], '2028-03-03T05:00:00.000Z', '2028-03-04T05:00:00.000Z'),
  (460, 'q460', array[65, 150, 150, 150], '2028-03-04T05:00:00.000Z', '2028-03-05T05:00:00.000Z'),
  (461, 'q461', array[150, 150, 150, 23], '2028-03-05T05:00:00.000Z', '2028-03-06T05:00:00.000Z'),
  (462, 'q462', array[150, 150, 51, 150], '2028-03-06T05:00:00.000Z', '2028-03-07T05:00:00.000Z'),
  (463, 'q463', array[150, 26, 150, 150], '2028-03-07T05:00:00.000Z', '2028-03-08T05:00:00.000Z'),
  (464, 'q464', array[48, 150, 150, 150], '2028-03-08T05:00:00.000Z', '2028-03-09T05:00:00.000Z'),
  (465, 'q465', array[150, 150, 150, 32], '2028-03-09T05:00:00.000Z', '2028-03-10T05:00:00.000Z'),
  (466, 'q466', array[150, 150, 64, 150], '2028-03-10T05:00:00.000Z', '2028-03-11T05:00:00.000Z'),
  (467, 'q467', array[54, 13, 150, 150], '2028-03-11T05:00:00.000Z', '2028-03-12T05:00:00.000Z'),
  (468, 'q468', array[45, 150, 98, 150], '2028-03-12T05:00:00.000Z', '2028-03-13T04:00:00.000Z'),
  (469, 'q469', array[150, 150, 150, 27], '2028-03-13T04:00:00.000Z', '2028-03-14T04:00:00.000Z'),
  (470, 'q470', array[150, 150, 30, 150], '2028-03-14T04:00:00.000Z', '2028-03-15T04:00:00.000Z'),
  (471, 'q471', array[150, 50, 150, 150], '2028-03-15T04:00:00.000Z', '2028-03-16T04:00:00.000Z'),
  (472, 'q472', array[55, 150, 150, 150], '2028-03-16T04:00:00.000Z', '2028-03-17T04:00:00.000Z'),
  (473, 'q473', array[150, 27, 150, 21], '2028-03-17T04:00:00.000Z', '2028-03-18T04:00:00.000Z'),
  (474, 'q474', array[150, 150, 150, 150], '2028-03-18T04:00:00.000Z', '2028-03-19T04:00:00.000Z'),
  (475, 'q475', array[150, 31, 150, 150], '2028-03-19T04:00:00.000Z', '2028-03-20T04:00:00.000Z'),
  (476, 'q476', array[53, 150, 150, 150], '2028-03-20T04:00:00.000Z', '2028-03-21T04:00:00.000Z'),
  (477, 'q477', array[150, 150, 150, 30], '2028-03-21T04:00:00.000Z', '2028-03-22T04:00:00.000Z'),
  (478, 'q478', array[150, 150, 54, 150], '2028-03-22T04:00:00.000Z', '2028-03-23T04:00:00.000Z'),
  (479, 'q479', array[150, 70, 150, 150], '2028-03-23T04:00:00.000Z', '2028-03-24T04:00:00.000Z'),
  (480, 'q480', array[53, 150, 150, 150], '2028-03-24T04:00:00.000Z', '2028-03-25T04:00:00.000Z'),
  (481, 'q481', array[150, 150, 45, 17], '2028-03-25T04:00:00.000Z', '2028-03-26T04:00:00.000Z'),
  (482, 'q482', array[150, 150, 42, 150], '2028-03-26T04:00:00.000Z', '2028-03-27T04:00:00.000Z'),
  (483, 'q483', array[150, 151, 150, 150], '2028-03-27T04:00:00.000Z', '2028-03-28T04:00:00.000Z'),
  (484, 'q484', array[51, 150, 150, 150], '2028-03-28T04:00:00.000Z', '2028-03-29T04:00:00.000Z'),
  (485, 'q485', array[150, 150, 150, 150], '2028-03-29T04:00:00.000Z', '2028-03-30T04:00:00.000Z'),
  (486, 'q486', array[150, 150, 23, 150], '2028-03-30T04:00:00.000Z', '2028-03-31T04:00:00.000Z'),
  (487, 'q487', array[150, 65, 150, 150], '2028-03-31T04:00:00.000Z', '2028-04-01T04:00:00.000Z'),
  (488, 'q488', array[26, 150, 150, 150], '2028-04-01T04:00:00.000Z', '2028-04-02T04:00:00.000Z'),
  (489, 'q489', array[48, 150, 150, 32], '2028-04-02T04:00:00.000Z', '2028-04-03T04:00:00.000Z'),
  (490, 'q490', array[150, 150, 54, 150], '2028-04-03T04:00:00.000Z', '2028-04-04T04:00:00.000Z'),
  (491, 'q491', array[150, 13, 150, 150], '2028-04-04T04:00:00.000Z', '2028-04-05T04:00:00.000Z'),
  (492, 'q492', array[64, 150, 150, 150], '2028-04-05T04:00:00.000Z', '2028-04-06T04:00:00.000Z'),
  (493, 'q493', array[150, 150, 45, 27], '2028-04-06T04:00:00.000Z', '2028-04-07T04:00:00.000Z'),
  (494, 'q494', array[150, 150, 30, 150], '2028-04-07T04:00:00.000Z', '2028-04-08T04:00:00.000Z'),
  (495, 'q495', array[150, 98, 150, 150], '2028-04-08T04:00:00.000Z', '2028-04-09T04:00:00.000Z'),
  (496, 'q496', array[150, 150, 150, 150], '2028-04-09T04:00:00.000Z', '2028-04-10T04:00:00.000Z'),
  (497, 'q497', array[150, 150, 150, 50], '2028-04-10T04:00:00.000Z', '2028-04-11T04:00:00.000Z'),
  (498, 'q498', array[150, 150, 55, 150], '2028-04-11T04:00:00.000Z', '2028-04-12T04:00:00.000Z'),
  (499, 'q499', array[150, 21, 150, 150], '2028-04-12T04:00:00.000Z', '2028-04-13T04:00:00.000Z'),
  (500, 'q500', array[31, 150, 150, 150], '2028-04-13T04:00:00.000Z', '2028-04-14T04:00:00.000Z'),
  (501, 'q501', array[150, 53, 150, 27], '2028-04-14T04:00:00.000Z', '2028-04-15T04:00:00.000Z'),
  (502, 'q502', array[150, 150, 28, 150], '2028-04-15T04:00:00.000Z', '2028-04-16T04:00:00.000Z'),
  (503, 'q503', array[150, 30, 150, 150], '2028-04-16T04:00:00.000Z', '2028-04-17T04:00:00.000Z'),
  (504, 'q504', array[54, 150, 150, 150], '2028-04-17T04:00:00.000Z', '2028-04-18T04:00:00.000Z'),
  (505, 'q505', array[150, 150, 150, 70], '2028-04-18T04:00:00.000Z', '2028-04-19T04:00:00.000Z'),
  (506, 'q506', array[150, 150, 45, 150], '2028-04-19T04:00:00.000Z', '2028-04-20T04:00:00.000Z'),
  (507, 'q507', array[150, 53, 150, 150], '2028-04-20T04:00:00.000Z', '2028-04-21T04:00:00.000Z'),
  (508, 'q508', array[42, 150, 150, 150], '2028-04-21T04:00:00.000Z', '2028-04-22T04:00:00.000Z'),
  (509, 'q509', array[150, 150, 150, 151], '2028-04-22T04:00:00.000Z', '2028-04-23T04:00:00.000Z'),
  (510, 'q510', array[150, 150, 23, 150], '2028-04-23T04:00:00.000Z', '2028-04-24T04:00:00.000Z'),
  (511, 'q511', array[150, 51, 150, 150], '2028-04-24T04:00:00.000Z', '2028-04-25T04:00:00.000Z'),
  (512, 'q512', array[34, 150, 150, 150], '2028-04-25T04:00:00.000Z', '2028-04-26T04:00:00.000Z'),
  (513, 'q513', array[150, 150, 150, 32], '2028-04-26T04:00:00.000Z', '2028-04-27T04:00:00.000Z'),
  (514, 'q514', array[150, 150, 26, 48], '2028-04-27T04:00:00.000Z', '2028-04-28T04:00:00.000Z'),
  (515, 'q515', array[150, 65, 150, 150], '2028-04-28T04:00:00.000Z', '2028-04-29T04:00:00.000Z'),
  (516, 'q516', array[13, 150, 150, 150], '2028-04-29T04:00:00.000Z', '2028-04-30T04:00:00.000Z'),
  (517, 'q517', array[150, 150, 150, 54], '2028-04-30T04:00:00.000Z', '2028-05-01T04:00:00.000Z'),
  (518, 'q518', array[150, 150, 64, 150], '2028-05-01T04:00:00.000Z', '2028-05-02T04:00:00.000Z'),
  (519, 'q519', array[150, 27, 150, 150], '2028-05-02T04:00:00.000Z', '2028-05-03T04:00:00.000Z'),
  (520, 'q520', array[45, 150, 150, 150], '2028-05-03T04:00:00.000Z', '2028-05-04T04:00:00.000Z'),
  (521, 'q521', array[50, 150, 150, 150], '2028-05-04T04:00:00.000Z', '2028-05-05T04:00:00.000Z'),
  (522, 'q522', array[150, 150, 17, 150], '2028-05-05T04:00:00.000Z', '2028-05-06T04:00:00.000Z'),
  (523, 'q523', array[150, 30, 150, 150], '2028-05-06T04:00:00.000Z', '2028-05-07T04:00:00.000Z'),
  (524, 'q524', array[98, 150, 150, 150], '2028-05-07T04:00:00.000Z', '2028-05-08T04:00:00.000Z'),
  (525, 'q525', array[150, 150, 150, 21], '2028-05-08T04:00:00.000Z', '2028-05-09T04:00:00.000Z'),
  (526, 'q526', array[150, 150, 55, 150], '2028-05-09T04:00:00.000Z', '2028-05-10T04:00:00.000Z'),
  (527, 'q527', array[150, 31, 150, 150], '2028-05-10T04:00:00.000Z', '2028-05-11T04:00:00.000Z'),
  (528, 'q528', array[53, 150, 150, 150], '2028-05-11T04:00:00.000Z', '2028-05-12T04:00:00.000Z'),
  (529, 'q529', array[150, 150, 27, 54], '2028-05-12T04:00:00.000Z', '2028-05-13T04:00:00.000Z'),
  (530, 'q530', array[150, 150, 30, 150], '2028-05-13T04:00:00.000Z', '2028-05-14T04:00:00.000Z'),
  (531, 'q531', array[150, 70, 150, 150], '2028-05-14T04:00:00.000Z', '2028-05-15T04:00:00.000Z'),
  (532, 'q532', array[53, 150, 150, 150], '2028-05-15T04:00:00.000Z', '2028-05-16T04:00:00.000Z'),
  (533, 'q533', array[150, 150, 150, 28], '2028-05-16T04:00:00.000Z', '2028-05-17T04:00:00.000Z'),
  (534, 'q534', array[150, 150, 45, 150], '2028-05-17T04:00:00.000Z', '2028-05-18T04:00:00.000Z'),
  (535, 'q535', array[150, 42, 150, 150], '2028-05-18T04:00:00.000Z', '2028-05-19T04:00:00.000Z'),
  (536, 'q536', array[151, 150, 150, 150], '2028-05-19T04:00:00.000Z', '2028-05-20T04:00:00.000Z'),
  (537, 'q537', array[150, 150, 150, 23], '2028-05-20T04:00:00.000Z', '2028-05-21T04:00:00.000Z'),
  (538, 'q538', array[150, 150, 32, 150], '2028-05-21T04:00:00.000Z', '2028-05-22T04:00:00.000Z'),
  (539, 'q539', array[150, 48, 150, 150], '2028-05-22T04:00:00.000Z', '2028-05-23T04:00:00.000Z'),
  (540, 'q540', array[51, 150, 150, 150], '2028-05-23T04:00:00.000Z', '2028-05-24T04:00:00.000Z'),
  (541, 'q541', array[150, 150, 150, 13], '2028-05-24T04:00:00.000Z', '2028-05-25T04:00:00.000Z'),
  (542, 'q542', array[150, 150, 26, 27], '2028-05-25T04:00:00.000Z', '2028-05-26T04:00:00.000Z'),
  (543, 'q543', array[150, 65, 150, 150], '2028-05-26T04:00:00.000Z', '2028-05-27T04:00:00.000Z'),
  (544, 'q544', array[64, 150, 150, 150], '2028-05-27T04:00:00.000Z', '2028-05-28T04:00:00.000Z'),
  (545, 'q545', array[150, 150, 150, 54], '2028-05-28T04:00:00.000Z', '2028-05-29T04:00:00.000Z'),
  (546, 'q546', array[150, 150, 50, 150], '2028-05-29T04:00:00.000Z', '2028-05-30T04:00:00.000Z'),
  (547, 'q547', array[150, 150, 150, 150], '2028-05-30T04:00:00.000Z', '2028-05-31T04:00:00.000Z'),
  (548, 'q548', array[45, 150, 150, 150], '2028-05-31T04:00:00.000Z', '2028-06-01T04:00:00.000Z'),
  (549, 'q549', array[150, 150, 30, 98], '2028-06-01T04:00:00.000Z', '2028-06-02T04:00:00.000Z'),
  (550, 'q550', array[150, 150, 31, 150], '2028-06-02T04:00:00.000Z', '2028-06-03T04:00:00.000Z'),
  (551, 'q551', array[150, 53, 150, 150], '2028-06-03T04:00:00.000Z', '2028-06-04T04:00:00.000Z'),
  (552, 'q552', array[55, 150, 150, 150], '2028-06-04T04:00:00.000Z', '2028-06-05T04:00:00.000Z'),
  (553, 'q553', array[150, 54, 150, 21], '2028-06-05T04:00:00.000Z', '2028-06-06T04:00:00.000Z'),
  (554, 'q554', array[150, 150, 27, 150], '2028-06-06T04:00:00.000Z', '2028-06-07T04:00:00.000Z'),
  (555, 'q555', array[150, 70, 150, 150], '2028-06-07T04:00:00.000Z', '2028-06-08T04:00:00.000Z'),
  (556, 'q556', array[30, 150, 150, 150], '2028-06-08T04:00:00.000Z', '2028-06-09T04:00:00.000Z'),
  (557, 'q557', array[150, 150, 150, 34], '2028-06-09T04:00:00.000Z', '2028-06-10T04:00:00.000Z'),
  (558, 'q558', array[150, 150, 42, 150], '2028-06-10T04:00:00.000Z', '2028-06-11T04:00:00.000Z'),
  (559, 'q559', array[150, 45, 150, 150], '2028-06-11T04:00:00.000Z', '2028-06-12T04:00:00.000Z'),
  (560, 'q560', array[53, 150, 150, 150], '2028-06-12T04:00:00.000Z', '2028-06-13T04:00:00.000Z'),
  (561, 'q561', array[150, 150, 150, 151], '2028-06-13T04:00:00.000Z', '2028-06-14T04:00:00.000Z'),
  (562, 'q562', array[150, 150, 150, 32], '2028-06-14T04:00:00.000Z', '2028-06-15T04:00:00.000Z'),
  (563, 'q563', array[150, 17, 150, 150], '2028-06-15T04:00:00.000Z', '2028-06-16T04:00:00.000Z'),
  (564, 'q564', array[23, 150, 150, 51], '2028-06-16T04:00:00.000Z', '2028-06-17T04:00:00.000Z'),
  (565, 'q565', array[150, 150, 150, 48], '2028-06-17T04:00:00.000Z', '2028-06-18T04:00:00.000Z'),
  (566, 'q566', array[150, 150, 13, 150], '2028-06-18T04:00:00.000Z', '2028-06-19T04:00:00.000Z'),
  (567, 'q567', array[150, 26, 65, 150], '2028-06-19T04:00:00.000Z', '2028-06-20T04:00:00.000Z'),
  (568, 'q568', array[27, 150, 150, 64], '2028-06-20T04:00:00.000Z', '2028-06-21T04:00:00.000Z'),
  (569, 'q569', array[150, 150, 150, 150], '2028-06-21T04:00:00.000Z', '2028-06-22T04:00:00.000Z'),
  (570, 'q570', array[150, 150, 54, 150], '2028-06-22T04:00:00.000Z', '2028-06-23T04:00:00.000Z'),
  (571, 'q571', array[150, 50, 150, 150], '2028-06-23T04:00:00.000Z', '2028-06-24T04:00:00.000Z'),
  (572, 'q572', array[98, 150, 150, 150], '2028-06-24T04:00:00.000Z', '2028-06-25T04:00:00.000Z'),
  (573, 'q573', array[150, 150, 150, 30], '2028-06-25T04:00:00.000Z', '2028-06-26T04:00:00.000Z'),
  (574, 'q574', array[150, 150, 150, 150], '2028-06-26T04:00:00.000Z', '2028-06-27T04:00:00.000Z'),
  (575, 'q575', array[150, 45, 150, 150], '2028-06-27T04:00:00.000Z', '2028-06-28T04:00:00.000Z'),
  (576, 'q576', array[31, 150, 150, 150], '2028-06-28T04:00:00.000Z', '2028-06-29T04:00:00.000Z'),
  (577, 'q577', array[150, 150, 150, 55], '2028-06-29T04:00:00.000Z', '2028-06-30T04:00:00.000Z'),
  (578, 'q578', array[150, 150, 53, 150], '2028-06-30T04:00:00.000Z', '2028-07-01T04:00:00.000Z'),
  (579, 'q579', array[150, 27, 150, 150], '2028-07-01T04:00:00.000Z', '2028-07-02T04:00:00.000Z'),
  (580, 'q580', array[54, 150, 150, 150], '2028-07-02T04:00:00.000Z', '2028-07-03T04:00:00.000Z'),
  (581, 'q581', array[150, 150, 150, 30], '2028-07-03T04:00:00.000Z', '2028-07-04T04:00:00.000Z'),
  (582, 'q582', array[21, 150, 70, 150], '2028-07-04T04:00:00.000Z', '2028-07-05T04:00:00.000Z'),
  (583, 'q583', array[150, 53, 150, 150], '2028-07-05T04:00:00.000Z', '2028-07-06T04:00:00.000Z'),
  (584, 'q584', array[45, 150, 150, 150], '2028-07-06T04:00:00.000Z', '2028-07-07T04:00:00.000Z'),
  (585, 'q585', array[150, 150, 150, 151], '2028-07-07T04:00:00.000Z', '2028-07-08T04:00:00.000Z'),
  (586, 'q586', array[150, 150, 32, 150], '2028-07-08T04:00:00.000Z', '2028-07-09T04:00:00.000Z'),
  (587, 'q587', array[150, 42, 23, 150], '2028-07-09T04:00:00.000Z', '2028-07-10T04:00:00.000Z'),
  (588, 'q588', array[51, 150, 150, 150], '2028-07-10T04:00:00.000Z', '2028-07-11T04:00:00.000Z'),
  (589, 'q589', array[150, 48, 150, 13], '2028-07-11T04:00:00.000Z', '2028-07-12T04:00:00.000Z'),
  (590, 'q590', array[150, 150, 26, 27], '2028-07-12T04:00:00.000Z', '2028-07-13T04:00:00.000Z'),
  (591, 'q591', array[150, 150, 150, 150], '2028-07-13T04:00:00.000Z', '2028-07-14T04:00:00.000Z'),
  (592, 'q592', array[65, 150, 150, 150], '2028-07-14T04:00:00.000Z', '2028-07-15T04:00:00.000Z'),
  (593, 'q593', array[150, 150, 150, 64], '2028-07-15T04:00:00.000Z', '2028-07-16T04:00:00.000Z'),
  (594, 'q594', array[150, 150, 54, 150], '2028-07-16T04:00:00.000Z', '2028-07-17T04:00:00.000Z'),
  (595, 'q595', array[150, 98, 150, 150], '2028-07-17T04:00:00.000Z', '2028-07-18T04:00:00.000Z'),
  (596, 'q596', array[28, 150, 50, 150], '2028-07-18T04:00:00.000Z', '2028-07-19T04:00:00.000Z'),
  (597, 'q597', array[150, 150, 150, 30], '2028-07-19T04:00:00.000Z', '2028-07-20T04:00:00.000Z'),
  (598, 'q598', array[150, 150, 150, 150], '2028-07-20T04:00:00.000Z', '2028-07-21T04:00:00.000Z'),
  (599, 'q599', array[150, 53, 150, 150], '2028-07-21T04:00:00.000Z', '2028-07-22T04:00:00.000Z'),
  (600, 'q600', array[45, 150, 150, 150], '2028-07-22T04:00:00.000Z', '2028-07-23T04:00:00.000Z'),
  (601, 'q601', array[150, 150, 150, 55], '2028-07-23T04:00:00.000Z', '2028-07-24T04:00:00.000Z'),
  (602, 'q602', array[150, 150, 31, 150], '2028-07-24T04:00:00.000Z', '2028-07-25T04:00:00.000Z'),
  (603, 'q603', array[150, 27, 150, 150], '2028-07-25T04:00:00.000Z', '2028-07-26T04:00:00.000Z'),
  (604, 'q604', array[54, 150, 150, 150], '2028-07-26T04:00:00.000Z', '2028-07-27T04:00:00.000Z'),
  (605, 'q605', array[150, 150, 150, 21], '2028-07-27T04:00:00.000Z', '2028-07-28T04:00:00.000Z'),
  (606, 'q606', array[150, 150, 30, 150], '2028-07-28T04:00:00.000Z', '2028-07-29T04:00:00.000Z'),
  (607, 'q607', array[150, 53, 70, 150], '2028-07-29T04:00:00.000Z', '2028-07-30T04:00:00.000Z'),
  (608, 'q608', array[45, 150, 150, 150], '2028-07-30T04:00:00.000Z', '2028-07-31T04:00:00.000Z'),
  (609, 'q609', array[150, 150, 23, 150], '2028-07-31T04:00:00.000Z', '2028-08-01T04:00:00.000Z'),
  (610, 'q610', array[150, 13, 151, 150], '2028-08-01T04:00:00.000Z', '2028-08-02T04:00:00.000Z'),
  (611, 'q611', array[150, 34, 150, 150], '2028-08-02T04:00:00.000Z', '2028-08-03T04:00:00.000Z'),
  (612, 'q612', array[32, 150, 150, 150], '2028-08-03T04:00:00.000Z', '2028-08-04T04:00:00.000Z'),
  (613, 'q613', array[150, 150, 150, 42], '2028-08-04T04:00:00.000Z', '2028-08-05T04:00:00.000Z'),
  (614, 'q614', array[150, 150, 48, 150], '2028-08-05T04:00:00.000Z', '2028-08-06T04:00:00.000Z'),
  (615, 'q615', array[150, 150, 51, 150], '2028-08-06T04:00:00.000Z', '2028-08-07T04:00:00.000Z'),
  (616, 'q616', array[26, 150, 150, 150], '2028-08-07T04:00:00.000Z', '2028-08-08T04:00:00.000Z'),
  (617, 'q617', array[150, 150, 150, 64], '2028-08-08T04:00:00.000Z', '2028-08-09T04:00:00.000Z'),
  (618, 'q618', array[150, 65, 27, 150], '2028-08-09T04:00:00.000Z', '2028-08-10T04:00:00.000Z'),
  (619, 'q619', array[150, 50, 150, 150], '2028-08-10T04:00:00.000Z', '2028-08-11T04:00:00.000Z'),
  (620, 'q620', array[54, 150, 150, 150], '2028-08-11T04:00:00.000Z', '2028-08-12T04:00:00.000Z'),
  (621, 'q621', array[150, 150, 150, 98], '2028-08-12T04:00:00.000Z', '2028-08-13T04:00:00.000Z'),
  (622, 'q622', array[150, 150, 30, 150], '2028-08-13T04:00:00.000Z', '2028-08-14T04:00:00.000Z'),
  (623, 'q623', array[150, 150, 150, 150], '2028-08-14T04:00:00.000Z', '2028-08-15T04:00:00.000Z'),
  (624, 'q624', array[53, 150, 150, 150], '2028-08-15T04:00:00.000Z', '2028-08-16T04:00:00.000Z'),
  (625, 'q625', array[150, 150, 150, 27], '2028-08-16T04:00:00.000Z', '2028-08-17T04:00:00.000Z'),
  (626, 'q626', array[150, 150, 55, 150], '2028-08-17T04:00:00.000Z', '2028-08-18T04:00:00.000Z'),
  (627, 'q627', array[150, 45, 150, 150], '2028-08-18T04:00:00.000Z', '2028-08-19T04:00:00.000Z'),
  (628, 'q628', array[17, 150, 150, 31], '2028-08-19T04:00:00.000Z', '2028-08-20T04:00:00.000Z'),
  (629, 'q629', array[150, 150, 150, 54], '2028-08-20T04:00:00.000Z', '2028-08-21T04:00:00.000Z'),
  (630, 'q630', array[150, 150, 30, 150], '2028-08-21T04:00:00.000Z', '2028-08-22T04:00:00.000Z'),
  (631, 'q631', array[150, 53, 70, 150], '2028-08-22T04:00:00.000Z', '2028-08-23T04:00:00.000Z'),
  (632, 'q632', array[23, 150, 150, 150], '2028-08-23T04:00:00.000Z', '2028-08-24T04:00:00.000Z'),
  (633, 'q633', array[150, 150, 150, 21], '2028-08-24T04:00:00.000Z', '2028-08-25T04:00:00.000Z'),
  (634, 'q634', array[150, 150, 45, 150], '2028-08-25T04:00:00.000Z', '2028-08-26T04:00:00.000Z'),
  (635, 'q635', array[150, 150, 150, 150], '2028-08-26T04:00:00.000Z', '2028-08-27T04:00:00.000Z'),
  (636, 'q636', array[151, 150, 150, 150], '2028-08-27T04:00:00.000Z', '2028-08-28T04:00:00.000Z'),
  (637, 'q637', array[150, 13, 150, 28], '2028-08-28T04:00:00.000Z', '2028-08-29T04:00:00.000Z'),
  (638, 'q638', array[150, 150, 42, 150], '2028-08-29T04:00:00.000Z', '2028-08-30T04:00:00.000Z'),
  (639, 'q639', array[150, 32, 150, 150], '2028-08-30T04:00:00.000Z', '2028-08-31T04:00:00.000Z'),
  (640, 'q640', array[26, 150, 48, 150], '2028-08-31T04:00:00.000Z', '2028-09-01T04:00:00.000Z'),
  (641, 'q641', array[150, 150, 150, 51], '2028-09-01T04:00:00.000Z', '2028-09-02T04:00:00.000Z'),
  (642, 'q642', array[150, 150, 64, 150], '2028-09-02T04:00:00.000Z', '2028-09-03T04:00:00.000Z'),
  (643, 'q643', array[150, 50, 150, 150], '2028-09-03T04:00:00.000Z', '2028-09-04T04:00:00.000Z'),
  (644, 'q644', array[27, 150, 150, 150], '2028-09-04T04:00:00.000Z', '2028-09-05T04:00:00.000Z'),
  (645, 'q645', array[150, 150, 150, 65], '2028-09-05T04:00:00.000Z', '2028-09-06T04:00:00.000Z'),
  (646, 'q646', array[150, 150, 30, 150], '2028-09-06T04:00:00.000Z', '2028-09-07T04:00:00.000Z'),
  (647, 'q647', array[150, 98, 150, 150], '2028-09-07T04:00:00.000Z', '2028-09-08T04:00:00.000Z'),
  (648, 'q648', array[54, 150, 150, 150], '2028-09-08T04:00:00.000Z', '2028-09-09T04:00:00.000Z'),
  (649, 'q649', array[150, 150, 150, 150], '2028-09-09T04:00:00.000Z', '2028-09-10T04:00:00.000Z'),
  (650, 'q650', array[150, 150, 31, 150], '2028-09-10T04:00:00.000Z', '2028-09-11T04:00:00.000Z'),
  (651, 'q651', array[150, 53, 27, 150], '2028-09-11T04:00:00.000Z', '2028-09-12T04:00:00.000Z'),
  (652, 'q652', array[45, 150, 150, 150], '2028-09-12T04:00:00.000Z', '2028-09-13T04:00:00.000Z'),
  (653, 'q653', array[150, 150, 150, 54], '2028-09-13T04:00:00.000Z', '2028-09-14T04:00:00.000Z'),
  (654, 'q654', array[150, 150, 34, 150], '2028-09-14T04:00:00.000Z', '2028-09-15T04:00:00.000Z'),
  (655, 'q655', array[150, 30, 150, 150], '2028-09-15T04:00:00.000Z', '2028-09-16T04:00:00.000Z'),
  (656, 'q656', array[55, 150, 150, 150], '2028-09-16T04:00:00.000Z', '2028-09-17T04:00:00.000Z'),
  (657, 'q657', array[150, 150, 21, 53], '2028-09-17T04:00:00.000Z', '2028-09-18T04:00:00.000Z'),
  (658, 'q658', array[150, 150, 70, 150], '2028-09-18T04:00:00.000Z', '2028-09-19T04:00:00.000Z'),
  (659, 'q659', array[150, 17, 23, 150], '2028-09-19T04:00:00.000Z', '2028-09-20T04:00:00.000Z'),
  (660, 'q660', array[150, 150, 150, 150], '2028-09-20T04:00:00.000Z', '2028-09-21T04:00:00.000Z'),
  (661, 'q661', array[150, 150, 150, 45], '2028-09-21T04:00:00.000Z', '2028-09-22T04:00:00.000Z'),
  (662, 'q662', array[150, 150, 42, 150], '2028-09-22T04:00:00.000Z', '2028-09-23T04:00:00.000Z'),
  (663, 'q663', array[150, 13, 150, 150], '2028-09-23T04:00:00.000Z', '2028-09-24T04:00:00.000Z'),
  (664, 'q664', array[151, 150, 150, 150], '2028-09-24T04:00:00.000Z', '2028-09-25T04:00:00.000Z'),
  (665, 'q665', array[150, 150, 32, 26], '2028-09-25T04:00:00.000Z', '2028-09-26T04:00:00.000Z'),
  (666, 'q666', array[150, 150, 48, 150], '2028-09-26T04:00:00.000Z', '2028-09-27T04:00:00.000Z'),
  (667, 'q667', array[150, 51, 150, 150], '2028-09-27T04:00:00.000Z', '2028-09-28T04:00:00.000Z'),
  (668, 'q668', array[65, 150, 150, 150], '2028-09-28T04:00:00.000Z', '2028-09-29T04:00:00.000Z'),
  (669, 'q669', array[150, 150, 150, 27], '2028-09-29T04:00:00.000Z', '2028-09-30T04:00:00.000Z'),
  (670, 'q670', array[150, 150, 50, 150], '2028-09-30T04:00:00.000Z', '2028-10-01T04:00:00.000Z'),
  (671, 'q671', array[150, 64, 150, 150], '2028-10-01T04:00:00.000Z', '2028-10-02T04:00:00.000Z'),
  (672, 'q672', array[30, 150, 150, 150], '2028-10-02T04:00:00.000Z', '2028-10-03T04:00:00.000Z'),
  (673, 'q673', array[150, 150, 150, 54], '2028-10-03T04:00:00.000Z', '2028-10-04T04:00:00.000Z'),
  (674, 'q674', array[150, 150, 150, 150], '2028-10-04T04:00:00.000Z', '2028-10-05T04:00:00.000Z'),
  (675, 'q675', array[150, 98, 150, 150], '2028-10-05T04:00:00.000Z', '2028-10-06T04:00:00.000Z'),
  (676, 'q676', array[27, 150, 150, 150], '2028-10-06T04:00:00.000Z', '2028-10-07T04:00:00.000Z'),
  (677, 'q677', array[150, 150, 150, 45], '2028-10-07T04:00:00.000Z', '2028-10-08T04:00:00.000Z'),
  (678, 'q678', array[31, 150, 54, 150], '2028-10-08T04:00:00.000Z', '2028-10-09T04:00:00.000Z'),
  (679, 'q679', array[150, 28, 150, 53], '2028-10-09T04:00:00.000Z', '2028-10-10T04:00:00.000Z'),
  (680, 'q680', array[30, 150, 150, 150], '2028-10-10T04:00:00.000Z', '2028-10-11T04:00:00.000Z'),
  (681, 'q681', array[150, 150, 150, 55], '2028-10-11T04:00:00.000Z', '2028-10-12T04:00:00.000Z'),
  (682, 'q682', array[150, 150, 70, 150], '2028-10-12T04:00:00.000Z', '2028-10-13T04:00:00.000Z'),
  (683, 'q683', array[150, 21, 150, 150], '2028-10-13T04:00:00.000Z', '2028-10-14T04:00:00.000Z'),
  (684, 'q684', array[53, 150, 150, 150], '2028-10-14T04:00:00.000Z', '2028-10-15T04:00:00.000Z'),
  (685, 'q685', array[150, 150, 45, 23], '2028-10-15T04:00:00.000Z', '2028-10-16T04:00:00.000Z'),
  (686, 'q686', array[150, 150, 150, 150], '2028-10-16T04:00:00.000Z', '2028-10-17T04:00:00.000Z'),
  (687, 'q687', array[150, 48, 150, 150], '2028-10-17T04:00:00.000Z', '2028-10-18T04:00:00.000Z'),
  (688, 'q688', array[42, 150, 150, 150], '2028-10-18T04:00:00.000Z', '2028-10-19T04:00:00.000Z'),
  (689, 'q689', array[150, 150, 150, 34], '2028-10-19T04:00:00.000Z', '2028-10-20T04:00:00.000Z'),
  (690, 'q690', array[150, 150, 26, 150], '2028-10-20T04:00:00.000Z', '2028-10-21T04:00:00.000Z'),
  (691, 'q691', array[150, 51, 150, 150], '2028-10-21T04:00:00.000Z', '2028-10-22T04:00:00.000Z'),
  (692, 'q692', array[32, 150, 150, 150], '2028-10-22T04:00:00.000Z', '2028-10-23T04:00:00.000Z'),
  (693, 'q693', array[150, 150, 150, 13], '2028-10-23T04:00:00.000Z', '2028-10-24T04:00:00.000Z'),
  (694, 'q694', array[150, 150, 151, 150], '2028-10-24T04:00:00.000Z', '2028-10-25T04:00:00.000Z'),
  (695, 'q695', array[150, 27, 50, 150], '2028-10-25T04:00:00.000Z', '2028-10-26T04:00:00.000Z'),
  (696, 'q696', array[65, 150, 150, 150], '2028-10-26T04:00:00.000Z', '2028-10-27T04:00:00.000Z'),
  (697, 'q697', array[150, 150, 150, 64], '2028-10-27T04:00:00.000Z', '2028-10-28T04:00:00.000Z'),
  (698, 'q698', array[150, 150, 30, 150], '2028-10-28T04:00:00.000Z', '2028-10-29T04:00:00.000Z'),
  (699, 'q699', array[150, 54, 150, 27], '2028-10-29T04:00:00.000Z', '2028-10-30T04:00:00.000Z'),
  (700, 'q700', array[150, 150, 150, 150], '2028-10-30T04:00:00.000Z', '2028-10-31T04:00:00.000Z'),
  (701, 'q701', array[150, 150, 150, 54], '2028-10-31T04:00:00.000Z', '2028-11-01T04:00:00.000Z'),
  (702, 'q702', array[150, 150, 98, 150], '2028-11-01T04:00:00.000Z', '2028-11-02T04:00:00.000Z'),
  (703, 'q703', array[150, 45, 150, 150], '2028-11-02T04:00:00.000Z', '2028-11-03T04:00:00.000Z'),
  (704, 'q704', array[55, 150, 150, 150], '2028-11-03T04:00:00.000Z', '2028-11-04T04:00:00.000Z'),
  (705, 'q705', array[150, 150, 150, 53], '2028-11-04T04:00:00.000Z', '2028-11-05T04:00:00.000Z'),
  (706, 'q706', array[30, 150, 31, 150], '2028-11-05T04:00:00.000Z', '2028-11-06T05:00:00.000Z'),
  (707, 'q707', array[150, 17, 70, 150], '2028-11-06T05:00:00.000Z', '2028-11-07T05:00:00.000Z'),
  (708, 'q708', array[21, 150, 150, 150], '2028-11-07T05:00:00.000Z', '2028-11-08T05:00:00.000Z'),
  (709, 'q709', array[150, 150, 150, 53], '2028-11-08T05:00:00.000Z', '2028-11-09T05:00:00.000Z'),
  (710, 'q710', array[150, 150, 150, 150], '2028-11-09T05:00:00.000Z', '2028-11-10T05:00:00.000Z'),
  (711, 'q711', array[150, 45, 150, 150], '2028-11-10T05:00:00.000Z', '2028-11-11T05:00:00.000Z'),
  (712, 'q712', array[28, 150, 150, 150], '2028-11-11T05:00:00.000Z', '2028-11-12T05:00:00.000Z'),
  (713, 'q713', array[150, 150, 150, 23], '2028-11-12T05:00:00.000Z', '2028-11-13T05:00:00.000Z'),
  (714, 'q714', array[150, 150, 48, 150], '2028-11-13T05:00:00.000Z', '2028-11-14T05:00:00.000Z'),
  (715, 'q715', array[150, 42, 150, 150], '2028-11-14T05:00:00.000Z', '2028-11-15T05:00:00.000Z'),
  (716, 'q716', array[26, 150, 150, 150], '2028-11-15T05:00:00.000Z', '2028-11-16T05:00:00.000Z'),
  (717, 'q717', array[150, 32, 150, 13], '2028-11-16T05:00:00.000Z', '2028-11-17T05:00:00.000Z'),
  (718, 'q718', array[150, 150, 51, 150], '2028-11-17T05:00:00.000Z', '2028-11-18T05:00:00.000Z'),
  (719, 'q719', array[150, 27, 150, 150], '2028-11-18T05:00:00.000Z', '2028-11-19T05:00:00.000Z'),
  (720, 'q720', array[151, 150, 150, 150], '2028-11-19T05:00:00.000Z', '2028-11-20T05:00:00.000Z'),
  (721, 'q721', array[150, 150, 150, 64], '2028-11-20T05:00:00.000Z', '2028-11-21T05:00:00.000Z'),
  (722, 'q722', array[150, 150, 65, 150], '2028-11-21T05:00:00.000Z', '2028-11-22T05:00:00.000Z'),
  (723, 'q723', array[150, 54, 150, 150], '2028-11-22T05:00:00.000Z', '2028-11-23T05:00:00.000Z'),
  (724, 'q724', array[50, 150, 150, 150], '2028-11-23T05:00:00.000Z', '2028-11-24T05:00:00.000Z'),
  (725, 'q725', array[150, 150, 150, 27], '2028-11-24T05:00:00.000Z', '2028-11-25T05:00:00.000Z'),
  (726, 'q726', array[150, 54, 30, 150], '2028-11-25T05:00:00.000Z', '2028-11-26T05:00:00.000Z'),
  (727, 'q727', array[150, 150, 150, 150], '2028-11-26T05:00:00.000Z', '2028-11-27T05:00:00.000Z'),
  (728, 'q728', array[98, 150, 150, 21], '2028-11-27T05:00:00.000Z', '2028-11-28T05:00:00.000Z'),
  (729, 'q729', array[150, 150, 150, 55], '2028-11-28T05:00:00.000Z', '2028-11-29T05:00:00.000Z'),
  (730, 'q730', array[150, 150, 31, 150], '2028-11-29T05:00:00.000Z', '2028-11-30T05:00:00.000Z'),
  (731, 'q731', array[150, 30, 150, 150], '2028-11-30T05:00:00.000Z', '2028-12-01T05:00:00.000Z'),
  (732, 'q732', array[53, 150, 150, 150], '2028-12-01T05:00:00.000Z', '2028-12-02T05:00:00.000Z'),
  (733, 'q733', array[150, 150, 150, 45], '2028-12-02T05:00:00.000Z', '2028-12-03T05:00:00.000Z'),
  (734, 'q734', array[150, 150, 53, 150], '2028-12-03T05:00:00.000Z', '2028-12-04T05:00:00.000Z'),
  (735, 'q735', array[150, 70, 150, 150], '2028-12-04T05:00:00.000Z', '2028-12-05T05:00:00.000Z'),
  (736, 'q736', array[150, 150, 150, 150], '2028-12-05T05:00:00.000Z', '2028-12-06T05:00:00.000Z'),
  (737, 'q737', array[150, 45, 150, 23], '2028-12-06T05:00:00.000Z', '2028-12-07T05:00:00.000Z'),
  (738, 'q738', array[150, 150, 48, 150], '2028-12-07T05:00:00.000Z', '2028-12-08T05:00:00.000Z'),
  (739, 'q739', array[150, 42, 150, 150], '2028-12-08T05:00:00.000Z', '2028-12-09T05:00:00.000Z'),
  (740, 'q740', array[34, 150, 150, 150], '2028-12-09T05:00:00.000Z', '2028-12-10T05:00:00.000Z'),
  (741, 'q741', array[150, 150, 150, 26], '2028-12-10T05:00:00.000Z', '2028-12-11T05:00:00.000Z'),
  (742, 'q742', array[150, 150, 13, 51], '2028-12-11T05:00:00.000Z', '2028-12-12T05:00:00.000Z'),
  (743, 'q743', array[150, 27, 150, 150], '2028-12-12T05:00:00.000Z', '2028-12-13T05:00:00.000Z'),
  (744, 'q744', array[32, 150, 150, 150], '2028-12-13T05:00:00.000Z', '2028-12-14T05:00:00.000Z'),
  (745, 'q745', array[150, 151, 150, 150], '2028-12-14T05:00:00.000Z', '2028-12-15T05:00:00.000Z'),
  (746, 'q746', array[150, 150, 64, 150], '2028-12-15T05:00:00.000Z', '2028-12-16T05:00:00.000Z'),
  (747, 'q747', array[150, 54, 150, 150], '2028-12-16T05:00:00.000Z', '2028-12-17T05:00:00.000Z'),
  (748, 'q748', array[65, 50, 150, 150], '2028-12-17T05:00:00.000Z', '2028-12-18T05:00:00.000Z'),
  (749, 'q749', array[150, 150, 150, 27], '2028-12-18T05:00:00.000Z', '2028-12-19T05:00:00.000Z'),
  (750, 'q750', array[150, 150, 54, 150], '2028-12-19T05:00:00.000Z', '2028-12-20T05:00:00.000Z'),
  (751, 'q751', array[150, 150, 150, 150], '2028-12-20T05:00:00.000Z', '2028-12-21T05:00:00.000Z'),
  (752, 'q752', array[17, 150, 150, 150], '2028-12-21T05:00:00.000Z', '2028-12-22T05:00:00.000Z'),
  (753, 'q753', array[150, 150, 150, 30], '2028-12-22T05:00:00.000Z', '2028-12-23T05:00:00.000Z'),
  (754, 'q754', array[150, 150, 55, 150], '2028-12-23T05:00:00.000Z', '2028-12-24T05:00:00.000Z'),
  (755, 'q755', array[150, 31, 150, 150], '2028-12-24T05:00:00.000Z', '2028-12-25T05:00:00.000Z'),
  (756, 'q756', array[21, 150, 150, 53], '2028-12-25T05:00:00.000Z', '2028-12-26T05:00:00.000Z'),
  (757, 'q757', array[150, 150, 150, 98], '2028-12-26T05:00:00.000Z', '2028-12-27T05:00:00.000Z'),
  (758, 'q758', array[150, 150, 30, 150], '2028-12-27T05:00:00.000Z', '2028-12-28T05:00:00.000Z'),
  (759, 'q759', array[150, 23, 150, 48], '2028-12-28T05:00:00.000Z', '2028-12-29T05:00:00.000Z'),
  (760, 'q760', array[53, 150, 150, 150], '2028-12-29T05:00:00.000Z', '2028-12-30T05:00:00.000Z'),
  (761, 'q761', array[150, 150, 150, 45], '2028-12-30T05:00:00.000Z', '2028-12-31T05:00:00.000Z'),
  (762, 'q762', array[150, 150, 70, 150], '2028-12-31T05:00:00.000Z', '2029-01-01T05:00:00.000Z'),
  (763, 'q763', array[150, 150, 150, 150], '2029-01-01T05:00:00.000Z', '2029-01-02T05:00:00.000Z'),
  (764, 'q764', array[45, 150, 150, 150], '2029-01-02T05:00:00.000Z', '2029-01-03T05:00:00.000Z'),
  (765, 'q765', array[150, 150, 150, 32], '2029-01-03T05:00:00.000Z', '2029-01-04T05:00:00.000Z'),
  (766, 'q766', array[150, 150, 42, 150], '2029-01-04T05:00:00.000Z', '2029-01-05T05:00:00.000Z'),
  (767, 'q767', array[13, 26, 150, 150], '2029-01-05T05:00:00.000Z', '2029-01-06T05:00:00.000Z'),
  (768, 'q768', array[27, 51, 150, 150], '2029-01-06T05:00:00.000Z', '2029-01-07T05:00:00.000Z'),
  (769, 'q769', array[150, 150, 150, 151], '2029-01-07T05:00:00.000Z', '2029-01-08T05:00:00.000Z'),
  (770, 'q770', array[150, 150, 150, 54], '2029-01-08T05:00:00.000Z', '2029-01-09T05:00:00.000Z'),
  (771, 'q771', array[150, 64, 150, 150], '2029-01-09T05:00:00.000Z', '2029-01-10T05:00:00.000Z'),
  (772, 'q772', array[28, 150, 150, 150], '2029-01-10T05:00:00.000Z', '2029-01-11T05:00:00.000Z'),
  (773, 'q773', array[150, 150, 150, 65], '2029-01-11T05:00:00.000Z', '2029-01-12T05:00:00.000Z'),
  (774, 'q774', array[150, 150, 54, 150], '2029-01-12T05:00:00.000Z', '2029-01-13T05:00:00.000Z'),
  (775, 'q775', array[150, 27, 150, 150], '2029-01-13T05:00:00.000Z', '2029-01-14T05:00:00.000Z'),
  (776, 'q776', array[50, 150, 150, 150], '2029-01-14T05:00:00.000Z', '2029-01-15T05:00:00.000Z'),
  (777, 'q777', array[150, 150, 150, 150], '2029-01-15T05:00:00.000Z', '2029-01-16T05:00:00.000Z'),
  (778, 'q778', array[150, 150, 34, 30], '2029-01-16T05:00:00.000Z', '2029-01-17T05:00:00.000Z'),
  (779, 'q779', array[150, 55, 150, 150], '2029-01-17T05:00:00.000Z', '2029-01-18T05:00:00.000Z'),
  (780, 'q780', array[21, 150, 150, 150], '2029-01-18T05:00:00.000Z', '2029-01-19T05:00:00.000Z'),
  (781, 'q781', array[150, 150, 150, 53], '2029-01-19T05:00:00.000Z', '2029-01-20T05:00:00.000Z'),
  (782, 'q782', array[150, 150, 31, 150], '2029-01-20T05:00:00.000Z', '2029-01-21T05:00:00.000Z'),
  (783, 'q783', array[150, 30, 150, 150], '2029-01-21T05:00:00.000Z', '2029-01-22T05:00:00.000Z'),
  (784, 'q784', array[98, 150, 150, 150], '2029-01-22T05:00:00.000Z', '2029-01-23T05:00:00.000Z'),
  (785, 'q785', array[150, 150, 150, 48], '2029-01-23T05:00:00.000Z', '2029-01-24T05:00:00.000Z'),
  (786, 'q786', array[150, 150, 23, 150], '2029-01-24T05:00:00.000Z', '2029-01-25T05:00:00.000Z'),
  (787, 'q787', array[150, 53, 150, 150], '2029-01-25T05:00:00.000Z', '2029-01-26T05:00:00.000Z'),
  (788, 'q788', array[45, 150, 150, 150], '2029-01-26T05:00:00.000Z', '2029-01-27T05:00:00.000Z'),
  (789, 'q789', array[150, 45, 150, 70], '2029-01-27T05:00:00.000Z', '2029-01-28T05:00:00.000Z'),
  (790, 'q790', array[150, 150, 32, 150], '2029-01-28T05:00:00.000Z', '2029-01-29T05:00:00.000Z'),
  (791, 'q791', array[150, 17, 150, 150], '2029-01-29T05:00:00.000Z', '2029-01-30T05:00:00.000Z'),
  (792, 'q792', array[151, 150, 150, 150], '2029-01-30T05:00:00.000Z', '2029-01-31T05:00:00.000Z'),
  (793, 'q793', array[150, 150, 150, 42], '2029-01-31T05:00:00.000Z', '2029-02-01T05:00:00.000Z'),
  (794, 'q794', array[150, 150, 27, 150], '2029-02-01T05:00:00.000Z', '2029-02-02T05:00:00.000Z'),
  (795, 'q795', array[150, 13, 150, 150], '2029-02-02T05:00:00.000Z', '2029-02-03T05:00:00.000Z'),
  (796, 'q796', array[26, 150, 150, 150], '2029-02-03T05:00:00.000Z', '2029-02-04T05:00:00.000Z'),
  (797, 'q797', array[150, 150, 150, 51], '2029-02-04T05:00:00.000Z', '2029-02-05T05:00:00.000Z'),
  (798, 'q798', array[150, 64, 54, 150], '2029-02-05T05:00:00.000Z', '2029-02-06T05:00:00.000Z'),
  (799, 'q799', array[150, 65, 150, 150], '2029-02-06T05:00:00.000Z', '2029-02-07T05:00:00.000Z'),
  (800, 'q800', array[50, 150, 150, 150], '2029-02-07T05:00:00.000Z', '2029-02-08T05:00:00.000Z')
  on conflict (day) do update set harvest_key = excluded.harvest_key, max_per_season = excluded.max_per_season, opens_at = excluded.opens_at, closes_at = excluded.closes_at;
insert into public.bank_questions (id, prompt, criteria, mode, examples, counterexamples) values
  ('food-underground', 'Name a food that grows underground', 'Foods whose eaten part grows below the ground: roots, tubers, bulbs, peanuts, truffles. Specific dishes and varieties count separately only when they are genuinely different foods (cheddar and brie, yes; red apple and green apple, no). Judge by ordinary meaning and everyday usage. Accept things that typically or commonly have the property, not things that only qualify through a technicality, a rare variant or an unusual hypothetical. Colours, sizes and other adjectives on the same thing do not make a different answer.', 'open', array['Carrot', 'Potato', 'Sweet potato', 'Onion', 'Red onion', 'Garlic', 'Ginger', 'Turnip', 'Radish', 'Beet', 'Parsnip', 'Rutabaga'], array['Mushroom', 'Celery', 'Lettuce', 'Cabbage', 'Broccoli', 'Corn', 'Tomato', 'Pumpkin']),
  ('food-shell', 'Name a food with a hard shell', 'Foods with a hard shell or casing you crack or remove before eating: nuts, eggs, shellfish, coconuts. Specific dishes and varieties count separately only when they are genuinely different foods (cheddar and brie, yes; red apple and green apple, no). Judge by ordinary meaning and everyday usage. Accept things that typically or commonly have the property, not things that only qualify through a technicality, a rare variant or an unusual hypothetical. Colours, sizes and other adjectives on the same thing do not make a different answer.', 'open', array['Watermelon', 'Pomegranate', 'Coconut', 'Avocado', 'Passion fruit', 'Lychee', 'Durian', 'Pumpkin', 'Squash', 'Peanut', 'Walnut', 'Pecan'], array['Soft-shell crab', 'Taco', 'Banana', 'Orange', 'Kiwi', 'Horse chestnut']),
  ('food-topping', 'Name something commonly used as a pizza topping', 'Ingredients commonly put on pizza. Specific dishes and varieties count separately only when they are genuinely different foods (cheddar and brie, yes; red apple and green apple, no). Judge by ordinary meaning and everyday usage. Accept things that typically or commonly have the property, not things that only qualify through a technicality, a rare variant or an unusual hypothetical. Colours, sizes and other adjectives on the same thing do not make a different answer.', 'open', array['Pineapple', 'Pear', 'Fig', 'Avocado', 'Tomato', 'Zucchini', 'Eggplant', 'Bell pepper', 'Jalapeno', 'Olive', 'Potato', 'Sweet potato'], array['Crust', 'Dough', 'Pizza', 'Chocolate', 'Ice cream', 'Peanut butter']),
  ('food-hoticed', 'Name a drink that can be served hot or iced', 'Drinks ordinarily served both hot and iced (coffee drinks, teas, chocolate). Specific dishes and varieties count separately only when they are genuinely different foods (cheddar and brie, yes; red apple and green apple, no). Judge by ordinary meaning and everyday usage. Accept things that typically or commonly have the property, not things that only qualify through a technicality, a rare variant or an unusual hypothetical. Colours, sizes and other adjectives on the same thing do not make a different answer.', 'open', array['Milk', 'Coffee', 'Tea', 'Green tea', 'Black tea', 'Chai', 'Matcha', 'Latte', 'Cappuccino', 'Espresso', 'Americano', 'Mocha'], array['Soda', 'Smoothie', 'Milkshake', 'Orange juice', 'Frappuccino', 'Slushie', 'Beer', 'Mulled wine']),
  ('food-frozen-dessert', 'Name a dessert served frozen', 'Desserts that are eaten frozen or very cold-set (ice cream, sorbet, popsicles). Specific dishes and varieties count separately only when they are genuinely different foods (cheddar and brie, yes; red apple and green apple, no). Judge by ordinary meaning and everyday usage. Accept things that typically or commonly have the property, not things that only qualify through a technicality, a rare variant or an unusual hypothetical. Colours, sizes and other adjectives on the same thing do not make a different answer.', 'open', array['Popsicle', 'Fudgsicle', 'Ice cream bar', 'Chocolate-covered banana', 'Ice cream', 'Gelato', 'Sorbet', 'Sherbet', 'Frozen yogurt', 'Ice cream sandwich', 'Ice cream cake', 'Ice cream cone'], array['Cake', 'Brownie', 'Cookie', 'Donut', 'Pie', 'Hot chocolate', 'Iced coffee']),
  ('food-bread', 'Name a type of bread or flatbread', 'Breads and flatbreads (loaves, rolls, buns, flatbreads). Sweet pastries and cakes do not count. Specific dishes and varieties count separately only when they are genuinely different foods (cheddar and brie, yes; red apple and green apple, no). Judge by ordinary meaning and everyday usage. Accept things that typically or commonly have the property, not things that only qualify through a technicality, a rare variant or an unusual hypothetical. Colours, sizes and other adjectives on the same thing do not make a different answer.', 'open', array['Bao', 'Bread', 'Toast', 'Bagel', 'Croissant', 'Baguette', 'Sourdough', 'Rye bread', 'Pumpernickel', 'Brioche', 'Ciabatta', 'Focaccia'], array['Cake', 'Donut', 'Muffin', 'Danish', 'Cinnamon roll', 'Pancake', 'Waffle', 'Cookie']),
  ('food-fruit', 'Name a fruit', 'Fruits as people ordinarily mean them in the kitchen (tomatoes and avocados count too). Specific dishes and varieties count separately only when they are genuinely different foods (cheddar and brie, yes; red apple and green apple, no). Judge by ordinary meaning and everyday usage. Accept things that typically or commonly have the property, not things that only qualify through a technicality, a rare variant or an unusual hypothetical. Colours, sizes and other adjectives on the same thing do not make a different answer.', 'open', array['Apple', 'Banana', 'Orange', 'Mandarin', 'Blood orange', 'Grapefruit', 'Lemon', 'Lime', 'Strawberry', 'Raspberry', 'Blueberry', 'Blackberry'], array['Cucumber', 'Bell pepper', 'Eggplant', 'Zucchini', 'Corn', 'Carrot', 'Potato', 'Almond']),
  ('food-vegetable', 'Name a vegetable', 'Vegetables as people ordinarily mean them in the kitchen (including tomatoes, peppers and squash). Specific dishes and varieties count separately only when they are genuinely different foods (cheddar and brie, yes; red apple and green apple, no). Judge by ordinary meaning and everyday usage. Accept things that typically or commonly have the property, not things that only qualify through a technicality, a rare variant or an unusual hypothetical. Colours, sizes and other adjectives on the same thing do not make a different answer.', 'open', array['Tomato', 'Cucumber', 'Pumpkin', 'Squash', 'Zucchini', 'Eggplant', 'Bell pepper', 'Jalapeno', 'Chili pepper', 'Okra', 'Carrot', 'Potato'], array['Apple', 'Banana', 'Strawberry', 'Orange', 'Rice', 'Wheat', 'Almond']),
  ('food-red', 'Name a food that is naturally red', 'Foods that are naturally red when ordinarily eaten (no dyes). Specific dishes and varieties count separately only when they are genuinely different foods (cheddar and brie, yes; red apple and green apple, no). Judge by ordinary meaning and everyday usage. Accept things that typically or commonly have the property, not things that only qualify through a technicality, a rare variant or an unusual hypothetical. Colours, sizes and other adjectives on the same thing do not make a different answer.', 'open', array['Apple', 'Blood orange', 'Strawberry', 'Raspberry', 'Cranberry', 'Cherry', 'Watermelon', 'Plum', 'Pomegranate', 'Tomato', 'Dragon fruit', 'Lychee'], array['Red velvet cake', 'Ketchup', 'Maraschino cherry', 'Red licorice', 'Cherry jello', 'Red M&Ms', 'Fruit punch', 'Red food colouring | red food coloring']),
  ('food-yellow', 'Name a food that is naturally yellow', 'Foods that are naturally yellow when ordinarily eaten. Specific dishes and varieties count separately only when they are genuinely different foods (cheddar and brie, yes; red apple and green apple, no). Judge by ordinary meaning and everyday usage. Accept things that typically or commonly have the property, not things that only qualify through a technicality, a rare variant or an unusual hypothetical. Colours, sizes and other adjectives on the same thing do not make a different answer.', 'open', array['Banana', 'Grapefruit', 'Lemon', 'Cantaloupe', 'Pineapple', 'Mango', 'Papaya', 'Peach', 'Nectarine', 'Apricot', 'Pear', 'Passion fruit'], array['Carrot', 'Orange', 'Lemon jello', 'Peeps', 'Mountain Dew', 'Yellow food colouring | yellow food coloring']),
  ('food-green', 'Name a food that is naturally green', 'Foods that are naturally green when ordinarily eaten. Specific dishes and varieties count separately only when they are genuinely different foods (cheddar and brie, yes; red apple and green apple, no). Judge by ordinary meaning and everyday usage. Accept things that typically or commonly have the property, not things that only qualify through a technicality, a rare variant or an unusual hypothetical. Colours, sizes and other adjectives on the same thing do not make a different answer.', 'open', array['Apple', 'Lime', 'Grape', 'Honeydew', 'Kiwi', 'Pear', 'Avocado', 'Cucumber', 'Zucchini', 'Bell pepper', 'Jalapeno', 'Okra'], array['Mint chocolate chip ice cream', 'Lime jello', 'Shamrock shake', 'Green beer', 'Pistachio ice cream', 'Green M&Ms', 'Banana']),
  ('food-pasta', 'Name a type of pasta', 'Named pasta shapes and types (not dishes or sauces). Specific dishes and varieties count separately only when they are genuinely different foods (cheddar and brie, yes; red apple and green apple, no). Judge by ordinary meaning and everyday usage. Accept things that typically or commonly have the property, not things that only qualify through a technicality, a rare variant or an unusual hypothetical. Colours, sizes and other adjectives on the same thing do not make a different answer.', 'open', array['Lasagna', 'Pasta', 'Spaghetti', 'Penne', 'Fusilli', 'Macaroni', 'Ravioli', 'Tortellini', 'Linguine', 'Fettuccine', 'Rigatoni', 'Farfalle'], array['Ramen', 'Alfredo', 'Carbonara', 'Udon', 'Soba', 'Rice noodles', 'Glass noodles', 'Pho']),
  ('food-dessert', 'Name a dessert', 'Sweet dishes ordinarily served as dessert. Specific dishes and varieties count separately only when they are genuinely different foods (cheddar and brie, yes; red apple and green apple, no). Judge by ordinary meaning and everyday usage. Accept things that typically or commonly have the property, not things that only qualify through a technicality, a rare variant or an unusual hypothetical. Colours, sizes and other adjectives on the same thing do not make a different answer.', 'open', array['Muffin', 'Crepe', 'Donut', 'Cinnamon roll', 'Chips', 'Cookie', 'Brownie', 'Cupcake', 'Cake pop', 'Popsicle', 'Fudgsicle', 'Ice cream bar'], array['Pancake', 'Cereal', 'Honey', 'Sugar', 'Whipped cream', 'Pizza']),
  ('food-hot-drink', 'Name a drink served hot', 'Drinks ordinarily served hot. Specific dishes and varieties count separately only when they are genuinely different foods (cheddar and brie, yes; red apple and green apple, no). Judge by ordinary meaning and everyday usage. Accept things that typically or commonly have the property, not things that only qualify through a technicality, a rare variant or an unusual hypothetical. Colours, sizes and other adjectives on the same thing do not make a different answer.', 'open', array['Coffee', 'Tea', 'Green tea', 'Black tea', 'Chai', 'Matcha', 'Latte', 'Cappuccino', 'Espresso', 'Americano', 'Mocha', 'Macchiato'], array['Iced coffee', 'Iced tea', 'Lemonade', 'Soda', 'Smoothie', 'Frappuccino', 'Cold brew', 'Milkshake']),
  ('ani-shell', 'Name an animal with a shell', 'Animals with a hard shell as part of their body (turtles, snails, crabs, clams, armadillos). Species within a group count separately when they are commonly known as different animals (lion and tiger, yes; brown dog and black dog, no). A trait must be typical of the animal, not of one rare individual.', 'open', array['Armadillo', 'Turtle', 'Sea turtle', 'Tortoise', 'Desert tortoise', 'Sea urchin', 'Crab', 'Hermit crab', 'Lobster', 'Shrimp', 'Crayfish', 'Clam'], array['Octopus', 'Squid', 'Slug', 'Jellyfish', 'Pangolin', 'Hedgehog', 'Porcupine', 'Rhinoceros | rhino']),
  ('ani-pet', 'Name an animal commonly kept as a pet', 'Animals ordinarily kept as household pets. Species within a group count separately when they are commonly known as different animals (lion and tiger, yes; brown dog and black dog, no). A trait must be typical of the animal, not of one rare individual.', 'open', array['Dog', 'Cat', 'Horse', 'Pig', 'Sheep', 'Goat', 'Donkey', 'Llama', 'Alpaca', 'Rabbit', 'Hamster', 'Guinea pig'], array['Lion', 'Tiger', 'Bear', 'Elephant', 'Giraffe', 'Wolf', 'Shark', 'Crocodile']),
  ('ani-burrow', 'Name an animal that lives mostly underground', 'Animals that spend most of their life in burrows or tunnels underground. Species within a group count separately when they are commonly known as different animals (lion and tiger, yes; brown dog and black dog, no). A trait must be typical of the animal, not of one rare individual.', 'open', array['Rabbit', 'Hamster', 'Gerbil', 'Ferret', 'Chinchilla', 'Fox', 'Arctic fox', 'Fennec fox', 'Wombat', 'Platypus', 'Echidna', 'Tasmanian devil'], array['Squirrel | tree squirrel | red squirrel | grey squirrel', 'Bear', 'Penguin', 'Owl', 'Hedgehog', 'Sloth', 'Monkey', 'Bird']),
  ('ani-stripes', 'Name an animal with stripes', 'Animals whose natural coat, skin or shell is striped. Species within a group count separately when they are commonly known as different animals (lion and tiger, yes; brown dog and black dog, no). A trait must be typical of the animal, not of one rare individual.', 'open', array['Cat', 'Tiger', 'Red panda', 'Zebra', 'Okapi', 'Lemur', 'Squirrel', 'Chipmunk', 'Badger', 'Raccoon', 'Skunk', 'Mongoose'], array['Leopard', 'Cheetah', 'Jaguar', 'Giraffe', 'Dalmatian', 'Ladybug', 'Snow leopard', 'Spotted hyena']),
  ('ani-spots', 'Name an animal with spots', 'Animals whose natural coat, skin or shell is spotted. Species within a group count separately when they are commonly known as different animals (lion and tiger, yes; brown dog and black dog, no). A trait must be typical of the animal, not of one rare individual.', 'open', array['Dog', 'Cat', 'Horse', 'Cow', 'Pig', 'Goat', 'Leopard', 'Cheetah', 'Jaguar', 'Snow leopard', 'Lynx', 'Bobcat'], array['Zebra', 'Tiger', 'Okapi', 'Skunk | striped skunk', 'Raccoon', 'Bee', 'Lion', 'Polar bear']),
  ('ani-venom', 'Name an animal with a venomous bite or sting', 'Animals that inject venom by bite or sting. Species within a group count separately when they are commonly known as different animals (lion and tiger, yes; brown dog and black dog, no). A trait must be typical of the animal, not of one rare individual.', 'open', array['Platypus', 'Snake', 'Rattlesnake', 'Cobra', 'Viper', 'Black mamba', 'Sea snake', 'Komodo dragon', 'Gila monster', 'Bearded dragon', 'Monitor lizard', 'Stingray'], array['Poison dart frog', 'Cane toad', 'Pufferfish | blowfish', 'Monarch butterfly', 'Fire salamander', 'Electric eel', 'Electric ray', 'Manta ray']),
  ('ani-metamorph', 'Name an animal that undergoes metamorphosis', 'Animals that change body form completely as they grow (frogs, butterflies, beetles). Species within a group count separately when they are commonly known as different animals (lion and tiger, yes; brown dog and black dog, no). A trait must be typical of the animal, not of one rare individual.', 'open', array['Frog', 'Tree frog', 'Poison dart frog', 'Toad', 'Salamander', 'Newt', 'Eel', 'Jellyfish', 'Starfish', 'Sea urchin', 'Coral', 'Crab'], array['Axolotl', 'Mudpuppy', 'Olm', 'Snake', 'Lizard', 'Chameleon', 'Spider', 'Tarantula']),
  ('ani-webbed', 'Name an animal with webbed feet', 'Animals with webbed feet. Species within a group count separately when they are commonly known as different animals (lion and tiger, yes; brown dog and black dog, no). A trait must be typical of the animal, not of one rare individual.', 'open', array['Polar bear', 'Platypus', 'Hippopotamus', 'Beaver', 'Otter', 'Sea otter', 'Opossum', 'Mink', 'Capybara', 'Walrus', 'Seal', 'Sea lion'], array['Grebe', 'Coot', 'Phalarope', 'Jacana', 'Heron', 'Osprey', 'Eagle', 'Kingfisher']),
  ('ani-horns', 'Name an animal that has horns or antlers', 'Animals with horns or antlers (in at least one sex). Species within a group count separately when they are commonly known as different animals (lion and tiger, yes; brown dog and black dog, no). A trait must be typical of the animal, not of one rare individual.', 'open', array['Cow', 'Sheep', 'Goat', 'Giraffe', 'Okapi', 'Rhinoceros', 'Gazelle', 'Antelope', 'Impala', 'Wildebeest', 'Buffalo', 'Bison'], array['Elephant', 'Walrus', 'Warthog', 'Wild boar | boar', 'Babirusa', 'Hippopotamus | hippo', 'Hornet', 'Hornbill']),
  ('ani-freshwater', 'Name an animal commonly found in freshwater', 'Animals that ordinarily live in or around rivers, lakes and ponds. Species within a group count separately when they are commonly known as different animals (lion and tiger, yes; brown dog and black dog, no). A trait must be typical of the animal, not of one rare individual.', 'open', array['Platypus', 'Hippopotamus', 'Buffalo', 'Moose', 'Beaver', 'Otter', 'Raccoon', 'Mink', 'Tapir', 'Capybara', 'Manatee', 'Duck'], array['Shark', 'Whale', 'Starfish', 'Octopus', 'Clownfish', 'Lobster', 'Tuna', 'Penguin']),
  ('ani-desert', 'Name an animal adapted to desert environments', 'Animals adapted to living in deserts. Species within a group count separately when they are commonly known as different animals (lion and tiger, yes; brown dog and black dog, no). A trait must be typical of the animal, not of one rare individual.', 'open', array['Camel', 'Gerbil', 'Bobcat', 'Cougar', 'Hyena', 'Fennec fox', 'Coyote', 'Jackal', 'Dingo', 'Meerkat', 'Gazelle', 'Ibex'], array['Polar bear', 'Penguin', 'Walrus', 'Seal', 'Beaver', 'Panda', 'Koala', 'Moose']),
  ('nat-fruit-trees', 'Name a type of tree that produces edible fruit or nuts', 'Trees (not bushes, vines or ground plants) whose fruit or nuts people commonly eat. Name the tree or the fruit ("apple" or "apple tree").', 'open', array['Apple tree', 'Orange tree', 'Lemon tree', 'Lime tree', 'Cherry tree', 'Pear tree', 'Peach tree', 'Plum tree', 'Apricot tree', 'Fig tree', 'Olive tree', 'Mango tree'], array['Strawberry', 'Grape', 'Pineapple', 'Watermelon', 'Blueberry', 'Raspberry', 'Christmas tree', 'Palm tree']),
  ('ani-bird', 'Name a bird', 'Any kind of bird commonly known by name. Breeds of one bird count once. Species within a group count separately when they are commonly known as different animals (lion and tiger, yes; brown dog and black dog, no). A trait must be typical of the animal, not of one rare individual.', 'open', array['Chicken', 'Duck', 'Goose', 'Turkey', 'Swan', 'Eagle', 'Bald eagle', 'Hawk', 'Falcon', 'Owl', 'Parrot', 'Parakeet'], array['Bat', 'Pterodactyl | pterosaur | pteranodon', 'Butterfly', 'Flying squirrel', 'Flying fish', 'Phoenix', 'Griffin | gryphon', 'Bee']),
  ('ani-bug', 'Name an insect or bug', 'Insects, spiders and other creepy-crawlies (arthropods and worms). Species within a group count separately when they are commonly known as different animals (lion and tiger, yes; brown dog and black dog, no). A trait must be typical of the animal, not of one rare individual.', 'open', array['Slug', 'Ant', 'Bee', 'Bumblebee', 'Wasp', 'Hornet', 'Butterfly', 'Monarch butterfly', 'Moth', 'Caterpillar', 'Beetle', 'Ladybug'], array['Ringworm', 'Bat', 'Lizard', 'Frog', 'Snake', 'Hummingbird', 'Snail']),
  ('ani-sea', 'Name an animal that lives in the ocean', 'Animals whose natural home is the sea. Species within a group count separately when they are commonly known as different animals (lion and tiger, yes; brown dog and black dog, no). A trait must be typical of the animal, not of one rare individual.', 'open', array['Polar bear', 'Sea otter', 'Manatee', 'Walrus', 'Seal', 'Sea lion', 'Whale', 'Blue whale', 'Humpback whale', 'Killer whale', 'Dolphin', 'Porpoise'], array['Mermaid', 'Kraken', 'Goldfish', 'Piranha', 'Hippo | hippopotamus', 'Platypus', 'Beaver', 'Frog']),
  ('ani-farm', 'Name a farm animal', 'Animals ordinarily raised on farms. Species within a group count separately when they are commonly known as different animals (lion and tiger, yes; brown dog and black dog, no). A trait must be typical of the animal, not of one rare individual.', 'open', array['Dog', 'Cat', 'Horse', 'Cow', 'Pig', 'Sheep', 'Goat', 'Donkey', 'Mule', 'Llama', 'Alpaca', 'Camel'], array['Lion', 'Tiger', 'Elephant', 'Giraffe', 'Zebra', 'Wolf', 'Fox', 'Coyote']),
  ('ani-africa', 'Name an animal found in the wild in Africa', 'Animals that live wild in Africa. Species within a group count separately when they are commonly known as different animals (lion and tiger, yes; brown dog and black dog, no). A trait must be typical of the animal, not of one rare individual.', 'open', array['Camel', 'Gerbil', 'Hedgehog', 'Lion', 'Leopard', 'Cheetah', 'Serval', 'Hyena', 'Wolf', 'Fennec fox', 'Jackal', 'Elephant'], array['Tiger', 'Kangaroo', 'Koala', 'Panda', 'Polar bear', 'Jaguar', 'Llama', 'Sloth']),
  ('ani-australia', 'Name an animal native to Australia', 'Animals native to Australia. Species within a group count separately when they are commonly known as different animals (lion and tiger, yes; brown dog and black dog, no). A trait must be typical of the animal, not of one rare individual.', 'open', array['Koala', 'Kangaroo', 'Wallaby', 'Wombat', 'Platypus', 'Echidna', 'Tasmanian devil', 'Quokka', 'Dingo', 'Opossum', 'Sugar glider', 'Bat'], array['Rabbit', 'Red fox | fox', 'Camel', 'Brumby', 'Water buffalo', 'Kiwi', 'Panda', 'Lion']),
  ('wd-animal-4', 'Name an animal with exactly four letters', 'Animals whose common name has exactly four letters (Bear, Lion, Duck). Spelling is judged on the standard English name you typed: spaces, hyphens and apostrophes are ignored, a plural is judged in its singular form.', 'open', array['Pony', 'Bull', 'Lamb', 'Goat', 'Mule', 'Lion', 'Lynx', 'Puma', 'Wolf', 'Bear', 'Deer', 'Ibex'], array['Yeti', 'Ape', 'Pup', 'Cub', 'Kid', 'Sow', 'Ewe', 'Doe']),
  ('wd-animal-5', 'Name an animal with exactly five letters', 'Animals whose common name has exactly five letters (Zebra, Tiger, Horse). Spelling is judged on the standard English name you typed: spaces, hyphens and apostrophes are ignored, a plural is judged in its singular form.', 'open', array['Puppy', 'Horse', 'Sheep', 'Burro', 'Llama', 'Camel', 'Bunny', 'Mouse', 'Tiger', 'Hyena', 'Panda', 'Koala'], array['Beetle', 'Impala', 'Puffin', 'Lion', 'Bear', 'Wolf', 'Kitten', 'Monkey']),
  ('wd-country-no-a', 'Name a country with no letter A in its name', 'Sovereign countries whose common English name contains no letter A. Spelling is judged on the standard English name you typed: spaces, hyphens and apostrophes are ignored, a plural is judged in its singular form.', 'closed', array['Belgium', 'Belize', 'Benin', 'Brunei', 'Burundi', 'Chile', 'Comoros', 'Republic of the Congo', 'DR Congo', 'Cote d''ivoire', 'Cyprus', 'Czech republic'], array['Tibet', 'Puerto Rico', 'Hong Kong', 'Quebec', 'Niue', 'Jersey', 'Guernsey', 'Northern Cyprus']),
  ('wd-prof-ist', 'Name a profession ending in "ist"', 'Jobs whose one-word title ends in -ist (dentist, florist, pianist). Spelling is judged on the standard English name you typed: spaces, hyphens and apostrophes are ignored, a plural is judged in its singular form.', 'open', array['Dentist', 'Arborist', 'Journalist', 'Receptionist', 'Pharmacist', 'Scientist', 'Chemist', 'Hairstylist', 'Manicurist', 'Geologist', 'Archaeologist', 'Florist'], array['Analyst | psychoanalyst', 'Racist | fascist', 'Dental hygienist | occupational therapist | speech therapist', 'Artiste', 'Christ | wrist | fist', 'Tourist']),
  ('wd-vowels2', 'Name a word containing two vowels in a row', 'Any common English word with two vowels (a, e, i, o, u) next to each other: boat, rain, queen. Proper nouns do not count. Spelling is judged on the standard English name you typed: spaces, hyphens and apostrophes are ignored, a plural is judged in its singular form.', 'open', '{}'::text[], '{}'::text[]),
  ('wd-country-5', 'Name a country with exactly five letters', 'Sovereign countries whose common English name has exactly five letters. Spelling is judged on the standard English name you typed: spaces, hyphens and apostrophes are ignored, a plural is judged in its singular form.', 'closed', array['Benin', 'Chile', 'China', 'Congo', 'Egypt', 'Gabon', 'Ghana', 'Haiti', 'India', 'Italy', 'Japan', 'Kenya'], array['Wales', 'Tibet', 'Texas', 'Macau | macao', 'Dubai', 'Paris', 'Timor', 'Natal']),
  ('wd-fruit-p', 'Name a fruit whose name contains the letter P', 'Fruits whose name contains a P (apple, grape, pear). Spelling is judged on the standard English name you typed: spaces, hyphens and apostrophes are ignored, a plural is judged in its singular form.', 'open', array['Apple', 'Grapefruit', 'Raspberry', 'Grape', 'Cantaloupe', 'Pineapple', 'Papaya', 'Peach', 'Plum', 'Apricot', 'Pear', 'Pomegranate'], array['Mulberry', 'Cherimoya', 'Durian', 'Banana', 'Pepper', 'Pea', 'Potato', 'Pumpkin']),
  ('wd-double', 'Name an English word containing a double letter', 'Any common English word with the same letter twice in a row: apple, coffee, balloon. Proper nouns do not count. Spelling is judged on the standard English name you typed: spaces, hyphens and apostrophes are ignored, a plural is judged in its singular form.', 'open', '{}'::text[], '{}'::text[]),
  ('wd-prof-d', 'Name a profession with a one-word title beginning with D', 'Jobs with a one-word title starting with D (dentist, driver, designer). Spelling is judged on the standard English name you typed: spaces, hyphens and apostrophes are ignored, a plural is judged in its singular form.', 'open', array['Doctor', 'Dentist', 'Deliveryman', 'Dj', 'Dermatologist', 'Dietitian', 'Detective', 'Diplomat', 'Dancer', 'Designer', 'Drummer', 'Driver'], array['Dog walker', 'Duke', 'Decoy', 'Disc jockey | dog walker | dog trainer | debt collector | dental hygienist | dairy farmer | data scientist | data analyst', 'Duke | duchess', 'Dictator', 'Dad']),
  ('wd-body-s', 'Name a body part beginning with the letter S', 'Parts of the human body starting with S. Spelling is judged on the standard English name you typed: spaces, hyphens and apostrophes are ignored, a plural is judged in its singular form.', 'open', array['Shoulder', 'Stomach', 'Skin', 'Skull', 'Spine', 'Shin', 'Sole', 'Scalp', 'Septum', 'Sternum', 'Spleen', 'Shoulder blade'], array['Snout', 'Saliva | spit | sweat | snot | sperm | semen | sputum', 'Soul | spirit', 'Stinger | scales | shell | snout', 'Smile', 'Stomach ache', 'Skeletal system']),
  ('wd-animal-e', 'Name an animal whose name ends in E', 'Animals whose common name ends with the letter E (Giraffe, Snake, Mouse). Spelling is judged on the standard English name you typed: spaces, hyphens and apostrophes are ignored, a plural is judged in its singular form.', 'open', array['Horse', 'Cattle', 'Mule', 'Mouse', 'Coyote', 'Giraffe', 'Chimpanzee', 'Gazelle', 'Antelope', 'Moose', 'Mole', 'Porcupine'], array['Monkey', 'Kitty', 'Puppy', 'Bunny']),
  ('wd-country-z', 'Name a country with the letter Z in its name', 'Sovereign countries whose common English name contains a Z. Spelling is judged on the standard English name you typed: spaces, hyphens and apostrophes are ignored, a plural is judged in its singular form.', 'closed', array['Azerbaijan', 'Belize', 'Bosnia and Herzegovina', 'Brazil', 'Congo brazzaville', 'Czechia', 'Swaziland', 'Kazakhstan', 'Kyrgyzstan', 'Mozambique', 'New Zealand', 'Switzerland'], array['Zanzibar', 'Zealand', 'Zurich | zürich', 'Zagreb', 'Abkhazia', 'Gaza', 'Azores', 'Byzantium']),
  ('wd-x-and-e', 'Name an English word containing both X and E', 'Any common English word containing both an X and an E (exit, next, relax, taxes). Proper nouns do not count. Spelling is judged on the word you typed.', 'open', '{}'::text[], '{}'::text[]),
  ('wd-wear-s', 'Name something wearable beginning with S', 'Clothing, shoes and accessories whose name starts with S. Spelling is judged on the standard English name you typed: spaces, hyphens and apostrophes are ignored, a plural is judged in its singular form.', 'open', array['Spectacles', 'Sunglasses', 'Sleep mask', 'Smartwatch', 'Shoes', 'Sneakers', 'Sandals', 'Slippers', 'Socks', 'Shorts', 'Shirt', 'Ski jacket'], array['Suitcase', 'Skateboard', 'Sleeping bag | sheet', 'Sunscreen | sunblock', 'Skis | ski | snowboard', 'Shield', 'Stroller', 'Sponge | soap']),
  ('wd-sport-b', 'Name a sport whose name contains the letter B', 'Sports whose name contains a B (basketball, boxing, bowling). Spelling is judged on the standard English name you typed: spaces, hyphens and apostrophes are ignored, a plural is judged in its singular form.', 'open', array['Football', 'American football', 'Rugby', 'Basketball', 'Baseball', 'Softball', 'Volleyball', 'Beach volleyball', 'Table tennis', 'Badminton', 'Racquetball', 'Pickleball'], array['Ballet', 'Bullfighting']),
  ('wd-ology', 'Name an English word ending in "ology"', 'English words ending in -ology: biology, geology, apology. Spelling is judged on the standard English name you typed: spaces, hyphens and apostrophes are ignored, a plural is judged in its singular form.', 'open', array['Biology', 'Geology', 'Apology', 'Technology', 'Psychology', 'Sociology', 'Astrology', 'Mythology', 'Theology', 'Zoology', 'Ecology', 'Anthology'], array['Genealogy', 'Analogy', 'Trilogy']),
  ('geo-atlantic', 'Name a country with a coastline on the Atlantic Ocean', 'Countries with a coastline on the Atlantic Ocean, including the Caribbean Sea, the Gulf of Mexico and the North Sea (not the Mediterranean, Baltic or Black Sea). Sovereign states only (UN members plus Vatican City, Kosovo and Taiwan); territories and historical states are not accepted.', 'closed', array['Angola', 'Antigua and Barbuda', 'Argentina', 'Bahamas', 'Barbados', 'Belgium', 'Belize', 'Benin', 'Brazil', 'Cabo Verde', 'Cameroon', 'Canada'], array['Ecuador', 'Peru', 'El Salvador', 'Bolivia', 'Paraguay', 'Italy', 'Greece', 'Poland']),
  ('geo-pacific', 'Name a country with a coastline on the Pacific Ocean', 'Countries with a coastline on the Pacific Ocean or its marginal seas (South China Sea, Sea of Japan, Coral Sea…). Sovereign states only (UN members plus Vatican City, Kosovo and Taiwan); territories and historical states are not accepted.', 'closed', array['Australia', 'Brunei', 'Cambodia', 'Canada', 'Chile', 'China', 'Colombia', 'Costa Rica', 'Ecuador', 'El Salvador', 'Fiji', 'Guatemala'], array['Argentina', 'Brazil', 'Venezuela', 'Belize', 'Cuba', 'Jamaica', 'Bolivia', 'Paraguay']),
  ('geo-island', 'Name an island country', 'Sovereign countries whose territory lies entirely on islands (Australia counts as an island continent). Sovereign states only (UN members plus Vatican City, Kosovo and Taiwan); territories and historical states are not accepted.', 'closed', array['Antigua and Barbuda', 'Australia', 'Bahamas', 'Bahrain', 'Barbados', 'Brunei', 'Cabo Verde', 'Comoros', 'Cuba', 'Cyprus', 'Dominica', 'Dominican Republic'], array['Denmark', 'Greece', 'Italy', 'Malaysia', 'Equatorial Guinea', 'Canada', 'Norway', 'Greenland']),
  ('geo-flag-stars', 'Name a country with a flag containing stars', 'Countries whose current national flag shows at least one star, including inside an emblem on the flag. Sovereign states only (UN members plus Vatican City, Kosovo and Taiwan); territories and historical states are not accepted.', 'closed', array['Algeria', 'Angola', 'Australia', 'Azerbaijan', 'Bolivia', 'Bosnia and Herzegovina', 'Brazil', 'Burkina Faso', 'Burundi', 'Cabo Verde', 'Cameroon', 'Central African Republic'], array['Taiwan', 'Kyrgyzstan', 'Argentina', 'Uruguay', 'Japan', 'Nepal', 'Kazakhstan', 'Malawi']),
  ('geo-flag-green', 'Name a country with a flag containing green', 'Countries whose current national flag contains green anywhere, including in an emblem. Sovereign states only (UN members plus Vatican City, Kosovo and Taiwan); territories and historical states are not accepted.', 'closed', array['Afghanistan', 'Algeria', 'Azerbaijan', 'Bangladesh', 'Belarus', 'Belize', 'Benin', 'Bolivia', 'Brazil', 'Bulgaria', 'Burkina Faso', 'Burundi'], array['Colombia', 'Chad', 'Romania', 'Ukraine', 'Wales', 'Greenland']),
  ('geo-flag-cross', 'Name a country with a flag containing a cross', 'Countries whose current national flag shows a cross, including a diagonal saltire or a Union Jack. Sovereign states only (UN members plus Vatican City, Kosovo and Taiwan); territories and historical states are not accepted.', 'closed', array['Australia', 'Burundi', 'Denmark', 'Dominica', 'Dominican Republic', 'Fiji', 'Finland', 'Georgia', 'Greece', 'Iceland', 'Jamaica', 'Liechtenstein'], array['Scotland', 'England', 'Northern Ireland', 'Faroe Islands', 'Aland Islands | åland', 'Red Cross']),
  ('geo-olympics', 'Name a country that has hosted the Olympics', 'Countries that have hosted the Summer or Winter Olympic Games (including as West Germany, the Soviet Union for Russia). Sovereign states only (UN members plus Vatican City, Kosovo and Taiwan); territories and historical states are not accepted.', 'closed', array['Australia', 'Austria', 'Belgium', 'Bosnia and Herzegovina', 'Brazil', 'Canada', 'China', 'Finland', 'France', 'Germany', 'Greece', 'Italy'], array['Argentina', 'Singapore', 'India', 'South Africa', 'Serbia', 'Hungary', 'Turkey', 'Qatar']),
  ('geo-equator', 'Name a country crossed by the equator', 'Countries whose land the equator crosses. Sovereign states only (UN members plus Vatican City, Kosovo and Taiwan); territories and historical states are not accepted.', 'closed', array['Brazil', 'Colombia', 'Republic of the Congo', 'DR Congo', 'Ecuador', 'Gabon', 'Indonesia', 'Kenya', 'Kiribati', 'Maldives', 'Sao Tome and Principe', 'Somalia'], array['Equatorial Guinea', 'Tanzania', 'Rwanda', 'Peru', 'Venezuela', 'Cameroon', 'Malaysia', 'Singapore']),
  ('geo-left', 'Name a country that drives on the left', 'Countries where traffic drives on the left side of the road. Sovereign states only (UN members plus Vatican City, Kosovo and Taiwan); territories and historical states are not accepted.', 'closed', array['Antigua and Barbuda', 'Australia', 'Bahamas', 'Bangladesh', 'Barbados', 'Bhutan', 'Botswana', 'Brunei', 'Cyprus', 'Dominica', 'Eswatini', 'Fiji'], array['Myanmar', 'Sweden', 'Nigeria', 'Ghana', 'Sierra Leone', 'Canada', 'United States', 'Philippines']),
  ('geo-med', 'Name a country with a Mediterranean coastline', 'Countries with a Mediterranean Sea coastline (including the Adriatic, Aegean and Ionian seas). Sovereign states only (UN members plus Vatican City, Kosovo and Taiwan); territories and historical states are not accepted.', 'closed', array['Albania', 'Algeria', 'Bosnia and Herzegovina', 'Croatia', 'Cyprus', 'Egypt', 'France', 'Greece', 'Israel', 'Italy', 'Lebanon', 'Libya'], array['Portugal', 'Jordan', 'Serbia', 'North Macedonia', 'Bulgaria', 'Romania', 'Ukraine', 'Saudi Arabia']),
  ('geo-euro', 'Name a country that uses the euro', 'Countries whose official currency is the euro: the 21 eurozone members plus Andorra, Kosovo, Monaco, Montenegro, San Marino and Vatican City. Sovereign states only (UN members plus Vatican City, Kosovo and Taiwan); territories and historical states are not accepted.', 'closed', array['Andorra', 'Austria', 'Belgium', 'Bulgaria', 'Croatia', 'Cyprus', 'Estonia', 'Finland', 'France', 'Germany', 'Greece', 'Ireland'], array['Denmark', 'Sweden', 'Poland', 'Czechia', 'Hungary', 'Romania', 'United Kingdom', 'Switzerland']),
  ('geo-landlocked', 'Name a landlocked country', 'Sovereign countries with no sea coast (the Caspian counts as a lake). Sovereign states only (UN members plus Vatican City, Kosovo and Taiwan); territories and historical states are not accepted.', 'closed', array['Afghanistan', 'Andorra', 'Armenia', 'Austria', 'Azerbaijan', 'Belarus', 'Bhutan', 'Bolivia', 'Botswana', 'Burkina Faso', 'Burundi', 'Central African Republic'], array['Peru', 'Chile', 'DR Congo', 'Iraq', 'Jordan', 'Bosnia and Herzegovina', 'Slovenia', 'Belgium']),
  ('geo-capital-b', 'Name a national capital beginning with B', 'Capital cities of sovereign countries whose name starts with B (Berlin, Beijing, Brussels).', 'closed', array['Buenos Aires', 'Baku', 'Bridgetown', 'Brussels', 'Belmopan', 'Brasilia', 'Bandar Seri Begawan', 'Bangui', 'Beijing', 'Bogota', 'Brazzaville', 'Banjul'], array['Bonn', 'Belfast', 'Bujumbura', 'Brisbane', 'Boston', 'Birmingham', 'Bangalore | bengaluru', 'Basel']),
  ('geo-capital-m', 'Name a national capital containing the letter M', 'Capital cities of sovereign countries with an M in their name (Rome, Madrid, Amsterdam).', 'closed', array['Manama', 'Minsk', 'Belmopan', 'Thimphu', 'Phnom Penh', 'N''Djamena', 'Moroni', 'Yamoussoukro', 'Santo Domingo', 'Malabo', 'Asmara', 'Mbabane'], array['Monte Carlo', 'Bujumbura', 'Dar es Salaam', 'Almaty', 'Melbourne', 'Mumbai', 'Milan', 'Munich']),
  ('geo-river', 'Name a major river', 'Well-known rivers over roughly 500 km long, or famous rivers through major cities (Thames, Seine). Name the river, not a stretch of it.', 'open', array['Nile', 'Amazon', 'Mississippi', 'Missouri', 'Yangtze', 'Yellow River', 'Mekong', 'Ganges', 'Indus', 'Danube', 'Rhine', 'Thames'], array['Lake Victoria | lake superior | lake michigan', 'Dead Sea | caspian sea', 'Mediterranean | atlantic | pacific', 'Panama Canal | suez canal', 'Grand Canyon', 'Niagara Falls | victoria falls', 'Moon River', 'Styx']),
  ('geo-metro', 'Name a city with a subway or metro system', 'Cities with an underground or mostly grade-separated urban rapid-transit railway (metro, subway, U-Bahn).', 'open', array['New York', 'London', 'Paris', 'Tokyo', 'Moscow', 'Beijing', 'Shanghai', 'Seoul', 'Hong Kong', 'Singapore', 'Madrid', 'Barcelona'], array['Dublin', 'Edinburgh', 'Manchester', 'Birmingham', 'Venice', 'Bogotá | bogota', 'Belgrade', 'Houston | phoenix | dallas | denver']),
  ('sp-net', 'Name a sport played with a net', 'Sports in which a net is central to play: over a net (tennis, volleyball) or into a net/goal net (soccer, hockey). Variants of one sport count once unless they are recognised as separate sports (volleyball and beach volleyball are separate; indoor and outdoor tennis are not).', 'open', array['Soccer', 'Basketball', 'Ice hockey', 'Field hockey', 'Lacrosse', 'Hurling', 'Polo', 'Water polo', 'Volleyball', 'Beach volleyball', 'Tennis', 'Table tennis'], array['Baseball', 'Golf', 'Cricket', 'American football', 'Boxing', 'Swimming', 'Bowling', 'Darts']),
  ('sp-ice', 'Name a sport commonly played on ice', 'Sports ordinarily played or performed on ice. Variants of one sport count once unless they are recognised as separate sports (volleyball and beach volleyball are separate; indoor and outdoor tennis are not).', 'open', array['Ice hockey', 'Curling', 'Figure skating', 'Speed skating', 'Short track speed skating', 'Ice dancing', 'Bobsleigh', 'Luge', 'Skeleton', 'Ringette', 'Bandy', 'Ice climbing'], array['Skiing', 'Snowboarding', 'Cross-country skiing', 'Ski jumping', 'Biathlon', 'Sledding', 'Snowshoeing', 'Roller skating']),
  ('sp-helmet', 'Name a sport where helmets are commonly worn', 'Sports in which athletes ordinarily wear helmets. Variants of one sport count once unless they are recognised as separate sports (volleyball and beach volleyball are separate; indoor and outdoor tennis are not).', 'open', array['American football', 'Baseball', 'Softball', 'Cricket', 'Ice hockey', 'Lacrosse', 'Hurling', 'Polo', 'Short track speed skating', 'Bobsleigh', 'Luge', 'Skeleton'], array['Basketball', 'Tennis', 'Golf', 'Swimming', 'Water polo', 'Running', 'Volleyball', 'Gymnastics']),
  ('sp-team6', 'Name a sport played by teams of more than five', 'Team sports with more than five players per side on the field at once. Variants of one sport count once unless they are recognised as separate sports (volleyball and beach volleyball are separate; indoor and outdoor tennis are not).', 'open', array['Soccer', 'American football', 'Rugby', 'Baseball', 'Softball', 'Cricket', 'Ice hockey', 'Field hockey', 'Lacrosse', 'Hurling', 'Water polo', 'Volleyball'], array['Basketball', 'Futsal', 'Beach soccer', 'Beach volleyball', 'Sepak takraw', 'Relay race', 'Canoe polo', 'Inline hockey']),
  ('sp-water', 'Name a sport that takes place in water', 'Sports performed in or on water. Variants of one sport count once unless they are recognised as separate sports (volleyball and beach volleyball are separate; indoor and outdoor tennis are not).', 'open', array['Water polo', 'Swimming', 'Diving', 'Synchronized swimming', 'Surfing', 'Rowing', 'Canoeing', 'Kayaking', 'Sailing', 'Windsurfing', 'Kitesurfing', 'Water skiing'], array['Beach volleyball', 'Beach soccer', 'Duathlon', 'Ice hockey', 'Figure skating', 'Skiing', 'Running', 'Sandboarding']),
  ('sp-target', 'Name a sport involving a target', 'Sports whose aim is to hit or reach a target (archery, darts, golf, bowling, curling). Variants of one sport count once unless they are recognised as separate sports (volleyball and beach volleyball are separate; indoor and outdoor tennis are not).', 'open', array['Soccer', 'Basketball', 'Ice hockey', 'Field hockey', 'Lacrosse', 'Hurling', 'Polo', 'Water polo', 'Netball', 'Handball', 'Golf', 'Mini golf'], array['Running', 'Swimming', 'Cycling', 'Rowing', 'Weightlifting', 'Gymnastics', 'Wrestling', 'Tennis']),
  ('sp-jump', 'Name a sport that involves jumping', 'Sports in which jumping is a central skill. Variants of one sport count once unless they are recognised as separate sports (volleyball and beach volleyball are separate; indoor and outdoor tennis are not).', 'open', array['Soccer', 'Rugby', 'Basketball', 'Baseball', 'Cricket', 'Lacrosse', 'Volleyball', 'Beach volleyball', 'Tennis', 'Badminton', 'Netball', 'Handball'], array['Weightlifting', 'Darts', 'Archery', 'Chess', 'Bowling', 'Golf', 'Curling', 'Shooting']),
  ('sp-race', 'Name a sport where participants race against one another', 'Sports decided by who finishes a course fastest. Variants of one sport count once unless they are recognised as separate sports (volleyball and beach volleyball are separate; indoor and outdoor tennis are not).', 'open', array['Biathlon', 'Speed skating', 'Short track speed skating', 'Bobsleigh', 'Luge', 'Skeleton', 'Skiing', 'Cross-country skiing', 'Swimming', 'Rowing', 'Canoeing', 'Kayaking'], array['Figure skating', 'Gymnastics', 'Diving', 'Ski jumping', 'Drifting', 'Demolition derby', 'High jump', 'Long jump']),
  ('sp-weight', 'Name a sport with weight classes', 'Sports in which competitors are divided by body weight. Variants of one sport count once unless they are recognised as separate sports (volleyball and beach volleyball are separate; indoor and outdoor tennis are not).', 'open', array['Rowing', 'Horse racing', 'Boxing', 'Wrestling', 'Judo', 'Taekwondo', 'Karate', 'Mixed martial arts', 'Kickboxing', 'Muay Thai', 'Weightlifting', 'Powerlifting'], array['Kendo', 'Fencing', 'Basketball', 'Gymnastics', 'Running', 'Swimming', 'Mongolian wrestling | bokh', 'Aikido']),
  ('sp-stick', 'Name a sport played with a stick, bat or club', 'Sports played by hitting with a stick, bat, club or cue. Variants of one sport count once unless they are recognised as separate sports (volleyball and beach volleyball are separate; indoor and outdoor tennis are not).', 'open', array['Baseball', 'Softball', 'Cricket', 'Ice hockey', 'Field hockey', 'Lacrosse', 'Hurling', 'Polo', 'Tennis', 'Table tennis', 'Badminton', 'Squash'], array['Soccer', 'Basketball', 'Volleyball', 'Handball', 'Kickball', 'Disc golf', 'Footgolf', 'Rugby']),
  ('hob-handmade', 'Name a hobby that involves making something by hand', 'Hobbies in which you make a physical thing by hand (knitting, pottery, woodworking).', 'open', array['Knitting', 'Crocheting', 'Sewing', 'Quilting', 'Embroidery', 'Weaving', 'Pottery', 'Woodworking', 'Wood carving', 'Painting', 'Drawing', 'Calligraphy'], array['Lego collecting', 'Reading', 'Photography', 'Writing', 'Video games | gaming', 'Singing', 'Dancing', 'Playing music | playing guitar']),
  ('game-dice', 'Name a board game that uses dice', 'Board or tabletop games played with dice as a standard part of play.', 'open', array['Monopoly', 'Backgammon', 'Yahtzee', 'The Game of Life', 'Trouble', 'Parcheesi', 'Snakes and Ladders', 'Clue', 'Risk', 'Catan', 'Mouse Trap', 'Trivial Pursuit'], array['Chess', 'Checkers | draughts', 'Scrabble', 'Battleship', 'Connect Four | connect 4', 'Guess Who? | guess who', 'Operation', 'Jenga']),
  ('game-cards', 'Name a game played with a standard deck of cards', 'Games played with an ordinary 52-card deck (not branded card games such as Uno).', 'open', array['Speed', 'Poker', 'Texas Hold''em', 'Blackjack', 'Solitaire', 'Spider Solitaire', 'FreeCell', 'Rummy', 'Go Fish', 'Crazy Eights', 'War', 'Old Maid'], array['Uno', 'Exploding Kittens', 'Skip-Bo', 'Phase 10', 'Rook', 'Tarot', 'Pokémon | pokemon tcg', 'Magic the Gathering | mtg']),
  ('tech-nowheels', 'Name a vehicle that moves without wheels', 'Vehicles (carrying people or cargo) that do not travel on wheels: boats, aircraft without wheel use, sleds, hovercraft. Judge by ordinary meaning and everyday usage. Accept things that typically or commonly have the property, not things that only qualify through a technicality, a rare variant or an unusual hypothetical. Colours, sizes and other adjectives on the same thing do not make a different answer.', 'open', array['Drone', 'Sailboat', 'Hang glider', 'Broom', 'Inflatable boat', 'Hot air balloon', 'Blimp', 'Ice skates', 'Boat', 'Jet ski', 'Escalator', 'Elevator'], array['Car', 'Bus', 'Train', 'Airplane | plane | aeroplane | jet | airliner', 'Bicycle | bike', 'Motorcycle | motorbike', 'Truck | lorry', 'Van']),
  ('tech-electricveh', 'Name a vehicle commonly powered by electricity', 'Vehicles commonly running on electric power (electric cars, trams, subways, e-bikes). Judge by ordinary meaning and everyday usage. Accept things that typically or commonly have the property, not things that only qualify through a technicality, a rare variant or an unusual hypothetical. Colours, sizes and other adjectives on the same thing do not make a different answer.', 'open', array['Drone', 'Electric scooter', 'Electric bike', 'Hoverboard', 'Robot vacuum', 'Electric car', 'Golf cart', 'Remote control car', 'Escalator', 'Elevator', 'Power wheelchair', 'Forklift'], array['Car', 'Bus', 'Motorcycle | motorbike', 'Airplane | plane | jet', 'Bicycle | bike', 'Skateboard', 'Steam train | steam locomotive', 'Ship']),
  ('tech-cmachine', 'Name a machine commonly used in construction', 'Heavy machines ordinarily used on construction sites. Judge by ordinary meaning and everyday usage. Accept things that typically or commonly have the property, not things that only qualify through a technicality, a rare variant or an unusual hypothetical. Colours, sizes and other adjectives on the same thing do not make a different answer.', 'open', array['Cordless drill', 'Chainsaw', 'Circular saw', 'Nail gun', 'Air compressor', 'Excavator', 'Bulldozer', 'Crane', 'Backhoe', 'Cement mixer', 'Dump truck', 'Forklift'], array['Hammer', 'Shovel | spade', 'Screwdriver', 'Wrench | spanner', 'Ladder', 'Scaffolding | scaffold', 'Hard hat', 'Tape measure']),
  ('sci-insulation', 'Name a material commonly used for insulation', 'Materials ordinarily used to insulate against heat, cold, electricity or sound.', 'open', array['Wood', 'Fiberglass', 'Foam', 'Wool', 'Cellulose', 'Polystyrene', 'Mineral wool', 'Cork', 'Straw', 'Down', 'Rubber', 'Air'], array['Copper', 'Iron', 'Steel', 'Silver', 'Salt water | seawater']),
  ('sci-conductor', 'Name a material that conducts electricity', 'Materials that conduct electricity well: metals, graphite, salt water.', 'open', array['Water', 'Uranium', 'Copper', 'Silver', 'Gold', 'Aluminum', 'Iron', 'Steel', 'Brass', 'Graphite', 'Salt water', 'Tin'], array['Rubber', 'Plastic', 'Wood', 'Glass', 'Paper', 'Cloth', 'Cotton', 'Wool']),
  ('mus-wind', 'Name a musical instrument played by blowing into it', 'Wind and brass instruments: played by blowing.', 'open', array['Flute', 'Piccolo', 'Clarinet', 'Oboe', 'Bassoon', 'Saxophone', 'Trumpet', 'Trombone', 'French horn', 'Tuba', 'Euphonium', 'Cornet'], array['Accordion', 'Concertina', 'Bandoneon', 'Harmonium', 'Piano | keyboard', 'Drum | drums', 'Guitar | violin | harp', 'Mbira | kalimba | thumb piano']),
  ('mus-strings', 'Name a musical instrument with strings', 'Instruments that make sound with strings (plucked, bowed or struck, so the piano counts).', 'open', array['Guitar', 'Bass guitar', 'Violin', 'Viola', 'Cello', 'Double bass', 'Harp', 'Banjo', 'Mandolin', 'Ukulele', 'Sitar', 'Lute'], array['Drum | drums', 'Xylophone | marimba | glockenspiel | vibraphone', 'Celesta', 'Synthesizer | keyboard', 'Jew''s harp | jaw harp', 'Mbira | kalimba | thumb piano', 'Harmonica', 'Accordion']),
  ('ppl-body', 'Name a part of the human body', 'Parts, organs and bones of the human body, by common or anatomical name. Left and right count once.', 'open', array['Arm', 'Leg', 'Hand', 'Foot', 'Head', 'Shoulder', 'Stomach', 'Skin', 'Skull', 'Spine', 'Shin', 'Sole'], array['Soul | spirit', 'Mind', 'Sweat | saliva | spit | tears | urine | snot | mucus | pee | poop', 'Tail', 'Wing | paw | hoof | claw | snout | beak | fin', 'Body']),
  ('nat-weather', 'Name a type of weather', 'Weather conditions and events.', 'open', array['Rain', 'Snow', 'Sun', 'Clouds', 'Wind', 'Fog', 'Hail', 'Sleet', 'Storm', 'Thunderstorm', 'Lightning', 'Thunder'], array['Earthquake', 'Tsunami | tidal wave', 'Volcano | volcanic eruption | eruption', 'Avalanche', 'Landslide | mudslide', 'Climate change | global warming', 'Summer | winter | spring | autumn', 'Eclipse | solar eclipse']),
  ('nat-flower', 'Name a flower', 'Flowering plants commonly known by their flower (rose, tulip, daisy).', 'open', array['Rose', 'Tulip', 'Daisy', 'Sunflower', 'Lily', 'Orchid', 'Daffodil', 'Carnation', 'Lavender', 'Lilac', 'Peony', 'Marigold'], array['Fern', 'Moss', 'Mushroom | toadstool', 'Ivy', 'Grass', 'Seaweed | kelp', 'Pine | pine tree', 'Flower']),
  ('nat-tree', 'Name a type of tree', 'Kinds of tree (oak, maple, palm). Fruit and nut trees count.', 'open', array['Oak', 'Maple', 'Pine', 'Birch', 'Willow', 'Palm', 'Redwood', 'Sequoia', 'Cedar', 'Spruce', 'Fir', 'Elm'], array['Bush | shrub', 'Rose bush', 'Cactus | saguaro', 'Fern', 'Family tree', 'Shoe tree', 'Tree house | treehouse', 'Sunflower']),
  ('geo-us-states', 'Name a US state', 'See the category file in src/data/categories.', 'closed', array['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'Florida', 'Georgia', 'Hawaii', 'Idaho'], '{}'::text[]),
  ('geo-europe', 'Name a country in Europe', 'See the category file in src/data/categories.', 'closed', array['Albania', 'Andorra', 'Austria', 'Belarus', 'Belgium', 'Bosnia and Herzegovina', 'Bulgaria', 'Croatia', 'Czechia', 'Denmark', 'Estonia', 'Finland'], '{}'::text[]),
  ('geo-africa', 'Name a country in Africa', 'See the category file in src/data/categories.', 'closed', array['Algeria', 'Angola', 'Benin', 'Botswana', 'Burkina Faso', 'Burundi', 'Cabo Verde', 'Cameroon', 'Central African Republic', 'Chad', 'Comoros', 'Republic of the Congo'], '{}'::text[]),
  ('geo-asia', 'Name a country in Asia', 'See the category file in src/data/categories.', 'closed', array['Afghanistan', 'Bahrain', 'Bangladesh', 'Bhutan', 'Brunei', 'Cambodia', 'China', 'India', 'Indonesia', 'Iran', 'Iraq', 'Israel'], '{}'::text[]),
  ('film-disney-animated', 'Name a Disney animated movie', 'See the category file in src/data/categories.', 'closed', array['Snow White and the Seven Dwarfs', 'Pinocchio', 'Fantasia', 'Dumbo', 'Bambi', 'Saludos Amigos', 'The Three Caballeros', 'Make Mine Music', 'Fun and Fancy Free', 'Melody Time', 'The Adventures of Ichabod and Mr. Toad', 'Cinderella'], '{}'::text[]),
  ('film-pixar', 'Name a Pixar movie', 'See the category file in src/data/categories.', 'closed', array['Toy Story', 'A Bug''s Life', 'Toy Story 2', 'Monsters, Inc.', 'Finding Nemo', 'The Incredibles', 'Cars', 'Ratatouille', 'WALL-E', 'Up', 'Toy Story 3', 'Cars 2'], '{}'::text[]),
  ('sports-nfl-teams', 'Name an NFL team', 'See the category file in src/data/categories.', 'closed', array['Arizona Cardinals', 'Atlanta Falcons', 'Baltimore Ravens', 'Buffalo Bills', 'Carolina Panthers', 'Chicago Bears', 'Cincinnati Bengals', 'Cleveland Browns', 'Dallas Cowboys', 'Denver Broncos', 'Detroit Lions', 'Green Bay Packers'], '{}'::text[]),
  ('sports-nba-teams', 'Name an NBA team', 'See the category file in src/data/categories.', 'closed', array['Atlanta Hawks', 'Boston Celtics', 'Brooklyn Nets', 'Charlotte Hornets', 'Chicago Bulls', 'Cleveland Cavaliers', 'Dallas Mavericks', 'Denver Nuggets', 'Detroit Pistons', 'Golden State Warriors', 'Houston Rockets', 'Indiana Pacers'], '{}'::text[]),
  ('sports-mlb-teams', 'Name an MLB team', 'See the category file in src/data/categories.', 'closed', array['Arizona Diamondbacks', 'Atlanta Braves', 'Baltimore Orioles', 'Boston Red Sox', 'Chicago Cubs', 'Chicago White Sox', 'Cincinnati Reds', 'Cleveland Guardians', 'Colorado Rockies', 'Detroit Tigers', 'Houston Astros', 'Kansas City Royals'], '{}'::text[]),
  ('history-us-presidents', 'Name a US president', 'See the category file in src/data/categories.', 'closed', array['George Washington', 'John Adams', 'Thomas Jefferson', 'James Madison', 'James Monroe', 'John Quincy Adams', 'Andrew Jackson', 'Martin Van Buren', 'William Henry Harrison', 'John Tyler', 'James K. Polk', 'Zachary Taylor'], '{}'::text[]),
  ('gaming-pokemon-gen1', 'Name an original 151 Pokémon', 'See the category file in src/data/categories.', 'closed', array['Bulbasaur', 'Ivysaur', 'Venusaur', 'Charmander', 'Charmeleon', 'Charizard', 'Squirtle', 'Wartortle', 'Blastoise', 'Caterpie', 'Metapod', 'Butterfree'], '{}'::text[]),
  ('geo-european-capitals', 'Name a European capital city', 'See the category file in src/data/categories.', 'closed', array['London', 'Paris', 'Berlin', 'Madrid', 'Rome', 'Lisbon', 'Dublin', 'Amsterdam', 'Brussels', 'Luxembourg', 'Bern', 'Vienna'], '{}'::text[])
  on conflict (id) do update set prompt = excluded.prompt, criteria = excluded.criteria, mode = excluded.mode, examples = excluded.examples, counterexamples = excluded.counterexamples, updated_at = now();
insert into public.daily_questions (day, question_ids) values
  (16, array['wd-country-z', 'sp-jump', 'hob-handmade', 'ent-movie-color']),
  (17, array['obj-cold', 'food-green', 'home-bedside', 'ent-char-royal']),
  (18, array['ani-australia', 'nat-tree', 'geo-euro', 'food-hoticed']),
  (19, array['ppl-body', 'game-cards', 'tech-nowheels', 'ani-stripes']),
  (20, array['film-disney-animated', 'mus-wind', 'food-underground', 'ani-metamorph']),
  (21, array['ani-bug', 'food-pasta', 'sp-helmet', 'geo-landlocked']),
  (22, array['wd-prof-ist', 'food-red', 'geo-river', 'ani-freshwater']),
  (23, array['food-dessert', 'geo-us-states', 'nat-flower', 'sci-conductor']),
  (24, array['geo-equator', 'food-fruit', 'ani-africa', 'tech-electricveh']),
  (25, array['food-vegetable', 'tech-cmachine', 'ani-venom', 'sports-nfl-teams']),
  (26, array['ani-pet', 'geo-europe', 'sp-weight', 'food-hot-drink']),
  (27, array['ani-bird', 'wd-country-5', 'mus-strings', 'food-shell']),
  (28, array['sci-insulation', 'ani-sea', 'nat-fruit-trees', 'geo-metro']),
  (29, array['game-dice', 'food-bread', 'ani-horns', 'film-pixar']),
  (30, array['nat-weather', 'food-yellow', 'geo-european-capitals', 'wd-x-and-e']),
  (31, array['food-frozen-dessert', 'geo-asia', 'sp-target', 'wd-ology']),
  (32, array['geo-capital-m', 'ani-spots', 'sports-nba-teams', 'sp-team6']),
  (33, array['sp-water', 'wd-double', 'food-topping', 'geo-flag-cross']),
  (34, array['history-us-presidents', 'sp-net', 'gaming-pokemon-gen1', 'ani-webbed']),
  (35, array['sp-stick', 'geo-med', 'geo-island', 'wd-wear-s']),
  (36, array['geo-africa', 'sp-race', 'wd-vowels2', 'ani-farm']),
  (37, array['hob-handmade', 'geo-left', 'ani-burrow', 'sports-mlb-teams']),
  (38, array['food-green', 'nat-tree', 'geo-olympics', 'wd-animal-e']),
  (39, array['game-cards', 'geo-capital-b', 'food-hoticed', 'wd-animal-4']),
  (40, array['geo-pacific', 'tech-nowheels', 'ani-australia', 'food-underground']),
  (41, array['sp-jump', 'mus-wind', 'ani-shell', 'geo-flag-green']),
  (42, array['sp-helmet', 'food-pasta', 'geo-flag-stars', 'ani-desert']),
  (43, array['nat-flower', 'geo-atlantic', 'food-red', 'ani-metamorph']),
  (44, array['wd-country-no-a', 'food-dessert', 'ani-bug', 'sp-ice']),
  (45, array['food-fruit', 'wd-animal-5', 'sci-conductor', 'geo-euro']),
  (46, array['ppl-body', 'ani-africa', 'film-disney-animated', 'wd-fruit-p']),
  (47, array['tech-electricveh', 'geo-river', 'wd-body-s', 'ani-freshwater']),
  (48, array['geo-us-states', 'mus-strings', 'food-hot-drink', 'sci-insulation']),
  (49, array['food-vegetable', 'ani-pet', 'sp-weight', 'geo-landlocked']),
  (50, array['ani-bird', 'food-shell', 'sports-nfl-teams', 'wd-sport-b']),
  (51, array['geo-europe', 'geo-equator', 'ani-venom', 'food-yellow']),
  (52, array['geo-metro', 'ani-sea', 'wd-prof-d', 'nat-fruit-trees']),
  (53, array['game-dice', 'food-bread', 'ani-horns', 'film-pixar']),
  (54, array['sp-water', 'food-frozen-dessert', 'geo-european-capitals', 'wd-ology']),
  (55, array['food-topping', 'geo-flag-cross', 'wd-prof-ist', 'sp-target']),
  (56, array['geo-asia', 'wd-double', 'ani-stripes', 'history-us-presidents']),
  (57, array['hob-handmade', 'sports-nba-teams', 'tech-cmachine', 'geo-capital-m']),
  (58, array['food-green', 'nat-tree', 'geo-med', 'wd-x-and-e']),
  (59, array['nat-weather', 'geo-island', 'food-hoticed', 'game-cards']),
  (60, array['gaming-pokemon-gen1', 'tech-nowheels', 'ani-australia', 'sp-team6']),
  (61, array['food-underground', 'mus-wind', 'ani-spots', 'geo-left']),
  (62, array['wd-wear-s', 'food-pasta', 'geo-olympics', 'sp-stick']),
  (63, array['nat-flower', 'geo-africa', 'ani-webbed', 'food-red']),
  (64, array['sports-mlb-teams', 'food-dessert', 'wd-vowels2', 'ani-metamorph']),
  (65, array['ani-bug', 'food-fruit', 'geo-pacific', 'geo-capital-b']),
  (66, array['ppl-body', 'sp-net', 'geo-flag-green', 'ani-burrow']),
  (67, array['sp-race', 'ani-africa', 'tech-electricveh', 'film-disney-animated']),
  (68, array['sci-conductor', 'mus-strings', 'food-hot-drink', 'geo-river']),
  (69, array['food-vegetable', 'sp-jump', 'ani-pet', 'wd-country-z']),
  (70, array['ani-bird', 'food-shell', 'geo-atlantic', 'sp-weight']),
  (71, array['ani-freshwater', 'geo-flag-stars', 'food-yellow', 'sci-insulation']),
  (72, array['geo-us-states', 'ani-shell', 'sp-helmet', 'nat-fruit-trees']),
  (73, array['game-dice', 'ani-venom', 'food-bread', 'geo-euro']),
  (74, array['ani-sea', 'sp-water', 'wd-country-5', 'food-frozen-dessert']),
  (75, array['food-topping', 'geo-metro', 'ani-horns', 'wd-ology']),
  (76, array['geo-landlocked', 'ani-farm', 'film-pixar', 'sp-target']),
  (77, array['hob-handmade', 'wd-prof-ist', 'ani-stripes', 'sports-nfl-teams']),
  (78, array['food-green', 'geo-europe', 'geo-equator', 'nat-tree']),
  (79, array['food-hoticed', 'geo-european-capitals', 'game-cards', 'ani-desert']),
  (80, array['geo-flag-cross', 'wd-animal-e', 'tech-nowheels', 'sp-team6']),
  (81, array['mus-wind', 'ani-australia', 'food-underground', 'history-us-presidents']),
  (82, array['food-pasta', 'wd-x-and-e', 'sports-nba-teams', 'ani-spots']),
  (83, array['nat-flower', 'geo-asia', 'food-red', 'tech-cmachine']),
  (84, array['geo-capital-m', 'wd-double', 'food-dessert', 'ani-metamorph']),
  (85, array['ani-bug', 'sp-stick', 'geo-island', 'geo-med']),
  (86, array['nat-weather', 'food-fruit', 'gaming-pokemon-gen1', 'wd-animal-4']),
  (87, array['ppl-body', 'geo-left', 'ani-africa', 'tech-electricveh']),
  (88, array['geo-africa', 'mus-strings', 'food-hot-drink', 'ani-burrow']),
  (89, array['food-vegetable', 'ani-pet', 'sci-conductor', 'sports-mlb-teams']),
  (90, array['sp-jump', 'food-shell', 'geo-olympics', 'geo-capital-b']),
  (91, array['ani-bird', 'wd-country-no-a', 'food-yellow', 'sp-ice']),
  (92, array['geo-pacific', 'wd-animal-5', 'nat-fruit-trees', 'sp-weight']),
  (93, array['food-bread', 'game-dice', 'ani-freshwater', 'geo-flag-green']),
  (94, array['ani-webbed', 'food-frozen-dessert', 'film-disney-animated', 'wd-wear-s']),
  (95, array['wd-vowels2', 'geo-river', 'ani-venom', 'sci-insulation']),
  (96, array['geo-euro', 'sp-net', 'ani-horns', 'wd-ology']),
  (97, array['sp-race', 'hob-handmade', 'ani-farm', 'geo-atlantic']),
  (98, array['geo-us-states', 'ani-sea', 'geo-flag-stars', 'nat-tree']),
  (99, array['food-topping', 'geo-europe', 'ani-stripes', 'game-cards']),
  (100, array['geo-metro', 'food-green', 'sp-water', 'wd-body-s']),
  (101, array['ani-australia', 'mus-wind', 'tech-nowheels', 'film-pixar']),
  (102, array['sp-helmet', 'food-hoticed', 'geo-landlocked', 'ani-shell']),
  (103, array['nat-flower', 'sports-nfl-teams', 'food-pasta', 'ani-desert']),
  (104, array['geo-equator', 'food-underground', 'sp-target', 'geo-european-capitals']),
  (105, array['ani-bug', 'food-red', 'sp-team6', 'wd-country-z']),
  (106, array['food-fruit', 'history-us-presidents', 'geo-flag-cross', 'wd-prof-ist']),
  (107, array['ppl-body', 'geo-capital-m', 'food-dessert', 'ani-metamorph']),
  (108, array['sports-nba-teams', 'nat-weather', 'mus-strings', 'food-hot-drink']),
  (109, array['food-vegetable', 'ani-africa', 'tech-electricveh', 'geo-asia']),
  (110, array['ani-pet', 'sp-stick', 'geo-left', 'sci-conductor']),
  (111, array['ani-bird', 'wd-country-5', 'sp-jump', 'food-yellow']),
  (112, array['geo-med', 'gaming-pokemon-gen1', 'nat-fruit-trees', 'wd-animal-e']),
  (113, array['wd-double', 'food-bread', 'ani-spots', 'geo-island']),
  (114, array['sports-mlb-teams', 'ani-freshwater', 'geo-capital-b', 'food-shell']),
  (115, array['food-frozen-dessert', 'geo-olympics', 'geo-africa', 'ani-venom']),
  (116, array['sp-weight', 'ani-horns', 'wd-x-and-e', 'tech-cmachine']),
  (117, array['hob-handmade', 'wd-animal-4', 'geo-pacific', 'game-dice']),
  (118, array['nat-tree', 'wd-animal-5', 'geo-flag-green', 'sci-insulation']),
  (119, array['food-topping', 'geo-river', 'wd-vowels2', 'ani-burrow']),
  (120, array['film-disney-animated', 'food-green', 'sp-net', 'wd-ology']),
  (121, array['tech-nowheels', 'ani-australia', 'mus-wind', 'geo-euro']),
  (122, array['food-hoticed', 'wd-wear-s', 'geo-atlantic', 'ani-webbed']),
  (123, array['ani-farm', 'geo-europe', 'nat-flower', 'game-cards']),
  (124, array['geo-us-states', 'ani-sea', 'food-pasta', 'wd-sport-b']),
  (125, array['ani-bug', 'food-underground', 'sp-ice', 'geo-flag-stars']),
  (126, array['food-red', 'geo-metro', 'film-pixar', 'ani-stripes']),
  (127, array['sp-race', 'sports-nfl-teams', 'food-fruit', 'ani-shell']),
  (128, array['geo-landlocked', 'food-dessert', 'mus-strings', 'ani-metamorph']),
  (129, array['nat-weather', 'ani-africa', 'tech-electricveh', 'wd-country-no-a']),
  (130, array['ani-pet', 'sp-helmet', 'geo-equator', 'food-hot-drink']),
  (131, array['ani-bird', 'geo-european-capitals', 'food-vegetable', 'sci-conductor']),
  (132, array['history-us-presidents', 'ppl-body', 'geo-capital-m', 'ani-desert']),
  (133, array['sp-water', 'wd-prof-ist', 'food-yellow', 'geo-flag-cross']),
  (134, array['geo-med', 'food-bread', 'sports-nba-teams', 'sp-team6']),
  (135, array['nat-fruit-trees', 'geo-asia', 'ani-venom', 'geo-left']),
  (136, array['gaming-pokemon-gen1', 'sp-target', 'food-shell', 'ani-spots']),
  (137, array['game-dice', 'food-frozen-dessert', 'ani-freshwater', 'geo-island']),
  (138, array['sp-jump', 'hob-handmade', 'wd-country-z', 'ani-horns']),
  (139, array['food-topping', 'geo-capital-b', 'sp-stick', 'geo-olympics']),
  (140, array['sports-mlb-teams', 'food-green', 'nat-tree', 'sci-insulation']),
  (141, array['wd-double', 'tech-cmachine', 'mus-wind', 'geo-flag-green']),
  (142, array['tech-nowheels', 'ani-australia', 'geo-africa', 'food-hoticed']),
  (143, array['game-cards', 'geo-river', 'wd-x-and-e', 'ani-burrow']),
  (144, array['sp-weight', 'ani-farm', 'nat-flower', 'wd-animal-e']),
  (145, array['wd-vowels2', 'food-pasta', 'ani-webbed', 'geo-pacific']),
  (146, array['ani-bug', 'food-red', 'film-disney-animated', 'wd-ology']),
  (147, array['food-fruit', 'geo-euro', 'ani-stripes', 'sp-net']),
  (148, array['geo-europe', 'mus-strings', 'food-underground', 'ani-metamorph']),
  (149, array['food-dessert', 'ani-sea', 'tech-electricveh', 'geo-us-states']),
  (150, array['nat-weather', 'food-hot-drink', 'geo-atlantic', 'ani-africa']),
  (151, array['ani-bird', 'wd-country-5', 'food-vegetable', 'geo-flag-stars']),
  (152, array['sports-nfl-teams', 'ani-pet', 'ppl-body', 'sp-ice']),
  (153, array['wd-animal-4', 'food-yellow', 'sci-conductor', 'film-pixar']),
  (154, array['wd-animal-5', 'geo-equator', 'geo-metro', 'food-bread']),
  (155, array['nat-fruit-trees', 'geo-landlocked', 'wd-prof-d', 'ani-venom']),
  (156, array['geo-flag-cross', 'food-shell', 'history-us-presidents', 'wd-wear-s']),
  (157, array['game-dice', 'sp-helmet', 'food-frozen-dessert', 'geo-european-capitals']),
  (158, array['sp-race', 'hob-handmade', 'gaming-pokemon-gen1', 'ani-shell']),
  (159, array['food-topping', 'geo-capital-m', 'sports-nba-teams', 'ani-desert']),
  (160, array['geo-asia', 'food-green', 'nat-tree', 'sci-insulation']),
  (161, array['mus-wind', 'ani-spots', 'sp-team6', 'wd-country-no-a']),
  (162, array['tech-nowheels', 'food-hoticed', 'geo-med', 'geo-left']),
  (163, array['sp-water', 'geo-island', 'tech-cmachine', 'ani-horns']),
  (164, array['geo-capital-b', 'game-cards', 'ani-freshwater', 'wd-prof-ist']),
  (165, array['sp-target', 'ani-australia', 'nat-flower', 'geo-flag-green']),
  (166, array['sp-jump', 'ani-bug', 'geo-olympics', 'food-red']),
  (167, array['ani-farm', 'sports-mlb-teams', 'sp-stick', 'food-pasta']),
  (168, array['geo-africa', 'food-fruit', 'mus-strings', 'ani-metamorph']),
  (169, array['ani-sea', 'food-underground', 'tech-electricveh', 'wd-country-z']),
  (170, array['food-dessert', 'ani-africa', 'geo-river', 'wd-body-s']),
  (171, array['food-vegetable', 'film-disney-animated', 'ani-bird', 'sp-weight']),
  (172, array['geo-euro', 'wd-double', 'food-hot-drink', 'ani-webbed']),
  (173, array['ani-pet', 'food-yellow', 'sci-conductor', 'geo-pacific']),
  (174, array['food-bread', 'sp-net', 'geo-us-states', 'wd-ology']),
  (175, array['wd-x-and-e', 'geo-europe', 'nat-fruit-trees', 'ani-burrow']),
  (176, array['geo-flag-stars', 'ani-stripes', 'food-shell', 'film-pixar']),
  (177, array['nat-weather', 'ani-venom', 'food-frozen-dessert', 'geo-metro']),
  (178, array['ppl-body', 'hob-handmade', 'geo-atlantic', 'game-dice']),
  (179, array['food-topping', 'sports-nfl-teams', 'geo-equator', 'sp-helmet']),
  (180, array['wd-country-5', 'sp-race', 'food-green', 'nat-tree']),
  (181, array['wd-vowels2', 'mus-wind', 'sci-insulation', 'gaming-pokemon-gen1']),
  (182, array['tech-nowheels', 'food-hoticed', 'geo-flag-cross', 'geo-capital-m']),
  (183, array['ani-shell', 'history-us-presidents', 'wd-wear-s', 'sp-team6']),
  (184, array['geo-landlocked', 'wd-prof-ist', 'game-cards', 'ani-desert']),
  (185, array['sp-water', 'ani-australia', 'nat-flower', 'geo-european-capitals']),
  (186, array['sp-jump', 'food-red', 'sports-nba-teams', 'ani-spots']),
  (187, array['ani-bug', 'geo-asia', 'food-pasta', 'tech-cmachine']),
  (188, array['geo-left', 'food-fruit', 'mus-strings', 'ani-horns']),
  (189, array['tech-electricveh', 'food-underground', 'ani-metamorph', 'wd-country-no-a']),
  (190, array['food-dessert', 'wd-sport-b', 'geo-island', 'ani-africa']),
  (191, array['food-vegetable', 'geo-med', 'sp-target', 'ani-freshwater']),
  (192, array['geo-capital-b', 'ani-bird', 'food-hot-drink', 'sports-mlb-teams']),
  (193, array['ani-pet', 'food-yellow', 'sci-conductor', 'geo-flag-green']),
  (194, array['wd-animal-e', 'sp-stick', 'geo-olympics', 'food-bread']),
  (195, array['nat-fruit-trees', 'geo-africa', 'wd-animal-5', 'sp-weight']),
  (196, array['geo-euro', 'ani-sea', 'food-shell', 'wd-ology']),
  (197, array['food-frozen-dessert', 'ani-webbed', 'wd-x-and-e', 'geo-river']),
  (198, array['hob-handmade', 'ani-venom', 'film-disney-animated', 'game-dice']),
  (199, array['food-topping', 'geo-pacific', 'ani-farm', 'geo-metro']),
  (200, array['geo-us-states', 'food-green', 'sp-ice', 'nat-tree']),
  (201, array['wd-animal-4', 'mus-wind', 'sci-insulation', 'geo-europe']),
  (202, array['ppl-body', 'ani-stripes', 'geo-flag-stars', 'food-hoticed']),
  (203, array['tech-nowheels', 'film-pixar', 'sports-nfl-teams', 'ani-burrow']),
  (204, array['geo-atlantic', 'nat-weather', 'wd-double', 'game-cards']),
  (205, array['nat-flower', 'wd-fruit-p', 'sp-net', 'history-us-presidents']),
  (206, array['wd-vowels2', 'food-red', 'geo-equator', 'geo-capital-m']),
  (207, array['ani-bug', 'geo-flag-cross', 'sp-helmet', 'food-pasta']),
  (208, array['gaming-pokemon-gen1', 'food-fruit', 'mus-strings', 'ani-shell']),
  (209, array['ani-australia', 'food-underground', 'tech-electricveh', 'geo-landlocked']),
  (210, array['food-dessert', 'sp-race', 'geo-european-capitals', 'ani-metamorph']),
  (211, array['food-vegetable', 'wd-country-z', 'sp-jump', 'ani-freshwater']),
  (212, array['sports-nba-teams', 'tech-cmachine', 'food-hot-drink', 'ani-africa']),
  (213, array['food-yellow', 'wd-prof-d', 'ani-horns', 'geo-left']),
  (214, array['ani-bird', 'food-bread', 'geo-asia', 'sci-conductor']),
  (215, array['ani-pet', 'geo-island', 'nat-fruit-trees', 'sp-weight']),
  (216, array['geo-olympics', 'ani-sea', 'food-shell', 'wd-wear-s']),
  (217, array['sp-water', 'geo-capital-b', 'food-frozen-dessert', 'geo-med']),
  (218, array['hob-handmade', 'ani-venom', 'sports-mlb-teams', 'game-dice']),
  (219, array['food-topping', 'geo-flag-green', 'wd-prof-ist', 'ani-spots']),
  (220, array['geo-africa', 'food-green', 'nat-tree', 'wd-ology']),
  (221, array['mus-wind', 'sci-insulation', 'sp-team6', 'geo-euro']),
  (222, array['ppl-body', 'food-hoticed', 'geo-us-states', 'ani-desert']),
  (223, array['ani-farm', 'film-disney-animated', 'tech-nowheels', 'geo-river']),
  (224, array['geo-pacific', 'game-cards', 'sp-target', 'ani-stripes']),
  (225, array['sp-stick', 'nat-flower', 'ani-webbed', 'wd-country-5']),
  (226, array['geo-europe', 'food-red', 'geo-metro', 'wd-body-s']),
  (227, array['sp-net', 'geo-flag-stars', 'wd-x-and-e', 'ani-burrow']),
  (228, array['history-us-presidents', 'nat-weather', 'ani-bug', 'food-pasta']),
  (229, array['food-fruit', 'ani-australia', 'tech-electricveh', 'film-pixar']),
  (230, array['ani-shell', 'mus-strings', 'sports-nfl-teams', 'food-underground']),
  (231, array['wd-double', 'geo-atlantic', 'food-dessert', 'ani-metamorph']),
  (232, array['geo-capital-m', 'food-vegetable', 'ani-africa', 'sp-ice']),
  (233, array['tech-cmachine', 'food-hot-drink', 'ani-freshwater', 'gaming-pokemon-gen1']),
  (234, array['ani-bird', 'geo-equator', 'geo-flag-cross', 'food-yellow']),
  (235, array['nat-fruit-trees', 'geo-left', 'ani-horns', 'sci-conductor']),
  (236, array['wd-country-no-a', 'ani-pet', 'sp-helmet', 'food-shell']),
  (237, array['food-bread', 'wd-animal-e', 'sp-weight', 'geo-european-capitals']),
  (238, array['hob-handmade', 'food-frozen-dessert', 'sports-nba-teams', 'ani-venom']),
  (239, array['ani-sea', 'geo-landlocked', 'wd-vowels2', 'game-dice']),
  (240, array['geo-asia', 'food-green', 'nat-tree', 'wd-ology']),
  (241, array['sp-race', 'ani-spots', 'mus-wind', 'geo-island']),
  (242, array['ppl-body', 'food-topping', 'geo-olympics', 'geo-capital-b']),
  (243, array['tech-nowheels', 'sports-mlb-teams', 'food-hoticed', 'sci-insulation']),
  (244, array['geo-flag-green', 'ani-farm', 'sp-jump', 'wd-wear-s']),
  (245, array['game-cards', 'nat-flower', 'wd-animal-5', 'geo-med']),
  (246, array['food-red', 'geo-river', 'geo-africa', 'ani-desert']),
  (247, array['sp-water', 'geo-us-states', 'ani-stripes', 'wd-prof-ist']),
  (248, array['film-disney-animated', 'ani-bug', 'food-pasta', 'wd-sport-b']),
  (249, array['food-fruit', 'tech-electricveh', 'ani-australia', 'geo-euro']),
  (250, array['mus-strings', 'food-underground', 'geo-pacific', 'ani-webbed']),
  (251, array['food-dessert', 'geo-europe', 'ani-metamorph', 'sp-team6']),
  (252, array['geo-flag-stars', 'food-vegetable', 'nat-weather', 'wd-animal-4']),
  (253, array['tech-cmachine', 'ani-africa', 'food-hot-drink', 'film-pixar']),
  (254, array['food-yellow', 'history-us-presidents', 'geo-metro', 'ani-burrow']),
  (255, array['ani-bird', 'geo-capital-m', 'nat-fruit-trees', 'wd-prof-d']),
  (256, array['geo-atlantic', 'ani-horns', 'sp-target', 'sci-conductor']),
  (257, array['ani-pet', 'food-bread', 'sp-weight', 'gaming-pokemon-gen1']),
  (258, array['hob-handmade', 'ani-venom', 'sports-nfl-teams', 'food-frozen-dessert']),
  (259, array['ani-freshwater', 'geo-flag-cross', 'geo-equator', 'food-shell']),
  (260, array['wd-country-z', 'food-green', 'nat-tree', 'geo-left']),
  (261, array['mus-wind', 'sp-stick', 'ani-shell', 'geo-european-capitals']),
  (262, array['food-topping', 'geo-landlocked', 'game-dice', 'wd-x-and-e']),
  (263, array['tech-nowheels', 'geo-asia', 'ani-spots', 'food-hoticed']),
  (264, array['sports-nba-teams', 'ani-sea', 'sp-net', 'sci-insulation']),
  (265, array['wd-double', 'nat-flower', 'game-cards', 'geo-olympics']),
  (266, array['ppl-body', 'ani-farm', 'geo-island', 'food-red']),
  (267, array['ani-stripes', 'geo-flag-green', 'sp-helmet', 'wd-ology']),
  (268, array['geo-capital-b', 'ani-bug', 'wd-vowels2', 'food-pasta']),
  (269, array['food-fruit', 'tech-electricveh', 'ani-desert', 'sports-mlb-teams']),
  (270, array['ani-australia', 'food-underground', 'geo-river', 'mus-strings']),
  (271, array['food-dessert', 'geo-med', 'geo-us-states', 'wd-animal-e']),
  (272, array['geo-africa', 'food-vegetable', 'sp-ice', 'wd-wear-s']),
  (273, array['sp-jump', 'food-hot-drink', 'ani-metamorph', 'film-disney-animated']),
  (274, array['tech-cmachine', 'food-yellow', 'geo-euro', 'ani-africa']),
  (275, array['nat-weather', 'geo-flag-stars', 'ani-bird', 'nat-fruit-trees']),
  (276, array['geo-pacific', 'sp-race', 'ani-horns', 'sci-conductor']),
  (277, array['sp-water', 'ani-pet', 'food-bread', 'wd-country-5']),
  (278, array['food-frozen-dessert', 'ani-venom', 'geo-europe', 'sp-weight']),
  (279, array['hob-handmade', 'history-us-presidents', 'geo-metro', 'ani-burrow']),
  (280, array['film-pixar', 'wd-body-s', 'food-shell', 'nat-tree']),
  (281, array['food-green', 'ani-webbed', 'geo-capital-m', 'geo-atlantic']),
  (282, array['food-topping', 'game-dice', 'gaming-pokemon-gen1', 'wd-prof-ist']),
  (283, array['food-hoticed', 'sports-nfl-teams', 'mus-wind', 'sp-team6']),
  (284, array['geo-equator', 'tech-nowheels', 'geo-left', 'ani-freshwater']),
  (285, array['nat-flower', 'wd-animal-5', 'sci-insulation', 'geo-european-capitals']),
  (286, array['sp-target', 'ani-shell', 'geo-landlocked', 'food-red']),
  (287, array['wd-animal-4', 'geo-flag-cross', 'game-cards', 'sp-stick']),
  (288, array['sports-nba-teams', 'ani-farm', 'wd-x-and-e', 'sp-helmet']),
  (289, array['food-pasta', 'tech-electricveh', 'ani-spots', 'geo-asia']),
  (290, array['ani-sea', 'geo-capital-b', 'geo-olympics', 'mus-strings']),
  (291, array['ppl-body', 'geo-island', 'ani-bug', 'food-dessert']),
  (292, array['geo-flag-green', 'food-fruit', 'ani-australia', 'sp-net']),
  (293, array['sp-jump', 'food-underground', 'ani-metamorph', 'wd-country-no-a']),
  (294, array['wd-double', 'food-vegetable', 'sports-mlb-teams', 'ani-stripes']),
  (295, array['ani-bird', 'geo-river', 'food-yellow', 'wd-ology']),
  (296, array['geo-med', 'wd-vowels2', 'ani-africa', 'food-hot-drink']),
  (297, array['wd-wear-s', 'nat-fruit-trees', 'ani-desert', 'geo-africa']),
  (298, array['ani-horns', 'food-frozen-dessert', 'film-disney-animated', 'sp-weight']),
  (299, array['ani-pet', 'geo-us-states', 'tech-cmachine', 'food-bread']),
  (300, array['geo-flag-stars', 'food-shell', 'ani-venom', 'sci-conductor']),
  (301, array['nat-weather', 'hob-handmade', 'geo-euro', 'geo-pacific']),
  (302, array['food-green', 'sp-water', 'wd-country-z', 'nat-tree']),
  (303, array['game-dice', 'geo-europe', 'food-hoticed', 'wd-animal-e']),
  (304, array['film-pixar', 'food-topping', 'geo-metro', 'ani-burrow']),
  (305, array['tech-nowheels', 'mus-wind', 'ani-webbed', 'gaming-pokemon-gen1']),
  (306, array['sp-race', 'wd-prof-ist', 'history-us-presidents', 'sci-insulation']),
  (307, array['food-red', 'geo-capital-m', 'game-cards', 'nat-flower']),
  (308, array['geo-atlantic', 'ani-farm', 'wd-x-and-e', 'sp-team6']),
  (309, array['ani-freshwater', 'food-pasta', 'wd-sport-b', 'sports-nfl-teams']),
  (310, array['mus-strings', 'geo-equator', 'geo-left', 'tech-electricveh']),
  (311, array['food-dessert', 'geo-european-capitals', 'ani-shell', 'sp-stick']),
  (312, array['geo-flag-cross', 'food-fruit', 'ani-bug', 'geo-olympics']),
  (313, array['sp-target', 'ani-spots', 'food-underground', 'geo-landlocked']),
  (314, array['ani-sea', 'food-vegetable', 'wd-country-5', 'sports-nba-teams']),
  (315, array['food-yellow', 'geo-capital-b', 'wd-animal-5', 'geo-asia']),
  (316, array['geo-island', 'ppl-body', 'food-hot-drink', 'wd-prof-d']),
  (317, array['geo-flag-green', 'nat-fruit-trees', 'sp-net', 'ani-australia']),
  (318, array['geo-river', 'sp-helmet', 'ani-metamorph', 'food-frozen-dessert']),
  (319, array['ani-bird', 'sports-mlb-teams', 'food-bread', 'tech-cmachine']),
  (320, array['geo-med', 'sp-jump', 'food-shell', 'ani-africa']),
  (321, array['hob-handmade', 'ani-horns', 'sci-conductor', 'wd-country-no-a']),
  (322, array['food-green', 'ani-stripes', 'film-disney-animated', 'nat-tree']),
  (323, array['ani-pet', 'geo-africa', 'food-hoticed', 'game-dice']),
  (324, array['geo-us-states', 'food-topping', 'ani-venom', 'wd-ology']),
  (325, array['sp-ice', 'tech-nowheels', 'mus-wind', 'geo-pacific']),
  (326, array['sp-water', 'wd-animal-4', 'geo-flag-stars', 'sci-insulation']),
  (327, array['nat-weather', 'geo-euro', 'food-red', 'nat-flower']),
  (328, array['geo-europe', 'wd-vowels2', 'game-cards', 'ani-desert']),
  (329, array['wd-double', 'ani-farm', 'food-pasta', 'history-us-presidents']),
  (330, array['mus-strings', 'tech-electricveh', 'film-pixar', 'ani-webbed']),
  (331, array['food-dessert', 'sp-weight', 'gaming-pokemon-gen1', 'wd-wear-s']),
  (332, array['geo-metro', 'ani-bug', 'food-fruit', 'geo-atlantic']),
  (333, array['wd-prof-ist', 'food-underground', 'ani-burrow', 'geo-capital-m']),
  (334, array['food-vegetable', 'ani-spots', 'geo-left', 'geo-european-capitals']),
  (335, array['wd-animal-e', 'sports-nfl-teams', 'geo-olympics', 'food-yellow']),
  (336, array['geo-equator', 'ppl-body', 'sp-race', 'food-hot-drink']),
  (337, array['nat-fruit-trees', 'geo-asia', 'sp-team6', 'geo-flag-cross']),
  (338, array['food-frozen-dessert', 'wd-body-s', 'geo-island', 'ani-freshwater']),
  (339, array['ani-bird', 'geo-capital-b', 'geo-landlocked', 'food-bread']),
  (340, array['sports-nba-teams', 'food-shell', 'sp-stick', 'ani-metamorph']),
  (341, array['hob-handmade', 'wd-x-and-e', 'sp-target', 'ani-australia']),
  (342, array['food-green', 'nat-tree', 'geo-river', 'sci-conductor']),
  (343, array['ani-sea', 'geo-flag-green', 'food-hoticed', 'game-dice']),
  (344, array['film-disney-animated', 'food-topping', 'sp-jump', 'ani-shell']),
  (345, array['mus-wind', 'ani-africa', 'tech-cmachine', 'sports-mlb-teams']),
  (346, array['tech-nowheels', 'geo-med', 'wd-country-z', 'ani-venom']),
  (347, array['nat-flower', 'geo-africa', 'food-red', 'ani-stripes']),
  (348, array['geo-us-states', 'nat-weather', 'ani-pet', 'game-cards']),
  (349, array['ani-horns', 'geo-flag-stars', 'sp-net', 'sci-insulation']),
  (350, array['sp-helmet', 'mus-strings', 'geo-euro', 'ani-desert']),
  (351, array['sp-water', 'wd-country-5', 'tech-electricveh', 'food-pasta']),
  (352, array['geo-pacific', 'ani-bug', 'food-dessert', 'wd-sport-b']),
  (353, array['ani-farm', 'food-fruit', 'wd-ology', 'film-pixar']),
  (354, array['wd-animal-5', 'food-underground', 'history-us-presidents', 'sp-weight']),
  (355, array['wd-double', 'geo-europe', 'food-vegetable', 'ani-webbed']),
  (356, array['geo-capital-m', 'food-yellow', 'geo-european-capitals', 'ani-burrow']),
  (357, array['wd-animal-4', 'nat-fruit-trees', 'geo-olympics', 'geo-left']),
  (358, array['ani-spots', 'wd-wear-s', 'geo-metro', 'food-frozen-dessert']),
  (359, array['sp-ice', 'gaming-pokemon-gen1', 'geo-atlantic', 'food-hot-drink']),
  (360, array['geo-equator', 'ppl-body', 'geo-flag-cross', 'food-bread']),
  (361, array['hob-handmade', 'food-shell', 'ani-freshwater', 'sports-nfl-teams']),
  (362, array['food-green', 'nat-tree', 'geo-asia', 'ani-metamorph']),
  (363, array['ani-bird', 'wd-country-no-a', 'food-hoticed', 'sp-team6']),
  (364, array['geo-landlocked', 'wd-vowels2', 'sp-race', 'sci-conductor']),
  (365, array['food-topping', 'ani-australia', 'mus-wind', 'geo-island']),
  (366, array['tech-nowheels', 'ani-shell', 'sports-nba-teams', 'wd-prof-ist']),
  (367, array['food-red', 'geo-capital-b', 'nat-flower', 'ani-africa']),
  (368, array['geo-river', 'ani-sea', 'game-dice', 'sp-target']),
  (369, array['sp-stick', 'wd-x-and-e', 'ani-stripes', 'geo-flag-green']),
  (370, array['ani-pet', 'mus-strings', 'film-disney-animated', 'sci-insulation']),
  (371, array['food-pasta', 'sports-mlb-teams', 'ani-venom', 'tech-cmachine']),
  (372, array['geo-med', 'food-dessert', 'tech-electricveh', 'ani-horns']),
  (373, array['nat-weather', 'food-fruit', 'geo-africa', 'game-cards']),
  (374, array['sp-jump', 'geo-us-states', 'wd-country-z', 'food-underground']),
  (375, array['food-vegetable', 'geo-euro', 'sp-helmet', 'ani-desert']),
  (376, array['geo-flag-stars', 'ani-bug', 'food-yellow', 'sp-weight']),
  (377, array['ani-farm', 'nat-fruit-trees', 'sp-net', 'geo-pacific']),
  (378, array['sp-water', 'food-frozen-dessert', 'film-pixar', 'wd-ology']),
  (379, array['food-hot-drink', 'history-us-presidents', 'ani-spots', 'geo-european-capitals']),
  (380, array['geo-europe', 'wd-double', 'ani-webbed', 'food-bread']),
  (381, array['hob-handmade', 'geo-left', 'ani-freshwater', 'geo-olympics']),
  (382, array['food-green', 'nat-tree', 'gaming-pokemon-gen1', 'ani-metamorph']),
  (383, array['ani-bird', 'geo-capital-m', 'food-shell', 'sp-ice']),
  (384, array['geo-atlantic', 'wd-animal-e', 'food-hoticed', 'sci-conductor']),
  (385, array['ppl-body', 'ani-australia', 'mus-wind', 'geo-metro']),
  (386, array['food-topping', 'tech-nowheels', 'sports-nfl-teams', 'ani-burrow']),
  (387, array['nat-flower', 'geo-flag-cross', 'food-red', 'ani-africa']),
  (388, array['geo-equator', 'wd-animal-5', 'ani-shell', 'sp-team6']),
  (389, array['sp-race', 'game-dice', 'wd-wear-s', 'geo-asia']),
  (390, array['ani-pet', 'mus-strings', 'geo-island', 'sci-insulation']),
  (391, array['ani-sea', 'geo-landlocked', 'tech-cmachine', 'wd-prof-ist']),
  (392, array['sports-nba-teams', 'tech-electricveh', 'food-pasta', 'ani-stripes']),
  (393, array['nat-weather', 'ani-venom', 'game-cards', 'film-disney-animated']),
  (394, array['food-dessert', 'sp-target', 'geo-flag-green', 'ani-horns']),
  (395, array['food-fruit', 'geo-capital-b', 'wd-animal-4', 'geo-africa']),
  (396, array['geo-med', 'ani-bug', 'food-vegetable', 'geo-euro']),
  (397, array['wd-vowels2', 'ani-farm', 'food-underground', 'sports-mlb-teams']),
  (398, array['food-yellow', 'sp-stick', 'geo-river', 'wd-ology']),
  (399, array['food-hot-drink', 'geo-us-states', 'wd-x-and-e', 'sp-weight']),
  (400, array['geo-flag-stars', 'sp-jump', 'nat-fruit-trees', 'ani-desert']),
  (401, array['ani-spots', 'film-pixar', 'food-bread', 'geo-pacific']),
  (402, array['hob-handmade', 'food-frozen-dessert', 'geo-left', 'ani-webbed']),
  (403, array['food-green', 'geo-europe', 'sp-net', 'ani-metamorph']),
  (404, array['wd-country-5', 'ani-bird', 'history-us-presidents', 'food-hoticed']),
  (405, array['food-shell', 'ani-freshwater', 'nat-tree', 'geo-european-capitals']),
  (406, array['food-topping', 'gaming-pokemon-gen1', 'geo-olympics', 'mus-wind']),
  (407, array['sp-helmet', 'geo-atlantic', 'tech-nowheels', 'sci-conductor']),
  (408, array['geo-capital-m', 'ppl-body', 'food-red', 'wd-prof-d']),
  (409, array['sp-water', 'wd-fruit-p', 'ani-africa', 'geo-metro']),
  (410, array['ani-pet', 'nat-flower', 'geo-flag-cross', 'geo-asia']),
  (411, array['wd-double', 'sports-nfl-teams', 'mus-strings', 'ani-burrow']),
  (412, array['game-dice', 'tech-electricveh', 'wd-animal-e', 'geo-island']),
  (413, array['ani-venom', 'wd-wear-s', 'sp-team6', 'geo-equator']),
  (414, array['food-dessert', 'sp-race', 'ani-australia', 'film-disney-animated']),
  (415, array['ani-horns', 'food-pasta', 'sp-target', 'sci-insulation']),
  (416, array['geo-africa', 'ani-sea', 'food-fruit', 'tech-cmachine']),
  (417, array['ani-bug', 'food-vegetable', 'game-cards', 'geo-landlocked']),
  (418, array['sp-stick', 'food-underground', 'wd-country-no-a', 'geo-capital-b']),
  (419, array['wd-prof-ist', 'sports-nba-teams', 'ani-stripes', 'food-yellow']),
  (420, array['geo-river', 'sp-jump', 'nat-fruit-trees', 'wd-ology']),
  (421, array['wd-animal-5', 'food-hot-drink', 'sp-weight', 'geo-flag-green']),
  (422, array['hob-handmade', 'ani-shell', 'geo-euro', 'food-bread']),
  (423, array['wd-vowels2', 'geo-us-states', 'food-frozen-dessert', 'ani-metamorph']),
  (424, array['geo-med', 'ani-bird', 'food-green', 'sports-mlb-teams']),
  (425, array['nat-weather', 'nat-tree', 'ani-freshwater', 'geo-europe']),
  (426, array['geo-flag-stars', 'food-shell', 'film-pixar', 'sp-ice']),
  (427, array['ani-farm', 'geo-left', 'food-hoticed', 'tech-nowheels']),
  (428, array['wd-country-z', 'ppl-body', 'geo-european-capitals', 'mus-wind']),
  (429, array['food-topping', 'wd-body-s', 'ani-africa', 'geo-pacific']),
  (430, array['nat-flower', 'ani-spots', 'history-us-presidents', 'food-red']),
  (431, array['wd-animal-4', 'sci-conductor', 'sp-net', 'geo-capital-m']),
  (432, array['gaming-pokemon-gen1', 'ani-pet', 'game-dice', 'tech-electricveh']),
  (433, array['ani-webbed', 'wd-x-and-e', 'mus-strings', 'geo-metro']),
  (434, array['food-dessert', 'ani-venom', 'geo-olympics', 'geo-atlantic']),
  (435, array['sp-water', 'geo-flag-cross', 'food-pasta', 'wd-animal-e']),
  (436, array['geo-asia', 'food-fruit', 'sp-helmet', 'ani-desert']),
  (437, array['ani-bug', 'food-vegetable', 'sci-insulation', 'sports-nfl-teams']),
  (438, array['tech-cmachine', 'food-underground', 'geo-island', 'ani-horns']),
  (439, array['food-yellow', 'geo-equator', 'game-cards', 'sp-team6']),
  (440, array['wd-country-5', 'sp-race', 'nat-fruit-trees', 'ani-australia']),
  (441, array['wd-double', 'food-hot-drink', 'ani-burrow', 'film-disney-animated']),
  (442, array['hob-handmade', 'food-bread', 'geo-africa', 'sp-weight']),
  (443, array['food-frozen-dessert', 'geo-landlocked', 'wd-wear-s', 'ani-metamorph']),
  (444, array['geo-capital-b', 'ani-bird', 'food-green', 'sp-target']),
  (445, array['ani-sea', 'nat-tree', 'wd-ology', 'sports-nba-teams']),
  (446, array['geo-flag-green', 'ani-stripes', 'geo-us-states', 'food-shell']),
  (447, array['food-hoticed', 'geo-river', 'ani-shell', 'tech-nowheels']),
  (448, array['geo-euro', 'geo-europe', 'ani-farm', 'mus-wind']),
  (449, array['food-topping', 'ani-africa', 'sp-stick', 'geo-med']),
  (450, array['nat-flower', 'food-red', 'wd-country-no-a', 'ani-freshwater']),
  (451, array['sp-jump', 'sports-mlb-teams', 'wd-prof-ist', 'sci-conductor']),
  (452, array['film-pixar', 'nat-weather', 'tech-electricveh', 'wd-animal-5']),
  (453, array['ani-pet', 'ppl-body', 'game-dice', 'geo-left']),
  (454, array['ani-spots', 'mus-strings', 'geo-european-capitals', 'geo-flag-stars']),
  (455, array['food-dessert', 'geo-pacific', 'ani-venom', 'wd-sport-b']),
  (456, array['history-us-presidents', 'wd-vowels2', 'food-pasta', 'sp-ice']),
  (457, array['food-fruit', 'ani-bug', 'sci-insulation', 'geo-capital-m']),
  (458, array['food-vegetable', 'sp-net', 'gaming-pokemon-gen1', 'ani-webbed']),
  (459, array['game-cards', 'geo-metro', 'food-underground', 'tech-cmachine']),
  (460, array['geo-atlantic', 'food-yellow', 'ani-australia', 'wd-x-and-e']),
  (461, array['sp-water', 'wd-animal-4', 'food-hot-drink', 'geo-olympics']),
  (462, array['hob-handmade', 'nat-fruit-trees', 'geo-asia', 'sp-weight']),
  (463, array['food-frozen-dessert', 'geo-flag-cross', 'sp-helmet', 'ani-horns']),
  (464, array['geo-island', 'food-bread', 'sp-team6', 'ani-metamorph']),
  (465, array['food-green', 'ani-sea', 'wd-ology', 'sports-nfl-teams']),
  (466, array['ani-bird', 'food-shell', 'film-disney-animated', 'wd-prof-d']),
  (467, array['geo-africa', 'geo-equator', 'nat-tree', 'tech-nowheels']),
  (468, array['geo-landlocked', 'food-hoticed', 'geo-flag-green', 'ani-stripes']),
  (469, array['food-topping', 'mus-wind', 'sp-target', 'geo-capital-b']),
  (470, array['ani-africa', 'wd-body-s', 'sports-nba-teams', 'food-red']),
  (471, array['sp-race', 'geo-us-states', 'ani-freshwater', 'sci-conductor']),
  (472, array['geo-europe', 'ani-farm', 'tech-electricveh', 'nat-flower']),
  (473, array['ppl-body', 'geo-euro', 'wd-animal-e', 'geo-med']),
  (474, array['wd-double', 'sp-stick', 'geo-river', 'game-dice']),
  (475, array['food-dessert', 'film-pixar', 'mus-strings', 'ani-spots']),
  (476, array['geo-european-capitals', 'wd-wear-s', 'food-pasta', 'ani-desert']),
  (477, array['food-fruit', 'sp-jump', 'ani-pet', 'sports-mlb-teams']),
  (478, array['food-vegetable', 'ani-venom', 'geo-left', 'sci-insulation']),
  (479, array['game-cards', 'geo-flag-stars', 'ani-shell', 'food-underground']),
  (480, array['geo-capital-m', 'nat-weather', 'ani-bug', 'food-yellow']),
  (481, array['food-hot-drink', 'sp-net', 'history-us-presidents', 'wd-country-z']),
  (482, array['hob-handmade', 'nat-fruit-trees', 'geo-pacific', 'ani-australia']),
  (483, array['food-frozen-dessert', 'gaming-pokemon-gen1', 'wd-prof-ist', 'ani-burrow']),
  (484, array['geo-asia', 'wd-vowels2', 'food-bread', 'ani-metamorph']),
  (485, array['food-green', 'ani-horns', 'sp-weight', 'geo-metro']),
  (486, array['ani-bird', 'food-shell', 'geo-olympics', 'wd-x-and-e']),
  (487, array['nat-tree', 'geo-atlantic', 'tech-nowheels', 'wd-ology']),
  (488, array['geo-flag-cross', 'ani-sea', 'sp-water', 'food-hoticed']),
  (489, array['geo-island', 'mus-wind', 'tech-cmachine', 'sports-nfl-teams']),
  (490, array['food-topping', 'ani-africa', 'geo-africa', 'wd-sport-b']),
  (491, array['food-red', 'geo-equator', 'wd-animal-5', 'sp-helmet']),
  (492, array['film-disney-animated', 'nat-flower', 'tech-electricveh', 'sci-conductor']),
  (493, array['ppl-body', 'ani-freshwater', 'geo-landlocked', 'geo-capital-b']),
  (494, array['wd-double', 'ani-farm', 'sports-nba-teams', 'sp-team6']),
  (495, array['food-dessert', 'geo-flag-green', 'wd-animal-4', 'game-dice']),
  (496, array['geo-river', 'ani-stripes', 'food-pasta', 'mus-strings']),
  (497, array['food-fruit', 'sp-ice', 'wd-animal-e', 'geo-us-states']),
  (498, array['food-vegetable', 'ani-venom', 'geo-europe', 'sci-insulation']),
  (499, array['ani-pet', 'geo-med', 'game-cards', 'food-underground']),
  (500, array['film-pixar', 'sp-target', 'food-yellow', 'ani-webbed']),
  (501, array['food-hot-drink', 'geo-european-capitals', 'ani-desert', 'geo-euro']),
  (502, array['ani-bug', 'hob-handmade', 'wd-country-5', 'nat-fruit-trees']),
  (503, array['sp-race', 'sports-mlb-teams', 'food-frozen-dessert', 'ani-australia']),
  (504, array['geo-left', 'food-bread', 'sp-stick', 'ani-metamorph']),
  (505, array['food-green', 'wd-wear-s', 'ani-spots', 'geo-flag-stars']),
  (506, array['ani-horns', 'food-shell', 'history-us-presidents', 'sp-weight']),
  (507, array['ani-bird', 'geo-capital-m', 'tech-nowheels', 'wd-ology']),
  (508, array['geo-pacific', 'ani-sea', 'nat-weather', 'nat-tree']),
  (509, array['food-hoticed', 'tech-cmachine', 'geo-metro', 'gaming-pokemon-gen1']),
  (510, array['food-topping', 'mus-wind', 'geo-olympics', 'ani-africa']),
  (511, array['sp-jump', 'geo-asia', 'food-red', 'ani-shell']),
  (512, array['wd-country-no-a', 'sp-net', 'tech-electricveh', 'sci-conductor']),
  (513, array['nat-flower', 'wd-prof-ist', 'ani-burrow', 'sports-nfl-teams']),
  (514, array['wd-vowels2', 'sp-water', 'geo-flag-cross', 'geo-island']),
  (515, array['food-dessert', 'geo-atlantic', 'game-dice', 'wd-x-and-e']),
  (516, array['geo-equator', 'ppl-body', 'sp-helmet', 'mus-strings']),
  (517, array['ani-farm', 'wd-double', 'food-pasta', 'geo-africa']),
  (518, array['food-fruit', 'ani-freshwater', 'film-disney-animated', 'sci-insulation']),
  (519, array['food-vegetable', 'geo-capital-b', 'ani-venom', 'sp-team6']),
  (520, array['geo-landlocked', 'game-cards', 'ani-stripes', 'food-underground']),
  (521, array['geo-us-states', 'food-hot-drink', 'ani-webbed', 'geo-river']),
  (522, array['ani-pet', 'hob-handmade', 'wd-country-z', 'nat-fruit-trees']),
  (523, array['sp-target', 'sports-nba-teams', 'ani-australia', 'food-frozen-dessert']),
  (524, array['geo-flag-green', 'sp-stick', 'food-yellow', 'ani-metamorph']),
  (525, array['ani-bug', 'food-bread', 'wd-wear-s', 'geo-med']),
  (526, array['ani-horns', 'food-shell', 'geo-europe', 'sp-weight']),
  (527, array['sp-race', 'film-pixar', 'tech-nowheels', 'ani-desert']),
  (528, array['geo-european-capitals', 'food-green', 'nat-tree', 'wd-ology']),
  (529, array['ani-spots', 'food-hoticed', 'geo-euro', 'geo-left']),
  (530, array['ani-bird', 'mus-wind', 'sports-mlb-teams', 'tech-cmachine']),
  (531, array['food-topping', 'geo-flag-stars', 'nat-weather', 'ani-africa']),
  (532, array['geo-capital-m', 'ani-sea', 'sp-jump', 'sci-conductor']),
  (533, array['nat-flower', 'food-red', 'tech-electricveh', 'wd-country-5']),
  (534, array['geo-metro', 'ani-shell', 'history-us-presidents', 'sp-net']),
  (535, array['food-dessert', 'geo-pacific', 'wd-animal-5', 'game-dice']),
  (536, array['gaming-pokemon-gen1', 'sp-water', 'wd-fruit-p', 'mus-strings']),
  (537, array['ppl-body', 'food-pasta', 'wd-animal-e', 'geo-olympics']),
  (538, array['food-fruit', 'wd-prof-ist', 'sports-nfl-teams', 'ani-burrow']),
  (539, array['food-vegetable', 'geo-island', 'ani-venom', 'sci-insulation']),
  (540, array['geo-asia', 'game-cards', 'food-underground', 'ani-stripes']),
  (541, array['sp-helmet', 'food-hot-drink', 'wd-animal-4', 'geo-equator']),
  (542, array['hob-handmade', 'nat-fruit-trees', 'geo-flag-cross', 'geo-capital-b']),
  (543, array['ani-australia', 'geo-atlantic', 'wd-x-and-e', 'food-frozen-dessert']),
  (544, array['film-disney-animated', 'wd-vowels2', 'ani-farm', 'food-yellow']),
  (545, array['wd-double', 'food-bread', 'ani-metamorph', 'geo-africa']),
  (546, array['food-shell', 'ani-freshwater', 'geo-us-states', 'sp-weight']),
  (547, array['ani-webbed', 'geo-river', 'tech-nowheels', 'sp-team6']),
  (548, array['geo-landlocked', 'ani-bug', 'nat-tree', 'wd-ology']),
  (549, array['food-green', 'ani-pet', 'sports-nba-teams', 'geo-flag-green']),
  (550, array['food-hoticed', 'mus-wind', 'film-pixar', 'ani-spots']),
  (551, array['food-topping', 'geo-european-capitals', 'ani-africa', 'tech-cmachine']),
  (552, array['geo-europe', 'sp-ice', 'ani-horns', 'wd-wear-s']),
  (553, array['ani-bird', 'geo-left', 'tech-electricveh', 'geo-med']),
  (554, array['ani-sea', 'nat-flower', 'geo-euro', 'sci-conductor']),
  (555, array['nat-weather', 'geo-flag-stars', 'food-red', 'sp-stick']),
  (556, array['sports-mlb-teams', 'food-dessert', 'game-dice', 'sp-target']),
  (557, array['food-pasta', 'mus-strings', 'ani-shell', 'wd-country-no-a']),
  (558, array['sp-race', 'food-fruit', 'geo-pacific', 'wd-prof-d']),
  (559, array['food-vegetable', 'history-us-presidents', 'ani-venom', 'sci-insulation']),
  (560, array['geo-capital-m', 'food-underground', 'game-cards', 'ani-desert']),
  (561, array['sp-jump', 'ani-stripes', 'food-hot-drink', 'gaming-pokemon-gen1']),
  (562, array['ppl-body', 'nat-fruit-trees', 'geo-metro', 'sports-nfl-teams']),
  (563, array['hob-handmade', 'wd-country-z', 'food-frozen-dessert', 'sp-net']),
  (564, array['geo-olympics', 'food-yellow', 'wd-animal-5', 'geo-asia']),
  (565, array['sp-water', 'ani-australia', 'food-bread', 'geo-island']),
  (566, array['ani-freshwater', 'food-shell', 'geo-equator', 'wd-prof-ist']),
  (567, array['tech-nowheels', 'geo-flag-cross', 'geo-atlantic', 'wd-animal-e']),
  (568, array['geo-capital-b', 'ani-bug', 'nat-tree', 'film-disney-animated']),
  (569, array['food-green', 'sp-helmet', 'wd-x-and-e', 'ani-metamorph']),
  (570, array['ani-pet', 'mus-wind', 'geo-africa', 'sp-weight']),
  (571, array['food-hoticed', 'geo-us-states', 'tech-cmachine', 'ani-africa']),
  (572, array['geo-flag-green', 'food-topping', 'wd-vowels2', 'ani-burrow']),
  (573, array['ani-bird', 'tech-electricveh', 'wd-ology', 'sports-nba-teams']),
  (574, array['nat-flower', 'ani-horns', 'geo-river', 'sci-conductor']),
  (575, array['ani-farm', 'geo-landlocked', 'food-red', 'sp-team6']),
  (576, array['film-pixar', 'food-dessert', 'game-dice', 'wd-animal-4']),
  (577, array['wd-double', 'ani-spots', 'mus-strings', 'geo-europe']),
  (578, array['ani-sea', 'wd-body-s', 'geo-european-capitals', 'food-pasta']),
  (579, array['food-fruit', 'geo-euro', 'ani-venom', 'sci-insulation']),
  (580, array['geo-left', 'food-vegetable', 'ani-webbed', 'sp-target']),
  (581, array['nat-weather', 'game-cards', 'food-underground', 'sports-mlb-teams']),
  (582, array['geo-med', 'nat-fruit-trees', 'geo-flag-stars', 'wd-wear-s']),
  (583, array['hob-handmade', 'geo-capital-m', 'food-frozen-dessert', 'ani-desert']),
  (584, array['history-us-presidents', 'food-hot-drink', 'geo-metro', 'ani-stripes']),
  (585, array['ppl-body', 'sp-race', 'ani-australia', 'gaming-pokemon-gen1']),
  (586, array['ani-freshwater', 'food-yellow', 'sports-nfl-teams', 'wd-sport-b']),
  (587, array['tech-nowheels', 'geo-pacific', 'geo-olympics', 'food-shell']),
  (588, array['geo-asia', 'ani-bug', 'food-bread', 'nat-tree']),
  (589, array['sp-stick', 'geo-island', 'wd-animal-5', 'geo-equator']),
  (590, array['ani-pet', 'mus-wind', 'geo-flag-cross', 'geo-capital-b']),
  (591, array['sp-jump', 'ani-metamorph', 'wd-prof-ist', 'food-hoticed']),
  (592, array['geo-atlantic', 'food-green', 'ani-africa', 'tech-cmachine']),
  (593, array['food-topping', 'tech-electricveh', 'sp-weight', 'film-disney-animated']),
  (594, array['sp-net', 'ani-shell', 'geo-africa', 'nat-flower']),
  (595, array['sp-water', 'geo-flag-green', 'ani-bird', 'sci-conductor']),
  (596, array['wd-country-5', 'food-dessert', 'geo-us-states', 'sp-helmet']),
  (597, array['mus-strings', 'food-red', 'ani-burrow', 'sports-nba-teams']),
  (598, array['game-dice', 'wd-animal-e', 'geo-river', 'sp-team6']),
  (599, array['food-fruit', 'geo-european-capitals', 'sp-ice', 'ani-horns']),
  (600, array['geo-landlocked', 'ani-farm', 'food-pasta', 'wd-x-and-e']),
  (601, array['food-vegetable', 'ani-venom', 'sci-insulation', 'geo-europe']),
  (602, array['ani-sea', 'nat-fruit-trees', 'film-pixar', 'wd-prof-d']),
  (603, array['ani-spots', 'geo-euro', 'game-cards', 'food-frozen-dessert']),
  (604, array['geo-left', 'food-underground', 'sp-target', 'wd-ology']),
  (605, array['hob-handmade', 'ppl-body', 'food-hot-drink', 'geo-med']),
  (606, array['wd-vowels2', 'food-yellow', 'sports-mlb-teams', 'ani-australia']),
  (607, array['nat-weather', 'geo-capital-m', 'geo-flag-stars', 'tech-nowheels']),
  (608, array['history-us-presidents', 'nat-tree', 'food-bread', 'ani-stripes']),
  (609, array['sp-race', 'ani-freshwater', 'geo-olympics', 'geo-metro']),
  (610, array['ani-bug', 'geo-equator', 'gaming-pokemon-gen1', 'food-shell']),
  (611, array['mus-wind', 'wd-country-no-a', 'ani-webbed', 'food-hoticed']),
  (612, array['sports-nfl-teams', 'food-green', 'tech-cmachine', 'ani-africa']),
  (613, array['ani-pet', 'food-topping', 'tech-electricveh', 'geo-pacific']),
  (614, array['nat-flower', 'wd-animal-4', 'geo-island', 'sp-weight']),
  (615, array['wd-double', 'ani-metamorph', 'geo-asia', 'sp-stick']),
  (616, array['geo-flag-cross', 'ani-bird', 'food-dessert', 'wd-wear-s']),
  (617, array['mus-strings', 'food-red', 'sci-conductor', 'film-disney-animated']),
  (618, array['sp-jump', 'geo-atlantic', 'geo-capital-b', 'wd-animal-5']),
  (619, array['food-fruit', 'geo-us-states', 'wd-prof-ist', 'ani-desert']),
  (620, array['geo-africa', 'sp-net', 'ani-horns', 'game-dice']),
  (621, array['sp-water', 'ani-farm', 'food-pasta', 'geo-flag-green']),
  (622, array['food-vegetable', 'wd-body-s', 'sports-nba-teams', 'ani-venom']),
  (623, array['wd-animal-e', 'geo-river', 'nat-fruit-trees', 'sci-insulation']),
  (624, array['geo-european-capitals', 'game-cards', 'food-frozen-dessert', 'ani-burrow']),
  (625, array['hob-handmade', 'ani-shell', 'food-hot-drink', 'geo-euro']),
  (626, array['sp-helmet', 'food-underground', 'geo-europe', 'ani-australia']),
  (627, array['food-yellow', 'geo-landlocked', 'tech-nowheels', 'ani-spots']),
  (628, array['wd-country-z', 'food-bread', 'nat-tree', 'film-pixar']),
  (629, array['ani-sea', 'wd-ology', 'sp-team6', 'geo-left']),
  (630, array['ppl-body', 'ani-bug', 'sports-mlb-teams', 'wd-fruit-p']),
  (631, array['nat-weather', 'geo-capital-m', 'geo-flag-stars', 'mus-wind']),
  (632, array['geo-olympics', 'food-green', 'wd-x-and-e', 'ani-africa']),
  (633, array['ani-pet', 'tech-electricveh', 'food-hoticed', 'geo-med']),
  (634, array['ani-freshwater', 'food-shell', 'history-us-presidents', 'sp-weight']),
  (635, array['food-topping', 'geo-metro', 'nat-flower', 'ani-metamorph']),
  (636, array['gaming-pokemon-gen1', 'food-dessert', 'ani-stripes', 'sp-target']),
  (637, array['ani-bird', 'geo-equator', 'food-red', 'wd-country-5']),
  (638, array['wd-vowels2', 'tech-cmachine', 'geo-pacific', 'mus-strings']),
  (639, array['food-fruit', 'sports-nfl-teams', 'sp-race', 'sci-conductor']),
  (640, array['geo-flag-cross', 'wd-double', 'geo-island', 'ani-horns']),
  (641, array['ani-farm', 'sp-stick', 'wd-wear-s', 'geo-asia']),
  (642, array['food-pasta', 'sp-net', 'film-disney-animated', 'ani-desert']),
  (643, array['game-dice', 'geo-us-states', 'ani-venom', 'nat-fruit-trees']),
  (644, array['geo-capital-b', 'sp-jump', 'food-vegetable', 'wd-animal-4']),
  (645, array['hob-handmade', 'food-frozen-dessert', 'sci-insulation', 'geo-atlantic']),
  (646, array['ani-australia', 'food-hot-drink', 'sports-nba-teams', 'wd-prof-ist']),
  (647, array['ani-webbed', 'geo-flag-green', 'food-underground', 'tech-nowheels']),
  (648, array['geo-africa', 'game-cards', 'nat-tree', 'ani-burrow']),
  (649, array['sp-water', 'food-bread', 'wd-ology', 'geo-river']),
  (650, array['sp-helmet', 'food-yellow', 'film-pixar', 'ani-spots']),
  (651, array['ani-bug', 'geo-european-capitals', 'geo-euro', 'mus-wind']),
  (652, array['geo-landlocked', 'food-green', 'ani-shell', 'sp-team6']),
  (653, array['food-hoticed', 'tech-electricveh', 'ani-africa', 'geo-left']),
  (654, array['ani-pet', 'food-shell', 'wd-country-no-a', 'sp-weight']),
  (655, array['ani-sea', 'sports-mlb-teams', 'food-topping', 'nat-weather']),
  (656, array['geo-europe', 'food-dessert', 'nat-flower', 'ani-metamorph']),
  (657, array['ppl-body', 'ani-bird', 'geo-med', 'geo-capital-m']),
  (658, array['mus-strings', 'food-red', 'geo-flag-stars', 'ani-stripes']),
  (659, array['food-fruit', 'wd-country-z', 'geo-olympics', 'sp-target']),
  (660, array['geo-metro', 'wd-x-and-e', 'ani-freshwater', 'sci-conductor']),
  (661, array['sp-race', 'wd-animal-5', 'tech-cmachine', 'history-us-presidents']),
  (662, array['food-pasta', 'wd-sport-b', 'geo-pacific', 'ani-horns']),
  (663, array['wd-double', 'geo-equator', 'nat-fruit-trees', 'ani-venom']),
  (664, array['gaming-pokemon-gen1', 'food-vegetable', 'wd-animal-e', 'game-dice']),
  (665, array['hob-handmade', 'food-frozen-dessert', 'sports-nfl-teams', 'geo-flag-cross']),
  (666, array['wd-vowels2', 'sp-ice', 'geo-island', 'food-hot-drink']),
  (667, array['food-underground', 'geo-asia', 'tech-nowheels', 'ani-australia']),
  (668, array['geo-atlantic', 'nat-tree', 'sp-stick', 'sci-insulation']),
  (669, array['food-bread', 'wd-wear-s', 'sp-net', 'geo-capital-b']),
  (670, array['ani-farm', 'food-yellow', 'geo-us-states', 'game-cards']),
  (671, array['ani-bug', 'film-disney-animated', 'mus-wind', 'wd-ology']),
  (672, array['sports-nba-teams', 'sp-jump', 'wd-prof-ist', 'ani-desert']),
  (673, array['food-hoticed', 'tech-electricveh', 'ani-africa', 'geo-africa']),
  (674, array['food-shell', 'wd-animal-4', 'geo-river', 'sp-weight']),
  (675, array['food-green', 'geo-flag-green', 'sp-water', 'ani-webbed']),
  (676, array['geo-euro', 'food-dessert', 'nat-flower', 'ani-metamorph']),
  (677, array['food-topping', 'ani-spots', 'sp-team6', 'geo-landlocked']),
  (678, array['film-pixar', 'mus-strings', 'geo-left', 'ani-burrow']),
  (679, array['food-fruit', 'wd-country-5', 'ani-pet', 'geo-european-capitals']),
  (680, array['sports-mlb-teams', 'ani-shell', 'food-red', 'sp-helmet']),
  (681, array['ani-bird', 'sp-target', 'sci-conductor', 'geo-europe']),
  (682, array['nat-weather', 'ani-sea', 'geo-flag-stars', 'food-pasta']),
  (683, array['ppl-body', 'geo-med', 'ani-venom', 'nat-fruit-trees']),
  (684, array['geo-capital-m', 'food-vegetable', 'game-dice', 'wd-animal-5']),
  (685, array['hob-handmade', 'food-frozen-dessert', 'history-us-presidents', 'geo-olympics']),
  (686, array['sp-race', 'ani-stripes', 'geo-metro', 'food-hot-drink']),
  (687, array['tech-nowheels', 'geo-island', 'ani-australia', 'food-underground']),
  (688, array['geo-pacific', 'tech-cmachine', 'nat-tree', 'ani-horns']),
  (689, array['ani-freshwater', 'food-bread', 'sci-insulation', 'wd-country-no-a']),
  (690, array['game-cards', 'food-yellow', 'geo-flag-cross', 'wd-x-and-e']),
  (691, array['ani-bug', 'geo-asia', 'mus-wind', 'sp-ice']),
  (692, array['sports-nfl-teams', 'ani-farm', 'sp-stick', 'wd-ology']),
  (693, array['tech-electricveh', 'food-hoticed', 'ani-africa', 'geo-equator']),
  (694, array['wd-double', 'food-shell', 'gaming-pokemon-gen1', 'ani-desert']),
  (695, array['food-green', 'geo-capital-b', 'geo-us-states', 'wd-animal-e']),
  (696, array['geo-atlantic', 'food-dessert', 'nat-flower', 'ani-metamorph']),
  (697, array['food-topping', 'ani-webbed', 'sp-net', 'film-disney-animated']),
  (698, array['mus-strings', 'wd-wear-s', 'sports-nba-teams', 'sp-weight']),
  (699, array['food-fruit', 'geo-africa', 'ani-spots', 'geo-euro']),
  (700, array['geo-river', 'ani-pet', 'wd-prof-d', 'food-red']),
  (701, array['wd-vowels2', 'ani-bird', 'sci-conductor', 'geo-left']),
  (702, array['sp-jump', 'wd-prof-ist', 'geo-flag-green', 'ani-shell']),
  (703, array['sp-water', 'geo-landlocked', 'food-pasta', 'ani-burrow']),
  (704, array['geo-europe', 'food-vegetable', 'ani-venom', 'game-dice']),
  (705, array['hob-handmade', 'nat-weather', 'nat-fruit-trees', 'geo-european-capitals']),
  (706, array['sports-mlb-teams', 'food-frozen-dessert', 'film-pixar', 'ani-stripes']),
  (707, array['ppl-body', 'wd-country-z', 'geo-flag-stars', 'food-underground']),
  (708, array['geo-med', 'ani-sea', 'tech-nowheels', 'sp-team6']),
  (709, array['food-hot-drink', 'sp-helmet', 'ani-australia', 'geo-capital-m']),
  (710, array['nat-tree', 'food-yellow', 'geo-metro', 'sci-insulation']),
  (711, array['food-bread', 'history-us-presidents', 'mus-wind', 'tech-cmachine']),
  (712, array['wd-country-5', 'ani-horns', 'sp-target', 'game-cards']),
  (713, array['sp-race', 'tech-electricveh', 'ani-freshwater', 'geo-olympics']),
  (714, array['ani-africa', 'food-hoticed', 'geo-island', 'wd-body-s']),
  (715, array['ani-bug', 'geo-pacific', 'food-green', 'wd-ology']),
  (716, array['geo-flag-cross', 'nat-flower', 'wd-animal-4', 'food-shell']),
  (717, array['food-dessert', 'sports-nfl-teams', 'wd-animal-5', 'geo-equator']),
  (718, array['food-topping', 'sp-stick', 'geo-asia', 'ani-metamorph']),
  (719, array['food-fruit', 'geo-capital-b', 'mus-strings', 'wd-x-and-e']),
  (720, array['gaming-pokemon-gen1', 'ani-pet', 'food-red', 'sp-weight']),
  (721, array['wd-double', 'ani-bird', 'sci-conductor', 'film-disney-animated']),
  (722, array['sp-net', 'wd-prof-ist', 'geo-atlantic', 'ani-desert']),
  (723, array['ani-webbed', 'geo-africa', 'wd-wear-s', 'food-pasta']),
  (724, array['geo-us-states', 'food-vegetable', 'game-dice', 'ani-venom']),
  (725, array['hob-handmade', 'ani-farm', 'nat-fruit-trees', 'geo-euro']),
  (726, array['ani-spots', 'geo-left', 'sports-nba-teams', 'food-frozen-dessert']),
  (727, array['wd-animal-e', 'geo-river', 'food-underground', 'sp-ice']),
  (728, array['geo-flag-green', 'ani-sea', 'ppl-body', 'geo-med']),
  (729, array['tech-nowheels', 'food-hot-drink', 'ani-australia', 'geo-europe']),
  (730, array['wd-sport-b', 'food-yellow', 'film-pixar', 'nat-tree']),
  (731, array['food-bread', 'sports-mlb-teams', 'mus-wind', 'sci-insulation']),
  (732, array['geo-european-capitals', 'sp-jump', 'nat-weather', 'game-cards']),
  (733, array['sp-water', 'wd-vowels2', 'ani-shell', 'geo-landlocked']),
  (734, array['food-hoticed', 'ani-africa', 'geo-capital-m', 'tech-cmachine']),
  (735, array['ani-bug', 'geo-flag-stars', 'tech-electricveh', 'wd-ology']),
  (736, array['geo-metro', 'food-green', 'nat-flower', 'ani-burrow']),
  (737, array['food-dessert', 'history-us-presidents', 'sp-team6', 'geo-olympics']),
  (738, array['food-shell', 'ani-stripes', 'geo-island', 'sp-helmet']),
  (739, array['food-topping', 'geo-pacific', 'mus-strings', 'ani-metamorph']),
  (740, array['wd-country-no-a', 'food-fruit', 'ani-horns', 'sp-weight']),
  (741, array['sp-race', 'food-red', 'ani-freshwater', 'geo-flag-cross']),
  (742, array['ani-pet', 'sp-target', 'geo-equator', 'geo-asia']),
  (743, array['ani-bird', 'geo-capital-b', 'food-pasta', 'sp-stick']),
  (744, array['sports-nfl-teams', 'food-vegetable', 'ani-venom', 'wd-prof-d']),
  (745, array['hob-handmade', 'gaming-pokemon-gen1', 'nat-fruit-trees', 'sci-conductor']),
  (746, array['game-dice', 'wd-animal-4', 'film-disney-animated', 'food-frozen-dessert']),
  (747, array['wd-double', 'geo-africa', 'food-underground', 'ani-webbed']),
  (748, array['geo-atlantic', 'geo-us-states', 'sp-net', 'ani-desert']),
  (749, array['tech-nowheels', 'ani-australia', 'food-hot-drink', 'geo-euro']),
  (750, array['ani-farm', 'nat-tree', 'geo-left', 'food-yellow']),
  (751, array['mus-wind', 'geo-river', 'food-bread', 'sci-insulation']),
  (752, array['wd-country-z', 'ani-sea', 'ppl-body', 'sp-jump']),
  (753, array['wd-x-and-e', 'game-cards', 'ani-spots', 'sports-nba-teams']),
  (754, array['ani-africa', 'tech-cmachine', 'geo-europe', 'food-hoticed']),
  (755, array['ani-bug', 'film-pixar', 'tech-electricveh', 'wd-fruit-p']),
  (756, array['geo-med', 'food-green', 'nat-flower', 'geo-european-capitals']),
  (757, array['food-dessert', 'sp-water', 'wd-ology', 'geo-flag-green']),
  (758, array['nat-weather', 'food-shell', 'sports-mlb-teams', 'wd-animal-5']),
  (759, array['food-topping', 'geo-olympics', 'mus-strings', 'geo-island']),
  (760, array['geo-capital-m', 'food-fruit', 'wd-prof-ist', 'ani-metamorph']),
  (761, array['food-red', 'wd-wear-s', 'ani-shell', 'geo-landlocked']),
  (762, array['wd-vowels2', 'ani-freshwater', 'geo-flag-stars', 'sp-weight']),
  (763, array['ani-pet', 'geo-metro', 'ani-stripes', 'sp-team6']),
  (764, array['history-us-presidents', 'wd-body-s', 'food-pasta', 'ani-venom']),
  (765, array['ani-bird', 'hob-handmade', 'sci-conductor', 'sports-nfl-teams']),
  (766, array['food-vegetable', 'sp-ice', 'geo-pacific', 'ani-horns']),
  (767, array['geo-equator', 'geo-flag-cross', 'food-frozen-dessert', 'wd-animal-e']),
  (768, array['geo-capital-b', 'geo-asia', 'sp-helmet', 'food-underground']),
  (769, array['tech-nowheels', 'nat-fruit-trees', 'ani-burrow', 'gaming-pokemon-gen1']),
  (770, array['sp-race', 'food-yellow', 'game-dice', 'geo-left']),
  (771, array['food-hot-drink', 'film-disney-animated', 'mus-wind', 'sci-insulation']),
  (772, array['wd-country-5', 'ppl-body', 'food-bread', 'sp-target']),
  (773, array['wd-double', 'ani-australia', 'sp-stick', 'geo-atlantic']),
  (774, array['tech-cmachine', 'nat-tree', 'geo-africa', 'ani-africa']),
  (775, array['tech-electricveh', 'geo-euro', 'sp-net', 'ani-desert']),
  (776, array['geo-us-states', 'ani-farm', 'game-cards', 'food-hoticed']),
  (777, array['food-dessert', 'ani-webbed', 'nat-flower', 'geo-river']),
  (778, array['ani-bug', 'food-green', 'wd-country-no-a', 'sports-nba-teams']),
  (779, array['food-shell', 'geo-europe', 'mus-strings', 'wd-ology']),
  (780, array['geo-med', 'sp-jump', 'food-fruit', 'ani-sea']),
  (781, array['food-topping', 'sp-water', 'ani-metamorph', 'geo-european-capitals']),
  (782, array['food-red', 'wd-animal-4', 'film-pixar', 'sp-weight']),
  (783, array['wd-x-and-e', 'sports-mlb-teams', 'ani-spots', 'sp-team6']),
  (784, array['geo-flag-green', 'ani-shell', 'wd-wear-s', 'food-pasta']),
  (785, array['hob-handmade', 'ani-freshwater', 'sci-conductor', 'geo-island']),
  (786, array['food-vegetable', 'ani-pet', 'geo-olympics', 'wd-prof-ist']),
  (787, array['nat-weather', 'geo-capital-m', 'geo-metro', 'food-frozen-dessert']),
  (788, array['geo-landlocked', 'food-underground', 'sp-ice', 'ani-venom']),
  (789, array['ani-bird', 'history-us-presidents', 'tech-nowheels', 'geo-flag-stars']),
  (790, array['nat-fruit-trees', 'game-dice', 'sports-nfl-teams', 'ani-horns']),
  (791, array['sp-helmet', 'wd-country-z', 'mus-wind', 'food-yellow']),
  (792, array['gaming-pokemon-gen1', 'wd-animal-5', 'food-bread', 'sci-insulation']),
  (793, array['wd-vowels2', 'ani-australia', 'food-hot-drink', 'geo-pacific']),
  (794, array['sp-race', 'ppl-body', 'geo-capital-b', 'wd-animal-e']),
  (795, array['nat-tree', 'geo-equator', 'tech-electricveh', 'ani-africa']),
  (796, array['geo-flag-cross', 'wd-double', 'game-cards', 'sp-target']),
  (797, array['food-dessert', 'ani-stripes', 'nat-flower', 'geo-asia']),
  (798, array['food-hoticed', 'film-disney-animated', 'geo-left', 'ani-burrow']),
  (799, array['food-green', 'geo-atlantic', 'ani-bug', 'wd-ology']),
  (800, array['geo-us-states', 'food-shell', 'tech-cmachine', 'mus-strings'])
  on conflict (day) do update set question_ids = excluded.question_ids;
commit;
