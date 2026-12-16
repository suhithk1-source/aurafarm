import { beforeEach, describe, expect, it } from 'vitest';
import { AURA_PER_ANSWER, RANKS, rankFor } from '../src/config';
import { compare, displayPercentile, rankBins, wholePercents } from '../src/stats/compute';
import { validateResult } from '../src/stats/validate';
import { comparisonLine } from '../src/ui/share';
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
let n = 0;
const result = (seasons: [number, number, number, number], over: Partial<HarvestResult> = {}): HarvestResult => {
  const correct = seasons.reduce((a, b) => a + b, 0);
  return {
    resultId: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    harvestId: 'd15', day: 15, harvestKey: 't15',
    correct, aura: correct * AURA_PER_ANSWER, rank: rankFor(correct).name,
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
describe('histogram bins', () => {
  it('come from the RANKS table: nine bins, five answers each, 40+ last', () => {
    const bins = rankBins();
    expect(bins.length).toBe(RANKS.length);
    expect(bins.map((b) => b.label)).toEqual(['0–4', '5–9', '10–14', '15–19', '20–24', '25–29', '30–34', '35–39', '40+']);
    expect(bins[7].range).toBe('35–39 correct answers');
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
});

describe('percentile', () => {
  it('only the player: no percentile, total 1', () => {
    const c = compare(snap([32], 32), 32);
    expect(c.total).toBe(1);
    expect(c.others).toBe(0);
    expect(c.percentile).toBeNull();
    expect(c.percentileLabel).toBeNull();
    expect(c.bins[6].count).toBe(1);
  });
  it('is "first" only when the store holds the player\'s result and no one else\'s', () => {
    expect(compare(snap([32], 32), 32).first).toBe(true);
    // Not stored (offline, rejected, reset): added locally, but never claimed as first.
    const local = compare(snap([]), 19);
    expect([local.total, local.others, local.first, local.counted]).toEqual([1, 0, false, false]);
    expect(comparisonLine(local)).toBeNull();
    expect(comparisonLine(compare(snap([32], 32), 32))).toMatch(/^First farmer/);
    expect(compare(snap([10, 19], 19), 19).first).toBe(false);
    expect(comparisonLine(compare(snap([10, 19], 19), 19))).toMatch(/^Outgrew 100%/);
  });
  it('two players', () => {
    expect(compare(snap([32, 10], 32), 32).percentileLabel).toBe(100);
    expect(compare(snap([10, 32], 10), 10).percentileLabel).toBe(0);
  });
  it('excludes the player and does not count ties as outgrown', () => {
    // others: 0, 10, 32, 45 → strictly lower 2 of 4
    const c = compare(snap([0, 10, 32, 32, 45], 32), 32);
    expect([c.below, c.equal, c.above, c.others]).toEqual([2, 1, 1, 4]);
    expect(c.percentile).toBe(50);
  });
  it('everyone tied → 0%', () => {
    const c = compare(snap([20, 20, 20, 20], 20), 20);
    expect(c.percentileLabel).toBe(0);
    expect(c.bins[4].pct).toBe(100);
  });
  it('all zero scores', () => {
    const c = compare(snap([0, 0, 0], 0), 0);
    expect(c.percentileLabel).toBe(0);
    expect(c.mean).toBe(0);
    expect(c.bins[0].count).toBe(3);
  });
  it('never rounds up to 100 unless every other player is below', () => {
    const scores = [...Array(999).fill(1), 50, 50];
    const c = compare(snap(scores, 50), 50); // beat 999 of 1000
    expect(c.percentile).toBeCloseTo(99.9);
    expect(c.percentileLabel).toBe(99);
    expect(displayPercentile(1, 1000)).toBe(1); // 0.1% shows as 1, not 0
    expect(displayPercentile(0, 1000)).toBe(0);
    expect(displayPercentile(1000, 1000)).toBe(100);
  });
  it('rounds to whole numbers', () => {
    expect(displayPercentile(1, 3)).toBe(33);
    expect(displayPercentile(2, 3)).toBe(67);
  });
});

describe('distribution', () => {
  it('scores over 40 stay in The Chosen One bin', () => {
    const c = compare(snap([40, 41, 77], 77), 77);
    expect(c.bins[8].count).toBe(3);
    expect(c.myLevel).toBe(8);
  });
  it('keeps empty bins at zero and every bin present', () => {
    const c = compare(snap([3, 38], 3), 3);
    expect(c.bins.length).toBe(9);
    expect(c.bins.map((b) => b.count)).toEqual([1, 0, 0, 0, 0, 0, 0, 1, 0]);
    expect(c.bins.map((b) => b.pct)).toEqual([50, 0, 0, 0, 0, 0, 0, 50, 0]);
  });
  it('uneven distributions add up', () => {
    const scores = [0, 1, 2, 5, 6, 7, 7, 11, 12, 18, 22, 22, 23, 26, 31, 36, 40, 52];
    const c = compare(snap(scores, 22), 22);
    expect(c.total).toBe(scores.length);
    expect(c.bins.reduce((a, b) => a + b.count, 0)).toBe(scores.length);
    expect(c.bins.reduce((a, b) => a + b.pct, 0)).toBe(100);
    expect(c.mean).toBeCloseTo(scores.reduce((a, b) => a + b, 0) / scores.length);
    expect(c.myLevel).toBe(4);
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
    expect(c.bins[5].count).toBe(0);
    expect(c.bins[6].count).toBe(1);
  });
  it('ignores junk in the snapshot', () => {
    const c = compare({ harvestId: 'd1', scoreCounts: { [-3]: 2, 5: -1, 7: 2.9 } as Record<number, number>, mine: null, updatedAt: 0 }, 1);
    expect(c.total).toBe(3);
  });
});

/* ───────── validation ───────── */
describe('result validation', () => {
  it('accepts a correct result', () => expect(validateResult(result([8, 7, 6, 11]))).toBeNull());
  it('rejects negative scores', () => expect(validateResult(result([-1, 0, 0, 0]))).toMatch(/negative/));
  it('rejects seasons that do not add up', () => expect(validateResult(result([1, 1, 1, 1], { correct: 5, aura: 500, rank: rankFor(5).name }))).toMatch(/add up/));
  it('rejects aura that breaks the scoring rules', () => expect(validateResult(result([1, 1, 1, 1], { aura: 9999 }))).toMatch(/aura/));
  it('rejects a rank that does not match', () => expect(validateResult(result([1, 1, 1, 1], { rank: 'The Chosen One' }))).toMatch(/rank/));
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
  it('stores one entry per viewer, retries are no-ops', async () => {
    const { db, docs } = fakeDb();
    const a = new ArtifactDbBackend(db, user('u1'));
    expect(await a.submit(result([5, 5, 5, 5]))).toBe('stored');
    expect(await a.submit(result([5, 5, 5, 5]))).toBe('exists');
    expect(await a.submit(result([9, 9, 9, 9]))).toBe('exists');
    expect(Object.keys((docs.get('stats/d15')!.entries as object))).toHaveLength(1);
    const b = new ArtifactDbBackend(db, user('u2'));
    expect(await b.submit(result([1, 0, 0, 0]))).toBe('stored');
    const s = await a.fetch('d15');
    expect(s.scoreCounts).toEqual({ 20: 1, 1: 1 });
    expect(s.mine).toBe(20);
  });
  it('shared document holds result ids and scores only', async () => {
    const { db, docs } = fakeDb();
    await new ArtifactDbBackend(db, user('secret-user')).submit(result([1, 2, 3, 4]));
    expect(JSON.stringify(docs.get('stats/d15'))).not.toContain('secret-user');
  });
  it('finishes a half-done submission with the same result id', async () => {
    const { db, docs } = fakeDb();
    const r = result([2, 2, 2, 2]);
    docs.set('data/users/u1/d15', { ...r, counted: false });
    expect(await new ArtifactDbBackend(db, user('u1')).submit({ ...r, resultId: 'different-id-123' })).toBe('stored');
    expect(Object.keys(docs.get('stats/d15')!.entries as object)).toEqual([r.resultId]);
  });
  it('waits for another writer’s lease', async () => {
    const { db, docs, leases } = fakeDb();
    leases.set('stats/d15', { holder: 'other', until: Date.now() + 300 });
    expect(await new ArtifactDbBackend(db, user('u1')).submit(result([1, 1, 1, 1]))).toBe('stored');
    expect(docs.get('stats/d15')).toBeTruthy();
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
  it('keeps one anonymous player id per browser', async () => {
    const client = await import('../src/stats/client');
    const a = client.anonymousPlayerId();
    expect(a).toMatch(/^[0-9a-f-]{36}$/);
    expect(client.anonymousPlayerId()).toBe(a);
  });
});
