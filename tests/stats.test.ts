import { beforeEach, describe, expect, it } from 'vitest';
import { AURA_PER_ANSWER, RANKS, rankFor } from '../src/config';
import { compare, ordinal, rankBins, wholePercents } from '../src/stats/compute';
import { rankView, type StatsState } from '../src/ui/Compare';
import { validateResult } from '../src/stats/validate';
import { comparisonLine, shareText } from '../src/ui/share';
import { MemoryBackend } from '../src/stats/memory';
import { ArtifactDbBackend, ReadOnlyError, type ArtifactDb } from '../src/stats/artifactDb';
import { RejectedError, SupabaseBackend, type SupabaseLike } from '../src/stats/supabase';
import { SCORING_VERSION, type HarvestResult, type StatsSnapshot } from '../src/stats/types';

/* ───────── helpers ───────── */
const snap = (scores: number[], mine: number | null = null): StatsSnapshot => {
  const scoreCounts: Record<number, number> = {};
  for (const s of scores) scoreCounts[s] = (scoreCounts[s] ?? 0) + 1;
  return { harvestId: 'd15', scoreCounts, mine, updatedAt: 1 };
};
const ready = (c: ReturnType<typeof compare>): StatsState => ({ status: 'ready', cmp: c, stale: false });
const line = (scores: number[], mine: number | null, me: number) => comparisonLine(rankView(ready(compare(snap(scores, mine), me)), me));
const name = (level: number | null) => (level === null ? null : RANKS[level].name);
let n = 0;
const result = (seasons: [number, number, number, number], over: Partial<HarvestResult> = {}): HarvestResult => {
  const correct = seasons.reduce((a, b) => a + b, 0);
  return {
    resultId: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    harvestId: 'd15', day: 15, harvestKey: 't15',
    correct, aura: correct * AURA_PER_ANSWER,
    seasons, completedAt: Date.now(), scoringVersion: SCORING_VERSION,
    ...over,
  };
};

class MemStorage {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
}
const g = globalThis as Record<string, unknown>;
beforeEach(() => {
  g.localStorage = new MemStorage();
});

/* ───────── compute ───────── */
describe('percentile ranks', () => {
  it('has nine ranks with the published percentile bounds', () => {
    expect(RANKS.map((r) => r.name)).toEqual([
      'Aura Bankruptcy', 'Aura Peasant', 'Aura Apprentice', 'Aura Harvester', 'Aura Merchant',
      'Aura Lord', 'Aura Emperor', 'Aura Messiah', 'The Chosen One',
    ]);
    expect(RANKS.map((r) => r.minPercentile)).toEqual([null, 0, 10, 25, 50, 70, 85, 95, 99]);
  });
  it('places each boundary exactly (lower bound inclusive)', () => {
    // 100 others, no ties: the percentile is the number of players below.
    const at: [number, string][] = [
      [0, 'Aura Peasant'], [9, 'Aura Peasant'], [10, 'Aura Apprentice'], [24, 'Aura Apprentice'],
      [25, 'Aura Harvester'], [49, 'Aura Harvester'], [50, 'Aura Merchant'], [69, 'Aura Merchant'],
      [70, 'Aura Lord'], [84, 'Aura Lord'], [85, 'Aura Emperor'], [94, 'Aura Emperor'],
      [95, 'Aura Messiah'], [98, 'Aura Messiah'], [99, 'The Chosen One'], [100, 'The Chosen One'],
    ];
    for (const [below, n] of at) expect(rankFor(10, below, 0, 100)?.name, String(below)).toBe(n);
  });
  it('counts half of the ties, so a tie can cross a boundary only by a full half', () => {
    expect(rankFor(10, 9, 1, 100)?.name).toBe('Aura Peasant'); // 9.5
    expect(rankFor(10, 9, 2, 100)?.name).toBe('Aura Apprentice'); // 10
  });
  it('zero correct is Aura Bankruptcy whatever anyone else did', () => {
    expect(rankFor(0, 0, 0, 0)?.name).toBe('Aura Bankruptcy');
    expect(rankFor(0, 0, 99, 99)?.name).toBe('Aura Bankruptcy');
  });
  it('is pending with no one else to compare with', () => {
    expect(rankFor(12, 0, 0, 0)).toBeNull();
  });
});

