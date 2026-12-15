import { category, fromPool, list } from '../build';
import { US_PRESIDENTS } from '../pools';

const WIKI = 'https://en.wikipedia.org/wiki/';

export const allPresidents = category({
  id: 'history-us-presidents',
  domain: 'history',
  prompt: 'Name US presidents',
  criteria: 'Any of the 45 people who have served as President (Cleveland and Trump counted once).',
  ...fromPool(US_PRESIDENTS, US_PRESIDENTS.map((p) => p.id), {
    extraDecoys: [
      { id: 'benjamin-franklin', name: 'Benjamin Franklin', aliases: ['ben franklin'] },
      { id: 'alexander-hamilton', name: 'Alexander Hamilton' },
      { id: 'kamala-harris', name: 'Kamala Harris' }, { id: 'al-gore', name: 'Al Gore' },
      { id: 'hillary-clinton', name: 'Hillary Clinton' }, { id: 'dick-cheney', name: 'Dick Cheney' },
      { id: 'mike-pence', name: 'Mike Pence' }, { id: 'jd-vance', name: 'JD Vance', aliases: ['j d vance'] },
      { id: 'john-mccain', name: 'John McCain' }, { id: 'mitt-romney', name: 'Mitt Romney' },
      { id: 'robert-kennedy', name: 'Robert F. Kennedy', aliases: ['rfk', 'bobby kennedy'] },
    ],
  }),
  surnameAliases: true,
  sources: [`${WIKI}List_of_presidents_of_the_United_States`],
  snapshot: '2026-01-01',
});

export const currencyPortraits = list({
  id: 'history-us-banknote-portraits',
  domain: 'history',
  prompt: 'Name the people on current US paper money',
  criteria: 'The portraits on the $1, $2, $5, $10, $20, $50 and $100 notes in circulation.',
  surnameAliases: true,
  answers: [
    ['George Washington'], ['Thomas Jefferson'], ['Abraham Lincoln', 'abe lincoln'],
    ['Alexander Hamilton'], ['Andrew Jackson'], ['Ulysses S. Grant', 'ulysses grant'],
    ['Benjamin Franklin', 'ben franklin'],
  ],
  decoys: [
    ['Harriet Tubman'], ['John Adams'], ['Franklin D. Roosevelt', 'fdr', 'franklin roosevelt'],
    ['John F. Kennedy', 'jfk'], ['Theodore Roosevelt', 'teddy roosevelt'], ['James Madison'],
    ['Salmon P. Chase'], ['William McKinley'], ['Grover Cleveland'], ['Woodrow Wilson'],
    ['Susan B. Anthony'], ['Sacagawea'], ['Dwight D. Eisenhower', 'eisenhower'], ['Ronald Reagan'],
  ],
  sources: ['https://www.uscurrency.gov/denominations'],
  snapshot: '2026-01-01',
});

export const henryWives = list({
  id: 'history-henry-viii-wives',
  domain: 'history',
  prompt: 'Name the six wives of Henry VIII',
  criteria: 'Full names are needed where first names repeat (three Catherines, two Annes).',
  answers: [
    ['Catherine of Aragon', 'katherine of aragon'], ['Anne Boleyn'], ['Jane Seymour'],
    ['Anne of Cleves'], ['Catherine Howard', 'katherine howard'], ['Catherine Parr', 'katherine parr'],
  ],
  decoys: [
    ['Mary Boleyn'], ['Elizabeth I', 'elizabeth'], ['Mary I', 'bloody mary'], ['Mary, Queen of Scots', 'mary queen of scots'],
    ['Elizabeth of York'], ['Margaret Tudor'], ['Lady Jane Grey', 'jane grey'], ['Bessie Blount'],
  ],
  fanout: {
    catherine: ['catherine-of-aragon', 'catherine-howard', 'catherine-parr'],
    katherine: ['catherine-of-aragon', 'catherine-howard', 'catherine-parr'],
    anne: ['anne-boleyn', 'anne-of-cleves'],
  },
  sources: [`${WIKI}Wives_of_Henry_VIII`],
  snapshot: '2026-01-01',
});

