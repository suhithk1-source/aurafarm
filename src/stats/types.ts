/**
 * Shared shapes for daily harvest statistics. Both backends (the claude.ai artifact
 * database and Supabase) speak these, so the UI never knows which one it is talking to.
 */

/**
 * Bump when the scoring rules change, so stored results say which rules they used.
 * 3: ranks come from the percentile among the day's finishers, so a result no longer carries one.
 */
export const SCORING_VERSION = 3;

/** One completed Daily Harvest, as submitted for statistics. No names, no answers. */
export interface HarvestResult {
  /** Random id for this result; reused on every retry so submission is idempotent. */
  resultId: string;
  /** The Daily Harvest it belongs to, e.g. "d15" (one per UTC day). */
  harvestId: string;
  day: number;
  /** The day's category schedule key ("t15", or a legacy "h03"). */
  harvestKey: string;
  correct: number;
  aura: number;
  /** Correct answers per season: Fall, Winter, Spring, Summer. */
  seasons: [number, number, number, number];
  completedAt: number;
  scoringVersion: number;
}

/**
 * What a backend returns for one Daily Harvest: a score histogram (correct answers →
 * number of players), never individual records. `mine` is the caller's own stored score,
 * or null when their result isn't in the store (yet).
 */
export interface StatsSnapshot {
  harvestId: string;
  /** Count of completed harvests per exact correct-answer total. */
  scoreCounts: Record<number, number>;
  mine: number | null;
  /**
   * The Daily Harvest has closed and these counts are frozen (results sent after closing are
   * ranked against them but not added). When a backend doesn't say, the close time decides.
   */
  final?: boolean;
  /** When the backend computed this (epoch ms). */
  updatedAt: number;
}

export type SubmitOutcome = 'stored' | 'exists';

export interface StatsBackend {
  readonly name: string;
  /** Store a completed result once. Resolves 'exists' if this player already has one. */
  submit(result: HarvestResult): Promise<SubmitOutcome>;
  /** Aggregate statistics for one Daily Harvest. */
  fetch(harvestId: string): Promise<StatsSnapshot>;
}

export const harvestIdForDay = (day: number) => `d${day}`;