describe('histogram bins', () => {
  it('come from the RANKS table: one bin per percentile band', () => {
    const bins = rankBins();
    expect(bins.length).toBe(RANKS.length);
    expect(bins.map((b) => b.label)).toEqual(['0', '<10', '10–25', '25–50', '50–70', '70–85', '85–95', '95–99', '99+']);
    expect(bins[0].range).toBe('Zero correct answers');
    expect(bins[7].range).toBe('95th–99th percentile');
    expect(bins[8].name).toBe('The Chosen One');
  });
  it('whole percentages always add up to 100', () => {
    expect(wholePercents([1, 1, 1])).toEqual([34, 33, 33]);
    expect(wholePercents([0, 0, 0])).toEqual([0, 0, 0]);
    for (let t = 0; t < 50; t++) {
      const c = Array.from({ length: 9 }, () => Math.floor(Math.random() * 20));
      if (c.some(Boolean)) expect(wholePercents(c).reduce((a, b) => a + b, 0)).toBe(100);
    }
  });
  it('a hundred different scores fill the bands by their widths', () => {
    const scores = Array.from({ length: 100 }, (_, i) => i);
    const c = compare(snap(scores, 30), 30);
    expect(c.bins.map((b) => b.count)).toEqual([1, 9, 15, 25, 20, 15, 10, 4, 1]);
    expect(c.bins[2].scores).toEqual([10, 24]);
    expect(c.bins[8].scores).toEqual([99, 99]);
    expect(c.bins.reduce((a, b) => a + b.pct, 0)).toBe(100);
  });
});

describe('percentile', () => {
  it('only the player: rank pending, no percentile, total 1', () => {
    const c = compare(snap([32], 32), 32);
    expect([c.total, c.others, c.percentile, c.percentileLabel, c.level, c.pending]).toEqual([1, 0, null, null, null, true]);
    expect(c.bins.every((b) => b.count === 0)).toBe(true);
    expect(rankView(ready(c), 32).kind).toBe('pending');
  });
  it('only the player with zero correct: Aura Bankruptcy, not pending', () => {
    const c = compare(snap([0], 0), 0);
    expect([c.level, c.pending]).toEqual([0, false]);
    expect(rankView(ready(c), 0)).toMatchObject({ kind: 'ranked', rank: { name: 'Aura Bankruptcy' } });
  });
  it('is "first" only when the store holds the player\'s result and no one else\'s', () => {
    expect(compare(snap([32], 32), 32).first).toBe(true);
    // Not stored (offline, rejected, reset): added locally, but never claimed as first.
    const local = compare(snap([]), 19);
    expect([local.total, local.others, local.first, local.counted]).toEqual([1, 0, false, false]);
    expect(line([], null, 19)).toBeNull();
    expect(line([32], 32, 32)).toMatch(/^First farmer/);
    expect(compare(snap([10, 19], 19), 19).first).toBe(false);
    expect(line([10, 19], 19, 19)).toBe('100th percentile of 2 farmers · provisional');
  });
  it('two players: the higher score is The Chosen One, the lower Aura Peasant', () => {
    const hi = compare(snap([32, 10], 32), 32);
    const lo = compare(snap([10, 32], 10), 10);
    expect([hi.percentileLabel, name(hi.level)]).toEqual([100, 'The Chosen One']);
    expect([lo.percentileLabel, name(lo.level)]).toEqual([0, 'Aura Peasant']);
  });
  it('excludes the player and counts half of the ties', () => {
    // others: 0, 10, 32, 45 → 2 lower + ½ of 1 tie, out of 4 → 62.5
    const c = compare(snap([0, 10, 32, 32, 45], 32), 32);
    expect([c.below, c.equal, c.above, c.others]).toEqual([2, 1, 1, 4]);
    expect(c.percentile).toBe(62.5);
    expect(c.percentileLabel).toBe(62);
    expect(name(c.level)).toBe('Aura Merchant');
  });
  it('identical scores always share a percentile and a rank', () => {
    const scores = [0, 0, 3, 5, 5, 5, 8, 8, 12, 12, 12, 12, 19, 25, 25, 40];
    for (const s of new Set(scores)) {
      const cs = scores.map((x, i) => (x === s ? compare(snap(scores.filter((_, j) => j !== i).concat(s), s), s) : null)).filter(Boolean);
      expect(new Set(cs.map((c) => c!.percentile)).size, String(s)).toBe(1);
      // …and that rank is the histogram bin the score falls in.
      const c = cs[0]!;
      const bin = c.bins.find((b) => b.scores && b.scores[0] <= s && s <= b.scores[1]);
      expect(bin?.level, String(s)).toBe(c.level);
    }
  });
  it('everyone tied → 50th percentile, Aura Merchant', () => {
    const c = compare(snap([20, 20, 20, 20], 20), 20);
    expect(c.percentileLabel).toBe(50);
    expect(name(c.level)).toBe('Aura Merchant');
    expect(c.bins[4].pct).toBe(100);
  });
  it('all zero scores', () => {
    const c = compare(snap([0, 0, 0], 0), 0);
    expect(c.level).toBe(0);
    expect(c.mean).toBe(0);
    expect(c.bins[0].count).toBe(3);
  });
  it('rounds down for display, so a rank boundary never shows early', () => {
    const scores = [...Array(999).fill(1), 50, 50];
    const c = compare(snap(scores, 50), 50); // 999 lower + ½ tie of 1000
    expect(c.percentile).toBeCloseTo(99.95);
    expect(c.percentileLabel).toBe(99);
    expect(name(c.level)).toBe('The Chosen One');
    const d = compare(snap([...Array(10).fill(0), 5, 9], 9), 9);
    expect(d.percentileLabel).toBe(100);
  });
  it('says what the next rank needs today', () => {
    const scores = Array.from({ length: 100 }, (_, i) => i);
    const c = compare(snap(scores, 30), 30);
    expect(name(c.level)).toBe('Aura Harvester');
    expect([c.levelFrom, c.nextAt]).toEqual([25, 50]);
    expect(compare(snap(scores, 99), 99).nextAt).toBeNull();
  });
  it('is provisional until the harvest closes, then final', () => {
    expect(compare(snap([1, 2], 2), 2, 1000, 999).final).toBe(false);
    expect(compare(snap([1, 2], 2), 2, 1000, 1000).final).toBe(true);
    expect(compare({ ...snap([1, 2], 2), final: true }, 2, Infinity).final).toBe(true);
    expect(line([1, 2], 2, 2)).toMatch(/provisional$/);
  });
  it('ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 87, 100, 101, 111].map(ordinal)).toEqual(
      ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '87th', '100th', '101st', '111th'],
    );
  });
});