export const ancientWonders = list({
  id: 'history-ancient-wonders',
  domain: 'history',
  prompt: 'Name the Seven Wonders of the Ancient World',
  criteria: 'The classical list of seven wonders.',
  answers: [
    ['Great Pyramid of Giza', 'great pyramid', 'pyramids of giza', 'pyramid of giza', 'pyramids', 'giza pyramids', 'pyramid of khufu'],
    ['Hanging Gardens of Babylon', 'hanging gardens'], ['Temple of Artemis', 'temple of artemis at ephesus'],
    ['Statue of Zeus at Olympia', 'statue of zeus'], ['Mausoleum at Halicarnassus', 'mausoleum of halicarnassus', 'mausoleum'],
    ['Colossus of Rhodes', 'colossus'], ['Lighthouse of Alexandria', 'pharos of alexandria', 'pharos', 'lighthouse'],
  ],
  decoys: [
    ['Great Wall of China', 'great wall'], ['Colosseum'], ['Petra'], ['Machu Picchu'],
    ['Taj Mahal'], ['Christ the Redeemer'], ['Chichen Itza'], ['Stonehenge'], ['Parthenon'],
    ['Great Sphinx', 'sphinx'], ['Library of Alexandria'], ['Acropolis'], ['Angkor Wat'],
  ],
  sources: [`${WIKI}Seven_Wonders_of_the_Ancient_World`],
  snapshot: '2026-01-01',
});

export const deadlySins = list({
  id: 'culture-deadly-sins',
  domain: 'culture',
  prompt: 'Name the seven deadly sins',
  criteria: 'The traditional seven: pride, greed, wrath, envy, lust, gluttony, sloth (common synonyms accepted).',
  answers: [
    ['Pride', 'vanity', 'superbia'], ['Greed', 'avarice', 'covetousness'], ['Wrath', 'anger'],
    ['Envy', 'jealousy'], ['Lust'], ['Gluttony'], ['Sloth', 'laziness', 'acedia'],
  ],
  decoys: [['Hate'], ['Lying', 'deceit'], ['Murder'], ['Theft'], ['Despair'], ['Selfishness']],
  sources: [`${WIKI}Seven_deadly_sins`],
  snapshot: '2026-01-01',
});

export const chineseZodiac = list({
  id: 'culture-chinese-zodiac',
  domain: 'culture',
  prompt: 'Name the animals of the Chinese zodiac',
  criteria: 'The twelve animals; Goat/Sheep/Ram and Pig/Boar are the same sign.',
  answers: [
    ['Rat', 'mouse'], ['Ox', 'cow', 'bull', 'buffalo'], ['Tiger'], ['Rabbit', 'hare'], ['Dragon'],
    ['Snake', 'serpent'], ['Horse'], ['Goat', 'sheep', 'ram'], ['Monkey'], ['Rooster', 'chicken', 'hen', 'cockerel'],
    ['Dog'], ['Pig', 'boar'],
  ],
  decoys: [['Cat'], ['Panda'], ['Lion'], ['Fox'], ['Bear'], ['Crane'], ['Phoenix'], ['Turtle'], ['Elephant']],
  sources: [`${WIKI}Chinese_zodiac`],
  snapshot: '2026-01-01',
});

export const reindeer = list({
  id: 'culture-santas-reindeer',
  domain: 'culture',
  prompt: "Name Santa's reindeer",
  criteria: 'The eight from “A Visit from St. Nicholas” plus Rudolph.',
  answers: [
    ['Dasher'], ['Dancer'], ['Prancer'], ['Vixen'], ['Comet'], ['Cupid'],
    ['Donner', 'donder', 'dunder'], ['Blitzen', 'blixem'], ['Rudolph'],
  ],
  decoys: [['Olive'], ['Sven'], ['Clarice'], ['Frosty'], ['Grinch'], ['Max'], ['Comet Tail']],
  sources: [`${WIKI}Santa_Claus%27s_reindeer`],
  snapshot: '2026-01-01',
});

