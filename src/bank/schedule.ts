import { PINNED_DAYS } from './curated';
import { ENABLED, QUESTION_BY_ID } from './index';
import type { QuestionDef } from './types';

/** The first day served from the question bank (Harvest #16, 16 Dec 2026). Earlier days keep their old harvests. */
export const BANK_START_DAY = 16;
/**
 * A question is not served again within this many days: as long as the bank allows (a full
 * cycle through it, less a few days of slack so the other rules can still be met).
 */
export const MIN_REPEAT_DAYS = Math.min(60, Math.floor(ENABLED.length / 4) - 5);
/** Questions of one family (two flag questions, two "made of" questions…) are kept this far apart. */
const FAMILY_GAP = 5;

function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), t | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(day: number, id: string): number {
  let h = (day * 2654435761) | 0;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x5bd1e995);
  return rng(h ^ (h >>> 13))();
}

const days: string[][] = [];
const lastUsed = new Map<string, number>();
const familyLast = new Map<string, number>();

/** Topics so broad that sharing one doesn't make two questions feel alike. */
const BROAD = new Set(['objects', 'creative', 'people', 'nature', 'words']);

function pick(day: number): string[] {
  const chosen: QuestionDef[] = [];
  const families = new Set<string>();
  const topics = new Set<string>();
  let narrow = false;

  // Fresh questions first (in a seeded shuffle), then the longest-rested; a little jitter keeps
  // the cycle from repeating in the same order every pass.
  const score = (q: QuestionDef) => {
    const last = lastUsed.get(q.id);
    const rest = last === undefined ? 10_000 : day - last;
    const fam = familyLast.get(q.family);
    const famPenalty = fam !== undefined && day - fam < FAMILY_GAP ? 500 : 0;
    return rest - famPenalty + hash(day, q.id) * 6;
  };

  const choose = (pool: QuestionDef[], strict: number) => {
    let best: QuestionDef | undefined;
    let bestScore = -Infinity;
    for (const q of pool) {
      if (chosen.includes(q) || families.has(q.family)) continue;
      const last = lastUsed.get(q.id);
      if (strict >= 1 && last !== undefined && day - last < MIN_REPEAT_DAYS) continue;
      if (strict >= 2 && narrow && q.narrow) continue;
      if (strict >= 2 && q.topics.some((t) => !BROAD.has(t) && topics.has(t))) continue;
      const s = score(q);
      if (s > bestScore) { bestScore = s; best = q; }
    }
    return best;
  };

  // Knowledge questions in the same share as the bank, so neither kind runs out first:
  // 4 × share per day on average, the first one leading (it moves season below).
  const knowledge = ENABLED.filter((q) => q.kind === 'knowledge');
  const thinking = ENABLED.filter((q) => q.kind === 'thinking');
  const share = (4 * knowledge.length) / ENABLED.length;
  const nk = Math.floor((day + 1) * share) - Math.floor(day * share);
  const withKnowledge = nk > 0;
  const pools = [0, 1, 2, 3].map((i) => (i < nk ? knowledge : thinking));
  for (const pool of pools) {
    const q = choose(pool, 2) ?? choose(pool, 1) ?? choose(pool, 0) ?? choose(ENABLED, 0)!;
    chosen.push(q);
    families.add(q.family);
    for (const t of q.topics) topics.add(t);
    narrow ||= !!q.narrow;
  }

  // Easier questions earlier in the day; the knowledge question moves to a different season each day.
  const [k, ...rest] = chosen;
  rest.sort((a, b) => a.difficulty - b.difficulty || hash(day, a.id) - hash(day, b.id));
  const order = [...rest];
  if (withKnowledge) order.splice((day * 3) % 4, 0, k);
  else order.splice(rest.findIndex((q) => q.difficulty > k.difficulty) >>> 0, 0, k);
  for (const q of order) {
    lastUsed.set(q.id, day);
    familyLast.set(q.family, day);
  }
  return order.map((q) => q.id);
}

function next(day: number): string[] {
  const pinned = PINNED_DAYS[day];
  if (!pinned) return pick(day);
  for (const id of pinned) {
    lastUsed.set(id, day);
    const q = QUESTION_BY_ID.get(id);
    if (q) familyLast.set(q.family, day);
  }
  return [...pinned];
}

/** The four question IDs served on a day (Fall, Winter, Spring, Summer). The same for everyone. */
export function questionsForDay(day: number): [string, string, string, string] {
  const d = Math.max(BANK_START_DAY, Math.floor(day));
  while (days.length <= d - BANK_START_DAY) days.push(next(BANK_START_DAY + days.length));
  return [...days[d - BANK_START_DAY]] as [string, string, string, string];
}

/** When each question was last served on or before a day (its usage history), for tools and reviews. */
export function usageBefore(day: number): Map<string, number[]> {
  questionsForDay(day);
  const out = new Map<string, number[]>();
  for (let i = 0; i <= day - BANK_START_DAY && i < days.length; i++) {
    for (const id of days[i]) out.set(id, [...(out.get(id) ?? []), BANK_START_DAY + i]);
  }
  return out;
}