describe('distribution', () => {
  it('keeps empty bins at zero and every bin present', () => {
    const c = compare(snap([3, 38], 3), 3);
    expect(c.bins.length).toBe(9);
    expect(c.bins.map((b) => b.count)).toEqual([0, 1, 0, 0, 0, 0, 0, 0, 1]);
    expect(c.bins.map((b) => b.pct)).toEqual([0, 50, 0, 0, 0, 0, 0, 0, 50]);
  });
  it('uneven distributions add up', () => {
    const scores = [0, 1, 2, 5, 6, 7, 7, 11, 12, 18, 22, 22, 23, 26, 31, 36, 40, 52];
    const c = compare(snap(scores, 22), 22);
    expect(c.total).toBe(scores.length);
    expect(c.bins.reduce((a, b) => a + b.count, 0)).toBe(scores.length);
    expect(c.bins.reduce((a, b) => a + b.pct, 0)).toBe(100);
    expect(c.mean).toBeCloseTo(scores.reduce((a, b) => a + b, 0) / scores.length);
    // 10 lower + ½ of 1 tie, out of 17 → 61.8
    expect(name(c.level)).toBe('Aura Merchant');
  });
  it("adds the player locally when the store doesn't have them yet", () => {
    const c = compare(snap([10, 20]), 30);
    expect(c.total).toBe(3);
    expect(c.below).toBe(2);
    expect(c.percentileLabel).toBe(100);
  });
  it('counts the player once at their local score if the stored one differs', () => {
    const c = compare(snap([10, 20, 25], 25), 30);
    expect(c.total).toBe(3);
    expect(c.bins.reduce((a, b) => a + b.count, 0)).toBe(3);
    expect(name(c.level)).toBe('The Chosen One');
  });
  it('ignores junk in the snapshot', () => {
    const c = compare({ harvestId: 'd1', scoreCounts: { [-3]: 2, 5: -1, 7: 2.9 } as Record<number, number>, mine: null, updatedAt: 0 }, 1);
    expect(c.total).toBe(3);
  });
  it('a rank view says loading, unavailable, pending or ranked', () => {
    expect(rankView({ status: 'loading' }, 5).kind).toBe('loading');
    expect(rankView({ status: 'error' }, 5).kind).toBe('unavailable');
    expect(rankView({ status: 'error' }, 0)).toMatchObject({ kind: 'ranked', rank: { level: 0 } });
  });
});

