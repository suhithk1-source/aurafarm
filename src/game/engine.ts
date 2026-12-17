import { AURA_PER_ANSWER, rankFor, SEASONS, type Rank, type Season } from '../config';
import { spellOk } from '../bank/compile';
import type { Category } from '../data/types';
import { looseKey, Matcher } from './matcher';

export interface Answer {
  /** 1-based index across the whole harvest. */
  index: number;
  season: number;
  entityId: string;
  name: string;
  /** ms since the season began (for a checked answer: when it was typed, not when it was confirmed). */
  t: number;
}

/** Outcome of a secondary check: accept, reject, uncertain (no credit), error (checker unavailable). */
export type Verdict = 'a' | 'r' | 'u' | 'e';

export interface Submission {
  /** Season index 0..3. */
  s: number;
  raw: string;
  /** ms since the season began. */
  t: number;
  /** Verdict of the secondary check, once known (answers outside the answer list only). */
  v?: Verdict;
  /** Canonical name the check returned with an accept. */
  c?: string;
}

export type SubmitResult =
  | { type: 'empty' }
  | { type: 'closed' }
  | { type: 'correct'; answer: Answer; corrected: boolean; rankUp: boolean; rank: Rank; complete: boolean }
  | { type: 'incorrect'; name: string }
  | { type: 'duplicate'; name: string }
  | { type: 'ambiguous' }
  | { type: 'unrecognized' }
  /** Not in the answer list: sent for checking. Play continues; `resolve` settles it later. */
  | { type: 'pending'; id: number; name: string };

/** A decision already on record for an answer outside the list (shared by every player). */
export interface Judgement {
  decision: 'accept' | 'reject';
  canonical?: string;
}

/** Judgements by question ID, then by answer key (see looseKey / entity id). */
export type Judgements = Map<string, Map<string, Judgement>>;

export interface PendingAnswer {
  /** Index into `submissions`. */
  id: number;
  season: number;
  key: string;
  name: string;
  raw: string;
  t: number;
}

export class SeasonRound {
  readonly matcher: Matcher;
  readonly used = new Set<string>();
  readonly answers: Answer[] = [];
  readonly validCount: number;
  readonly open: boolean;
  /** Keys awaiting a check in this season (a second identical answer counts as a duplicate). */
  readonly pendingKeys = new Set<string>();
  wrong = 0;
  constructor(readonly season: Season, readonly index: number, readonly category: Category) {
    this.matcher = new Matcher(category);
    this.validCount = category.answers.length;
    this.open = category.mode === 'open' || !!category.words;
  }
  get complete() {
    // An open question has no complete list, so it never "completes".
    return !this.open && this.used.size >= this.validCount;
  }
}

export interface EngineOptions {
  /** Answers outside the list can be checked (a validator is available). Otherwise they are "not recognized". */
  checking?: boolean;
  judgements?: Judgements;
}

const titleCase = (s: string) => s.trim().replace(/\s+/g, ' ').replace(/^./, (c) => c.toUpperCase());

/**
 * Pure, deterministic game logic for one daily harvest: four seasons, cumulative aura.
 * Timekeeping lives outside; the engine is fed (season, input, time) and can be replayed
 * from a list of submissions to restore a game after reload.
 *
 * Answers on the answer list are judged at once. On open questions an unlisted answer becomes
 * *pending*: the caller asks the validator and calls `resolve`, which credits the season and time
 * the answer was typed in. A pending answer never blocks input or the timer.
 */
export class HarvestEngine {
  readonly rounds: SeasonRound[];
  readonly answers: Answer[] = [];
  readonly submissions: Submission[] = [];
  readonly pending = new Map<number, PendingAnswer>();
  private checking: boolean;
  private judgements: Judgements;

