import { RANKS, rankFor } from '../config';
import type { StatsSnapshot } from './types';

export interface RankBin {
  level: number;
  name: string;
  /** Compact axis label, e.g. "10–14" or "40+". */
  label: string;
  /** Long form for tooltips, e.g. "10–14 correct answers". */
  range: string;
  count: number;
  /** Whole-number share of completed harvests; the nine always sum to 100 (when total > 0). */
  pct: number;
  /** Unrounded share, 0..1. */
  share: number;
}

export interface HarvestComparison {
  harvestId: string;
  /** Completed harvests counted, the player's own included. */
  total: number;
  /** Other players (total minus the player). */
  others: number;
  below: number;
  equal: number;
  above: number;
  /** Share of other players with a strictly lower score, 0..100, or null with no others. */
  percentile: number | null;
  /** Rounded for display; never 100 unless the player beat every other player. */
  percentileLabel: number | null;
  mean: number;
  bins: RankBin[];
  myLevel: number;
  myScore: number;
  updatedAt: number;
  /** The statistics store holds this player's result (not just added locally). */
  counted: boolean;
  /**
   * This player was the first to finish: the store holds their result and no one else's.
   * Never true for a result the store doesn't have, so two players can't both be "first".
   */
  first: boolean;
}

/** The nine histogram bins, taken from the same RANKS table the game uses. */
export function rankBins(): Omit<RankBin, 'count' | 'pct' | 'share'>[] {
  return RANKS.map((r, i) => {
    const next = RANKS[i + 1];
    const label = next ? `${r.minCorrect}–${next.minCorrect - 1}` : `${r.minCorrect}+`;
    return { level: r.level, name: r.name, label, range: `${label} correct answers` };
  });
}

/** Round shares to whole percentages that still add up to 100 (largest remainder). */
export function wholePercents(counts: number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return counts.map(() => 0);
  const raw = counts.map((c) => (c * 100) / total);
  const out = raw.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (left <= 0) break;
    out[i]++;
    left--;
  }
  return out;
}

/** Round a percentile for display without turning "almost everyone" into 100%. */
export function displayPercentile(below: number, others: number): number | null {
  if (others <= 0) return null;
  if (below >= others) return 100;
  const p = Math.round((below * 100) / others);
  if (p >= 100) return 99;
  if (p === 0 && below > 0) return 1;
  return p;
}

/**
 * Compare one player's score with everyone else's for one Daily Harvest.
 * If the store doesn't hold the player's result yet (offline, read-only viewer), it is
 * added locally so the histogram and totals still include them. Ties are not "outgrown".
 */
export function compare(snapshot: StatsSnapshot, myScore: number): HarvestComparison {
  const counts = new Map<number, number>();
  for (const [k, v] of Object.entries(snapshot.scoreCounts)) {
    const s = Number(k);
    const n = Math.floor(Number(v));
    if (!Number.isFinite(s) || s < 0 || !(n > 0)) continue;
    counts.set(Math.floor(s), (counts.get(Math.floor(s)) ?? 0) + n);
  }
  // Make sure the player is counted exactly once, at their own (local, authoritative) score.
  const mine = snapshot.mine;
  if (mine !== null && (counts.get(mine) ?? 0) > 0) {
    if (mine !== myScore) {
      counts.set(mine, counts.get(mine)! - 1);
      counts.set(myScore, (counts.get(myScore) ?? 0) + 1);
    }
  } else {
    counts.set(myScore, (counts.get(myScore) ?? 0) + 1);
  }

  let total = 0;
  let sum = 0;
  let below = 0;
  let above = 0;
  const binCounts = RANKS.map(() => 0);
  for (const [s, n] of counts) {
    total += n;
    sum += s * n;
    if (s < myScore) below += n;
    else if (s > myScore) above += n;
    binCounts[rankFor(s).level] += n;
  }
  const equal = (counts.get(myScore) ?? 1) - 1;
  const others = total - 1;
  const pcts = wholePercents(binCounts);
  const bins = rankBins().map((b, i) => ({ ...b, count: binCounts[i], pct: pcts[i], share: total ? binCounts[i] / total : 0 }));
  return {
    harvestId: snapshot.harvestId,
    total,
    others,
    below,
    equal,
    above,
    percentile: others > 0 ? (below * 100) / others : null,
    percentileLabel: displayPercentile(below, others),
    mean: total ? sum / total : 0,
    bins,
    myLevel: rankFor(myScore).level,
    myScore,
    updatedAt: snapshot.updatedAt,
    counted: mine !== null,
    first: mine !== null && others === 0,
  };
}
