// Prints SQL that loads the scoring rules, the Daily Harvest schedule and the question bank
// (prompts, criteria and each day's questions, for the answer checker) into Supabase.
//   npx vite-node scripts/stats-seed.ts [firstDay] [lastDay] > seed.sql
// Re-run whenever scoring rules, questions or the schedule change (it upserts).
import { ENABLED, questionCategory } from '../src/bank';
import { BANK_START_DAY } from '../src/bank/schedule';
import { AURA_PER_ANSWER, RANKS } from '../src/config';
import { dayStartsAt, harvestCategories, harvestForDay } from '../src/game/daily';
import { SCORING_VERSION } from '../src/stats/types';

const first = Number(process.argv[2] ?? 1);
const last = Number(process.argv[3] ?? first + 399);
const OPEN_SEASON_MAX = 150;
const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const iso = (ms: number) => q(new Date(ms).toISOString());

const out: string[] = ['begin;'];
// Ranks are percentiles among the day's finishers (worked out from harvest_stats), so there are no thresholds to load.
out.push(
  `insert into public.scoring_config (version, aura_per_answer, answers_per_rank, rank_names) values (${SCORING_VERSION}, ${AURA_PER_ANSWER}, null, array[${RANKS.map((r) => q(r.name)).join(', ')}])`,
  `  on conflict (version) do update set aura_per_answer = excluded.aura_per_answer, answers_per_rank = excluded.answers_per_rank, rank_names = excluded.rank_names;`,
);
const rows: string[] = [];
for (let day = first; day <= last; day++) {
  const h = harvestForDay(day);
  // Closed lists cap a season at their size; open questions at a generous 150 (nobody types that many in 30 s).
  const max = harvestCategories(h).map((c) => (c.mode === 'open' ? OPEN_SEASON_MAX : c.answers.length));
  // Each harvest is open from 12:00 a.m. to 12:00 a.m. New York time.
  rows.push(`(${day}, ${q(h.id)}, array[${max.join(', ')}], ${iso(dayStartsAt(day))}, ${iso(dayStartsAt(day + 1))})`);
}
out.push(
  `insert into public.daily_harvests (day, harvest_key, max_per_season, opens_at, closes_at) values\n  ${rows.join(',\n  ')}`,
  `  on conflict (day) do update set harvest_key = excluded.harvest_key, max_per_season = excluded.max_per_season, opens_at = excluded.opens_at, closes_at = excluded.closes_at;`,
);

// The question bank: what the answer checker judges against.
const arr = (xs: string[]) => (xs.length ? `array[${xs.map(q).join(', ')}]` : `'{}'::text[]`);
const bank = ENABLED.map((d) => {
  const c = questionCategory(d.id);
  const examples = c.answers.slice(0, 12).map((e) => e.name);
  const counter = (d.rejects ?? []).map((r) => r.split(' — ')[0]).slice(0, 8);
  return `(${q(d.id)}, ${q(d.prompt)}, ${q(d.criteria)}, ${q(d.mode)}, ${arr(examples)}, ${arr(counter)})`;
});
out.push(
  `insert into public.bank_questions (id, prompt, criteria, mode, examples, counterexamples) values\n  ${bank.join(',\n  ')}`,
  `  on conflict (id) do update set prompt = excluded.prompt, criteria = excluded.criteria, mode = excluded.mode, examples = excluded.examples, counterexamples = excluded.counterexamples, updated_at = now();`,
);
const days: string[] = [];
for (let day = Math.max(first, BANK_START_DAY); day <= last; day++) {
  days.push(`(${day}, ${arr(harvestCategories(harvestForDay(day)).map((c) => c.id))})`);
}
if (days.length) {
  out.push(
    `insert into public.daily_questions (day, question_ids) values\n  ${days.join(',\n  ')}`,
    `  on conflict (day) do update set question_ids = excluded.question_ids;`,
  );
}
out.push('commit;');
console.log(out.join('\n'));
