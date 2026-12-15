import { category, fromPool, rows } from '../build';
import { COUNTRIES, NBA_TEAMS, NFL_TEAMS } from '../pools';

const WIKI = 'https://en.wikipedia.org/wiki/';

export const worldCupWinners = category({
  id: 'sports-world-cup-winners',
  domain: 'sports',
  prompt: "Name countries that have won the men's FIFA World Cup",
  criteria: "Winners of the men's FIFA World Cup, 1930–2022. West Germany counts as Germany.",
  ...fromPool(
    COUNTRIES,
    ['uruguay', 'italy', 'germany', 'brazil', 'england', 'argentina', 'france', 'spain'],
    { merge: { 'west-germany': 'germany' } },
  ),
  sources: [`${WIKI}List_of_FIFA_World_Cup_finals`],
  snapshot: '2025-06-01',
});

export const nbaMvps = category({
  id: 'sports-nba-mvp',
  domain: 'sports',
  prompt: 'Name NBA players who have won regular-season MVP',
  criteria: 'Winners of the NBA Most Valuable Player award, 1955–56 through 2024–25.',
  surnameAliases: true,
  answers: rows([
    ['Bob Pettit'], ['Bob Cousy'], ['Bill Russell'], ['Wilt Chamberlain', 'wilt'],
    ['Oscar Robertson', 'big o', 'the big o'], ['Wes Unseld'],
    ['Kareem Abdul-Jabbar', 'kareem', 'lew alcindor', 'kareem abdul jabbar'],
    ['Willis Reed'], ['Dave Cowens'], ['Bob McAdoo'], ['Bill Walton'], ['Moses Malone', 'moses'],
    ['Julius Erving', 'dr j', 'doctor j', 'dr. j'], ['Larry Bird'],
    ['Magic Johnson', 'magic', 'earvin johnson'], ['Michael Jordan', 'mj', 'jordan', 'air jordan'],
    ['Charles Barkley', 'sir charles'], ['Hakeem Olajuwon', 'hakeem', 'the dream', 'akeem olajuwon'],
    ['David Robinson', 'the admiral'], ['Karl Malone', 'the mailman', 'mailman'],
    ["Shaquille O'Neal", 'shaq', 'shaquille oneal', 'oneal'], ['Allen Iverson', 'iverson', 'the answer'],
    ['Tim Duncan'], ['Kevin Garnett', 'kg'], ['Steve Nash'], ['Dirk Nowitzki', 'dirk'],
    ['Kobe Bryant', 'kobe'], ['LeBron James', 'lebron', 'king james', 'bron'], ['Derrick Rose', 'd rose'],
    ['Kevin Durant', 'kd'], ['Stephen Curry', 'steph curry', 'steph'], ['Russell Westbrook', 'russ'],
    ['James Harden'], ['Giannis Antetokounmpo', 'giannis', 'greek freak'],
    ['Nikola Jokic', 'jokic', 'joker'], ['Joel Embiid', 'embiid'],
    ['Shai Gilgeous-Alexander', 'sga', 'shai', 'shai gilgeous alexander'],
  ]),
  decoys: rows([
    ['Scottie Pippen'], ['Patrick Ewing'], ['John Stockton'], ['Jerry West'], ['Elgin Baylor'],
    ['Kevin McHale'], ['Isiah Thomas'], ['Clyde Drexler'], ['Dwyane Wade', 'd wade'],
    ['Chris Paul', 'cp3'], ['Carmelo Anthony', 'melo'], ['Dwight Howard'], ['Tracy McGrady', 't mac'],
    ['Vince Carter'], ['Ray Allen'], ['Paul Pierce'], ['Pau Gasol'], ['Tony Parker'],
    ['Luka Doncic', 'luka'], ['Jayson Tatum'], ['Anthony Davis'], ['Kyrie Irving'], ['Paul George'],
    ['Kawhi Leonard', 'kawhi'], ['Damian Lillard', 'dame'], ['Jimmy Butler'], ['Dennis Rodman'],
    ['Reggie Miller'], ['Gary Payton'], ['Jason Kidd'], ['Yao Ming'], ['Grant Hill'],
    ['Penny Hardaway'], ['Kevin Love'], ['Blake Griffin'], ['Chris Webber'],
    ['Victor Wembanyama', 'wemby'], ['Anthony Edwards', 'ant'], ['Ja Morant'], ['Devin Booker'],
    ['Klay Thompson'], ['Draymond Green'], ['Seth Curry'], ['Bronny James'], ['Kevin Johnson'],
    ['Dennis Johnson'], ['John Havlicek'], ['George Mikan'], ['Pete Maravich', 'pistol pete'],
    ['Dominique Wilkins'], ['Tyson Chandler'], ['Rudy Gobert'], ['Zion Williamson'],
  ]),
  sources: [`${WIKI}NBA_Most_Valuable_Player_Award`],
  snapshot: '2025-06-01',
});

