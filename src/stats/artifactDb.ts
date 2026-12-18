import { dayStartsAt } from '../game/daily';
import type { HarvestResult, StatsBackend, StatsSnapshot, SubmitOutcome } from './types';

/* Minimal shapes of the claude.ai artifact runtime's `db` and `user` capabilities. */
interface Snap { exists: boolean; data(): Record<string, unknown> | undefined }
interface DocRef {
  get(): Promise<Snap>;
  set(d: Record<string, unknown>): Promise<void>;
  update(d: Record<string, unknown>): Promise<void>;
  acquire(o: { holder: string; ttlMs?: number }): Promise<{ acquired: boolean; expiresAt?: string }>;
}
export interface ArtifactDb { doc(path: string): DocRef }
export interface ArtifactUser { id(): Promise<string | null> }

/** Thrown when this viewer may read statistics but not add to them. */
export class ReadOnlyError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Statistics stored in the artifact's own database (claude.ai).
 *
 * Layout:
 *   stats/<harvestId>                    { harvestId, entries: { <resultId>: correct }, late, updatedAt }
 *   data/users/<viewer>/<harvestId>      the viewer's own result (private to them)
 *
 * The shared document holds only random result ids and scores, never who played. Each
 * viewer's private document makes submission idempotent: one counted result per viewer
 * per Daily Harvest, however often the page retries. Writes to the shared document go
 * through a short lease (cooperative; the platform has no transactions) so two finishers
 * can't overwrite each other's entry.
 *
 * Rankings are final once the Daily Harvest closes: a result that arrives later (sent from an
 * offline queue) goes into `late`, so it is ranked against the closed day but doesn't move
 * anyone else's percentile.
 */
export class ArtifactDbBackend implements StatsBackend {
  readonly name = 'artifact-db';
  constructor(
    private db: ArtifactDb,
    private user: ArtifactUser | null,
    /** When a Daily Harvest closes (epoch ms). */
    private closesAt: (harvestId: string) => number = closingTime,
  ) {}

  private async uid() {
    return (await this.user?.id().catch(() => null)) ?? null;
  }

  async submit(r: HarvestResult): Promise<SubmitOutcome> {
    const uid = await this.uid();
    if (!uid) throw new ReadOnlyError('no viewer id');
    const own = this.db.doc(`data/users/${uid}/${r.harvestId}`);
    let resultId = r.resultId;
    try {
      const prev = await own.get();
      if (prev.exists) {
        const d = prev.data()!;
        if (d.counted === true) return 'exists';
        resultId = String(d.resultId ?? resultId);
      } else {
        await own.set({ ...r, resultId, counted: false });
      }
    } catch (e) {
      if ((e as { code?: string }).code === 'invalid_argument') throw new ReadOnlyError('viewer cannot write');
      throw e;
    }

    const shared = this.db.doc(`stats/${r.harvestId}`);
    for (let attempt = 0; attempt < 8; attempt++) {
      const lease = await shared.acquire({ holder: uid, ttlMs: 4000 });
      if (!lease.acquired) {
        const wait = lease.expiresAt ? Date.parse(lease.expiresAt) - Date.now() : 1000;
        await sleep(Math.min(8000, Math.max(250, wait)) + Math.random() * 300);
        continue;
      }
      const snap = await shared.get();
      const cur = snap.exists ? snap.data()! : {};
      const entries = { ...((cur.entries as Record<string, number>) ?? {}) };
      const late = { ...((cur.late as Record<string, number>) ?? {}) };
      if (entries[resultId] === undefined && late[resultId] === undefined) {
        (Date.now() >= this.closesAt(r.harvestId) ? late : entries)[resultId] = r.correct;
        await shared.set({ harvestId: r.harvestId, entries, late, updatedAt: Date.now() });
      }
      // No release verb: renewing our own lease at the 1 s minimum frees it soonest.
      await shared.acquire({ holder: uid, ttlMs: 1000 }).catch(() => undefined);
      await own.update({ counted: true });
      return 'stored';
    }
    throw new Error('statistics busy');
  }

  async fetch(harvestId: string): Promise<StatsSnapshot> {
    const snap = await this.db.doc(`stats/${harvestId}`).get();
    const data = snap.exists ? snap.data()! : null;
    const entries = (data?.entries as Record<string, unknown> | undefined) ?? {};
    const late = (data?.late as Record<string, unknown> | undefined) ?? {};
    const scoreCounts: Record<number, number> = {};
    const count = (v: unknown) => {
      const s = Number(v);
      if (Number.isInteger(s) && s >= 0) scoreCounts[s] = (scoreCounts[s] ?? 0) + 1;
    };
    Object.values(entries).forEach(count);
    let mine: number | null = null;
    const uid = await this.uid();
    if (uid) {
      const own = await this.db.doc(`data/users/${uid}/${harvestId}`).get().catch(() => null);
      const d = own?.exists ? own.data()! : null;
      const id = d ? String(d.resultId) : '';
      if (d && d.counted === true && entries[id] !== undefined) mine = Number(entries[id]);
      else if (d && d.counted === true && late[id] !== undefined) {
        // Sent after closing: compared with the closed day, as one more finisher.
        mine = Number(late[id]);
        count(late[id]);
      }
    }
    return { harvestId, scoreCounts, mine, final: Date.now() >= this.closesAt(harvestId), updatedAt: Date.now() };
  }
}

/** A Daily Harvest closes when the next one opens (12:00 a.m. New York time). */
export function closingTime(harvestId: string): number {
  const day = Number(/^d(\d+)$/.exec(harvestId)?.[1]);
  return Number.isInteger(day) && day >= 1 ? dayStartsAt(day + 1) : Infinity;
}
