import { slug } from '../data/build';
import type { Category, Entity } from '../data/types';
import { compact, normalize, singularForms } from '../game/normalize';
import { lexicon, type LexEntry } from './lexicon';
import type { QuestionDef, Spell } from './types';

/** The letters of a name: lowercase a–z only (spaces, hyphens, apostrophes and accents dropped). */
export const lettersOf = (name: string) => normalize(name).replace(/[^a-z]/g, '');

/** Does a typed name satisfy a spelling rule? */
export function spellOk(spell: Spell, name: string): boolean {
  const n = normalize(name);
  const L = n.replace(/[^a-z]/g, '');
  if (!L) return false;
  const words = n.split(' ').filter(Boolean).length;
  if (spell.letters !== undefined && L.length !== spell.letters) return false;
  if (spell.start && !L.startsWith(spell.start)) return false;
  if (spell.end && !L.endsWith(spell.end)) return false;
  if (spell.has && !spell.has.every((h) => L.includes(h))) return false;
  if (spell.lacks && spell.lacks.some((h) => L.includes(h))) return false;
  if (spell.double && !/(.)\1/.test(L)) return false;
  if (spell.vowels2 && !/[aeiou]{2}/.test(L)) return false;
  if (spell.words !== undefined && words !== spell.words) return false;
  if (spell.oneWord && (words !== 1 || /[-\s]/.test(name.trim()))) return false;
  return true;
}

/** "Name — reason" → entity (the reason is for reviewers; players see only the name). */
export function rejectEntity(line: string): Entity {
  const name = line.split(' — ')[0].trim();
  const [canonical, ...aliases] = name.split('|').map((s) => s.trim());
  return { id: slug(canonical), name: canonical, aliases };
}

const plain = (e: LexEntry): Entity => ({ id: e.id, name: e.name, aliases: [...(e.aliases ?? [])] });

/**
 * Split an entity by a spelling rule: the names that pass stay with the entity (so "Hippo" counts
 * as a five-letter animal while "Hippopotamus" does not), the rest become a recognised wrong answer.
 */
function splitBySpell(e: Entity, spell: Spell): { pass?: Entity; fail?: Entity } {
  const names = [e.name, ...(e.aliases ?? [])];
  const ok = names.filter((n) => spellOk(spell, n));
  const bad = names.filter((n) => !spellOk(spell, n));
  return {
    // A renamed answer ("Foam" kept only as "Spray foam") takes its new name's id: ids are slugs.
    pass: ok.length ? { id: ok[0] === e.name ? e.id : slug(ok[0]), name: ok[0].replace(/^./, (c) => c.toUpperCase()), aliases: ok.slice(1) } : undefined,
    fail: bad.length ? { id: `${e.id}~`, name: bad[0], aliases: bad.slice(1) } : undefined,
  };
}

/** Comparison keys for a name: its compact form plus singular forms ("coins" ~ "coin"). */
function keysOf(name: string): string[] {
  const n = normalize(name);
  return [...new Set([n, ...singularForms(n)].map(compact).filter(Boolean))];
}

/** "Pizza (fresh)" → "Pizza": parentheses hold notes for reviewers, not names. */
const clean = (name: string) => name.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();

interface Slot {
  e: Entity;
  status: 'valid' | 'invalid' | 'unknown';
}

