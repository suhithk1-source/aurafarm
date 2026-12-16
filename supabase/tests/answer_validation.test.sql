-- Behaviour tests for the answer-validation functions. Run after auth_stub.sql, the migrations
-- and a seed (scripts/test-sql.sh). Uses whichever harvest is open right now.
\set ON_ERROR_STOP 1
create or replace function pg_temp.check(p_name text, p_ok boolean, p_got text default null) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %: got %', p_name, p_got; end if;
  raise notice 'ok  %', p_name;
end $$;

-- Shift the schedule so day 20 (a question-bank day) opened an hour ago.
update public.daily_harvests set opens_at = opens_at + d, closes_at = closes_at + d
  from (select now() - interval '1 hour' - opens_at as d from public.daily_harvests where day = 20) s;

select day as today, question_ids[2] as q2, question_ids[3] as q3 from public.daily_questions d join public.daily_harvests h using (day)
  where now() between h.opens_at and h.closes_at \gset

-- Players cannot touch the tables or the checker's functions.
set role authenticated;
select pg_temp.check('players cannot read the answer database',
  not has_table_privilege('authenticated', 'public.answer_judgements', 'select'));
select pg_temp.check('players cannot call validator_record',
  not has_function_privilege('authenticated', 'public.validator_record(text,text,text,text,text,text,boolean,text)', 'execute'));
select pg_temp.check('players cannot call review_answer',
  not has_function_privilege('authenticated', 'public.review_answer(text,text,text,text)', 'execute'));
select pg_temp.check('nothing judged yet', (select count(*) from public.answer_judgements(:today)) = 0);
reset role;

set role service_role;
-- Context: today's question, with no decision yet.
select pg_temp.check('context for a question asked today',
  public.validator_context('00000000-0000-4000-8000-0000000000a1', :today, :'q2', 'raw:zzz') -> 'question' ->> 'id' = :'q2');
select pg_temp.check('a question not asked today is refused',
  public.validator_context('00000000-0000-4000-8000-0000000000a1', :today, 'no-such-question', 'raw:zzz') ->> 'error' = 'not_today');
select pg_temp.check('a far-off day is refused',
  public.validator_context('00000000-0000-4000-8000-0000000000a1', :today + 30, :'q2', 'raw:zzz') ->> 'error' = 'not_today');

-- A confident decision is shared; one the judge flagged is not, until an editor settles it.
select public.validator_record(:'q2', 'raw:teapot', 'Teapot', 'accept', 'Teapot', 'Fits.', false, 'test-model');
select public.validator_record(:'q2', 'raw:moonbeam', 'Moonbeam', 'accept', 'Moonbeam', 'Stretch.', true, 'test-model');
select public.validator_record(:'q3', 'raw:blorp', 'Blorp', 'reject', null, 'Not real.', false, 'test-model');
select public.validator_record(:'q2', 'raw:teapot', 'Teapot', 'reject', null, 'Second opinion.', false, 'test-model');
select pg_temp.check('first decision is kept',
  (select decision from public.answer_judgements where question_id = :'q2' and answer_key = 'raw:teapot') = 'accept');
select pg_temp.check('cached decision returned to the checker',
  public.validator_context('00000000-0000-4000-8000-0000000000a1', :today, :'q2', 'raw:teapot') -> 'judgement' ->> 'decision' = 'accept');
select pg_temp.check('flagged decision is not returned',
  public.validator_context('00000000-0000-4000-8000-0000000000a1', :today, :'q2', 'raw:moonbeam') -> 'judgement' is null);
select pg_temp.check('times seen counted',
  (select times_seen from public.answer_judgements where question_id = :'q2' and answer_key = 'raw:teapot') = 2);
select pg_temp.check('no player id stored',
  not exists (select 1 from information_schema.columns where table_name = 'answer_judgements' and column_name like '%player%'));
reset role;

set role authenticated;
select pg_temp.check('players see settled decisions only',
  (select string_agg(answer_key || '=' || decision, ',' order by answer_key) from public.answer_judgements(:today)) = 'raw:blorp=reject,raw:teapot=accept',
  (select string_agg(answer_key || '=' || decision, ',' order by answer_key) from public.answer_judgements(:today)));
select pg_temp.check('no decisions for a harvest that has not opened', (select count(*) from public.answer_judgements(:today + 5)) = 0);
reset role;

-- Review: an editor overrules the flagged decision, and it is shared.
select public.review_answer(:'q2', 'raw:moonbeam', 'reject');
select pg_temp.check('review recorded',
  (select review_status || '/' || source from public.answer_judgements where answer_key = 'raw:moonbeam') = 'overruled/review');
select pg_temp.check('review queue empty after review', (select count(*) from public.answer_review_queue) = 0);
set role authenticated;
select pg_temp.check('reviewed decision shared',
  exists (select 1 from public.answer_judgements(:today) where answer_key = 'raw:moonbeam' and decision = 'reject'));
reset role;

-- Rate limit: more than 60 checks a minute from one player.
set role service_role;
select pg_temp.check('rate limited',
  (with calls as materialized (select public.validator_context('00000000-0000-4000-8000-0000000000b2', :today, :'q2', 'raw:x' || g) ->> 'error' as e from generate_series(1, 62) g)
   select count(*) filter (where e = 'rate') from calls) = 2);
reset role;
\echo PASSED answer validation
