import { lexicon } from '../lexicon';

/**
 * Sports. Disciplines count separately only when they are recognised as different sports
 * (beach volleyball and volleyball; not "fast tennis").
 * Tags: net ice helmet racket team6(teams of more than five on the field) water target jump race
 * noball weightclass stick(stick, bat or club) olympic ball winter
 */
export const SPORTS = lexicon(
  'sports',
  `
Soccer | football | association football : ball team6 net olympic
American football | gridiron : ball team6 helmet
Rugby | rugby union | rugby league : ball team6
Basketball : ball net olympic
Baseball : ball stick team6 helmet
Softball : ball stick team6 helmet olympic
Cricket : ball stick team6 helmet
Ice hockey | hockey : ice stick team6 helmet net olympic winter
Field hockey : stick ball team6 net olympic
Lacrosse : stick ball net team6 helmet
Hurling : stick ball team6 helmet net
Polo : stick ball team6 helmet
Water polo : water ball net team6 olympic
Volleyball : net ball team6 olympic jump
Beach volleyball : net ball olympic jump
Tennis : net racket ball olympic
Table tennis | ping pong : net racket ball olympic
Badminton : net racket olympic
Squash : racket ball
Racquetball : racket ball
Pickleball : net racket ball
Padel : net racket ball
Netball : net ball team6
Handball : ball net team6 olympic jump
Sepak takraw : net ball
Footvolley : net ball
Golf : ball stick target olympic
Mini golf | minigolf | putt putt : ball stick target
Croquet : ball stick target
Bowling | ten-pin bowling : ball target
Lawn bowls | bowls : ball target
Bocce : ball target
Curling : ice target olympic winter noball
Darts : target noball
Archery : target noball olympic
Shooting | target shooting : target noball olympic
Biathlon : target noball olympic winter race
Billiards | pool | snooker : ball stick target
Cornhole : target noball
Horseshoes : target noball
Disc golf | frisbee golf : target noball
Figure skating | ice skating : ice jump noball olympic winter
Speed skating : ice race noball olympic winter
Short track speed skating | short track : ice race helmet noball olympic winter
Ice dancing : ice noball olympic winter
Bobsleigh | bobsled : ice race helmet noball olympic winter
Luge : ice race helmet noball olympic winter
Skeleton : ice race helmet noball olympic winter
Ringette : ice stick team6 noball
Bandy : ice stick ball team6
Ice climbing : ice noball helmet
Skiing | alpine skiing : race helmet noball olympic winter
Ski jumping : jump helmet noball olympic winter
Cross-country skiing | cross country skiing : race noball olympic winter
Snowboarding : helmet jump noball olympic winter
Freestyle skiing : jump helmet noball olympic winter
Swimming : water race noball olympic
Diving : water jump noball olympic
Synchronized swimming | artistic swimming : water noball olympic
Surfing : water noball olympic
Rowing : water race noball olympic
Canoeing | canoe sprint : water race noball olympic
Kayaking : water race noball olympic helmet
Sailing : water race noball olympic
Windsurfing : water race noball olympic
Kitesurfing : water jump noball
Water skiing : water jump noball
Wakeboarding : water jump noball
Open water swimming | marathon swimming : water race noball olympic
Triathlon : water race noball olympic helmet
Scuba diving : water noball
Snorkeling | snorkelling : water noball
Dragon boat racing : water race noball
Jet skiing : water race noball
White water rafting | rafting : water helmet noball
Cliff diving : water jump noball
Running | track | sprinting : race noball olympic
Marathon : race noball olympic
Hurdles : race jump noball olympic
High jump : jump noball olympic
Long jump : jump noball olympic
Triple jump : jump noball olympic
Pole vault : jump noball olympic
Javelin : noball olympic target
Discus : noball olympic
Shot put : noball olympic
Hammer throw : noball olympic
Decathlon : noball olympic jump race
Heptathlon : noball olympic jump race
Race walking : race noball olympic
Cross country running : race noball
Cycling | road cycling : race helmet noball olympic
Track cycling : race helmet noball olympic
Mountain biking : race helmet noball olympic jump
BMX : race helmet jump noball olympic
Motocross : race helmet jump noball
Formula One | f1 | formula 1 : race helmet noball
NASCAR | stock car racing : race helmet noball
Motorcycle racing | motogp : race helmet noball
Rally | rallying : race helmet noball
Drag racing : race helmet noball
Karting | go-kart racing : race helmet noball
Horse racing : race helmet noball
Equestrian | show jumping : jump helmet noball olympic
Dressage : helmet noball olympic
Rodeo : noball helmet
Boxing : weightclass noball olympic helmet
Wrestling : weightclass noball olympic
Judo : weightclass noball olympic
Taekwondo : weightclass noball olympic helmet
Karate : weightclass noball olympic
Mixed martial arts | mma | ufc : weightclass noball
Kickboxing : weightclass noball
Muay Thai : weightclass noball
Weightlifting : weightclass noball olympic
Powerlifting : weightclass noball
Sumo | sumo wrestling : noball
Fencing : noball olympic stick
Kendo : stick noball helmet
Brazilian jiu-jitsu | bjj | jiu jitsu : weightclass noball
Arm wrestling : weightclass noball
Gymnastics | artistic gymnastics : jump noball olympic
Rhythmic gymnastics : olympic
Trampolining | trampoline : jump noball olympic
Rock climbing | climbing | sport climbing : noball olympic helmet
Bouldering : noball
Skateboarding : jump helmet noball olympic
Parkour : jump noball
Breaking | breakdancing | breakdance : noball olympic
Cheerleading : jump noball
Jump rope | skipping : jump noball
Dodgeball : ball
Kickball : ball team6
Ultimate | ultimate frisbee : team6 noball
Paintball : noball target helmet
Laser tag : noball target
Esports | gaming :
Chess : noball
Tug of war : noball team6
Dog sledding | sled dog racing : race noball
Hang gliding : noball helmet
Skydiving : noball helmet
Paragliding : noball helmet
Pentathlon | modern pentathlon : noball olympic
Orienteering : race noball
Sack race : race jump noball
Hiking :
`,
);

