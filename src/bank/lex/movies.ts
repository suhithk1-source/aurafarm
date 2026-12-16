import { lexicon, type Lexicon } from '../lexicon';
import { normalize } from '../../game/normalize';

/**
 * Feature films by title. Each film in a series is its own entry (sequels count separately).
 * Hand tags:
 *  space    a substantial part of the film is set in outer space (not just a closing shot)
 *  talking  an animal that talks is a main character
 *  nonhuman an animated film whose main character is not human (animal, toy, robot, monster, car…)
 *  name     the title contains a person's or character's first name (Forrest Gump, Annie, Ted)
 *  animated animated feature
 * Automatic tags from the title's words (see `autoTags`): number, color, animal. Untagged known
 * films are therefore definite non-answers for those three questions.
 */
const TITLES = `
Toy Story : nonhuman animated talking
Toy Story 2 : nonhuman animated talking
Toy Story 3 : nonhuman animated talking
Toy Story 4 : nonhuman animated talking
Finding Nemo : nonhuman animated talking name
Finding Dory : nonhuman animated talking name
Cars : nonhuman animated
Cars 2 : nonhuman animated
Cars 3 : nonhuman animated
The Lion King : nonhuman animated talking
Kung Fu Panda : nonhuman animated talking
Kung Fu Panda 2 : nonhuman animated talking
Kung Fu Panda 3 : nonhuman animated talking
Kung Fu Panda 4 : nonhuman animated talking
Madagascar : nonhuman animated talking
Shrek : nonhuman animated talking name
Shrek 2 : nonhuman animated talking name
Shrek the Third : nonhuman animated talking name
Ratatouille : nonhuman animated talking
WALL-E | wall e | walle : nonhuman animated space
Monsters, Inc. | monsters inc : nonhuman animated
Monsters University : nonhuman animated
Zootopia | zootropolis : nonhuman animated talking
Bambi : nonhuman animated talking name
Dumbo : nonhuman animated talking name
The Jungle Book : animated talking
Ice Age : nonhuman animated talking
Bolt : nonhuman animated talking name
Chicken Run : nonhuman animated talking
The Secret Life of Pets : nonhuman animated talking
The Secret Life of Pets 2 : nonhuman animated talking
Sing : nonhuman animated talking
Sing 2 : nonhuman animated talking
Despicable Me : animated
Despicable Me 2 : animated
Despicable Me 3 : animated
Minions : nonhuman animated
Inside Out : nonhuman animated
Inside Out 2 : nonhuman animated
Up : animated
The Incredibles : animated
Incredibles 2 : animated
Frozen : animated
Frozen II | frozen 2 : animated
Moana : animated name
Moana 2 : animated name
Coco : animated name
Encanto : animated
Brave : animated
Tangled : animated
Aladdin : animated name
Mulan : animated name
Pocahontas : animated name
Cinderella : animated name
Snow White and the Seven Dwarfs | snow white : animated name
Sleeping Beauty : animated
The Little Mermaid : animated
Beauty and the Beast : animated
Lilo & Stitch | lilo and stitch : animated name space
Stitch : nonhuman
Big Hero 6 : animated
Wreck-It Ralph | wreck it ralph : animated name
Ralph Breaks the Internet : animated name
Bee Movie : nonhuman animated talking
A Bug's Life | a bugs life : nonhuman animated talking
Antz : nonhuman animated talking
Robots : nonhuman animated
The Wild Robot : nonhuman animated talking
Elemental : nonhuman animated
Luca : nonhuman animated name
Turning Red : animated
Soul : animated
Onward : nonhuman animated
Lightyear : animated space name
Wish : animated
Raya and the Last Dragon : animated name
Puss in Boots : nonhuman animated talking
Puss in Boots: The Last Wish : nonhuman animated talking
Rio : nonhuman animated talking
Rio 2 : nonhuman animated talking
Happy Feet : nonhuman animated talking
Over the Hedge : nonhuman animated talking
Shark Tale : nonhuman animated talking
Bolt : animated
Kung Fu Panda : animated
Rango : nonhuman animated talking name
Fantastic Mr. Fox | fantastic mr fox : nonhuman animated talking
Isle of Dogs : nonhuman animated talking
Spirit: Stallion of the Cimarron | spirit : nonhuman animated name
How to Train Your Dragon : animated
How to Train Your Dragon 2 : animated
Megamind : nonhuman animated space
Home : nonhuman animated space
Planet 51 : animated space
Treasure Planet : animated space
The Bad Guys : nonhuman animated talking
The Boss Baby : animated
The Emperor's New Groove | the emperors new groove : animated
Lady and the Tramp : nonhuman animated talking
101 Dalmatians | one hundred and one dalmatians : nonhuman animated talking
102 Dalmatians : talking
The Aristocats : nonhuman animated talking
Robin Hood : nonhuman animated talking name
Oliver & Company | oliver and company : nonhuman animated talking name
The Fox and the Hound : nonhuman animated talking
Winnie the Pooh : nonhuman animated talking name
Garfield | the garfield movie : nonhuman talking name
Paddington : talking name
Paddington 2 : talking name
Paddington in Peru : talking name
Babe : talking name
Babe: Pig in the City : talking name
Stuart Little : talking name
Stuart Little 2 : talking name
Charlotte's Web | charlottes web : talking name
Dr. Dolittle | doctor dolittle : talking
Alvin and the Chipmunks : talking name
Sonic the Hedgehog : talking name
Sonic the Hedgehog 2 : talking name
Sonic the Hedgehog 3 : talking name
Ted : talking name
Ted 2 : talking name
Homeward Bound: The Incredible Journey | homeward bound : talking
Beverly Hills Chihuahua : talking name
Racing Stripes : talking
Cats & Dogs | cats and dogs : talking
Marley & Me | marley and me : name
Air Bud : name
Free Willy : name
Hachi: A Dog's Tale | hachi : name
A Dog's Purpose | a dogs purpose : talking
Lassie : name
Beethoven : name
Jaws :
Jaws 2 :
Black Panther :
Black Panther: Wakanda Forever :
Black Swan :
The Black Phone :
Men in Black : space
Men in Black II | men in black 2 : space
Men in Black 3 : space
Black Widow : name
Black Hawk Down | blackhawk down :
The Green Mile :
Green Lantern : space
Green Book :
The Green Knight :
The Green Hornet :
The Color Purple :
Red Notice :
Red Sparrow :
Red One :
The Hunt for Red October :
Red Dawn :
Little Red Riding Hood :
Blue Beetle :
Blue Is the Warmest Color :
Blue Velvet :
Blue Crush :
Blue Lagoon | the blue lagoon :
Into the Blue :
Brown Sugar :
Jackie Brown : name
Pink Panther | the pink panther :
Pretty in Pink :
Orange County :
A Clockwork Orange :
Purple Rain :
Yellow Submarine :
White Chicks :
White Christmas :
The White Tiger :
White House Down :
Snow White :
Goldfinger : color
GoldenEye | golden eye : color
The Golden Compass :
Silver Linings Playbook :
Fifty Shades of Grey | 50 shades of grey :
Gray's Anatomy :
The Grey :
Scarlet Street :
Red Riding Hood :
Lady Bird :
The Silence of the Lambs :
Snakes on a Plane :
Eagle Eye :
The Eagle :
Chicken Little : nonhuman animated talking
The Wolf of Wall Street :
Dances with Wolves :
The Lion, the Witch and the Wardrobe | narnia :
Planet of the Apes : space
Rise of the Planet of the Apes :
Dawn of the Planet of the Apes :
War for the Planet of the Apes :
King Kong :
Kong: Skull Island :
Godzilla vs. Kong | godzilla vs kong :
Jurassic Park :
The Birds :
Spider-Man | spiderman : name
Spider-Man 2 | spiderman 2 :
Spider-Man 3 | spiderman 3 :
Spider-Man: No Way Home | no way home :
Spider-Man: Into the Spider-Verse | into the spider verse :
Ant-Man | antman :
Batman | the batman :
Batman Begins :
Catwoman :
Catch Me If You Can :
The Hangover Part II | the hangover 2 :
Bird Box :
Birdman :
Fly Away Home :
The Fly :
Mighty Joe Young : name
Stuart Little :
Fantastic Beasts and Where to Find Them | fantastic beasts :
Bee Season :
The Mule :
The Lobster :
The Fox and the Hound :
Snakes :
Turtles | teenage mutant ninja turtles :
Teenage Mutant Ninja Turtles: Mutant Mayhem | mutant mayhem : animated nonhuman talking
Pig :
War Horse :
Seabiscuit : name
Black Beauty :
The Horse Whisperer :
Racing Stripes : nonhuman
Kangaroo Jack : name
The Bear :
Brother Bear : nonhuman animated talking
Cocaine Bear :
Ted :
The Shaggy Dog :
Hotel for Dogs :
Dog Day Afternoon :
Reservoir Dogs :
Isle of Dogs :
Wolfwalkers :
Crouching Tiger, Hidden Dragon | crouching tiger hidden dragon :
The Dark Knight :
Rain Man :
Mad Max: Fury Road :
Monkey Business :
Twelve Monkeys | 12 monkeys :
The Owl and the Pussycat :
The Pelican Brief :
Snake Eyes :
Whale Rider :
The Whale :
Moby Dick :
Free Willy 2 :
Kung Fu Hustle :
The Rat Race | rat race :
Ratatouille :
Mouse Hunt | mousehunt :
The Duck :
Mighty Ducks | the mighty ducks :
Howard the Duck : name
Chicken Run: Dawn of the Nugget :
Fox and the Hound 2 :
Flipper : name
Ocean's Eleven | oceans eleven | oceans 11 :
Ocean's Twelve | oceans twelve | oceans 12 :
Ocean's Thirteen | oceans thirteen | oceans 13 :
Ocean's 8 | oceans eight | oceans 8 :
Apollo 13 : space name
Se7en | seven :
The Sixth Sense | sixth sense :
The Fifth Element : space
The Third Man :
The Seventh Seal :
Seven Samurai :
The Magnificent Seven :
Seven Years in Tibet :
The 39 Steps :
The 40-Year-Old Virgin | 40 year old virgin :
50 First Dates | fifty first dates :
13 Going on 30 :
21 Jump Street :
22 Jump Street :
21 :
300 :
2012 :
1917 :
2001: A Space Odyssey | 2001 a space odyssey : space
2010 : space
Blade Runner 2049 :
The 6th Day :
10 Things I Hate About You :
101 Dalmatians :
8 Mile :
9 :
District 9 :
Zero Dark Thirty :
The Hateful Eight :
Super 8 :
3:10 to Yuma | 310 to yuma :
Fantastic Four :
Four Weddings and a Funeral :
Four Christmases :
The Two Towers | lord of the rings the two towers :
Two Brothers :
Three Billboards Outside Ebbing, Missouri | three billboards :
Three Men and a Baby :
The Three Musketeers :
Three Amigos :
Twelve Angry Men | 12 angry men :
12 Years a Slave :
Cheaper by the Dozen :
127 Hours :
47 Ronin :
28 Days Later :
28 Weeks Later :
The Number 23 :
Friday the 13th :
Halloween :
Ghostbusters :
Mission: Impossible | mission impossible :
Mission: Impossible 2 | mission impossible 2 :
Mission: Impossible III | mission impossible 3 :
Rocky : name
Rocky II | rocky 2 : name
Rocky III | rocky 3 : name
Rocky IV | rocky 4 : name
Rocky Balboa : name
Creed :
Creed II | creed 2 :
Creed III | creed 3 :
Die Hard :
Die Hard 2 :
Toy Story 5 :
Shrek 4 | shrek forever after : name
Frozen 2 :
Back to the Future :
Back to the Future Part II | back to the future 2 :
Back to the Future Part III | back to the future 3 :
Home Alone :
Home Alone 2: Lost in New York | home alone 2 :
The Godfather :
The Godfather Part II | godfather 2 :
The Godfather Part III | godfather 3 :
Terminator 2: Judgment Day | terminator 2 :
Terminator 3: Rise of the Machines | terminator 3 :
Alien : space
Aliens : space
Alien 3 : space
Predator 2 :
Jurassic World :
Avatar : space
Avatar: The Way of Water | avatar 2 : space
Star Wars | star wars a new hope | a new hope : space
The Empire Strikes Back | empire strikes back : space
Return of the Jedi : space
The Phantom Menace : space
Attack of the Clones : space
Revenge of the Sith : space
The Force Awakens : space
The Last Jedi : space
The Rise of Skywalker : space
Rogue One : space
Solo: A Star Wars Story | solo : space
Star Trek : space
Star Trek Into Darkness : space
Star Trek Beyond : space
Guardians of the Galaxy : space
Guardians of the Galaxy Vol. 2 | guardians of the galaxy 2 : space
Guardians of the Galaxy Vol. 3 | guardians of the galaxy 3 : space
Interstellar : space
Gravity : space
The Martian : space
Apollo 11 :
First Man : space
Hidden Figures :
Armageddon : space
Deep Impact :
Moon : space
Ad Astra : space
Passengers : space
Sunshine : space
Event Horizon : space
Contact :
Galaxy Quest : space
Spaceballs : space
Space Jam :
Space Jam: A New Legacy :
Thor: Ragnarok : space
Captain Marvel : space
Avengers: Infinity War | infinity war : space
Avengers: Endgame | endgame : space
Dune :
Elysium : space
Oblivion :
Lost in Space : space
Space Cowboys : space
Pandorum : space
Life : space
Prometheus : space
Alien: Covenant : space
Interstellar :
E.T. the Extra-Terrestrial | et | e.t. : name
Independence Day : space
Forrest Gump : name
Annie : name
Annie Hall : name
Matilda : name
Juno : name
Amelie | amélie : name
Rebecca : name
Carrie : name
Edward Scissorhands : name
Charlie and the Chocolate Factory : name
Willy Wonka & the Chocolate Factory | willy wonka : name
Wonka : name
Charlie's Angels | charlies angels : name
Being John Malkovich : name
Erin Brockovich : name
Jerry Maguire : name
Ferris Bueller's Day Off | ferris buellers day off : name
There's Something About Mary | theres something about mary : name
Napoleon Dynamite : name
Billy Elliot : name
Harry Potter and the Sorcerer's Stone | harry potter and the philosophers stone | harry potter : name
Harry Potter and the Chamber of Secrets : name
Harry Potter and the Prisoner of Azkaban : name
Harry Potter and the Goblet of Fire : name
Harry Potter and the Order of the Phoenix : name
Harry Potter and the Half-Blood Prince : name
Harry Potter and the Deathly Hallows – Part 1 | deathly hallows part 1 : name
Harry Potter and the Deathly Hallows – Part 2 | deathly hallows part 2 : name
Indiana Jones and the Raiders of the Lost Ark | raiders of the lost ark | indiana jones : name
Indiana Jones and the Temple of Doom | temple of doom : name
Indiana Jones and the Last Crusade | the last crusade : name
Indiana Jones and the Dial of Destiny : name
Bridget Jones's Diary | bridget jones : name
Jack Reacher : name
John Wick : name
John Wick: Chapter 2 | john wick 2 : name
John Wick: Chapter 3 – Parabellum | john wick 3 : name
John Wick: Chapter 4 | john wick 4 : name
Austin Powers | austin powers international man of mystery : name
Ace Ventura: Pet Detective | ace ventura : name
Benjamin Button | the curious case of benjamin button : name
Django Unchained : name
Kill Bill: Volume 1 | kill bill : name
Kill Bill: Volume 2 : name
Jackie : name
Elvis : name
Rocketman :
Ray : name
Ali : name
Lincoln : name
Gandhi : name
Patton : name
Frida : name
Oppenheimer :
Barbie : name
Ken :
Elf :
Paul : name
Hugo : name
Lucy : name
Wall-E : name
Mary Poppins : name
Mary Poppins Returns : name
Pete's Dragon | petes dragon : name
Christopher Robin : name
Peter Pan : name
Alice in Wonderland : name
Oliver! | oliver : name
Pinocchio : name
Hercules : name
Tarzan : name
Mulan : name
Bob Marley: One Love :
Johnny English : name
Johnny Guitar : name
Ruby Sparks : name
Juno : name
Sabrina : name
Gigi : name
Annabelle : name
Megan | m3gan : name
Chucky :
Carrie :
Hannah Montana: The Movie | hannah montana : name
Lizzie McGuire Movie | the lizzie mcguire movie : name
Ted Lasso :
Edward :
Clueless :
Mean Girls :
Titanic :
Gladiator :
Inception :
Up :
Cast Away :
`;

