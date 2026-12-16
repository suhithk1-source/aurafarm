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
