import { lexicon } from '../lexicon';

/**
 * Fictional characters. A tag holds when the trait is part of how the character is ordinarily
 * known (a hero who once wore a mask in one scene does not count).
 * Tags: mask cape sword robot royal(a king, queen, prince or princess) detective strength(superhuman
 * strength) flies(can fly unaided, by power or built-in device) villain hero animated
 */
export const CHARACTERS = lexicon(
  'characters',
  `
Batman | bruce wayne : mask cape hero detective
Superman | clark kent : cape flies strength hero
Spider-Man | spiderman | peter parker : mask hero strength
Wonder Woman | diana prince : sword strength flies hero royal
Iron Man | tony stark : mask flies hero
Captain America | steve rogers : mask hero strength
Thor : cape flies strength hero royal
Hulk | the hulk | bruce banner : strength hero
Black Panther | t'challa | tchalla : mask royal strength hero
Doctor Strange : cape hero flies
Vision : cape flies robot hero strength
Captain Marvel | carol danvers : flies strength hero
Shazam : cape flies strength hero
Green Lantern : mask flies hero
Flash | the flash | barry allen : mask hero
Aquaman : royal strength hero
Robin : mask cape hero
Batgirl : mask cape hero
Catwoman : mask villain
Daredevil : mask hero
Deadpool : mask sword hero
Wolverine : strength hero
Black Panther :
Ant-Man | antman : mask hero
Hawkeye : hero
Black Widow : hero
Scarlet Witch | wanda : flies hero
Storm : flies hero
Magneto : cape flies villain
Doctor Doom : mask cape villain
Loki : villain royal
Thanos : strength villain
Darkseid : strength villain
Supergirl : cape flies strength hero
Silver Surfer : flies hero
Human Torch : flies hero
The Thing : strength hero
Mister Incredible | mr incredible : mask strength hero animated
Elastigirl : mask hero animated
Frozone : mask hero animated
Syndrome : cape villain animated
Edna Mode : animated
Dash : mask animated
Violet : mask animated
Hellboy : strength hero
Sentry : flies strength hero
Homelander : cape flies strength villain
Moon Knight : mask cape hero
Green Arrow : mask hero
Zorro : mask cape sword hero
The Phantom of the Opera | phantom of the opera | the phantom : mask cape
V | v for vendetta : mask cape
Darth Vader : mask cape villain
Kylo Ren : mask cape villain
Boba Fett : mask
The Mandalorian | mandalorian | din djarin : mask cape
Stormtrooper | stormtroopers : mask
Jason Voorhees | jason : mask villain
Michael Myers : mask villain
Ghostface : mask villain
Leatherface : mask villain
Hannibal Lecter : mask villain
Bane : mask villain strength
The Joker | joker : villain
Rorschach : mask detective
The Lone Ranger | lone ranger : mask hero
The Mask | stanley ipkiss : mask
Scorpion : mask
Sub-Zero | sub zero : mask
Raphael : mask
Leonardo | leo : mask sword
Donatello : mask
Michelangelo : mask
Teenage Mutant Ninja Turtles | ninja turtles | tmnt : mask
Kakashi : mask
Ghost Rider : strength
Mysterio : mask villain
Green Goblin : mask villain flies
Venom : strength villain
Shredder : mask villain
Cobra Commander : mask villain
Mumm-Ra :
Power Rangers | power ranger : mask
Daft Punk :
Bucky Barnes | winter soldier : strength mask
Count Dracula | dracula : cape villain flies
Count Chocula :
Count von Count | the count : cape
Dracula :
Little Red Riding Hood : cape
Mary Poppins : flies
Peter Pan : flies sword
Tinker Bell | tinkerbell : flies
Aladdin : royal
Jasmine | princess jasmine : royal
Genie : flies strength
Simba : royal animated
Mufasa : royal animated
Scar : villain royal animated
Nala : royal
King Arthur : sword royal
Merlin :
Lancelot | sir lancelot : sword
Robin Hood : hero
Aragorn : sword royal
Legolas :
Gimli :
Frodo | frodo baggins :
Gandalf : sword
Boromir : sword
Eowyn | éowyn : sword royal
Sauron : villain
Jon Snow : sword
Arya Stark : sword
Daenerys Targaryen | daenerys : royal
Cersei Lannister | cersei : royal
Joffrey : royal villain
Ned Stark :
Jaime Lannister : sword
Brienne of Tarth | brienne : sword
Luke Skywalker : sword
Obi-Wan Kenobi | obi wan : sword
Anakin Skywalker : sword
Yoda : sword
Darth Maul : sword villain
Rey : sword
Mace Windu : sword
Princess Leia | leia : royal
Padme Amidala | padme : royal
Han Solo :
Chewbacca :
R2-D2 | r2d2 : robot
C-3PO | c3po : robot
BB-8 | bb8 : robot
K-2SO : robot
WALL-E | walle : robot animated
EVE : robot flies animated
Baymax : robot flies animated
The Iron Giant | iron giant : robot flies strength
Optimus Prime : robot strength
Bumblebee : robot
Megatron : robot villain
The Terminator | terminator | t-800 : robot strength villain
T-1000 : robot villain
RoboCop : robot
Data | lieutenant commander data : robot
Ultron : robot villain flies
Bender : robot animated
Rosie the Robot | rosie : robot animated
Robby the Robot : robot
Marvin the Paranoid Android | marvin : robot
Johnny 5 | number 5 : robot
HAL 9000 | hal : robot villain
Sonny : robot
Ava : robot
M3GAN | megan : robot villain
Astro Boy : robot flies
Mega Man : robot
Mr. Roboto :
Cyborg : robot strength hero
Tin Man | the tin man : robot
Gort : robot
Daleks | dalek : robot villain
Cybermen : robot villain
Vicky :
Mechagodzilla : robot
Big Hero 6 :
Clank : robot
GLaDOS | glados : robot villain
Claptrap : robot
Wheatley : robot
Atlas :
King Kong :
King Triton | triton : royal
Ariel : royal
Cinderella : royal
Snow White : royal
Aurora | sleeping beauty : royal
Belle : royal
The Beast | beast : royal strength
Rapunzel : royal
Elsa : royal
Anna : royal
Merida : royal
Moana : royal
Tiana : royal
Mulan : sword
Pocahontas : royal
Prince Charming : royal sword
Prince Eric | eric : royal
Prince Phillip : royal sword
Prince John : royal villain
Queen of Hearts : royal villain
The Evil Queen | evil queen : royal villain
Snow Queen :
Lord Farquaad | farquaad : royal villain
Fiona | princess fiona : royal strength
Shrek :
King Julien : royal
King Candy : royal villain
Bowser : royal villain strength
Princess Peach | peach : royal
Princess Daisy | daisy : royal
Princess Zelda | zelda : royal
Link : sword
Ganondorf | ganon : villain sword royal
King Dedede : royal
King Boo : royal
Queen Elsa :
King Louie : royal
King Joffrey :
King Kai :
Prince Ali :
Black Panther :
Thor :
Queen Amidala :
Kristoff :
Hans | prince hans : royal villain
Sultan : royal
Jafar : villain
Ursula : villain
Maleficent : villain flies
Cruella de Vil | cruella : villain
Captain Hook : sword villain
Hades : villain
Sherlock Holmes | sherlock : detective
Dr. Watson | watson | john watson : detective
Hercule Poirot | poirot : detective
Miss Marple : detective
Nancy Drew : detective
The Hardy Boys | hardy boys : detective
Inspector Gadget : detective animated
Scooby-Doo | scooby doo | scooby : detective animated
Shaggy :
Velma | velma dinkley : detective animated
Fred Jones | fred : detective animated
Daphne : detective animated
Inspector Clouseau | clouseau : detective
Columbo : detective
Detective Pikachu : detective
Benoit Blanc : detective
Philip Marlowe : detective
Sam Spade : detective
Dick Tracy : detective
Encyclopedia Brown : detective
Adrian Monk | monk : detective
Jessica Fletcher : detective
Veronica Mars : detective
Shawn Spencer : detective
Jake Peralta : detective
Rick Deckard | deckard : detective
Dirk Gently : detective
Enola Holmes : detective
Conan Edogawa | detective conan : detective
L : detective
Basil of Baker Street | basil : detective animated
Judy Hopps : detective animated
Nick Wilde :
Ace Ventura : detective
Cormoran Strike : detective
Lisbeth Salander :
Rust Cohle : detective
Popeye : strength
Hercules : strength
Samson : strength
Goku : strength flies
Vegeta : strength flies royal
Saitama | one punch man : strength cape hero
All Might : strength hero
Gaston : strength villain
Obelix : strength
Pippi Longstocking : strength
Mr. Incredible :
Lightning McQueen :
Sully | sulley :
Mike Wazowski :
Woody :
Buzz Lightyear : flies
Dumbo : flies
Mighty Mouse : cape flies strength hero
Underdog : cape flies strength hero
Super Grover : cape
Captain Underpants : cape flies
Hiccup :
Toothless : flies
Puss in Boots : sword
D'Artagnan | dartagnan : sword
Athos : sword
The Three Musketeers | musketeers : sword
Inigo Montoya : sword
Westley | the dread pirate roberts : mask sword
Jack Sparrow | captain jack sparrow : sword
Blackbeard : sword
Conan the Barbarian | conan : sword strength
He-Man : sword strength
She-Ra : sword strength
Xena : sword
Kill Bill's the Bride | the bride | beatrix kiddo : sword
Michonne : sword
Zuko : sword royal
Inuyasha : sword
Ichigo : sword
Zoro | roronoa zoro : sword
Cloud Strife | cloud : sword
Kirito : sword
Leonidas : royal
Achilles : sword
Gilgamesh : royal
Mufasa :
Rafiki :
King Arthur :
Lion-O : sword royal
Tom Bombadil :
Mr. Freeze :
Penguin | the penguin : villain
Riddler | the riddler : villain mask
Two-Face :
Scarecrow : mask villain
Red Hood : mask
Nightwing : mask hero
Spawn : cape
Static Shock : flies
Starlight : flies
Dr. Fate | doctor fate : cape flies
Raven : cape flies
Superboy : flies strength
Martian Manhunter : cape flies strength
Black Adam : cape flies strength
Captain Atom : flies strength
Mister Fantastic :
Invisible Woman :
Jean Grey : flies
Phoenix : flies
Rogue : flies strength
Colossus : strength
Juggernaut : strength villain
Luke Cage : strength
Jessica Jones : strength detective
She-Hulk : strength
Hercules (Marvel) :
Falcon | the falcon : flies hero
Sam Wilson :
War Machine : flies
Rocket Raccoon | rocket :
Groot : strength
Drax : strength
Gamora : sword
Nebula : robot
Star-Lord | star lord : mask
Ironheart : flies
Wasp | the wasp : flies
Yellowjacket :
Peacemaker :
Blue Beetle : flies
Booster Gold : flies
Hawkman : flies
Hawkgirl : flies
Firestorm : flies
Ms. Marvel : strength
Kamala Khan :
Miles Morales : mask
Spider-Gwen | ghost-spider : mask
Spider-Woman : mask flies
Spider-Ham :
Kick-Ass : mask
Hit-Girl : mask sword
The Crow :
Lucha libre wrestler :
Mr. Peanut :
Bugs Bunny : animated
Mickey Mouse : animated
SpongeBob SquarePants | spongebob : animated
King Neptune : royal
Plankton :
Dexter :
`,
);

