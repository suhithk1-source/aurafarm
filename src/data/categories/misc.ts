import { category, fromPool, rows } from '../build';
import { US_PRESIDENTS } from '../pools';

const WIKI = 'https://en.wikipedia.org/wiki/';

/* ───────────────────────────── Music ───────────────────────────── */

const swiftAlbums: [string, ...string[]][] = [
  ['Taylor Swift', 'debut', 'self titled', 'taylor swift debut'],
  ['Fearless'], ['Speak Now'], ['Red'], ['1989'], ['Reputation', 'rep'], ['Lover'],
  ['Folklore'], ['Evermore'], ['Midnights'],
  ['The Tortured Poets Department', 'tortured poets department', 'tortured poets', 'ttpd'],
  ['The Life of a Showgirl', 'life of a showgirl', 'showgirl', 'tloas'],
];
for (const a of swiftAlbums) a.push(`${a[0]} taylors version`, `${a[0]} tv`);

export const taylorSwift = category({
  id: 'music-taylor-swift-albums',
  domain: 'music',
  prompt: 'Name Taylor Swift studio albums',
  criteria: "Taylor Swift's studio albums through The Life of a Showgirl (2025). Re-recorded (Taylor's Version) editions count as the original album.",
  answers: rows(swiftAlbums),
  decoys: rows([
    ['Shake It Off'], ['Love Story'], ['Cruel Summer'], ['All Too Well'], ['Anti-Hero'],
    ['Blank Space'], ['Lavender Haze'], ['Cardigan'], ['You Belong with Me'], ['Style'],
    ['Look What You Made Me Do'], ['Willow'], ['Karma'], ['Bad Blood'], ['Delicate'],
    ['Lemonade'], ['Thriller'], ['Sour'], ['Guts'], ['Renaissance'], ['Hit Me Hard and Soft'],
    ['Short n\' Sweet', 'short n sweet'], ['21'], ['25'], ['30'], ['Divide'], ['After Hours'],
    ['Eras Tour', 'the eras tour'], ['Beautiful Eyes'], ['Fearless Tour'],
  ]),
  sources: [`${WIKI}Taylor_Swift_albums_discography`],
  snapshot: '2025-10-03',
});

export const beatles = category({
  id: 'music-beatles-albums',
  domain: 'music',
  prompt: 'Name studio albums by The Beatles',
  criteria: 'The 13 albums of the Beatles\' core catalogue (the 2009 remaster set), including Magical Mystery Tour and Yellow Submarine.',
  answers: rows([
    ['Please Please Me'], ['With the Beatles'], ["A Hard Day's Night", 'hard days night'],
    ['Beatles for Sale'], ['Help!', 'help'], ['Rubber Soul'], ['Revolver'],
    ["Sgt. Pepper's Lonely Hearts Club Band", 'sgt pepper', 'sergeant pepper', 'sgt peppers', 'sergeant peppers lonely hearts club band', 'sgt peppers lonely hearts club band'],
    ['Magical Mystery Tour'], ['The Beatles (White Album)', 'white album', 'the white album', 'the beatles', 'beatles'],
    ['Yellow Submarine'], ['Abbey Road'], ['Let It Be'],
  ]),
  decoys: rows([
    ['1', 'one', 'beatles 1'], ['Imagine'], ['Band on the Run'], ['All Things Must Pass'],
    ['Past Masters'], ['Anthology'], ['Love'], ['Meet the Beatles!', 'meet the beatles'],
    ['Yesterday and Today'], ["Beatles '65", 'beatles 65'], ['Plastic Ono Band'], ['Ram'],
    ['Pet Sounds'], ['Let It Be... Naked', 'let it be naked'], ['Hey Jude'], ['Yesterday'],
    ['Here Comes the Sun'], ['Come Together'], ['Strawberry Fields Forever'], ['Penny Lane'],
    ['Blackbird'], ['Something'], ['Twist and Shout'], ['Sticky Fingers'], ['Exile on Main St.'],
    ['Abbey Road Studios'], ['Double Fantasy'], ['Live at the BBC'], ['Red Album'], ['Blue Album'],
  ]),
  sources: [`${WIKI}The_Beatles_albums_discography`],
  snapshot: '2025-06-01',
});

