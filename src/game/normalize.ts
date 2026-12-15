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
