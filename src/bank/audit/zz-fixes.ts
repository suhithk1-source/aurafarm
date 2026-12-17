import type { Audit } from './index';

/*
 * Fixes from the QC pass (scripts/qc.ts against tests/probes): answers the blind probes found
 * missing, common misspellings that autocorrect cannot safely guess, and wrong answers that were
 * being accepted.
 */
export const AUDIT: Audit = {
  // Animals
  'ani-bird': { add: ['Pigeon | pidgeon | pidgin', 'Vulture | vulcher | vultcher'] },
  'ani-freshwater': {
    add: ['Beaver | beever | beavor'],
    reject: ['Cockroach — a land insect'],
    same: [['Crayfish', 'Crawdad']],
  },
  'ani-farm': { add: ['Sheep | merino | merino sheep | ewe | ram | lamb'] },
  'ani-pet': { add: ['Cat | siamese cat | persian cat | siamese | persian | tabby | kitten | kitty', 'Budgie | budgy | budgerigar | budgey'] },
  'ani-desert': { add: ['Sand viper | sand vipers', 'Coyote | kyote | coyotee'] },
  'ani-shell': { add: ['Snail | water snail | snale | sea snail | garden snail'] },
  'ani-burrow': { add: ['Gopher | gofer | goffer', 'Mole skink', 'Grub | beetle grub | grubs'] },
  'ani-stripes': { add: ['Krait | banded krait', 'Tabby cat | tabby', 'Tiger | tyger', 'Bumblebee | bumblebe | bumble bee'] },
  'ani-spots': { add: ['Boxfish | yellow boxfish | spotted boxfish'] },
  'ani-venom': { add: ['Snake | snakes | venomous snake', 'Cobra | kobra | king cobra'] },
  'ani-metamorph': { add: ['Caecilian'] },
  'ani-webbed': { add: ['Beaver | beever | beavor', 'Duck | duk'] },
  'wd-animal-4': { add: ['Toad | tode', 'Ibex | ibix'] },
  'wd-animal-5': { add: ['Whale | whail'] },
  'wd-animal-e': { add: ['Tortoise | tortise | tortoice', 'Beetle | beatle | beetel'] },

  // Food
  'food-bread': {
    add: ['Multigrain bread | multigrain', 'Whole wheat bread | whole wheat | wholewheat | wholemeal | wholemeal bread | brown bread', 'Baguette | bagett | baguett | bagette', 'Naan | nan | nan bread'],
    same: [['Lavash', 'Lavash bread']],
  },
  'food-pasta': {
    add: ['Farfalle | bow tie | bow ties | bowtie | bowties | bow tie pasta', 'Conchiglie | shells | shell pasta | pasta shells | seashell pasta', 'Elbow macaroni | elbow noodles | elbows | elbow pasta'],
    reject: ['Mac and cheese | macaroni cheese | macaroni and cheese — a dish, not a type of pasta'],
    same: [['Orzo', 'Risoni']],
  },
  'food-dessert': { add: ['Custard tart | egg tart | pastel de nata', 'Soufflé | souffle | chocolate souffle | chocolate soufflé', 'Parfait', 'Blondie | blondies', 'Pudim | pudim de leite'] },
  'food-topping': { add: ['Cheese | extra cheese'] },
  'food-hot-drink': { add: ['Sahlab | salep', 'Lemon and ginger tea | lemon ginger tea | ginger and lemon tea', 'Breakfast tea | english breakfast tea | english breakfast', 'Cappuccino | capachino | cappucino | capuccino', 'Tea | hot tea'] },
  'food-hoticed': {
    add: ['Mocha | cafe mocha | caffe mocha | mocha latte', 'Americano | iced americano | caffe americano', 'Latte | oat latte | oat milk latte | caffe latte', 'Matcha | macha | matcha latte', 'Hot chocolate | chocolate | iced chocolate | cocoa'],
    reject: ['Lemonade — served cold'],
  },
  'food-frozen-dessert': { add: ['Tortoni | biscuit tortoni', 'Sundae | ice cream sundae', 'Sorbet | sorbay | mango sorbet | lemon sorbet | raspberry sorbet'] },
  'food-green': { add: ['Granny Smith apple | granny smith | green apple | granny smith apples', 'Sugar snap pea | sugar snap peas | snap peas | snap pea', 'Serrano pepper | serrano', 'Green tea leaves | tea leaves', 'Spring onion | spring onions | scallion | scallions | green onion | green onions'] },
  'food-red': { add: ['Cayenne pepper | cayenne', 'Tomato | cherry tomato | cherry tomatoes', 'Barberry | barberries', 'Chili'],
    same: [['Red chili', 'Chili', 'Chili pepper']],
    unalias: ['chili con carne'],
  },
  'food-yellow': { add: ['Mirabelle plum | mirabelle'] },
  'food-underground': {
    add: ['Chinese artichoke | crosne | crosnes', 'Water yam | purple yam | ube'],
    reject: ['Kohlrabi — the bulb grows above the ground'],
    same: [['Ginger', 'Ginger root'], ['Turmeric', 'Turmeric root'], ['Wasabi', 'Wasabi root'], ['Horseradish', 'Horseradish root'], ['Lotus root', 'Lotus'], ['Daikon', 'Mooli']],
  },
  'food-shell': { add: ['Sea snail | sea snails | whelk | periwinkle'] },
  'food-fruit': { same: [['Mandarin', 'Mandarin oranges']] },
  'wd-fruit-p': { add: ['Spanish plum | jocote', 'Apple | appel'] },

  // Places
  'geo-atlantic': { add: ['Colombia | columbia', 'Nigeria | nigera | nigeira'] },
  'geo-flag-green': { add: ['Nigeria | nigera | nigeira'] },
  'geo-capital-b': { add: ['Berlin | berln | berlinn', 'Bern | berne'] },
  'geo-pacific': { add: ['Colombia | columbia'] },
  'geo-equator': { add: ['Colombia | columbia'] },
  'geo-med': { add: ['Libya | lybia | libia'] },
  'geo-africa': { add: ['Libya | lybia | libia'] },
  'wd-country-5': { add: ['Chile | chili', 'Libya | lybia'], reject: ['Zaire — now DR Congo', 'Swiss — use Switzerland', 'Czech — use Czechia'] },
  'wd-country-z': { reject: ['Zaire — now DR Congo'] },
  'wd-country-no-a': { reject: ['Bih — an abbreviation', 'Prc — an abbreviation', 'Nz — an abbreviation', 'Dprk — an abbreviation', 'Png — an abbreviation', 'Rok — an abbreviation', 'Eire — use the country name', 'Ceylon — now Sri Lanka', 'Swiss — use the country name', 'St kitts — use the country name', 'St vincent — use the country name', 'Us — an abbreviation', 'Holy see — use the country name'] },

  // Vehicles, machines, science
  'tech-nowheels': { add: ['Outrigger canoe | outrigger'] },
  'obj-vehicle': { add: ['Tram | trolley | trolly', 'Trolleybus | trolley bus', 'Camper | camper van | campervan | rv | motorhome'] },
  'tech-electricveh': {
    add: ['Tram | trolley | trolly', 'Electric car | lucid air | ford mustang mach-e | mustang mach-e | mach-e | hyundai ioniq 5 | ioniq 5 | ioniq', 'Tesla | tesler'],
    reject: ['Model T — the Ford Model T ran on petrol'],
  },
  'tech-cmachine': { add: ['Aerial lift | boom lift | cherry picker', 'Crawler | crawler crane | crawler tractor', 'Earthmover | earth mover | earth movers', 'Crane | crain'] },
  'sci-energy': { add: ['Tides | tidal | tidal energy | tidal power', 'Sunlight | sunlite | sun light'] },
  'sci-insulation': { add: ['Expanded polystyrene | eps | eps foam', 'Batting | cotton batting', 'Silicone rubber', 'Spray foam | spray foam insulation', 'Insulating tape | electrical tape | insulation tape', 'Polyethylene foam | pe foam'] },
  'sci-conductor': { add: ['Liquid metal', 'Copper alloy', 'Silver alloy', 'Steel | steel wire'] },

  // Lists
  'film-disney-animated': { add: ['Bambi | bambie'] },
  'film-pixar': { add: ['Ratatouille | ratatooey | ratatoullie | ratatooie'] },
  'sports-nfl-teams': { reject: ['Blue Jays — an MLB team'] },
  'sports-nba-teams': { add: ['New York Knicks | nicks'] },
  'sports-mlb-teams': { add: ['Seattle Mariners | ms | the ms'] },
  'history-us-presidents': { add: ['John F. Kennedy | kennedy | kenedy', 'Bill Clinton | clinton', 'Ronald Reagan | regan | ronald regan'] },
  'gaming-pokemon-gen1': { add: ['Geodude | geodood'] },
  'ent-char-royal': { add: ['Princess Leia | princess leah | leah'] },

  // Nature, music, people, words
  'nat-flower': { add: ['Orchid | orkid'] },
  'nat-weather': { add: ['Lightning | lightening', 'Drought | drout'] },
  'nat-fruit-trees': { reject: ['Oak — acorns are not eaten', 'Maple — makes syrup, not fruit or nuts'] },
  'mus-wind': { add: ['Oboe | obo'] },
  'mus-strings': { add: ['Ukulele | ukelele | ukalele'] },
  'ppl-body': { add: ['Tongue | tung'] },
  'wd-prof-ist': { reject: ['Tourist — not a profession'] },
  'wd-prof-d': { add: ['Dairyman | dairywoman', 'Doctor | docter', 'Dietitian | dietision | dietician'] },
  'wd-wear-s': { add: ['Sandals | sandles'] },

  // Sports and games
  'sp-net': {
    add: ['Sled hockey | sledge hockey | para ice hockey'],
    reject: ['Rugby — no net', 'Squash — no net', 'Racquetball — no net'],
  },
  'sp-ice': { add: ['Motorcycle ice racing | ice speedway'] },
  'sp-helmet': { add: ['Cycling | bicycling | biking', 'NASCAR | nascar racing | stock car racing'], reject: ['Soccer — helmets are not worn'] },
  'sp-team6': { add: ['Handball | team handball'] },
  'sp-water': { add: ['Scuba diving | scuba'] },
  'sp-target': { add: ['Carpet bowls', 'Darts | dart', 'Skeet shooting | skeet', 'Bocce | bocci | bocce ball'], reject: ['Long jump — no target'] },
  'sp-jump': { add: ['Gymnastics | gymnastic', 'Show jumping | equestrian show jumping', 'Trampolining | trampoline | trampolene jumping | trampoline jumping'] },
  'sp-race': { add: ['Karting | go-karting | go karting | go-kart racing', 'Boardercross | snowboard cross', 'NASCAR | nascar racing | stock car racing'] },
  'sp-weight': { add: ['Submission wrestling | grappling'] },
  'sp-stick': { add: ['Mini golf | crazy golf | minigolf | putt putt'] },
  'wd-sport-b': { add: ['Caber toss | caber tossing | tossing the caber'] },
  'game-dice': { reject: ['Candy Land — uses cards, not dice'] },
  'game-cards': { add: ['Pusoy dos | big two', 'Euchre | euker'] },

};