/* ───────────────────────────── Gaming ───────────────────────────── */

const GEN1 = `Bulbasaur Ivysaur Venusaur Charmander Charmeleon Charizard Squirtle Wartortle Blastoise
Caterpie Metapod Butterfree Weedle Kakuna Beedrill Pidgey Pidgeotto Pidgeot Rattata Raticate
Spearow Fearow Ekans Arbok Pikachu Raichu Sandshrew Sandslash Nidoran♀ Nidorina Nidoqueen
Nidoran♂ Nidorino Nidoking Clefairy Clefable Vulpix Ninetales Jigglypuff Wigglytuff Zubat Golbat
Oddish Gloom Vileplume Paras Parasect Venonat Venomoth Diglett Dugtrio Meowth Persian Psyduck
Golduck Mankey Primeape Growlithe Arcanine Poliwag Poliwhirl Poliwrath Abra Kadabra Alakazam
Machop Machoke Machamp Bellsprout Weepinbell Victreebel Tentacool Tentacruel Geodude Graveler
Golem Ponyta Rapidash Slowpoke Slowbro Magnemite Magneton Farfetch'd Doduo Dodrio Seel Dewgong
Grimer Muk Shellder Cloyster Gastly Haunter Gengar Onix Drowzee Hypno Krabby Kingler Voltorb
Electrode Exeggcute Exeggutor Cubone Marowak Hitmonlee Hitmonchan Lickitung Koffing Weezing
Rhyhorn Rhydon Chansey Tangela Kangaskhan Horsea Seadra Goldeen Seaking Staryu Starmie Mr.Mime
Scyther Jynx Electabuzz Magmar Pinsir Tauros Magikarp Gyarados Lapras Ditto Eevee Vaporeon
Jolteon Flareon Porygon Omanyte Omastar Kabuto Kabutops Aerodactyl Snorlax Articuno Zapdos
Moltres Dratini Dragonair Dragonite Mewtwo Mew`
  .split(/\s+/)
  .filter(Boolean);

const genOneRows: [string, ...string[]][] = GEN1.map((n) => {
  if (n === 'Nidoran♀') return ['Nidoran♀', 'nidoran female', 'nidoran f', 'female nidoran', 'nidoran girl'];
  if (n === 'Nidoran♂') return ['Nidoran♂', 'nidoran male', 'nidoran m', 'male nidoran', 'nidoran boy'];
  if (n === 'Mr.Mime') return ['Mr. Mime', 'mister mime', 'mr mime'];
  if (n === "Farfetch'd") return ["Farfetch'd", 'farfetchd', 'farfetched'];
  return [n];
});

