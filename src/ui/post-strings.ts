import { from, plural, typo } from '../learn/czech';
import type { Text } from '../learn/types';
import { filled, lang, number } from './strings';

/** Every text of the menus of world 2. Words that both worlds share are in `strings.ts`. */

const s = (cs: string, en: string): Text => ({ cs, en });

export const POST_STRINGS = {
  world: s('Letecká pošta', 'Air Mail'),
  worldTwo: s('Svět 2', 'World 2'),
  loading: s('Třídíme dopisy…', 'Sorting the letters…'),

  toWork: s('Do práce!', 'To work!'),
  goOn: s('Pokračovat', 'Carry on'),
  toMap: s('Na mapu', 'To the map'),
  firstDay: s('První den na poště', 'The first day at the post office'),
  whereNext: s('Kam doručíme příště?', 'Where shall we deliver next?'),
  daily: s('Denní pošta', 'Daily mail'),
  crew: s('Kolegyně', 'Colleagues'),
  course: s('Poštovní kurz', 'Postal course'),
  courseShort: s('Kurz', 'Course'),
  stamps: s('Album známek', 'Stamp album'),
  stampsShort: s('Známky', 'Stamps'),
  letters: s('Přečtené dopisy', 'Letters we have read'),
  lettersShort: s('Dopisy', 'Letters'),

  // The first day: her staff card.
  card: s('Služební průkaz', 'Staff card'),
  office: s('Pošta v dubu', 'Oak Post Office'),
  cardAsk: s('Jak se bude naše nová pošťačka jmenovat?', 'What shall we call our new postwoman?'),
  cardHint: s('Vyber jméno, nebo napiš vlastní', 'Choose a name, or write your own'),
  name: s('Jméno', 'Name'),
  species: s('Druh', 'Species'),
  flyingSquirrel: s('Poletuška slovanská', 'Siberian flying squirrel'),
  duty: s('Služba', 'Duty'),
  dutyMail: s('Dopisy, balíky a odvaha', 'Letters, parcels and courage'),
  cardFur: s('Kožíšek', 'Fur'),
  cardGo: s('Orazítkovat!', 'Stamp it!'),
  accepted: s('Přijata', 'Hired'),

  // The map.
  roundNo: s('Obchůzka č. {n}', 'Round no. {n}'),
  goesOn: s('Tady to pokračuje', 'It goes on here'),
  waiting: s('Tady čekají na dopisy', 'They are waiting for letters'),
  closed: s('Nejdřív doruč poštu tady: {name}.', 'First deliver the mail here: {name}.'),
  blocked: s('Cestu sem ještě zavalují popadané stromy. Brzy bude volná!', 'Fallen trees still block the way. It will be clear soon!'),
  before: s('Předchozí list mapy', 'Previous sheet of the map'),
  after: s('Další list mapy', 'Next sheet of the map'),
  delivered: s('doručeno', 'delivered'),

  // The card of a round.
  rareStamps: s('Vzácné známky', 'Rare stamps'),
  howToGo: s('Jak vyrazíme?', 'How shall we go?'),
  whoCarries: s('Kdo ponese poštu?', 'Who will carry the mail?'),
  go: s('Vyrážíme!', 'Off we go!'),
  goFurther: s('Pokračujeme!', 'On we go!'),
  sameWay: s('Stejná cesta, nové úlohy.', 'The same way, new tasks.'),
  endedAt: s('Minule to skončilo po {n}. úloze.', 'Last time it ended after task {n}.'),
  hollow: s('Tajná dutina', 'Secret hollow'),

  // The daily mail.
  dailyAbout: s('Každý den jiná cesta a jiné počasí. A po cestě si něco zopakujeme.', 'A different way and different weather every day. And on the way we practise what we know.'),
  dailyWay: s('Dnešní cesta', 'Today’s way'),
  dailyRow: s('{n}. den v řadě', 'Day {n} in a row'),
  dailyBest: s('Nejlepší denní pošta', 'Best daily mail'),
  dailyBonus: s('Za dnešní poštu je {n} navíc.', 'Today’s mail brings {n} extra.'),
  dailyDone: s('Dnešní pošta je doručená. Zítra přijdou další dopisy.', 'Today’s mail is delivered. More letters will come tomorrow.'),

  // After a round.
  done: s('Doručeno!', 'Delivered!'),
  resLetters: s('Nalezené dopisy', 'Letters found'),
  resNuts: s('Oříšky', 'Nuts'),
  hollowFound: s('Tajná dutina nalezena!', 'Secret hollow found!'),
  nextRound: s('Další obchůzka', 'Next round'),
  joined: s('Pošta má novou posilu!', 'The post office has a new colleague!'),
  newStamp: s('Nová známka do alba', 'A new stamp for the album'),
  letterRead: s('Dopis je přečtený!', 'The letter has been read!'),
  letterKept: s('Najdeš ho mezi přečtenými dopisy.', 'You will find it among the letters you have read.'),
  courseCalls: s('Poštovní kurz volá', 'The postal course is calling'),
  courseEnough: s('Máš {n}. Na další pošťácký trik to stačí!', 'You have {n}. That is enough for the next trick of the post!'),
  toCourse: s('Na kurz', 'To the course'),
  partWoods: s('V lese je všechno doručené!', 'Everything in the forest is delivered!'),
  partStreets: s('V městečku je všechno doručené!', 'Everything in the town is delivered!'),
  partPeaks: s('V horách je všechno doručené!', 'Everything in the mountains is delivered!'),
  partTrackers: s('Úplně všechno je doručené!', 'Absolutely everything is delivered!'),
  partNext: s('Na mapě se otevírá nový list: {name}.', 'A new sheet of the map opens: {name}.'),

  // Colleagues.
  goTogether: s('Půjdeme spolu!', 'Let’s go together!'),
  together: s('Nosíte poštu spolu', 'You carry the mail together'),
  howToJoin: s('Jak ji získat pro poštu', 'How to win her for the post office'),
  livesIn: s('Domov', 'Home'),
  barRun: s('Běh', 'Running'),
  barJump: s('Skok', 'Jumping'),
  barGlide: s('Plachtění', 'Gliding'),
  barNose: s('Čich na oříšky', 'Nose for nuts'),

  courseAbout: s('Za vzácné známky tě Razítko naučí pošťácké triky.', 'For rare stamps Razítko teaches you the tricks of the post.'),
  courseShortOf: s('Chybí ti ještě {n}. V každé obchůzce se schovávají tři.', 'You need {n} more. Three of them hide in every round.'),

  // The wardrobe.
  slotBag: s('Brašna', 'Bag'),
  wears: s('Má na sobě', 'She is wearing it'),
  turnRound: s('Otočit', 'Turn round'),
  needRound: s('Získáš po obchůzce „{name}“', 'Unlocked by “{name}”'),
  needMedal: s('{medal} v obchůzce „{name}“', '{medal} in “{name}”'),

  // The album.
  kindNature: s('Příroda', 'Nature'),
  kindLand: s('Naše země', 'Our country'),
  kindPost: s('Z historie pošty', 'History of the post'),
  stampHides: s('Tahle známka se schovává v obchůzce „{name}“.', 'This stamp is hiding in the round “{name}”.'),
  stampUnknown: s('Která to bude?', 'Which one will it be?'),
  letterMissing: s('Tenhle dopis ještě nikdo nečetl. Čeká na tebe na některé obchůzce.', 'Nobody has read this letter yet. It waits for you on one of the rounds.'),

  record: s('Služební záznam', 'Service record'),
  numRounds: s('Obchůzky', 'Rounds'),
  numLetters: s('Nalezené dopisy', 'Letters found'),
  numNuts: s('Nasbírané oříšky', 'Nuts collected'),
  numGlided: s('Uplachtěno', 'Glided'),
  numFarthest: s('Nejdelší plachtění', 'Longest glide'),
  numClimbed: s('Vyšplháno', 'Climbed'),
  numDizzy: s('Zásahy šiškou', 'Hits with a cone'),
  numUnseen: s('Lovci, kteří nic neviděli', 'Hunters who saw nothing'),
  numFreed: s('Zvířata na svobodě', 'Animals set free'),
  numDays: s('Dny s denní poštou', 'Days with daily mail'),

  skyNumbers: s('Čísla', 'Numbers'),
  skyShapes: s('Tvary a míry', 'Shapes and measures'),
  skyWords: s('Slova', 'Words'),
  skyInfo: s('Každá správně vyřešená úloha rozsvítí další hvězdu nad starým dubem.', 'Every solved task lights another star above the old oak.'),
} as const satisfies Record<string, Text>;

