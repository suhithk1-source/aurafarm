import { lexicon } from '../lexicon';

/**
 * Animals, by common name. A tag means the trait is typical of the animal as commonly
 * understood (most species of a group named here), not of one odd species.
 * Aliases are other genuine common names; spelling questions judge the name the player typed.
 *
 * Tags
 *  group:  mammal bird reptile amphibian fish insect bug(insects, spiders and other creepy-crawlies) sea(lives in the sea)
 *          freshwater farm pet africa australia arctic desert
 *  traits: eggs shell longneck burrow(lives mostly underground) stripes spots nest glide venom metamorph(goes through
 *          metamorphosis) group(lives in groups) webbed colorchange horns(horns or antlers) climbs migrate hops
 *          nocturnal flies
 */
export const ANIMALS = lexicon(
  'animals',
  `
# Mammals
Dog | puppy : mammal pet group
Cat | kitten : mammal pet climbs nocturnal
Horse | pony : mammal farm pet group
Cow | cattle | bull : mammal farm horns group
Pig | hog : mammal farm pet
Sheep | lamb | ram : mammal farm group horns
Goat : mammal farm horns climbs pet
Donkey | burro : mammal farm
Mule : mammal farm
Llama : mammal farm longneck group
Alpaca : mammal farm longneck group
Camel : mammal desert longneck group
Rabbit | bunny : mammal pet burrow hops farm
Hamster : mammal pet burrow nocturnal
Guinea pig : mammal pet
Gerbil : mammal pet burrow desert
Mouse : mammal pet nocturnal climbs
Rat : mammal pet nocturnal
Ferret : mammal pet
Chinchilla : mammal pet nocturnal
Hedgehog : mammal pet nocturnal
Lion : mammal africa group
Tiger : mammal stripes
Leopard : mammal africa spots climbs nocturnal
Cheetah : mammal africa spots
Jaguar : mammal spots climbs
Snow leopard : mammal spots
Lynx : mammal
Bobcat : mammal
Cougar | mountain lion | puma : mammal climbs
Ocelot : mammal spots climbs nocturnal
Serval : mammal africa spots
Hyena : mammal africa spots group nocturnal
Wolf : mammal group nocturnal
Fox : mammal burrow nocturnal
Arctic fox : mammal arctic colorchange burrow
Fennec fox : mammal desert burrow nocturnal africa
Coyote : mammal desert group nocturnal
Jackal : mammal africa
Bear | brown bear | grizzly bear | grizzly : mammal climbs
Black bear : mammal climbs
Polar bear : mammal arctic
Panda | giant panda : mammal climbs
Red panda : mammal climbs
Koala : mammal australia climbs nocturnal
Kangaroo : mammal australia hops group
Wallaby : mammal australia hops
Wombat : mammal australia burrow nocturnal
Platypus : mammal australia eggs webbed freshwater burrow venom
Echidna : mammal australia eggs burrow
Tasmanian devil : mammal australia nocturnal
Quokka : mammal australia
Dingo : mammal australia group
Elephant : mammal africa group
Giraffe : mammal africa longneck spots group
Zebra : mammal africa stripes group migrate
Okapi : mammal africa stripes
Rhinoceros | rhino : mammal africa horns
Hippopotamus | hippo : mammal africa freshwater group
Gorilla : mammal africa group
Chimpanzee | chimp : mammal africa group climbs
Orangutan : mammal climbs
Monkey : mammal group climbs
Baboon : mammal africa group
Lemur : mammal climbs group
Sloth : mammal climbs
Meerkat : mammal africa desert burrow group
Warthog : mammal africa burrow
Gazelle : mammal africa horns group migrate
Antelope : mammal africa horns group
Impala : mammal africa horns group
Wildebeest | gnu : mammal africa horns group migrate
Buffalo | water buffalo : mammal horns group
Bison : mammal horns group
Yak : mammal horns
Ox : mammal horns farm
Deer : mammal horns group
Moose : mammal horns freshwater
Elk | wapiti : mammal horns group migrate
Reindeer | caribou : mammal horns arctic group migrate
Ibex : mammal horns climbs
Mountain goat : mammal horns climbs
Bighorn sheep : mammal horns
Oryx : mammal horns desert africa
Addax : mammal horns desert
Squirrel : mammal climbs
Flying squirrel : mammal climbs glide nocturnal
Chipmunk : mammal burrow
Prairie dog : mammal burrow group
Groundhog | woodchuck : mammal burrow
Gopher : mammal burrow
Mole : mammal burrow
Naked mole rat | mole rat : mammal burrow group
Badger : mammal burrow nocturnal
Armadillo : mammal burrow shell
Aardvark : mammal africa burrow nocturnal
Beaver : mammal freshwater webbed
Otter | river otter : mammal freshwater webbed group
Sea otter : mammal sea webbed
Raccoon : mammal nocturnal climbs
Skunk : mammal stripes nocturnal
Opossum | possum : mammal climbs nocturnal
Porcupine : mammal climbs nocturnal
Sugar glider : mammal glide climbs nocturnal australia pet
Colugo | flying lemur : mammal glide
Bat : mammal nocturnal group migrate flies
Weasel : mammal
Stoat | ermine : mammal colorchange
Mink : mammal freshwater
Wolverine : mammal
Mongoose : mammal
Tapir : mammal freshwater
Anteater : mammal
Pangolin : mammal
Capybara : mammal freshwater group webbed
Manatee : mammal freshwater
Walrus : mammal arctic group sea
Seal : mammal sea arctic group
Sea lion : mammal sea group
Whale : mammal sea migrate group
Blue whale : mammal sea migrate
Humpback whale : mammal sea migrate
Killer whale | orca : mammal sea group
Dolphin : mammal sea group
Porpoise : mammal sea
Narwhal : mammal sea arctic
Beluga | beluga whale : mammal sea arctic group
Arctic hare | snowshoe hare : mammal arctic colorchange hops
Hare : mammal hops
Kangaroo rat : mammal desert hops burrow
Jerboa : mammal desert hops burrow
Lemming : mammal arctic burrow
Musk ox : mammal arctic horns group
Human : mammal

# Birds
Chicken | hen | rooster : bird farm eggs nest
Duck : bird farm eggs webbed freshwater nest migrate
Goose : bird farm eggs webbed migrate nest group
Turkey : bird farm eggs nest
Swan : bird eggs webbed freshwater nest
Eagle : bird eggs nest flies
Bald eagle : bird eggs nest
Hawk : bird eggs nest
Falcon : bird eggs
Owl : bird eggs nest nocturnal
Parrot : bird eggs pet nest climbs
Parakeet | budgie | budgerigar : bird eggs pet nest
Cockatoo : bird eggs australia pet
Canary : bird eggs pet nest
Pigeon | dove : bird eggs nest group
Crow : bird eggs nest group
Raven : bird eggs nest
Robin : bird eggs nest migrate
Sparrow : bird eggs nest
Blue jay : bird eggs nest
Cardinal : bird eggs nest
Hummingbird : bird eggs nest migrate
Woodpecker : bird eggs nest climbs
Flamingo : bird eggs nest group longneck webbed
Pelican : bird eggs webbed group
Penguin : bird eggs group webbed sea arctic
Ostrich : bird eggs africa longneck group
Emu : bird eggs australia longneck
Kiwi : bird eggs nocturnal burrow
Peacock | peafowl : bird eggs
Seagull | gull : bird eggs webbed sea
Puffin : bird eggs webbed sea burrow
Heron : bird eggs longneck freshwater nest
Crane : bird eggs longneck migrate
Stork : bird eggs longneck migrate nest
Swallow : bird eggs nest migrate
Goldfinch : bird eggs
Kingfisher : bird eggs freshwater burrow
Vulture : bird eggs
Condor : bird eggs
Toucan : bird eggs
Albatross : bird eggs sea webbed migrate
Arctic tern | tern : bird eggs migrate sea
Roadrunner : bird eggs desert
Quail : bird eggs farm
Pheasant : bird eggs
Magpie : bird eggs nest
Kookaburra : bird eggs australia
Weaver bird | weaverbird : bird eggs nest africa
Starling : bird eggs group migrate
Bluebird : bird eggs nest
Loon : bird eggs freshwater webbed

# Reptiles and amphibians
Snake : reptile eggs
Rattlesnake : reptile venom desert
Cobra : reptile venom eggs
Python : reptile eggs pet
Boa constrictor | boa : reptile
Viper : reptile venom
Black mamba | mamba : reptile venom africa
Anaconda : reptile freshwater
Sea snake : reptile venom sea
Lizard : reptile eggs
Gecko : reptile eggs climbs pet nocturnal
Iguana : reptile eggs pet climbs
Chameleon : reptile eggs climbs colorchange
Komodo dragon : reptile eggs venom
Gila monster : reptile venom desert
Bearded dragon : reptile eggs pet desert australia
Monitor lizard : reptile eggs
Thorny devil : reptile desert australia
Horned lizard | horned toad : reptile desert horns
Turtle : reptile eggs shell freshwater
Sea turtle : reptile eggs shell sea migrate
Tortoise : reptile eggs shell desert
Desert tortoise : reptile eggs shell desert burrow
Crocodile : reptile eggs freshwater
Alligator : reptile eggs freshwater nest
Frog : amphibian eggs metamorph webbed freshwater hops
Tree frog : amphibian eggs metamorph climbs
Poison dart frog : amphibian eggs
Toad : amphibian eggs metamorph hops
Salamander : amphibian eggs metamorph
Newt : amphibian eggs metamorph freshwater
Axolotl : amphibian freshwater pet

# Fish and sea life
Fish : fish eggs
Goldfish : fish eggs pet freshwater
Shark : fish sea
Great white shark : fish sea
Hammerhead shark : fish sea
Whale shark : fish sea spots
Stingray | ray : fish sea venom
Manta ray : fish sea
Salmon : fish eggs migrate freshwater sea
Trout : fish eggs freshwater
Bass : fish eggs freshwater
Catfish : fish eggs freshwater
Carp : fish eggs freshwater
Koi : fish eggs freshwater pet spots
Pike : fish freshwater
Perch : fish freshwater
Tilapia : fish freshwater
Piranha : fish freshwater group
Eel : fish
Electric eel : fish freshwater
Tuna : fish sea migrate group
Swordfish : fish sea
Clownfish : fish sea stripes
Angelfish : fish stripes
Betta | betta fish | siamese fighting fish : fish pet freshwater nest
Guppy : fish pet freshwater
Zebrafish : fish stripes freshwater
Lionfish : fish sea venom stripes
Pufferfish | blowfish : fish sea
Seahorse : fish sea
Cod : fish sea
Sardine : fish sea group
Herring : fish sea group
Anchovy : fish sea group
Octopus : sea colorchange
Squid : sea colorchange
Cuttlefish : sea colorchange
Jellyfish : sea venom
Starfish | sea star : sea
Sea urchin : sea
Coral : sea
Crab : sea shell
Hermit crab : sea shell pet
Lobster : sea shell
Shrimp : sea shell
Crayfish | crawfish : freshwater shell
Clam : sea shell
Oyster : sea shell
Mussel : sea shell freshwater
Scallop : sea shell
Snail : shell
Sea snail | conch : sea shell
Slug :
Nautilus : sea shell
Barnacle : sea shell
Sponge : sea
Flying fish : fish sea glide
Flounder : fish sea colorchange
Leafy sea dragon : fish sea

# Insects and bugs
Ant : insect bug group burrow eggs nest
Bee | honeybee | honey bee : insect bug group nest venom eggs flies
Bumblebee : insect bug nest venom flies
Wasp : insect bug nest venom eggs flies
Hornet : insect bug nest venom flies
Butterfly : insect bug metamorph migrate eggs flies
Monarch butterfly : insect bug metamorph migrate
Moth : insect bug metamorph nocturnal eggs flies
Caterpillar : insect bug
Beetle : insect bug metamorph eggs
Ladybug | ladybird : insect bug metamorph spots eggs flies
Dragonfly : insect bug metamorph eggs flies migrate
Grasshopper : insect bug hops metamorph eggs
Cricket : insect bug hops nocturnal eggs
Locust : insect bug group migrate hops
Fly | housefly : insect bug metamorph eggs flies
Mosquito : insect bug metamorph eggs flies
Termite : insect bug group nest burrow
Cockroach | roach : insect bug nocturnal eggs
Flea : insect bug metamorph hops
Firefly | lightning bug : insect bug metamorph nocturnal flies
Praying mantis | mantis : insect bug eggs
Stick insect | walking stick : insect bug
Cicada : insect bug burrow
Spider : bug eggs climbs venom
Tarantula : bug burrow venom
Black widow : bug venom
Scorpion : bug venom desert nocturnal
Centipede : bug venom
Millipede : bug
Earthworm | worm : burrow
Tick : bug
Mite : bug
`,
);
