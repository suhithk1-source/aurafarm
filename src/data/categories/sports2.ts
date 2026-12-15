import { category, fromPool, list } from '../build';
import { MLB_TEAMS, NBA_TEAMS, NFL_TEAMS, NHL_TEAMS } from '../pools';

const WIKI = 'https://en.wikipedia.org/wiki/';

export const nflTeams = category({
  id: 'sports-nfl-teams',
  domain: 'sports',
  prompt: 'Name current NFL teams',
  criteria: 'The 32 NFL franchises. Nickname, city or full name accepted (former names map to today’s team).',
  ...fromPool(NFL_TEAMS, NFL_TEAMS.map((t) => t.id)),
  sources: ['https://www.nfl.com/teams/'],
  snapshot: '2026-01-01',
});

export const nbaTeams = category({
  id: 'sports-nba-teams',
  domain: 'sports',
  prompt: 'Name current NBA teams',
  criteria: 'The 30 NBA franchises. Nickname, city or full name accepted.',
  ...fromPool(NBA_TEAMS, NBA_TEAMS.map((t) => t.id)),
  sources: ['https://www.nba.com/teams'],
  snapshot: '2026-01-01',
});

export const mlbTeams = category({
  id: 'sports-mlb-teams',
  domain: 'sports',
  prompt: 'Name current MLB teams',
  criteria: 'The 30 Major League Baseball franchises (the Athletics now play in Sacramento). Nickname, city or full name accepted.',
  ...fromPool(MLB_TEAMS, MLB_TEAMS.map((t) => t.id)),
  sources: ['https://www.mlb.com/team'],
  snapshot: '2026-01-01',
});

export const nhlTeams = category({
  id: 'sports-nhl-teams',
  domain: 'sports',
  prompt: 'Name current NHL teams',
  criteria: 'The 32 NHL franchises (incl. the Utah Mammoth). Nickname, city or full name accepted.',
  ...fromPool(NHL_TEAMS, NHL_TEAMS.map((t) => t.id), {
    extraDecoys: [{ id: 'arizona-coyotes', name: 'Arizona Coyotes', aliases: ['coyotes', 'phoenix coyotes'] }],
  }),
  sources: ['https://www.nhl.com/info/teams'],
  snapshot: '2026-01-01',
});

export const stanleyCup = category({
  id: 'sports-stanley-cup-franchises',
  domain: 'sports',
  prompt: 'Name current NHL teams that have won the Stanley Cup (through 2025)',
  criteria: 'Active franchises with at least one Stanley Cup through the 2025 Final (Florida). Titles won under a former name count.',
  ...fromPool(NHL_TEAMS, [
    'montreal-canadiens', 'toronto-maple-leafs', 'detroit-red-wings', 'boston-bruins',
    'chicago-blackhawks', 'new-york-rangers', 'edmonton-oilers', 'pittsburgh-penguins',
    'new-york-islanders', 'philadelphia-flyers', 'new-jersey-devils', 'colorado-avalanche',
    'tampa-bay-lightning', 'los-angeles-kings', 'anaheim-ducks', 'carolina-hurricanes',
    'dallas-stars', 'washington-capitals', 'st-louis-blues', 'vegas-golden-knights',
    'florida-panthers', 'calgary-flames',
  ]),
  sources: [`${WIKI}List_of_Stanley_Cup_champions`],
  snapshot: '2025-06-18',
});

export const worldSeries = category({
  id: 'sports-world-series-franchises',
  domain: 'sports',
  prompt: 'Name MLB teams that have won the World Series (through 2025)',
  criteria: 'Current franchises with at least one World Series title through 2025 (Dodgers). Titles won under a former name or city count.',
  ...fromPool(MLB_TEAMS, [
    'new-york-yankees', 'st-louis-cardinals', 'athletics', 'boston-red-sox', 'san-francisco-giants',
    'los-angeles-dodgers', 'pittsburgh-pirates', 'detroit-tigers', 'cincinnati-reds',
    'baltimore-orioles', 'atlanta-braves', 'minnesota-twins', 'chicago-white-sox', 'chicago-cubs',
    'cleveland-guardians', 'philadelphia-phillies', 'kansas-city-royals', 'new-york-mets',
    'miami-marlins', 'toronto-blue-jays', 'los-angeles-angels', 'arizona-diamondbacks',
    'houston-astros', 'washington-nationals', 'texas-rangers',
  ]),
  sources: [`${WIKI}List_of_World_Series_champions`],
  snapshot: '2025-11-02',
});

