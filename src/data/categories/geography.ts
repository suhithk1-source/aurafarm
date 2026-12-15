import { category, fromPool } from '../build';
import { COUNTRIES, US_STATES } from '../pools';

const WIKI = 'https://en.wikipedia.org/wiki/';

export const germanyBorders = category({
  id: 'geo-germany-borders',
  domain: 'geography',
  prompt: 'Name the countries that border Germany',
  criteria: 'Sovereign states sharing a land border with Germany.',
  ...fromPool(COUNTRIES, [
    'denmark', 'poland', 'czechia', 'austria', 'switzerland', 'france', 'luxembourg',
    'belgium', 'netherlands',
  ]),
  sources: [`${WIKI}Borders_of_Germany`],
  snapshot: '2025-06-01',
});

export const mediterranean = category({
  id: 'geo-mediterranean',
  domain: 'geography',
  prompt: 'Name countries with a Mediterranean coastline',
  criteria:
    'The 21 UN member states with a coastline on the Mediterranean Sea, plus Palestine (Gaza Strip). Territories such as Gibraltar are not included.',
  ...fromPool(COUNTRIES, [
    'spain', 'france', 'monaco', 'italy', 'slovenia', 'croatia', 'bosnia-and-herzegovina',
    'montenegro', 'albania', 'greece', 'turkey', 'cyprus', 'syria', 'lebanon', 'israel',
    'egypt', 'libya', 'tunisia', 'algeria', 'morocco', 'malta', 'palestine',
  ]),
  sources: [`${WIKI}Mediterranean_Sea#Coastal_countries`],
  snapshot: '2025-06-01',
});

export const sovietRepublics = category({
  id: 'geo-soviet-republics',
  domain: 'geography',
  prompt: 'Name the countries that were once part of the Soviet Union',
  criteria: 'The 15 present-day states that were union republics of the USSR.',
  ...fromPool(COUNTRIES, [
    'russia', 'ukraine', 'belarus', 'moldova', 'estonia', 'latvia', 'lithuania', 'georgia',
    'armenia', 'azerbaijan', 'kazakhstan', 'uzbekistan', 'turkmenistan', 'kyrgyzstan',
    'tajikistan',
  ], { exclude: ['soviet-union'] }),
  sources: [`${WIKI}Republics_of_the_Soviet_Union`],
  snapshot: '2025-06-01',
});

export const atlanticStates = category({
  id: 'geo-atlantic-states',
  domain: 'geography',
  prompt: 'Name the US states with an Atlantic Ocean coastline',
  criteria:
    "The 14 states NOAA lists as Atlantic coastal states (Connecticut's Long Island Sound shore counts). Pennsylvania and Washington D.C. do not.",
  ...fromPool(US_STATES, [
    'maine', 'new-hampshire', 'massachusetts', 'rhode-island', 'connecticut', 'new-york',
    'new-jersey', 'delaware', 'maryland', 'virginia', 'north-carolina', 'south-carolina',
    'georgia', 'florida',
  ]),
  sources: ['https://coast.noaa.gov/states/fast-facts/', `${WIKI}East_Coast_of_the_United_States`],
  snapshot: '2025-06-01',
});

export const olympicHosts = category({
  id: 'geo-olympic-hosts',
  domain: 'geography',
  prompt: 'Name countries that have hosted the Summer Olympics',
  criteria:
    'Host nations of the Summer Olympic Games 1896–2024 (Sweden also hosted the 1956 equestrian events). West Germany counts as Germany; Russia is accepted for the Soviet Union (Moscow 1980); England is accepted for the United Kingdom.',
  ...fromPool(
    COUNTRIES,
    [
      'greece', 'france', 'united-states', 'united-kingdom', 'sweden', 'belgium', 'netherlands',
      'germany', 'finland', 'australia', 'italy', 'japan', 'mexico', 'canada', 'soviet-union',
      'south-korea', 'spain', 'china', 'brazil',
    ],
    { merge: { 'west-germany': 'germany', russia: 'soviet-union', england: 'united-kingdom' } },
  ),
  sources: [`${WIKI}List_of_Olympic_Games_host_cities`],
  snapshot: '2025-06-01',
});

export const countriesM = category({
  id: 'geo-countries-m',
  domain: 'geography',
  prompt: 'Name countries that begin with the letter M',
  criteria: 'UN member states whose common English short name begins with M (North Macedonia does not).',
  ...fromPool(COUNTRIES, [
    'madagascar', 'malawi', 'malaysia', 'maldives', 'mali', 'malta', 'marshall-islands',
    'mauritania', 'mauritius', 'mexico', 'micronesia', 'moldova', 'monaco', 'mongolia',
    'montenegro', 'morocco', 'mozambique', 'myanmar',
  ]),
  sources: ['https://www.un.org/en/about-us/member-states'],
  snapshot: '2025-06-01',
});

export const southAmerica = category({
  id: 'geo-south-america',
  domain: 'geography',
  prompt: 'Name the countries of South America',
  criteria: 'The 12 sovereign states of South America. Territories such as French Guiana are not included.',
  ...fromPool(COUNTRIES, [
    'argentina', 'bolivia', 'brazil', 'chile', 'colombia', 'ecuador', 'guyana', 'paraguay',
    'peru', 'suriname', 'uruguay', 'venezuela',
  ]),
  sources: [`${WIKI}South_America#Countries_and_territories`],
  snapshot: '2025-06-01',
});
