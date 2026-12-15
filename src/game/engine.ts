import { AURA_PER_ANSWER, rankFor, SEASONS, type Rank, type Season } from '../config';
import type { Category } from '../data/types';
import { Matcher } from './matcher';

export interface Answer {
  /** 1-based index across the whole harvest. */
  index: number;
  season: number;
  entityId: string;
  name: string;
  /** ms since the season began. */
  t: number;
}

export interface Submission {
  /** Season index 0..3. */
  s: number;
  raw: string;
  /** ms since the season began. */
  t: number;
}

export type SubmitResult =
  | { type: 'empty' }
  | { type: 'closed' }
  | { type: 'correct'; answer: Answer; corrected: boolean; rankUp: boolean; rank: Rank; complete: boolean }
  | { type: 'incorrect'; name: string }
  | { type: 'duplicate'; name: string }
  | { type: 'ambiguous' }
  | { type: 'unrecognized' };

export class SeasonRound {
  readonly matcher: Matcher;
  readonly used = new Set<string>();
  readonly answers: Answer[] = [];
  readonly validCount: number;
  wrong = 0;
  constructor(readonly season: Season, readonly index: number, readonly category: Category) {
    this.matcher = new Matcher(category);
    this.validCount = category.answers.length;
  }
  get complete() {
    return this.used.size >= this.validCount;
  }
}

/**
 * Pure, deterministic game logic for one daily harvest: four seasons, cumulative aura.
 * Timekeeping lives outside; the engine is fed (season, input, time) and can be replayed
 * from a list of submissions to restore a game after reload.
 */
export class HarvestEngine {
  readonly rounds: SeasonRound[];
  readonly answers: Answer[] = [];
  readonly submissions: Submission[] = [];

  constructor(categories: Category[]) {
    if (categories.length !== SEASONS.length) throw new Error('A harvest needs one category per season');
    this.rounds = categories.map((c, i) => new SeasonRound(SEASONS[i], i, c));
  }

  get correct() {
    return this.answers.length;
  }
  get aura() {
    return this.answers.length * AURA_PER_ANSWER;
  }
  get rank() {
    return rankFor(this.answers.length);
  }

  submit(season: number, raw: string, t: number): SubmitResult {
    const round = this.rounds[season];
    if (!round) return { type: 'closed' };
    const input = raw.trim();
    if (!input) return { type: 'empty' };
    if (round.complete) return { type: 'closed' };
    this.submissions.push({ s: season, raw: input, t });
    const m = round.matcher.match(input);

    if (m.kind === 'none') {
      round.wrong++;
      return { type: 'unrecognized' };
    }
    let entity;
    let corrected = false;
    if (m.kind === 'fanout') {
      entity = m.entities.find((e) => !round.used.has(e.id));
      if (!entity) return { type: 'duplicate', name: m.entities.map((e) => e.name).join(' & ') };
    } else if (m.kind === 'ambiguous') {
      if (m.entities.every((e) => !e.valid)) {
        round.wrong++;
        return m.fuzzy ? { type: 'unrecognized' } : { type: 'incorrect', name: '' };
      }
      return m.fuzzy ? (round.wrong++, { type: 'unrecognized' }) : { type: 'ambiguous' };
    } else {
      entity = m.entity;
      corrected = m.corrected;
    }

    if (!entity.valid) {
      round.wrong++;
      return { type: 'incorrect', name: entity.name };
    }
    if (round.used.has(entity.id)) return { type: 'duplicate', name: entity.name };

    const before = this.rank.level;
    round.used.add(entity.id);
    const answer: Answer = { index: this.answers.length + 1, season, entityId: entity.id, name: entity.name, t };
    round.answers.push(answer);
    this.answers.push(answer);
    const rank = this.rank;
    return { type: 'correct', answer, corrected, rankUp: rank.level > before, rank, complete: round.complete };
  }

  static replay(categories: Category[], subs: Submission[]): HarvestEngine {
    const e = new HarvestEngine(categories);
    for (const s of subs) e.submit(s.s, s.raw, s.t);
    return e;
  }
}