export const sevenDwarfs = list({
  id: 'culture-seven-dwarfs',
  domain: 'culture',
  prompt: 'Name the Seven Dwarfs from Disney’s Snow White',
  criteria: 'The seven dwarfs of the 1937 film.',
  answers: [['Doc'], ['Grumpy'], ['Happy'], ['Sleepy'], ['Bashful'], ['Sneezy'], ['Dopey']],
  decoys: [['Hungry'], ['Lazy'], ['Smiley'], ['Snoopy'], ['Jolly'], ['Shy'], ['Sad'], ['Gimli'], ['Snow White']],
  sources: [`${WIKI}Seven_Dwarfs`],
  snapshot: '2026-01-01',
});

export const disneyPrincesses = list({
  id: 'culture-disney-princesses',
  domain: 'film',
  prompt: 'Name the official Disney Princesses',
  criteria: 'The 13 characters in Disney’s official Princess line-up. Elsa and Anna belong to the Frozen franchise, not the line-up.',
  answers: [
    ['Snow White'], ['Cinderella'], ['Aurora', 'sleeping beauty', 'briar rose'], ['Ariel'],
    ['Belle'], ['Jasmine'], ['Pocahontas'], ['Mulan', 'fa mulan'], ['Tiana'], ['Rapunzel'],
    ['Merida'], ['Moana'], ['Raya'],
  ],
  decoys: [
    ['Elsa'], ['Anna'], ['Tinker Bell', 'tinkerbell'], ['Esmeralda'], ['Megara', 'meg'],
    ['Jane'], ['Alice'], ['Wendy'], ['Giselle'], ['Mirabel'], ['Asha'], ['Kida'], ['Vanellope'],
    ['Nala'], ['Fiona', 'princess fiona'], ['Leia', 'princess leia'], ['Peach', 'princess peach'], ['Sofia'],
  ],
  sources: ['https://princess.disney.com/'],
  snapshot: '2026-01-01',
});

export const bibleBooks = list({
  id: 'literature-bible-books',
  domain: 'literature',
  prompt: 'Name books of the Bible',
  criteria: 'The 66 books of the Protestant Bible. Numbered books need their number (“1 Kings”, “First Kings”).',
  answers: [
    ['Genesis'], ['Exodus'], ['Leviticus'], ['Numbers'], ['Deuteronomy'], ['Joshua'], ['Judges'],
    ['Ruth'], ['1 Samuel', 'first samuel', 'i samuel'], ['2 Samuel', 'second samuel', 'ii samuel'],
    ['1 Kings', 'first kings', 'i kings'], ['2 Kings', 'second kings', 'ii kings'],
    ['1 Chronicles', 'first chronicles', 'i chronicles'], ['2 Chronicles', 'second chronicles', 'ii chronicles'],
    ['Ezra'], ['Nehemiah'], ['Esther'], ['Job'], ['Psalms', 'psalm'], ['Proverbs'],
    ['Ecclesiastes'], ['Song of Songs', 'song of solomon', 'canticles'], ['Isaiah'], ['Jeremiah'],
    ['Lamentations'], ['Ezekiel'], ['Daniel'], ['Hosea'], ['Joel'], ['Amos'], ['Obadiah'],
    ['Jonah'], ['Micah'], ['Nahum'], ['Habakkuk'], ['Zephaniah'], ['Haggai'], ['Zechariah'],
    ['Malachi'], ['Matthew'], ['Mark'], ['Luke'], ['John', 'gospel of john'], ['Acts', 'acts of the apostles'],
    ['Romans'], ['1 Corinthians', 'first corinthians', 'i corinthians'],
    ['2 Corinthians', 'second corinthians', 'ii corinthians'], ['Galatians'], ['Ephesians'],
    ['Philippians'], ['Colossians'], ['1 Thessalonians', 'first thessalonians', 'i thessalonians'],
    ['2 Thessalonians', 'second thessalonians', 'ii thessalonians'], ['1 Timothy', 'first timothy', 'i timothy'],
    ['2 Timothy', 'second timothy', 'ii timothy'], ['Titus'], ['Philemon'], ['Hebrews'], ['James'],
    ['1 Peter', 'first peter', 'i peter'], ['2 Peter', 'second peter', 'ii peter'],
    ['1 John', 'first john', 'i john'], ['2 John', 'second john', 'ii john'],
    ['3 John', 'third john', 'iii john'], ['Jude'], ['Revelation', 'revelations', 'apocalypse'],
  ],
  decoys: [
    ['Tobit'], ['Judith'], ['Maccabees', '1 maccabees', '2 maccabees'], ['Wisdom of Solomon', 'wisdom'],
    ['Sirach', 'ecclesiasticus'], ['Baruch'], ['Gospel of Thomas', 'thomas'], ['Enoch'],
    ['Gospel of Judas', 'judas'], ['Mary Magdalene', 'gospel of mary'], ['Moses'], ['Abraham'],
    ['Paul'], ['Peter'], ['Solomon'], ['David'], ['Noah'], ['Adam'], ['Eve'],
  ],
  sources: [`${WIKI}Books_of_the_Bible`],
  snapshot: '2026-01-01',
});

