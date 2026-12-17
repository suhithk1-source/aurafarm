/**
 * The questions the scheduler serves. A question is kept only when its right answers form a
 * category that can be listed completely (fruits, sports, countries, instruments…), so a player
 * never loses a point to a correct answer the game doesn't know. Questions whose answers can't
 * be listed completely ("Name something that is cold", "Name a movie with a color in its title")
 * stay defined for past days but are retired from the schedule.
 *
 * Before adding a question here it must pass the quality checks in docs/QUESTION_BANK.md:
 * criteria and answer bank reviewed, a blind review of what players would type
 * (tests/probes/*.json, including misspellings and unusual answers) fully passing, and wrong or
 * ambiguous answers rejected.
 */
export const CURATED = new Set([
  // Closed lists: complete by construction.
  'geo-atlantic', 'geo-pacific', 'geo-island', 'geo-flag-stars', 'geo-flag-green', 'geo-flag-cross',
  'geo-olympics', 'geo-equator', 'geo-left', 'geo-med', 'geo-euro', 'geo-landlocked',
  'geo-capital-b', 'geo-capital-m', 'geo-us-states', 'geo-europe', 'geo-africa', 'geo-asia',
  'geo-european-capitals', 'wd-country-no-a', 'wd-country-5', 'wd-country-z',
  'film-disney-animated', 'film-pixar', 'sports-nfl-teams', 'sports-nba-teams', 'sports-mlb-teams',
  'history-us-presidents', 'gaming-pokemon-gen1',
  // Dictionary word questions (full English word lists).
  'wd-vowels2', 'wd-double', 'wd-x-and-e', 'wd-ology',
  // Food categories.
  'food-fruit', 'food-vegetable', 'food-bread', 'food-pasta', 'food-dessert', 'food-topping',
  'food-hot-drink', 'food-hoticed', 'food-frozen-dessert', 'food-green', 'food-red', 'food-yellow',
  'food-underground', 'food-shell', 'wd-fruit-p',
  // Animal categories.
  'ani-bird', 'ani-bug', 'ani-sea', 'ani-farm', 'ani-pet', 'ani-africa', 'ani-australia',
  'ani-freshwater', 'ani-desert', 'ani-shell', 'ani-burrow', 'ani-stripes', 'ani-spots',
  'ani-venom', 'ani-metamorph', 'ani-webbed', 'ani-horns', 'wd-animal-4', 'wd-animal-5', 'wd-animal-e',
  // Nature and places.
  'nat-flower', 'nat-tree', 'nat-fruit-trees', 'nat-weather', 'geo-river', 'geo-metro',
  // Sports and games.
  'sp-net', 'sp-ice', 'sp-helmet', 'sp-team6', 'sp-water', 'sp-target', 'sp-jump', 'sp-race',
  'sp-weight', 'sp-stick', 'wd-sport-b', 'game-dice', 'game-cards', 'hob-handmade',
  // Music, body, professions.
  'mus-wind', 'mus-strings', 'ppl-body', 'wd-body-s', 'wd-prof-ist', 'wd-prof-d', 'wd-wear-s',
  // Vehicles and materials.
  'tech-nowheels', 'tech-electricveh', 'tech-cmachine',
  'sci-insulation', 'sci-conductor',
]);

/** Days already served before the curated bank: they keep the questions players saw. */
export const PINNED_DAYS: Record<number, [string, string, string, string]> = {
  16: ['wd-country-z', 'sp-jump', 'hob-handmade', 'ent-movie-color'],
  17: ['obj-cold', 'food-green', 'home-bedside', 'ent-char-royal'],
};
