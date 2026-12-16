import { MATCHER } from '../config';
import type { Category, Entity } from '../data/types';
import { activityForms, compact, digits, editDistance, inputForms, jaroWinkler, looseKey, normalize, variants } from './normalize';

const PRI_CANONICAL = 0;
const PRI_ALIAS = 1;
const PRI_SURNAME = 2;
const NAME_SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv']);

export interface Known extends Entity {
  valid: boolean;
  /** valid: counts. invalid: recognised but wrong. unknown: recognised, eligibility undecided (open questions). */
  status: 'valid' | 'invalid' | 'unknown';
}

export { inputForms, looseKey };

export type MatchResult =
  | { kind: 'none' }
  | { kind: 'match'; entity: Known; method: 'exact' | 'alias' | 'fuzzy'; corrected: boolean }
  | { kind: 'fanout'; entities: Known[] }
  | { kind: 'ambiguous'; entities: Known[]; fuzzy: boolean };

/**
 * Deterministic answer recognition. Resolves what the player *meant* across every entity the
 * category knows about — valid answers and decoys alike — so eligibility is judged on the
 * intended entity, never on a near-miss valid answer.
 *
 * Order: normalize → exact canonical → aliases/abbreviations → surnames (only when unique)
 * → conservative fuzzy match with a confidence margin.
 */
export class Matcher {
  readonly entities: Known[];
  private exact = new Map<string, Map<number, number>>();
  private fuzzyKeys: { key: string; idx: number; pri: number }[] = [];
  private fanout = new Map<string, number[]>();

  private words: Set<string> | null = null;
  private wordText: string | undefined;
  private strict: boolean;
  private fuzzy: boolean;

  constructor(category: Category, private cfg = MATCHER) {
    this.entities = [
      ...category.answers.map((e) => ({ ...e, valid: true, status: 'valid' as const })),
      ...category.decoys.map((e) => ({ ...e, valid: false, status: 'invalid' as const })),
      ...(category.unknowns ?? []).map((e) => ({ ...e, valid: false, status: 'unknown' as const })),
    ];
    this.wordText = category.words;
    // Open questions correct spelling more cautiously: an unfamiliar answer must not be
    // "corrected" into a familiar one. Word questions never autocorrect (a near-miss is another word).
    this.strict = category.mode === 'open';
    this.fuzzy = category.fuzzy !== false;
    const idxById = new Map(this.entities.map((e, i) => [e.id, i]));
    this.entities.forEach((e, i) => {
      this.add(e.name, i, PRI_CANONICAL);
      for (const a of e.aliases ?? []) this.add(a, i, PRI_ALIAS);
    });
    if (category.surnameAliases) this.addSurnames();
    for (const [key, ids] of Object.entries(category.fanout ?? {})) {
      this.fanout.set(compact(normalize(key)), ids.map((id) => {
        const i = idxById.get(id);
        if (i === undefined) throw new Error(`fanout id ${id} missing in ${category.id}`);
        return i;
      }));
    }
  }

  private add(text: string, idx: number, pri: number) {
    const n = normalize(text);
    for (const v of variants(n)) {
      const key = compact(v);
      if (!key) continue;
      // A derived spelling ("batman" from "The Batman") ranks just below the literal one.
      const p = v === n ? pri : pri + 0.5;
      let m = this.exact.get(key);
      if (!m) this.exact.set(key, (m = new Map()));
      m.set(idx, Math.min(m.get(idx) ?? Infinity, p));
      if (key.length >= 3) this.fuzzyKeys.push({ key, idx, pri });
    }
  }

  /** A surname becomes an alias only if no other known entity uses that word in its name. */
  private addSurnames() {
    const tokenOwners = new Map<string, Set<number>>();
    this.entities.forEach((e, i) => {
      for (const t of normalize(e.name).split(' ')) {
        if (!tokenOwners.has(t)) tokenOwners.set(t, new Set());
        tokenOwners.get(t)!.add(i);
      }
    });
    this.entities.forEach((e, i) => {
      if (!e.valid) return;
      const tokens = normalize(e.name).split(' ').filter((t) => !NAME_SUFFIXES.has(t));
      if (tokens.length < 2) return;
      const last = tokens[tokens.length - 1];
      if (last.length < 3) return;
      if (tokenOwners.get(last)!.size > 1) return;
      if (this.exact.has(last)) return;
      this.add(last, i, PRI_SURNAME);
    });
  }