export const pokemonGen1 = category({
  id: 'gaming-pokemon-gen1',
  domain: 'gaming',
  prompt: 'Name Generation I Pokémon',
  criteria: 'The 151 Pokémon of the National Pokédex #001 Bulbasaur to #151 Mew. Typing "Nidoran" twice counts both Nidoran.',
  answers: rows(genOneRows).map((e) =>
    e.name === 'Nidoran♀' ? { ...e, id: 'nidoran-female' } : e.name === 'Nidoran♂' ? { ...e, id: 'nidoran-male' } : e,
  ),
  fanout: { nidoran: ['nidoran-female', 'nidoran-male'] },
  decoys: rows([
    ['Pichu'], ['Togepi'], ['Togetic'], ['Chikorita'], ['Cyndaquil'], ['Totodile'], ['Lugia'],
    ['Ho-Oh'], ['Celebi'], ['Espeon'], ['Umbreon'], ['Leafeon'], ['Glaceon'], ['Sylveon'],
    ['Steelix'], ['Scizor'], ['Crobat'], ['Bellossom'], ['Politoed'], ['Slowking'], ['Kingdra'],
    ['Blissey'], ['Porygon2'], ['Porygon-Z'], ['Magnezone'], ['Rhyperior'], ['Electivire'],
    ['Magmortar'], ['Lickilicky'], ['Tangrowth'], ['Mr. Rime'], ['Munchlax'], ['Happiny'],
    ['Mime Jr.'], ['Smoochum'], ['Elekid'], ['Magby'], ['Tyrogue'], ['Hitmontop'], ['Igglybuff'],
    ['Cleffa'], ['Marill'], ['Sudowoodo'], ['Lucario'], ['Riolu'], ['Greninja'], ['Gardevoir'],
    ['Rayquaza'], ['Groudon'], ['Kyogre'], ['Blaziken'], ['Mudkip'], ['Treecko'], ['Torchic'],
    ['Piplup'], ['Turtwig'], ['Chimchar'], ['Garchomp'], ['Sirfetch\'d'], ['Galarian Meowth'],
    ['Perrserker'], ['Obstagoon'], ['Annihilape'], ['Kleavor'], ['Wyrdeer'], ['Mimikyu'],
    ['Bidoof'], ['Wobbuffet'], ['Ampharos'], ['Mareep'], ['Pikipek'], ['Pidove'], ['Gible'],
  ]),
  sources: ['https://bulbapedia.bulbagarden.net/wiki/List_of_Pok%C3%A9mon_by_National_Pok%C3%A9dex_number'],
  snapshot: '2025-06-01',
});

export const nintendoConsoles = category({
  id: 'gaming-nintendo-consoles',
  domain: 'gaming',
  prompt: 'Name video game consoles released by Nintendo',
  criteria:
    'Nintendo console families, home and handheld, through Nintendo Switch 2 (2025). Revisions such as the DS Lite, 2DS or Switch Lite count as their family and are duplicates.',
  answers: rows([
    ['Color TV-Game', 'color tv game', 'colour tv game'], ['Game & Watch', 'game and watch'],
    ['Nintendo Entertainment System', 'nes', 'famicom', 'family computer'],
    ['Game Boy', 'gameboy', 'gb', 'game boy pocket', 'game boy light'],
    ['Super Nintendo', 'snes', 'super nes', 'super famicom', 'super nintendo entertainment system'],
    ['Virtual Boy'], ['Nintendo 64', 'n64'], ['Game Boy Color', 'gameboy color', 'gbc', 'game boy colour'],
    ['Game Boy Advance', 'gameboy advance', 'gba', 'game boy advance sp', 'gba sp', 'game boy micro'],
    ['Pokémon Mini', 'pokemon mini'], ['GameCube', 'game cube', 'gcn', 'nintendo gamecube'],
    ['Nintendo DS', 'ds', 'nds', 'ds lite', 'dsi', 'dsi xl', 'nintendo dsi'],
    ['Wii', 'nintendo wii', 'wii mini'], ['Nintendo 3DS', '3ds', '3ds xl', '2ds', 'new 3ds', 'new 2ds xl', 'nintendo 2ds', 'new nintendo 3ds'],
    ['Wii U', 'wiiu'], ['Nintendo Switch', 'switch', 'switch lite', 'switch oled', 'nintendo switch lite', 'nintendo switch oled'],
    ['Nintendo Switch 2', 'switch 2'],
  ]),
  decoys: rows([
    ['PlayStation', 'ps1', 'psx'], ['PlayStation 2', 'ps2'], ['PlayStation 3', 'ps3'],
    ['PlayStation 4', 'ps4'], ['PlayStation 5', 'ps5'], ['PlayStation Portable', 'psp'],
    ['PlayStation Vita', 'ps vita', 'vita'], ['Xbox'], ['Xbox 360'], ['Xbox One'],
    ['Xbox Series X'], ['Sega Genesis', 'genesis', 'mega drive'], ['Sega Dreamcast', 'dreamcast'],
    ['Sega Saturn', 'saturn'], ['Game Gear'], ['Atari 2600'], ['Steam Deck'], ['Neo Geo'],
    ['Nokia N-Gage', 'n gage'], ['Ouya'], ['Wii Fit'], ['Super Mario'], ['Game Boy Camera'],
    ['Famicom Disk System'], ['Satellaview'], ['64DD', 'nintendo 64dd'], ['Nintendo Labo'],
    ['Amiibo'], ['Analogue Pocket'], ['Atari Lynx'], ['TurboGrafx-16'],
  ]),
  sources: [`${WIKI}List_of_Nintendo_video_game_consoles`],
  snapshot: '2025-06-05',
});