/** Video games (franchises or single titles). Tags: cars zombies build dinosaurs. */
export const GAMES = lexicon(
  'videogames',
  `
Mario Kart : cars
Forza Horizon | forza : cars
Forza Motorsport : cars
Gran Turismo : cars
Need for Speed : cars
Grand Theft Auto | gta : cars
Rocket League : cars
Burnout | burnout paradise : cars
The Crew : cars
Asphalt : cars
F1 | formula 1 game : cars
Dirt | dirt rally : cars
Midnight Club : cars
Crash Team Racing | ctr : cars
Cruis'n USA | cruisin usa : cars
Twisted Metal : cars
Carmageddon : cars
Ridge Racer : cars
OutRun | out run : cars
Hot Wheels Unleashed : cars
Cars : cars
Diddy Kong Racing : cars
Sonic & All-Stars Racing | sonic racing : cars
Wreckfest : cars
BeamNG.drive | beamng : cars
Euro Truck Simulator : cars
Watch Dogs : cars
Mafia : cars
Driver : cars
Saints Row : cars
Crazy Taxi : cars
Cyberpunk 2077 : cars
Assetto Corsa : cars
Hill Climb Racing : cars
Pole Position : cars
Wipeout :
Fortnite : build zombies
Minecraft : build zombies
Roblox : build
Terraria : build zombies
The Sims : build
SimCity : build
Cities: Skylines | cities skylines : build
Animal Crossing : build
Stardew Valley : build
Valheim : build
Rust : build
Ark: Survival Evolved | ark : build dinosaurs
Planet Coaster : build
RollerCoaster Tycoon | rollercoaster tycoon : build
Planet Zoo : build
Zoo Tycoon : build dinosaurs
Jurassic World Evolution : build dinosaurs
Age of Empires : build
Civilization | civ : build
Clash of Clans : build
Townscaper : build
Dragon Quest Builders : build
Lego Worlds : build
Lego Fortnite : build
No Man's Sky | no mans sky : build
Satisfactory : build
Factorio : build
Subnautica : build
The Forest : build
Sons of the Forest : build
7 Days to Die : build zombies
Project Zomboid : build zombies
State of Decay : build zombies
Dying Light : zombies
Left 4 Dead : zombies
Left 4 Dead 2 :
Resident Evil : zombies
The Last of Us : zombies
Dead Rising : zombies
Plants vs. Zombies | plants vs zombies : zombies
Call of Duty: Zombies | call of duty zombies | cod zombies | call of duty : zombies
Days Gone : zombies
World War Z : zombies
Dead Island : zombies
The Walking Dead : zombies
Back 4 Blood : zombies
Zombie Army : zombies
DayZ : zombies
Dead Nation : zombies
House of the Dead : zombies
Lollipop Chainsaw : zombies
Red Dead Redemption: Undead Nightmare | undead nightmare : zombies
Unturned : zombies build
Zombies Ate My Neighbors : zombies
Ghosts 'n Goblins : zombies
Dead Space :
Turok : dinosaurs
Dino Crisis : dinosaurs
Jurassic Park : dinosaurs
Yoshi's Island | yoshis island : dinosaurs
Super Mario World : dinosaurs
Monster Hunter : dinosaurs
The Isle : dinosaurs
Primal Rage : dinosaurs
Horizon Zero Dawn | horizon : dinosaurs
Path of Titans : dinosaurs
Chrome Dino | dinosaur game | t-rex game | dino run : dinosaurs
Second Extinction : dinosaurs
Exoprimal : dinosaurs
Pokemon | pokémon :
Zelda | the legend of zelda :
Tetris :
Pac-Man | pacman :
Super Mario Bros. | super mario bros :
Halo :
Among Us :
Overwatch :
Valorant :
Apex Legends :
League of Legends :
`,
);

