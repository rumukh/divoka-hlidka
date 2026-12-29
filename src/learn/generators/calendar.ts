/** Days of the week, pages of a calendar, and days counted across the end of a month: a part of units.plan. */

import { MONTHS, NOUNS, count, from as outOf, ordinal, verb } from '../czech';
import { countEn } from '../english';
import type { BarsFigure, Rng, TableFigure, Text } from '../types';
import { asked, bars, capital, piece, range, row, say, slip, t } from './kit';
import type { Named, Problem } from './kit';

/** "v pondělí", "ve středu" */
const WEEK = [
  { name: 'pondělí', en: 'Monday', on: 'v pondělí', short: ['Po', 'Mo'], order: 'n' },
  { name: 'úterý', en: 'Tuesday', on: 'v úterý', short: ['Út', 'Tu'], order: 'n' },
  { name: 'středa', en: 'Wednesday', on: 've středu', short: ['St', 'We'], order: 'f' },
  { name: 'čtvrtek', en: 'Thursday', on: 've čtvrtek', short: ['Čt', 'Th'], order: 'm' },
  { name: 'pátek', en: 'Friday', on: 'v pátek', short: ['Pá', 'Fr'], order: 'm' },
  { name: 'sobota', en: 'Saturday', on: 'v sobotu', short: ['So', 'Sa'], order: 'f' },
  { name: 'neděle', en: 'Sunday', on: 'v neděli', short: ['Ne', 'Su'], order: 'f' },
] as const;
export type Weekday = (typeof WEEK)[number];
export const dayAt = (i: number): Weekday => WEEK[i % 7] as Weekday;
/** "středu" */
const accusative = ({ on }: Weekday): string => on.split(' ')[1] as string;

interface Month {
  /** "Říjen má 31 dní", "27. října" */
  nom: string;
  gen: string;
  en: string;
  days: number;
  winter?: boolean;
}
/** The months around the time of the story; each one is followed by the next. */
const YEAR: readonly Month[] = [
  { nom: 'září', gen: MONTHS[8] as string, en: 'September', days: 30 },
  { nom: 'říjen', gen: MONTHS[9] as string, en: 'October', days: 31 },
  { nom: 'listopad', gen: MONTHS[10] as string, en: 'November', days: 30 },
  { nom: 'prosinec', gen: MONTHS[11] as string, en: 'December', days: 31, winter: true },
  { nom: 'leden', gen: MONTHS[0] as string, en: 'January', days: 31, winter: true },
  { nom: 'únor', gen: MONTHS[1] as string, en: 'February', days: 28, winter: true },
  { nom: 'březen', gen: MONTHS[2] as string, en: 'March', days: 31 },
];

/** A page of a calendar; `first` is the weekday of the first day, 0 for Monday. */
function page(rng: Rng): { month: Month; first: number; figure: TableFigure } {
  const month = rng.pick(YEAR);
  const first = rng.int(0, 35 - month.days);
  const cells = range(0, 34).map((i) => (i >= first && i - first < month.days ? String(i - first + 1) : ''));
  const rows = range(0, 4).map((week) => cells.slice(week * 7, week * 7 + 7)).filter((week) => week.some((cell) => cell !== ''));
  return {
    month,
    first,
    figure: { kind: 'table', dense: true, head: WEEK.map(({ short: [cs, en] }) => t(cs, en)), rows },
  };
}

const pageStory = ({ nom, en }: Month): Text => t(`Tohle je stránka kalendáře na ${nom}.`, `This is the page of the calendar for ${en}.`);