export const superBowlFranchises = category({
  id: 'sports-super-bowl-franchises',
  domain: 'sports',
  prompt: 'Name NFL teams that have won a Super Bowl',
  criteria:
    'Current NFL franchises with at least one Super Bowl title (I–LX). Titles won under a previous city or name count for the franchise.',
  ...fromPool(NFL_TEAMS, [
    'green-bay-packers', 'kansas-city-chiefs', 'new-york-jets', 'indianapolis-colts',
    'dallas-cowboys', 'miami-dolphins', 'pittsburgh-steelers', 'las-vegas-raiders',
    'san-francisco-49ers', 'washington-commanders', 'chicago-bears', 'new-york-giants',
    'denver-broncos', 'los-angeles-rams', 'baltimore-ravens', 'tampa-bay-buccaneers',
    'new-england-patriots', 'new-orleans-saints', 'seattle-seahawks', 'philadelphia-eagles',
  ]),
  sources: [`${WIKI}List_of_Super_Bowl_champions`],
  snapshot: '2026-02-15',
});

export const f1Champions = category({
  id: 'sports-f1-champions',
  domain: 'sports',
  prompt: "Name Formula 1 World Drivers' Champions",
  criteria: "Drivers who have won the Formula One World Drivers' Championship, 1950–2025.",
  surnameAliases: true,
  answers: rows([
    ['Giuseppe Farina', 'nino farina'], ['Juan Manuel Fangio'], ['Alberto Ascari'],
    ['Mike Hawthorn'], ['Jack Brabham'], ['Phil Hill'], ['Graham Hill'], ['Jim Clark'],
    ['John Surtees'], ['Denny Hulme'], ['Jackie Stewart'], ['Jochen Rindt'],
    ['Emerson Fittipaldi'], ['Niki Lauda'], ['James Hunt'], ['Mario Andretti'],
    ['Jody Scheckter'], ['Alan Jones'], ['Nelson Piquet'], ['Keke Rosberg'],
    ['Alain Prost'], ['Ayrton Senna'], ['Nigel Mansell'], ['Damon Hill'],
    ['Jacques Villeneuve'], ['Mika Hakkinen', 'mika haekkinen'],
    ['Michael Schumacher', 'schumi'], ['Fernando Alonso'], ['Kimi Raikkonen', 'kimi', 'kimi raeikkoenen'],
    ['Lewis Hamilton'], ['Jenson Button'], ['Sebastian Vettel'], ['Nico Rosberg'],
    ['Max Verstappen'], ['Lando Norris'],
  ]),
  decoys: rows([
    ['Charles Leclerc'], ['Oscar Piastri'], ['George Russell'], ['Carlos Sainz'],
    ['Sergio Perez', 'checo'], ['Valtteri Bottas'], ['Mark Webber'], ['Felipe Massa'],
    ['David Coulthard'], ['Rubens Barrichello'], ['Ralf Schumacher'], ['Mick Schumacher'],
    ['Gilles Villeneuve'], ['Daniel Ricciardo'], ['Nico Hulkenberg'], ['Stirling Moss'],
    ['Pierre Gasly'], ['Esteban Ocon'], ['Robert Kubica'], ['Juan Pablo Montoya'],
    ['Gerhard Berger'], ['Ronnie Peterson'], ['Jacky Ickx'], ['Yuki Tsunoda'],
    ['Andrea Kimi Antonelli'], ['Nelson Piquet Jr'], ['Jos Verstappen'], ['Lance Stroll'],
    ['Michael Andretti'], ['Riccardo Patrese'], ['Eddie Irvine'], ['Heinz-Harald Frentzen'],
  ]),
  sources: [`${WIKI}List_of_Formula_One_World_Drivers%27_Champions`],
  snapshot: '2025-12-08',
});

