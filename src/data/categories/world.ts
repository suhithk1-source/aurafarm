import { category, fromPool, list } from '../build';
import { AFRICA, ASIA, COUNTRIES, EUROPE, NORTH_AMERICA, OCEANIA } from '../pools';

const WIKI = 'https://en.wikipedia.org/wiki/';
const UN = 'https://www.un.org/en/about-us/member-states';

const UK_NATIONS = ['england', 'scotland', 'wales', 'northern-ireland'];

export const europe = category({
  id: 'geo-europe',
  domain: 'geography',
  prompt: 'Name countries in Europe',
  criteria:
    "Sovereign European states (incl. Vatican City and Kosovo). Transcontinental Russia, Turkey, Kazakhstan, Georgia, Armenia, Azerbaijan and Cyprus count. England, Scotland, Wales and Northern Ireland are accepted as the UK's constituent countries.",
  ...fromPool(COUNTRIES, [...EUROPE, ...UK_NATIONS]),
  sources: [`${WIKI}List_of_European_countries_by_area`, UN],
  snapshot: '2026-01-01',
});

export const asia = category({
  id: 'geo-asia',
  domain: 'geography',
  prompt: 'Name countries in Asia',
  criteria:
    'Sovereign Asian states plus Taiwan and Palestine. Transcontinental Russia, Turkey, Kazakhstan, the Caucasus states, Cyprus and Egypt (Sinai) count.',
  ...fromPool(COUNTRIES, ASIA),
  sources: [`${WIKI}List_of_Asian_countries_by_area`, UN],
  snapshot: '2026-01-01',
});

export const africa = category({
  id: 'geo-africa',
  domain: 'geography',
  prompt: 'Name countries in Africa',
  criteria: 'The 54 UN member states in Africa. Territories (Western Sahara, Réunion…) are not included.',
  ...fromPool(COUNTRIES, AFRICA),
  sources: [`${WIKI}List_of_African_countries_by_area`, UN],
  snapshot: '2026-01-01',
});

export const northAmerica = category({
  id: 'geo-north-america',
  domain: 'geography',
  prompt: 'Name countries in North America, Central America and the Caribbean',
  criteria: 'The 23 sovereign states of North America, including Central America and the Caribbean. Territories (Greenland, Puerto Rico…) are not included.',
  ...fromPool(COUNTRIES, NORTH_AMERICA, {
    extraDecoys: [{ id: 'greenland', name: 'Greenland' }, { id: 'puerto-rico', name: 'Puerto Rico' }, { id: 'bermuda', name: 'Bermuda' }],
  }),
  sources: [`${WIKI}List_of_North_American_countries_by_area`],
  snapshot: '2026-01-01',
});

export const oceania = category({
  id: 'geo-oceania',
  domain: 'geography',
  prompt: 'Name the countries of Oceania',
  criteria: 'The 14 sovereign states of Oceania. Territories such as New Caledonia, Guam or Hawaii are not included.',
  ...fromPool(COUNTRIES, OCEANIA, {
    extraDecoys: [{ id: 'new-caledonia', name: 'New Caledonia' }, { id: 'guam', name: 'Guam' }, { id: 'tahiti', name: 'Tahiti', aliases: ['french polynesia'] }, { id: 'hawaii', name: 'Hawaii' }],
  }),
  sources: [`${WIKI}List_of_Oceanian_countries_by_area`],
  snapshot: '2026-01-01',
});

export const euMembers = category({
  id: 'geo-eu-members',
  domain: 'geography',
  prompt: 'Name member states of the European Union',
  criteria: 'The 27 EU member states. The United Kingdom left in 2020.',
  ...fromPool(COUNTRIES, [
    'austria', 'belgium', 'bulgaria', 'croatia', 'cyprus', 'czechia', 'denmark', 'estonia',
    'finland', 'france', 'germany', 'greece', 'hungary', 'ireland', 'italy', 'latvia',
    'lithuania', 'luxembourg', 'malta', 'netherlands', 'poland', 'portugal', 'romania',
    'slovakia', 'slovenia', 'spain', 'sweden',
  ]),
  sources: ['https://european-union.europa.eu/principles-countries-history/eu-countries_en'],
  snapshot: '2026-01-01',
});

