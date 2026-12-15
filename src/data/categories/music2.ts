import { list } from '../build';

const WIKI = 'https://en.wikipedia.org/wiki/';

export const beyonce = list({
  id: 'music-beyonce-albums',
  domain: 'music',
  prompt: 'Name Beyoncé solo studio albums',
  criteria: 'Her eight solo studio albums, Dangerously in Love (2003) to Cowboy Carter (2024). Destiny’s Child and The Carters albums are not included.',
  answers: [
    ['Dangerously in Love'], ["B'Day", 'bday', 'b day'], ['I Am... Sasha Fierce', 'i am sasha fierce', 'sasha fierce'],
    ['4', 'four'], ['Beyoncé', 'beyonce', 'self titled'], ['Lemonade'], ['Renaissance', 'act i renaissance'],
    ['Cowboy Carter', 'act ii cowboy carter'],
  ],
  decoys: [
    ['Everything Is Love'], ['The Writing’s on the Wall', 'the writings on the wall'], ['Survivor'],
    ['Destiny Fulfilled'], ['Homecoming'], ['The Lion King: The Gift', 'the gift'], ['Crazy in Love'],
    ['Single Ladies'], ['Formation'], ['Halo'], ['Texas Hold ’Em', 'texas hold em'], ['Act III'],
  ],
  sources: [`${WIKI}Beyoncé_albums_discography`],
  snapshot: '2026-01-01',
});

export const eminem = list({
  id: 'music-eminem-albums',
  domain: 'music',
  prompt: 'Name Eminem studio albums',
  criteria: 'His twelve solo studio albums, Infinite (1996) to The Death of Slim Shady (2024).',
  answers: [
    ['Infinite'], ['The Slim Shady LP', 'slim shady lp'], ['The Marshall Mathers LP', 'marshall mathers lp', 'mmlp'],
    ['The Eminem Show', 'eminem show'], ['Encore'], ['Relapse'], ['Recovery'],
    ['The Marshall Mathers LP 2', 'marshall mathers lp 2', 'mmlp2'], ['Revival'], ['Kamikaze'],
    ['Music to Be Murdered By', 'mtbmb'], ['The Death of Slim Shady (Coup de Grâce)', 'the death of slim shady', 'death of slim shady'],
  ],
  decoys: [
    ['8 Mile'], ['Curtain Call'], ['Devil’s Night', 'devils night'], ['Hell: The Sequel', 'hell the sequel'],
    ['Lose Yourself'], ['Stan'], ['Without Me'], ['The Real Slim Shady', 'real slim shady'],
    ['Southpaw'], ['Shady XV'], ['Relapse: Refill'], ['The Slim Shady EP'],
  ],
  sources: [`${WIKI}Eminem_discography`],
  snapshot: '2026-01-01',
});

export const michaelJackson = list({
  id: 'music-michael-jackson-albums',
  domain: 'music',
  prompt: 'Name Michael Jackson solo studio albums',
  criteria: 'His ten solo studio albums released in his lifetime: four on Motown (1972–75) and six on Epic (1979–2001).',
  answers: [
    ['Got to Be There'], ['Ben'], ['Music & Me', 'music and me'], ['Forever, Michael', 'forever michael'],
    ['Off the Wall'], ['Thriller'], ['Bad'], ['Dangerous'],
    ['HIStory: Past, Present and Future, Book I', 'history', 'history past present and future'],
    ['Invincible'],
  ],
  decoys: [
    ['Michael'], ['Xscape'], ['Blood on the Dance Floor'], ['This Is It'], ['Number Ones'],
    ['Destiny'], ['Triumph'], ['ABC'], ['Billie Jean'], ['Beat It'], ['Smooth Criminal'],
    ['Black or White'], ['Man in the Mirror'], ['Thriller 25'],
  ],
  sources: [`${WIKI}Michael_Jackson_albums_discography`],
  snapshot: '2026-01-01',
});