/** Compile a question definition into the matcher's category shape. */
export function compile(def: QuestionDef): Category {
  const accept = def.accept;
  const require = def.require ?? [];
  const untagged = def.untagged ?? (def.mode === 'closed' ? 'invalid' : 'unknown');
  const slots: Slot[] = [];
  const byCanon = new Map<string, Slot>();
  const byAny = new Map<string, Slot>();

  const index = (slot: Slot, name: string, canonical: boolean) => {
    for (const k of keysOf(name)) {
      if (canonical && !byCanon.has(k)) byCanon.set(k, slot);
      if (!byAny.has(k)) byAny.set(k, slot);
    }
  };
  const addNames = (slot: Slot, names: string[]) => {
    const have = new Set([slot.e.name, ...(slot.e.aliases ?? [])].map((n) => compact(normalize(n))));
    for (const n of names) {
      if (!n || have.has(compact(normalize(n)))) continue;
      slot.e.aliases = [...(slot.e.aliases ?? []), n];
      have.add(compact(normalize(n)));
      index(slot, n, false);
    }
  };

  // 1. Lexicon entries. The same thing listed twice (two lexicons, or singular and plural) merges.
  for (const lex of def.from ?? []) {
    for (const le of lex.entries) {
      const ok = (!accept || accept.some((t) => le.tags.has(t))) && require.every((t) => le.tags.has(t));
      const status = ok ? 'valid' : untagged === 'invalid' ? 'invalid' : 'unknown';
      const dup = keysOf(le.name).map((k) => byCanon.get(k)).find(Boolean);
      if (dup) {
        if (status === 'valid' || (status === 'invalid' && dup.status === 'unknown')) dup.status = status;
        addNames(dup, [le.name, ...(le.aliases ?? [])]);
        continue;
      }
      const slot: Slot = { e: { id: le.id, name: le.name, aliases: [...(le.aliases ?? [])] }, status };
      slots.push(slot);
      index(slot, le.name, true);
      for (const a of slot.e.aliases ?? []) index(slot, a, false);
    }
  }

  // 2. Question-specific answers and rejections. One that names a lexicon entry settles that entry.
  const settle = (names: string[], status: 'valid' | 'invalid') => {
    const hit = names.flatMap(keysOf).map((k) => byCanon.get(k) ?? byAny.get(k)).find(Boolean);
    if (hit) {
      // A rejection always wins; an answer never overrides a rejection made for this question.
      if (status === 'invalid' || !hit.status.startsWith('rejected')) hit.status = status;
      addNames(hit, names);
      return hit;
    }
    const slot: Slot = { e: { id: slug(names[0]), name: names[0], aliases: names.slice(1) }, status };
    slots.push(slot);
    for (const [i, n] of names.entries()) index(slot, n, i === 0);
    return slot;
  };
  const rejected = new Set<Slot>();
  for (const r of def.rejects ?? []) {
    // Each name is its own wrong answer: "Guitar | violin — strings" must not show violin as Guitar.
    const e = rejectEntity(r);
    for (const n of [e.name, ...(e.aliases ?? [])].map(clean).filter(Boolean)) {
      rejected.add(settle([n.replace(/^./, (c) => c.toUpperCase())], 'invalid'));
    }
  }
  if (def.extra) {
    for (const e of lexicon(`${def.id}-extra`, def.extra).entries) {
      const names = [e.name, ...(e.aliases ?? [])].map(clean).filter(Boolean);
      const hit = names.flatMap(keysOf).map((k) => byCanon.get(k) ?? byAny.get(k)).find(Boolean);
      if (hit && rejected.has(hit)) continue;
      settle(names, 'valid');
    }
  }

  // 3. Spelling rules split each entry by name; then sort into the matcher's three lists.
  const valid: Entity[] = [];
  const decoys: Entity[] = [];
  const unknowns: Entity[] = [];
  const ids = new Set<string>();
  const unique = (e: Entity) => {
    while (ids.has(e.id)) e = { ...e, id: `${e.id}-` };
    ids.add(e.id);
    return e;
  };
  for (const { e: raw, status } of slots) {
    let e = raw;
    if (def.spell && status !== 'invalid') {
      const { pass, fail } = splitBySpell(e, def.spell);
      if (fail) decoys.push(unique(fail));
      if (!pass) continue;
      e = pass;
    }
    (status === 'valid' ? valid : status === 'invalid' ? decoys : unknowns).push(unique(e));
  }

  return {
    id: def.id,
    prompt: def.prompt,
    criteria: def.criteria,
    domain: 'general',
    answers: valid,
    decoys,
    unknowns: def.mode === 'open' ? unknowns : [],
    mode: def.mode,
    spell: def.spell,
    fuzzy: def.fuzzy,
    sources: def.sources ?? [],
    snapshot: '2026-12-16',
  };
}
