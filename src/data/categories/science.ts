import { list } from '../build';

const WIKI = 'https://en.wikipedia.org/wiki/';

export const elements = list({
  id: 'science-elements',
  domain: 'science',
  prompt: 'Name chemical elements',
  criteria: 'Any of the 118 elements of the periodic table. Chemical symbols are accepted; British spellings too.',
  answers: [
    ['Hydrogen', 'h'], ['Helium', 'he'], ['Lithium', 'li'], ['Beryllium', 'be'], ['Boron', 'b'],
    ['Carbon', 'c'], ['Nitrogen', 'n'], ['Oxygen', 'o'], ['Fluorine', 'f'], ['Neon', 'ne'],
    ['Sodium', 'na'], ['Magnesium', 'mg'], ['Aluminum', 'al', 'aluminium'], ['Silicon', 'si'],
    ['Phosphorus', 'p'], ['Sulfur', 's', 'sulphur'], ['Chlorine', 'cl'], ['Argon', 'ar'],
    ['Potassium', 'k'], ['Calcium', 'ca'], ['Scandium', 'sc'], ['Titanium', 'ti'],
    ['Vanadium', 'v'], ['Chromium', 'cr'], ['Manganese', 'mn'], ['Iron', 'fe'], ['Cobalt', 'co'],
    ['Nickel', 'ni'], ['Copper', 'cu'], ['Zinc', 'zn'], ['Gallium', 'ga'], ['Germanium', 'ge'],
    ['Arsenic', 'as'], ['Selenium', 'se'], ['Bromine', 'br'], ['Krypton', 'kr'],
    ['Rubidium', 'rb'], ['Strontium', 'sr'], ['Yttrium', 'y'], ['Zirconium', 'zr'],
    ['Niobium', 'nb'], ['Molybdenum', 'mo'], ['Technetium', 'tc'], ['Ruthenium', 'ru'],
    ['Rhodium', 'rh'], ['Palladium', 'pd'], ['Silver', 'ag'], ['Cadmium', 'cd'], ['Indium', 'in'],
    ['Tin', 'sn'], ['Antimony', 'sb'], ['Tellurium', 'te'], ['Iodine', 'i'], ['Xenon', 'xe'],
    ['Cesium', 'cs', 'caesium'], ['Barium', 'ba'], ['Lanthanum', 'la'], ['Cerium', 'ce'],
    ['Praseodymium', 'pr'], ['Neodymium', 'nd'], ['Promethium', 'pm'], ['Samarium', 'sm'],
    ['Europium', 'eu'], ['Gadolinium', 'gd'], ['Terbium', 'tb'], ['Dysprosium', 'dy'],
    ['Holmium', 'ho'], ['Erbium', 'er'], ['Thulium', 'tm'], ['Ytterbium', 'yb'],
    ['Lutetium', 'lu'], ['Hafnium', 'hf'], ['Tantalum', 'ta'], ['Tungsten', 'w', 'wolfram'],
    ['Rhenium', 're'], ['Osmium', 'os'], ['Iridium', 'ir'], ['Platinum', 'pt'], ['Gold', 'au'],
    ['Mercury', 'hg'], ['Thallium', 'tl'], ['Lead', 'pb'], ['Bismuth', 'bi'], ['Polonium', 'po'],
    ['Astatine', 'at'], ['Radon', 'rn'], ['Francium', 'fr'], ['Radium', 'ra'], ['Actinium', 'ac'],
    ['Thorium', 'th'], ['Protactinium', 'pa'], ['Uranium', 'u'], ['Neptunium', 'np'],
    ['Plutonium', 'pu'], ['Americium', 'am'], ['Curium', 'cm'], ['Berkelium', 'bk'],
    ['Californium', 'cf'], ['Einsteinium', 'es'], ['Fermium', 'fm'], ['Mendelevium', 'md'],
    ['Nobelium', 'no'], ['Lawrencium', 'lr'], ['Rutherfordium', 'rf'], ['Dubnium', 'db'],
    ['Seaborgium', 'sg'], ['Bohrium', 'bh'], ['Hassium', 'hs'], ['Meitnerium', 'mt'],
    ['Darmstadtium', 'ds'], ['Roentgenium', 'rg'], ['Copernicium', 'cn'], ['Nihonium', 'nh'],
    ['Flerovium', 'fl'], ['Moscovium', 'mc'], ['Livermorium', 'lv'], ['Tennessine', 'ts'],
    ['Oganesson', 'og'],
  ],
  decoys: [
    ['Water'], ['Steel'], ['Bronze'], ['Brass'], ['Kryptonite'], ['Vibranium'], ['Adamantium'],
    ['Titanium Dioxide'], ['Salt'], ['Plastic'], ['Diamond'], ['Graphite'], ['Ozone'],
    ['Uranus'], ['Neptune'], ['Pluto'], ['Iridescent'],
  ],
  sources: ['https://iupac.org/what-we-do/periodic-table-of-elements/'],
  snapshot: '2026-01-01',
});

