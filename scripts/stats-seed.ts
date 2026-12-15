// Prints SQL that loads the scoring rules and the Daily Harvest schedule into Supabase.
//   npx vite-node scripts/stats-seed.ts [firstDay] [lastDay] > seed.sql
// Re-run whenever scoring rules, categories or tiers change (it upserts).
import { AURA_PER_ANSWER, ANSWERS_PER_RANK, DAY_MS, EPOCH_UTC, RANKS } from '../src/config';
import { CATEGORY_BY_ID } from '../src/data/harvests';
import { harvestForDay } from '../src/game/daily';
import { SCORING_VERSION } from '../src/stats/types';

const first = Number(process.argv[2] ?? 1);
const last = Number(process.argv[3] ?? first + 399);
const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const iso = (ms: number) => q(new Date(ms).toISOString());

const out: string[] = ['begin;'];
out.push(
  `insert into public.scoring_config (version, aura_per_answer, answers_per_rank, rank_names) values (${SCORING_VERSION}, ${AURA_PER_ANSWER}, ${ANSWERS_PER_RANK}, array[${RANKS.map((r) => q(r.name)).join(', ')}])`,
  `  on conflict (version) do update set aura_per_answer = excluded.aura_per_answer, answers_per_rank = excluded.answers_per_rank, rank_names = excluded.rank_names;`,
);
const rows: string[] = [];
for (let day = first; day <= last; day++) {
  const h = harvestForDay(day);
  const max = h.categories.map((id) => CATEGORY_BY_ID.get(id)!.answers.length);
  const opens = EPOCH_UTC + (day - 1) * DAY_MS;
  rows.push(`(${day}, ${q(h.id)}, array[${max.join(', ')}], ${iso(opens)}, ${iso(opens + DAY_MS)})`);
}
out.push(
  `insert into public.daily_harvests (day, harvest_key, max_per_season, opens_at, closes_at) values\n  ${rows.join(',\n  ')}`,
  `  on conflict (day) do update set harvest_key = excluded.harvest_key, max_per_season = excluded.max_per_season, opens_at = excluded.opens_at, closes_at = excluded.closes_at;`,
  'commit;',
);
console.log(out.join('\n'));