export const shakespeare = list({
  id: 'literature-shakespeare',
  domain: 'literature',
  prompt: 'Name plays by William Shakespeare',
  criteria: 'The 38 plays in the standard canon (incl. Pericles and The Two Noble Kinsmen) plus Edward III. Henry IV and Henry VI parts are separate plays.',
  answers: [
    ["All's Well That Ends Well", 'alls well that ends well'], ['Antony and Cleopatra'],
    ['As You Like It'], ['The Comedy of Errors'], ['Coriolanus'], ['Cymbeline'], ['Hamlet'],
    ['Henry IV, Part 1', 'henry iv part 1', 'henry 4 part 1', '1 henry iv'],
    ['Henry IV, Part 2', 'henry iv part 2', 'henry 4 part 2', '2 henry iv'], ['Henry V', 'henry 5'],
    ['Henry VI, Part 1', 'henry vi part 1', 'henry 6 part 1', '1 henry vi'],
    ['Henry VI, Part 2', 'henry vi part 2', 'henry 6 part 2', '2 henry vi'],
    ['Henry VI, Part 3', 'henry vi part 3', 'henry 6 part 3', '3 henry vi'],
    ['Henry VIII', 'henry 8', 'all is true'], ['Julius Caesar'], ['King John'], ['King Lear', 'lear'],
    ["Love's Labour's Lost", 'loves labours lost', 'loves labors lost'], ['Macbeth', 'the scottish play'],
    ['Measure for Measure'], ['The Merchant of Venice'], ['The Merry Wives of Windsor'],
    ["A Midsummer Night's Dream", 'midsummer nights dream'], ['Much Ado About Nothing'],
    ['Othello'], ['Pericles', 'pericles prince of tyre'], ['Richard II', 'richard 2'],
    ['Richard III', 'richard 3'], ['Romeo and Juliet'], ['The Taming of the Shrew'],
    ['The Tempest'], ['Timon of Athens'], ['Titus Andronicus'], ['Troilus and Cressida'],
    ['Twelfth Night'], ['The Two Gentlemen of Verona'], ['The Two Noble Kinsmen'],
    ["The Winter's Tale", 'winters tale'], ['Edward III', 'edward 3'],
  ],
  decoys: [
    ['Doctor Faustus'], ['The Jew of Malta'], ['Tamburlaine'], ['Volpone'], ['The Duchess of Malfi'],
    ['Sonnets'], ['Venus and Adonis'], ['The Rape of Lucrece'], ['Shakespeare in Love'],
    ['West Side Story'], ['The Lion King'], ['Rosencrantz and Guildenstern Are Dead'],
    ['Cardenio'], ['Oedipus Rex'], ['Paradise Lost'], ['The Canterbury Tales'],
    ['Richard IV'], ['Henry VII'],
  ],
  fanout: {
    'henry iv': ['henry-iv-part-1', 'henry-iv-part-2'],
    'henry 4': ['henry-iv-part-1', 'henry-iv-part-2'],
    'henry vi': ['henry-vi-part-1', 'henry-vi-part-2', 'henry-vi-part-3'],
    'henry 6': ['henry-vi-part-1', 'henry-vi-part-2', 'henry-vi-part-3'],
  },
  sources: [`${WIKI}Shakespeare%27s_plays`],
  snapshot: '2026-01-01',
});