export const planets = list({
  id: 'science-planets',
  domain: 'science',
  prompt: 'Name the planets of our solar system',
  criteria: 'The eight IAU planets. Pluto has been a dwarf planet since 2006.',
  answers: [
    ['Mercury'], ['Venus'], ['Earth'], ['Mars'], ['Jupiter'], ['Saturn'], ['Uranus'], ['Neptune'],
  ],
  decoys: [
    ['Pluto'], ['Ceres'], ['Eris'], ['Makemake'], ['Haumea'], ['Sun', 'the sun'], ['Moon', 'the moon'],
    ['Titan'], ['Europa'], ['Ganymede'], ['Io'], ['Planet X'], ['Nibiru'],
  ],
  sources: [`${WIKI}Planet#Solar_System`],
  snapshot: '2026-01-01',
});

export const moonPhases = list({
  id: 'science-moon-phases',
  domain: 'science',
  prompt: 'Name the eight phases of the Moon',
  criteria: 'The eight conventional lunar phases.',
  answers: [
    ['New Moon'], ['Waxing Crescent'], ['First Quarter', 'first quarter moon'],
    ['Waxing Gibbous'], ['Full Moon'], ['Waning Gibbous'],
    ['Third Quarter', 'last quarter', 'third quarter moon', 'last quarter moon'],
    ['Waning Crescent'],
  ],
  decoys: [
    ['Half Moon'], ['Blue Moon'], ['Blood Moon'], ['Harvest Moon'], ['Supermoon'],
    ['Crescent', 'crescent moon'], ['Gibbous', 'gibbous moon'], ['Eclipse', 'lunar eclipse'],
    ['Quarter Moon'], ['Dark Moon'],
  ],
  sources: [`${WIKI}Lunar_phase`],
  snapshot: '2026-01-01',
});

