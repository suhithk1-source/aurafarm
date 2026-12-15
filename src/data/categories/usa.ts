import { category, fromPool, list } from '../build';
import { US_STATES } from '../pools';

const WIKI = 'https://en.wikipedia.org/wiki/';
const ALL_STATES = US_STATES.map((s) => s.id);
const DC = [{ id: 'washington-dc', name: 'Washington, D.C.', aliases: ['dc', 'washington dc', 'district of columbia'] }];
const TERRITORIES = [
  { id: 'puerto-rico', name: 'Puerto Rico' }, { id: 'guam', name: 'Guam' },
];

export const usStates = category({
  id: 'geo-us-states',
  domain: 'usa',
  prompt: 'Name the 50 US states',
  criteria: 'The 50 states. Postal abbreviations are accepted. D.C. and territories are not states.',
  ...fromPool(US_STATES, ALL_STATES, { extraDecoys: [...DC, ...TERRITORIES] }),
  sources: [`${WIKI}U.S._state`],
  snapshot: '2026-01-01',
});

export const vowelStates = category({
  id: 'geo-us-vowel-states',
  domain: 'usa',
  prompt: 'Name US states that begin with a vowel',
  criteria: 'States whose names begin with A, E, I, O or U (none begin with E).',
  ...fromPool(US_STATES, [
    'alabama', 'alaska', 'arizona', 'arkansas', 'idaho', 'illinois', 'indiana', 'iowa',
    'ohio', 'oklahoma', 'oregon', 'utah',
  ]),
  sources: [`${WIKI}U.S._state`],
  snapshot: '2026-01-01',
});

export const thirteenColonies = category({
  id: 'geo-thirteen-colonies',
  domain: 'history',
  prompt: 'Name the states that were among the original 13 colonies',
  criteria: 'The 13 British colonies that declared independence in 1776, by present-day state. Maine and Vermont were not separate colonies.',
  ...fromPool(US_STATES, [
    'new-hampshire', 'massachusetts', 'rhode-island', 'connecticut', 'new-york', 'new-jersey',
    'pennsylvania', 'delaware', 'maryland', 'virginia', 'north-carolina', 'south-carolina',
    'georgia',
  ]),
  sources: [`${WIKI}Thirteen_Colonies`],
  snapshot: '2026-01-01',
});

export const greatLakesStates = category({
  id: 'geo-great-lakes-states',
  domain: 'usa',
  prompt: 'Name the US states that border a Great Lake',
  criteria: 'The eight states with a Great Lakes shoreline.',
  ...fromPool(US_STATES, [
    'minnesota', 'wisconsin', 'illinois', 'indiana', 'michigan', 'ohio', 'pennsylvania',
    'new-york',
  ]),
  sources: [`${WIKI}Great_Lakes_region`],
  snapshot: '2026-01-01',
});

export const mississippiStates = category({
  id: 'geo-mississippi-river-states',
  domain: 'usa',
  prompt: 'Name the states the Mississippi River borders or flows through',
  criteria: 'The ten states along the main stem of the Mississippi River.',
  ...fromPool(US_STATES, [
    'minnesota', 'wisconsin', 'iowa', 'illinois', 'missouri', 'kentucky', 'tennessee',
    'arkansas', 'mississippi', 'louisiana',
  ]),
  sources: [`${WIKI}Mississippi_River`],
  snapshot: '2026-01-01',
});

export const canadaBorderStates = category({
  id: 'geo-canada-border-states',
  domain: 'usa',
  prompt: 'Name the US states that border Canada',
  criteria: 'The 13 states on the Canada–US border, including water boundaries (Ohio and Pennsylvania via Lake Erie).',
  ...fromPool(US_STATES, [
    'alaska', 'washington', 'idaho', 'montana', 'north-dakota', 'minnesota', 'michigan', 'ohio',
    'pennsylvania', 'new-york', 'vermont', 'new-hampshire', 'maine',
  ]),
  sources: [`${WIKI}Canada–United_States_border`],
  snapshot: '2026-01-01',
});

