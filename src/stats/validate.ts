import { AURA_PER_ANSWER, RANKS, rankFor } from '../config';
import { SCORING_VERSION, type HarvestResult } from './types';

const MAX_PER_SEASON = 500;

/**
 * Structural checks every backend applies before a result is stored. The Supabase
 * function repeats them server-side (see supabase/migrations), plus a check against the
 * day's real answer counts. Returns an error message, or null when the result is valid.
 */
export function validateResult(r: HarvestResult, maxPerSeason?: readonly number[]): string | null {
  if (!r || typeof r !== 'object') return 'malformed result';
  if (typeof r.resultId !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(r.resultId)) return 'bad result id';
  if (!Number.isInteger(r.day) || r.day < 1 || r.day > 100000) return 'bad day';
  if (r.harvestId !== `d${r.day}`) return 'harvest id does not match day';
  if (typeof r.harvestKey !== 'string' || !/^[a-z]\d{1,6}$/.test(r.harvestKey)) return 'bad harvest key';
  if (!Array.isArray(r.seasons) || r.seasons.length !== 4) return 'need four seasons';
  for (const [i, s] of r.seasons.entries()) {
    if (!Number.isInteger(s) || s < 0) return 'negative or fractional season score';
    if (s > (maxPerSeason?.[i] ?? MAX_PER_SEASON)) return 'season score above the number of valid answers';
  }
  if (!Number.isInteger(r.correct) || r.correct < 0) return 'bad total';
  if (r.seasons.reduce((a, b) => a + b, 0) !== r.correct) return 'seasons do not add up to the total';
  if (r.aura !== r.correct * AURA_PER_ANSWER) return 'aura does not match the scoring rules';
  if (r.rank !== rankFor(r.correct).name || !RANKS.some((x) => x.name === r.rank)) return 'rank does not match the score';
  if (r.scoringVersion !== SCORING_VERSION) return 'unknown scoring version';
  if (!Number.isFinite(r.completedAt) || r.completedAt <= 0) return 'bad completion time';
  return null;
}
