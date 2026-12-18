/** Every visible part of the farm that an answer can create or improve. Stable IDs. */
export type FarmObjectId =
  | 'tree' | 'cropsA' | 'cropsB' | 'cropsC' | 'orchard1' | 'orchard2' | 'orchard3' | 'orchard4'
  | 'orchard5' | 'house' | 'barn' | 'windmill' | 'meadow' | 'pond' | 'islets' | 'sky';

export const OBJECT_LABEL: Record<FarmObjectId, string> = {
  tree: 'The Aura Tree',
  cropsA: 'The first field',
  cropsB: 'The second field',
  cropsC: 'Celestial wheat',
  orchard1: 'Orchard tree',
  orchard2: 'Orchard tree',
  orchard3: 'Orchard tree',
  orchard4: 'Orchard tree',
  orchard5: 'Golden orchard tree',
  house: 'The homestead',
  barn: 'The barn',
  windmill: 'The windmill',
  meadow: 'The meadow',
  pond: 'The pond',
  islets: 'Floating farmland',
  sky: 'The heavens',
};

export interface FarmState {
  n: number;
  treeGold: number; // 0..1
  treeGlow: number; // 0..1 luminous/celestial
  crops: [number, number, number]; // 0 none, 1 growing, 2 golden
  orchard: number; // 0..5 trees
  orchardGold: boolean;
  house: number; // 0 none, 1 shack, 2 farmhouse, 3 lord's keep, 4 imperial palace, 5 celestial citadel
  path: boolean;
  meadow: number; // 0..1 grass coverage
  barn: number; // 0 none, 1 barn, 2 barn + granary
  windmill: boolean;
  pond: boolean;
  islets: boolean;
  stars: number; // extra stars beyond the base sky
  /**
   * Set pieces the scene can draw (market, banners, obelisks, keep/palace/citadel, floating
   * farmland). Answers never raise them, and ranks no longer do either: the physical farm comes
   * from correct answers alone (see rankAura for what a rank changes).
   */
  market: boolean;
  banners: boolean;
  obelisks: boolean;
  /** Extra Aura Tree growth: small steps along the way, and every answer past the scripted ones. */
  bonus: number;
}

interface Step {
  object: FarmObjectId;
  label: string;
  apply: (s: FarmState) => void;
}

/**
 * One deterministic growth event per correct answer, in order, so every answer visibly grows
 * the farm while you play. This is the only thing that builds the farm: the rank (from the
 * final percentile) changes its aura and atmosphere, never its buildings, crops or trees.
 */