export const stateCapitals = list({
  id: 'geo-us-state-capitals',
  domain: 'usa',
  prompt: 'Name US state capitals',
  criteria: 'The capital cities of the 50 states.',
  answers: [
    ['Montgomery'], ['Juneau'], ['Phoenix'], ['Little Rock'], ['Sacramento'], ['Denver'],
    ['Hartford'], ['Dover'], ['Tallahassee'], ['Atlanta'], ['Honolulu'], ['Boise'],
    ['Springfield'], ['Indianapolis', 'indy'], ['Des Moines'], ['Topeka'], ['Frankfort'],
    ['Baton Rouge'], ['Augusta'], ['Annapolis'], ['Boston'], ['Lansing'], ['Saint Paul', 'st paul'],
    ['Jackson'], ['Jefferson City'], ['Helena'], ['Lincoln'], ['Carson City'], ['Concord'],
    ['Trenton'], ['Santa Fe'], ['Albany'], ['Raleigh'], ['Bismarck'], ['Columbus'],
    ['Oklahoma City', 'okc'], ['Salem'], ['Harrisburg'], ['Providence'], ['Columbia'], ['Pierre'],
    ['Nashville'], ['Austin'], ['Salt Lake City', 'slc'], ['Montpelier'], ['Richmond'],
    ['Olympia'], ['Charleston'], ['Madison'], ['Cheyenne'],
  ],
  decoys: [
    ['New York City', 'nyc', 'new york'], ['Los Angeles', 'la'], ['Chicago'], ['Houston'],
    ['Philadelphia', 'philly'], ['San Antonio'], ['San Diego'], ['Dallas'], ['Miami'],
    ['Seattle'], ['Las Vegas', 'vegas'], ['Detroit'], ['Portland'], ['Kansas City'],
    ['St. Louis', 'saint louis'], ['New Orleans'], ['Louisville'], ['Milwaukee'],
    ['Minneapolis'], ['Memphis'], ['Baltimore'], ['Charlotte'], ['Birmingham'], ['Anchorage'],
    ['Burlington'], ['Wilmington'], ['Omaha'], ['Wichita'], ['Albuquerque'], ['Tulsa'],
    ['Cleveland'], ['Pittsburgh'], ['Jacksonville'], ['Orlando'], ['Tampa'], ['Sioux Falls'],
    ['Fargo'], ['Billings'], ['San Francisco', 'sf'], ['Reno'], ['Tucson'], ['Buffalo'],
    ['Newark'], ['Savannah'], ['Washington, D.C.', 'dc', 'washington dc', 'washington'],
  ],
  sources: [`${WIKI}List_of_capitals_in_the_United_States`],
  snapshot: '2026-01-01',
});

export const canadaProvinces = list({
  id: 'geo-canada-provinces',
  domain: 'usa',
  prompt: 'Name Canadian provinces and territories',
  criteria: 'The ten provinces and three territories of Canada.',
  answers: [
    ['Ontario', 'on'], ['Quebec', 'qc'], ['British Columbia', 'bc'], ['Alberta', 'ab'],
    ['Manitoba', 'mb'], ['Saskatchewan', 'sk'], ['Nova Scotia', 'ns'], ['New Brunswick', 'nb'],
    ['Newfoundland and Labrador', 'newfoundland', 'labrador', 'nl'],
    ['Prince Edward Island', 'pei'], ['Northwest Territories', 'nwt'], ['Yukon', 'yukon territory', 'yt'],
    ['Nunavut', 'nu'],
  ],
  decoys: [
    ['Toronto'], ['Vancouver'], ['Montreal'], ['Ottawa'], ['Calgary'], ['Greenland'],
    ['Alaska'], ['Hudson Bay'], ['Acadia'], ['Klondike'],
  ],
  sources: [`${WIKI}Provinces_and_territories_of_Canada`],
  snapshot: '2026-01-01',
});
