import type { Category, Entity } from './types';

/** [name, ...aliases] tuples → entities with slug IDs. */
export type Row = [string, ...string[]];

export function slug(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function rows(list: Row[]): Entity[] {
  return list.map(([name, ...aliases]) => ({ id: slug(name), name, aliases }));
}

export interface PoolOptions {
  /** Merge one pool entity into another (its name/aliases become aliases of the target). */
  merge?: Record<string, string>;
  /** Extra aliases per entity ID for this category only. */
  extraAliases?: Record<string, string[]>;
  /** Pool entities to leave out entirely (neither valid nor a decoy). */
  exclude?: string[];
  /** Additional decoys outside the pool. */
  extraDecoys?: Entity[];
}

/** Split a shared entity pool into valid answers and decoys. */
export function fromPool(
  pool: Entity[],
  validIds: string[],
  opts: PoolOptions = {},
): { answers: Entity[]; decoys: Entity[] } {
  const byId = new Map(pool.map((e) => [e.id, { ...e, aliases: [...(e.aliases ?? [])] }]));
  for (const id of validIds) if (!byId.has(id)) throw new Error(`Unknown pool id: ${id}`);
  for (const [from, to] of Object.entries(opts.merge ?? {})) {
    const src = byId.get(from);
    const dst = byId.get(to);
    if (!src || !dst) throw new Error(`Bad merge ${from}→${to}`);
    dst.aliases!.push(src.name, ...(src.aliases ?? []));
    byId.delete(from);
  }
  for (const [id, extra] of Object.entries(opts.extraAliases ?? {})) {
    const e = byId.get(id);
    if (!e) throw new Error(`Bad alias target ${id}`);
    e.aliases!.push(...extra);
  }
  for (const id of opts.exclude ?? []) byId.delete(id);
  const valid = new Set(validIds);
  const answers = validIds.map((id) => byId.get(id)!);
  const decoys = [...byId.values()].filter((e) => !valid.has(e.id));
  return { answers, decoys: [...decoys, ...(opts.extraDecoys ?? [])] };
}

export function category(c: Category): Category {
  return c;
}

/** A category written as plain rows: [name, ...aliases]. */
export function list(c: Omit<Category, 'answers' | 'decoys'> & { answers: Row[]; decoys?: Row[] }): Category {
  const answers = rows(c.answers);
  const decoys = rows(c.decoys ?? []);
  const ids = new Set(answers.map((a) => a.id));
  return { ...c, answers, decoys: decoys.filter((d) => !ids.has(d.id)) };
}
