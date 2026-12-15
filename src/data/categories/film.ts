import { category, rows } from '../build';

const WIKI = 'https://en.wikipedia.org/wiki/';

/** Famous films that belong to none (or few) of the film categories — shared decoys. */
const FAMOUS_FILMS = rows([
  ['Avatar'], ['Gravity'], ['The Matrix'], ['Forrest Gump'], ['Fight Club'], ['Goodfellas'],
  ['The Godfather'], ['Gladiator'], ['Joker'], ['The Irishman'], ['Heat'], ['Taxi Driver'],
  ['Casino'], ['Saving Private Ryan'], ['Cast Away'], ['The Terminal'], ['Moneyball'],
  ['The Social Network'], ['La La Land'], ['Barbie'], ['Dune'], ['Top Gun'],
  ['Top Gun: Maverick', 'top gun maverick'], ['The Martian'], ['Arrival'], ['Ad Astra'],
  ['Contact'], ['2001: A Space Odyssey', 'space odyssey', '2001'], ['Blade Runner'],
  ['Blade Runner 2049'], ['Napoleon Dynamite'], ['Napoleon'], ['Jaws'], ['E.T.', 'et'],
  ['Jurassic Park'], ['Star Wars'], ['The Shawshank Redemption', 'shawshank'],
  ['Schindler\'s List'], ['The Silence of the Lambs'], ['Se7en', 'seven'],
  ['The Usual Suspects'], ['Scarface'], ['No Country for Old Men'], ['Fargo'],
  ['Trainspotting'], ['Snatch'], ['American Psycho'], ['The Big Short'], ['Babylon'],
  ['Romeo Must Die'], ['The Great Escape'], ['American Hustle'], ['Gangster Squad'],
  ['Mean Streets'], ['Raging Bull'], ['Hugo'], ['Silence'], ['The Wolfman'],
  ['Parasite'], ['Everything Everywhere All at Once'], ['Whiplash'], ['Memoirs of a Geisha'],
  ['The Truman Show'], ['Good Will Hunting'], ['Back to the Future'], ['Rocky'],
  ['The Lord of the Rings', 'lord of the rings'], ['Harry Potter'], ['Pirates of the Caribbean'],
  ['Mission: Impossible', 'mission impossible'], ['Kingsman'], ['John Wick'],
  ['Shrek'], ['Frozen'], ['The Lion King'],
]);

const without = (ids: string[]) => FAMOUS_FILMS.filter((f) => !ids.includes(f.id));

export const dicaprio = category({
  id: 'film-dicaprio',
  domain: 'film',
  prompt: 'Name movies starring Leonardo DiCaprio',
  criteria: 'Theatrically released feature films with Leonardo DiCaprio in a credited acting role, through 2025.',
  answers: rows([
    ['Critters 3'], ['Poison Ivy'], ["This Boy's Life"], ["What's Eating Gilbert Grape", 'gilbert grape'],
    ['The Quick and the Dead'], ['The Basketball Diaries'], ['Total Eclipse'],
    ['Romeo + Juliet', 'romeo and juliet', 'william shakespeares romeo juliet', 'romeo juliet'],
    ["Marvin's Room"], ['Titanic'], ['The Man in the Iron Mask', 'man in the iron mask', 'iron mask'],
    ['Celebrity'], ['The Beach'], ['Catch Me If You Can'], ['Gangs of New York'],
    ['The Aviator'], ['The Departed'], ['Blood Diamond'], ['Body of Lies'],
    ['Revolutionary Road'], ['Shutter Island'], ['Inception'], ['J. Edgar', 'j edgar'],
    ['Django Unchained', 'django'], ['The Great Gatsby', 'gatsby'],
    ['The Wolf of Wall Street', 'wolf of wall street'], ['The Revenant', 'revenant'],
    ['Once Upon a Time in Hollywood', 'once upon a time in hollywood', 'ouatih'],
    ["Don't Look Up"], ['Killers of the Flower Moon'], ['One Battle After Another'],
  ]),
  decoys: [
    ...without([]),
    ...rows([['The Prestige'], ['Memento'], ['The Dark Knight'], ['Interstellar'], ['Oppenheimer'],
      ['Pulp Fiction'], ['Reservoir Dogs'], ['Kill Bill']]),
  ],
  sources: [`${WIKI}Leonardo_DiCaprio_filmography`],
  snapshot: '2025-10-01',
});

