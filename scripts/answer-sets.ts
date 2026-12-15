// Regenerates the table in docs/ANSWER_SETS.md: npx vite-node scripts/answer-sets.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { CATEGORY_BY_ID, TIERS } from '../src/data/harvests';

const path = new URL('../docs/ANSWER_SETS.md', import.meta.url);
const doc = readFileSync(path, 'utf8');
const scope = doc.slice(doc.indexOf('## Scope decisions'));
const label = { fall: 'Fall · ~3/10', winter: 'Winter · ~4/10', spring: 'Spring · ~5/10', summer: 'Summer · ~7/10' };
let out = `# Answer sets

Generated from \`src/data/harvests.ts\` by \`scripts/answer-sets.ts\`. Each category file under \`src/data/categories/\` holds the full answer list with aliases, decoys (known wrong answers), sources and the snapshot date the list was checked against.

Each daily harvest takes one category from each tier, in season order (see the README's *Daily harvests*).

`;
let total = 0;
for (const [tier, ids] of Object.entries(TIERS)) {
  out += `## ${label[tier as keyof typeof label]} (${ids.length} categories)\n\n| Category | Domain | Answers | Snapshot | Sources |\n|---|---|---|---|---|\n`;
  for (const id of ids) {
    const c = CATEGORY_BY_ID.get(id)!;
    total++;
    out += `| ${c.prompt} | ${c.domain} | ${c.answers.length} | ${c.snapshot} | ${c.sources.join('; ')} |\n`;
  }
  out += '\n';
}
writeFileSync(path, out + scope);
console.log('categories', total);
