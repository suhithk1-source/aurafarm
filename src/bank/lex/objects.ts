import { lexicon } from '../lexicon';

/**
 * Everyday objects, tools, devices, vehicles and things found in places.
 * A tag means the thing *ordinarily* has that property or belongs there, judged by everyday
 * usage, not by a technicality (an airport may contain a microwave somewhere, but a microwave
 * is not tagged `airport`).
 *
 * Tags
 *  parts:     handle lid zipper buttons wheels screen cord hinge mirror strap sharp light(built-in light)
 *             lock(opened with a key) pair(comes in pairs) laces keys(has keys/keyboard) blades
 *  material:  rubber glass wood metal paper plastic fabric woven
 *  behaviour: fold inflate liquid(made to hold liquids) shrinks(gets smaller with use) rattle(sounds when shaken)
 *             stretch absorb adhesive smoke spin clear(usually transparent) magnetic sharpen time(measures time)
 *             springy evers(has electric and non-electric versions) peel
 *  power:     charge(needs charging) rechargeable motor camera remote internet solar windpower battery
 *  measure:   temp(measures temperature) distance(measures distance) magnify sound(makes or amplifies sound)
 *  tools:     fasten cutfood repair cleaning cmachine(construction machine)
 *  vehicles:  vehicle nowheels electricveh underwater
 *  places:    garage undersink hotel bathroom bedroom bedside kitchen office classroom wall(hung on walls)
 *             wallet junkdrawer attic laundry closet gym airport amusement camping beach construction theater
 *             waiting(hospital waiting room) wedding park street museum cruise roadtrip pool skitrip farm
 *             gasstation(sold at a gas station) hospital school
 *  wear:      wear(worn) protect(worn for protection)
 *  other:     refill(replaced when it runs out) donate souvenir rent handwash gift(wedding gift) moving
 *             furnprotect(protects furniture)
 */