describe('share text', () => {
  const engine = { rounds: [{ answers: [1, 2] }, { answers: [3] }, { answers: [] }, { answers: [4] }], aura: 400, correct: 4 } as never;
  it('leads with the percentile rank and says when it is provisional', () => {
    const c = compare(snap([1, 2, 4], 4), 4);
    const t = shareText(engine, 15, rankView(ready(c), 4));
    expect(t).toContain('The Chosen One — 400 aura (4 correct)');
    expect(t).toContain('🌾 100th percentile of 3 farmers · provisional');
  });
  it('says the rank is pending for the first finisher', () => {
    const t = shareText(engine, 15, rankView(ready(compare(snap([4], 4), 4)), 4));
    expect(t).toContain('Rank pending — 400 aura');
    expect(t).toContain('First farmer to finish');
  });
  it('drops the rank while it is unknown', () => {
    expect(shareText(engine, 15, rankView({ status: 'error' }, 4)).split('\n')[1]).toBe('400 aura (4 correct)');
  });
});

/* ───────── validation ───────── */
describe('result validation', () => {
  it('accepts a correct result', () => expect(validateResult(result([8, 7, 6, 11]))).toBeNull());
  it('rejects negative scores', () => expect(validateResult(result([-1, 0, 0, 0]))).toMatch(/negative/));
  it('rejects seasons that do not add up', () => expect(validateResult(result([1, 1, 1, 1], { correct: 5, aura: 500 }))).toMatch(/add up/));
  it('rejects aura that breaks the scoring rules', () => expect(validateResult(result([1, 1, 1, 1], { aura: 9999 }))).toMatch(/aura/));
  it('carries no rank: it depends on everyone else', () => expect(Object.keys(result([1, 1, 1, 1]))).not.toContain('rank'));
  it('rejects bad harvest ids', () => {
    expect(validateResult(result([1, 1, 1, 1], { harvestId: 'd16' }))).toMatch(/harvest id/);
    expect(validateResult(result([1, 1, 1, 1], { harvestKey: 'drop table' }))).toMatch(/key/);
    expect(validateResult(result([1, 1, 1, 1], { day: 0, harvestId: 'd0' }))).toMatch(/day/);
  });
  it('rejects malformed results', () => {
    expect(validateResult(null as unknown as HarvestResult)).toMatch(/malformed/);
    expect(validateResult(result([1, 1, 1, 1], { seasons: [1, 1, 2] as unknown as HarvestResult['seasons'], correct: 4 }))).toMatch(/four/);
    expect(validateResult(result([1.5, 0.5, 1, 1] as HarvestResult['seasons']))).toMatch(/fractional/);
    expect(validateResult(result([1, 1, 1, 1], { resultId: 'x' }))).toMatch(/id/);
    expect(validateResult(result([1, 1, 1, 1], { scoringVersion: 1 }))).toMatch(/version/);
  });
  it('rejects a season above its number of valid answers', () => {
    expect(validateResult(result([12, 0, 0, 0]), [11, 50, 50, 50])).toMatch(/valid answers/);
  });
});

/* ───────── backends ───────── */
describe('memory backend', () => {
  it('is idempotent per player and harvest', async () => {
    const b = new MemoryBackend('me');
    expect(await b.submit(result([1, 1, 1, 1]))).toBe('stored');
    expect(await b.submit(result([9, 9, 9, 9]))).toBe('exists');
    b.add('d15', 30);
    const s = await b.fetch('d15');
    expect(s.mine).toBe(4);
    expect(Object.values(s.scoreCounts).reduce((a, x) => a + x, 0)).toBe(2);
    expect((await b.fetch('d14')).scoreCounts).toEqual({}); // days are separate
  });
});

/** A fake of the claude.ai artifact db with per-path rules and leases. */
function fakeDb(canWrite = true) {
  const docs = new Map<string, Record<string, unknown>>();
  const leases = new Map<string, { holder: string; until: number }>();
  const db: ArtifactDb = {
    doc(path) {
      return {
        async get() {
          const d = docs.get(path);
          return { exists: !!d, data: () => (d ? structuredClone(d) : undefined) };
        },
        async set(d) {
          if (!canWrite) throw Object.assign(new Error('denied'), { code: 'invalid_argument' });
          docs.set(path, structuredClone(d));
        },
        async update(d) {
          if (!canWrite) throw Object.assign(new Error('denied'), { code: 'invalid_argument' });
          docs.set(path, { ...(docs.get(path) ?? {}), ...structuredClone(d) });
        },
        async acquire({ holder, ttlMs = 5000 }) {
          const l = leases.get(path);
          if (l && l.until > Date.now() && l.holder !== holder) return { acquired: false, expiresAt: new Date(l.until).toISOString() };
          leases.set(path, { holder, until: Date.now() + ttlMs });
          return { acquired: true };
        },
      };
    },
  };
  return { db, docs, leases };
}
const user = (id: string | null) => ({ id: async () => id });

