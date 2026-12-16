// Prints the upcoming daily questions and checks the schedule's spacing rules.
// Run: npx vite-node scripts/bank-schedule.ts [fromDay] [count]
import { QUESTION_BY_ID } from '../src/bank';
import { BANK_START_DAY, questionsForDay } from '../src/bank/schedule';

const from = Number(process.argv[2] ?? BANK_START_DAY);
const count = Number(process.argv[3] ?? 14);
for (let d = from; d < from + count; d++) {
  console.log(`#${d}  ${questionsForDay(d).map((id) => QUESTION_BY_ID.get(id)!.prompt).join('  |  ')}`);
}
// Spacing over two years.
const last = new Map<string, number>();
let minGap = Infinity, sameFamily = 0, twoNarrow = 0, knowledgeDays = 0;
for (let d = BANK_START_DAY; d < BANK_START_DAY + 730; d++) {
  const qs = questionsForDay(d).map((id) => QUESTION_BY_ID.get(id)!);
  for (const q of qs) {
    const l = last.get(q.id);
    if (l !== undefined) minGap = Math.min(minGap, d - l);
    last.set(q.id, d);
  }
  if (new Set(qs.map((q) => q.family)).size < 4) sameFamily++;
  if (qs.filter((q) => q.narrow).length > 1) twoNarrow++;
  knowledgeDays += qs.filter((q) => q.kind === 'knowledge').length;
}
console.log(`\n730 days: min repeat gap ${minGap} days; days with a repeated family ${sameFamily}; days with two narrow ${twoNarrow}; knowledge share ${(knowledgeDays / 2920 * 100).toFixed(0)}%; questions used ${last.size}`);