export const euroUsers = category({
  id: 'geo-euro-users',
  domain: 'geography',
  prompt: 'Name countries that use the euro',
  criteria:
    'The 21 eurozone members (Bulgaria joined 1 Jan 2026) plus the six countries that use the euro by agreement or unilaterally: Andorra, Monaco, San Marino, Vatican City, Montenegro and Kosovo.',
  ...fromPool(COUNTRIES, [
    'austria', 'belgium', 'bulgaria', 'croatia', 'cyprus', 'estonia', 'finland', 'france',
    'germany', 'greece', 'ireland', 'italy', 'latvia', 'lithuania', 'luxembourg', 'malta',
    'netherlands', 'portugal', 'slovakia', 'slovenia', 'spain',
    'andorra', 'monaco', 'san-marino', 'vatican-city', 'montenegro', 'kosovo',
  ]),
  sources: [`${WIKI}Eurozone`, `${WIKI}International_status_and_usage_of_the_euro`],
  snapshot: '2026-01-01',
});

export const nato = category({
  id: 'geo-nato',
  domain: 'geography',
  prompt: 'Name member countries of NATO',
  criteria: 'The 32 NATO members (Finland joined 2023, Sweden 2024).',
  ...fromPool(COUNTRIES, [
    'albania', 'belgium', 'bulgaria', 'canada', 'croatia', 'czechia', 'denmark', 'estonia',
    'finland', 'france', 'germany', 'greece', 'hungary', 'iceland', 'italy', 'latvia',
    'lithuania', 'luxembourg', 'montenegro', 'netherlands', 'north-macedonia', 'norway',
    'poland', 'portugal', 'romania', 'slovakia', 'slovenia', 'spain', 'sweden', 'turkey',
    'united-kingdom', 'united-states',
  ]),
  sources: ['https://www.nato.int/cps/en/natohq/topics_52044.htm'],
  snapshot: '2026-01-01',
});

export const chinaBorders = category({
  id: 'geo-china-borders',
  domain: 'geography',
  prompt: 'Name the countries that border China',
  criteria: 'The 14 sovereign states sharing a land border with the People’s Republic of China. Hong Kong and Macau are part of China.',
  ...fromPool(COUNTRIES, [
    'afghanistan', 'bhutan', 'india', 'kazakhstan', 'kyrgyzstan', 'laos', 'mongolia', 'myanmar',
    'nepal', 'north-korea', 'pakistan', 'russia', 'tajikistan', 'vietnam',
  ]),
  sources: [`${WIKI}Borders_of_China`],
  snapshot: '2026-01-01',
});

export const russiaBorders = category({
  id: 'geo-russia-borders',
  domain: 'geography',
  prompt: 'Name the countries that border Russia by land',
  criteria: 'The 14 sovereign states sharing a land border with Russia, including via Kaliningrad (Poland, Lithuania).',
  ...fromPool(COUNTRIES, [
    'norway', 'finland', 'estonia', 'latvia', 'lithuania', 'poland', 'belarus', 'ukraine',
    'georgia', 'azerbaijan', 'kazakhstan', 'china', 'mongolia', 'north-korea',
  ]),
  sources: [`${WIKI}Borders_of_Russia`],
  snapshot: '2026-01-01',
});

export const brazilBorders = category({
  id: 'geo-brazil-borders',
  domain: 'geography',
  prompt: 'Name the countries that border Brazil',
  criteria: 'Every South American country except Chile and Ecuador, plus France (via French Guiana, also accepted by that name).',
  ...fromPool(COUNTRIES, [
    'uruguay', 'argentina', 'paraguay', 'bolivia', 'peru', 'colombia', 'venezuela', 'guyana',
    'suriname', 'france',
  ], { extraAliases: { france: ['french guiana', 'guyane'] } }),
  sources: [`${WIKI}Borders_of_Brazil`],
  snapshot: '2026-01-01',
});

export const southeastAsia = category({
  id: 'geo-southeast-asia',
  domain: 'geography',
  prompt: 'Name the countries of Southeast Asia',
  criteria: 'The 11 ASEAN member states (Timor-Leste joined in 2025).',
  ...fromPool(COUNTRIES, [
    'brunei', 'cambodia', 'indonesia', 'laos', 'malaysia', 'myanmar', 'philippines',
    'singapore', 'thailand', 'vietnam', 'timor-leste',
  ]),
  sources: ['https://asean.org/member-states/'],
  snapshot: '2026-01-01',
});