/**
 * Hobbies. Tags: collect(collecting physical objects) handmade(making something by hand) underwater outdoor
 */
export const HOBBIES = lexicon(
  'hobbies',
  `
Stamp collecting | philately | collecting stamps | stamps : collect
Coin collecting | numismatics | collecting coins | coins : collect
Card collecting | trading cards | baseball cards | pokemon cards : collect
Comic book collecting | comics : collect
Record collecting | vinyl collecting | vinyl records : collect
Rock collecting | rocks : collect
Shell collecting | seashells : collect
Antique collecting | antiques : collect
Doll collecting | dolls : collect
Action figure collecting | action figures : collect
Toy collecting | toys : collect
Model car collecting | die-cast cars | hot wheels : collect
Sneaker collecting | sneakers : collect
Book collecting | rare books : collect
Postcard collecting | postcards : collect
Autograph collecting | autographs : collect
Funko pops | funko : collect
Lego collecting | lego : collect handmade
Watch collecting | watches : collect
Vintage clothing : collect
Wine collecting | wine : collect
Fossil hunting | fossils : collect
Snow globes : collect
Magnets : collect
Pressed pennies : collect
Pins | enamel pins : collect
Keychains : collect
Teapots : collect
Spoons : collect
Shot glasses : collect
Thimbles : collect
Bottle caps : collect
Butterflies : collect
Knitting : handmade
Crocheting | crochet : handmade
Sewing : handmade
Quilting : handmade
Embroidery | cross-stitch | cross stitch : handmade
Weaving : handmade
Pottery | ceramics : handmade
Woodworking | carpentry : handmade
Wood carving | whittling : handmade
Painting : handmade
Drawing | sketching : handmade
Calligraphy : handmade
Origami : handmade
Scrapbooking : handmade
Jewelry making | jewellery making | beading : handmade
Candle making : handmade
Soap making : handmade
Baking : handmade
Cooking : handmade
Model building | model making | model trains | model kits : handmade
Sculpting | sculpture : handmade
Glassblowing : handmade
Leatherworking | leathercraft : handmade
Blacksmithing : handmade
Macrame : handmade
Paper mache | papier-mache : handmade
Basket weaving : handmade
Card making : handmade
Mosaic : handmade
Stained glass : handmade
Gardening : outdoor
Bird watching | birdwatching | birding : outdoor
Fishing : outdoor
Hiking : outdoor
Camping : outdoor
Scuba diving : underwater
Snorkeling | snorkelling : underwater
Freediving | free diving : underwater
Underwater photography : underwater
Spearfishing : underwater
Underwater hockey : underwater
Underwater rugby : underwater
Mermaiding : underwater
Wreck diving : underwater
Cave diving : underwater
Coral reef restoration | coral gardening : underwater
Underwater archaeology : underwater
Treasure hunting | shipwreck treasure hunting : underwater
Shell diving :
Synchronized swimming :
Aquascaping :
`,
);

