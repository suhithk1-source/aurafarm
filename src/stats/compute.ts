import { RANKS, percentileOf, rankFor } from '../config';
import type { StatsSnapshot } from './types';

export interface RankBin {
  level: number;
  name: string;
  /** Compact axis label, e.g. "10–25" or "99+". */
  label: string;
  /** Long form for tooltips, e.g. "10th–25th percentile". */
  range: string;
  count: number;
  /** Whole-number share of completed harvests; the nine always sum to 100 (when total > 0). */
  pct: number;
  /** Unrounded share, 0..1. */
  share: number;
  /** Lowest and highest total score that landed in this rank today, or null if nobody did. */
  scores: [number, number] | null;
}

export interface HarvestComparison {
  harvestId: string;
  /** Completed harvests counted, the player's own included. This is the sample size. */
  total: number;
  /** Other players (total minus the player). */
  others: number;
  below: number;
  equal: number;
  above: number;
  /** 0..100: other players who scored lower, plus half of those tied, out of all others. Null with no others. */
  percentile: number | null;
  /** The percentile as a whole number for display (rounded down, so it never shows a rank boundary early). */
  percentileLabel: number | null;
  /** The player's rank level from their percentile, or null while it is pending (no one else has finished). */
  level: number | null;
  /** A score above zero and no one else to compare with yet. */
  pending: boolean;
  /** The Daily Harvest has closed: these numbers no longer change. Until then they are provisional. */
  final: boolean;
  /** When the Daily Harvest closes (epoch ms). */
  closesAt: number;
  /** Fewest correct answers that reach the player's current rank today. */
  levelFrom: number;
  /** Fewest correct answers that would reach the next rank today, or null at the top or while pending. */
  nextAt: number | null;
  mean: number;
  bins: RankBin[];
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

/** The nine histogram bins, one per rank, taken from the same RANKS table the game uses. */
export function rankBins(): Omit<RankBin, 'count' | 'pct' | 'share' | 'scores'>[] {
  return RANKS.map((r) => ({ level: r.level, name: r.name, label: r.short, range: r.range }));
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

/** "1st", "2nd", "3rd", "11th", "87th"… */
export function ordinal(n: number): string {
  const t = n % 100;
  const s = t >= 11 && t <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${s}`;
}

/**
 * Rank level for every score from 0 to `upTo` against a fixed population (`others`, a score →
 * count map that excludes the player). Ranks only rise with the score.
 */
function levelsAgainst(others: Map<number, number>, upTo: number): number[] {
  let n = 0;
  for (const c of others.values()) n += c;
  const out: number[] = [];
  let below = 0;
  for (let x = 0; x <= upTo; x++) {
    const eq = others.get(x) ?? 0;
    out.push(rankFor(x, below, eq, n)?.level ?? -1);
    below += eq;
  }
  return out;
}

/**
 * Compare one player's score with everyone else who completed the same Daily Harvest.
 * If the store doesn't hold the player's result yet (still playing, offline, read-only viewer),
 * it is added locally so the histogram and totals still include them. Ties share a percentile.
 * `closesAt` is when the Daily Harvest closes; until then every number here is provisional.
 */
export function compare(snapshot: StatsSnapshot, myScore: number, closesAt = Infinity, now = Date.now()): HarvestComparison {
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

  const scores = [...counts.keys()].filter((s) => counts.get(s)! > 0).sort((a, b) => a - b);
  let total = 0;
  let sum = 0;
  for (const s of scores) {
    total += counts.get(s)!;
    sum += s * counts.get(s)!;
  }
  const others = total - 1;

  // Every finisher's rank, from their own percentile among everyone else.
  const binCounts = RANKS.map(() => 0);
  const binScores: ([number, number] | null)[] = RANKS.map(() => null);
  let below = 0;
  let above = 0;
  let cum = 0;
  for (const s of scores) {
    const n = counts.get(s)!;
    const r = rankFor(s, cum, n - 1, others);
    if (r) {
      binCounts[r.level] += n;
      const b = binScores[r.level];
      binScores[r.level] = b ? [b[0], s] : [s, s];
    }
    if (s < myScore) below += n;
    else if (s > myScore) above += n;
    cum += n;
  }
  const equal = (counts.get(myScore) ?? 1) - 1;
  const rank = rankFor(myScore, below, equal, others);
  const percentile = percentileOf(below, equal, others);

  // What today's other scores mean for this player: where their rank starts, and the next one.
  const rest = new Map(counts);
  rest.set(myScore, rest.get(myScore)! - 1);
  const top = (scores[scores.length - 1] ?? 0) + 1;
  const levels = levelsAgainst(rest, Math.max(top, myScore));
  const lvl = rank?.level ?? -1;
  const levelFrom = Math.max(0, levels.indexOf(lvl));
  const next = rank ? levels.findIndex((l) => l > lvl) : -1;

  const pcts = wholePercents(binCounts);
  const bins = rankBins().map((b, i) => ({
    ...b,
    count: binCounts[i],
    pct: pcts[i],
    share: total ? binCounts[i] / total : 0,
    scores: binScores[i],
  }));
  return {
    harvestId: snapshot.harvestId,
    total,
    others,
    below,
    equal,
    above,
    percentile,
    percentileLabel: percentile === null ? null : Math.floor(percentile + 1e-9),
    level: rank?.level ?? null,
    pending: rank === null,
    final: snapshot.final ?? now >= closesAt,
    closesAt,
    levelFrom,
    nextAt: next >= 0 ? next : null,
    mean: total ? sum / total : 0,
    bins,
    myScore,
    updatedAt: snapshot.updatedAt,
    counted: mine !== null,
    first: mine !== null && others === 0,
  };
}
