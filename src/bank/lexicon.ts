import { slug } from '../data/build';
import type { Entity } from '../data/types';
import { compact, normalize, singularForms } from '../game/normalize';

/**
 * A lexicon is a shared, tagged list of things (objects, foods, animals…). Questions select
 * their answers from a lexicon by tag, so one well-maintained entry serves many questions.
 *
 * Text format, one entry per line:
 *
 *     Name | alias | alias : tag tag tag
 *
 * - The first name is canonical (shown to players); aliases are alternate names, spellings and
 *   abbreviations that mean the same thing (TV | television). Plurals need no alias.
 * - Tags are lowercase words; a question lists the tags it accepts.
 * - Blank lines and lines starting with # are ignored.
 */
export interface LexEntry extends Entity {
  tags: Set<string>;
}

export interface Lexicon {
  name: string;
  entries: LexEntry[];
  byId: Map<string, LexEntry>;
}

export function lexicon(name: string, ...texts: string[]): Lexicon {
  const entries: LexEntry[] = [];
  const byId = new Map<string, LexEntry>();
  // Every name and alias (and its singular), so "Office chair : spin" joins "Chair | office chair".
  const byKey = new Map<string, LexEntry>();
  const keys = (name: string) => {
    const n = normalize(name);
    return [n, ...singularForms(n)].map(compact);
  };
  const remember = (e: LexEntry, name: string) => {
    for (const k of keys(name)) if (k && !byKey.has(k)) byKey.set(k, e);
  };
  for (const text of texts) {
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const colon = line.lastIndexOf(':');
      const names = (colon >= 0 ? line.slice(0, colon) : line).split('|').map((s) => s.trim()).filter(Boolean);
      const tags = colon >= 0 ? line.slice(colon + 1).trim().split(/\s+/).filter(Boolean) : [];
      const [canonical, ...aliases] = names;
      const id = slug(canonical);
      const prev = byId.get(id) ?? keys(canonical).map((k) => byKey.get(k)).find(Boolean);
      if (prev) {
        // The same thing listed twice (e.g. in two sections): merge names and tags.
        for (const a of [canonical, ...aliases]) {
          if (a !== prev.name && !prev.aliases!.includes(a)) prev.aliases!.push(a);
          remember(prev, a);
        }
        for (const t of tags) prev.tags.add(t);
        continue;
      }
      const e: LexEntry = { id, name: canonical, aliases, tags: new Set(tags) };
      entries.push(e);
      byId.set(id, e);
      for (const n of names) remember(e, n);
    }
  }
  return { name, entries, byId };
}

/** Entries carrying any of the given tags. */
export function tagged(lex: Lexicon, tags: string[]): LexEntry[] {
  return lex.entries.filter((e) => tags.some((t) => e.tags.has(t)));
}
