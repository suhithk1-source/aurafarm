import { Color } from 'three';
import type { Season } from '../config';

/**
 * Season = lighting, weather, background, foliage, surface details.
 * Rank (see World.applyRank) = size, buildings, gold, aura, celestial atmosphere.
 * The two are combined each frame; neither overrides the other.
 */
export interface Palette {
  skyTop: Color;
  skyBottom: Color;
  sun: Color;
  sunIntensity: number;
  hemiSky: Color;
  hemiGround: Color;
  hemiIntensity: number;
  grass: Color;
  grassDark: Color;
  soil: Color;
  foliage: Color; // orchard
  foliage2: Color; // secondary leaves, shrubs
  auraLeaf: Color; // Aura Tree before it turns gold
  crop: Color;
  water: Color;
  fruit: Color;
  /** 0..1 */
  snow: number;
  fruitVis: number;
  blossom: number;
  flowers: number;
  /** Per-season particle weights. */
  leaves: number;
  flakes: number;
  pollen: number;
  motes: number;
}

const c = (hex: string) => new Color(hex);

export const PALETTES: Record<Season, () => Palette> = {
  fall: () => ({
    skyTop: c('#d9a06a'), skyBottom: c('#f4dfbd'),
    sun: c('#ffc48a'), sunIntensity: 2.5, hemiSky: c('#ffe0b8'), hemiGround: c('#6e5236'), hemiIntensity: 1.25,
    grass: c('#aea86a'), grassDark: c('#8f8a55'), soil: c('#8e7a66'),
    foliage: c('#d9822b'), foliage2: c('#c4572e'), auraLeaf: c('#d39a3a'),
    crop: c('#d6a64e'), water: c('#7c99a3'), fruit: c('#b83a2a'),
    snow: 0, fruitVis: 1, blossom: 0, flowers: 0, leaves: 1, flakes: 0, pollen: 0, motes: 0,
  }),
  winter: () => ({
    skyTop: c('#93aec6'), skyBottom: c('#e4ecf1'),
    sun: c('#e8f0ff'), sunIntensity: 2.0, hemiSky: c('#e2ecf6'), hemiGround: c('#7a8a9c'), hemiIntensity: 1.5,
    grass: c('#dfe7ea'), grassDark: c('#c4d0d6'), soil: c('#7f6a5c'),
    foliage: c('#5f7f6c'), foliage2: c('#4f6e61'), auraLeaf: c('#86a593'),
    crop: c('#c9b993'), water: c('#cfe0ea'), fruit: c('#b83a2a'),
    snow: 1, fruitVis: 0, blossom: 0, flowers: 0, leaves: 0, flakes: 1, pollen: 0, motes: 0,
  }),
  spring: () => ({
    skyTop: c('#b4d2e2'), skyBottom: c('#f3efdc'),
    sun: c('#fff3da'), sunIntensity: 2.6, hemiSky: c('#eef6ff'), hemiGround: c('#7c8c62'), hemiIntensity: 1.3,
    grass: c('#a9c47f'), grassDark: c('#8fb06a'), soil: c('#917257'),
    foliage: c('#9cc277'), foliage2: c('#7fae63'), auraLeaf: c('#a8c987'),
    crop: c('#9dc46e'), water: c('#86b5c6'), fruit: c('#f2b8c6'),
    snow: 0, fruitVis: 1, blossom: 1, flowers: 1, leaves: 0, flakes: 0, pollen: 1, motes: 0,
  }),
  summer: () => ({
    skyTop: c('#7fb3d9'), skyBottom: c('#f4e7c4'),
    sun: c('#ffe2a0'), sunIntensity: 2.9, hemiSky: c('#fff1d2'), hemiGround: c('#7d7246'), hemiIntensity: 1.25,
    grass: c('#86b05a'), grassDark: c('#6d9a4a'), soil: c('#8d6c4f'),
    foliage: c('#4f8f45'), foliage2: c('#3f7d3c'), auraLeaf: c('#6aa04f'),
    crop: c('#c9b452'), water: c('#5d9fbf'), fruit: c('#d9482e'),
    snow: 0, fruitVis: 1, blossom: 0, flowers: 0.5, leaves: 0, flakes: 0, pollen: 0, motes: 1,
  }),
};

const COLOR_KEYS = [
  'skyTop', 'skyBottom', 'sun', 'hemiSky', 'hemiGround', 'grass', 'grassDark', 'soil', 'foliage',
  'foliage2', 'auraLeaf', 'crop', 'water', 'fruit',
] as const;
const NUM_KEYS = [
  'sunIntensity', 'hemiIntensity', 'snow', 'fruitVis', 'blossom', 'flowers', 'leaves', 'flakes',
  'pollen', 'motes',
] as const;

export function lerpPalette(cur: Palette, target: Palette, t: number) {
  for (const k of COLOR_KEYS) cur[k].lerp(target[k], t);
  for (const k of NUM_KEYS) cur[k] += (target[k] - cur[k]) * t;
}

export function copyPalette(p: Palette): Palette {
  const out = { ...p } as Palette;
  for (const k of COLOR_KEYS) out[k] = p[k].clone();
  return out;
}

/** Constant materials colors. */
export const INK = {
  gold: c('#d9b25c'),
  goldBright: c('#f1d27a'),
  purple: c('#7d68a3'),
  celestialTop: c('#251c47'),
  celestialBottom: c('#d6a99a'),
};