/** Board, card and parlour games. Tags: dice cards(standard 52-card deck) board timer */
export const GAMES_TABLE = lexicon(
  'tablegames',
  `
Monopoly : dice board
Scrabble : board timer
Chess : board timer
Checkers | draughts : board
Backgammon : dice board
Yahtzee : dice
The Game of Life | life | game of life : board
Sorry! | sorry : board
Trouble : dice board
Parcheesi | ludo | pachisi : dice board
Snakes and Ladders | chutes and ladders : dice board
Clue | cluedo : dice board
Risk : dice board
Catan | settlers of catan : dice board
Candy Land | candyland : board
Battleship : board
Connect Four | connect 4 :
Guess Who? | guess who :
Operation :
Mouse Trap : dice board
Trivial Pursuit : dice board
Pictionary : dice board timer
Boggle : timer
Scattergories : dice timer
Taboo : timer
Bananagrams :
Mahjong | mah jong : dice
Dominoes :
Stratego : board
Mastermind : board
Othello | reversi : board
Go : board timer
Ticket to Ride : board
Carcassonne : board
Pandemic : board
Mancala : board
Cranium : dice board timer
Boggle :
Farkle : dice
Bunco : dice
Liar's Dice | liars dice : dice
Craps : dice
Kingdomino :
Codenames : timer
Jenga :
Twister :
Uno :
Exploding Kittens :
Speed : cards
Poker : cards
Texas Hold'em | texas holdem : cards
Blackjack | twenty-one | 21 : cards
Solitaire | patience | klondike : cards
Spider Solitaire : cards
FreeCell : cards
Rummy | gin rummy : cards
Go Fish : cards
Crazy Eights : cards
War : cards
Old Maid : cards
Bridge | contract bridge : cards
Hearts : cards
Spades : cards
Euchre : cards
Cribbage : cards board
Canasta : cards
Pinochle :
Slapjack : cards
Egyptian Ratscrew | egyptian rat screw : cards
Snap : cards
Spoons : cards
President | scum : cards
Baccarat : cards
Cheat | i doubt it | bs : cards
Kings Cup | king's cup : cards
Spit : cards
Nertz : cards
Pitch : cards
Whist : cards
Beggar My Neighbour : cards
Concentration | memory | pairs : cards
Pyramid solitaire : cards
`,
);

/** Musical instruments. Tags: strings bow wind(played by blowing) percussion keys */
export const INSTRUMENTS = lexicon(
  'instruments',
  `
Guitar | acoustic guitar | electric guitar : strings
Bass guitar | bass : strings
Violin | fiddle : strings bow
Viola : strings bow
Cello : strings bow
Double bass | upright bass | contrabass : strings bow
Harp : strings
Banjo : strings
Mandolin : strings
Ukulele | uke : strings
Sitar : strings
Lute : strings
Lyre : strings
Zither : strings
Dulcimer : strings
Harpsichord : strings keys
Piano : strings keys percussion
Balalaika : strings
Koto : strings
Erhu : strings bow
Pipa : strings
Bouzouki : strings
Oud : strings
Shamisen : strings
Steel guitar | pedal steel : strings
Hurdy-gurdy | hurdy gurdy : strings
Nyckelharpa : strings bow
Autoharp : strings
Viol | viola da gamba : strings bow
Flute : wind
Piccolo : wind
Clarinet : wind
Oboe : wind
Bassoon : wind
Saxophone | sax : wind
Trumpet : wind
Trombone : wind
French horn | horn : wind
Tuba : wind
Euphonium : wind
Cornet : wind
Flugelhorn : wind
Bugle : wind
Recorder : wind
Harmonica | mouth organ : wind
Bagpipes : wind
Didgeridoo : wind
Pan flute | panpipes | pan pipes : wind
Ocarina : wind
Kazoo : wind
Tin whistle | penny whistle : wind
Sousaphone : wind
Melodica : wind keys
Conch | conch shell : wind
Shofar : wind
Vuvuzela : wind
Accordion : keys
Organ : keys wind
Keyboard | synthesizer | synth : keys
Drums | drum kit | drum set : percussion
Snare drum : percussion
Bass drum : percussion
Bongos : percussion
Congas : percussion
Djembe : percussion
Tabla : percussion
Timpani : percussion
Xylophone : percussion
Marimba : percussion
Glockenspiel : percussion
Vibraphone : percussion
Cymbals : percussion
Triangle : percussion
Tambourine : percussion
Maracas : percussion
Castanets : percussion
Cowbell : percussion
Steel drum | steelpan : percussion
Gong : percussion
Cajon : percussion
Washboard : percussion
`,
);

