// Shared with the answer checker: supabase/functions/_shared/normalize.ts is a copy (npm run validator:sync).
/** Normalize capitalization, accents, punctuation and whitespace. */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[øØ]/g, 'o')
    .replace(/[æÆ]/g, 'ae')
    .replace(/[œŒ]/g, 'oe')
    .replace(/♀/g, ' female')
    .replace(/♂/g, ' male')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\+/g, ' and ')
    .replace(/['’‘`.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Spaceless comparison key. */
export const compact = (s: string) => s.replace(/ /g, '');

/** All the digits in a string; fuzzy matches must agree on them ("Toy Story 3" ≠ "Toy Story 2"). */
export const digits = (s: string) => (s.match(/\d+/g) ?? []).join(',');

/** Harmless spelling variants of a normalized string. */
export function variants(n: string): string[] {
  const out = new Set([n]);
  if (n.startsWith('the ')) out.add(n.slice(4));
  if (n.startsWith('a ')) out.add(n.slice(2));
  for (const v of [...out]) {
    if (/\bst\b/.test(v)) {
      out.add(v.replace(/\bst\b/g, 'saint'));
      out.add(v.replace(/\bst\b/g, 'street'));
    }
    if (/\bsaint\b/.test(v)) out.add(v.replace(/\bsaint\b/g, 'st'));
    if (/\bmt\b/.test(v)) out.add(v.replace(/\bmt\b/g, 'mount'));
    if (/\band\b/.test(v)) out.add(v.replace(/\band\b/g, ' ').replace(/ +/g, ' ').trim());
    if (/\bvs\b/.test(v)) out.add(v.replace(/\bvs\b/g, 'v'));
  }
  return [...out];
}

/** Optimal string alignment (Damerau-Levenshtein) with early exit above `max`. */
export function editDistance(a: string, b: string, max = Infinity): number {
  const n = a.length;
  const m = b.length;
  if (Math.abs(n - m) > max) return max + 1;
  let prev2 = new Array(m + 1).fill(0);
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  let cur = new Array(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1);
      cur[j] = d;
      if (d < rowMin) rowMin = d;
    }
    if (rowMin > max) return max + 1;
    [prev2, prev, cur] = [prev, cur, prev2];
  }
  return prev[m];
}

export function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1;
  const n = a.length;
  const m = b.length;
  if (!n || !m) return 0;
  const range = Math.max(0, Math.floor(Math.max(n, m) / 2) - 1);
  const am = new Array(n).fill(false);
  const bm = new Array(m).fill(false);
  let matches = 0;
  for (let i = 0; i < n; i++) {
    for (let j = Math.max(0, i - range); j < Math.min(m, i + range + 1); j++) {
      if (!bm[j] && a[i] === b[j]) {
        am[i] = bm[j] = true;
        matches++;
        break;
      }
    }
  }
  if (!matches) return 0;
  let t = 0;
  let k = 0;
  for (let i = 0; i < n; i++) {
    if (!am[i]) continue;
    while (!bm[k]) k++;
    if (a[i] !== b[k]) t++;
    k++;
  }
  const jaro = (matches / n + matches / m + (matches - t / 2) / matches) / 3;
  let p = 0;
  while (p < 4 && a[p] === b[p]) p++;
  return jaro + p * 0.1 * (1 - jaro);
}

const IRREGULAR: Record<string, string> = {
  people: 'person', children: 'child', men: 'man', women: 'woman', feet: 'foot', teeth: 'tooth',
  mice: 'mouse', geese: 'goose', oxen: 'ox', cacti: 'cactus', fungi: 'fungus', knives: 'knife',
  leaves: 'leaf', wolves: 'wolf', loaves: 'loaf', halves: 'half', shelves: 'shelf', scarves: 'scarf',
  calves: 'calf', lives: 'life', wives: 'wife', thieves: 'thief', hooves: 'hoof', elves: 'elf',
};

/**
 * Possible singular forms of a normalized phrase (its last word changes). Over-generates on
 * purpose ("cookies" → cookie, cooky): a form only counts if it names something the game knows.
 */
export function singularForms(n: string): string[] {
  const i = n.lastIndexOf(' ');
  const head = i >= 0 ? n.slice(0, i + 1) : '';
  const w = n.slice(i + 1);
  const out: string[] = [];
  if (IRREGULAR[w]) out.push(IRREGULAR[w]);
  else if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) {
    out.push(w.slice(0, -1));
    if (/(ses|xes|zes|ches|shes|oes)$/.test(w)) out.push(w.slice(0, -2));
    if (w.endsWith('ies') && w.length > 4) out.push(`${w.slice(0, -3)}y`);
    if (w.endsWith('ves')) out.push(`${w.slice(0, -3)}f`, `${w.slice(0, -3)}fe`);
  }
  return out.map((s) => head + s);
}