/* ───────────────────────────── General knowledge ───────────────────────────── */

export const greekGods = category({
  id: 'general-greek-gods',
  domain: 'general',
  prompt: 'Name the Greek Olympian gods',
  criteria:
    'The Twelve Olympians of Greek mythology. Hestia, Dionysus and Hades (an Olympian sibling) are all accepted. Roman names are not.',
  answers: rows([
    ['Zeus'], ['Hera'], ['Poseidon'], ['Demeter'], ['Athena', 'athene', 'pallas athena'],
    ['Apollo'], ['Artemis'], ['Ares'], ['Aphrodite'], ['Hephaestus', 'hephaistos'],
    ['Hermes'], ['Dionysus', 'dionysos'], ['Hestia'], ['Hades'],
  ]),
  decoys: rows([
    ['Jupiter'], ['Juno'], ['Neptune'], ['Ceres'], ['Minerva'], ['Diana'], ['Mars'], ['Venus'],
    ['Vulcan'], ['Mercury'], ['Bacchus'], ['Vesta'], ['Pluto'], ['Persephone'], ['Eros'],
    ['Nike'], ['Heracles', 'hercules'], ['Gaia'], ['Cronus', 'kronos'], ['Rhea'], ['Helios'],
    ['Selene'], ['Eos'], ['Pan'], ['Hecate'], ['Nyx'], ['Uranus'], ['Atlas'], ['Prometheus'],
    ['Odin'], ['Thor'], ['Loki'], ['Ra'], ['Anubis'], ['Achilles'], ['Perseus'], ['Medusa'],
    ['Iris'], ['Hebe'], ['Asclepius'], ['Tyche'], ['Nemesis'], ['Morpheus'], ['Hypnos'], ['Thanatos'],
  ]),
  sources: [`${WIKI}Twelve_Olympians`],
  snapshot: '2025-06-01',
});

export const zodiac = category({
  id: 'general-zodiac',
  domain: 'general',
  prompt: 'Name the signs of the Western zodiac',
  criteria: 'The twelve astrological signs of the tropical (Western) zodiac.',
  answers: rows([
    ['Aries'], ['Taurus'], ['Gemini'], ['Cancer'], ['Leo'], ['Virgo'], ['Libra'],
    ['Scorpio', 'scorpius'], ['Sagittarius'], ['Capricorn', 'capricornus'], ['Aquarius'], ['Pisces'],
  ]),
  decoys: rows([
    ['Ophiuchus'], ['Rat'], ['Ox'], ['Tiger'], ['Rabbit'], ['Dragon'], ['Snake'], ['Horse'],
    ['Goat'], ['Monkey'], ['Rooster'], ['Dog'], ['Pig'], ['Orion'], ['Ursa Major'], ['Cassiopeia'],
    ['Andromeda'], ['Pegasus'], ['Draco'], ['Lyra'], ['Cygnus'], ['Phoenix'], ['Hydra'],
  ]),
  sources: [`${WIKI}Astrological_sign`],
  snapshot: '2025-06-01',
});

