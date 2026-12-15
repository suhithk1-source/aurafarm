import type { HarvestResult, StatsBackend, StatsSnapshot, SubmitOutcome } from './types';

/**
 * In-memory backend used by unit tests and by the browser tests (`?debug&stats=mock`),
 * where it is exposed as `window.__afStats` so a test can add other players' results,
 * simulate an outage and inspect what was stored. Persists to localStorage so a reload
 * sees the same "server".
 */
export class MemoryBackend implements StatsBackend {
  readonly name = 'memory';
  failing = false;
  /** harvestId → playerKey → result */
  rows = new Map<string, Map<string, { correct: number; resultId: string }>>();
  submits = 0;
  fetches = 0;

  constructor(public player: string, private storageKey?: string) {
    if (storageKey) {
      try {
        const raw = JSON.parse(localStorage.getItem(storageKey) ?? '{}') as Record<string, Record<string, { correct: number; resultId: string }>>;
        for (const [h, m] of Object.entries(raw)) this.rows.set(h, new Map(Object.entries(m)));
      } catch {
        /* fresh store */
      }
    }
  }

  private persist() {
    if (!this.storageKey) return;
    const out: Record<string, Record<string, unknown>> = {};
    for (const [h, m] of this.rows) out[h] = Object.fromEntries(m);
    localStorage.setItem(this.storageKey, JSON.stringify(out));
  }

  /** Add another player's completed result (tests only). */
  add(harvestId: string, correct: number, player = `p${Math.random().toString(36).slice(2)}`) {
    if (!this.rows.has(harvestId)) this.rows.set(harvestId, new Map());
    const m = this.rows.get(harvestId)!;
    if (!m.has(player)) m.set(player, { correct, resultId: player });
    this.persist();
  }

  async submit(r: HarvestResult): Promise<SubmitOutcome> {
    this.submits++;
    if (this.failing) throw new Error('offline');
    if (!this.rows.has(r.harvestId)) this.rows.set(r.harvestId, new Map());
    const m = this.rows.get(r.harvestId)!;
    if (m.has(this.player)) return 'exists';
    m.set(this.player, { correct: r.correct, resultId: r.resultId });
    this.persist();
    return 'stored';
  }

  async fetch(harvestId: string): Promise<StatsSnapshot> {
    this.fetches++;
    if (this.failing) throw new Error('offline');
    const scoreCounts: Record<number, number> = {};
    const m = this.rows.get(harvestId) ?? new Map();
    for (const { correct } of m.values()) scoreCounts[correct] = (scoreCounts[correct] ?? 0) + 1;
    return { harvestId, scoreCounts, mine: m.get(this.player)?.correct ?? null, updatedAt: Date.now() };
  }
}