describe('artifact db backend', () => {
  /** Day 15 has long closed in real time: these tests play it as if it were still open. */
  const stillOpen = () => Infinity;
  it('stores one entry per viewer, retries are no-ops', async () => {
    const { db, docs } = fakeDb();
    const a = new ArtifactDbBackend(db, user('u1'), stillOpen);
    expect(await a.submit(result([5, 5, 5, 5]))).toBe('stored');
    expect(await a.submit(result([5, 5, 5, 5]))).toBe('exists');
    expect(await a.submit(result([9, 9, 9, 9]))).toBe('exists');
    expect(Object.keys((docs.get('stats/d15')!.entries as object))).toHaveLength(1);
    const b = new ArtifactDbBackend(db, user('u2'), stillOpen);
    expect(await b.submit(result([1, 0, 0, 0]))).toBe('stored');
    const s = await a.fetch('d15');
    expect(s.scoreCounts).toEqual({ 20: 1, 1: 1 });
    expect(s.mine).toBe(20);
  });
  it('shared document holds result ids and scores only', async () => {
    const { db, docs } = fakeDb();
    await new ArtifactDbBackend(db, user('secret-user'), stillOpen).submit(result([1, 2, 3, 4]));
    expect(JSON.stringify(docs.get('stats/d15'))).not.toContain('secret-user');
  });
  it('finishes a half-done submission with the same result id', async () => {
    const { db, docs } = fakeDb();
    const r = result([2, 2, 2, 2]);
    docs.set('data/users/u1/d15', { ...r, counted: false });
    expect(await new ArtifactDbBackend(db, user('u1'), stillOpen).submit({ ...r, resultId: 'different-id-123' })).toBe('stored');
    expect(Object.keys(docs.get('stats/d15')!.entries as object)).toEqual([r.resultId]);
  });
  it('waits for another writer’s lease', async () => {
    const { db, docs, leases } = fakeDb();
    leases.set('stats/d15', { holder: 'other', until: Date.now() + 300 });
    expect(await new ArtifactDbBackend(db, user('u1'), stillOpen).submit(result([1, 1, 1, 1]))).toBe('stored');
    expect(docs.get('stats/d15')).toBeTruthy();
  });
  it('freezes the day at closing: a late result is ranked against it but not added', async () => {
    const { db, docs } = fakeDb();
    const open = (u: string) => new ArtifactDbBackend(db, user(u), () => Infinity);
    const closed = (u: string) => new ArtifactDbBackend(db, user(u), () => 0);
    await open('u1').submit(result([5, 0, 0, 0]));
    await open('u2').submit(result([9, 0, 0, 0]));
    expect(await closed('u3').submit(result([7, 0, 0, 0]))).toBe('stored');
    expect(Object.keys(docs.get('stats/d15')!.late as object)).toHaveLength(1);
    const late = await closed('u3').fetch('d15');
    expect([late.scoreCounts, late.mine, late.final]).toEqual([{ 5: 1, 9: 1, 7: 1 }, 7, true]);
    const early = await closed('u1').fetch('d15');
    expect([early.scoreCounts, early.mine, early.final]).toEqual([{ 5: 1, 9: 1 }, 5, true]);
    expect((await open('u1').fetch('d15')).final).toBe(false);
  });
  it('read-only viewers can fetch but not submit', async () => {
    const { db } = fakeDb(false);
    await expect(new ArtifactDbBackend(db, user('viewer')).submit(result([1, 1, 1, 1]))).rejects.toBeInstanceOf(ReadOnlyError);
    await expect(new ArtifactDbBackend(db, user(null)).submit(result([1, 1, 1, 1]))).rejects.toBeInstanceOf(ReadOnlyError);
    expect((await new ArtifactDbBackend(db, null).fetch('d15')).mine).toBeNull();
  });
});

