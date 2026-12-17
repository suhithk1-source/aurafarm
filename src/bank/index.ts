import { CATEGORY_BY_ID } from '../data/harvests';
import type { Category } from '../data/types';
import { AUDITS, type AuditEntry } from './audit';
import { compile, rejectEntity } from './compile';
import { normalize, compact } from '../game/normalize';
import { registerKnownNames } from '../game/matcher';
import * as LEX_ACT from './lex/activities';
import * as LEX_ANI from './lex/animals';
import * as LEX_CTY from './lex/countries';
import * as LEX_CUL from './lex/culture';
import * as LEX_FOO from './lex/foods';
import * as LEX_MOV from './lex/movies';
import * as LEX_OBJ from './lex/objects';
import { QUESTIONS } from './questions';
import type { QuestionDef } from './types';
import * as WORDS from './words/words';

export { QUESTIONS } from './questions';
export type { QuestionDef } from './types';

export const QUESTION_BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));

/** Questions the scheduler may serve. */
export const ENABLED = QUESTIONS.filter((q) => q.enabled !== false);

const cache = new Map<string, Category>();

/** The playable category for a bank question (compiled once, then cached). */
export function questionCategory(id: string): Category | undefined {
  const hit = cache.get(id);
  if (hit) return hit;
  const def = QUESTION_BY_ID.get(id);
  if (!def) return undefined;
  const cat = build(def);
  cache.set(id, cat);
  return cat;
}

function build(def: QuestionDef): Category {
  if (def.legacy) {
    const base = CATEGORY_BY_ID.get(def.legacy);
    if (!base) throw new Error(`Question ${def.id} reuses unknown category ${def.legacy}`);
    return withAudit({ ...base, id: def.id, prompt: def.prompt, mode: 'closed' }, true);
  }
  const cat = withAudit(compile(def), false);
  if (def.dictionary) {
    const words = (WORDS as Record<string, string>)[def.dictionary];
    if (!words) throw new Error(`Question ${def.id} uses unknown word list ${def.dictionary}`);
    cat.words = words;
  }
  return cat;
}

const key = (s: string) => compact(normalize(s));
const splitNames = (line: string) => line.split('|').map((x) => x.trim()).filter(Boolean);

/** Apply review-pass additions to a list-based category: new aliases, new answers, new rejects. */
function withAudit(cat: Category, legacy: boolean): Category {
  const a = AUDITS[cat.id];
  if (!a) return cat;
  if (!legacy) return tidy(cat, a);
  const answers = cat.answers.map((e) => ({ ...e, aliases: [...(e.aliases ?? [])] }));
  const decoys = cat.decoys.map((e) => ({ ...e, aliases: [...(e.aliases ?? [])] }));
  const owner = (list: typeof answers, names: string[]) => {
    const keys = new Set(names.map(key));
    return list.find((e) => [e.name, ...e.aliases].some((n) => keys.has(key(n))));
  };
  const merge = (list: typeof answers, names: string[], prefix: string) => {
    const hit = owner(list, names);
    if (hit) {
      const have = new Set([hit.name, ...hit.aliases].map(key));
      for (const n of names) if (!have.has(key(n))) (hit.aliases.push(n), have.add(key(n)));
    } else {
      list.push({ id: `${prefix}${key(names[0])}`, name: names[0], aliases: names.slice(1) });
    }
  };
  for (const line of a.add ?? []) merge(answers, splitNames(line), 'a:');
  for (const r of a.reject ?? []) {
    // Each name is its own wrong answer: "Guitar | violin — strings" must not show violin as Guitar.
    const e = rejectEntity(r);
    for (const n of [e.name, ...(e.aliases ?? [])]) if (!owner(answers, [n])) merge(decoys, [capital(n)], 'x:');
  }
  return tidy({ ...cat, answers, decoys }, a);
}

const capital = (n: string) => n.replace(/^./, (c) => c.toUpperCase());

/** Merge answers that are the same thing and drop wrong aliases (see AuditEntry). */
function tidy(cat: Category, a: AuditEntry): Category {
  if (!a.same?.length && !a.unalias?.length) return cat;
  const drop = new Set((a.unalias ?? []).map(key));
  let answers = cat.answers.map((e) => ({ ...e, aliases: (e.aliases ?? []).filter((n) => !drop.has(key(n))) }));
  for (const group of a.same ?? []) {
    const keys = group.map(key);
    const members = answers.filter((e) => keys.includes(key(e.name)));
    if (members.length < 2) continue;
    const [head, ...rest] = members.sort((x, y) => keys.indexOf(key(x.name)) - keys.indexOf(key(y.name)));
    const names = new Set([head.name, ...head.aliases].map(key));
    for (const r of rest) for (const n of [r.name, ...r.aliases]) if (!names.has(key(n))) (head.aliases.push(n), names.add(key(n)));
    answers = answers.filter((e) => !rest.includes(e));
  }
  return { ...cat, answers };
}

// Every canonical name the bank knows (all lexicons, every question's own answers and rejects):
// autocorrect never turns one of these into a different answer.
registerKnownNames(() => {
  const out = new Set<string>();
  const addName = (n: string) => {
    const k = compact(normalize(n));
    if (k.length >= 3) out.add(k);
  };
  for (const mod of [LEX_ACT, LEX_ANI, LEX_CTY, LEX_CUL, LEX_FOO, LEX_MOV, LEX_OBJ] as Record<string, unknown>[]) {
    for (const v of Object.values(mod)) {
      const lex = v as { entries?: { name: string }[] };
      if (Array.isArray(lex?.entries)) for (const e of lex.entries) addName(e.name);
    }
  }
  for (const q of QUESTIONS) {
    for (const line of (q.extra ?? '').split('\n')) addName(line.split(':')[0].split('|')[0]);
    for (const r of q.rejects ?? []) addName(r.split(' — ')[0].split('|')[0]);
  }
  return out;
});