const COLORS = ['red', 'blue', 'green', 'yellow', 'black', 'white', 'pink', 'orange', 'purple', 'brown', 'grey', 'gray', 'gold', 'golden', 'silver', 'scarlet', 'violet', 'crimson'];
const NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'twenty', 'fifty', 'hundred', 'thousand', 'million', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'dozen', 'ii', 'iii', 'iv'];

/** Number, colour and animal words in a title, as separate words ("Spider-Man" splits at the hyphen; "Batman" does not). */
export function autoTags(title: string, animalWords: Set<string>): string[] {
  const words = normalize(title).split(' ');
  const tags: string[] = [];
  if (/\d/.test(title) || words.some((w) => NUMBERS.includes(w))) tags.push('number');
  if (words.some((w) => COLORS.includes(w))) tags.push('color');
  if (words.some((w) => animalWords.has(w))) tags.push('animal');
  return tags;
}

/** Title words that are animals, for the automatic tag (common names, singular). */
export const TITLE_ANIMALS = new Set(
  'ape apes bat bear bee beetle bird birds buffalo bull cat cats chicken chihuahua chipmunk chipmunks cow crow dalmatian dalmatians dog dogs dolphin dragon duck ducks eagle elephant falcon fish fly fox frog goat goose gorilla hawk hedgehog horse hound kangaroo kitten kong lamb lambs lion lobster monkey monkeys mouse mule owl ox panda panther parrot pelican penguin pig pigeon pony puppy pussycat rabbit rat raven shark sheep snake snakes sparrow spider stallion swan tiger turkey turtle turtles whale wolf wolves zebra beasts mice'.split(' '),
);

function build(): Lexicon {
  const lex = lexicon('movies', TITLES);
  for (const e of lex.entries) for (const t of autoTags(e.name, TITLE_ANIMALS)) e.tags.add(t);
  return lex;
}

export const MOVIES = build();