export const spanishSpeaking = category({
  id: 'geo-spanish-official',
  domain: 'geography',
  prompt: 'Name countries where Spanish is an official language',
  criteria: 'The 20 sovereign states with Spanish as an official language, plus Puerto Rico.',
  ...fromPool(COUNTRIES, [
    'spain', 'mexico', 'guatemala', 'honduras', 'el-salvador', 'nicaragua', 'costa-rica',
    'panama', 'cuba', 'dominican-republic', 'colombia', 'venezuela', 'ecuador', 'peru',
    'bolivia', 'chile', 'argentina', 'paraguay', 'uruguay', 'equatorial-guinea',
  ], { extraDecoys: [] }),
  sources: [`${WIKI}List_of_countries_where_Spanish_is_an_official_language`],
  snapshot: '2026-01-01',
});
spanishSpeaking.answers.push({ id: 'puerto-rico', name: 'Puerto Rico', aliases: ['pr'] });

export const portugueseSpeaking = category({
  id: 'geo-portuguese-official',
  domain: 'geography',
  prompt: 'Name countries where Portuguese is an official language',
  criteria: 'The nine CPLP states with Portuguese as an official language. Macau is not a country.',
  ...fromPool(COUNTRIES, [
    'portugal', 'brazil', 'angola', 'mozambique', 'cabo-verde', 'guinea-bissau',
    'sao-tome-and-principe', 'timor-leste', 'equatorial-guinea',
  ], { extraDecoys: [{ id: 'macau', name: 'Macau', aliases: ['macao'] }] }),
  sources: [`${WIKI}Community_of_Portuguese_Language_Countries`],
  snapshot: '2026-01-01',
});

export const landlockedAfrica = category({
  id: 'geo-landlocked-africa',
  domain: 'geography',
  prompt: 'Name the landlocked countries of Africa',
  criteria: 'The 16 African countries with no sea coast.',
  ...fromPool(COUNTRIES, [
    'botswana', 'burkina-faso', 'burundi', 'central-african-republic', 'chad', 'eswatini',
    'ethiopia', 'lesotho', 'malawi', 'mali', 'niger', 'rwanda', 'south-sudan', 'uganda',
    'zambia', 'zimbabwe',
  ]),
  sources: [`${WIKI}Landlocked_country#List_of_landlocked_countries`],
  snapshot: '2026-01-01',
});

export const landlockedEurope = category({
  id: 'geo-landlocked-europe',
  domain: 'geography',
  prompt: 'Name the landlocked countries of Europe',
  criteria:
    'European countries with no sea coast, incl. Kosovo and Vatican City. Armenia, Azerbaijan and Kazakhstan (Caspian Sea) are also accepted.',
  ...fromPool(COUNTRIES, [
    'andorra', 'austria', 'belarus', 'czechia', 'hungary', 'kosovo', 'liechtenstein',
    'luxembourg', 'moldova', 'north-macedonia', 'san-marino', 'serbia', 'slovakia',
    'switzerland', 'vatican-city', 'armenia', 'azerbaijan', 'kazakhstan',
  ]),
  sources: [`${WIKI}Landlocked_country#List_of_landlocked_countries`],
  snapshot: '2026-01-01',
});

export const yugoslavia = category({
  id: 'geo-yugoslavia',
  domain: 'geography',
  prompt: 'Name the countries that were once part of Yugoslavia',
  criteria: 'The seven present-day states that emerged from Yugoslavia (Kosovo included).',
  ...fromPool(COUNTRIES, [
    'slovenia', 'croatia', 'bosnia-and-herzegovina', 'serbia', 'montenegro', 'north-macedonia',
    'kosovo',
  ], { exclude: ['yugoslavia'] }),
  sources: [`${WIKI}Breakup_of_Yugoslavia`],
  snapshot: '2026-01-01',
});

export const stans = category({
  id: 'geo-stans',
  domain: 'geography',
  prompt: 'Name the countries whose names end in “-stan”',
  criteria: 'The seven sovereign “-stan” countries.',
  ...fromPool(COUNTRIES, [
    'afghanistan', 'kazakhstan', 'kyrgyzstan', 'pakistan', 'tajikistan', 'turkmenistan',
    'uzbekistan',
  ], {
    extraDecoys: [
      { id: 'kurdistan', name: 'Kurdistan' }, { id: 'tatarstan', name: 'Tatarstan' },
      { id: 'balochistan', name: 'Balochistan' }, { id: 'dagestan', name: 'Dagestan' },
      { id: 'chechnya', name: 'Chechnya' },
    ],
  }),
  sources: [UN],
  snapshot: '2026-01-01',
});

