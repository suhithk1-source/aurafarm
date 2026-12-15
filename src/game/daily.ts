import { DAY_MS, EPOCH_UTC } from '../config';
import { CATEGORY_BY_ID, LEGACY_HARVESTS, TIERS } from '../data/harvests';
import type { Harvest } from '../data/types';

/** Harvest number for a timestamp (1-based, UTC midnight reset). */
export function dayNumber(now = Date.now()): number {
  return Math.floor((now - EPOCH_UTC) / DAY_MS) + 1;
}

export function msUntilNextDay(now = Date.now()): number {
  return DAY_MS - (((now - EPOCH_UTC) % DAY_MS) + DAY_MS) % DAY_MS;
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

/**
 * Same harvest for everyone on a given day: one category per difficulty tier (Fall easiest,
 * Summer hardest). Each tier serves its least recently played category (with a
 * seeded jitter), so a category doesn't come back until most of its tier has been played. Within a day no two seasons share a
 * subject domain — a clashing pick simply waits for a later day.
 */
export function harvestForDay(day: number, stored?: { harvestId: string; categories?: string[] } | null): Harvest {
  const legacy = stored ? LEGACY_HARVESTS.find((h) => h.id === stored.harvestId) : undefined;
  if (legacy) return legacy;
  if (stored?.categories?.length === 4 && stored.categories.every((id) => CATEGORY_BY_ID.has(id))) {
    return { id: stored.harvestId, categories: stored.categories as Harvest['categories'] };
  }
  const d = Math.max(1, Math.floor(day));
  extendSchedule(d);
  return { id: `t${day}`, categories: [...schedule[d - 1]] as Harvest['categories'] };
}
