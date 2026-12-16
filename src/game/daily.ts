import { DAY_MS, EPOCH_UTC } from '../config';
import { CATEGORY_BY_ID, LEGACY_HARVESTS, TIERS } from '../data/harvests';
import type { Category, Harvest } from '../data/types';
import { QUESTION_BY_ID, questionCategory } from '../bank';
import { BANK_START_DAY, questionsForDay } from '../bank/schedule';

/** The daily reset follows New York time: a new harvest opens at 12:00 a.m. Eastern (EST/EDT). */
export const RESET_TIME_ZONE = 'America/New_York';

const ymdFmt = new Intl.DateTimeFormat('en-US', { timeZone: RESET_TIME_ZONE, year: 'numeric', month: 'numeric', day: 'numeric' });
const offFmt = new Intl.DateTimeFormat('en-US', { timeZone: RESET_TIME_ZONE, timeZoneName: 'shortOffset' });

/** Calendar date in New York for an instant, as a UTC-midnight timestamp. */
function easternDate(now: number): number {
  const parts = ymdFmt.formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return Date.UTC(get('year'), get('month') - 1, get('day'));
}

/** New York's offset from UTC in hours at an instant (−5 standard, −4 daylight). */
function easternOffsetHours(at: number): number {
  const name = offFmt.formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT-5';
  const m = /GMT([+-]\d+)(?::(\d+))?/.exec(name);
  return m ? Number(m[1]) + (Number(m[2] ?? 0) / 60) * Math.sign(Number(m[1])) : -5;
}

/** Harvest number for a timestamp (1-based; Harvest #1 was 1 Dec 2026 in New York). */
export function dayNumber(now = Date.now()): number {
  return Math.round((easternDate(now) - EPOCH_UTC) / DAY_MS) + 1;
}

/** The instant a harvest day opens (12:00 a.m. New York time). */
export function dayStartsAt(day: number): number {
  const midnight = EPOCH_UTC + (day - 1) * DAY_MS; // that calendar date, 00:00 UTC
  // Midnight is never inside a DST jump (those happen at 2 a.m.), so the offset at 5 a.m. UTC is exact.
  return midnight - easternOffsetHours(midnight + 5 * 3_600_000) * 3_600_000;
}

export function msUntilNextDay(now = Date.now()): number {
  return dayStartsAt(dayNumber(now) + 1) - now;
}

function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), t | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(n: number, seed: number): number[] {
  const r = rng(seed);
  const idx = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}

const TIER_ORDER = ['fall', 'winter', 'spring', 'summer'] as const;

const schedule: string[][] = [];
/** Day each category was last served, per tier (0 = never). */
const lastServed = new Map<string, number>();

function hash(a: number, b: string): number {
  let h = a | 0;
  for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b.charCodeAt(i), 0x5bd1e995);
  return rng(h ^ (h >>> 13))();
}

function extendSchedule(upTo: number) {
  while (schedule.length < upTo) {
    const day = schedule.length + 1;
    const used = new Set<string>();
    const picks: string[] = [];
    // Least recently served first, with a seeded jitter of up to a third of the tier so the
    // order differs from one pass to the next. Never-served categories come first.
    const key = (k: number, id: string) => {
      const n = TIERS[TIER_ORDER[k]].length;
      const last = lastServed.get(id) ?? -n;
      return (last + hash(90001 + k * 7919 + Math.floor(last / n) * 104729, id) * (n / 3)) / n;
    };
    const best = (k: number) => {
      let id = '';
      let v = Infinity;
      for (const c of TIERS[TIER_ORDER[k]]) {
        if (used.has(CATEGORY_BY_ID.get(c)!.domain)) continue;
        const kv = key(k, c);
        if (kv < v) { v = kv; id = c; }
      }
      return { id, v };
    };
    // The tier whose next category is most overdue chooses first, so a crowded domain
    // (geography) can't be claimed by the early seasons every single day.
    const open = new Set([0, 1, 2, 3]);
    while (open.size) {
      let k = -1;
      let choice = { id: '', v: Infinity };
      for (const t of open) {
        const b = best(t);
        if (b.id && b.v < choice.v) { choice = b; k = t; }
      }
      if (k < 0) { k = [...open][0]; choice = { id: TIERS[TIER_ORDER[k]][0], v: 0 }; }
      open.delete(k);
      picks[k] = choice.id;
      used.add(CATEGORY_BY_ID.get(choice.id)!.domain);
      lastServed.set(choice.id, day);
    }
    schedule.push(picks);
  }
}

const known = (id: string) => CATEGORY_BY_ID.has(id) || QUESTION_BY_ID.has(id);

/**
 * Same harvest for everyone on a given day. From Harvest #16 the four questions come from the
 * question bank (see bank/schedule: varied subjects, no repeat within 60 days). Earlier days keep
 * the tiered list schedule (one category per difficulty tier, no two seasons sharing a domain), and
 * a saved game keeps the questions it was played with.
 */
export function harvestForDay(day: number, stored?: { harvestId: string; categories?: string[] } | null): Harvest {
  const legacy = stored ? LEGACY_HARVESTS.find((h) => h.id === stored.harvestId) : undefined;
  if (legacy) return legacy;
  if (stored?.categories?.length === 4 && stored.categories.every(known)) {
    return { id: stored.harvestId, categories: stored.categories as Harvest['categories'] };
  }
  const d = Math.max(1, Math.floor(day));
  if (d >= BANK_START_DAY) return { id: `q${d}`, categories: questionsForDay(d) };
  extendSchedule(d);
  return { id: `t${day}`, categories: [...schedule[d - 1]] as Harvest['categories'] };
}

/** The playable categories of a harvest (bank questions for "q" harvests, the older lists otherwise). */
export function harvestCategories(h: Harvest): Category[] {
  const bankFirst = h.id.startsWith('q');
  return h.categories.map((id) => {
    const c = bankFirst ? questionCategory(id) ?? CATEGORY_BY_ID.get(id) : CATEGORY_BY_ID.get(id) ?? questionCategory(id);
    if (!c) throw new Error(`Harvest ${h.id} references unknown question ${id}`);
    return c;
  });
}