/** The names of the days stand on the letterboxes, and those are Czech in both languages. */
export function weekday(rng: Rng): Named {
  const { month, first, figure: calendar } = page(rng);
  const figure: TableFigure = { ...calendar, head: calendar.head.map(({ cs }) => t(cs, cs)) };
  const date = rng.int(2, month.days - 1);
  const right = dayAt(first + date - 1);
  const wrong = [1, 6, 2, 5].map((off) => dayAt(first + date - 1 + off));
  return {
    key: `den ${date}. ${month.gen} ${right.name}`,
    story: pageStory(month),
    prompt: t(`Který den v týdnu je ${date}. ${month.gen}?`, `What day of the week is ${date} ${month.en}?`),
    claim: (label) => t(`Dne ${date}. ${month.gen} je ${label}.`, `${date} ${month.en} is a ${(WEEK.find((day) => day.name === label) as Weekday).en}.`),
    figure,
    right: right.name,
    wrong: rng.shuffle(wrong.slice(0, 2)).concat(wrong.slice(2)).map(({ name: label }) => ({ label, why: t(`Hledej číslo ${date} a podívej se nahoru na začátek sloupce.`, `Find the number ${date} and look up to the top of the column.`) })),
    hints: [
      say(`Najdi v kalendáři číslo ${date}.`, `Find the number ${date} in the calendar.`),
      say('Nahoře nad sloupci jsou dny v týdnu. Každý má jen první dvě písmena.', 'Above the columns are the days of the week. Each one has only its first two letters.'),
    ],
    solution: say(`Číslo ${date} je ve sloupci pro ${accusative(right)}, takže je ${right.name}.`, `The number ${date} is in the column ${right.short[0]}, so it is ${right.name}, a ${right.en}.`),
  };
}