describe('supabase backend', () => {
  const client = (rpc: (fn: string, a: Record<string, unknown>) => unknown, session: unknown = null) => {
    const calls: string[] = [];
    const c: SupabaseLike = {
      auth: {
        getSession: async () => ({ data: { session } }),
        signInAnonymously: async () => {
          calls.push('signIn');
          return { error: null };
        },
      },
      rpc: async (fn, a) => {
        calls.push(fn);
        return { data: rpc(fn, a), error: null };
      },
    };
    return { c, calls };
  };
  it('signs in anonymously once, then calls the RPCs', async () => {
    const { c, calls } = client((fn) => (fn === 'submit_harvest' ? { status: 'stored' } : { score_counts: { '12': 3, '40': 1 }, mine: 12, updated_at: 5 }));
    const b = new SupabaseBackend(c);
    expect(await b.submit(result([3, 3, 3, 3]))).toBe('stored');
    expect(await b.fetch('d15')).toEqual({ harvestId: 'd15', scoreCounts: { 12: 3, 40: 1 }, mine: 12, updatedAt: 5 });
    expect(calls).toEqual(['signIn', 'submit_harvest', 'harvest_stats']);
  });
  it('passes on whether the rankings are final', async () => {
    const { c } = client(() => ({ score_counts: { '3': 1 }, mine: 3, final: true, updated_at: 5 }));
    expect((await new SupabaseBackend(c).fetch('d15')).final).toBe(true);
  });
  it('reuses an existing session', async () => {
    const { c, calls } = client(() => ({ status: 'exists' }), { user: {} });
    expect(await new SupabaseBackend(c).submit(result([1, 1, 1, 1]))).toBe('exists');
    expect(calls).toEqual(['submit_harvest']);
  });
  it('turns a server rejection into a permanent error, rate limits into a retryable one', async () => {
    await expect(new SupabaseBackend(client(() => ({ status: 'rejected', error: 'aura does not match scoring' })).c).submit(result([1, 1, 1, 1]))).rejects.toBeInstanceOf(RejectedError);
    const limited = new SupabaseBackend(client(() => ({ status: 'limited', error: 'too many' })).c).submit(result([1, 1, 1, 1]));
    await expect(limited).rejects.toThrow('too many');
    await expect(limited).rejects.not.toBeInstanceOf(RejectedError);
  });
});

/* ───────── client queue ───────── */
describe('submission queue', () => {
  beforeEach(() => {
    g.location = { search: '?debug&stats=mock' };
    g.window = Object.assign(globalThis, { addEventListener: () => {} });
  });
  it('keeps a result while offline and sends it once when back', async () => {
    const client = await import('../src/stats/client');
    client.resetStatsClient();
    const mock = (await client.statsBackend()) as MemoryBackend;
    mock.failing = true;
    const r = result([4, 4, 4, 4]);
    client.queueResult(r);
    await client.flushQueue();
    expect(client.pendingResults()).toHaveLength(1);
    expect(client.sentState('d15')).toBeUndefined();
    mock.failing = false;
    await client.flushQueue();
    expect(client.pendingResults()).toHaveLength(0);
    expect(client.sentState('d15')).toBe('stored');
    client.queueResult(r); // already sent: ignored
    await client.flushQueue();
    expect(mock.submits).toBe(2); // one failed attempt + one success, no duplicates
    expect((await mock.fetch('d15')).scoreCounts).toEqual({ 16: 1 });
  });
  it('drops invalid results instead of sending them', async () => {
    const client = await import('../src/stats/client');
    client.resetStatsClient();
    const mock = (await client.statsBackend()) as MemoryBackend;
    client.queueResult(result([1, 1, 1, 1], { aura: 1 }));
    await client.flushQueue();
    expect(mock.submits).toBe(0);
    expect(client.pendingResults()).toHaveLength(0);
  });
  it('sends a result queued under the old fixed-rank rules under the current ones', async () => {
    const client = await import('../src/stats/client');
    client.resetStatsClient();
    const mock = (await client.statsBackend()) as MemoryBackend;
    const old = { ...result([2, 2, 2, 2]), rank: 'Aura Bankruptcy', scoringVersion: 2 };
    localStorage.setItem('aurafarm:v2:stats-queue', JSON.stringify([old]));
    await client.flushQueue();
    expect(client.sentState('d15')).toBe('stored');
    expect((await mock.fetch('d15')).scoreCounts).toEqual({ 8: 1 });
    expect(client.upgradeResult(old as HarvestResult)).not.toHaveProperty('rank');
  });
  it('keeps one anonymous player id per browser', async () => {
    const client = await import('../src/stats/client');
    const a = client.anonymousPlayerId();
    expect(a).toMatch(/^[0-9a-f-]{36}$/);
    expect(client.anonymousPlayerId()).toBe(a);
  });
});