export const nbaChampionFranchises = category({
  id: 'sports-nba-champion-franchises',
  domain: 'sports',
  prompt: 'Name NBA franchises that have won a championship',
  criteria:
    'Current NBA franchises with at least one NBA (or BAA) title through the 2025 Finals. Titles won under a previous city or name count for the franchise.',
  ...fromPool(NBA_TEAMS, [
    'los-angeles-lakers', 'boston-celtics', 'golden-state-warriors', 'chicago-bulls',
    'san-antonio-spurs', 'philadelphia-76ers', 'detroit-pistons', 'miami-heat',
    'new-york-knicks', 'milwaukee-bucks', 'houston-rockets', 'cleveland-cavaliers',
    'dallas-mavericks', 'toronto-raptors', 'atlanta-hawks', 'portland-trail-blazers',
    'washington-wizards', 'oklahoma-city-thunder', 'sacramento-kings', 'denver-nuggets',
  ]),
  sources: [`${WIKI}List_of_NBA_champions`],
  snapshot: '2025-06-23',
});

export const wimbledonChampions = category({
  id: 'sports-wimbledon-men',
  domain: 'sports',
  prompt: "Name Wimbledon men's singles champions of the Open Era",
  criteria: "Men's singles champions at Wimbledon from 1968 through 2025.",
  surnameAliases: true,
  answers: rows([
    ['Rod Laver'], ['John Newcombe'], ['Stan Smith'], ['Jan Kodes'], ['Jimmy Connors'],
    ['Arthur Ashe'], ['Bjorn Borg'], ['John McEnroe', 'mcenroe'], ['Pat Cash'],
    ['Boris Becker'], ['Stefan Edberg'], ['Michael Stich'], ['Andre Agassi'],
    ['Pete Sampras'], ['Richard Krajicek'], ['Goran Ivanisevic'], ['Lleyton Hewitt'],
    ['Roger Federer'], ['Rafael Nadal', 'rafa', 'rafa nadal'], ['Novak Djokovic', 'nole', 'djoker'],
    ['Andy Murray'], ['Carlos Alcaraz'], ['Jannik Sinner'],
  ]),
  decoys: rows([
    ['Ivan Lendl'], ['Ken Rosewall'], ['Guillermo Vilas'], ['Mats Wilander'], ['Jim Courier'],
    ['Marat Safin'], ['Andy Roddick'], ['Juan Martin del Potro'], ['Stan Wawrinka'],
    ['Dominic Thiem'], ['Daniil Medvedev'], ['Alexander Zverev'], ['Serena Williams'],
    ['Venus Williams'], ['Steffi Graf'], ['Martina Navratilova'], ['Ilie Nastase'],
    ['Roy Emerson'], ['Fred Perry'], ['Tim Henman'], ['Taylor Fritz'], ['Nick Kyrgios'],
    ['Matteo Berrettini'], ['Marin Cilic'], ['Milos Raonic'], ['Tomas Berdych'],
    ['Jamie Murray'], ['Michael Chang'], ['Patrick Rafter'], ['Gustavo Kuerten'],
    ['David Nalbandian'], ['Jo-Wilfried Tsonga'], ['Ben Shelton'], ['Holger Rune'],
  ]),
  sources: [`${WIKI}List_of_Wimbledon_gentlemen%27s_singles_champions`],
  snapshot: '2025-07-13',
});