export const countriesB = category({
  id: 'geo-countries-b',
  domain: 'geography',
  prompt: 'Name countries that begin with the letter B',
  criteria: 'UN member states whose common English name begins with B.',
  ...fromPool(COUNTRIES, [
    'bahamas', 'bahrain', 'bangladesh', 'barbados', 'belarus', 'belgium', 'belize', 'benin',
    'bhutan', 'bolivia', 'bosnia-and-herzegovina', 'botswana', 'brazil', 'brunei', 'bulgaria',
    'burkina-faso', 'burundi',
  ], { extraDecoys: [{ id: 'bermuda', name: 'Bermuda' }, { id: 'burma', name: 'Burma (Myanmar)' }] }),
  sources: [UN],
  snapshot: '2026-01-01',
});
// "Burma" is an alias of Myanmar in the pool; keep that path ("Not quite": it's Myanmar).
countriesB.decoys = countriesB.decoys.filter((d) => d.id !== 'burma');

export const winterOlympicHosts = category({
  id: 'geo-winter-olympic-hosts',
  domain: 'geography',
  prompt: 'Name countries that have hosted the Winter Olympics',
  criteria:
    'Host nations of the Winter Games, 1924–2026 (Milan–Cortina). Sarajevo 1984 counts as Yugoslavia (Bosnia and Herzegovina also accepted); Sochi 2014 as Russia.',
  ...fromPool(COUNTRIES, [
    'france', 'switzerland', 'united-states', 'germany', 'norway', 'italy', 'austria', 'japan',
    'yugoslavia', 'canada', 'russia', 'south-korea', 'china',
  ], { extraAliases: { yugoslavia: ['bosnia', 'bosnia and herzegovina', 'sarajevo'] }, exclude: ['bosnia-and-herzegovina'], merge: { 'west-germany': 'germany', 'soviet-union': 'russia' } }),
  sources: [`${WIKI}List_of_Olympic_Games_host_cities`],
  snapshot: '2026-03-01',
});

export const europeanCapitals = list({
  id: 'geo-european-capitals',
  domain: 'geography',
  prompt: 'Name capital cities in Europe',
  criteria:
    'National capitals of European countries (incl. Moscow, Ankara, Nicosia and the Caucasus capitals). Edinburgh, Cardiff and Belfast are accepted as capitals of UK nations.',
  answers: [
    ['London'], ['Paris'], ['Berlin'], ['Madrid'], ['Rome'], ['Lisbon', 'lisboa'], ['Dublin'],
    ['Amsterdam'], ['Brussels', 'bruxelles'], ['Luxembourg', 'luxembourg city'], ['Bern', 'berne'],
    ['Vienna', 'wien'], ['Prague', 'praha'], ['Warsaw', 'warszawa'], ['Budapest'],
    ['Bratislava'], ['Ljubljana'], ['Zagreb'], ['Sarajevo'], ['Belgrade', 'beograd'],
    ['Podgorica'], ['Tirana', 'tirane'], ['Skopje'], ['Pristina', 'prishtina'], ['Sofia'],
    ['Bucharest', 'bucuresti'], ['Chisinau', 'kishinev'], ['Kyiv', 'kiev'], ['Minsk'],
    ['Moscow', 'moskva'], ['Vilnius'], ['Riga'], ['Tallinn'], ['Helsinki'], ['Stockholm'],
    ['Oslo'], ['Copenhagen', 'kobenhavn'], ['Reykjavik'], ['Athens', 'athina'], ['Valletta'],
    ['Nicosia'], ['Ankara'], ['Tbilisi'], ['Yerevan'], ['Baku'], ['Andorra la Vella'],
    ['Monaco'], ['San Marino'], ['Vaduz'], ['Vatican City', 'vatican'],
    ['Edinburgh'], ['Cardiff'], ['Belfast'],
  ],
  decoys: [
    ['Barcelona'], ['Milan'], ['Munich'], ['Istanbul', 'constantinople'], ['Zurich'], ['Geneva'],
    ['St. Petersburg', 'saint petersburg', 'petersburg'], ['Krakow'], ['Rotterdam'], ['Porto'],
    ['Frankfurt'], ['Hamburg'], ['Manchester'], ['Venice'], ['Florence'], ['Naples'], ['Lyon'],
    ['Marseille'], ['Antwerp'], ['The Hague', 'den haag'], ['Gothenburg'], ['Seville'],
    ['Thessaloniki'], ['Salzburg'], ['Liverpool'], ['Glasgow'], ['Bergen'], ['Odesa', 'odessa'],
    ['Astana', 'nur sultan'], ['Valencia'], ['Cologne'],
  ],
  sources: [`${WIKI}List_of_national_capitals`],
  snapshot: '2026-01-01',
});
