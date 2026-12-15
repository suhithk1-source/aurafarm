import { list } from '../build';

const WIKI = 'https://en.wikipedia.org/wiki/';

export const pokemonTypes = list({
  id: 'gaming-pokemon-types',
  domain: 'gaming',
  prompt: 'Name Pokémon types',
  criteria: 'The 18 elemental types of the core series.',
  answers: [
    ['Normal'], ['Fire'], ['Water'], ['Grass'], ['Electric'], ['Ice'], ['Fighting'], ['Poison'],
    ['Ground'], ['Flying'], ['Psychic'], ['Bug'], ['Rock'], ['Ghost'], ['Dragon'], ['Dark'],
    ['Steel'], ['Fairy'],
  ],
  decoys: [
    ['Light'], ['Metal'], ['Earth'], ['Wind'], ['Air'], ['Sound'], ['Shadow'], ['Plant'],
    ['Lightning'], ['Stellar'], ['Cosmic'], ['Magic'], ['Legendary'], ['Mythical'],
  ],
  sources: ['https://bulbapedia.bulbagarden.net/wiki/Type'],
  snapshot: '2026-01-01',
});

export const pokemonStarters = list({
  id: 'gaming-pokemon-starters',
  domain: 'gaming',
  prompt: 'Name starter Pokémon from the main games',
  criteria: 'The 27 first-partner Pokémon (basic forms) offered at the start of the Generation I–IX core games. Pikachu and Eevee from Yellow/Let’s Go are not included.',
  answers: [
    ['Bulbasaur'], ['Charmander'], ['Squirtle'], ['Chikorita'], ['Cyndaquil'], ['Totodile'],
    ['Treecko'], ['Torchic'], ['Mudkip'], ['Turtwig'], ['Chimchar'], ['Piplup'], ['Snivy'],
    ['Tepig'], ['Oshawott'], ['Chespin'], ['Fennekin'], ['Froakie'], ['Rowlet'], ['Litten'],
    ['Popplio'], ['Grookey'], ['Scorbunny'], ['Sobble'], ['Sprigatito'], ['Fuecoco'], ['Quaxly'],
  ],
  decoys: [
    ['Pikachu'], ['Eevee'], ['Charizard'], ['Blastoise'], ['Venusaur'], ['Charmeleon'],
    ['Ivysaur'], ['Wartortle'], ['Greninja'], ['Typhlosion'], ['Blaziken'], ['Infernape'],
    ['Lucario'], ['Jigglypuff'], ['Meowth'], ['Psyduck'], ['Togepi'], ['Riolu'], ['Mewtwo'],
    ['Mew'], ['Incineroar'], ['Decidueye'], ['Cinderace'], ['Rillaboom'], ['Inteleon'],
    ['Meowscarada'], ['Skeledirge'], ['Quaquaval'], ['Sceptile'], ['Swampert'], ['Torterra'],
    ['Empoleon'], ['Serperior'], ['Emboar'], ['Samurott'], ['Chesnaught'], ['Delphox'],
    ['Primarina'], ['Meganium'], ['Feraligatr'],
  ],
  sources: ['https://bulbapedia.bulbagarden.net/wiki/Starter_Pok%C3%A9mon'],
  snapshot: '2026-01-01',
});

export const zelda = list({
  id: 'gaming-zelda',
  domain: 'gaming',
  prompt: 'Name mainline Legend of Zelda games',
  criteria: 'The 21 mainline Zelda games, The Legend of Zelda (1986) to Echoes of Wisdom (2024). Spin-offs (Hyrule Warriors, CD-i games, Cadence of Hyrule…) and remakes don’t count separately.',
  answers: [
    ['The Legend of Zelda', 'legend of zelda', 'zelda 1', 'zelda'],
    ['Zelda II: The Adventure of Link', 'adventure of link', 'zelda 2', 'zelda ii'],
    ['A Link to the Past', 'link to the past', 'alttp'], ["Link's Awakening", 'links awakening'],
    ['Ocarina of Time', 'oot'], ["Majora's Mask", 'majoras mask'],
    ['Oracle of Seasons'], ['Oracle of Ages'], ['Four Swords'], ['The Wind Waker', 'wind waker'],
    ['Four Swords Adventures'], ['The Minish Cap', 'minish cap'], ['Twilight Princess'],
    ['Phantom Hourglass'], ['Spirit Tracks'], ['Skyward Sword'],
    ['A Link Between Worlds', 'link between worlds'], ['Tri Force Heroes', 'triforce heroes'],
    ['Breath of the Wild', 'botw'], ['Tears of the Kingdom', 'totk'], ['Echoes of Wisdom'],
  ],
  decoys: [
    ['Hyrule Warriors'], ['Age of Calamity', 'hyrule warriors age of calamity'], ['Cadence of Hyrule'],
    ['Link: The Faces of Evil', 'faces of evil'], ['Zelda: The Wand of Gamelon', 'wand of gamelon'],
    ["Zelda's Adventure"], ['Super Mario 64'], ['Metroid'], ['Kid Icarus'], ['Elden Ring'],
    ['Skyrim'], ['Oracle of Secrets'], ['Ocarina of Time 3D'], ['Wind Waker HD'],
  ],
  sources: [`${WIKI}The_Legend_of_Zelda`],
  snapshot: '2026-01-01',
});

export const stellantis = list({
  id: 'brands-stellantis',
  domain: 'brands',
  prompt: 'Name car brands owned by Stellantis',
  criteria: 'The 14 automotive brands in the Stellantis group.',
  answers: [
    ['Abarth'], ['Alfa Romeo', 'alfa'], ['Chrysler'], ['Citroën', 'citroen'], ['Dodge'],
    ['DS Automobiles', 'ds'], ['Fiat'], ['Jeep'], ['Lancia'], ['Maserati'], ['Opel'],
    ['Peugeot'], ['Ram', 'ram trucks'], ['Vauxhall'],
  ],
  decoys: [
    ['Ferrari'], ['Lamborghini'], ['Ford'], ['Chevrolet', 'chevy'], ['Renault'], ['Volkswagen', 'vw'],
    ['Audi'], ['BMW'], ['Mercedes-Benz', 'mercedes'], ['Toyota'], ['Honda'], ['Nissan'],
    ['Cadillac'], ['Buick'], ['GMC'], ['Lincoln'], ['Tesla'], ['Porsche'], ['Bugatti'],
    ['Plymouth'], ['Pontiac'], ['Saab'], ['Skoda'], ['SEAT'], ['Dacia'], ['Hyundai'], ['Kia'],
    ['Volvo'], ['Jaguar'], ['Land Rover'], ['Mini'], ['Rolls-Royce'], ['Bentley'], ['Lotus'],
    ['Leapmotor'], ['Mopar'], ['Comau'],
  ],
  sources: ['https://www.stellantis.com/en/brands'],
  snapshot: '2026-01-01',
});