export const OBJECTS = lexicon(
  'objects',
  `
# Kitchen
Mug | coffee mug | tea mug : handle liquid kitchen
Cup | teacup | coffee cup : handle liquid kitchen
Glass | drinking glass | tumbler : glass liquid kitchen clear
Wine glass : glass liquid kitchen clear wedding
Plate : kitchen
Bowl : kitchen liquid
Fork : kitchen metal
Spoon : kitchen metal
Knife | kitchen knife | chef's knife : kitchen sharp handle cutfood blades
Butter knife : kitchen cutfood handle
Steak knife : kitchen sharp cutfood handle
Bread knife : kitchen sharp cutfood handle
Cleaver | meat cleaver : kitchen sharp cutfood handle
Pizza cutter | pizza wheel : kitchen sharp cutfood handle wheels
Kitchen scissors | kitchen shears : kitchen sharp cutfood handle
Peeler | vegetable peeler | potato peeler : kitchen sharp cutfood handle
Grater | cheese grater : kitchen sharp cutfood handle
Mandoline | mandoline slicer : kitchen sharp cutfood
Cutting board | chopping board : kitchen wood
Rolling pin : kitchen wood handle
Frying pan | skillet | fry pan : kitchen handle metal
Saucepan | pot | cooking pot : kitchen handle lid metal liquid
Wok : kitchen handle metal
Dutch oven : kitchen handle lid
Slow cooker | crock pot | crockpot : kitchen lid cord handle
Pressure cooker | instant pot : kitchen lid cord handle
Rice cooker : kitchen lid cord
Kettle | electric kettle | tea kettle : kitchen handle lid liquid evers
Teapot : kitchen handle lid liquid
Coffee pot | carafe : kitchen handle liquid glass
Coffee maker | coffee machine : kitchen cord liquid
Espresso machine : kitchen cord handle
French press : kitchen handle lid glass
Thermos | vacuum flask | flask : liquid lid camping roadtrip
Water bottle | reusable water bottle : liquid lid gym camping roadtrip
Jar | mason jar | glass jar : glass lid kitchen liquid
Pitcher | jug : handle liquid kitchen
Measuring cup : handle kitchen liquid
Ladle : kitchen handle
Spatula | turner : kitchen handle
Whisk : kitchen handle evers
Tongs : kitchen springy grill
Can opener | tin opener : kitchen handle evers
Bottle opener : kitchen junkdrawer
Corkscrew : kitchen handle spin
Colander | strainer : kitchen handle
Sieve : kitchen handle
Mixing bowl : kitchen
Blender : kitchen lid cord motor blades sharp
Food processor : kitchen lid cord motor blades sharp
Stand mixer | mixer | hand mixer : kitchen cord motor handle spin
Toaster : kitchen cord
Toaster oven : kitchen cord hinge
Microwave | microwave oven : kitchen cord hinge light screen
Oven : kitchen hinge light handle
Stove | stovetop | range : kitchen
Refrigerator | fridge : kitchen hinge light handle motor
Freezer : kitchen hinge handle motor
Dishwasher : kitchen hinge motor
Air fryer : kitchen handle cord
Waffle iron | waffle maker : kitchen hinge handle cord
Salad spinner : kitchen lid spin handle
Pepper grinder | pepper mill : kitchen spin
Salt shaker : kitchen rattle
Pepper shaker : kitchen rattle
Lunch box | lunchbox : handle lid school
Tupperware | food container | plastic container : lid kitchen plastic
Cookie jar : lid kitchen
Bread box | breadbox : lid kitchen hinge
Trash can | garbage can | bin | rubbish bin : lid kitchen street park
Recycling bin : lid street
Oven mitt | oven glove : kitchen pair protect fabric
Apron : kitchen strap wear fabric protect
Dish towel | tea towel : kitchen absorb fabric
Paper towel | paper towels : kitchen absorb paper refill
Napkin | serviette : absorb paper
Sponge : kitchen absorb cleaning undersink refill
Dish soap | dishwashing liquid : undersink cleaning refill
Aluminum foil | tin foil | foil : kitchen
Plastic wrap | cling film | saran wrap : kitchen clear stretch
Zip bag | ziploc bag | ziplock bag | sandwich bag : kitchen clear
Chopsticks : kitchen pair wood
Straw | drinking straw : kitchen
Baking sheet | baking tray | cookie sheet : kitchen metal
Muffin tin : kitchen metal
Ice cube tray : kitchen freezer
Ice pack | cold pack : freezer
Timer | kitchen timer | egg timer : time kitchen
Hourglass | sand timer : time glass clear
Thermometer | meat thermometer : temp
Scale | kitchen scale : kitchen
Matches | matchbox | match : kitchen camping junkdrawer smoke
Lighter : camping junkdrawer gasstation refill
Candle : shrinks smoke light melts wedding gift bedside
Birthday candle : shrinks melts smoke

# Bathroom and personal care
Toothbrush : bathroom handle hotel
Electric toothbrush : bathroom handle charge rechargeable motor
Toothpaste : bathroom shrinks refill hotel gasstation
Dental floss | floss : bathroom refill
Mouthwash : bathroom liquid refill
Soap | bar of soap : bathroom shrinks hotel refill dissolve
Hand soap | liquid soap : bathroom refill
Shampoo : bathroom hotel refill liquid
Conditioner : bathroom hotel refill
Body wash | shower gel : bathroom refill
Towel | bath towel : bathroom absorb hotel beach pool gym fabric woven
Washcloth | face cloth | flannel : bathroom absorb fabric
Bathrobe | robe : bathroom hotel wear fabric
Toilet : bathroom handle lid hinge
Toilet paper | toilet roll | loo roll : bathroom absorb paper refill
Toilet brush : bathroom handle cleaning
Plunger : bathroom handle rubber undersink
Bathtub | bath | tub : bathroom
Shower : bathroom
Shower curtain : bathroom
Bath mat : bathroom absorb
Sink : bathroom kitchen
Faucet | tap : bathroom kitchen handle
Mirror : bathroom mirror glass wall hotel
Medicine cabinet : bathroom mirror hinge
Hair dryer | hairdryer | blow dryer : bathroom cord motor handle hotel
Hair straightener | flat iron : bathroom cord hinge
Curling iron : bathroom cord handle
Comb : bathroom
Hairbrush | hair brush : bathroom handle
Razor | shaver : bathroom sharp handle blades refill
Electric razor | electric shaver : bathroom charge rechargeable motor
Shaving cream : bathroom refill
Deodorant | antiperspirant : bathroom shrinks refill
Lipstick : shrinks melts
Lip balm | chapstick : shrinks melts skitrip
Nail clippers | nail clipper : bathroom sharp springy
Tweezers : bathroom springy metal
Nail file : bathroom
Cotton swab | q-tip | qtip | cotton bud : bathroom absorb
Cotton ball : bathroom absorb
Makeup brush : bathroom
Perfume | cologne : glass liquid gift
Sunscreen | sunblock | suntan lotion : beach pool skitrip refill
Lotion | moisturizer : bathroom refill
Bath bomb : dissolve
Scale | bathroom scale : bathroom
Tissues | tissue | kleenex : absorb paper refill bedside waiting
Bandage | band-aid | band aid | plaster : adhesive stretch
First aid kit : lid camping roadtrip
Contact lenses | contacts : pair clear
Retainer : clear

# Bedroom and living room
Bed : bedroom hotel
Pillow : bedroom hotel
Blanket : bedroom fabric woven
Duvet | comforter | quilt : bedroom fabric
Sheets | bedsheet : bedroom fabric
Mattress : bedroom springy springs
Alarm clock : bedside time light
Lamp | table lamp | bedside lamp | desk lamp : bedside light cord hotel
Night light | nightlight : light bedroom
Nightstand | bedside table : bedroom hotel wood
Dresser | chest of drawers : bedroom wood handle
Wardrobe | armoire : bedroom hinge mirror wood
Closet : bedroom hinge
Hanger | coat hanger | clothes hanger : closet hotel
Coat rack : closet
Shoe rack : closet
Storage box | storage bin : closet attic lid
Vacuum storage bag : closet
Drawer : handle
Curtains | drapes : bedroom woven fabric
Blinds : bedroom
Rug | carpet : woven fabric
Couch | sofa | settee : fabric
Armchair : fabric
Recliner : springy
Chair : wood
Rocking chair : wood
Bean bag | beanbag : fabric
Coffee table : wood
Bookshelf | bookcase : wood
Television | tv | tele | telly : screen cord remote hotel
Remote control | remote | tv remote : buttons battery
Smart tv : screen cord remote internet
Projector : light cord remote theater
Speaker | loudspeaker : sound cord
Bluetooth speaker | portable speaker : sound charge rechargeable
Soundbar : sound remote cord
Radio : sound buttons evers
Record player | turntable : spin sound cord
Clock : time wall battery
Wall clock : time wall
Cuckoo clock : time wall
Grandfather clock : time wood
Picture frame | photo frame : glass wall bedside
Painting : wall museum
Poster : wall paper
Calendar : wall time paper
Mirror : wall
Shelf : wall wood
Tapestry : wall woven
Wreath : wall
Dartboard : wall
Diploma | certificate : wall
Map : wall paper
Whiteboard : wall classroom office
Chalkboard | blackboard : wall classroom
Bulletin board | corkboard : wall classroom
Fan | ceiling fan | electric fan : spin motor cord windpower
Air conditioner | ac | aircon : motor remote cord hotel
Space heater | heater : cord
Humidifier : cord
Air purifier : cord motor
Fireplace : smoke
Book : paper bedside
Diary | journal : paper lock bedside
Notebook : paper classroom
Phone charger | charger : cord bedside junkdrawer
Glasses | eyeglasses | spectacles : pair glass hinge bedside clear
Reading glasses : glass bedside hinge
Sunglasses | shades : pair beach hinge skitrip roadtrip wear protect
Earplugs : pair bedside
Sleep mask | eye mask : strap bedside
Jewelry box | jewellery box : lid hinge mirror
Piggy bank : rattle
Snow globe : glass souvenir clear
Vase : glass wedding liquid
Houseplant | plant | potted plant :
Bed frame : wood

# Office, school and paper
Pencil : shrinks sharpen wood classroom office junkdrawer
Colored pencil | coloured pencil : shrinks sharpen wood classroom
Mechanical pencil : refill
Pen | ballpoint pen : classroom office junkdrawer refill
Marker | felt-tip pen : classroom lid
Highlighter : classroom office lid
Crayon : shrinks melts classroom
Chalk : shrinks classroom dissolve
Eraser | rubber eraser : shrinks rubber classroom
Pencil sharpener | sharpener : classroom sharp blades evers
Ruler : classroom distance
Tape measure | measuring tape : distance springy garage construction
Yardstick | meter stick | metre stick : distance
Protractor : classroom clear
Compass : classroom
Calculator : buttons classroom battery screen solar
Stapler : office classroom springy fasten hinge
Staple remover : office
Paper clip | paperclip : office junkdrawer springy fasten metal magnetic
Binder clip : office springy fasten
Rubber band | elastic band : junkdrawer stretch rubber office fasten
Thumbtack | push pin | drawing pin : classroom office sharp magnetic
Scissors : sharp handle classroom office junkdrawer blades
Glue | glue bottle : adhesive classroom
Glue stick : adhesive shrinks classroom
Tape | sticky tape | scotch tape : adhesive junkdrawer classroom office
Masking tape : adhesive
Duct tape : adhesive garage repair
Sticky note | post-it | post it note : adhesive office paper
Sticker : adhesive peel paper
Envelope : paper office adhesive
Stamp | postage stamp : adhesive paper
Folder | file folder : fold office
Binder | ring binder : office classroom hinge
Clipboard : springy
Backpack | rucksack | school bag | bookbag : strap zipper camping school
Pencil case : zipper classroom
Lunch bag : zipper
Desk : classroom office
Chair | office chair | desk chair : wheels spin office
Globe : spin classroom
Laptop | notebook computer : screen hinge charge rechargeable keys camera internet classroom
Computer | desktop computer | pc : screen cord keys internet office
Monitor | computer monitor : screen cord office
Keyboard | computer keyboard : keys cord buttons office
Wireless keyboard : keys charge rechargeable buttons
Mouse | computer mouse : buttons cord office
Wireless mouse : buttons charge rechargeable battery
Printer : cord office internet
Scanner : cord office light
Paper shredder | shredder : sharp motor cord office blades
Hole punch : office sharp
Filing cabinet : office lock handle metal
Projector screen : classroom
Smartboard | interactive whiteboard : screen classroom
Textbook : paper classroom
Dictionary : paper classroom
Flag : classroom woven fabric

# Electronics and gadgets
Smartphone | phone | cell phone | cellphone | mobile phone | mobile | iphone : screen camera charge rechargeable internet buttons
Tablet | ipad : screen camera charge rechargeable internet
Smartwatch | smart watch | apple watch : screen strap charge rechargeable internet time
Watch | wristwatch : strap time wear battery
Fitness tracker | fitbit : strap charge rechargeable
Headphones : cord pair sound
Earbuds | wireless earbuds | airpods : pair charge rechargeable sound
Earphones : cord pair sound
Game controller | controller | gamepad : buttons charge rechargeable
Video game console | game console | console | playstation | xbox | nintendo switch : screen remote internet
E-reader | kindle | ereader : screen charge rechargeable
Digital camera | camera : camera charge rechargeable buttons strap screen
Video camera | camcorder : camera charge rechargeable
Security camera | cctv | surveillance camera : camera internet
Doorbell camera | video doorbell | ring doorbell : camera internet buttons
Webcam : camera cord
Dashcam | dash cam : camera
Drone : camera charge rechargeable motor remote spin
Power bank | portable charger | battery pack : charge rechargeable
Flashlight | torch : light battery handle camping evers
Rechargeable flashlight : light charge rechargeable
Headlamp | head torch : light strap camping
Lantern : light handle camping
Battery | batteries : refill junkdrawer
Extension cord : cord garage
Power strip : cord
Router | wifi router : internet cord light
Smart speaker | alexa | echo | google home : internet sound cord
Hearing aid : charge rechargeable sound battery
Electric scooter | e-scooter : wheels charge rechargeable motor vehicle electricveh handle
Electric bike | e-bike | ebike : wheels charge rechargeable motor vehicle electricveh
Hoverboard : wheels charge rechargeable motor
Robot vacuum | roomba | robotic vacuum : charge rechargeable motor wheels internet cleaning
Cordless drill | power drill | drill : charge rechargeable motor spin handle garage construction repair
Electric car | ev | tesla : wheels charge rechargeable motor vehicle electricveh
Golf cart : wheels vehicle electricveh motor
Smart thermostat | thermostat : internet screen temp
Smart light bulb : internet light
Light bulb | lightbulb | bulb : glass light refill
Walkie-talkie | walkie talkie | two-way radio : sound charge buttons
GPS | sat nav | satnav : screen roadtrip
Microphone | mic : sound cord
Megaphone | bullhorn : sound handle
Amplifier | amp : sound cord
Metronome : time
Stopwatch : time buttons gym
Electric fence : farm
Solar panel : solar
Solar calculator : solar
Solar lights | solar garden light : solar light
Solar water heater : solar
Wind turbine : windpower spin
Windmill : windpower spin farm
Sailboat | sailing boat : windpower vehicle nowheels
Kite : windpower beach park
Wind chime | wind chimes : windpower sound
Pinwheel : windpower spin
Weather vane | weathervane : windpower spin
Hang glider : windpower nowheels
Windsock : windpower airport

# Garage, tools and repair
Hammer : handle garage repair construction fasten metal
Screwdriver : handle garage repair fasten
Wrench | spanner : garage repair metal
Pliers : garage repair hinge
Saw | handsaw : sharp handle garage construction blades
Chainsaw : sharp motor handle blades
Circular saw : sharp motor spin blades construction
Axe | ax : sharp handle wood camping
Hatchet : sharp handle camping
Utility knife | box cutter : sharp junkdrawer
Pocket knife | swiss army knife | penknife : sharp fold camping hinge
Level | spirit level : construction
Nail | nails : fasten metal magnetic construction
Screw | screws : fasten metal spin
Bolt : fasten metal
Nut : fasten metal
Nail gun : fasten construction
Staple gun : fasten
Rivet : fasten
Clamp : fasten springy
Zip tie | cable tie : fasten
Velcro : fasten
Super glue | superglue : adhesive repair
Wood glue : adhesive repair
Hot glue gun | glue gun : adhesive melts cord
Epoxy : adhesive repair
Caulk | caulking : adhesive repair
Sandpaper : shrinks repair
Paintbrush | paint brush : handle
Paint roller : handle spin
Paint can | can of paint : lid handle garage
Ladder : fold garage construction hinge
Stepladder | step ladder : fold hinge
Toolbox : handle lid hinge garage
Workbench : garage wood
Vise | vice : garage
Wheelbarrow : handle wheels garage construction farm
Shovel | spade : handle garage construction farm beach
Rake : handle garage farm
Hoe : handle farm
Pitchfork : handle farm sharp
Garden hose | hose : garage rubber
Watering can : handle liquid
Lawn mower | lawnmower | mower : wheels motor handle garage blades sharp evers
Leaf blower : motor handle garage
Hedge trimmer : motor sharp handle blades
Pruning shears | secateurs | garden shears : sharp springy
Weed whacker | string trimmer : motor
Snow shovel : handle garage
Snowblower | snow blower : motor wheels garage
Car jack | jack : garage
Jumper cables | jump leads : garage cord
Tire pump | air pump | bicycle pump | bike pump : garage inflate handle
Air compressor : garage motor
Spare tire | spare tyre : rubber wheels garage
Oil can | motor oil : garage gasstation refill
Gas can | jerry can | fuel can : garage handle lid liquid
Bicycle | bike | push bike : wheels vehicle garage handle evers
Tricycle : wheels vehicle
Unicycle : wheels vehicle
Car : wheels vehicle garage mirror lock remote
Motorcycle | motorbike : wheels vehicle motor mirror
Moped : wheels vehicle motor
Scooter | kick scooter : wheels handle evers fold
Skateboard : wheels wood
Roller skates : wheels pair laces
Inline skates | rollerblades : wheels pair
Wagon | red wagon : wheels handle
Stroller | pram | pushchair | buggy : wheels handle fold
Wheelchair : wheels fold
Shopping cart | trolley | shopping trolley : wheels handle
Suitcase | luggage | rolling suitcase : handle zipper wheels lock airport
Briefcase : handle lock hinge
Toolbox : lock
Padlock : lock metal
Safe : lock hinge metal
Mailbox | letterbox : lock hinge
Locker : lock hinge gym
Workshop vacuum | shop vac : cord garage cleaning
Garage door : remote hinge motor
Garage door opener : remote motor
Fishing rod | fishing pole : handle camping spin
Tackle box : handle hinge
Cooler | ice chest | esky : handle lid camping beach roadtrip
Bucket | pail : handle liquid beach farm cleaning
Extension ladder : construction
Tarp | tarpaulin : camping construction
Rope : woven camping
Bungee cord : stretch fasten
Chain : metal
Funnel : garage kitchen
Stud finder : construction magnetic
Laser measure | laser distance meter : distance construction
Measuring wheel | trundle wheel : distance wheels
Odometer : distance
Pedometer | step counter : distance
Rangefinder : distance
Wire : metal
Fuse :

# Cleaning and laundry
Broom : handle cleaning
Dustpan : handle cleaning
Mop : handle cleaning absorb
Vacuum cleaner | vacuum | hoover : cord motor handle cleaning wheels hotel
Handheld vacuum | dustbuster : charge rechargeable motor cleaning
Feather duster | duster : handle cleaning
Scrub brush | scrubbing brush : cleaning handle undersink
Squeegee : handle cleaning rubber
Rubber gloves | cleaning gloves : rubber pair cleaning undersink protect
Bleach : cleaning undersink liquid
Glass cleaner | windex : cleaning undersink
All-purpose cleaner | spray cleaner | cleaning spray : cleaning undersink
Disinfectant wipes | wipes | cleaning wipes : cleaning undersink absorb
Drain cleaner | drano : undersink cleaning
Dishwasher detergent | dishwasher tablets | dishwasher pods : undersink cleaning dissolve
Steel wool | scouring pad : cleaning undersink
Trash bags | bin bags | garbage bags : undersink refill kitchen
Bucket : undersink
Fire extinguisher : handle undersink kitchen
Pipe wrench : undersink
Washing machine | washer : laundry hinge motor spin
Dryer | tumble dryer | clothes dryer : laundry hinge motor spin
Laundry detergent | detergent : laundry refill dissolve cleaning
Fabric softener : laundry refill
Dryer sheets : laundry
Laundry basket | hamper | laundry hamper : laundry handle woven
Iron | clothes iron : laundry cord handle hotel
Ironing board : laundry fold
Clothespins | clothes pegs | clothes pin : laundry springy wood
Clothesline | washing line : laundry
Drying rack | clothes horse : laundry fold
Lint roller : laundry adhesive
Stain remover : laundry
Sewing kit : hotel
Needle | sewing needle : sharp magnetic
Thread : woven
Safety pin : sharp springy fasten junkdrawer

# Clothing and accessories (wear)
Shoes | shoe : pair laces wear
Sneakers | trainers | running shoes : pair laces wear gym
Boots | boot : pair laces wear skitrip
Sandals | sandal : pair strap wear beach
Flip-flops | flip flops | thongs : pair wear beach pool
Slippers | slipper : pair wear hotel bedroom
High heels | heels : pair wear wedding
Socks | sock : pair wear stretch
Gloves | glove : pair wear skitrip protect
Mittens | mitten : pair wear skitrip
Earmuffs : pair wear skitrip
Earrings | earring : pair wear
Cufflinks | cufflink : pair wear wedding
Jeans : zipper buttons wear pockets
Pants | trousers : zipper buttons wear
Shorts : wear beach
Shirt | button-up shirt | dress shirt : buttons wear
T-shirt | tee | tshirt : wear stretch
Jacket | coat : zipper buttons wear skitrip
Ski jacket | snow jacket : zipper wear skitrip
Ski pants | snow pants : zipper wear skitrip
Hoodie | hooded sweatshirt : zipper wear
Sweater | jumper | cardigan : buttons wear woven
Vest | waistcoat : buttons wear
Dress : zipper wear wedding
Skirt : zipper wear
Suit : buttons wear wedding
Tuxedo : buttons wear wedding
Wedding dress : wear wedding zipper
Pajamas | pyjamas | pjs : buttons wear
Swimsuit | bathing suit | swimming costume : wear beach pool stretch
Wetsuit : zipper wear stretch rubber
Raincoat : buttons zipper wear
Overalls | dungarees : buttons strap wear
Belt : strap wear
Hat : wear
Baseball cap | cap : wear
Beanie | winter hat | toque : wear skitrip
Scarf : wear skitrip woven
Tie | necktie : wear
Bow tie : wear wedding
Helmet : strap wear protect
Bike helmet | bicycle helmet : strap protect wear
Ski helmet : strap protect skitrip
Hard hat : protect wear construction
Goggles : strap pair protect wear pool skitrip
Ski goggles : strap protect skitrip
Safety glasses : protect wear construction
Life jacket | life vest | lifejacket : strap protect inflate pool cruise wear
Knee pads : pair protect strap
Elbow pads : pair protect strap
Shin guards : pair protect
Mouthguard | mouth guard : protect
Face mask | mask : strap protect wear
Gas mask : strap protect
Bulletproof vest : protect
Ear defenders | ear protection : protect
Hi-vis vest | high visibility vest | reflective vest : protect construction
Steel-toe boots | steel toe boots : protect construction pair
Watch strap : strap
Purse | handbag : handle strap zipper wallet
Wallet : zipper fold
Backpack : zipper
Fanny pack | bum bag | belt bag : zipper strap
Duffel bag | duffle bag | gym bag : zipper strap handle gym
Tote bag : handle strap
Camera bag : strap zipper
Guitar case : handle lock hinge
Umbrella : handle fold springy
Necklace : wear
Bracelet : wear
Ring : wear wedding
Wedding ring | wedding band : wear wedding pair
Engagement ring : wear
Anklet : wear
Hair tie | scrunchie | hair band : stretch
Headband : stretch wear
Bobby pin | hair pin | hairpin : springy

# Wallet contents
Credit card : wallet plastic
Debit card | bank card : wallet plastic
Cash | money | banknotes | bills | dollar bill : wallet paper
Coins | coin | change : wallet metal rattle
Driver's license | drivers license | driving licence : wallet
ID card | id | identity card : wallet
Receipt | receipts : wallet paper
Gift card : wallet
Business card : wallet paper
Library card : wallet
Loyalty card | rewards card : wallet
Photo | photograph | picture : wallet wall paper
Insurance card | health insurance card : wallet
Student ID : wallet
Transit card | metro card | bus pass | oyster card : wallet
Lottery ticket | scratch card : wallet gasstation paper
Coupon | coupons : wallet paper
Hotel key card | key card | room key : hotel wallet

# Junk drawer and misc household
Keys | key | house key : junkdrawer metal
Keychain | key ring : junkdrawer
Flashlight : junkdrawer
Twist ties : junkdrawer
Takeout menu | takeout menus | menus : junkdrawer paper
Instruction manual | manual : junkdrawer paper
Spare buttons : junkdrawer
Measuring spoons : kitchen
Birthday candles : junkdrawer
Chip clip | bag clip : junkdrawer springy
String : junkdrawer woven
Magnet | fridge magnet : magnetic junkdrawer souvenir
Dice | die : rattle
Playing cards | deck of cards | cards : paper camping
Board game | board games : attic gift
Puzzle | jigsaw puzzle : attic
Christmas decorations | holiday decorations | christmas ornaments : attic
Christmas tree | artificial christmas tree : attic
Old clothes : attic donate
Old toys : attic donate
Photo album | photo albums : attic
Suitcases : attic
Baby clothes : attic donate
Old furniture : attic
Boxes | cardboard boxes | moving boxes : attic paper
Trunk | steamer trunk : attic hinge lock
Insulation : attic
Rocking horse : attic
Sewing machine : motor cord
Yarn | wool : woven
Basket | wicker basket : woven handle
Hammock : woven camping beach
Doormat | welcome mat : woven
Fishing net | net : woven
Placemat : woven
Burlap sack | sack : woven
Straw hat : woven wear beach
Rattle | baby rattle : rattle
Maraca | maracas : rattle sound pair
Tambourine : rattle sound
Shaker | egg shaker : rattle
Spray paint | spray paint can : rattle
Tic tacs | tic tac : rattle
Pill bottle | medicine bottle | pill container : rattle lid
Cereal box : rattle paper
Gumball machine : rattle
Pebbles in a jar :
Snow chains :
Smoke detector | smoke alarm : battery sound
Doorbell : sound buttons
Door : handle hinge lock
Window : glass hinge clear
Car door : handle hinge
Gate : hinge lock
Cabinet | cupboard : handle hinge
Laptop lid :
Fridge door :
Oven door :
Book cover :
Locket : hinge
Flip phone : hinge buttons
Glasses case : hinge
Compact mirror | compact | pocket mirror : mirror hinge fold
Makeup mirror : mirror light
Rearview mirror | rear view mirror | side mirror | wing mirror : mirror
Periscope : mirror
Kaleidoscope : mirror spin
Telescope : magnify glass
Binoculars : magnify pair strap
Microscope : magnify light glass
Magnifying glass | magnifier : magnify handle glass
Reading glasses : magnify
Camera lens | lens : magnify glass
Loupe | jeweler's loupe : magnify
Contact lens : magnify

# Liquids holders, transparent and glassware
Bottle | glass bottle : glass liquid lid
Water jug | water cooler : liquid
Fish tank | aquarium : glass liquid clear
Test tube : glass liquid clear
Beaker : glass liquid clear
Baby bottle : liquid lid
Sippy cup : liquid lid handle
Bathtub : liquid
Watering can : liquid
Canteen : liquid lid camping
Wine bottle : glass liquid
Decanter : glass liquid
Gravy boat : handle liquid
Thermos : liquid
Hot water bottle : rubber liquid
Kiddie pool | paddling pool : inflate liquid
Swimming pool : liquid pool
Windshield | windscreen : glass clear
Mirror ball | disco ball : mirror spin
Light bulb : clear
Plastic bag : clear
Bubble wrap : clear
Water : clear
Ice : clear melts
Diamond : clear
Window pane : clear glass
Glass door : glass clear
Shower door : glass clear
Eyeglass lenses : clear
Contact lens : clear
Crystal ball : glass clear
Marble | marbles : glass rattle
Christmas ornament | bauble : glass
Stained glass window | stained glass : glass
Hourglass : clear

# Inflatables and stretchy, springy
Balloon : inflate rubber stretch wedding amusement
Beach ball : inflate beach pool plastic
Basketball : inflate rubber
Soccer ball | football : inflate
Volleyball : inflate beach
Pool float | pool noodle | inner tube | inflatable ring | rubber ring | lilo : inflate pool beach
Air mattress | airbed | air bed : inflate camping
Inflatable boat | dinghy | raft : inflate nowheels
Bounce house | bouncy castle : inflate
Tire | tyre : inflate rubber wheels
Bicycle tire : inflate rubber
Water wings | armbands | arm floaties : inflate pool pair
Inflatable pillow | travel pillow | neck pillow : inflate airport roadtrip
Hot air balloon : inflate nowheels vehicle
Blimp | airship : inflate nowheels vehicle
Air bag | airbag : inflate
Exercise ball | yoga ball | stability ball | swiss ball : inflate gym
Lungs : inflate
Puffer fish : inflate
Bubble gum | chewing gum : stretch inflate adhesive gasstation
Resistance band : stretch gym
Slingshot : stretch
Trampoline : springy
Spring | coil spring : springy metal
Slinky : springy metal
Pogo stick : springy
Bed springs | box spring : springy
Diving board : springy pool
Mattress : springy
Clicky pen | retractable pen : springy
Mousetrap | mouse trap : springy
Stress ball : springy
Memory foam pillow : springy
Bow | bow and arrow : springy
Leggings : stretch
Spandex | lycra : stretch
Elastic : stretch
Yoga pants : stretch
Pizza dough | dough : stretch
Silly putty : stretch
Slime : stretch
Taffy : stretch

# Things that spin
Top | spinning top : spin
Fidget spinner : spin
Yo-yo | yoyo : spin
Ferris wheel : spin amusement
Carousel | merry-go-round | merry go round : spin amusement
Teacups ride | teacups : spin amusement
Wheel : spin
Steering wheel : spin
Propeller : spin
Helicopter rotor : spin
Ceiling fan : spin
Turntable : spin
Lazy susan : spin
Revolving door : spin
Roulette wheel : spin
Prize wheel | wheel of fortune : spin
Blender blade : spin
Washing machine drum : spin
Hard drive : spin
Gyroscope : spin
Frisbee : spin
Football : spin
Bowling ball : spin
Dreidel : spin
Spinning wheel : spin woven
Potter's wheel | pottery wheel : spin
Baton : spin
Hula hoop : spin
Office chair : spin

# Light, heat, smoke and melting
Lighthouse : light
Neon sign : light street
Traffic light | stop light | traffic signal : light street
Streetlight | street lamp | lamp post : light street
Headlights | headlight : light
Glow stick : light
Flashlight : light
Lava lamp : light melts
Christmas lights | fairy lights | string lights : light cord wedding
Lightsaber : light
Disco ball : wedding
Fireworks | firework : smoke light
Campfire | bonfire | fire : smoke light camping
Barbecue | bbq | grill | charcoal grill : smoke camping park handle
Smoker | meat smoker : smoke
Fire pit : smoke camping
Wood stove | wood-burning stove : smoke
Chimney : smoke
Cigarette : smoke shrinks gasstation
Cigar : smoke shrinks
Pipe | tobacco pipe : smoke
Incense | incense stick : smoke shrinks
Smoke machine | fog machine : smoke
Steam train | steam locomotive : smoke vehicle
Factory : smoke
Volcano : smoke
Toaster : smoke
Exhaust pipe | tailpipe : smoke
Butter : melts
Chocolate : melts
Ice cream : melts freezer
Ice cube | ice cubes : melts freezer shrinks
Snowman : melts
Popsicle | ice pop | ice lolly : melts freezer
Cheese : melts
Wax : melts
Crayons : melts
Plastic : melts
Snow : melts
Icicle : melts
Glacier : melts
Marshmallow | marshmallows : melts camping
Gummy bears | gummy bear : melts
Solder : melts
Sugar : melts dissolve

# Dissolve and absorb
Salt : dissolve
Sugar cube : dissolve
Coffee | instant coffee : dissolve
Tea bag :
Effervescent tablet | alka-seltzer | vitamin tablet : dissolve
Cotton candy | candy floss : dissolve melts
Toilet paper : dissolve
Bath salts : dissolve
Baking soda | bicarbonate of soda : dissolve
Jell-o | jelly powder | gelatin : dissolve
Drink mix | kool-aid | powdered drink : dissolve
Bouillon cube | stock cube : dissolve
Honey : dissolve
Cough drop | lozenge : dissolve
Paper : absorb
Sponge : absorb
Diaper | nappy : absorb
Cotton : absorb
Bread : absorb
Rice : absorb
Kitty litter | cat litter : absorb
Mop head : absorb
Paper towel : absorb
Chamois : absorb
Soil | dirt : absorb
Sand : absorb
Moss : absorb
Coffee filter : absorb
Tampon : absorb
Pad | sanitary pad : absorb
Shamwow : absorb

# Magnetic, conductors, sharpened
Compass needle : magnetic
Iron nail : magnetic
Fridge magnet : magnetic
Magnetic strip : magnetic
Credit card stripe : magnetic
Speaker magnet : magnetic
Steel can | tin can : magnetic metal
Horseshoe magnet : magnetic
Knife : sharpen
Axe : sharpen
Scissors : sharpen
Sword : sharpen sharp
Chisel : sharpen sharp
Lawn mower blade : sharpen
Ice skates : sharpen pair blades sharp
Drill bit : sharpen spin
Arrow : sharp
Dagger : sharp
Machete : sharp
Razor blade : sharp
Scalpel : sharp
Broken glass : sharp
Paper : sharp
Cheese knife : cutfood
Egg slicer : cutfood
Apple corer : cutfood
Herb scissors : cutfood
Melon baller : cutfood
Spiralizer : cutfood
Sushi knife : cutfood sharp
Santoku knife : cutfood sharp
Paring knife : cutfood sharp

# Time
Sundial : time
Calendar : time
Stopwatch : time
Clock tower | big ben : time
Atomic clock : time
Pocket watch : time
Phone clock :
Water clock : time
Candle clock : time
Planner | day planner | agenda : time
Timer : time
Microwave clock : time

# Temperature
Thermometer : temp
Digital thermometer : temp battery
Oral thermometer : temp
Ear thermometer : temp
Infrared thermometer | thermal gun : temp
Oven thermometer : temp
Candy thermometer : temp
Thermostat : temp
Thermocouple : temp
Weather station : temp
Thermal camera | thermal imaging camera : temp camera
Mood ring : temp
Smart watch : temp

# Motor and remote
Fan : motor remote
Electric toothbrush : motor
Washing machine : motor
Hair clippers : motor sharp cord
Car : motor remote
Boat | motorboat : motor vehicle nowheels
Jet ski : motor vehicle nowheels
Remote control car | rc car | toy car : remote motor wheels
Ceiling fan : remote
Air conditioner : remote
Garage door : remote
Projector : remote
Drone : remote
Electric blinds : remote motor
Escalator : motor
Elevator | lift : motor buttons
Treadmill : motor gym screen
Conveyor belt : motor airport
Power wheelchair | electric wheelchair : motor wheels
Electric toothbrush : rechargeable
Garbage disposal : motor undersink sharp

# Internet-connected
Smart fridge : internet
Smart doorbell : internet
Smart lock : internet lock
Smart watch : internet
Printer : internet
Baby monitor : camera internet
Car : internet
Streaming stick | roku | chromecast | fire stick : internet

# Construction machines
Excavator | digger : cmachine construction vehicle wheels
Bulldozer | dozer : cmachine construction vehicle
Crane | tower crane : cmachine construction
Backhoe | backhoe loader : cmachine construction vehicle wheels
Cement mixer | concrete mixer | cement truck : cmachine construction vehicle wheels spin
Dump truck | tipper truck : cmachine construction vehicle wheels
Forklift : cmachine construction vehicle wheels
Steamroller | road roller : cmachine construction vehicle
Jackhammer | pneumatic drill : cmachine construction
Skid steer | bobcat : cmachine construction vehicle wheels
Front loader | wheel loader : cmachine construction vehicle wheels
Grader | motor grader : cmachine construction vehicle wheels
Pile driver : cmachine construction
Trencher : cmachine construction
Scissor lift : cmachine construction
Cherry picker | boom lift : cmachine construction
Paver | asphalt paver : cmachine construction
Compactor | plate compactor : cmachine construction
Scaffolding | scaffold : construction
Bricks | brick : construction
Cement | concrete : construction
Lumber | wood planks | timber : construction wood
Cones | traffic cone | traffic cones : construction street
Wheelbarrow : construction
Hard hat : construction
Blueprints | blueprint : construction paper
Toolbelt | tool belt : construction strap
Portable toilet | porta potty | portaloo : construction park
Generator : construction motor
Welding torch | welder : construction
Safety barrier | barrier : construction
Sledgehammer : construction handle
Drywall : construction
Rebar : construction metal
Caution tape | warning tape : construction

# Vehicles
Bus | school bus : wheels vehicle street
Electric bus : electricveh wheels vehicle
Truck | lorry : wheels vehicle street
Van : wheels vehicle
Taxi | cab : wheels vehicle street airport
Ambulance : wheels vehicle
Fire truck | fire engine : wheels vehicle
Police car : wheels vehicle
Tractor : wheels vehicle farm motor
Combine harvester | combine : wheels vehicle farm
Train : wheels vehicle
Electric train : electricveh wheels vehicle
Subway | metro | underground train | tube : electricveh wheels vehicle
Tram | streetcar | trolley car : electricveh wheels vehicle street
Trolleybus : electricveh wheels vehicle
Monorail : electricveh vehicle
Cable car | gondola lift : electricveh nowheels vehicle skitrip
Ski lift | chairlift : electricveh skitrip
Bullet train | high-speed train | shinkansen : electricveh vehicle
Maglev | maglev train : electricveh nowheels vehicle
Electric boat : electricveh nowheels
Electric motorcycle : electricveh wheels
Electric skateboard : electricveh wheels
Forklift : electricveh
Milk float : electricveh wheels
Airport shuttle | shuttle : airport vehicle
Airplane | plane | aeroplane | jet | airliner : vehicle airport wheels
Helicopter : vehicle nowheels
Glider : nowheels vehicle
Rocket : nowheels vehicle
Space shuttle : vehicle
Boat : nowheels vehicle
Ship : nowheels vehicle
Cruise ship : nowheels vehicle
Canoe : nowheels vehicle
Kayak : nowheels vehicle
Rowboat | rowing boat : nowheels vehicle
Yacht : nowheels vehicle
Ferry : nowheels vehicle
Gondola : nowheels vehicle
Raft : nowheels vehicle
Paddleboard | stand-up paddleboard | sup : nowheels
Surfboard : nowheels beach
Jet ski : nowheels
Hovercraft : nowheels vehicle
Submarine : underwater nowheels vehicle
Submersible : underwater nowheels vehicle
Bathyscaphe : underwater nowheels
Underwater drone | rov : underwater
Torpedo : underwater
Diver propulsion vehicle | underwater scooter | sea scooter : underwater
Sled | sledge | toboggan : nowheels vehicle skitrip
Sleigh : nowheels vehicle
Snowmobile : nowheels vehicle skitrip
Dog sled : nowheels vehicle
Skis : nowheels pair skitrip
Snowboard : nowheels skitrip
Ice skates : nowheels
Hot air balloon : nowheels
Zeppelin : nowheels vehicle
Parachute : nowheels
Paraglider : nowheels
Jetpack : nowheels
Escalator : nowheels
Elevator : nowheels
Magic carpet :
Camel :
Horse :

# Airport
Boarding pass : airport paper
Passport : airport wallet
Luggage cart | baggage cart | luggage trolley : airport wheels handle
Baggage carousel | baggage claim : airport spin motor
Security scanner | metal detector | body scanner : airport
X-ray machine : airport
Departure board | flight board | arrivals board : airport screen
Check-in desk | check-in counter : airport
Gate : airport
Control tower | air traffic control tower : airport
Runway : airport
Jet bridge | jetway | air bridge : airport
Pilot : airport
Flight attendant : airport
Duty free | duty-free shop : airport
Moving walkway | travelator : airport motor
Carry-on | carry on bag | hand luggage : airport handle zipper wheels
Luggage tag : airport
Customs : airport
Passport control : airport
Lounge | airport lounge : airport
Food court : airport
Tug | baggage tug : airport vehicle
Fuel truck : airport
Neck pillow : airport

# Amusement park
Roller coaster | rollercoaster : amusement
Bumper cars | dodgems : amusement wheels
Log flume : amusement
Haunted house : amusement
Drop tower : amusement
Pirate ship ride : amusement
Funnel cake : amusement
Cotton candy : amusement
Churros : amusement
Popcorn : amusement theater
Corn dog : amusement
Turkey leg : amusement
Arcade games | arcade : amusement
Prize booth | carnival game | ring toss : amusement
Stuffed animal | teddy bear | plush : amusement gift bedside
Mascot : amusement
Ticket booth : amusement theater
Queue | line | queue line : amusement
Souvenir shop | gift shop : amusement museum
Water slide | waterslide : amusement pool
Lazy river : amusement pool
Fun house | funhouse : amusement
Mirror maze : amusement mirror
Map | park map : amusement
Height sign | height requirement sign : amusement
Wristband : amusement
Fast pass : amusement
Parade : amusement
Fireworks : amusement wedding

# Camping, beach, ski, road trip, pool
Tent : camping
Sleeping bag : camping zipper
Sleeping pad | camping mat : camping inflate
Camping stove | camp stove : camping
Lantern : camping
Bug spray | insect repellent | mosquito repellent : camping
Map : camping roadtrip
Compass : camping
Hiking boots : camping pair laces
Trail mix : camping roadtrip
S'mores | smores : camping
Tent pegs | tent stakes : camping
Camp chair | camping chair | folding chair : camping fold
Picnic table : camping park
Picnic blanket : park
Firewood | logs : camping
Water filter : camping
Whistle : camping sound
Rain poncho | poncho : camping
Binoculars : camping
Fishing gear : camping
Hammock : camping
Beach umbrella | parasol : beach fold
Beach towel : beach
Beach chair | deck chair | sun lounger : beach fold pool cruise
Sandcastle : beach
Bucket and spade : beach
Seashells | seashell | shell : beach souvenir
Sand : beach
Waves : beach
Lifeguard : beach pool
Lifeguard tower | lifeguard chair : beach pool
Seagull | seagulls : beach
Crab : beach
Boogie board | bodyboard : beach
Snorkel : beach pool
Flippers | fins : beach pool pair
Frisbee : beach park
Volleyball net : beach
Pier : beach
Boardwalk : beach
Ice cream truck | ice cream van : beach park street
Skis : skitrip
Ski poles : skitrip pair
Ski boots : skitrip pair
Snowboard boots : skitrip pair
Thermal underwear | long johns | base layer : skitrip
Neck gaiter | neck warmer : skitrip
Hand warmers : skitrip
Lift ticket | ski pass : skitrip
Snacks : roadtrip
Road map : roadtrip
Playlist :
Phone mount : roadtrip
Car charger : roadtrip charge
Spare tire : roadtrip
Pillow : roadtrip
Blanket : roadtrip
Sunglasses : roadtrip
Audiobook : roadtrip
Snorkel mask : pool
Diving board : pool
Pool ladder : pool
Kickboard | swim board : pool
Swim cap | swimming cap : pool rubber wear
Pool noodle : pool
Lounge chair : pool
Chlorine : pool
Pool cover : pool
Pool skimmer : pool
Lane ropes | lane lines : pool
Starting blocks : pool
Hot tub | jacuzzi : pool
Water slide : pool
Lifebuoy | life ring | life preserver : pool cruise

# Hotel, theater, museum, gym, park, street, classroom, farm, wedding, waiting room, cruise
Mini fridge | minibar : hotel
Safe | hotel safe : hotel
Do not disturb sign : hotel
Room service menu : hotel
Ice bucket : hotel
Coffee maker : hotel
Bible | gideon bible : hotel
Luggage rack : hotel
Telephone | landline | landline phone : hotel
Desk : hotel
Wifi password card : hotel
Movie screen | cinema screen : theater
Seats | cinema seats : theater
Projector booth : theater
Soda | soft drink | fountain drink : theater gasstation
Candy | sweets : theater gasstation
Nachos : theater
Hot dog | hot dogs : theater amusement gasstation
Tickets | ticket | movie ticket : theater
3D glasses : theater
Cup holder : theater
Exit sign : theater
Usher : theater
Trailers | previews : theater
Popcorn machine : theater
Curtain : theater
Statue | sculpture : museum park
Painting : museum
Fossil | fossils | dinosaur skeleton | dinosaur bones : museum
Mummy : museum
Artifacts | artefacts | artifact : museum
Display case | glass case : museum
Exhibit | exhibition : museum
Tour guide | guide : museum
Audio guide : museum
Plaque | placard : museum
Velvet rope : museum
Security guard : museum
Bench : museum park street
Treadmill : gym
Dumbbells | dumbbell : gym
Barbell : gym
Weights | free weights | weight plates : gym
Kettlebell : gym handle
Bench press : gym
Exercise bike | stationary bike | spin bike : gym
Elliptical | cross trainer : gym
Rowing machine | rower : gym
Yoga mat : gym
Jump rope | skipping rope : gym
Punching bag | heavy bag : gym
Squat rack | power rack : gym
Pull-up bar : gym
Lockers : gym
Showers : gym
Water fountain | drinking fountain : gym park
Medicine ball : gym
Foam roller : gym
Mirrors : gym
Personal trainer | trainer : gym
Swing | swings | swing set : park
Slide : park
Seesaw | teeter-totter : park
Sandbox | sandpit : park
Jungle gym | climbing frame | monkey bars : park
Playground : park
Pond : park
Ducks : park
Trees | tree : park
Fountain : park
Gazebo : park
Walking path | trail | path : park
Dog | dogs | dog walker : park
Joggers | jogger : park
Squirrels | squirrel : park
Statue : park
Basketball court : park
Tennis court : park
Soccer field | football pitch : park
Picnic : park
Bike rack : park street
Kite : park
Sidewalk | pavement : street
Crosswalk | zebra crossing | pedestrian crossing : street
Stop sign : street
Street sign | road sign : street
Fire hydrant : street
Parking meter : street
Manhole cover | manhole : street
Bus stop | bus shelter : street
Mailbox | post box : street
Storm drain | gutter : street
Newsstand : street
Food truck : street
Pothole | potholes : street
Billboard : street
Parked cars | cars : street
Pedestrians | people : street
Pigeons | pigeon : street park
Curb | kerb : street
Speed bump : street
Phone booth | telephone box : street
Scooters : street
Desks : classroom
Chairs : classroom
Teacher : classroom
Students : classroom
Backpacks : classroom
Clock : classroom
Pencils : classroom
Bookshelf : classroom
Computer : classroom
Map | world map : classroom
Alphabet chart | alphabet poster : classroom
Trash can : classroom
Pencil cup : classroom
Hall pass : classroom
Barn : farm
Silo : farm
Tractor : farm
Hay bale | hay bales | hay : farm
Scarecrow : farm
Chicken coop | henhouse : farm
Fence : farm
Trough | water trough : farm
Pigpen | pig sty : farm
Stable : farm
Cows | cow : farm
Pigs | pig : farm
Chickens | chicken : farm
Horses | horse : farm
Sheep : farm
Goats | goat : farm
Farmer : farm
Crops : farm
Pitchfork : farm
Milk pail : farm
Egg basket : farm
Weathervane : farm
Wedding cake : wedding
Bride : wedding
Groom : wedding
Bouquet | flowers | wedding bouquet : wedding
Dance floor : wedding
DJ | dj booth : wedding
Band | live band : wedding
Champagne : wedding
Toast | speeches : wedding
Centerpiece | centerpieces : wedding
Place cards : wedding
Guest book : wedding
First dance : wedding
Tables : wedding
Gift table | gifts : wedding
Photographer : wedding
Garter : wedding
Confetti : wedding
Chairs : wedding
Bar | open bar : wedding
Table cloth | tablecloth : wedding
Magazines | magazine : waiting
Chairs : waiting
Reception desk | front desk : waiting hotel
Receptionist : waiting
Clipboard : waiting
Forms | paperwork : waiting
Hand sanitizer : waiting
Water cooler : waiting office
Vending machine : waiting
Television : waiting
Fish tank : waiting
Clock : waiting
Number ticket | queue number : waiting
Wheelchair : waiting
Coffee machine : waiting
Pool | swimming pool : cruise
Buffet : cruise
Deck : cruise
Cabin | stateroom : cruise
Casino : cruise
Lifeboat | lifeboats : cruise
Theater : cruise
Captain : cruise
Waterslide : cruise
Deck chairs : cruise
Spa : cruise
Anchor : cruise
Porthole : cruise
Gas | gasoline | petrol | fuel : gasstation
Snacks : gasstation
Chips | crisps : gasstation
Energy drink : gasstation
Water : gasstation
Coffee : gasstation
Windshield wiper fluid | washer fluid : gasstation
Ice : gasstation
Cigarettes : gasstation
Newspaper : gasstation
Gum : gasstation
Beef jerky | jerky : gasstation roadtrip
Maps : gasstation
Car air freshener | air freshener : gasstation
Phone charger : gasstation
Propane | propane tank : gasstation
Lottery tickets : gasstation
Donuts | doughnuts : gasstation
Sandwiches : gasstation
Slushie | slurpee | slush : gasstation
Hot dog : gasstation
Candy bar | chocolate bar : gasstation
Car wash : gasstation

# Paper, fold, peel, gifts, donations, rentals, souvenirs
Paper : fold
Map : fold
Letter : fold paper
Origami : fold paper
Napkin : fold
Towel : fold
Blanket : fold
Clothes : fold donate
Fan | hand fan | folding fan : fold
Folding table : fold
Futon | sofa bed : fold
Murphy bed : fold
Wallet : fold
Newspaper : fold paper
Brochure : fold paper
Greeting card | card : fold paper
Paper airplane : fold paper
Tortilla : fold
Crepe : fold
Taco : fold
Umbrella : fold
Folding bike : fold
Fold-up chair : fold
Laptop : fold
Flip phone : fold
Ironing board : fold
Fortune cookie : fold
Bandage : peel
Sticker : peel
Nail polish : peel
Paint : peel
Sunburn : peel
Wallpaper : peel
Label : peel adhesive
Screen protector : peel adhesive
Toaster : gift
Blender : gift
Stand mixer : gift
Cookware set | pots and pans : gift
Knife set | knife block : gift
China | dinnerware | dishes : gift
Silverware | cutlery | flatware : gift
Wine glasses : gift
Towels : gift
Bedding | bed sheets : gift
Picture frame : gift
Money | cash gift | check : gift
Gift card : gift
Vase : gift
Candles : gift
Coffee maker : gift
Crystal | crystal glasses : gift
Blanket : gift
Clothes | clothing : donate
Shoes : donate
Books : donate
Toys : donate
Canned food | canned goods | food : donate
Blood : donate
Money : donate
Coats | winter coats : donate
Blankets : donate
Furniture : donate
School supplies : donate
Car : donate rent
Bicycle : donate rent
Hair : donate
Organs : donate
Time : donate
Apartment | flat : rent
House : rent
Tuxedo : rent
Wedding dress : rent
Costume : rent
Skis : rent
Bowling shoes : rent
Boat : rent
Kayak : rent
Moving truck | u-haul : rent
Scooter : rent
Party tent : rent
Bounce house : rent
Movie | dvd : rent
Storage unit : rent
Locker : rent
Ice skates : rent
Office space : rent
Hotel room : rent
Postcard | postcards : souvenir
Keychain : souvenir
T-shirt : souvenir
Mug : souvenir
Shot glass : souvenir
Fridge magnet : souvenir
Snow globe : souvenir
Seashells : souvenir
Coins : souvenir
Stamps : souvenir
Spoon | souvenir spoon : souvenir
Hat : souvenir
Ticket stubs | ticket stub : souvenir
Rocks | stones | pebbles : souvenir
Figurine | figurines : souvenir
Sand : souvenir
Bottle of sand : souvenir
Mini eiffel tower : souvenir
Pressed penny : souvenir
Patch | patches : souvenir
Pin | pins | enamel pin : souvenir
Map : souvenir
Photos : souvenir
Wine : souvenir
Chocolate : souvenir
Postcard : paper

# Things replaced when they run out
Printer ink | ink cartridge | toner : refill
Coffee pods | k-cups | coffee capsules : refill
Shampoo : refill
Toothpaste : refill
Razor blades : refill
Air filter : refill
Water filter : refill
Light bulb : refill
Batteries : refill
Propane : refill
Gas : refill
Milk : refill
Contact lens solution : refill
Vacuum bags : refill
Lint :
Prescription | medication | medicine : refill
Phone plan | data :
Smoke detector batteries : refill

# Hand-washed
Dishes : handwash
Knives : handwash
Wine glasses : handwash
Cast iron pan | cast iron skillet : handwash
Pots and pans : handwash
Delicates | lingerie | underwear : handwash
Wool sweater : handwash
Silk : handwash
Baby bottles : handwash
Hands : handwash
Car : handwash
Dog | pet : handwash
Hair : handwash
Face : handwash
Lunch box : handwash
Water bottle : handwash
Cutting board : handwash
Wooden spoon : handwash
Fine china : handwash
Paintbrushes : handwash

# Closet organisers, furniture protectors
Shoe organizer | over-the-door shoe organizer : closet
Shelf divider | shelf dividers : closet
Garment bag : closet zipper
Hooks | hook : closet wall
Drawer dividers | drawer organizer : closet
Belt hanger : closet
Tie rack : closet
Under-bed storage : closet
Cedar blocks | mothballs : closet
Baskets | storage baskets : closet
Hanging organizer | hanging shelves : closet
Coasters | coaster : furnprotect
Furniture covers | furniture cover | dust sheet : furnprotect
Slipcover | couch cover : furnprotect
Felt pads | furniture pads : furnprotect
Tablecloth : furnprotect
Placemats : furnprotect
Table runner :
Furniture polish : furnprotect
Corner guards | corner protectors : furnprotect
Plastic covers : furnprotect
Throw blanket : furnprotect
Rug : furnprotect
Moving blankets : furnprotect
Bubble wrap : furnprotect
Wood stain | varnish : furnprotect
Glass top : furnprotect

# Moving house
Boxes : moving
Packing tape : moving adhesive
Bubble wrap : moving
Moving truck : moving
Dolly | hand truck : moving wheels
Furniture : moving
Mattress : moving
Toolbox : moving
Cleaning supplies : moving
Toilet paper : moving
Light bulbs : moving
Snacks : moving
Pizza : moving
Keys : moving
Markers | sharpie : moving
Box cutter : moving
Houseplants : moving
Pets : moving
Clothes : moving
Kitchenware : moving
`,
);
