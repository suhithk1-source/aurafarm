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
  /** The rank level whose transformation is shown (0 while playing; set from the final percentile). */
  level: number;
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
  /** Rank set pieces: Merchant market, Lord banners, Emperor obelisks, Messiah beam + orbs, Chosen crown + sigil. */
  market: boolean;
  banners: boolean;
  obelisks: boolean;
  beam: number; // 0..1
  orbs: boolean;
  crown: boolean;
  sigil: boolean;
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
 * the farm while you play. Ranks are relative to the other players, so they can't be known
 * mid-game: the rank set pieces (market, keep, palace, floating farmland, citadel…) are not
 * here but in RANK_PIECES, applied once the final percentile is known.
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
 * The final transformation for each rank, building on the ones below it. Applied on top of the
 * answer growth (never taking anything away), from the rank the player's percentile earns.
 */
const RANK_PIECES: ((s: FarmState) => void)[] = [
  // 0 · Aura Bankruptcy: nothing.
  () => {},
  // 1 · Aura Peasant: a humble shack.
  (s) => { s.house = Math.max(s.house, 1); },
  // 2 · Aura Apprentice: a farmhouse and a path.
  (s) => { s.house = Math.max(s.house, 2); s.path = true; },
  // 3 · Aura Harvester: a windmill and a golden field.
  (s) => { s.windmill = true; s.crops[0] = 2; },
  // 4 · Aura Merchant: a market stall and a merchant cart.
  (s) => { s.market = true; s.treeGold = Math.max(s.treeGold, 0.65); },
  // 5 · Aura Lord: a lord's keep, banners and a golden Aura Tree.
  (s) => { s.house = Math.max(s.house, 3); s.banners = true; s.treeGold = 1; },
  // 6 · Aura Emperor: an imperial palace and golden obelisks.
  (s) => { s.house = Math.max(s.house, 4); s.obelisks = true; },
  // 7 · Aura Messiah: farmland lifted into the clouds under a beam of light.
  (s) => { s.islets = true; s.crops[2] = 2; s.beam = Math.max(s.beam, 0.55); s.orbs = true; },
  // 8 · The Chosen One: a celestial citadel and a crowned Aura Tree.
  (s) => { s.house = 5; s.treeGlow = 1; s.crown = true; s.sigil = true; s.beam = 1; },
];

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

/**
 * The farm after n correct answers, with the transformation of rank `level` on top (0 while
 * playing: the rank comes from the final percentile, once the harvest is over).
 */
export function farmState(n: number, level = 0): FarmState {
  const lv = Math.max(0, Math.min(RANK_PIECES.length - 1, Math.floor(level)));
  const s: FarmState = {
    n, level: lv, treeGold: 0, treeGlow: 0, crops: [0, 0, 0], orchard: 0,
    orchardGold: false, house: 0, path: false, meadow: 0, barn: 0, windmill: false, pond: false,
    islets: false, stars: 0, bonus: 0, market: false, banners: false, obelisks: false, beam: 0,
    orbs: false, crown: false, sigil: false,
  };
  for (let i = 1; i <= n; i++) stepFor(i).apply(s);
  for (let i = 1; i <= lv; i++) RANK_PIECES[i](s);
  return s;
}

/** The object an answer created/improved, plus a human description. */
export function growthFor(n: number): { object: FarmObjectId; label: string } {
  const st = stepFor(n);
  return { object: st.object, label: st.label };
}
