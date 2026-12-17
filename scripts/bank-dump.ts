/** Write each question's prompt, rules and current answer list to a folder, for review passes. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { QUESTION_BY_ID, questionCategory } from '../src/bank';
const [out, ...ids] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
for (const id of ids) {
  const q = QUESTION_BY_ID.get(id)!;
  const c = questionCategory(id)!;
  const line = (e: { name: string; aliases?: string[] }) => [e.name, ...(e.aliases ?? [])].join(' | ');
  writeFileSync(`${out}/${id}.txt`, [
    `id: ${id}`, `prompt: ${q.prompt}`, `mode: ${q.legacy ? 'closed list' : q.mode}`, `criteria: ${q.criteria}`,
    q.spell ? `spelling rule (checked on what is typed): ${JSON.stringify(q.spell)}` : '',
    `\nACCEPTED (${c.answers.length}) — name | aliases:`, ...c.answers.map(line),
    `\nREJECTED (${c.decoys.length}):`, ...c.decoys.map(line),
  ].filter((x) => x !== '').join('\n'));
}
console.log(`wrote ${ids.length} files to ${out}`);