export const constellations = list({
  id: 'science-constellations',
  domain: 'science',
  prompt: 'Name constellations',
  criteria: 'Any of the 88 constellations recognized by the IAU. Common English names are accepted for some (Southern Cross, Great Bear…). Asterisms like the Big Dipper are not constellations.',
  answers: [
    ['Andromeda'], ['Antlia'], ['Apus'], ['Aquarius'], ['Aquila'], ['Ara'], ['Aries'], ['Auriga'],
    ['Bootes'], ['Caelum'], ['Camelopardalis'], ['Cancer'], ['Canes Venatici'],
    ['Canis Major', 'great dog'], ['Canis Minor', 'little dog'], ['Capricornus', 'capricorn'],
    ['Carina'], ['Cassiopeia'], ['Centaurus'], ['Cepheus'], ['Cetus'], ['Chamaeleon', 'chameleon'],
    ['Circinus'], ['Columba'], ['Coma Berenices'], ['Corona Australis'], ['Corona Borealis'],
    ['Corvus'], ['Crater'], ['Crux', 'southern cross'], ['Cygnus', 'the swan'], ['Delphinus'],
    ['Dorado'], ['Draco'], ['Equuleus'], ['Eridanus'], ['Fornax'], ['Gemini'], ['Grus'],
    ['Hercules'], ['Horologium'], ['Hydra'], ['Hydrus'], ['Indus'], ['Lacerta'], ['Leo'],
    ['Leo Minor'], ['Lepus'], ['Libra'], ['Lupus'], ['Lynx'], ['Lyra'], ['Mensa'],
    ['Microscopium'], ['Monoceros'], ['Musca'], ['Norma'], ['Octans'], ['Ophiuchus'], ['Orion'],
    ['Pavo'], ['Pegasus'], ['Perseus'], ['Phoenix'], ['Pictor'], ['Pisces'], ['Piscis Austrinus'],
    ['Puppis'], ['Pyxis'], ['Reticulum'], ['Sagitta'], ['Sagittarius'], ['Scorpius', 'scorpio'],
    ['Sculptor'], ['Scutum'], ['Serpens'], ['Sextans'], ['Taurus'], ['Telescopium'],
    ['Triangulum'], ['Triangulum Australe'], ['Tucana'], ['Ursa Major', 'great bear'],
    ['Ursa Minor', 'little bear'], ['Vela'], ['Virgo'], ['Volans'], ['Vulpecula'],
  ],
  decoys: [
    ['Big Dipper', 'the big dipper', 'plough', 'the plough'], ['Little Dipper', 'the little dipper'],
    ["Orion's Belt", 'orions belt'], ['Pleiades', 'seven sisters'], ['Summer Triangle'],
    ['Polaris', 'north star'], ['Sirius'], ['Betelgeuse'], ['Milky Way'], ['Argo Navis', 'argo'],
    ['Ophiucus'],
  ],
  sources: ['https://www.iau.org/public/themes/constellations/'],
  snapshot: '2026-01-01',
});

export const greekAlphabet = list({
  id: 'language-greek-alphabet',
  domain: 'language',
  prompt: 'Name letters of the Greek alphabet',
  criteria: 'The 24 letters of the modern Greek alphabet.',
  answers: [
    ['Alpha'], ['Beta'], ['Gamma'], ['Delta'], ['Epsilon'], ['Zeta'], ['Eta'], ['Theta'],
    ['Iota'], ['Kappa'], ['Lambda', 'lamda'], ['Mu'], ['Nu'], ['Xi'], ['Omicron'], ['Pi'],
    ['Rho'], ['Sigma'], ['Tau'], ['Upsilon'], ['Phi'], ['Chi'], ['Psi'], ['Omega'],
  ],
  decoys: [['Aleph'], ['Digamma'], ['Sampi'], ['Koppa'], ['Stigma'], ['Omega Psi Phi']],
  sources: [`${WIKI}Greek_alphabet`],
  snapshot: '2026-01-01',
});

export const natoAlphabet = list({
  id: 'language-nato-alphabet',
  domain: 'language',
  prompt: 'Name words of the NATO phonetic alphabet',
  criteria: 'The 26 code words, Alfa to Zulu (Alpha and Juliet spellings accepted).',
  answers: [
    ['Alfa', 'alpha'], ['Bravo'], ['Charlie'], ['Delta'], ['Echo'], ['Foxtrot'], ['Golf'],
    ['Hotel'], ['India'], ['Juliett', 'juliet'], ['Kilo'], ['Lima'], ['Mike'], ['November'],
    ['Oscar'], ['Papa'], ['Quebec'], ['Romeo'], ['Sierra'], ['Tango'], ['Uniform'], ['Victor'],
    ['Whiskey', 'whisky'], ['X-ray', 'xray'], ['Yankee'], ['Zulu'],
  ],
  decoys: [
    ['Able'], ['Baker'], ['Dog'], ['Easy'], ['Fox'], ['George'], ['How'], ['Item'], ['Jig'],
    ['King'], ['Love'], ['Nan'], ['Oboe'], ['Peter'], ['Queen'], ['Roger'], ['Sugar'],
    ['Uncle'], ['William'], ['Yoke'], ['Zebra'], ['Zero'], ['Zed'],
  ],
  sources: ['https://www.nato.int/nato_static_fl2014/assets/pdf/pdf_2018_08/20180802_1808-alphabet.pdf'],
  snapshot: '2026-01-01',
});
