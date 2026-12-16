import { lexicon } from '../lexicon';

/**
 * Foods and drinks. A tag records how the food is *ordinarily* eaten, sold or made.
 *
 * Tags
 *  kind:    fruit vegetable nut bread cheese pasta dessert candy drink sauce spice herb grain meat seafood
 *  colour:  red yellow green orange (the colour it is ordinarily eaten in)
 *  how:     hands(usually eaten with your hands) stick(usually served on a stick) chopsticks dip(usually dipped in a sauce)
 *           slices(usually sold sliced or by the slice) mold(shaped in a mold) grill(commonly grilled)
 *           fermented breakfast salad(common salad ingredient) sandwich(common sandwich filling or topping)
 *           topping(common pizza topping) canned(commonly sold in a can) frozendessert hoticed(drink served hot or iced)
 *           hotdrink underground(the eaten part grows underground) shell(has a hard shell or husk you crack)
 *           seeds(fruit with many seeds inside) skin(skin usually eaten) peel(peeled before eating) freezer(commonly
 *           stored frozen) sour spicy
 */
export const FOODS = lexicon(
  'foods',
  `
# Fruit
Apple : fruit red green hands skin seeds slices
Banana : fruit yellow hands peel freezer
Orange : fruit orange hands peel seeds
Mandarin | clementine | tangerine | satsuma : fruit orange hands peel seeds
Blood orange : fruit red peel seeds
Grapefruit : fruit peel seeds sour breakfast
Lemon : fruit yellow sour seeds peel
Lime : fruit green sour seeds
Strawberry : fruit red hands skin seeds salad freezer
Raspberry : fruit red seeds skin freezer
Blueberry : fruit skin freezer breakfast
Blackberry : fruit seeds skin
Cranberry : fruit red sour skin canned
Cherry : fruit red hands skin canned
Grape : fruit green hands skin seeds fermented salad
Watermelon : fruit red seeds hands slices
Cantaloupe | rockmelon : fruit orange seeds
Honeydew | honeydew melon : fruit green seeds
Melon : fruit seeds
Pineapple : fruit yellow peel topping canned grill
Mango : fruit yellow orange peel freezer
Papaya : fruit orange seeds peel
Kiwi | kiwifruit | kiwi fruit : fruit green seeds peel skin
Peach : fruit hands skin canned grill
Nectarine : fruit hands skin
Plum : fruit red hands skin
Apricot : fruit orange hands skin
Pear : fruit green hands skin seeds canned
Pomegranate : fruit red seeds
Fig : fruit skin seeds
Date : fruit
Coconut : fruit shell
Avocado : fruit green sandwich salad peel
Tomato : fruit vegetable red seeds skin salad sandwich slices canned topping grill
Passion fruit : fruit seeds
Dragon fruit | pitaya : fruit seeds peel
Guava : fruit seeds skin
Lychee : fruit peel shell
Persimmon : fruit orange skin
Star fruit | carambola : fruit yellow skin
Jackfruit : fruit seeds
Durian : fruit shell seeds
Cucumber : vegetable green seeds skin salad sandwich slices fermented
Pumpkin : vegetable orange seeds canned
Squash | butternut squash : vegetable orange seeds
Zucchini | courgette : vegetable green seeds skin grill
Eggplant | aubergine : vegetable seeds skin grill
Bell pepper | peppers | sweet pepper | capsicum : vegetable red green yellow seeds skin topping salad grill
Jalapeno | jalapeño : vegetable green spicy seeds topping
Chili pepper | chilli pepper | chile pepper | chilli : vegetable red spicy seeds
Okra : vegetable green seeds
Olive | olives : fruit green topping fermented canned salad
Raisin | raisins : fruit
Prune | prunes : fruit
Grapes :

# Vegetables
Carrot : vegetable orange underground peel salad hands
Potato : vegetable underground peel skin
Sweet potato | yam : vegetable orange underground peel
Onion : vegetable underground peel topping sandwich salad grill
Red onion : vegetable underground salad
Garlic : vegetable underground peel
Ginger : underground peel spice
Turnip : vegetable underground
Radish : vegetable red underground salad
Beet | beetroot : vegetable red underground canned salad
Parsnip : vegetable underground
Rutabaga | swede : vegetable underground
Yuca | cassava | manioc : vegetable underground peel
Taro : vegetable underground
Celery root | celeriac : vegetable underground
Horseradish : underground
Turmeric : underground spice
Jicama : vegetable underground
Shallot : vegetable underground
Leek : vegetable green
Peanut | peanuts : nut underground shell
Water chestnut | water chestnuts : underground canned
Truffle | truffles : underground
Lettuce : vegetable green salad sandwich
Spinach : vegetable green salad
Kale : vegetable green salad
Cabbage : vegetable green fermented salad
Broccoli : vegetable green
Cauliflower : vegetable
Brussels sprouts | brussel sprouts : vegetable green
Asparagus : vegetable green grill
Green beans | string beans : vegetable green canned
Peas | pea | green peas : vegetable green canned freezer
Corn | sweetcorn | corn on the cob : vegetable yellow canned grill hands topping freezer
Mushroom | mushrooms : vegetable topping grill canned
Arugula | rocket : vegetable green salad
Celery : vegetable green salad hands dip
Artichoke : vegetable green canned topping
Bok choy | pak choi : vegetable green
Sprouts | bean sprouts : vegetable salad sandwich
Edamame : vegetable green
Chickpeas | garbanzo beans : canned salad
Beans | baked beans | kidney beans | black beans : canned
Lentils :
Seaweed | nori : chopsticks green

# Nuts and seeds
Walnut | walnuts : nut shell
Pecan | pecans : nut shell
Almond | almonds : nut shell
Hazelnut | hazelnuts | filbert : nut shell
Cashew | cashews : nut
Pistachio | pistachios : nut shell green
Macadamia | macadamia nut : nut shell
Brazil nut | brazil nuts : nut shell
Chestnut | chestnuts : nut shell grill
Acorn : nut shell
Sunflower seeds : shell
Pumpkin seeds : shell
Egg | eggs : shell breakfast sandwich
Lobster : seafood shell grill
Crab : seafood shell
Shrimp | prawn | prawns : seafood shell grill topping dip
Clam | clams : seafood shell canned
Mussel | mussels : seafood shell
Oyster | oysters : seafood shell
Scallop | scallops : seafood shell grill
Crawfish | crayfish : seafood shell

# Meat and fish
Bacon : meat breakfast sandwich topping
Sausage | sausages : meat breakfast grill topping sandwich
Ham : meat slices sandwich topping canned
Pepperoni : meat topping slices
Salami : meat slices sandwich topping fermented
Prosciutto : meat slices sandwich topping
Turkey | sliced turkey : meat slices sandwich
Roast beef : meat slices sandwich
Chicken : meat grill sandwich topping
Steak : meat grill
Burger | hamburger : meat grill hands sandwich
Hot dog : meat grill hands
Ribs | spare ribs : meat grill hands
Pork chop : meat grill
Lamb chop : meat grill
Kebab | kabob | shish kebab : meat grill stick
Chicken wings | buffalo wings | wings : meat hands dip grill
Chicken nuggets | nuggets : hands dip
Chicken tenders | chicken strips | chicken fingers : hands dip
Meatballs | meatball : meat sandwich
Anchovies | anchovy : seafood topping canned
Tuna : seafood canned sandwich salad chopsticks
Salmon : seafood grill chopsticks
Sardines : seafood canned
Spam : meat canned
Corned beef : meat canned slices
Fish sticks | fish fingers : freezer dip hands
Fish : seafood grill
Calamari | squid : seafood dip
Sushi : seafood chopsticks dip hands
Sashimi : seafood chopsticks dip
Jerky | beef jerky : meat hands
Pastrami : meat slices sandwich

# Asian dishes
Ramen : chopsticks
Udon : chopsticks
Soba : chopsticks
Noodles : chopsticks
Lo mein : chopsticks
Chow mein : chopsticks
Pad thai : chopsticks
Dumplings | dumpling : chopsticks dip
Gyoza | potstickers | pot stickers : chopsticks dip
Dim sum : chopsticks
Bao | bao bun | steamed bun : chopsticks hands
Spring rolls | spring roll : chopsticks dip hands
Egg rolls | egg roll : hands dip
Fried rice : chopsticks
Rice : chopsticks grain
Tempura : chopsticks dip
Teriyaki chicken : chopsticks grill
Yakitori : stick grill
Satay | sate : stick grill dip
Tofu : chopsticks
Kimchi : fermented chopsticks spicy
Miso : fermented
Natto : fermented chopsticks
Soy sauce : fermented sauce
Bibimbap : chopsticks
Bulgogi : grill chopsticks
Mapo tofu : chopsticks spicy
Kung pao chicken : chopsticks spicy
Orange chicken : chopsticks
General tso's chicken | general tso chicken : chopsticks
Peking duck : chopsticks
Hot pot : chopsticks
Pho : chopsticks
Onigiri | rice ball : hands
Edamame : hands

# Breads and baked
Bread | loaf : bread slices sandwich breakfast
Toast : bread breakfast
Bagel : bread breakfast sandwich
Croissant : bread breakfast hands
Baguette : bread sandwich
Sourdough : bread fermented slices
Rye bread : bread slices
Pumpernickel : bread
Brioche : bread
Ciabatta : bread sandwich
Focaccia : bread
Pita | pita bread : bread dip sandwich
Naan | naan bread : bread dip
Tortilla : bread
Flatbread : bread
Chapati | roti : bread
Paratha : bread
Lavash : bread
Matzo | matzah : bread
Challah : bread
English muffin : bread breakfast
Muffin : breakfast dessert hands
Biscuit : bread breakfast
Scone : breakfast hands
Cornbread : bread
Soda bread : bread
Pretzel : bread hands dip
Breadsticks | bread sticks | grissini : bread hands dip
Garlic bread : bread
Hamburger bun | bun : bread
Hot dog bun : bread
Dinner roll | bread roll | roll : bread
Crumpet : bread breakfast
Arepa : bread
Injera : bread fermented
Bao : bread
Pancake | pancakes : breakfast mold
Waffle | waffles : breakfast mold freezer
French toast : breakfast
Crepe | crepes : breakfast dessert
Donut | doughnut : breakfast dessert hands
Cinnamon roll : breakfast dessert
Danish | danish pastry : breakfast
Cereal | breakfast cereal : breakfast
Oatmeal | porridge | oats : breakfast grain
Granola : breakfast
Yogurt | yoghurt : breakfast fermented
Hash browns : breakfast freezer
Omelette | omelet : breakfast
Scrambled eggs : breakfast
Eggs benedict : breakfast
Breakfast burrito : breakfast hands
Grits : breakfast
Toaster pastry | pop-tarts | pop tart : breakfast

# Dairy and cheese
Cheese : cheese topping sandwich slices melts
Cheddar : cheese slices sandwich
Mozzarella : cheese topping
Parmesan | parmigiano : cheese topping
Swiss cheese | swiss : cheese slices sandwich
Provolone : cheese slices sandwich
American cheese : cheese slices sandwich
Brie : cheese
Camembert : cheese
Gouda : cheese
Feta : cheese salad topping
Blue cheese : cheese fermented dip
Goat cheese : cheese salad
Ricotta : cheese
Cream cheese : cheese breakfast
Butter : breakfast sandwich
Milk : drink breakfast
Kefir : fermented drink
Sour cream : dip

# Snacks, hand-held and dipped
Pizza : hands slices
Taco | tacos : hands
Burrito : hands
Quesadilla : hands dip
Nachos : hands dip
Tortilla chips : hands dip
Chips | potato chips | crisps : hands dip
French fries | fries | hot chips : hands dip freezer
Onion rings : hands dip
Mozzarella sticks : hands dip
Popcorn : hands
Pretzels : hands
Crackers : hands dip
Cookie | cookies : dessert hands
Brownie | brownies : dessert hands
Cupcake : dessert hands mold
Sandwich : hands
Wrap : hands
Hot pocket : freezer
Corn dog : stick hands dip
Candy apple | caramel apple | toffee apple : stick
Lollipop | lolly : stick candy
Cotton candy : candy
Cake pop | cake pops : stick dessert
Popsicle | ice pop | ice lolly : stick frozendessert freezer mold
Fudgsicle : stick frozendessert
Ice cream bar | magnum : stick frozendessert
Marshmallow | marshmallows : stick candy
Shish kebab : stick
Chocolate-covered banana | frozen banana : stick frozendessert
Fruit kebab | fruit skewer : stick
Elote | mexican street corn : stick grill
Dango : stick
Tanghulu : stick
Pickle | pickles : fermented sandwich canned
Sauerkraut : fermented canned
Vinegar : fermented
Wine : fermented drink
Beer : fermented drink canned
Kombucha : fermented drink
Tempeh : fermented
Salsa : sauce dip canned
Guacamole : dip
Hummus : dip
Spinach dip : dip
Queso | cheese dip : dip
Ranch | ranch dressing : dip sauce
Ketchup | catsup | tomato sauce : sauce sandwich dip
Mustard : sauce sandwich
Mayonnaise | mayo : sauce sandwich
Barbecue sauce | bbq sauce : sauce dip
Hot sauce : sauce spicy
Pesto : sauce
Fondue : dip
Chocolate fondue : dip
Tzatziki : dip

# Sandwich additions
Lettuce : sandwich
Tomato : sandwich
Onions : sandwich
Pickle : sandwich
Jam | jelly | preserves : sandwich breakfast mold
Peanut butter : sandwich
Nutella : sandwich
Honey : breakfast
Egg salad : sandwich
Chicken salad : sandwich
Tuna salad : sandwich
Coleslaw : sandwich salad
Sprouts : sandwich
Pepperoncini : sandwich topping

# Pizza toppings
Pineapple : topping
Spinach : topping
Basil : topping herb
Sun-dried tomatoes | sundried tomatoes : topping
Ground beef : topping
Bbq chicken : topping
Hot honey : topping
Arugula : topping
Ricotta : topping
Egg : topping
Tuna : topping
Garlic : topping

# Desserts
Ice cream : dessert frozendessert freezer
Gelato : dessert frozendessert freezer
Sorbet : dessert frozendessert freezer
Sherbet : dessert frozendessert freezer
Frozen yogurt | froyo : dessert frozendessert freezer
Ice cream sandwich : dessert frozendessert freezer hands
Ice cream cake : dessert frozendessert freezer
Ice cream cone : dessert frozendessert hands
Sundae : dessert frozendessert
Banana split : dessert frozendessert
Milkshake | shake : dessert frozendessert drink
Slushie | slush | slurpee : frozendessert drink
Snow cone | sno-cone | shaved ice : dessert frozendessert
Granita : dessert frozendessert
Semifreddo : dessert frozendessert
Mochi ice cream | mochi : dessert frozendessert
Kulfi : dessert frozendessert stick mold
Spumoni : dessert frozendessert
Baked alaska : dessert frozendessert
Frozen custard : dessert frozendessert
Italian ice | water ice : dessert frozendessert
Push pop : frozendessert
Choc ice : frozendessert
Cake : dessert mold
Cheesecake : dessert mold
Pie | apple pie : dessert mold
Tart : dessert mold
Jello | jell-o | gelatin dessert : dessert mold
Pudding : dessert
Custard : dessert
Flan | creme caramel : dessert mold
Panna cotta : dessert mold
Mousse : dessert
Tiramisu : dessert
Bundt cake : dessert mold
Madeleine | madeleines : dessert mold
Chocolate bar | candy bar : candy mold
Chocolate truffle : candy mold
Gummy bears | gummies : candy mold
Candy cane : candy
Fudge : candy
Toffee : candy
Caramel : candy
Jelly beans : candy
Butter : mold
Rice krispie treat : dessert
Pound cake : slices dessert
Lasagna : pasta slices
Meatloaf : slices
Sushi roll : slices
Pizza : slices
Cake : slices
Pie : slices
Quiche : slices
Watermelon : slices
Bread : slices
Cheese : slices
Deli meat | cold cuts | lunch meat : slices sandwich
Bacon : slices
Ice cream bar : mold
Tamale | tamales : hands

# Salad
Croutons : salad
Carrots : salad
Bacon bits : salad
Hard-boiled egg | boiled egg : salad breakfast
Corn : salad
Walnuts : salad
Cranberries : salad
Parmesan : salad
Mozzarella : salad
Quinoa : salad grain
Beans : salad
Grilled chicken : salad
Tuna : salad
Dressing | salad dressing : salad sauce
Mandarin oranges : salad canned
Beets : salad
Pasta : pasta salad
Spaghetti : pasta
Penne : pasta
Fusilli | rotini : pasta
Macaroni : pasta
Lasagna : pasta
Ravioli : pasta canned
Tortellini : pasta
Linguine : pasta
Fettuccine : pasta
Rigatoni : pasta
Farfalle | bow tie pasta | bowtie pasta : pasta
Orzo : pasta
Gnocchi : pasta
Angel hair | capellini : pasta
Tagliatelle : pasta
Pappardelle : pasta
Ziti : pasta
Orecchiette : pasta
Cannelloni : pasta
Conchiglie | shells | pasta shells : pasta
Bucatini : pasta
Vermicelli : pasta
Rotelle | wagon wheels : pasta
Ditalini : pasta

# Canned and frozen
Soup | canned soup | chicken noodle soup | tomato soup : canned
Chili | chili con carne : canned
Peaches : canned
Fruit cocktail : canned
Pineapple chunks : canned
Coconut milk : canned
Condensed milk | evaporated milk : canned
Tomato paste : canned
Spaghetti sauce : canned
Cat food | dog food | pet food : canned
Soda | pop | soft drink : canned drink
Sparkling water : canned drink
Energy drink : canned drink
Frozen pizza : freezer
Frozen vegetables | frozen peas : freezer
Ice : freezer
Frozen dinner | tv dinner : freezer
Frozen fruit | frozen berries : freezer
Chicken breasts : freezer
Ground beef : freezer
Ice cream : freezer
Ice pops : freezer
Frozen fries : freezer
Pie crust : freezer
Breast milk : freezer
Bread : freezer
Leftovers : freezer
Dumplings : freezer
Frozen waffles : freezer

# Drinks
Coffee : drink hoticed hotdrink
Tea : drink hoticed hotdrink
Green tea : drink hoticed hotdrink
Black tea : drink hoticed hotdrink
Chai | chai tea | masala chai : drink hoticed hotdrink
Matcha | matcha latte : drink hoticed hotdrink
Latte : drink hoticed hotdrink
Cappuccino : drink hotdrink
Espresso : drink hotdrink
Americano : drink hoticed hotdrink
Mocha : drink hoticed hotdrink
Macchiato : drink hoticed hotdrink
Cold brew : drink
Hot chocolate | hot cocoa | cocoa : drink hotdrink
Chocolate milk : drink hoticed
Herbal tea | chamomile tea | peppermint tea : drink hotdrink
Apple cider | cider : drink hoticed hotdrink
Mulled wine : drink hotdrink
Golden milk | turmeric latte : drink hoticed hotdrink
Yerba mate | mate : drink hoticed hotdrink
Rooibos : drink hoticed hotdrink
Earl grey : drink hoticed hotdrink
Sweet tea : drink
Lemonade : drink sour
Orange juice | oj : drink breakfast orange
Apple juice : drink
Water : drink
Smoothie : drink
Bubble tea | boba | boba tea : drink
Hot toddy : drink hotdrink
Eggnog : drink
Broth | bone broth : hotdrink
Horchata : drink

# Spices, herbs and condiments
Salt : spice
Pepper | black pepper : spice
Cinnamon : spice
Paprika : spice red
Cumin : spice
Oregano : herb topping
Rosemary : herb
Thyme : herb
Mint : herb
Parsley : herb
Cilantro | coriander : herb
Dill : herb
Sage : herb
Nutmeg : spice
Saffron : spice
Vanilla : spice
Curry : spicy
Wasabi : spicy chopsticks
Sriracha : spicy sauce
Red pepper flakes | chili flakes : topping spicy
`,
);