export function dateOf(rng: Rng): Problem {
  const { month, first, figure } = page(rng);
  const day = rng.int(0, 6);
  const which = rng.int(1, 4);
  const start = ((day - first + 7) % 7) + 1;
  const answer = start + 7 * (which - 1);
  const { name: label, en, order } = dayAt(day);
  const [cs, orderEn] = [ordinal(which, order), ['first', 'second', 'third', 'fourth'][which - 1] as string];
  return {
    key: `${which}. ${label} ${month.gen} ${answer}`,
    story: pageStory(month),
    prompt: t(`Kolikátého je ${cs} ${label} v měsíci?`, `What is the date of the ${orderEn} ${en} of the month?`),
    claim: (n) => t(`${capital(cs)} ${label} je ${n}. ${month.gen}.`, `The ${orderEn} ${en} is ${n} ${month.en}.`),
    figure,
    answer,
    label: (n) => `${n}.`,
    max: month.days,
    near: [],
    slips: [
      slip(answer - 7, `To je teprve ${ordinal(which - 1 || 1, order)} ${label}.`, 'That is one week too early.'),
      slip(answer + 7, `To je až ${ordinal(which + 1, order)} ${label}.`, 'That is one week too late.'),
      day < 6 && slip(answer + 1, `To je ${dayAt(day + 1).name}. Drž se jednoho sloupce.`, `That is a ${dayAt(day + 1).en}. Keep to one column.`),
      day > 0 && slip(answer - 1, `To je ${dayAt(day - 1).name}. Drž se jednoho sloupce.`, `That is a ${dayAt(day - 1).en}. Keep to one column.`),
      slip(answer + 14, `To je až ${ordinal(which + 2, order)} ${label}.`, 'That is two weeks too late.'),
      slip(which, 'Tohle je pořadí, ne datum.', 'That is the order, not the date.'),
    ],
    hints: [
      say(`Najdi sloupec pro ${accusative(dayAt(day))} a jeď prstem dolů.`, `Find the column of ${en} and move your finger down.`),
      say(`První ${label} je ${start}. ${month.gen}. Další je o týden později.`, `The first ${en} is ${start} ${month.en}. The next one is a week later.`),
    ],
    solution: say(`Ve sloupci pro ${accusative(dayAt(day))} stojí ${range(start, answer, 7).join(', ')}. Je to ${answer}. ${month.gen}.`, `The column of ${en} has ${range(start, answer, 7).join(', ')}. It is ${answer} ${month.en}.`),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 3: across the end of a month
// ---------------------------------------------------------------------------------------------

interface Turn {
  first: Month;
  second: Month;
  /** Days of the two months. */
  start: number;
  end: number;
  left: number;
}

function turnOfMonth(rng: Rng): Turn {
  const i = rng.int(0, YEAR.length - 2);
  const [first, second] = [YEAR[i], YEAR[i + 1]] as [Month, Month];
  const left = rng.int(2, 9);
  return { first, second, start: first.days - left, end: rng.int(2, 11), left };
}

/** "Říjen má 31 dní." */
const lengthOf = ({ nom, en, days }: Month): readonly [string, string] => [`${capital(nom)} má ${days} dní.`, `${en} has ${days} days.`];

/** The days in the first month and those in the second one. */
const monthBars = (before: number, after: number, total: string): BarsFigure => bars(row([piece(before), piece(after, 'b')], total));

export function untilDate(rng: Rng): Problem {
  const { first, second, start, end, left } = turnOfMonth(rng);
  const answer = left + end;
  const [size, sizeEn] = lengthOf(first);
  return {
    key: `za kolik dní ${start}. ${first.gen} ${end}. ${second.gen}`,
    story: t(`Dnes je ${start}. ${first.gen}. ${size}`, `Today is ${start} ${first.en}. ${sizeEn}`),
    prompt: t(`Za kolik dní bude ${end}. ${second.gen}?`, `In how many days will it be ${end} ${second.en}?`),
    claim: (n) => t(`${capital(`${end}. ${second.gen}`)} bude za ${count(n, NOUNS.day, 'acc')}.`, `It will be ${end} ${second.en} in ${countEn(n, NOUNS.day)}.`),
    answer,
    near: [],
    slips: [
      slip(answer + 1, 'Dnešek se nepočítá. První den je až zítřek.', 'Today does not count. The first day is tomorrow.'),
      slip(answer - 1, first.days === 31 ? `Pozor, ${first.nom} má 31 dní, ne 30.` : 'Přepočítej, kolik dní zbývá do konce měsíce.', first.days === 31 ? `Careful, ${first.en} has 31 days, not 30.` : 'Check how many days are left to the end of the month.'),
      slip(left, `Tolik dní zbývá jen do konce měsíce. Přidej ještě ${end}.`, `That is only until the end of the month. Add ${end} more.`),
      slip(end, 'Ještě přidej dny, které zbývají do konce měsíce.', 'Add the days that are left to the end of the month.'),
      slip(start - end, 'Data se takhle neodečítají, je mezi nimi konec měsíce.', 'You cannot subtract the dates like that, the end of the month lies between them.'),
      slip(answer + 2, 'Přepočítej to ještě jednou, den po dni.', 'Count once more, day by day.'),
    ],
    hints: [
      say('Nejdřív dojdi na konec měsíce. Kolik dní to je?', 'First go to the end of the month. How many days is that?'),
      say(`${first.days} − ${start} = ${left}. A pak ještě ${count(end, NOUNS.day)} v dalším měsíci.`, `${first.days} − ${start} = ${left}. And then ${countEn(end, NOUNS.day)} in the next month.`, monthBars(left, end, '?')),
    ],
    solution: say(`${left} + ${end} = ${answer}. Bude to za ${count(answer, NOUNS.day, 'acc')}.`, `${left} + ${end} = ${answer}. It is in ${countEn(answer, NOUNS.day)}.`, monthBars(left, end, String(answer))),
  };
}

const STAMPS = ['Výstava známek je otevřená každý den', 'The exhibition of stamps is open every day', 'Kolik dní je výstava otevřená?', 'How many days is it open?'] as const;
const SLEDGE = ['Poštovní saně jezdí každý den', 'The mail sledge runs every day', 'Kolik dní saně jezdí?', 'How many days does it run?'] as const;

/** Both the first and the last day count. */
export function howManyDays(rng: Rng): Problem {
  const { first, second, start, end, left } = turnOfMonth(rng);
  const answer = left + 1 + end;
  const [size, sizeEn] = lengthOf(first);
  // Sledges need snow.
  const [what, whatEn, last, lastEn] = rng.pick(first.winter ? [STAMPS, SLEDGE] : [STAMPS]);
  return {
    key: `od ${start}. ${first.gen} do ${end}. ${second.gen}`,
    story: t(`${what} od ${start}. ${first.gen} do ${end}. ${second.gen}. Počítá se první i poslední den. ${size}`, `${whatEn} from ${start} ${first.en} to ${end} ${second.en}. The first and the last day both count. ${sizeEn}`),
    prompt: t(last, lastEn),
    claim: (n) => t(`Dohromady ${verb(n, 'je', 'jsou')} to ${count(n, NOUNS.day)}.`, `That is ${countEn(n, NOUNS.day)} altogether.`),
    answer,
    near: [],
    slips: [
      slip(answer - 1, `Počítá se i ${start}. ${first.gen}, a ten tady chybí.`, `${start} ${first.en} counts, too, and it is missing here.`),
      slip(answer + 1, 'Jeden den je tu navíc. Přepočítej dny v prvním měsíci.', 'There is one day too many. Check the days of the first month.'),
      slip(left + 1, `To jsou jen dny v prvním měsíci. Přidej ještě ${end}.`, `Those are only the days of the first month. Add ${end} more.`),
      slip(end, 'To jsou jen dny ve druhém měsíci.', 'Those are only the days of the second month.'),
      slip(start - end, 'Data se takhle neodečítají, je mezi nimi konec měsíce.', 'You cannot subtract the dates like that, the end of the month lies between them.'),
      slip(answer + 2, 'Přepočítej to ještě jednou, den po dni.', 'Count once more, day by day.'),
    ],
    hints: [
      say(`Kolik dní to je od ${start}. do ${first.days}. ${first.gen}? Počítej i ten první.`, `How many days is it from ${start} to ${first.days} ${first.en}? Count the first one, too.`),
      say(`V prvním měsíci je to ${count(left + 1, NOUNS.day)}. Ve druhém ${count(end, NOUNS.day)}.`, `In the first month it is ${countEn(left + 1, NOUNS.day)}. In the second one ${countEn(end, NOUNS.day)}.`, monthBars(left + 1, end, '?')),
    ],
    solution: say(`${left + 1} + ${end} = ${answer}. Je to ${count(answer, NOUNS.day)}.`, `${left + 1} + ${end} = ${answer}. That is ${countEn(answer, NOUNS.day)}.`, monthBars(left + 1, end, String(answer))),
  };
}

export function dateAfter(rng: Rng): Problem {
  const { first, second, start, end, left } = turnOfMonth(rng);
  const later = left + end;
  const [size, sizeEn] = lengthOf(first);
  return {
    key: `${start}. ${first.gen} a ${later} dní`,
    story: t(`Dnes je ${start}. ${first.gen}. Za ${count(later, NOUNS.day, 'acc')} přijede poštovní vlak. ${size}`, `Today is ${start} ${first.en}. The mail train comes in ${countEn(later, NOUNS.day)}. ${sizeEn}`),
    prompt: t(`Kolikátého ${second.gen} vlak přijede?`, `On which day of ${second.en} does the train come?`),
    claim: (n) => t(`Vlak přijede ${n}. ${second.gen}.`, `The train comes on ${n} ${second.en}.`),
    answer: end,
    label: (n) => `${n}.`,
    max: second.days,
    near: [],
    slips: [
      slip(end + 1, 'O den vedle. První den je až zítřek.', 'One day off. The first day is tomorrow.'),
      slip(end - 1, first.days === 31 ? `Pozor, ${first.nom} má 31 dní, ne 30.` : 'O den vedle. Přepočítej, kolik dní zbývá do konce měsíce.', first.days === 31 ? `Careful, ${first.en} has 31 days, not 30.` : 'One day off. Check how many days are left to the end of the month.'),
      later !== end && slip(later, `Za ${count(later, NOUNS.day, 'acc')} neznamená ${ordinal(later, 'genM')}. Nejdřív musí skončit první měsíc.`, `In ${countEn(later, NOUNS.day)} does not mean on day ${later}. The first month has to end before that.`),
      slip(end + 2, 'Přepočítej to ještě jednou, den po dni.', 'Count once more, day by day.'),
      left !== end && slip(left, 'Tolik dní zbývá do konce prvního měsíce. Kolik jich ještě přijde potom?', 'That many days are left in the first month. How many come after that?'),
    ],
    hints: [
      say('Kolik dní zbývá do konce měsíce?', 'How many days are left to the end of the month?'),
      say(`Do konce měsíce ${verb(left, 'zbývá', 'zbývají')} ${count(left, NOUNS.day)}. Kolik jich ${outOf(later)} ${later} ještě zůstane?`, `${countEn(left, NOUNS.day)} are left to the end of the month. How many of the ${later} remain?`, bars(row([piece(left), asked(end)], String(later)))),
    ],
    solution: say(`${later} − ${left} = ${end}. Vlak přijede ${end}. ${second.gen}.`, `${later} − ${left} = ${end}. The train comes on ${end} ${second.en}.`, bars(row([piece(left), piece(end, 'b')], String(later)))),
  };
}

/** Every seven days it is the same day of the week. */
export function weekdayLater(rng: Rng): Named {
  const month = rng.pick(YEAR);
  const [start, first] = [rng.int(1, 6), rng.int(0, 6)];
  const later = rng.pick([6, 7, 8, 9, 13, 14, 15, 16, 20, 21, 22].filter((days) => start + days <= month.days));
  const [today, right] = [dayAt(first), dayAt(first + later)];
  const near = Math.round(later / 7) * 7;
  const weeks = range(1, near / 7).map(() => piece(7));
  const again: readonly [string, string] = [`Po ${near} dnech je zase ${today.name}, a to ${start + near}. ${month.gen}.`, `After ${near} days it is ${today.en} again, on ${start + near} ${month.en}.`];
  const wrong = [1, 6, 7 - (later % 7), 2].map((off) => dayAt(first + later + off)).filter((day) => day !== right);
  return {
    key: `${start}. ${today.name} ${later}`,
    story: t(`Dnes je ${today.name} ${start}. ${month.gen}.`, `Today is ${today.name} (${today.en}), ${start} ${month.en}.`),
    prompt: t(`Který den v týdnu bude ${start + later}. ${month.gen}?`, `What day of the week will ${start + later} ${month.en} be?`),
    claim: (label) => t(`Dne ${start + later}. ${month.gen} bude ${label}.`, `${start + later} ${month.en} will be a ${(WEEK.find((day) => day.name === label) as Weekday).en}.`),
    right: right.name,
    wrong: [...new Set(wrong)].map(({ name: label }) => ({ label, why: t(`Každých 7 dní je zase ${today.name}. Zkus to spočítat od ${start + near}. ${month.gen}.`, `Every 7 days it is ${today.en} again. Count from ${start + near} ${month.en}.`) })),
    hints: [
      say(`Za 7 dní je zase stejný den v týdnu. Kdy bude příště ${today.name}?`, `In 7 days it is the same day of the week again. In Czech the days are ${WEEK.map((day) => day.name).join(', ')}.`),
      later === near
        ? say(`Kolik celých týdnů je ${later} dní? Zbude nějaký den?`, `How many whole weeks are in ${later} days? Is any day left over?`)
        : later > near
          ? say(`${again[0]} Kolik dní ještě zbývá?`, `${again[1]} How many days are left?`, bars(row([...weeks, asked(later - near + 1)], String(later))))
          : say(`${again[0]} Ty hledáš den předtím.`, `${again[1]} You are looking for the day before.`, bars(row(weeks, String(near)))),
    ],
    solution: say(
      later === near ? `${near} dní jsou celé týdny, takže bude zase ${today.name}.` : `${capital(today.name)} bude ${start + near}. ${month.gen}. O ${count(Math.abs(later - near), NOUNS.day, 'acc')} ${later > near ? 'později' : 'dřív'} je ${right.name}.`,
      later === near ? `${near} days are whole weeks, so it will be ${today.en} again.` : `${start + near} ${month.en} is a ${today.en}. ${countEn(Math.abs(later - near), NOUNS.day)} ${later > near ? 'later' : 'earlier'} it is ${right.en}.`,
    ),
  };
}