  private maxDistance(len: number): number {
    for (const [upTo, d] of this.cfg.maxDistanceByLength) if (len <= upTo) return d;
    return 0;
  }

  /** A word from the question's word list (dictionary questions). */
  private word(forms: string[]): Known | null {
    if (!this.wordText) return null;
    this.words ??= new Set(this.wordText.split(' '));
    for (const f of forms) {
      if (f.includes(' ') || !this.words.has(f)) continue;
      return { id: `w:${f}`, name: f[0].toUpperCase() + f.slice(1), valid: true, status: 'valid' };
    }
    return null;
  }

  match(input: string): MatchResult {
    const n = normalize(input);
    if (!n) return { kind: 'none' };
    const original = compact(n);

    const forms = inputForms(n);
    for (const [fi, form] of forms.entries()) {
      const r = this.exactMatch(form, original);
      if (r) return fi === 0 || r.kind !== 'match' ? r : { ...r, corrected: r.corrected || fi > 0 };
    }
    const w = this.word(forms);
    if (w) return { kind: 'match', entity: w, method: 'exact', corrected: false };
    // "knit" for Knitting, "painter" for Painting: only when nothing above matched, and never
    // against a dictionary word list (where "knit" must not become "knitting").
    for (const form of activityForms(forms)) {
      const r = this.exactMatch(form, original);
      if (r?.kind === 'match') return { ...r, corrected: true };
    }
    if (!this.fuzzy) return { kind: 'none' };
    return this.fuzzyMatch(original);
  }

  private exactMatch(n: string, original: string): MatchResult | null {
    for (const v of variants(n)) {
      const key = compact(v);
      const fan = this.fanout.get(key);
      if (fan) return { kind: 'fanout', entities: fan.map((i) => this.entities[i]) };
      const hits = this.exact.get(key);
      if (!hits) continue;
      const best = Math.min(...hits.values());
      const idx = [...hits].filter(([, p]) => p === best).map(([i]) => i);
      if (idx.length === 1) {
        const e = this.entities[idx[0]];
        return {
          kind: 'match',
          entity: e,
          method: best < PRI_ALIAS ? 'exact' : 'alias',
          corrected: original !== compact(normalize(e.name)),
        };
      }
      return { kind: 'ambiguous', entities: idx.map((i) => this.entities[i]), fuzzy: false };
    }
    return null;
  }

  private fuzzyMatch(original: string): MatchResult {
    if (original.length < this.cfg.minFuzzyLength) return { kind: 'none' };
    let max = this.maxDistance(original.length);
    if (this.strict) max = original.length <= 5 ? 0 : original.length <= 9 ? Math.min(max, 1) : Math.min(max, 2);
    if (max <= 0) return { kind: 'none' };
    const dig = digits(original);
    const scored = new Map<number, { d: number; jw: number }>();
    for (const f of this.fuzzyKeys) {
      if (Math.abs(f.key.length - original.length) > max) continue;
      if (original.length <= this.cfg.firstLetterStrictUpTo && f.key[0] !== original[0]) continue;
      if (digits(f.key) !== dig) continue;
      const d = editDistance(original, f.key, max);
      if (d > max) continue;
      const jw = jaroWinkler(original, f.key);
      if (jw < (this.strict ? Math.max(this.cfg.minJaroWinkler, 0.9) : this.cfg.minJaroWinkler)) continue;
      const prev = scored.get(f.idx);
      if (!prev || d < prev.d || (d === prev.d && jw > prev.jw)) scored.set(f.idx, { d, jw });
    }
    if (!scored.size) return { kind: 'none' };
    const ranked = [...scored].sort((a, b) => a[1].d - b[1].d || b[1].jw - a[1].jw);
    const [bestIdx, best] = ranked[0];
    const close = ranked.filter(([, s]) => s.d - best.d < this.cfg.minDistanceMargin);
    if (close.length > 1) return { kind: 'ambiguous', entities: close.map(([i]) => this.entities[i]), fuzzy: true };
    return { kind: 'match', entity: this.entities[bestIdx], method: 'fuzzy', corrected: true };
  }
}
