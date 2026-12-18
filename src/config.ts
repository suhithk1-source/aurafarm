/** Central game configuration. Everything here is safe to tune for playtesting. */

/** The one season sequence every system (gameplay, UI, audio, rendering, persistence) reads. */
export const SEASONS = ['fall', 'winter', 'spring', 'summer'] as const;
export type Season = (typeof SEASONS)[number];
export const SEASON_LABEL: Record<Season, string> = {
  fall: 'Fall',
  winter: 'Winter',
  spring: 'Spring',
  summer: 'Summer',
};

/** Active play time per season, in ms. Transitions never count against it. */
export const SEASON_MS = 30_000;
/** Seasonal transition length (between rounds). */
export const TRANSITION_MS = 1_150;
export const TRANSITION_MS_REDUCED = 700;
/** Opening descent before Fall begins. */
export const DESCENT_MS = 2_000;
/** When a category is fully answered, the season ends this long after the last answer. */
export const COMPLETE_HOLD_MS = 1_100;

export const AURA_PER_ANSWER = 100;

export interface Rank {
  level: number;
  name: string;
  /**
   * Lowest percentile (0–100) that earns this rank, compared with everyone else who finished
   * the same Daily Harvest. null for Aura Bankruptcy, which means zero correct answers.
   */
  minPercentile: number | null;
  /** Compact label for charts, e.g. "10–25". */
  short: string;
  /** Long form, e.g. "10th–25th percentile". */
  range: string;
}

/**
 * Ranks are relative: a player's total correct answers (all four seasons, no weighting) is
 * placed among everyone who completed the same Daily Harvest. Each entry is the lower bound;
 * a rank runs up to the next one's bound.
 */
export const RANKS: Rank[] = (
  [
    ['Aura Bankruptcy', null, '0', 'Zero correct answers'],
    ['Aura Peasant', 0, '<10', 'Below the 10th percentile'],
    ['Aura Apprentice', 10, '10–25', '10th–25th percentile'],
    ['Aura Harvester', 25, '25–50', '25th–50th percentile'],
    ['Aura Merchant', 50, '50–70', '50th–70th percentile'],
    ['Aura Lord', 70, '70–85', '70th–85th percentile'],
    ['Aura Emperor', 85, '85–95', '85th–95th percentile'],
    ['Aura Messiah', 95, '95–99', '95th–99th percentile'],
    ['The Chosen One', 99, '99+', '99th percentile and above'],
  ] as const
).map(([name, minPercentile, short, range], level) => ({ level, name, minPercentile, short, range }));

/**
 * The rank for a total score, given how it compares with the other finishers of the same
 * Daily Harvest: `below` scored strictly less, `equal` scored the same (the player excluded),
 * out of `others`. The percentile counts half of the ties, so identical scores always share a
 * percentile and a rank. Integer arithmetic only, so a boundary is never missed by rounding.
 * Returns null when a score above zero has no one to be compared with (rank pending).
 */
export function rankFor(correct: number, below: number, equal: number, others: number): Rank | null {
  if (correct <= 0) return RANKS[0];
  if (others <= 0) return null;
  // percentile = 100 × (below + equal / 2) / others  ≥  min   ⇔   100 × (2·below + equal) ≥ 2 · min · others
  const lhs = 100 * (2 * below + equal);
  let r = RANKS[1];
  for (const x of RANKS) if (x.minPercentile !== null && lhs >= 2 * x.minPercentile * others) r = x;
  return r;
}

/** The percentile (0–100, unrounded) that rankFor uses, or null without others. */
export function percentileOf(below: number, equal: number, others: number): number | null {
  return others > 0 ? (100 * (below + equal / 2)) / others : null;
}

/** Conservative fuzzy-matching thresholds (ported from v1, unchanged). */
export const MATCHER = {
  /** Inputs shorter than this never fuzzy-match ("int" is never Interstellar). */
  minFuzzyLength: 4,
  /** Max Damerau-Levenshtein distance allowed, by input length (compact form, no spaces). */
  maxDistanceByLength: [
    [3, 0],
    [5, 1],
    [11, 2],
    [Infinity, 3],
  ] as [number, number][],
  minJaroWinkler: 0.85,
  /** Up to this length, the first letter must match. */
  firstLetterStrictUpTo: 6,
  /** Best candidate must beat the runner-up by at least this many edits. */
  minDistanceMargin: 1,
};

/** Daily schedule: Harvest #1 was 1 Dec 2026. Days roll over at 12:00 a.m. New York time (see game/daily). */
export const EPOCH_UTC = Date.UTC(2026, 11, 1);
export const DAY_MS = 86_400_000;

