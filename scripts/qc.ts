/**
 * Question quality control: runs the blind review probes (tests/probes/*.json) against the matcher.
 *   npx vite-node scripts/qc.ts                 every probed question
 *   npx vite-node scripts/qc.ts food-fruit ...  only these questions
 * Each probe file maps question id → { accept: [...typed answers that must count],
 * reject: [...typed answers that must not count] }. Prints every miss and false accept.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { questionCategory } from '../src/bank';
import { Matcher } from '../src/game/matcher';

type Probes = Record<string, { accept?: string[]; reject?: string[] }>;
const dir = new URL('../tests/probes/', import.meta.url);
const probes: Probes = {};
for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  for (const [id, p] of Object.entries(JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Probes)) {
    const into = (probes[id] ??= {});
    into.accept = [...(into.accept ?? []), ...(p.accept ?? [])];
    into.reject = [...(into.reject ?? []), ...(p.reject ?? [])];
  }
}

export function verdict(m: Matcher, input: string): string {
  const r = m.match(input);
  if (r.kind === 'fanout') return 'valid';
  // An exact name for two right answers ("Congo") counts: the game takes one, then the other.
  if (r.kind === 'ambiguous' && !r.fuzzy && r.entities.every((e) => e.status === 'valid')) return 'valid';
  if (r.kind !== 'match') return r.kind;
  return r.entity.status === 'valid' ? 'valid' : r.entity.status;
}

const only = process.argv.slice(2);
let misses = 0;
let falses = 0;
let total = 0;
for (const [id, p] of Object.entries(probes)) {
  if (only.length && !only.includes(id)) continue;
  const cat = questionCategory(id);
  if (!cat) { console.log(`?? ${id}: no such question`); continue; }
  const m = new Matcher(cat);
  const miss = (p.accept ?? []).filter((x) => verdict(m, x) !== 'valid');
  const fa = (p.reject ?? []).filter((x) => verdict(m, x) === 'valid').map((x) => {
    const r = m.match(x);
    return r.kind === 'match' ? `${x} (→ ${r.entity.name})` : x;
  });
  total += (p.accept?.length ?? 0) + (p.reject?.length ?? 0);
  misses += miss.length;
  falses += fa.length;
  if (miss.length || fa.length) {
    console.log(`\n${id}  (${cat.prompt})  accept ${p.accept?.length ?? 0 - miss.length}/${p.accept?.length ?? 0}`);
    if (miss.length) console.log(`  MISSED: ${miss.map((x) => `${x} [${verdict(m, x)}]`).join(', ')}`);
    if (fa.length) console.log(`  FALSE ACCEPT: ${fa.join(', ')}`);
  }
}
console.log(`\n${total} probes: ${misses} missed, ${falses} falsely accepted`);