export const presidents20th = category({
  id: 'general-presidents-20th',
  domain: 'general',
  prompt: 'Name US presidents who served during the 20th century',
  criteria: 'Presidents who held office at some point between 1901 and 2000 (McKinley through Clinton).',
  surnameAliases: true,
  ...fromPool(US_PRESIDENTS, [
    'william-mckinley', 'theodore-roosevelt', 'william-howard-taft', 'woodrow-wilson',
    'warren-g-harding', 'calvin-coolidge', 'herbert-hoover', 'franklin-d-roosevelt',
    'harry-s-truman', 'dwight-d-eisenhower', 'john-f-kennedy', 'lyndon-b-johnson',
    'richard-nixon', 'gerald-ford', 'jimmy-carter', 'ronald-reagan', 'george-h-w-bush',
    'bill-clinton',
  ]),
  sources: [`${WIKI}List_of_presidents_of_the_United_States`],
  snapshot: '2025-06-01',
});

/* ───────────────────────────── Brands & business ───────────────────────────── */

export const pepsico = category({
  id: 'brands-pepsico',
  domain: 'brands',
  prompt: 'Name brands owned by PepsiCo',
  criteria:
    'Food and beverage brands wholly owned by PepsiCo as of mid-2025. Brands held only through joint ventures or minority stakes (Lipton, Tropicana, Starbucks drinks) are not included.',
  answers: rows([
    ['Pepsi', 'pepsi cola', 'diet pepsi', 'pepsi max', 'pepsi zero sugar', 'pepsi zero'],
    ['Mountain Dew', 'mtn dew', 'dew', 'code red', 'baja blast', 'diet mountain dew'],
    ['Gatorade', 'gatorade zero', 'g2'], ['Aquafina'], ['Bubly'], ['Propel'],
    ['Rockstar Energy', 'rockstar'], ['Muscle Milk'], ['SodaStream', 'soda stream'],
    ['Starry'], ['Mug Root Beer', 'mug'], ['KeVita'], ['Poppi'], ['Frito-Lay', 'frito lay'],
    ["Lay's", 'lays', 'baked lays', 'lays chips'], ['Doritos'], ['Cheetos', 'flamin hot cheetos'],
    ['Fritos'], ['Ruffles'], ['Tostitos'], ['SunChips', 'sun chips'], ['Funyuns'],
    ['Smartfood'], ['Cracker Jack'], ['Rold Gold'], ["Miss Vickie's", 'miss vickies'],
    ["Stacy's", 'stacys', 'stacys pita chips'], ['Sabritas'], ['Walkers', 'walkers crisps'],
    ['Quaker', 'quaker oats'], ["Cap'n Crunch", 'capn crunch', 'captain crunch'],
    ['Life', 'life cereal'], ['Rice-A-Roni', 'rice a roni'], ['Pasta Roni'],
    ['Pearl Milling Company', 'aunt jemima'], ['Siete', 'siete foods'], ['Near East'],
    ['Off the Eaten Path'], ['Bare', 'bare snacks'], ['Munchies'], ['Baken-ets', 'bakenets'],
  ]),
  decoys: rows([
    ['Coca-Cola', 'coke', 'coca cola', 'diet coke', 'coke zero'], ['Sprite'], ['Fanta'],
    ['Dr Pepper', 'dr. pepper'], ['Powerade'], ['Dasani'], ['Vitaminwater', 'vitamin water'],
    ['Smartwater', 'smart water'], ['Minute Maid'], ['Monster', 'monster energy'], ['Red Bull'],
    ['Pringles'], ['Takis'], ['Cheez-It', 'cheez it', 'cheezits'], ['Goldfish'], ['Kit Kat'],
    ['Snapple'], ['Canada Dry'], ['Sunkist'], ['A&W', 'a and w'], ['Simply', 'simply orange'],
    ['Honest Tea'], ['Kettle Brand', 'kettle chips'], ['Cape Cod'], ['Utz'], ['Herr\'s'],
    ['Pop-Tarts', 'pop tarts'], ['Frosted Flakes'], ['Cheerios'], ['Lucky Charms'], ['Oreo'],
    ['Ritz'], ['Kraft'], ['Heinz'], ['Nestle'], ['Perrier'], ['San Pellegrino'], ['Fiji Water'],
    ['Glaceau'], ['Body Armor', 'bodyarmor'], ['Prime', 'prime hydration'], ['Celsius'],
    ['Olipop'], ['La Croix', 'lacroix'], ['Lipton'], ['Tropicana'], ['Brisk'], ['Starbucks'],
    ['7 Up', '7up', 'seven up'], ['Sierra Mist'], ['Naked Juice', 'naked'], ['Sabra'],
  ]),
  sources: ['https://www.pepsico.com/our-brands/brand-portfolio', `${WIKI}List_of_PepsiCo_brands`],
  snapshot: '2025-06-01',
});

