import type { Category, Harvest } from './types';
import * as geo from './categories/geography';
import * as sports from './categories/sports';
import * as film from './categories/film';
import * as misc from './categories/misc';
import * as world from './categories/world';
import * as usa from './categories/usa';
import * as science from './categories/science';
import * as culture from './categories/culture';
import * as film2 from './categories/film2';
import * as sports2 from './categories/sports2';
import * as music2 from './categories/music2';
import * as games from './categories/games';

export const CATEGORIES: Category[] = [
  ...Object.values(geo),
  ...Object.values(sports),
  ...Object.values(film),
  ...Object.values(misc),
  ...Object.values(world),
  ...Object.values(usa),
  ...Object.values(science),
  ...Object.values(culture),
  ...Object.values(film2),
  ...Object.values(sports2),
  ...Object.values(music2),
  ...Object.values(games),
];

export const CATEGORY_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

/**
 * Difficulty tiers, one per season. Each day takes one category from each tier, so the
 * game always climbs: Fall ≈ 3/10 (broad, familiar), Winter ≈ 4/10, Spring ≈ 5/10,
 * Summer ≈ 7/10 (specialist, but every list still has gettable answers).
 * To add a category: write it under ./categories, register the module above, list its id
 * in the tier that matches its difficulty.
 */
export const TIERS: Record<'fall' | 'winter' | 'spring' | 'summer', string[]> = {
  fall: [
    'geo-us-states', 'geo-europe', 'geo-africa', 'geo-asia', 'geo-south-america',
    'geo-germany-borders', 'science-elements', 'science-planets', 'gaming-pokemon-gen1',
    'film-disney-animated', 'film-pixar', 'film-mcu', 'film-star-wars', 'film-wizarding-world',
    'sports-nfl-teams', 'sports-nba-teams', 'sports-mlb-teams', 'history-us-presidents',
    'general-zodiac', 'culture-disney-princesses', 'culture-santas-reindeer',
    'culture-seven-dwarfs', 'music-taylor-swift-albums',
  ],
  winter: [
    'geo-european-capitals', 'geo-canada-provinces', 'geo-north-america', 'geo-eu-members',
    'geo-mediterranean', 'geo-countries-m', 'geo-us-vowel-states', 'geo-atlantic-states',
    'geo-stans', 'sports-nhl-teams', 'sports-world-cup-winners', 'sports-premier-league-2025-26',
    'general-greek-gods', 'culture-chinese-zodiac', 'culture-deadly-sins', 'gaming-pokemon-types',
    'language-nato-alphabet', 'science-moon-phases', 'film-nolan', 'film-tarantino',
    'film-dicaprio', 'film-fast-furious', 'film-jurassic', 'literature-bible-books',
    'literature-narnia',
  ],
  spring: [
    'geo-oceania', 'geo-us-state-capitals', 'geo-thirteen-colonies', 'geo-great-lakes-states',
    'geo-southeast-asia', 'geo-china-borders', 'geo-brazil-borders', 'geo-spanish-official',
    'geo-nato', 'geo-euro-users', 'geo-countries-b', 'geo-olympic-hosts',
    'sports-super-bowl-franchises', 'sports-nba-champion-franchises', 'film-bond',
    'film-dreamworks', 'film-spielberg', 'film-rocky-creed', 'gaming-nintendo-consoles',
    'gaming-pokemon-starters', 'literature-shakespeare', 'language-greek-alphabet',
    'music-beyonce-albums', 'brands-pepsico', 'history-us-banknote-portraits',
    'general-presidents-20th',
  ],
  summer: [
    'science-constellations', 'geo-russia-borders', 'geo-landlocked-africa',
    'geo-landlocked-europe', 'geo-yugoslavia', 'geo-soviet-republics',
    'geo-winter-olympic-hosts', 'geo-canada-border-states', 'geo-mississippi-river-states',
    'geo-portuguese-official', 'sports-nba-mvp', 'sports-f1-champions', 'sports-wimbledon-men',
    'sports-ballon-dor', 'sports-world-series-franchises', 'sports-stanley-cup-franchises',
    'film-best-picture-2000-2019', 'film-ghibli', 'film-wes-anderson', 'music-beatles-albums',
    'music-eminem-albums', 'music-michael-jackson-albums', 'history-ancient-wonders',
    'history-henry-viii-wives', 'gaming-zelda', 'culture-monopoly-properties',
    'brands-stellantis', 'business-dow-jones',
  ],
};

/**
 * The hand-built harvests used before difficulty tiers (Harvests #1–#14). Kept so records
 * saved under them still replay exactly.
 */
export const LEGACY_HARVESTS: Harvest[] = [
  { id: 'h01', categories: ['geo-germany-borders', 'film-dicaprio', 'music-taylor-swift-albums', 'sports-nba-mvp'] },
  { id: 'h02', categories: ['general-zodiac', 'film-pixar', 'sports-world-cup-winners', 'geo-mediterranean'] },
  { id: 'h03', categories: ['general-greek-gods', 'film-nolan', 'geo-countries-m', 'sports-super-bowl-franchises'] },
  { id: 'h04', categories: ['geo-south-america', 'gaming-nintendo-consoles', 'film-bond', 'sports-f1-champions'] },
  { id: 'h05', categories: ['film-tarantino', 'geo-olympic-hosts', 'brands-pepsico', 'sports-nba-champion-franchises'] },
  { id: 'h06', categories: ['geo-soviet-republics', 'film-mcu', 'sports-wimbledon-men', 'gaming-pokemon-gen1'] },
  { id: 'h07', categories: ['music-beatles-albums', 'geo-atlantic-states', 'general-presidents-20th', 'business-dow-jones'] },
];

export function harvestCategories(h: Harvest): Category[] {
  return h.categories.map((id) => {
    const c = CATEGORY_BY_ID.get(id);
    if (!c) throw new Error(`Harvest ${h.id} references unknown category ${id}`);
    return c;
  });
}
