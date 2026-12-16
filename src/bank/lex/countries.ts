import { COUNTRIES as POOL } from '../../data/pools';
import { slug } from '../../data/build';
import { lexicon, type Lexicon } from '../lexicon';

/**
 * Countries: the 193 UN members plus Vatican City, Kosovo and Taiwan, with the aliases of the
 * shared country pool. Historical states (Soviet Union, Yugoslavia…) and the UK home nations
 * are known to the matcher but carry no tags, so they are rejected rather than guessed at.
 * Palestine is recognised but untagged (its coast and status make it a poor fit for these sets).
 *
 * Tags (checked against each country's current official flag and standard references, 2026):
 *  atlantic   coastline on the Atlantic Ocean, including the Caribbean Sea, the Gulf of Mexico and the North Sea
 *             (not the Mediterranean, Baltic or Black Sea)
 *  pacific    coastline on the Pacific Ocean or its marginal seas (South China Sea, Sea of Japan, Coral Sea…)
 *  indian     coastline on the Indian Ocean or its marginal seas (Arabian Sea, Bay of Bengal, Red Sea, Persian Gulf)
 *  med        coastline on the Mediterranean Sea (including the Adriatic, Aegean and Ionian)
 *  island     territory entirely on islands
 *  landlocked no sea coast (the Caspian is a lake)
 *  equator    the equator crosses its land
 *  left       traffic drives on the left
 *  euro       the euro is the official currency (EU members and the six non-EU users)
 *  stars      a star appears on the national flag, including in an emblem on it
 *  green      the national flag contains green
 *  cross      the national flag contains a cross, including a diagonal saltire or a Union Jack
 *  olympics   has hosted the Summer or Winter Olympic Games (Germany counts West Germany's 1972 Games)
 */
const TAGS = `
Afghanistan : landlocked
Albania : med
Algeria : med green stars
Andorra : landlocked euro
Angola : atlantic stars
Antigua and Barbuda : island atlantic left
Argentina : atlantic
Armenia : landlocked
Australia : island pacific indian left stars cross olympics
Austria : landlocked euro olympics
Azerbaijan : landlocked green stars
Bahamas : island atlantic left
Bahrain : island indian
Bangladesh : indian left green
Barbados : island atlantic left
Belarus : landlocked green
Belgium : atlantic euro olympics
Belize : atlantic green
Benin : atlantic green
Bhutan : landlocked left
Bolivia : landlocked green
Bosnia and Herzegovina : med stars
Botswana : landlocked left
Brazil : atlantic equator green stars olympics
Brunei : pacific left
Bulgaria : green
Burkina Faso : landlocked green stars
Burundi : landlocked green stars cross
Cabo Verde : island atlantic stars
Cambodia : pacific
Cameroon : atlantic green stars
Canada : atlantic pacific olympics
Central African Republic : landlocked green stars
Chad : landlocked
Chile : pacific stars
China : pacific stars olympics
Colombia : atlantic pacific equator
Comoros : island indian green stars
Republic of the Congo : atlantic equator green
DR Congo : atlantic equator stars
Costa Rica : atlantic pacific
Ivory Coast : atlantic green
Croatia : med euro
Cuba : island atlantic stars
Cyprus : island med euro left green
Czechia : landlocked
Denmark : atlantic cross
Djibouti : indian green stars
Dominica : island atlantic left green stars cross
Dominican Republic : island atlantic cross
Ecuador : pacific equator
Egypt : med indian
El Salvador : pacific
Equatorial Guinea : atlantic green stars
Eritrea : indian green
Estonia : euro
Eswatini : landlocked left
Ethiopia : landlocked green stars
Fiji : island pacific left cross
Finland : euro cross olympics
France : atlantic med euro olympics
Gabon : atlantic equator green
Gambia : atlantic green
Georgia : cross
Germany : atlantic euro olympics
Ghana : atlantic green stars
Greece : med euro cross olympics
Grenada : island atlantic left green stars
Guatemala : atlantic pacific green
Guinea : atlantic green
Guinea-Bissau : atlantic green stars
Guyana : atlantic left green
Haiti : island atlantic
Honduras : atlantic pacific stars
Hungary : landlocked green
Iceland : island atlantic cross
India : indian left green
Indonesia : island pacific indian equator left
Iran : indian green
Iraq : indian green
Ireland : island atlantic euro left green
Israel : med stars
Italy : med euro green olympics
Jamaica : island atlantic left green cross
Japan : island pacific left olympics
Jordan : green stars
Kazakhstan : landlocked
Kenya : indian equator left green
Kiribati : island pacific equator left
Kuwait : indian green
Kyrgyzstan : landlocked
Laos : landlocked
Latvia : euro
Lebanon : med green
Lesotho : landlocked left green
Liberia : atlantic stars
Libya : med green stars
Liechtenstein : landlocked
Lithuania : euro green
Luxembourg : landlocked euro
Madagascar : island indian green
Malawi : landlocked left green
Malaysia : pacific indian left stars
Maldives : island indian equator left green
Mali : landlocked green
Malta : island med euro left cross
Marshall Islands : island pacific stars
Mauritania : atlantic green stars
Mauritius : island indian left green
Mexico : atlantic pacific green olympics
Micronesia : island pacific stars
Moldova : landlocked
Monaco : med euro
Mongolia : landlocked
Montenegro : med euro
Morocco : atlantic med green stars
Mozambique : indian left green stars
Myanmar : indian green stars
Namibia : atlantic left green
Nauru : island pacific left stars
Nepal : landlocked left
Netherlands : atlantic euro olympics
New Zealand : island pacific left stars cross
Nicaragua : atlantic pacific
Niger : landlocked green
Nigeria : atlantic green
North Korea : pacific stars
North Macedonia : landlocked
Norway : atlantic cross olympics
Oman : indian green
Pakistan : indian left green stars
Palau : island pacific
Panama : atlantic pacific stars
Papua New Guinea : island pacific left stars
Paraguay : landlocked stars
Peru : pacific
Philippines : island pacific stars
Poland :
Portugal : atlantic euro green
Qatar : indian
Romania :
Russia : pacific olympics
Rwanda : landlocked green
Saint Kitts and Nevis : island atlantic left green stars
Saint Lucia : island atlantic left
Saint Vincent and the Grenadines : island atlantic left green
Samoa : island pacific left stars
San Marino : landlocked euro
Sao Tome and Principe : island atlantic equator green stars
Saudi Arabia : indian green
Senegal : atlantic green stars
Serbia : landlocked
Seychelles : island indian left green
Sierra Leone : atlantic green
Singapore : island left stars
Slovakia : landlocked euro
Slovenia : med euro
Solomon Islands : island pacific left green stars
Somalia : indian equator stars
South Africa : atlantic indian left green
South Korea : pacific olympics
South Sudan : landlocked green stars
Spain : atlantic med euro olympics
Sri Lanka : island indian left green
Sudan : indian green
Suriname : atlantic left green stars
Sweden : cross olympics
Switzerland : landlocked cross olympics
Syria : med green stars
Tajikistan : landlocked green stars
Tanzania : indian left green
Thailand : pacific indian left
Timor-Leste : island pacific left stars
Togo : atlantic green stars
Tonga : island pacific left cross
Trinidad and Tobago : island atlantic left
Tunisia : med stars
Turkey : med stars
Turkmenistan : landlocked green stars
Tuvalu : island pacific left stars cross
Uganda : landlocked equator left
Ukraine :
United Arab Emirates : indian green
United Kingdom : island atlantic left cross olympics
United States : atlantic pacific stars olympics
Uruguay : atlantic
Uzbekistan : landlocked green stars
Vanuatu : island pacific green
Vatican City : landlocked euro
Venezuela : atlantic stars
Vietnam : pacific stars
Yemen : indian
Zambia : landlocked left green
Zimbabwe : landlocked left green stars
Kosovo : landlocked euro stars
Taiwan : island pacific
`;

