import type { Lexicon } from './lexicon';

/** Topic tags for organising the bank (a question may carry several). */
export type Topic =
  | 'objects' | 'creative' | 'household' | 'words' | 'geography' | 'entertainment' | 'animals'
  | 'food' | 'sports' | 'science' | 'technology' | 'travel' | 'professions' | 'people' | 'nature';

/**
 * Spelling constraints, judged on the letters of the name the player typed (spaces, hyphens,
 * apostrophes and accents ignored; the singular form is used when the player typed a plural).
 */
export interface Spell {
  letters?: number;
  start?: string;
  end?: string;
  /** Must contain every one of these letter sequences. */
  has?: string[];
  /** Must contain none of these letters. */
  lacks?: string[];
  /** Contains the same letter twice in a row. */
  double?: boolean;
  /** Contains two vowels in a row (a, e, i, o, u). */
  vowels2?: boolean;
  /** Number of words in the name. */
  words?: number;
  /** A single word (no spaces or hyphens). */
  oneWord?: boolean;
}

export interface QuestionDef {
  /** Stable unique ID. Never reuse an ID for a different question. */
  id: string;
  /** Player-facing prompt, e.g. "Name something that has a handle". */
  prompt: string;
  topics: Topic[];
  /**
   * Questions in the same family are near-identical in feel (two flag questions, two "made of"
   * questions). The scheduler keeps a family to one question per day and spaces them out.
   */
  family: string;
  /** thinking: open, creative recall anyone can attempt. knowledge: leans on what you know. */
  kind: 'thinking' | 'knowledge';
  /** 1 easy … 3 hard (how quickly an average player runs dry). */
  difficulty: 1 | 2 | 3;
  /**
   * closed: the answer list is complete; anything else is wrong (no AI).
   * open: the list is a strong starting bank; unlisted answers go to secondary validation.
   */
  mode: 'closed' | 'open';
  /** Detailed eligibility rules: the source of truth for edge cases and for the validator. */
  criteria: string;
  /** Where answers come from: lexicon entries carrying any of `accept` tags (all of `require`). */
  from?: Lexicon[];
  accept?: string[];
  /** Entries must carry every one of these tags too. */
  require?: string[];
  /** Answers only this question needs, in lexicon text format ("Name | alias : "). */
  extra?: string;
  /** Recognised but wrong for this question (shown as "Not quite"): names, with an optional reason after " — ". */
  rejects?: string[];
  /** For questions about a whole lexicon whose untagged entries are definite non-answers. */
  untagged?: 'invalid' | 'unknown';
  spell?: Spell;
  /** Fuzzy autocorrect (default on). Off for word questions, where a near-miss is another word. */
  fuzzy?: boolean;
  /** Use a word list from ./words (loaded on demand) instead of a lexicon. */
  dictionary?: string;
  /** Estimated size of the full answer pool, for planning ("200+", "21"). */
  pool: string;
  sources?: string[];
  /** Legacy category to reuse as-is (from src/data). */
  legacy?: string;
  /** Narrow pools: never two in one day. */
  narrow?: boolean;
  enabled?: boolean;
  /** Review notes: why disabled, known edge cases. */
  note?: string;
}