export const nolan = category({
  id: 'film-nolan',
  domain: 'film',
  prompt: 'Name movies directed by Christopher Nolan',
  criteria: 'Feature films directed by Christopher Nolan, through The Odyssey (2026). Short films are excluded.',
  answers: rows([
    ['Following'], ['Memento'], ['Insomnia'], ['Batman Begins'], ['The Prestige'],
    ['The Dark Knight', 'dark knight'], ['Inception'], ['The Dark Knight Rises', 'dark knight rises'],
    ['Interstellar'], ['Dunkirk'], ['Tenet'], ['Oppenheimer'], ['The Odyssey'],
  ]),
  decoys: [
    ...without([]),
    ...rows([['Batman'], ['Batman Returns'], ['Batman Forever'], ['Batman & Robin', 'batman and robin'],
      ['The Batman'], ['Batman v Superman', 'batman vs superman'], ['Man of Steel'], ['Justice League'],
      ['Shutter Island'], ['The Departed'], ['Titanic'], ['Source Code'], ['Looper'], ['Primer'],
      ['Dark City'], ['Doodlebug'], ['Insidious'], ['Inside Man']]),
  ],
  sources: [`${WIKI}Christopher_Nolan_filmography`],
  snapshot: '2026-07-20',
});

export const pixar = category({
  id: 'film-pixar',
  domain: 'film',
  prompt: 'Name Pixar feature films',
  criteria: 'Feature films produced by Pixar Animation Studios, through Toy Story 5 (2026).',
  answers: rows([
    ['Toy Story'], ["A Bug's Life", 'bugs life'], ['Toy Story 2'], ['Monsters, Inc.', 'monsters inc', 'monsters incorporated'],
    ['Finding Nemo', 'nemo'], ['The Incredibles', 'incredibles'], ['Cars'], ['Ratatouille'],
    ['WALL-E', 'walle', 'wall e'], ['Up'], ['Toy Story 3'], ['Cars 2'], ['Brave'],
    ['Monsters University'], ['Inside Out'], ['The Good Dinosaur', 'good dinosaur'],
    ['Finding Dory', 'dory'], ['Cars 3'], ['Coco'], ['Incredibles 2', 'the incredibles 2'],
    ['Toy Story 4'], ['Onward'], ['Soul'], ['Luca'], ['Turning Red'], ['Lightyear'],
    ['Elemental'], ['Inside Out 2'], ['Elio'], ['Hoppers'], ['Toy Story 5'],
  ]),
  decoys: [
    ...without([]),
    ...rows([['Moana'], ['Zootopia'], ['Encanto'], ['Tangled'], ['Aladdin'], ['Kung Fu Panda'],
      ['Madagascar'], ['Despicable Me'], ['Minions'], ['Ice Age'], ['How to Train Your Dragon'],
      ['Wreck-It Ralph'], ['Big Hero 6'], ['Bolt'], ['Lilo & Stitch', 'lilo and stitch'],
      ['Coraline'], ['Spider-Man: Into the Spider-Verse', 'into the spider verse', 'spider verse'],
      ['The Lego Movie'], ['Sing'], ['The Secret Life of Pets'], ['Megamind'],
      ['Monsters vs. Aliens', 'monsters vs aliens'], ['Planes'], ['Planes: Fire & Rescue'],
      ['Ralph Breaks the Internet'], ['Wish'], ['Raya and the Last Dragon'], ['Strange World'],
      ['Chicken Run'], ['Wallace & Gromit'], ['Antz'], ['Over the Hedge'], ['Flushed Away'],
      ['Rio'], ['Trolls'], ['Puss in Boots'], ['Soul Surfer'], ['Luck']]),
  ],
  sources: [`${WIKI}List_of_Pixar_films`],
  snapshot: '2026-07-01',
});

