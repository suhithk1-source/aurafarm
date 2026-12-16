// Compiles every bank question and reports pool sizes, problems and alias collisions.
// Run: npx vite-node scripts/bank-check.ts [--verbose]
import { compact, normalize } from '../src/game/normalize';
import { QUESTIONS, questionCategory } from '../src/bank';

const verbose = process.argv.includes('--verbose');
let problems = 0;
const ids = new Set<string>();
for (const q of QUESTIONS) {
  if (ids.has(q.id)) { console.log(`DUP ID ${q.id}`); problems++; }
  ids.add(q.id);
  let c;
  try { c = questionCategory(q.id)!; } catch (e) { console.log(`ERROR ${q.id}: ${(e as Error).message}`); problems++; continue; }
  const n = c.answers.length + (c.words ? c.words.split(' ').length : 0);
  const on = q.enabled !== false;
  // Keys that point at two different entities in one question (one valid, one not) are collisions.
  const owners = new Map<string, Set<string>>();
  const status = new Map<string, string>();
  for (const [list, s] of [[c.answers, 'valid'], [c.decoys, 'invalid'], [c.unknowns ?? [], 'unknown']] as const) {
    for (const e of list) {
      status.set(e.id, s);
      for (const name of [e.name, ...(e.aliases ?? [])]) {
        const k = compact(normalize(name));
        if (!owners.has(k)) owners.set(k, new Set());
        owners.get(k)!.add(e.id);
      }
    }
  }
  const coll = [...owners].filter(([, o]) => o.size > 1 && new Set([...o].map((id) => status.get(id))).size > 1);
  const flag = on && q.mode === 'open' && n < 25 && !q.narrow ? ' LOW' : '';
  if (verbose || flag || coll.length) console.log(`${on ? ' ' : 'x'} ${q.id.padEnd(24)} ${q.mode.padEnd(6)} valid=${String(n).padStart(5)} decoys=${String(c.decoys.length).padStart(4)} unk=${String(c.unknowns?.length ?? 0).padStart(4)}${flag}`);
  for (const [k, o] of coll) console.log(`    collision "${k}": ${[...o].map((id) => `${id}(${status.get(id)})`).join(', ')}`);
}
const en = QUESTIONS.filter((q) => q.enabled !== false);
console.log(`\n${QUESTIONS.length} questions, ${en.length} enabled; knowledge ${(en.filter((q) => q.kind === 'knowledge').length / en.length * 100).toFixed(0)}%; narrow ${en.filter((q) => q.narrow).length}; families ${new Set(en.map((q) => q.family)).size}`);
if (problems) process.exit(1);
