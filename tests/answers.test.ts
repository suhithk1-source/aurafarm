import { describe, expect, it } from 'vitest';
import { ENABLED, questionCategory } from '../src/bank';
import { CURATED } from '../src/bank/curated';
import { HarvestEngine } from '../src/game/engine';
import { Matcher } from '../src/game/matcher';
import { compact, normalize } from '../src/game/normalize';
import { typos } from './typos';

const cat = (id: string) => questionCategory(id)!;
const judge = (id: string, input: string) => {
  const m = new Matcher(cat(id)).match(input);
  if (m.kind === 'fanout') return 'valid';
  if (m.kind !== 'match') return m.kind;
  return m.entity.status === 'valid' ? `valid:${m.entity.name}` : m.entity.status;
};

describe('reported answers (regressions)', () => {
  it('accepts misspellings players reported', () => {
    expect(judge('food-green', 'brocolli')).toBe('valid:Broccoli');
    expect(judge('food-green', 'brocoli')).toBe('valid:Broccoli');
    expect(judge('hob-handmade', 'knit')).toBe('valid:Knitting');
  });

  it('accepts Jon Snow as a fictional king', () => {
    expect(judge('ent-char-royal', 'Jon Snow')).toMatch(/^valid/);
    expect(judge('ent-char-royal', 'john snow')).toMatch(/^valid/);
  });

  it('corrects doubled, missing and swapped letters, and phonetic slips', () => {
    const cases: [string, string, string][] = [
      ['food-fruit', 'bananna', 'Banana'], ['food-fruit', 'pinaple', 'Pineapple'], ['food-fruit', 'watermellon', 'Watermelon'],
      ['food-fruit', 'strawbery', 'Strawberry'], ['food-fruit', 'raspbery', 'Raspberry'], ['food-green', 'zuchini', 'Zucchini'],
      ['food-green', 'avacado', 'Avocado'], ['food-green', 'spinich', 'Spinach'], ['food-green', 'asparagas', 'Asparagus'],
      ['geo-europe', 'swizerland', 'Switzerland'], ['geo-europe', 'portugul', 'Portugal'], ['geo-europe', 'check republic', 'Czechia'],
    ];
    for (const [id, typed, want] of cases) expect(judge(id, typed), `${typed}`).toBe(`valid:${want}`);
  });

  it('never turns a real word into a nearby answer', () => {
    for (const w of ['bear', 'tear', 'beach', 'pearl']) expect(judge('food-fruit', w), w).not.toMatch(/^valid/);
  });

  it('counts an answer once however it is spelled', () => {
    const e = new HarvestEngine([cat('food-green'), cat('food-fruit'), cat('ani-bird'), cat('sp-net')]);
    expect(e.submit(0, 'brocolli', 1).type).toBe('correct');
    expect(e.submit(0, 'Broccoli', 2).type).toBe('duplicate');
    expect(e.submit(0, 'broccolis', 3).type).toBe('duplicate');
  });

  it('counts a name shared by two right answers once for each', () => {
    const e = new HarvestEngine([cat('geo-africa'), cat('food-fruit'), cat('ani-bird'), cat('sp-net')]);
    expect(e.submit(0, 'Congo', 1).type).toBe('correct');
    expect(e.submit(0, 'congo', 2).type).toBe('correct');
    expect(e.submit(0, 'Congo', 3).type).toBe('duplicate');
  });
});

describe('autocorrect across the whole bank: dropped, doubled and swapped letters', () => {
  let total = 0;
  let good = 0;
  // One test per question, so a long sweep never blocks the test runner.
  for (const q of ENABLED) {
    if (q.dictionary || q.fuzzy === false) continue;
    it(`${q.id}: recognises typos of its answers`, () => {
      const c = cat(q.id);
      const m = new Matcher(c);
      let t = 0;
      let g = 0;
      for (const e of c.answers) {
        if (compact(normalize(e.name)).length < 6 || /\d/.test(e.name)) continue;
        for (const typed of typos(e.name)) {
          t++;
          const r = m.match(typed);
          if ((r.kind === 'match' && r.entity.id === e.id) || (r.kind === 'fanout' && r.entities.some((x) => x.id === e.id))) g++;
        }
      }
      if (t) expect(g / t).toBeGreaterThan(0.95);
      total += t;
      good += g;
    });
  }
  // The rest are genuinely ambiguous ("austrlia": Australia or Austria?) or real words.
  it('recognises over 99% overall', () => expect(good / total).toBeGreaterThan(0.99));
});

type Probes = Record<string, { accept?: string[]; reject?: string[] }>;
const probes: Probes = {};
const files = import.meta.glob<Probes>('./probes/*.json', { eager: true, import: 'default' });
for (const file of Object.values(files)) {
  for (const [id, p] of Object.entries(file)) {
    const into = (probes[id] ??= {});
    into.accept = [...(into.accept ?? []), ...(p.accept ?? [])];
    into.reject = [...(into.reject ?? []), ...(p.reject ?? [])];
  }
}

describe('question quality control (blind review probes, tests/probes)', () => {
  it('has a blind review for every served question (word-list questions excepted)', () => {
    for (const q of ENABLED) if (!q.dictionary) expect(probes[q.id]?.accept?.length ?? 0, q.id).toBeGreaterThanOrEqual(15);
  });

  for (const id of Object.keys(probes).filter((x) => CURATED.has(x))) {
    it(`${id}: accepts every reviewed answer and rejects every wrong one`, () => {
      const m = new Matcher(cat(id));
      const verdict = (x: string) => {
        const r = m.match(x);
        if (r.kind === 'ambiguous') return !r.fuzzy && r.entities.every((e) => e.status === 'valid');
        return r.kind === 'fanout' || (r.kind === 'match' && r.entity.status === 'valid');
      };
      expect((probes[id].accept ?? []).filter((x) => !verdict(x)), 'missed').toEqual([]);
      expect((probes[id].reject ?? []).filter(verdict), 'falsely accepted').toEqual([]);
    });
  }
});
