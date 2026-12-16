/** A single nameable thing (a film, a country, a player…). */
export interface Entity {
  /** Stable canonical ID, unique within its category. Used for duplicate detection. */
  id: string;
  /** Canonical display name shown to the player once recognized. */
  name: string;
  /** Accepted alternative names, abbreviations, spellings and nicknames. */
  aliases?: string[];
}

export type Domain =
  | 'geography'
  | 'sports'
  | 'film'
  | 'music'
  | 'gaming'
  | 'general'
  | 'brands'
  | 'business'
  | 'science'
  | 'history'
  | 'literature'
  | 'language'
  | 'culture'
  | 'usa';

export interface Category {
  id: string;
  /** The prompt shown during play, e.g. "Name movies directed by Christopher Nolan". */
  prompt: string;
  /** Precise eligibility rules — the source of truth for edge cases. */
  criteria: string;
  domain: Domain;
  /** Every valid answer. */
  answers: Entity[];
  /**
   * Recognizable non-answers from the same domain. They let the matcher resolve the
   * player's *intended* entity before judging eligibility, so a real-but-wrong answer is
   * rejected ("Not quite") instead of being fuzzily corrected into a valid one.
   */
  decoys: Entity[];
  /** Index each answer's surname as a low-priority alias (people categories). */
  surnameAliases?: boolean;
  /**
   * Keys that legitimately name several valid answers at once (e.g. "kill bill").
   * Each submission of the key awards the next not-yet-answered entity, in order.
   */
  fanout?: Record<string, string[]>;
  sources: string[];
  /** Date the answer set was verified against its sources. */
  snapshot: string;
  /**
   * closed (default): `answers` is complete and anything else is wrong.
   * open: `answers` is a starting bank; unlisted answers may be valid and go to secondary validation.
   */
  mode?: 'closed' | 'open';
  /** Open sets: recognised things whose eligibility is undecided (sent to secondary validation). */
  unknowns?: Entity[];
  /** Spelling rule checked on the typed name (word and letter questions). */
  spell?: import('../bank/types').Spell;
  /** Fuzzy autocorrect (default true). */
  fuzzy?: boolean;
  /** Plain-text word list (space-separated) of further valid answers, matched exactly. */
  words?: string;
}

export interface Harvest {
  id: string;
  /** Exactly four category IDs, in season order: Fall, Winter, Spring, Summer. */
  categories: [string, string, string, string];
}