  constructor(categories: Category[], opts: EngineOptions = {}) {
    if (categories.length !== SEASONS.length) throw new Error('A harvest needs one category per season');
    this.rounds = categories.map((c, i) => new SeasonRound(SEASONS[i], i, c));
    this.checking = !!opts.checking;
    this.judgements = opts.judgements ?? new Map();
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

  /** Turn checking on or off (e.g. when the validator turns out to be unreachable). */
  setChecking(on: boolean) {
    this.checking = on;
  }

  /** Add decisions on record (fetched at game start). */
  addJudgements(j: Judgements) {
    for (const [q, m] of j) {
      const mine = this.judgements.get(q) ?? new Map();
      for (const [k, v] of m) mine.set(k, v);
      this.judgements.set(q, mine);
    }
  }

  private credit(round: SeasonRound, season: number, id: string, name: string, t: number, corrected: boolean): SubmitResult {
    const before = this.rank.level;
    round.used.add(id);
    const answer: Answer = { index: this.answers.length + 1, season, entityId: id, name, t };
    round.answers.push(answer);
    this.answers.push(answer);
    const rank = this.rank;
    return { type: 'correct', answer, corrected, rankUp: rank.level > before, rank, complete: round.complete };
  }

  submit(season: number, raw: string, t: number): SubmitResult {
    const round = this.rounds[season];
    if (!round) return { type: 'closed' };
    const input = raw.trim().slice(0, 80);
    if (!input) return { type: 'empty' };
    if (round.complete) return { type: 'closed' };
    const subId = this.submissions.length;
    this.submissions.push({ s: season, raw: input, t });
    const m = round.matcher.match(input);
    const spell = round.category.spell;

    if (m.kind === 'none') {
      if (spell && !spellOk(spell, input)) {
        round.wrong++;
        return { type: 'incorrect', name: '' };
      }
      if (!round.open || !/[a-z]/i.test(input)) {
        round.wrong++;
        return { type: 'unrecognized' };
      }
      return this.unlisted(round, subId, `raw:${looseKey(input)}`, titleCase(input), input, t);
    }

    let entity;
    let corrected = false;
    if (m.kind === 'fanout') {
      entity = m.entities.find((e) => !round.used.has(e.id));
      if (!entity) return { type: 'duplicate', name: m.entities.map((e) => e.name).join(' & ') };
    } else if (m.kind === 'ambiguous') {
      if (m.entities.every((e) => e.status === 'invalid')) {
        round.wrong++;
        return m.fuzzy ? { type: 'unrecognized' } : { type: 'incorrect', name: '' };
      }
      if (m.fuzzy) return (round.wrong++, { type: 'unrecognized' });
      // "Congo" or "New York" names two right answers exactly: count one, then the other.
      const valid = m.entities.filter((e) => e.status === 'valid');
      if (valid.length !== m.entities.length) return { type: 'ambiguous' };
      entity = valid.find((e) => !round.used.has(e.id));
      if (!entity) return { type: 'duplicate', name: valid.map((e) => e.name).join(' & ') };
    } else {
      entity = m.entity;
      corrected = m.corrected;
    }

    if (entity.status === 'invalid') {
      round.wrong++;
      return { type: 'incorrect', name: entity.name };
    }
    if (round.used.has(entity.id)) return { type: 'duplicate', name: entity.name };
    if (entity.status === 'unknown') return this.unlisted(round, subId, entity.id, entity.name, input, t);
    return this.credit(round, season, entity.id, entity.name, t, corrected);
  }

  /** An answer the list doesn't settle: use a decision on record, else hand it to the checker. */
  private unlisted(round: SeasonRound, subId: number, key: string, name: string, raw: string, t: number): SubmitResult {
    if (round.used.has(key) || round.pendingKeys.has(key)) return { type: 'duplicate', name };
    const known = this.judgements.get(round.category.id)?.get(key);
    if (known) {
      const sub = this.submissions[subId];
      sub.v = known.decision === 'accept' ? 'a' : 'r';
      if (known.decision === 'reject') {
        round.wrong++;
        return { type: 'incorrect', name };
      }
      return this.accept(round, sub, key, known.canonical ?? name, false);
    }
    if (!this.checking) {
      round.wrong++;
      return { type: 'unrecognized' };
    }
    round.pendingKeys.add(key);
    this.pending.set(subId, { id: subId, season: round.index, key, name, raw, t });
    return { type: 'pending', id: subId, name };
  }

  /** Credit an accepted answer once, under the name the checker gave it if that names a known thing. */
  private accept(round: SeasonRound, sub: Submission, key: string, canonical: string, corrected: boolean): SubmitResult {
    let id = key;
    let name = titleCase(canonical);
    const m = round.matcher.match(canonical);
    if (m.kind === 'match' && m.entity.status !== 'invalid') {
      id = m.entity.id;
      name = m.entity.name;
    } else if (key.startsWith('raw:')) {
      id = `raw:${looseKey(canonical)}`;
    }
    if (round.used.has(id) || round.used.has(key)) return { type: 'duplicate', name };
    round.used.add(key);
    return this.credit(round, sub.s, id, name, sub.t, corrected);
  }

  /**
   * Settle a pending answer. An accept credits the season and time it was typed in (never twice:
   * a canonical name that is already credited counts as a duplicate). Anything else earns nothing.
   */
  resolve(id: number, verdict: Verdict, canonical?: string): SubmitResult | null {
    const p = this.pending.get(id);
    if (!p) return null;
    this.pending.delete(id);
    const round = this.rounds[p.season];
    round.pendingKeys.delete(p.key);
    const sub = this.submissions[id];
    sub.v = verdict;
    if (verdict !== 'a') {
      round.wrong++;
      return verdict === 'r' ? { type: 'incorrect', name: p.name } : { type: 'unrecognized' };
    }
    const c = canonical?.trim().slice(0, 80) || p.name;
    if (canonical) sub.c = c;
    return this.accept(round, sub, p.key, c, true);
  }

  /** Give up on every pending answer (no credit), e.g. when the checker can't be reached in time. */
  settleAll(verdict: Verdict = 'e') {
    for (const id of [...this.pending.keys()]) this.resolve(id, verdict);
  }

  static replay(categories: Category[], subs: Submission[], opts: EngineOptions = {}): HarvestEngine {
    // Recorded verdicts replay exactly, whatever the checker would say today.
    const e = new HarvestEngine(categories, { ...opts, checking: true });
    for (const s of subs) {
      const r = e.submit(s.s, s.raw, s.t);
      if (r.type === 'pending' && s.v) e.resolve(r.id, s.v, s.c);
    }
    e.checking = !!opts.checking;
    return e;
  }
}
