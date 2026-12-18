-- Behaviour tests for submit_harvest / harvest_stats. Run on a scratch database after
-- auth_stub.sql, the migration and a seed for days 1–40 (see README › Statistics).
\set ON_ERROR_STOP 1
-- Shift the schedule so day 15 opened an hour ago, whatever today's date is.
update public.daily_harvests set opens_at = opens_at + d, closes_at = closes_at + d
  from (select now() - interval '1 hour' - opens_at as d from public.daily_harvests where day = 15) s;
set role authenticated;

create temp table t_log (name text, ok boolean, got text);
create or replace function pg_temp.as_player(p text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', p, false) $$;
create or replace function pg_temp.result(p_id text, p_seasons int[], p_day int default 15, p_extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object(
    'resultId', p_id, 'harvestId', 'd' || p_day, 'day', p_day, 'harvestKey', 't' || p_day,
    'correct', p_seasons[1] + p_seasons[2] + p_seasons[3] + p_seasons[4],
    'aura', 100 * (p_seasons[1] + p_seasons[2] + p_seasons[3] + p_seasons[4]),
    'seasons', to_jsonb(p_seasons), 'completedAt', (extract(epoch from now()) * 1000)::bigint - 1000,
    'scoringVersion', 3) || p_extra
$$;
create or replace function pg_temp.expect(p_name text, p_got jsonb, p_key text, p_want text) returns void language plpgsql as $$
begin
  if p_got ->> p_key is distinct from p_want then
    raise exception 'FAIL %: % = % (want %) in %', p_name, p_key, p_got ->> p_key, p_want, p_got;
  end if;
  raise notice 'ok  %', p_name;
end $$;

-- 1. First farmer: stored, alone, no percentile.
select pg_temp.as_player('00000000-0000-4000-8000-000000000001');
select pg_temp.expect('first submit stored', public.submit_harvest(pg_temp.result('10000000-0000-4000-8000-000000000001', array[8,7,6,11])), 'status', 'stored');
select pg_temp.expect('first farmer total', public.harvest_stats('d15'), 'total', '1');
select pg_temp.expect('first farmer percentile null', public.harvest_stats('d15'), 'percentile', null);
select pg_temp.expect('first farmer mine', public.harvest_stats('d15'), 'mine', '32');

-- 2. Duplicate: same result again, and a different result for the same player/day.
select pg_temp.expect('duplicate retry', public.submit_harvest(pg_temp.result('10000000-0000-4000-8000-000000000001', array[8,7,6,11])), 'status', 'exists');
select pg_temp.expect('second result same day', public.submit_harvest(pg_temp.result('10000000-0000-4000-8000-0000000000ff', array[9,9,9,9])), 'status', 'exists');
select pg_temp.expect('still one row', public.harvest_stats('d15'), 'total', '1');

-- 3. More players: 10, 32 (tie), 45 (Chosen One, over 40), 0.
select pg_temp.as_player('00000000-0000-4000-8000-000000000002');
select pg_temp.expect('p2 stored', public.submit_harvest(pg_temp.result('10000000-0000-4000-8000-000000000002', array[4,3,2,1])), 'status', 'stored');
select pg_temp.as_player('00000000-0000-4000-8000-000000000003');
select pg_temp.expect('p3 tie stored', public.submit_harvest(pg_temp.result('10000000-0000-4000-8000-000000000003', array[11,6,7,8])), 'status', 'stored');
select pg_temp.as_player('00000000-0000-4000-8000-000000000004');
select pg_temp.expect('p4 over 40 stored', public.submit_harvest(pg_temp.result('10000000-0000-4000-8000-000000000004', array[20,10,10,5])), 'status', 'stored');
select pg_temp.as_player('00000000-0000-4000-8000-000000000005');
select pg_temp.expect('p5 zero stored', public.submit_harvest(pg_temp.result('10000000-0000-4000-8000-000000000005', array[0,0,0,0])), 'status', 'stored');

select pg_temp.as_player('00000000-0000-4000-8000-000000000001');
select pg_temp.expect('total 5', public.harvest_stats('d15'), 'total', '5');
-- Others: 10, 32, 45, 0 → below 2, equal 1, above 1 → (2 + 1/2) / 4 = 62.5%.
select pg_temp.expect('below excludes self', public.harvest_stats('d15'), 'below', '2');
select pg_temp.expect('tie counted', public.harvest_stats('d15'), 'equal', '1');
select pg_temp.expect('above', public.harvest_stats('d15'), 'above', '1');
select pg_temp.expect('percentile counts half the ties', public.harvest_stats('d15'), 'percentile', '62.50');
select pg_temp.expect('no fixed rank bins', public.harvest_stats('d15'), 'rank_counts', null);
select pg_temp.expect('open harvest is provisional', public.harvest_stats('d15'), 'final', 'false');
select pg_temp.as_player('00000000-0000-4000-8000-000000000003');
select pg_temp.expect('a tie shares the percentile', public.harvest_stats('d15'), 'percentile', '62.50');
select pg_temp.as_player('00000000-0000-4000-8000-000000000001');
select pg_temp.expect('score counts', public.harvest_stats('d15'), 'score_counts', '{"0": 1, "10": 1, "32": 2, "45": 1}');
select pg_temp.expect('mean', public.harvest_stats('d15'), 'mean', '23.8');

-- 4. Spectator (no result yet): aggregates, no personal comparison.
select pg_temp.as_player('00000000-0000-4000-8000-000000000099');
select pg_temp.expect('spectator mine null', public.harvest_stats('d15'), 'mine', null);
select pg_temp.expect('spectator total', public.harvest_stats('d15'), 'total', '5');

-- 5. Rejections.
select pg_temp.as_player('00000000-0000-4000-8000-000000000010');
select pg_temp.expect('negative season', public.submit_harvest(pg_temp.result('20000000-0000-4000-8000-000000000001', array[-1,0,0,0])), 'status', 'rejected');
select pg_temp.expect('seasons must add up', public.submit_harvest(pg_temp.result('20000000-0000-4000-8000-000000000001', array[1,1,1,1], 15, '{"correct": 5}')), 'error', 'seasons do not add up');
select pg_temp.expect('aura must match', public.submit_harvest(pg_temp.result('20000000-0000-4000-8000-000000000001', array[1,1,1,1], 15, '{"aura": 9999}')), 'error', 'aura does not match scoring');
select pg_temp.expect('old fixed-rank version refused', public.submit_harvest(pg_temp.result('20000000-0000-4000-8000-000000000001', array[1,1,1,1], 15, '{"scoringVersion": 2, "rank": "Aura Bankruptcy"}')), 'error', 'unknown scoring version');
select pg_temp.expect('season above answer count', public.submit_harvest(pg_temp.result('20000000-0000-4000-8000-000000000001', array[999,0,0,0])), 'error', 'season score out of range');
select pg_temp.expect('unknown day', public.submit_harvest(pg_temp.result('20000000-0000-4000-8000-000000000001', array[1,1,1,1], 9999)), 'error', 'unknown daily harvest');
select pg_temp.expect('future day', public.submit_harvest(pg_temp.result('20000000-0000-4000-8000-000000000001', array[1,1,1,1], 30, '{"harvestKey": "q30"}')), 'error', 'daily harvest not open');
select pg_temp.expect('wrong harvest key', public.submit_harvest(pg_temp.result('20000000-0000-4000-8000-000000000001', array[1,1,1,1], 15, '{"harvestKey": "t16"}')), 'error', 'unknown daily harvest');
select pg_temp.expect('mismatched harvest id', public.submit_harvest(pg_temp.result('20000000-0000-4000-8000-000000000001', array[1,1,1,1], 15, '{"harvestId": "d14"}')), 'error', 'unknown daily harvest');
select pg_temp.expect('old scoring version', public.submit_harvest(pg_temp.result('20000000-0000-4000-8000-000000000001', array[1,1,1,1], 15, '{"scoringVersion": 1}')), 'error', 'unknown scoring version');
select pg_temp.as_player('00000000-0000-4000-8000-000000000012');
select pg_temp.expect('malformed', public.submit_harvest('{"resultId": "nope", "day": "x"}'), 'status', 'rejected');
select pg_temp.expect('three seasons', public.submit_harvest(pg_temp.result('20000000-0000-4000-8000-000000000001', array[1,1,1,1], 15, '{"seasons": [1,1,2], "correct": 4}')), 'error', 'need four seasons');
select pg_temp.expect('nothing stored by rejections', public.harvest_stats('d15'), 'total', '5');

-- 6. Rate limit: player 10 has made 10 attempts within a minute → the 11th is limited.
select pg_temp.as_player('00000000-0000-4000-8000-000000000010');
select pg_temp.expect('rate limited', public.submit_harvest(pg_temp.result('20000000-0000-4000-8000-000000000001', array[1,1,1,1])), 'status', 'limited');

-- 7. Historical harvest stays separate; bad ids refused.
select pg_temp.as_player('00000000-0000-4000-8000-000000000013');
select pg_temp.expect('yesterday, finished today: refused', public.submit_harvest(pg_temp.result('30000000-0000-4000-8000-000000000009', array[1,1,1,1], 14)), 'error', 'completion time outside the harvest');
select pg_temp.as_player('00000000-0000-4000-8000-000000000011');
select pg_temp.expect('yesterday, finished yesterday, submitted late (offline retry)', public.submit_harvest(pg_temp.result('30000000-0000-4000-8000-000000000001', array[1,1,1,1], 14, jsonb_build_object('completedAt', (extract(epoch from now() - interval '13 hours') * 1000)::bigint))), 'status', 'stored');
select pg_temp.expect('late result ranked against the closed day', public.harvest_stats('d14'), 'total', '1');
select pg_temp.expect('closed harvest is final', public.harvest_stats('d14'), 'final', 'true');
select pg_temp.as_player('00000000-0000-4000-8000-000000000001');
select pg_temp.expect('late result not added to the final counts', public.harvest_stats('d14'), 'total', '0');
select pg_temp.expect('d15 unchanged', public.harvest_stats('d15'), 'total', '5');
do $$ begin perform public.harvest_stats('x; drop table harvest_results'); raise exception 'FAIL bad id accepted'; exception when sqlstate '22023' then raise notice 'ok  bad harvest id refused'; end $$;

-- 8. No direct table access, no anonymous calls.
do $$ begin perform 1 from public.harvest_results; raise exception 'FAIL table readable'; exception when insufficient_privilege then raise notice 'ok  results table not readable'; end $$;
do $$ begin insert into public.harvest_results (id) values (gen_random_uuid()); raise exception 'FAIL table writable'; exception when insufficient_privilege then raise notice 'ok  results table not writable'; end $$;
do $$ begin perform public.harvest_store_result(gen_random_uuid(), '{}'); raise exception 'FAIL internal fn callable'; exception when insufficient_privilege then raise notice 'ok  internal function not callable'; end $$;
reset role;
set role anon;
do $$ begin perform public.harvest_stats('d15'); raise exception 'FAIL anon can read'; exception when insufficient_privilege then raise notice 'ok  anon role refused'; end $$;
reset role;
select pg_temp.as_player('');
set role authenticated;
do $$ begin perform public.submit_harvest('{}'); raise exception 'FAIL no-uid accepted'; exception when sqlstate '28000' then raise notice 'ok  sign-in required'; end $$;
reset role;
\echo ALL SQL TESTS PASSED
