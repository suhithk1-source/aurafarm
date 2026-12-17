/** Realistic typos of a name: a dropped, doubled or swapped letter (never the first letter). */
export function typos(name: string): string[] {
  const w = name.toLowerCase();
  const out = new Set<string>();
  for (let i = 1; i < w.length; i++) {
    const c = w[i];
    if (!/[a-z]/.test(c)) continue;
    out.add(w.slice(0, i) + w.slice(i + 1)); // dropped
    out.add(w.slice(0, i) + c + w.slice(i)); // doubled
    if (i + 1 < w.length && /[a-z]/.test(w[i + 1]) && w[i + 1] !== c) out.add(w.slice(0, i) + w[i + 1] + c + w.slice(i + 2)); // swapped
  }
  out.delete(w);
  return [...out];
}