export const narnia = list({
  id: 'literature-narnia',
  domain: 'literature',
  prompt: 'Name books in The Chronicles of Narnia',
  criteria: "The seven novels by C. S. Lewis.",
  answers: [
    ["The Magician's Nephew", 'magicians nephew'],
    ['The Lion, the Witch and the Wardrobe', 'lion witch and wardrobe', 'the lion the witch and the wardrobe'],
    ['The Horse and His Boy'], ['Prince Caspian'], ['The Voyage of the Dawn Treader', 'dawn treader'],
    ['The Silver Chair'], ['The Last Battle'],
  ],
  decoys: [
    ['The Hobbit'], ['The Screwtape Letters'], ['Mere Christianity'], ['The Fellowship of the Ring'],
    ['The Golden Compass'], ['A Wrinkle in Time'], ['Aslan'], ['The Space Trilogy'], ['Narnia'],
  ],
  sources: [`${WIKI}The_Chronicles_of_Narnia`],
  snapshot: '2026-01-01',
});

export const monopoly = list({
  id: 'culture-monopoly-properties',
  domain: 'culture',
  prompt: 'Name properties on a US Monopoly board',
  criteria: 'The 28 purchasable spaces on the classic US board: 22 streets, 4 railroads and 2 utilities.',
  answers: [
    ['Mediterranean Avenue', 'mediterranean'], ['Baltic Avenue', 'baltic'], ['Oriental Avenue', 'oriental'],
    ['Vermont Avenue', 'vermont'], ['Connecticut Avenue', 'connecticut'],
    ['St. Charles Place', 'st charles', 'saint charles place'], ['States Avenue', 'states'],
    ['Virginia Avenue', 'virginia'], ['St. James Place', 'st james', 'saint james place'],
    ['Tennessee Avenue', 'tennessee'], ['New York Avenue', 'new york'], ['Kentucky Avenue', 'kentucky'],
    ['Indiana Avenue', 'indiana'], ['Illinois Avenue', 'illinois'], ['Atlantic Avenue', 'atlantic'],
    ['Ventnor Avenue', 'ventnor'], ['Marvin Gardens', 'marvin'], ['Pacific Avenue', 'pacific'],
    ['North Carolina Avenue', 'north carolina'], ['Pennsylvania Avenue', 'pennsylvania ave'],
    ['Park Place'], ['Boardwalk'],
    ['Reading Railroad', 'reading'], ['Pennsylvania Railroad', 'pennsylvania rr'],
    ['B&O Railroad', 'b and o railroad', 'b and o', 'bo railroad', 'baltimore and ohio railroad'],
    ['Short Line', 'short line railroad'], ['Electric Company'], ['Water Works'],
  ],
  decoys: [
    ['Go'], ['Jail'], ['Free Parking'], ['Go to Jail'], ['Chance'], ['Community Chest'],
    ['Income Tax'], ['Luxury Tax'], ['Mayfair'], ['Park Lane'], ['Old Kent Road'],
    ['Wall Street'], ['Broadway'], ['Fifth Avenue'], ['Atlantic City'],
  ],
  fanout: { pennsylvania: ['pennsylvania-avenue', 'pennsylvania-railroad'] },
  sources: [`${WIKI}Monopoly_(game)#Board`],
  snapshot: '2026-01-01',
});