/**
 * Professions, by one common title. Tags: uniform gloves(protective gloves) driving animals
 * speaking(regular public speaking) outdoors night repair design safety(specialised safety equipment)
 */
export const PROFESSIONS = lexicon(
  'professions',
  `
Police officer | cop | policeman | policewoman : uniform driving night safety
Firefighter | fireman : uniform gloves driving night safety outdoors
Paramedic | emt : uniform gloves driving night
Nurse : uniform gloves night
Doctor | physician : gloves night
Surgeon : uniform gloves night safety
Dentist : gloves
Dental hygienist : gloves uniform
Veterinarian | vet : gloves animals
Vet tech | veterinary technician : gloves animals uniform
Zookeeper : uniform gloves animals outdoors
Farmer : gloves animals outdoors driving
Rancher : animals outdoors
Cowboy : animals outdoors
Shepherd : animals outdoors
Dog walker : animals outdoors
Dog groomer | groomer : animals gloves
Animal trainer : animals
Horse trainer : animals outdoors
Jockey : uniform animals safety outdoors
Beekeeper : gloves animals outdoors safety
Marine biologist : animals outdoors
Wildlife biologist : animals outdoors
Park ranger : uniform outdoors driving
Lifeguard : uniform outdoors
Pilot : uniform night
Flight attendant : uniform night
Air traffic controller : night
Bus driver : uniform driving
Truck driver | trucker : driving night
Taxi driver | cab driver : driving night
Uber driver | rideshare driver : driving night
Delivery driver | courier : driving uniform
Mail carrier | postman | mail carrier | mailman : uniform driving outdoors
Chauffeur : uniform driving
Race car driver : driving safety uniform
Train conductor | train driver : uniform driving
Tow truck driver : driving night
Garbage collector | sanitation worker | bin man : uniform gloves driving outdoors safety
Ambulance driver : driving uniform
Forklift operator : driving safety
Crane operator : driving safety
Construction worker | builder : gloves outdoors safety
Electrician : gloves repair safety
Plumber : gloves repair
Carpenter : gloves repair design
Mechanic | auto mechanic : gloves repair uniform
Welder : gloves safety repair
Roofer : gloves outdoors safety
Bricklayer | mason : gloves outdoors
Painter | house painter : gloves outdoors
Landscaper | gardener : gloves outdoors
Lumberjack | logger : gloves outdoors safety
Arborist | tree surgeon : gloves outdoors safety
Miner | coal miner : gloves safety night
Oil rig worker : gloves safety outdoors night
Fisherman | fisher : gloves outdoors animals
Window cleaner : outdoors safety
Handyman : repair gloves
Locksmith : repair
Appliance repair technician | appliance repairman : repair
Computer technician | it technician | it support : repair
HVAC technician : repair gloves
Watchmaker : repair
Cobbler | shoemaker : repair
Tailor | seamstress : repair design
Jeweler | jeweller : repair design
Piano tuner : repair
Glazier : gloves repair safety
Upholsterer : repair
Architect : design
Engineer : design safety
Interior designer : design
Fashion designer : design
Graphic designer : design
Industrial designer | product designer : design
Landscape architect : design outdoors
Game designer : design
Urban planner : design
Furniture maker : design
Chef | cook : uniform gloves night
Baker : uniform night
Butcher : uniform gloves
Waiter | waitress | server : uniform night
Bartender : night
Barista : uniform
Cashier : uniform
Security guard : uniform night
Soldier : uniform safety outdoors night
Sailor : uniform outdoors
Astronaut : uniform safety
Scuba diver | commercial diver : safety
Teacher : speaking
Professor | lecturer : speaking
Lawyer | attorney : speaking
Judge : uniform speaking
Politician : speaking
Priest | pastor | minister | rabbi | imam : uniform speaking
Tour guide : speaking outdoors
Newscaster | news anchor | anchor : speaking night
Reporter | journalist : speaking
Radio host | dj | radio dj : speaking night
Comedian | stand-up comedian : speaking night
Actor | actress : speaking night
Motivational speaker : speaking
Auctioneer : speaking
Salesperson | sales rep : speaking
Coach : speaking outdoors
Referee | umpire : uniform outdoors
Athlete : uniform
Spokesperson : speaking
Talk show host : speaking
Podcaster :
Musician : night
Bouncer : night
Night watchman : night
Baker :
Janitor | custodian : uniform gloves night
Receptionist | hotel receptionist | front desk clerk : uniform night
Emergency dispatcher | 911 dispatcher : night
Pharmacist : uniform
Lab technician : gloves safety
Scientist : gloves safety
Chemist : gloves safety
Exterminator | pest control : gloves safety
Tattoo artist : gloves
Hairdresser | hairstylist | barber : gloves
Nail technician | manicurist : gloves
Housekeeper | maid | cleaner : uniform gloves
Gardener : outdoors
Surveyor : outdoors
Geologist : outdoors
Archaeologist : outdoors gloves
Photographer :
Pastry chef :
Florist :
Accountant :
Librarian :
Dentist :
Optometrist :
Pediatrician :
Psychologist :
Therapist :
Pianist :
Violinist :
Guitarist :
Cellist :
Artist :
Novelist :
Journalist :
Florist :
Scientist :
Chemist :
Physicist :
Biologist :
Geologist :
Pharmacist :
Dentist :
Economist :
Psychiatrist :
Dermatologist :
Cardiologist :
Neurologist :
Oncologist :
Radiologist :
Anesthesiologist | anaesthetist | anesthetist :
Orthodontist :
Podiatrist :
Physiotherapist | physical therapist :
Machinist :
Typist :
Stylist :
Columnist :
Cartoonist :
Florist :
Botanist :
Zoologist :
Meteorologist :
Archivist :
Receptionist :
Specialist :
Dietitian :
Linguist :
Analyst :
Publicist :
Lobbyist :
Hygienist :
Ophthalmologist :
Pathologist :
Therapist :
Optician :
Detective : night
Diplomat : speaking
Dancer :
Designer : design
Drummer :
Driver : driving
Dietician :
Dentist :
Developer | software developer :
Director | film director :
Dermatologist :
Decorator :
Dispatcher :
Doorman | doorperson :
Dockworker | docker :
Deckhand :
Detailer :
Drafter | draftsman : design
Dressmaker :
Dog trainer : animals
Doula :
Disc jockey :
Distiller :
Drywaller :
Diver :
`,
);

