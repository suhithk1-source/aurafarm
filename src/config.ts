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
  minCorrect: number;
}

/** Correct answers (across all four seasons) needed for each new rank. */
export const ANSWERS_PER_RANK = 5;

/** A new rank every five correct answers. The Chosen One at 40+. */
export const RANKS: Rank[] = [
  'Aura Bankruptcy',
  'Aura Peasant',
  'Aura Apprentice',
  'Aura Harvester',
  'Aura Merchant',
  'Aura Lord',
  'Aura Emperor',
  'Aura Messiah',
  'The Chosen One',
].map((name, level) => ({ level, name, minCorrect: level * ANSWERS_PER_RANK }));

/** Correct answers needed to reach the top rank (40). */
export const TOP_RANK_AT = RANKS[RANKS.length - 1].minCorrect;

export function rankFor(correct: number): Rank {
  let r = RANKS[0];
  for (const x of RANKS) if (correct >= x.minCorrect) r = x;
  return r;
}

/** 0..1 progress toward the next rank. */
export function rankProgress(correct: number): number {
  const r = rankFor(correct);
  const next = RANKS[r.level + 1];
  return next ? (correct - r.minCorrect) / (next.minCorrect - r.minCorrect) : 1;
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