export const dowJones = category({
  id: 'business-dow-jones',
  domain: 'business',
  prompt: 'Name companies in the Dow Jones Industrial Average',
  criteria: 'The 30 component companies of the DJIA as of June 2025. Tickers are accepted.',
  answers: rows([
    ['3M', 'mmm', 'three m'], ['American Express', 'amex', 'axp'], ['Amgen', 'amgn'],
    ['Amazon', 'amzn'], ['Apple', 'aapl'], ['Boeing', 'ba'], ['Caterpillar', 'cat'],
    ['Chevron', 'cvx'], ['Cisco', 'csco', 'cisco systems'], ['Coca-Cola', 'ko', 'coke', 'coca cola'],
    ['Disney', 'walt disney', 'the walt disney company', 'dis'], ['Goldman Sachs', 'gs', 'goldman'],
    ['Home Depot', 'hd', 'the home depot'], ['Honeywell', 'hon'], ['IBM', 'international business machines'],
    ['Johnson & Johnson', 'jnj', 'j and j', 'johnson and johnson'],
    ['JPMorgan Chase', 'jpmorgan', 'jp morgan', 'jpm', 'jp morgan chase', 'chase'],
    ["McDonald's", 'mcdonalds', 'mcd'], ['Merck', 'mrk'], ['Microsoft', 'msft'], ['Nike', 'nke'],
    ['Nvidia', 'nvda'], ['Procter & Gamble', 'p and g', 'pg', 'procter and gamble', 'proctor and gamble'],
    ['Salesforce', 'crm'], ['Sherwin-Williams', 'shw', 'sherwin williams'], ['Travelers', 'trv', 'the travelers companies'],
    ['UnitedHealth', 'unh', 'unitedhealth group', 'united health', 'united healthcare'],
    ['Verizon', 'vz'], ['Visa', 'v'], ['Walmart', 'wmt', 'wal mart'],
  ]),
  decoys: rows([
    ['Intel'], ['Walgreens'], ['Dow Inc.', 'dow'], ['ExxonMobil', 'exxon'], ['Pfizer'],
    ['General Electric', 'ge'], ['Tesla'], ['Alphabet', 'google'], ['Meta', 'facebook'],
    ['Netflix'], ['Berkshire Hathaway'], ['Oracle'], ['PepsiCo', 'pepsi'], ['AT&T', 'at and t'],
    ['Ford'], ['General Motors', 'gm'], ['Costco'], ['Target'], ['Starbucks'], ['Mastercard'],
    ['Bank of America'], ['Wells Fargo'], ['Morgan Stanley'], ['Raytheon'], ['Kraft Heinz'],
    ['Adobe'], ['AMD'], ['Qualcomm'], ['Broadcom'], ['Eli Lilly', 'lilly'], ['Abbott'],
    ['Lockheed Martin'], ['FedEx'], ['UPS'], ['Uber'], ['Airbnb'], ['PayPal'], ['Comcast'],
  ]),
  sources: ['https://www.spglobal.com/spdji/en/indices/equity/dow-jones-industrial-average/', `${WIKI}Dow_Jones_Industrial_Average#Components`],
  snapshot: '2025-06-01',
});