const STEPS: Step[] = [
  // 1–4: the first signs of life.
  { object: 'cropsA', label: 'sowed the first crop rows', apply: (s) => { s.crops[0] = 1; } },
  { object: 'orchard1', label: 'sprouted an orchard tree', apply: (s) => { s.orchard = 1; } },
  { object: 'meadow', label: 'spread grass across the soil', apply: (s) => { s.meadow = 1; } },
  { object: 'orchard2', label: 'planted a second fruit tree', apply: (s) => { s.orchard = 2; } },
  // 5–9
  { object: 'house', label: 'raised a humble shack', apply: (s) => { s.house = 1; } },
  { object: 'cropsB', label: 'sowed a second field', apply: (s) => { s.crops[1] = 1; } },
  { object: 'orchard3', label: 'grew the orchard', apply: (s) => { s.orchard = 3; } },
  { object: 'pond', label: 'dug a still pond', apply: (s) => { s.pond = true; } },
  { object: 'orchard4', label: 'planted another fruit tree', apply: (s) => { s.orchard = 4; } },
  // 10–14
  { object: 'house', label: 'rebuilt the shack into a farmhouse and laid a path', apply: (s) => { s.house = 2; s.path = true; } },
  { object: 'tree', label: 'grew the Aura Tree', apply: (s) => { s.bonus++; } },
  { object: 'barn', label: 'built a red barn', apply: (s) => { s.barn = 1; } },
  { object: 'orchard5', label: 'completed the orchard', apply: (s) => { s.orchard = 5; } },
  { object: 'tree', label: "gilded the Aura Tree's first leaves", apply: (s) => { s.treeGold = 0.3; } },
  // 15–19
  { object: 'windmill', label: 'raised a windmill and turned the first field to gold', apply: (s) => { s.windmill = true; s.crops[0] = 2; } },
  { object: 'tree', label: 'grew the Aura Tree', apply: (s) => { s.bonus++; } },
  { object: 'cropsB', label: 'gilded the second field', apply: (s) => { s.crops[1] = 2; } },
  { object: 'tree', label: 'spread gold through the Aura Tree', apply: (s) => { s.treeGold = 0.5; } },
  { object: 'barn', label: 'expanded the barn with a granary', apply: (s) => { s.barn = 2; } },
  // 20–24
  { object: 'tree', label: 'gilded more of the Aura Tree', apply: (s) => { s.treeGold = 0.65; } },
  { object: 'tree', label: 'grew the Aura Tree', apply: (s) => { s.bonus++; } },
  { object: 'orchard5', label: 'turned the orchard to gold', apply: (s) => { s.orchardGold = true; } },
  { object: 'tree', label: 'gilded more of the Aura Tree', apply: (s) => { s.treeGold = 0.82; } },
  { object: 'sky', label: 'lit a new star', apply: (s) => { s.stars++; } },
  // 25–29
  { object: 'tree', label: 'turned the whole Aura Tree to gold', apply: (s) => { s.treeGold = 1; } },
  { object: 'tree', label: 'grew the Aura Tree', apply: (s) => { s.bonus++; } },
  { object: 'sky', label: 'lit a new star', apply: (s) => { s.stars++; } },
  { object: 'tree', label: 'woke a glow in the Aura Tree', apply: (s) => { s.treeGlow = 0.2; } },
  { object: 'tree', label: 'grew the Aura Tree', apply: (s) => { s.bonus++; } },
  // 30–34
  { object: 'sky', label: 'lit a new star', apply: (s) => { s.stars++; } },
  { object: 'tree', label: 'brightened the Aura Tree', apply: (s) => { s.treeGlow = 0.35; } },
  { object: 'sky', label: 'lit a new star', apply: (s) => { s.stars++; } },
  { object: 'tree', label: 'grew the Aura Tree', apply: (s) => { s.bonus++; } },
  { object: 'tree', label: 'brightened the Aura Tree', apply: (s) => { s.treeGlow = 0.5; } },
  // 35–40
  { object: 'sky', label: 'brightened the heavens', apply: (s) => { s.stars++; } },
  { object: 'sky', label: 'lit a new star', apply: (s) => { s.stars++; } },
  { object: 'tree', label: 'grew the Aura Tree', apply: (s) => { s.bonus++; } },
  { object: 'tree', label: 'made the Aura Tree luminous', apply: (s) => { s.treeGlow = 0.7; } },
  { object: 'sky', label: 'brightened the heavens', apply: (s) => { s.stars++; } },
  { object: 'tree', label: 'set the Aura Tree glowing', apply: (s) => { s.treeGlow = 0.8; } },
];

/**
 * What a rank does to the scene: light, colour, atmosphere and celestial effects only. It never
 * adds or removes buildings, crops or trees, so a small farm with a high rank stays small but
 * shines; a big farm with a low rank stays big but plain. Each level builds on the one below.
 */
export interface RankAura {
  level: number;
  /** Glow around the Aura Tree and rising aura motes. 0..1 */
  aura: number;
  /** Night-sky colours, stars and violet light. 0..1 */
  celestial: number;
  /** Gold tint on the Aura Tree's leaves (combined with the gold the answers earned). 0..1 */
  leafGold: number;
  /** Gold tint on orchard foliage. 0..1 */
  foliageGold: number;
  /** Gold tint on the grass. 0..1 */
  grassGold: number;
  /** Inner light of the Aura Tree (combined with the glow the answers earned). 0..1 */
  treeGlow: number;
  /** Gold rim on the island's edge. */
  rim: boolean;
  /** How far the island rises on its clouds. 0..1 */
  lift: number;
  /** Clouds gather around the island up to this level (0 = none). */
  clouds: number;
  beam: number; // 0..1 column of light
  orbs: boolean;
  crown: boolean;
  sigil: boolean;
}