export const premierLeague = list({
  id: 'sports-premier-league-2025-26',
  domain: 'sports',
  prompt: 'Name the clubs in the 2025–26 Premier League',
  criteria: 'The 20 clubs of the 2025–26 Premier League season (promoted: Leeds, Burnley, Sunderland).',
  answers: [
    ['Arsenal', 'gunners'], ['Aston Villa', 'villa'], ['Bournemouth', 'afc bournemouth', 'cherries'],
    ['Brentford', 'bees'], ['Brighton & Hove Albion', 'brighton', 'brighton and hove albion'],
    ['Burnley'], ['Chelsea', 'blues'], ['Crystal Palace', 'palace'], ['Everton', 'toffees'],
    ['Fulham'], ['Leeds United', 'leeds'], ['Liverpool', 'reds'], ['Manchester City', 'man city', 'city'],
    ['Manchester United', 'man united', 'man utd', 'united'], ['Newcastle United', 'newcastle', 'magpies'],
    ['Nottingham Forest', 'forest', "nott'm forest"], ['Sunderland'],
    ['Tottenham Hotspur', 'tottenham', 'spurs'], ['West Ham United', 'west ham', 'hammers'],
    ['Wolverhampton Wanderers', 'wolves', 'wolverhampton'],
  ],
  decoys: [
    ['Leicester City', 'leicester'], ['Ipswich Town', 'ipswich'], ['Southampton', 'saints'],
    ['Luton Town', 'luton'], ['Sheffield United'], ['Watford'], ['Norwich City', 'norwich'],
    ['West Bromwich Albion', 'west brom'], ['Middlesbrough'], ['Stoke City', 'stoke'],
    ['Swansea City', 'swansea'], ['Cardiff City'], ['Celtic'], ['Rangers'], ['Real Madrid'],
    ['Barcelona'], ['Bayern Munich'], ['Juventus'], ['PSG', 'paris saint germain'],
    ['Sheffield Wednesday'], ['Coventry City', 'coventry'],
  ],
  sources: [`${WIKI}2025–26_Premier_League`],
  snapshot: '2025-08-15',
});

export const ballonDor = list({
  id: 'sports-ballon-dor',
  domain: 'sports',
  prompt: "Name Ballon d'Or winners (1956–2025)",
  criteria: "Men's Ballon d'Or winners from 1956 to 2025 (incl. the 2010–15 FIFA Ballon d'Or). “Ronaldo” is the Brazilian; Cristiano needs his first name.",
  surnameAliases: true,
  answers: [
    ['Stanley Matthews'], ['Alfredo Di Stéfano', 'di stefano'], ['Raymond Kopa'],
    ['Luis Suárez Miramontes', 'luis suarez'], ['Omar Sívori'], ['Josef Masopust'],
    ['Lev Yashin'], ['Denis Law'], ['Eusébio', 'eusebio'], ['Bobby Charlton'],
    ['Flórián Albert', 'florian albert'], ['George Best'], ['Gianni Rivera'], ['Gerd Müller', 'gerd muller'],
    ['Johan Cruyff', 'johan cruijff'], ['Franz Beckenbauer'], ['Oleg Blokhin'], ['Allan Simonsen'],
    ['Kevin Keegan'], ['Karl-Heinz Rummenigge'], ['Paolo Rossi'], ['Michel Platini'],
    ['Igor Belanov'], ['Ruud Gullit'], ['Marco van Basten'], ['Lothar Matthäus', 'lothar matthaus'],
    ['Jean-Pierre Papin'], ['Roberto Baggio'], ['Hristo Stoichkov'], ['George Weah'],
    ['Matthias Sammer'], ['Ronaldo', 'ronaldo nazario', 'r9', 'ronaldo luis nazario de lima', 'brazilian ronaldo'],
    ['Zinedine Zidane', 'zizou'], ['Rivaldo'], ['Luís Figo', 'luis figo'], ['Michael Owen'],
    ['Pavel Nedvěd', 'pavel nedved'], ['Andriy Shevchenko', 'andrei shevchenko'], ['Ronaldinho'],
    ['Fabio Cannavaro'], ['Kaká', 'kaka'], ['Cristiano Ronaldo', 'cr7'], ['Lionel Messi', 'leo messi'],
    ['Luka Modrić', 'luka modric'], ['Karim Benzema'], ['Rodri', 'rodrigo hernandez'],
    ['Ousmane Dembélé', 'ousmane dembele'],
  ],
  decoys: [
    ['Pelé', 'pele'], ['Diego Maradona', 'maradona'], ['Neymar'], ['Kylian Mbappé', 'mbappe'],
    ['Robert Lewandowski', 'lewandowski'], ['Erling Haaland', 'haaland'], ['Xavi'], ['Andrés Iniesta', 'iniesta'],
    ['Thierry Henry', 'henry'], ['Virgil van Dijk', 'van dijk'], ['Gareth Bale', 'bale'],
    ['Mohamed Salah', 'salah'], ['Lamine Yamal', 'yamal'], ['Vinícius Júnior', 'vinicius junior', 'vini jr'],
    ['Kevin De Bruyne', 'de bruyne'], ['Harry Kane', 'kane'], ['Manuel Neuer', 'neuer'],
    ['Paolo Maldini', 'maldini'], ['Andrea Pirlo', 'pirlo'], ['David Beckham', 'beckham'],
    ['Wayne Rooney', 'rooney'], ['Steven Gerrard', 'gerrard'], ['Zlatan Ibrahimović', 'zlatan'],
    ['Luis Suárez (Uruguay)'], ['Frank Lampard', 'lampard'], ['Gianluigi Buffon', 'buffon'],
  ],
  sources: [`${WIKI}Ballon_d%27Or`],
  snapshot: '2025-09-22',
});
