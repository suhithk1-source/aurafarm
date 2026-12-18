import type { HarvestEngine } from '../game/engine';
import type { DailyRecord } from '../game/storage';
import { ArtifactDbBackend, ReadOnlyError, type ArtifactDb, type ArtifactUser } from './artifactDb';
import { MemoryBackend } from './memory';
import { RejectedError, createSupabaseBackend } from './supabase';
import { SCORING_VERSION, harvestIdForDay, type HarvestResult, type StatsBackend } from './types';
import { validateResult } from './validate';

const QUEUE_KEY = 'aurafarm:v2:stats-queue';
const SENT_KEY = 'aurafarm:v2:stats-sent';
const PLAYER_KEY = 'aurafarm:v2:player';
/** The last result sent for each harvest, so it can be sent again if the store loses it. */
const LAST_KEY = 'aurafarm:v2:stats-last';

type SentState = 'stored' | 'exists' | 'readonly' | 'rejected';

const read = <T,>(k: string, d: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(k) ?? 'null') as T) ?? d;
  } catch {
    return d;
  }
};
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage full or blocked: statistics are best-effort */
  }
};

export const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

/** A random, anonymous id for this browser. Never tied to a name or account. */
export function anonymousPlayerId(): string {
  let id = localStorage.getItem(PLAYER_KEY);
  if (!id || !/^[A-Za-z0-9-]{8,64}$/.test(id)) {
    id = newId();
    localStorage.setItem(PLAYER_KEY, id);
  }
  return id;
}

/** The statistics payload for a finished game: totals only, no answers or categories. */
export function resultFromRecord(rec: DailyRecord, engine: HarvestEngine): HarvestResult {
  rec.resultId ??= newId();
  const seasons = engine.rounds.map((r) => r.answers.length) as HarvestResult['seasons'];
  return {
    resultId: rec.resultId,
    harvestId: harvestIdForDay(rec.day),
    day: rec.day,
    harvestKey: rec.harvestId,
    correct: engine.correct,
    aura: engine.aura,
    seasons,
    completedAt: rec.finishedAt ?? Date.now(),
    scoringVersion: SCORING_VERSION,
  };
}

/* ───────── backend selection ───────── */

interface ClaudeRuntime { use(name: string): Promise<unknown> }
let backendP: Promise<StatsBackend | null> | null = null;

async function pickBackend(): Promise<StatsBackend | null> {
  const q = new URLSearchParams(location.search);
  if (q.has('debug') && q.get('stats') === 'mock') {
    const mock = new MemoryBackend(anonymousPlayerId(), 'aurafarm:v2:mock-stats');
    mock.failing = localStorage.getItem('aurafarm:v2:mock-fail') === '1';
    (window as unknown as Record<string, unknown>).__afStats = mock;
    return mock;
  }
  if (q.has('debug') && q.get('stats') === 'off') return null;
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (url && key) {
    return createSupabaseBackend(url, key);
  }
  const claude = (window as unknown as { claude?: ClaudeRuntime }).claude;
  if (claude?.use) {
    const db = (await claude.use('db')) as ArtifactDb | null;
    if (!db) return null;
    const user = (await claude.use('user').catch(() => null)) as ArtifactUser | null;
    return new ArtifactDbBackend(db, user);
  }
  return null;
}

/** The statistics backend for this build and host, or null when there is none. */
export function statsBackend(): Promise<StatsBackend | null> {
  backendP ??= pickBackend().catch(() => null);
  return backendP;
}

/** Tests only. */
export function resetStatsClient() {
  backendP = null;
  flushing = null;
  resent.clear();
}

/* ───────── submission queue ───────── */

export function sentState(harvestId: string): SentState | undefined {
  return read<Record<string, SentState>>(SENT_KEY, {})[harvestId];
}

/**
 * Queue a finished game for submission (kept in localStorage, so it survives being
 * offline or closing the tab) and try to send it now. Safe to call more than once.
 */
export function queueResult(result: HarvestResult) {
  const r = upgradeResult(result);
  if (validateResult(r)) return;
  if (sentState(r.harvestId)) return;
  const q = read<HarvestResult[]>(QUEUE_KEY, []).filter((x) => x.harvestId !== r.harvestId);
  q.push(r);
  write(QUEUE_KEY, q);
  write(LAST_KEY, { ...read<Record<string, HarvestResult>>(LAST_KEY, {}), [r.harvestId]: r });
  void flushQueue();
}

const resent = new Set<string>();

/**
 * The store says it doesn't hold this player's result although it was stored before (the
 * day's results were reset, say). Queue it again, once per page load. True if queued.
 */
export function resendIfMissing(harvestId: string): boolean {
  const state = sentState(harvestId);
  if ((state !== 'stored' && state !== 'exists') || resent.has(harvestId)) return false;
  const last = read<Record<string, HarvestResult>>(LAST_KEY, {})[harvestId];
  if (!last) return false;
  const r = upgradeResult(last);
  resent.add(harvestId);
  const sent = read<Record<string, SentState>>(SENT_KEY, {});
  delete sent[harvestId];
  write(SENT_KEY, sent);
  write(QUEUE_KEY, [...read<HarvestResult[]>(QUEUE_KEY, []).filter((x) => x.harvestId !== harvestId), r]);
  return true;
}

let flushing: Promise<void> | null = null;

/**
 * A result queued under the old fixed-threshold rules (version 2, which carried a rank) is the
 * same game: drop the rank and send it under the current rules rather than lose it.
 */
export function upgradeResult(r: HarvestResult): HarvestResult {
  const old = r as HarvestResult & { rank?: unknown };
  if (old && typeof old === 'object' && old.scoringVersion === 2) {
    const { rank: _rank, ...rest } = old;
    void _rank;
    return { ...rest, scoringVersion: SCORING_VERSION };
  }
  return r;
}

/** Send every queued result. Failures stay queued for the next attempt. */
export function flushQueue(): Promise<void> {
  flushing ??= (async () => {
    const backend = await statsBackend();
    if (!backend) return;
    for (const queued of read<HarvestResult[]>(QUEUE_KEY, [])) {
      const r = upgradeResult(queued);
      let state: SentState | null = null;
      if (validateResult(r)) state = 'rejected';
      else {
        try {
          state = await backend.submit(r);
        } catch (e) {
          if (e instanceof ReadOnlyError) state = 'readonly';
          else if (e instanceof RejectedError) state = 'rejected';
          else break; // offline or busy: keep it and the rest for later
        }
      }
      write(SENT_KEY, { ...read<Record<string, SentState>>(SENT_KEY, {}), [r.harvestId]: state });
      write(QUEUE_KEY, read<HarvestResult[]>(QUEUE_KEY, []).filter((x) => x.harvestId !== r.harvestId));
    }
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

export const pendingResults = () => read<HarvestResult[]>(QUEUE_KEY, []);

if (typeof window !== 'undefined') window.addEventListener('online', () => void flushQueue());