export type PostStringKey = keyof typeof POST_STRINGS;

/** A text of the menus of world 2. In Czech no line ends with a lonely "v" or "a". */
export function p(key: PostStringKey, values: Record<string, string | number> = {}): string {
  const text = filled(POST_STRINGS[key], values);
  return lang() === 'cs' ? typo(text) : text;
}

type Counted = readonly [cs: readonly [one: string, few: string, many: string], en: readonly [one: string, many: string]];

/** Things that are counted, as they are after "máš" or "chybí". */
const THINGS = {
  nut: [['oříšek', 'oříšky', 'oříšků'], ['nut', 'nuts']],
  stamp: [['známka', 'známky', 'známek'], ['stamp', 'stamps']],
  haveStamp: [['známku', 'známky', 'známek'], ['stamp', 'stamps']],
  letter: [['dopis', 'dopisy', 'dopisů'], ['letter', 'letters']],
} as const satisfies Record<string, Counted>;

/** "1 oříšek", "5 oříšků". */
export function amount(n: number, thing: keyof typeof THINGS): string {
  const [cs, en] = THINGS[thing];
  return `${number(n)}\u00a0${lang() === 'cs' ? cs[plural(n)] : en[n === 1 ? 0 : 1]}`;
}

/** "4 z 12 obchůzek". */
export const ofRounds = (n: number, all: number): string => `${number(n)}\u00a0${lang() === 'cs' ? `${from(all)} ${number(all)}\u00a0obchůzek` : `of ${number(all)} rounds`}`;

/** A day of the calendar in words: "úterý 29. prosince". Days are counted like in the save. */
export function dayName(day: number, form: 'long' | 'week' | 'date' = 'long'): string {
  const date = new Date(day * 86_400_000 + 43_200_000);
  const locale = lang() === 'cs' ? 'cs-CZ' : 'en-GB';
  const options: Intl.DateTimeFormatOptions = form === 'long' ? { weekday: 'long', day: 'numeric', month: 'long' } : form === 'week' ? { weekday: 'short' } : { day: 'numeric', month: 'numeric' };
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(date).replace(/(\d+\.) /g, '$1\u00a0');
}