/** Leading words that describe a thing without changing what it is ("big red mug" is a mug). */
const MODIFIERS = new Set([
  'a', 'an', 'the', 'some', 'my', 'your', 'any', 'one', 'two', 'three', 'many',
  'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'black', 'white', 'brown', 'gray', 'grey',
  'big', 'large', 'small', 'little', 'tiny', 'huge', 'giant', 'mini', 'tall', 'short', 'long',
  'old', 'new', 'cute', 'nice', 'cool', 'fancy', 'cheap', 'broken', 'dirty', 'clean', 'shiny', 'regular', 'normal',
  'playing', 'doing', 'going',
]);
/** Generic words players add around a name: "oak tree", "the Amazon river", "rigatoni pasta". */
const HEADS = new Set(['tree', 'trees', 'river', 'pasta', 'noodle', 'noodles', 'bread', 'flower', 'flowers']);
/** Titles players put before a character's name: "Princess Ariel" is Ariel. */
const TITLES = new Set(['king', 'queen', 'prince', 'princess', 'emperor', 'empress', 'lord', 'lady', 'sir']);
function stripHeads(n: string): string {
  const w = n.split(' ');
  if (w.length < 2) return '';
  if (HEADS.has(w[w.length - 1])) return w.slice(0, -1).join(' ');
  if (w[0] === 'river' || TITLES.has(w[0])) return w.slice(1).join(' ');
  return '';
}
const OF_PHRASES = /^(a |an |the )?(pair|piece|bottle|box|bag|can|jar|cup|glass|set|bunch|slice|bowl|packet|pack|tube|roll|stick|bar|loaf|sheet|stack|pile) of /;

/** The phrase with leading descriptive words removed, or '' when nothing was removed. */
export function stripModifiers(n: string): string {
  let s = n.replace(OF_PHRASES, '');
  const words = s.split(' ');
  let k = 0;
  while (k < words.length - 1 && MODIFIERS.has(words[k])) k++;
  s = words.slice(k).join(' ');
  return s !== n ? s : '';
}

const VOWEL = /[aeiou]/;
/** A short word ending consonant-vowel-consonant doubles its last letter: knit → knitting. */
const doubles = (w: string) => /[^aeiou][aeiou][bdgklmnprt]$/.test(w) && w.length <= 5;

/**
 * Other forms of the last word as an activity, a doer or a verb: "knit" ↔ "knitting",
 * "bake" ↔ "baking", "swim" ↔ "swimming", "farmer" ↔ "farming". Over-generates on purpose:
 * a form only counts if it is an answer the question lists.
 */
export function wordForms(n: string): string[] {
  const i = n.lastIndexOf(' ');
  const head = i >= 0 ? n.slice(0, i + 1) : '';
  const w = n.slice(i + 1);
  const out: string[] = [];
  const stems = (s: string) => {
    const r = [s];
    if (/(.)\1$/.test(s) && !/(ll|ss|ff|zz)$/.test(s)) r.push(s.slice(0, -1)); // knitt → knit
    if (!/[aeiouy]$/.test(s)) r.push(`${s}e`); // bak → bake
    return r;
  };
  if (w.length >= 6 && w.endsWith('ing') && VOWEL.test(w.slice(0, -3))) {
    for (const s of stems(w.slice(0, -3))) out.push(s, s.endsWith('e') ? `${s}r` : `${s}er`);
  } else if (w.length >= 5 && w.endsWith('er') && VOWEL.test(w.slice(0, -2))) {
    for (const s of stems(w.slice(0, -2))) out.push(s, s.endsWith('e') ? `${s.slice(0, -1)}ing` : `${s}ing`);
  } else if (w.length >= 3 && VOWEL.test(w) && !w.endsWith('ing')) {
    const base = w.endsWith('e') && !w.endsWith('ee') ? w.slice(0, -1) : w;
    out.push(`${base}ing`, w.endsWith('e') ? `${w}r` : `${w}er`);
    if (doubles(w)) out.push(`${w}${w.slice(-1)}ing`, `${w}${w.slice(-1)}er`);
  }
  return [...new Set(out)].filter((f) => f !== w && f.length >= 3).map((f) => head + f);
}

/** Forms of a typed answer to try, most literal first: as typed, singular, without describing words. */
export function inputForms(n: string): string[] {
  const out = [n, ...singularForms(n)];
  const bare = stripModifiers(n);
  if (bare) out.push(bare, ...singularForms(bare));
  for (const f of [n, bare]) {
    const h = f && stripHeads(f);
    if (h) out.push(h, ...singularForms(h));
  }
  return [...new Set(out)];
}

/** Last-resort forms: the activity / doer / verb forms of each form above. */
export function activityForms(forms: string[]): string[] {
  const seen = new Set(forms);
  const out: string[] = [];
  // Only activity forms ("knit" → knitting), or the base of an activity ("long jumping" →
  // long jump, "farming" → farmer): "hammer" must not become "ham", nor "drive" a driver.
  for (const f of forms) {
    const gerund = /ing$/.test(f);
    for (const g of wordForms(f)) if (!seen.has(g) && (gerund || /ing$/.test(g))) seen.add(g), out.push(g);
  }
  return out;
}

/** The comparison key of an answer nobody has listed yet, so "Red mugs" and "mug" count once. */
export function looseKey(input: string): string {
  const n = normalize(input);
  const bare = stripModifiers(n) || n;
  return compact(singularForms(bare)[0] ?? bare);
}