export const bond = category({
  id: 'film-bond',
  domain: 'film',
  prompt: 'Name James Bond movies',
  criteria:
    'The 25 films of the official Eon Productions series, Dr. No (1962) to No Time to Die (2021). Casino Royale (1967) and Never Say Never Again are not Eon films.',
  answers: rows([
    ['Dr. No', 'doctor no', 'dr no'], ['From Russia with Love'], ['Goldfinger'], ['Thunderball'],
    ['You Only Live Twice'], ["On Her Majesty's Secret Service", 'ohmss'],
    ['Diamonds Are Forever'], ['Live and Let Die'], ['The Man with the Golden Gun', 'man with the golden gun', 'golden gun'],
    ['The Spy Who Loved Me', 'spy who loved me'], ['Moonraker'], ['For Your Eyes Only'],
    ['Octopussy'], ['A View to a Kill', 'view to a kill'], ['The Living Daylights', 'living daylights'],
    ['Licence to Kill', 'license to kill'], ['GoldenEye', 'golden eye'],
    ['Tomorrow Never Dies'], ['The World Is Not Enough', 'world is not enough'],
    ['Die Another Day'], ['Casino Royale'], ['Quantum of Solace'], ['Skyfall'], ['Spectre'],
    ['No Time to Die'],
  ]),
  decoys: [
    ...without([]),
    ...rows([['Never Say Never Again'], ['Goldmember', 'austin powers in goldmember'],
      ['The Golden Compass'], ['Johnny English'], ['Austin Powers'], ['Tomorrowland'],
      ['Die Hard'], ['Spy'], ['Spy Kids'], ['The Spy Who Dumped Me'], ['Edge of Tomorrow'],
      ['Live Free or Die Hard'], ['Skyscraper'], ['Spectral']]),
  ],
  sources: [`${WIKI}List_of_James_Bond_films`],
  snapshot: '2025-06-01',
});

export const tarantino = category({
  id: 'film-tarantino',
  domain: 'film',
  prompt: 'Name movies directed by Quentin Tarantino',
  criteria:
    'Feature films directed by Quentin Tarantino (both Kill Bill volumes count). Films he only wrote or produced, and anthology segments, are excluded.',
  answers: rows([
    ['Reservoir Dogs'], ['Pulp Fiction'], ['Jackie Brown'],
    ['Kill Bill: Volume 1', 'kill bill vol 1', 'kill bill 1', 'kill bill volume one', 'kill bill part 1', 'kill bill vol i'],
    ['Kill Bill: Volume 2', 'kill bill vol 2', 'kill bill 2', 'kill bill volume two', 'kill bill part 2', 'kill bill vol ii'],
    ['Death Proof'], ['Inglourious Basterds', 'inglorious bastards', 'inglourious bastards', 'inglorious basterds'],
    ['Django Unchained', 'django'], ['The Hateful Eight', 'hateful eight', 'hateful 8', 'the hateful 8'],
    ['Once Upon a Time in Hollywood', 'once upon a time in hollywood', 'ouatih'],
  ]),
  fanout: { killbill: ['kill-bill-volume-1', 'kill-bill-volume-2'] },
  decoys: [
    ...without([]),
    ...rows([['From Dusk Till Dawn'], ['True Romance'], ['Natural Born Killers'],
      ['Once Upon a Time in the West'], ['Once Upon a Time in America'], ['Desperado'],
      ['Planet Terror'], ['Lock, Stock and Two Smoking Barrels', 'lock stock'],
      ['Grindhouse'], ['Sin City'], ['Four Rooms'], ['The Departed'], ['Titanic'], ['Inception']]),
  ],
  sources: [`${WIKI}Quentin_Tarantino_filmography`],
  snapshot: '2025-06-01',
});

