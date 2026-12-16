import { CATEGORY_BY_ID } from '../data/harvests';
import type { Category } from '../data/types';
import { compile } from './compile';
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
    return { ...base, id: def.id, prompt: def.prompt, mode: 'closed' };
  }
  const cat = compile(def);
  if (def.dictionary) {
    const words = (WORDS as Record<string, string>)[def.dictionary];
    if (!words) throw new Error(`Question ${def.id} uses unknown word list ${def.dictionary}`);
    cat.words = words;
  }
  return cat;
}