/** Recognised countries with no tags: historical states, home nations, Palestine. */
const UNTAGGED = ['Palestine', 'Soviet Union', 'West Germany', 'East Germany', 'Yugoslavia', 'Czechoslovakia', 'England', 'Scotland', 'Wales', 'Northern Ireland'];

function build(): Lexicon {
  const pool = new Map(POOL.map((c) => [c.id, c]));
  const lines = TAGS.trim().split('\n').map((line) => {
    const [name, tags = ''] = line.split(':').map((s) => s.trim());
    const p = pool.get(slug(name));
    if (!p) throw new Error(`country ${name} not in pool`);
    return [p.name, ...(p.aliases ?? [])].join(' | ') + ` : sovereign ${tags}`;
  });
  for (const name of UNTAGGED) {
    const p = pool.get(slug(name))!;
    lines.push([p.name, ...(p.aliases ?? [])].join(' | ') + ' :');
  }
  return lexicon('countries', lines.join('\n'));
}

export const COUNTRIES = build();

/** National capitals of the countries above (seat of government where it differs is listed too). */
export const CAPITALS = lexicon(
  'capitals',
  `
Kabul : capital
Tirana : capital
Algiers : capital
Andorra la Vella : capital
Luanda : capital
Saint John's | st johns : capital
Buenos Aires : capital
Yerevan : capital
Canberra : capital
Vienna | wien : capital
Baku : capital
Nassau : capital
Manama : capital
Dhaka | dacca : capital
Bridgetown : capital
Minsk : capital
Brussels : capital
Belmopan : capital
Porto-Novo | porto novo : capital
Thimphu : capital
Sucre : capital
La Paz : capital
Sarajevo : capital
Gaborone : capital
Brasilia | brasília : capital
Bandar Seri Begawan : capital
Sofia : capital
Ouagadougou : capital
Gitega : capital
Praia : capital
Phnom Penh : capital
Yaounde | yaoundé : capital
Ottawa : capital
Bangui : capital
N'Djamena | ndjamena : capital
Santiago : capital
Beijing | peking : capital
Bogota | bogotá : capital
Moroni : capital
Brazzaville : capital
Kinshasa : capital
San Jose | san josé : capital
Yamoussoukro : capital
Zagreb : capital
Havana : capital
Nicosia : capital
Prague : capital
Copenhagen : capital
Djibouti City | djibouti : capital
Roseau : capital
Santo Domingo : capital
Quito : capital
Cairo : capital
San Salvador : capital
Malabo : capital
Asmara : capital
Tallinn : capital
Mbabane : capital
Addis Ababa : capital
Suva : capital
Helsinki : capital
Paris : capital
Libreville : capital
Banjul : capital
Tbilisi : capital
Berlin : capital
Accra : capital
Athens : capital
St. George's | saint georges | st georges : capital
Guatemala City : capital
Conakry : capital
Bissau : capital
Georgetown : capital
Port-au-Prince | port au prince : capital
Tegucigalpa : capital
Budapest : capital
Reykjavik | reykjavík : capital
New Delhi | delhi : capital
Jakarta : capital
Tehran : capital
Baghdad : capital
Dublin : capital
Jerusalem : capital
Rome : capital
Kingston : capital
Tokyo : capital
Amman : capital
Astana | nur-sultan : capital
Nairobi : capital
Tarawa | south tarawa : capital
Kuwait City : capital
Bishkek : capital
Vientiane : capital
Riga : capital
Beirut : capital
Maseru : capital
Monrovia : capital
Tripoli : capital
Vaduz : capital
Vilnius : capital
Luxembourg City | luxembourg : capital
Antananarivo : capital
Lilongwe : capital
Kuala Lumpur : capital
Male | malé : capital
Bamako : capital
Valletta : capital
Majuro : capital
Nouakchott : capital
Port Louis : capital
Mexico City : capital
Palikir : capital
Chisinau | chișinău : capital
Monaco : capital
Ulaanbaatar | ulan bator : capital
Podgorica : capital
Rabat : capital
Maputo : capital
Naypyidaw | nay pyi taw : capital
Windhoek : capital
Yaren : capital
Kathmandu : capital
Amsterdam : capital
Wellington : capital
Managua : capital
Niamey : capital
Abuja : capital
Pyongyang : capital
Skopje : capital
Oslo : capital
Muscat : capital
Islamabad : capital
Ngerulmud : capital
Panama City : capital
Port Moresby : capital
Asuncion | asunción : capital
Lima : capital
Manila : capital
Warsaw : capital
Lisbon : capital
Doha : capital
Bucharest : capital
Moscow : capital
Kigali : capital
Basseterre : capital
Castries : capital
Kingstown : capital
Apia : capital
San Marino : capital
Sao Tome | são tomé : capital
Riyadh : capital
Dakar : capital
Belgrade : capital
Victoria : capital
Freetown : capital
Singapore : capital
Bratislava : capital
Ljubljana : capital
Honiara : capital
Mogadishu : capital
Pretoria : capital
Cape Town : capital
Bloemfontein : capital
Seoul : capital
Juba : capital
Madrid : capital
Colombo : capital
Sri Jayawardenepura Kotte | kotte : capital
Khartoum : capital
Paramaribo : capital
Stockholm : capital
Bern | berne : capital
Damascus : capital
Dushanbe : capital
Dodoma : capital
Bangkok : capital
Dili : capital
Lome | lomé : capital
Nuku'alofa | nukualofa : capital
Port of Spain : capital
Tunis : capital
Ankara : capital
Ashgabat : capital
Funafuti : capital
Kampala : capital
Kyiv | kiev : capital
Abu Dhabi : capital
London : capital
Washington, D.C. | washington dc | washington : capital
Montevideo : capital
Tashkent : capital
Port Vila : capital
Vatican City : capital
Caracas : capital
Hanoi : capital
Sanaa | sana'a : capital
Lusaka : capital
Harare : capital
Pristina : capital
Taipei : capital
# Former or commonly mistaken capitals: recognised, never valid.
Sydney :
Toronto :
Rio de Janeiro :
Istanbul :
New York :
Auckland :
Lagos :
Almaty :
Karachi :
Dar es Salaam :
Abidjan :
Yangon | rangoon :
Zurich :
Geneva :
Barcelona :
Milan :
Munich :
Hamburg :
Los Angeles :
Shanghai :
Mumbai | bombay :
Kolkata | calcutta :
Osaka :
Kyoto :
St. Petersburg | saint petersburg :
Casablanca :
Marrakech :
Johannesburg :
Durban :
Melbourne :
Vancouver :
Montreal :
Chicago :
Dubai :
Jeddah :
Tel Aviv :
Busan :
Ho Chi Minh City | saigon :
Cebu :
Bergen :
Gothenburg :
Antwerp :
Rotterdam :
Porto :
Seville :
Naples :
Venice :
Florence :
Krakow :
`,
);