const AURA_TABLE: Omit<RankAura, 'level'>[] = [
  // 0 · Aura Bankruptcy: no aura.
  { aura: 0, celestial: 0, leafGold: 0, foliageGold: 0, grassGold: 0, treeGlow: 0, rim: false, lift: 0, clouds: 0, beam: 0, orbs: false, crown: false, sigil: false },
  // 1 · Aura Peasant: a faint shimmer.
  { aura: 0.08, celestial: 0, leafGold: 0, foliageGold: 0, grassGold: 0, treeGlow: 0, rim: false, lift: 0, clouds: 0, beam: 0, orbs: false, crown: false, sigil: false },
  // 2 · Aura Apprentice
  { aura: 0.16, celestial: 0, leafGold: 0.1, foliageGold: 0, grassGold: 0, treeGlow: 0, rim: false, lift: 0, clouds: 0, beam: 0, orbs: false, crown: false, sigil: false },
  // 3 · Aura Harvester: the first gold in the leaves.
  { aura: 0.26, celestial: 0, leafGold: 0.3, foliageGold: 0.1, grassGold: 0, treeGlow: 0, rim: false, lift: 0, clouds: 0, beam: 0, orbs: false, crown: false, sigil: false },
  // 4 · Aura Merchant: a warm golden aura.
  { aura: 0.4, celestial: 0, leafGold: 0.65, foliageGold: 0.18, grassGold: 0, treeGlow: 0, rim: false, lift: 0, clouds: 0, beam: 0, orbs: false, crown: false, sigil: false },
  // 5 · Aura Lord: a golden Aura Tree and sunlit grass.
  { aura: 0.6, celestial: 0, leafGold: 1, foliageGold: 0.25, grassGold: 0.06, treeGlow: 0.2, rim: false, lift: 0, clouds: 0, beam: 0, orbs: false, crown: false, sigil: false },
  // 6 · Aura Emperor: a gold rim, the island lifts onto clouds, a lavender sky.
  { aura: 0.8, celestial: 0.18, leafGold: 1, foliageGold: 0.3, grassGold: 0.12, treeGlow: 0.4, rim: true, lift: 0.55, clouds: 6, beam: 0, orbs: false, crown: false, sigil: false },
  // 7 · Aura Messiah: a beam of light and orbiting orbs under a twilight sky.
  { aura: 1, celestial: 0.7, leafGold: 1, foliageGold: 0.3, grassGold: 0.18, treeGlow: 0.7, rim: true, lift: 0.85, clouds: 7, beam: 0.55, orbs: true, crown: false, sigil: false },
  // 8 · The Chosen One: the heavens open: a crowned, radiant Aura Tree and a rune halo.
  { aura: 1, celestial: 1, leafGold: 1, foliageGold: 0.3, grassGold: 0.24, treeGlow: 1, rim: true, lift: 1, clouds: 8, beam: 1, orbs: true, crown: true, sigil: true },
];

/** The aura of rank `level` (0 while playing: the rank comes from the final percentile). */
export function rankAura(level: number): RankAura {
  const lv = Math.max(0, Math.min(AURA_TABLE.length - 1, Math.floor(level) || 0));
  return { level: lv, ...AURA_TABLE[lv] };
}

/** After the scripted steps, growth continues in a gentle loop. */
const ENDLESS: Step[] = [
  { object: 'tree', label: 'grew the cosmic Aura Tree', apply: (s) => { s.bonus++; } },
  { object: 'sky', label: 'lit a new star', apply: (s) => { s.stars++; } },
  { object: 'tree', label: 'widened the Aura Tree’s crown', apply: (s) => { s.bonus++; } },
  { object: 'sky', label: 'brightened the heavens', apply: (s) => { s.stars++; } },
];

export function stepFor(n: number): Step {
  return n <= STEPS.length ? STEPS[n - 1] : ENDLESS[(n - STEPS.length - 1) % ENDLESS.length];
}

/** The physical farm after n correct answers. Depends on nothing else (in particular, not the rank). */
export function farmState(n: number): FarmState {
  const s: FarmState = {
    n, treeGold: 0, treeGlow: 0, crops: [0, 0, 0], orchard: 0,
    orchardGold: false, house: 0, path: false, meadow: 0, barn: 0, windmill: false, pond: false,
    islets: false, stars: 0, bonus: 0, market: false, banners: false, obelisks: false,
  };
  for (let i = 1; i <= n; i++) stepFor(i).apply(s);
  return s;
}

/** The object an answer created/improved, plus a human description. */
export function growthFor(n: number): { object: FarmObjectId; label: string } {
  const st = stepFor(n);
  return { object: st.object, label: st.label };
}