/** TV shows (any era) titled after their main character. Tag: named. */
export const SHOWS = lexicon(
  'shows',
  `
Seinfeld : named
Frasier : named
Monk : named
Columbo : named
Hannah Montana : named
Lizzie McGuire : named
Ted Lasso : named
Dexter : named
House | house md : named
Sherlock : named
Hercule Poirot | poirot | agatha christie's poirot : named
Miss Marple | marple : named
Kojak : named
Magnum, P.I. | magnum pi : named
Cheers :
Friends :
The Office :
Ally McBeal : named
Murphy Brown : named
Roseanne : named
Reba : named
Ellen : named
Martin : named
Moesha : named
Kenan & Kel | kenan and kel : named
Drake & Josh | drake and josh : named
iCarly | icarly : named
Sam & Cat | sam and cat : named
Victorious :
Zoey 101 : named
Dora the Explorer | dora : named
Doc McStuffins : named
Arthur : named
Caillou : named
Peppa Pig : named
Bluey : named
Clifford the Big Red Dog | clifford : named
Franklin : named
Barney & Friends | barney : named
Elmo's World : named
Thomas & Friends | thomas the tank engine : named
Bob the Builder : named
SpongeBob SquarePants | spongebob : named
Jimmy Neutron | the adventures of jimmy neutron : named
Danny Phantom : named
Kim Possible : named
Phineas and Ferb : named
Dexter's Laboratory | dexters laboratory : named
Johnny Bravo : named
Courage the Cowardly Dog : named
Ed, Edd n Eddy | ed edd n eddy : named
Rugrats :
Hey Arnold! | hey arnold : named
Doug : named
Fairly OddParents :
Ben 10 : named
Steven Universe : named
Avatar: The Last Airbender | avatar the last airbender :
Rick and Morty : named
Bob's Burgers | bobs burgers : named
King of the Hill :
Family Guy :
The Simpsons :
Futurama :
Archer : named
BoJack Horseman | bojack : named
Daria : named
Malcolm in the Middle : named
Everybody Loves Raymond : named
Hannibal : named
Lucifer : named
Bones :
Castle : named
Chuck : named
Psych :
Veronica Mars : named
Buffy the Vampire Slayer | buffy : named
Angel : named
Xena: Warrior Princess | xena : named
Hercules: The Legendary Journeys | hercules : named
Zorro : named
MacGyver : named
Walker, Texas Ranger | walker texas ranger : named
Jessica Jones : named
Luke Cage : named
Daredevil : named
Loki : named
WandaVision | wanda vision : named
Hawkeye : named
Moon Knight : named
She-Hulk: Attorney at Law | she hulk : named
Ms. Marvel | ms marvel : named
Agatha All Along : named
Andor : named
Ahsoka : named
Obi-Wan Kenobi | obi wan kenobi : named
The Mandalorian : named
The Book of Boba Fett : named
Peacemaker : named
Supergirl : named
Smallville :
Arrow : named
The Flash : named
Batwoman : named
Wednesday : named
Sabrina the Teenage Witch | sabrina : named
Hannah Montana :
Gilmore Girls : named
Jane the Virgin : named
Fleabag : named
Atlanta :
Louie : named
Curb Your Enthusiasm :
Ray Donovan : named
Ozark :
Barry : named
Mare of Easttown : named
Better Call Saul : named
Shōgun | shogun :
Mr. Bean | mr bean : named
Mork & Mindy | mork and mindy : named
Jessie : named
Raven's Home | thats so raven | that's so raven : named
Andi Mack : named
Liv and Maddie : named
Lab Rats :
Girl Meets World :
Boy Meets World :
Everybody Hates Chris : named
Fresh Prince of Bel-Air | the fresh prince of bel air | fresh prince : named
Punky Brewster : named
Doogie Howser, M.D. | doogie howser : named
Blossom : named
Lassie : named
Flipper : named
Mister Ed | mr ed : named
Gumby : named
Popeye : named
Garfield and Friends | garfield : named
Scooby-Doo, Where Are You! | scooby doo : named
Inspector Gadget : named
Woody Woodpecker : named
Felix the Cat : named
Shrinking :
Severance :
Stranger Things :
Wednesday :
Fargo :
`,
);