const mcu: [string, ...string[]][] = [
  ['Iron Man'], ['The Incredible Hulk', 'incredible hulk'], ['Iron Man 2'], ['Thor'],
  ['Captain America: The First Avenger', 'the first avenger', 'first avenger', 'captain america 1', 'captain america'],
  ['The Avengers', 'avengers', 'avengers 1', 'avengers assemble'], ['Iron Man 3'],
  ['Thor: The Dark World', 'thor dark world', 'the dark world', 'thor 2'],
  ['Captain America: The Winter Soldier', 'winter soldier', 'the winter soldier', 'captain america 2', 'captain america'],
  ['Guardians of the Galaxy', 'guardians', 'gotg', 'guardians of the galaxy 1', 'guardians of the galaxy vol 1'],
  ['Avengers: Age of Ultron', 'age of ultron', 'ultron', 'avengers 2'],
  ['Ant-Man', 'antman', 'ant man'],
  ['Captain America: Civil War', 'civil war', 'captain america 3', 'captain america'],
  ['Doctor Strange', 'dr strange'],
  ['Guardians of the Galaxy Vol. 2', 'guardians of the galaxy 2', 'guardians 2', 'gotg 2', 'guardians of the galaxy vol 2'],
  ['Spider-Man: Homecoming', 'homecoming', 'spiderman homecoming', 'spider man'],
  ['Thor: Ragnarok', 'ragnarok', 'thor 3'], ['Black Panther'],
  ['Avengers: Infinity War', 'infinity war', 'avengers 3'],
  ['Ant-Man and the Wasp', 'antman and the wasp', 'ant man and the wasp', 'ant man 2'],
  ['Captain Marvel'], ['Avengers: Endgame', 'endgame', 'avengers 4', 'end game'],
  ['Spider-Man: Far From Home', 'far from home', 'spiderman far from home', 'spider man'],
  ['Black Widow'], ['Shang-Chi and the Legend of the Ten Rings', 'shang chi', 'shangchi', 'ten rings'],
  ['Eternals', 'the eternals'], ['Spider-Man: No Way Home', 'no way home', 'spiderman no way home', 'spider man'],
  ['Doctor Strange in the Multiverse of Madness', 'multiverse of madness', 'doctor strange 2', 'dr strange 2', 'doctor strange multiverse of madness'],
  ['Thor: Love and Thunder', 'love and thunder', 'thor 4'],
  ['Black Panther: Wakanda Forever', 'wakanda forever', 'black panther 2'],
  ['Ant-Man and the Wasp: Quantumania', 'quantumania', 'ant man 3', 'antman quantumania', 'ant man quantumania'],
  ['Guardians of the Galaxy Vol. 3', 'guardians of the galaxy 3', 'guardians 3', 'gotg 3', 'guardians of the galaxy vol 3'],
  ['The Marvels', 'marvels', 'captain marvel 2'],
  ['Deadpool & Wolverine', 'deadpool and wolverine', 'deadpool 3'],
  ['Captain America: Brave New World', 'brave new world', 'captain america 4', 'captain america'],
  ['Thunderbolts*', 'thunderbolts', 'the new avengers'],
  ['The Fantastic Four: First Steps', 'fantastic four first steps', 'first steps', 'the fantastic four'],
  ['Spider-Man: Brand New Day', 'brand new day', 'spiderman brand new day', 'spider man 4', 'spider man'],
];

export const marvel = category({
  id: 'film-mcu',
  domain: 'film',
  prompt: 'Name Marvel Cinematic Universe movies',
  criteria:
    'Theatrical films of the Marvel Cinematic Universe released through Spider-Man: Brand New Day (July 2026). Sony and Fox Marvel films are excluded.',
  answers: rows(mcu),
  decoys: [
    ...rows([['X-Men'], ['Logan'], ['Deadpool'], ['Deadpool 2'], ['Venom'], ['Morbius'], ['Madame Web'],
      ['Kraven the Hunter'], ['Spider-Man (2002)', 'spider man 2002', 'spider man', 'spiderman'], ['The Amazing Spider-Man', 'amazing spider man'],
      ['Fantastic Four (2005)', 'fantastic four'], ['Daredevil'], ['Elektra'], ['Ghost Rider'], ['Blade'],
      ['Hulk'], ['Man of Steel'], ['Wonder Woman'], ['Aquaman'], ['The Batman'], ['Superman'],
      ['Shazam!', 'shazam'], ['Suicide Squad'], ['The Flash'], ['Justice League'],
      ['Avengers: Doomsday', 'doomsday', 'avengers 5'], ['Avengers: Secret Wars', 'secret wars'],
      ['Black Adam'], ['Watchmen'], ['The Wolverine'], ['X-Men: Days of Future Past', 'days of future past'],
      ['Spider-Man: Across the Spider-Verse', 'across the spider verse']]),
  ],
  sources: [`${WIKI}List_of_Marvel_Cinematic_Universe_films`],
  snapshot: '2026-08-01',
});