/** Miscellany for single questions. */
export const MISC = lexicon(
  'misc',
  `
# Body parts (tag body)
Arm : body
Leg : body
Hand : body
Foot | feet : body
Head : body
Shoulder : body
Stomach | tummy | belly : body
Skin : body
Skull : body
Spine | backbone : body
Shin : body
Sole : body
Scalp : body
Septum : body
Sternum : body
Spleen : body
Shoulder blade | scapula : body
Sinus | sinuses : body
Small intestine : body
Sweat gland : body
Skeleton : body
Stomach lining :
Saliva gland | salivary gland : body
Sideburns :
Spinal cord : body
Hair : body
Neck : body
Nose : body
Ear : body
Eye : body
Mouth : body
Lip : body
Tongue : body
Tooth | teeth : body
Chin : body
Cheek : body
Chest : body
Back : body
Hip : body
Knee : body
Ankle : body
Toe : body
Finger : body
Thumb : body
Elbow : body
Wrist : body
Heart : body
Lung : body
Liver : body
Kidney : body
Brain : body
Bone : body
Muscle : body
Eyebrow : body
Eyelash : body
Nail | fingernail : body
Heel : body
Thigh : body
Calf : body
Forehead : body
Jaw : body
Throat : body
Waist : body
Navel | belly button : body

# Energy sources (tag energy: natural sources)
Sunlight | the sun | sun | solar energy | solar power : energy
Wind | wind power | wind energy : energy
Water | hydropower | hydroelectric power | flowing water : energy
Waves | wave power : energy
Tides | tidal power : energy
Geothermal | geothermal energy | heat from the earth : energy
Coal : energy
Oil | crude oil | petroleum : energy
Natural gas | gas : energy
Wood | firewood : energy
Biomass : energy
Uranium | nuclear power | nuclear energy : energy
Peat : energy
Lightning :
Food : energy

# Insulation materials (tag insulation)
Fiberglass | fibreglass : insulation
Foam | spray foam | foam board : insulation
Wool | sheep's wool : insulation
Cellulose : insulation
Polystyrene | styrofoam : insulation
Mineral wool | rock wool | rockwool : insulation
Cork : insulation
Straw | straw bales : insulation
Down | feathers : insulation
Rubber : insulation conductor-no
Air : insulation
Cotton | denim : insulation
Hemp : insulation
Vermiculite : insulation
Aerogel : insulation
Plastic : insulation
Glass : insulation
Wood : insulation
Bubble wrap : insulation
Snow | igloo snow : insulation
Fur : insulation
Fat | blubber : insulation

# Conductors (tag conductor)
Copper : conductor
Silver : conductor
Gold : conductor
Aluminum | aluminium : conductor
Iron : conductor
Steel : conductor
Brass : conductor
Graphite : conductor
Salt water | seawater : conductor
Tin : conductor
Zinc : conductor
Nickel : conductor
Platinum : conductor
Lead : conductor
Mercury : conductor
Tungsten : conductor
Bronze : conductor
Titanium : conductor
Graphene : conductor
Human body :

# Rivers (tag river)
Nile : river
Amazon : river
Mississippi : river
Missouri : river
Yangtze | chang jiang : river
Yellow River | huang he : river
Mekong : river
Ganges | ganga : river
Indus : river
Danube : river
Rhine : river
Thames : river
Seine : river
Volga : river
Congo : river
Niger : river
Zambezi : river
Colorado : river
Rio Grande : river
Hudson : river
Ohio : river
Columbia : river
St. Lawrence | saint lawrence : river
Yukon : river
Mackenzie : river
Tigris : river
Euphrates : river
Jordan : river
Murray : river
Orinoco : river
Parana | paraná : river
Ob : river
Yenisei : river
Lena : river
Amur : river
Elbe : river
Loire : river
Rhone | rhône : river
Po : river
Tiber : river
Thames :
Dnieper : river
Don : river
Brahmaputra : river
Irrawaddy : river
Tennessee : river
Arkansas : river
Snake : river
Potomac : river
Shannon : river
Tagus : river
Ebro : river
Limpopo : river
Orange : river
Vistula : river
Oder : river

# Cities with a metro / subway (tag metro)
New York | new york city | nyc : metro
London : metro
Paris : metro
Tokyo : metro
Moscow : metro
Beijing : metro
Shanghai : metro
Seoul : metro
Hong Kong : metro
Singapore : metro
Madrid : metro
Barcelona : metro
Berlin : metro
Munich : metro
Hamburg : metro
Vienna : metro
Prague : metro
Budapest : metro
Stockholm : metro
Oslo : metro
Copenhagen : metro
Helsinki : metro
Amsterdam : metro
Brussels : metro
Rome : metro
Milan : metro
Naples : metro
Athens : metro
Lisbon : metro
Istanbul : metro
Washington | washington dc : metro
Boston : metro
Chicago : metro
Philadelphia : metro
San Francisco : metro
Los Angeles : metro
Atlanta : metro
Montreal : metro
Toronto : metro
Mexico City : metro
São Paulo | sao paulo : metro
Rio de Janeiro : metro
Buenos Aires : metro
Santiago : metro
Lima : metro
Caracas : metro
Cairo : metro
Delhi | new delhi : metro
Mumbai : metro
Kolkata : metro
Bangalore | bengaluru : metro
Dubai : metro
Tehran : metro
Bangkok : metro
Kuala Lumpur : metro
Taipei : metro
Osaka : metro
Kyoto : metro
Guangzhou : metro
Shenzhen : metro
Warsaw : metro
Kyiv | kiev : metro
Saint Petersburg | st petersburg : metro
Lyon : metro
Marseille : metro
Glasgow : metro
Newcastle : metro
Bilbao : metro
Valencia : metro
Doha : metro
Riyadh : metro
Sydney : metro
Manila : metro
Jakarta : metro
Medellin | medellín : metro
Panama City : metro
`,
);
