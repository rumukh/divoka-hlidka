/** written.add: adding and subtracting in columns, with carries, a missing digit, three numbers. */

import { NOUNS, count, figure, num, verb } from '../czech';
import type { Noun } from '../czech';
import { countEn } from '../english';
import type { ColumnFigure, Generator, Rng, Text, Tier } from '../types';
import { CHILDREN, KRIKLA, RAZITKO, ZRZKA, toWhom } from './cast';
import { adding, firstCarry, noted, onPaper, onlyRows, subtracting } from './columns';
import type { Work } from './columns';
import { digitsOf, fromDigits, like, placeName } from './digits';
import { chance, pose, range, say, slip, sum, t, weighted } from './kit';
import type { Problem, Slip } from './kit';

const SKILL = 'written.add';

const HIGHEST: Record<Tier, number> = { 1: 1000, 2: 10_000, 3: 100_000 };

/** A wrong letterbox may carry a longer number: two digits under one column. */
export const columns: Generator = (tier, mechanic, rng) => pose(SKILL, tier, mechanic, rng, { max: HIGHEST[tier] * (mechanic === 'pick' ? 10 : 1), ...problem(tier, rng) });

const problem = (tier: Tier, rng: Rng): Problem =>
  tier === 3
    ? weighted(rng, [[missingDigit, 4], [three, 3], [(r: Rng) => (chance(r, 0.5) ? plus(3, r) : minus(3, r)), 4]])(rng)
    : chance(rng, 0.5) ? plus(tier, rng) : minus(tier, rng);

const digit = (n: number, at: number): number => digitsOf(n)[at] ?? 0;
const carriesIn = ({ carry }: Work): number[] => carry.flatMap((each, at) => (each > 0 && at > 0 ? [at - 1] : []));

/** The first column in which there is something to do: prices and distances end in zeros. */
const start = (a: number, b: number): number => Math.max(0, range(0, 5).findIndex((at) => digit(a, at) + digit(b, at) > 0));
/** How a calculation begins, before the first question. */
const begin = (told: boolean, at: number): Text => ({
  cs: `${told ? 'Napiš si čísla pod sebe. ' : ''}${at === 0 ? 'Začni od jednotek' : `Na konci jsou nuly. Začni na místě ${placeName(at).cs}`}`,
  en: `${told ? 'Write the numbers under each other. ' : ''}${at === 0 ? 'Begin with the ones' : `There are zeros at the end. Begin in the place of the ${placeName(at).en}`}`,
});

/** "6 + 7", with the one that came from the right */
const column = (digits: readonly number[], carried: number): string => [...digits, ...(carried ? [carried] : [])].join(' + ');

// ---------------------------------------------------------------------------------------------
// Little stories
// ---------------------------------------------------------------------------------------------

type Frame = Pick<Problem, 'story' | 'prompt' | 'claim'>;

const bare = (text: string): Frame => ({
  prompt: t(`Kolik je ${text}?`, `What is ${text}?`),
  claim: (value) => t(`${text} = ${num(value)}`, `${text} = ${num(value)}`),
});

const frame = (story: Text, prompt: Text, claim: Frame['claim']): Frame => ({ story, prompt, claim });

function plusStory(rng: Rng, tier: Tier, a: number, b: number): Frame {
  const things = (thing: Noun) => (n: number): readonly [string, string] => [count(n, thing), countEn(n, thing)];
  const letters = things(NOUNS.letter);
  if (tier === 3) {
    return rng.pick([
      frame(
        t(`Pošta v dubu prodala na podzim známky za ${num(a)} Kč a v zimě za ${num(b)} Kč.`, `The post office in the oak sold stamps for ${num(a)} Kč in autumn and for ${num(b)} Kč in winter.`),
        t('Kolik korun to je dohromady?', 'How many crowns is that together?'),
        (n) => t(`Dohromady je to ${num(n)} Kč.`, `Together that is ${num(n)} Kč.`),
      ),
      frame(
        t(`Poštovní vůz najel loni ${num(a)} km a letos ${num(b)} km.`, `The mail coach travelled ${num(a)} km last year and ${num(b)} km this year.`),
        t('Kolik kilometrů to je za oba roky?', 'How many kilometres is that in both years?'),
        (n) => t(`Za oba roky je to ${num(n)} km.`, `In both years that is ${num(n)} km.`),
      ),
    ]);
  }
  return rng.pick([
    frame(
      t(`Ráno přišlo na poštu ${letters(a)[0]}, odpoledne ještě ${num(b)}.`, `${letters(a)[1]} came to the post office in the morning, and ${num(b)} more in the afternoon.`),
      t('Kolik dopisů přišlo za celý den?', 'How many letters came during the whole day?'),
      (n) => t(`Za celý den přišlo ${letters(n)[0]}.`, `${letters(n)[1]} came during the whole day.`),
    ),
    frame(
      t(`V modrém pytli je ${things(NOUNS.postcard)(a)[0]}, v zeleném ${num(b)}.`, `There are ${things(NOUNS.postcard)(a)[1]} in the blue sack and ${num(b)} in the green one.`),
      t('Kolik pohlednic je v obou pytlích?', 'How many postcards are in both sacks?'),
      (n) => t(`V obou pytlích je ${things(NOUNS.postcard)(n)[0]}.`, `There are ${things(NOUNS.postcard)(n)[1]} in both sacks.`),
    ),
    frame(
      t(`${ZRZKA.name} má ve spižírně ${things(NOUNS.nut)(a)[0]}. Přidá k nim dalších ${num(b)}.`, `${ZRZKA.name} has ${things(NOUNS.nut)(a)[1]} in the pantry. She adds ${num(b)} more.`),
      t('Kolik oříšků tam bude?', 'How many nuts will be there?'),
      (n) => t(`Bude tam ${things(NOUNS.nut)(n)[0]}.`, `There will be ${things(NOUNS.nut)(n)[1]}.`),
    ),
  ]);
}

function minusStory(rng: Rng, tier: Tier, a: number, b: number): Frame {
  const child = rng.pick(CHILDREN);
  if (tier === 3) {
    return rng.pick([
      frame(
        t(`Oprava střechy stojí ${num(a)} Kč. Pošta už má ${num(b)} Kč.`, `Mending the roof costs ${num(a)} Kč. The post office already has ${num(b)} Kč.`),
        t('Kolik korun ještě chybí?', 'How many crowns are still missing?'),
        (n) => t(`Ještě chybí ${num(n)} Kč.`, `${num(n)} Kč are still missing.`),
      ),
      frame(
        t(`Vlak má letos ujet ${num(a)} km. Zatím má za sebou ${num(b)} km.`, `The train is to travel ${num(a)} km this year. So far it has done ${num(b)} km.`),
        t('Kolik kilometrů ještě zbývá?', 'How many kilometres are left?'),
        (n) => t(`Ještě zbývá ${num(n)} km.`, `${num(n)} km are left.`),
      ),
    ]);
  }
  return rng.pick([
    frame(
      t(`Na poště leželo ${count(a, NOUNS.letter)}. Dopoledne se jich rozneslo ${num(b)}.`, `There were ${countEn(a, NOUNS.letter)} at the post office. In the morning ${num(b)} of them were delivered.`),
      t('Kolik dopisů na poště zbylo?', 'How many letters were left at the post office?'),
      (n) => t(`Na poště ${n > 1 && n < 5 ? 'zbyly' : 'zbylo'} ${count(n, NOUNS.letter)}.`, `${countEn(n, NOUNS.letter)} were left at the post office.`),
    ),
    frame(
      t(`Cesta k horám měří ${num(a)} m. ${KRIKLA.name} už má za sebou ${num(b)} m.`, `The way to the mountains is ${num(a)} m long. ${KRIKLA.name} has already done ${num(b)} m.`),
      t(`Kolik metrů ${toWhom(KRIKLA)} zbývá?`, 'How many metres are left?'),
      (n) => t(`${KRIKLA.dat} ještě ${verb(n, 'zbývá', 'zbývají')} ${num(n)} m.`, `${num(n)} m are left.`),
    ),
    frame(
      t(`Do alba se vejde ${count(a, NOUNS.stamp)}. ${RAZITKO.name} jich tam má ${num(b)}.`, `${countEn(a, NOUNS.stamp)} fit into the album. ${RAZITKO.name} has ${num(b)} in it.`),
      t('Kolik známek se tam ještě vejde?', 'How many more stamps fit in?'),
      (n) => t(`Vejde se tam ještě ${count(n, NOUNS.stamp)}.`, `${countEn(n, NOUNS.stamp)} more fit in.`),
    ),
    frame(
      t(`${child.name} čte knihu, která má ${num(a)} stran. Zatím je na straně ${num(b)}.`, `${child.name} is reading a book with ${num(a)} pages and is on page ${num(b)} now.`),
      t('Kolik stran ještě zbývá?', 'How many pages are left?'),
      (n) => t(`Ještě ${verb(n, 'zbývá', 'zbývají')} ${count(n, NOUNS.side)}.`, `${num(n)} pages are left.`),
    ),
  ].slice(0, a < 1000 ? 4 : 3));
}

// ---------------------------------------------------------------------------------------------
// Two numbers
// ---------------------------------------------------------------------------------------------

/** Three-digit numbers with one carry at tier 1, more of everything later. */
function numbersFor(tier: Tier, rng: Rng, minus: boolean): [number, number] {
  const [low, high] = tier === 1 ? [104, 899] : tier === 2 ? rng.pick([[104, 899], [1040, 8999], [1040, 8999]] as const) : [2050, 79_900];
  for (;;) {
    // A zero in the upper number is where borrowing gets hard.
    let a = minus && tier === 2 && chance(rng, 0.45) ? like(rng, rng.pick(['x00', 'x00x', 'xx00', 'x0x0', 'x000'])) : rng.int(low, high);
    let b = tier === 1 && chance(rng, 0.2) ? rng.int(14, 98) : rng.int(low, high);
    // Money and distances mostly end in zeros.
    if (tier === 3) [a, b] = [Math.round(a / 10) * 10, Math.round(b / 10) * 10];
    if (minus && (a - b < 15 || a - b < a / 20)) continue;
    if (!minus && a + b >= HIGHEST[tier]) continue;
    const { length } = carriesIn(minus ? subtracting(a, b) : adding(a, b));
    if (tier === 1 ? length === 1 : length >= 2) return [a, b];
  }
}

/** Two digits below one column: 348 + 126 becomes 4 614. */
const sideBySide = ({ total }: Work): number => Number(total.slice().reverse().join(''));

function plus(tier: Tier, rng: Rng): Problem {
  const [a, b] = numbersFor(tier, rng, false);
  const answer = a + b;
  const text = `${num(a)} + ${num(b)}`;
  const work = adding(a, b);
  const carried = carriesIn(work);
  const first = firstCarry(work);
  const told = chance(rng, tier === 3 ? 0.8 : 0.35);
  const { cs: name, en: nameEn } = placeName(first);
  const equation = (at: number): string => `${column([digit(a, at), digit(b, at)], work.carry[at] as number)} = ${work.total[at]}`;
  const forgot = (at: number): Slip =>
    slip(answer - 10 ** (at + 1), `Na místě ${placeName(at).cs} vyšlo ${work.total[at]}. Jednička z toho patří ke sloupci vlevo, a tady chybí.`, `The ${placeName(at).en} made ${work.total[at]}. The one in it belongs to the column on the left, and it is missing here.`);
  const idle = range(1, work.digit.length - 1).filter((at) => work.carry[at] === 0);
  const without = range(0, work.digit.length - 1).map((at) => (digit(a, at) + digit(b, at)) % 10);
  const from = start(a, b);
  return {
    key: text,
    ...(told ? plusStory(rng, tier, a, b) : bare(text)),
    ...(told ? {} : { figure: onlyRows('+', [a, b]), shown: (value: number) => onlyRows('+', [a, b], value) }),
    answer,
    near: [],
    slips: [
      forgot(first),
      carried.length > 1 && slip(fromDigits(without), 'Ani jedna jednička tu nepřešla do dalšího sloupce.', 'Not a single one was carried to the next column here.'),
      ...carried.slice(1).map(forgot),
      idle.length > 0 && slip(answer + 10 ** (idle[0] as number), `Na místo ${placeName(idle[0] as number).cs} nic nepřešlo, a přesto je tu o jednu více.`, `Nothing was carried to the place of the ${placeName(idle[0] as number).en}, but there is one too many.`),
      a - b > 0 && a - b < answer / 2 && slip(a - b, 'Tohle vyjde, když se čísla odečtou. Tady se ale sčítá.', 'That is what you get by subtracting. But here you add.'),
      tier < 3 && slip(sideBySide(work), 'Pod jeden sloupec patří jen jedna číslice. Druhá přejde doleva.', 'Only one digit belongs below a column. The other one goes to the left.'),
      ...[1, -1].map((off) => slip(answer + off * 10 ** first, `Přepočítej místo ${name}: kolik je ${column([digit(a, first), digit(b, first)], work.carry[first] as number)}?`, `Check the place of the ${nameEn}: what is ${column([digit(a, first), digit(b, first)], work.carry[first] as number)}?`)),
    ],
    hints: [
      say(`${begin(told, from).cs}: kolik je ${digit(a, from)} + ${digit(b, from)}?`, `${begin(told, from).en}: what is ${digit(a, from)} + ${digit(b, from)}?`, onPaper('+', [a, b], work, from, from)),
      say(
        `Na místě ${name} vyjde ${equation(first)}. Napiš ${noted(work.digit[first] as number)} a ${figure(1, 'acc')} přičti ke sloupci vlevo.`,
        `In the place of the ${nameEn} you get ${equation(first)}. Write ${work.digit[first]} and add the one to the column on the left.`,
        onPaper('+', [a, b], work, first + 1, first + 1),
      ),
    ],
    solution: say(`${text} = ${num(answer)}.`, `${text} = ${num(answer)}.`, onPaper('+', [a, b], work)),
  };
}

function minus(tier: Tier, rng: Rng): Problem {
  const [a, b] = numbersFor(tier, rng, true);
  const answer = a - b;
  const text = `${num(a)} − ${num(b)}`;
  const work = subtracting(a, b);
  const borrowed = carriesIn(work);
  const first = firstCarry(work);
  const told = chance(rng, tier === 3 ? 0.8 : 0.35);
  const [upper, lower] = [digit(a, first), digit(b, first)];
  const { cs: name, en: nameEn } = placeName(first);
  const forgot = (at: number): Slip =>
    slip(answer + 10 ** (at + 1), `Půjčená jednička se tu nevrátila. Přičti ji na místě ${placeName(at + 1).cs} ke spodní číslici.`, `The one that was borrowed has not come back. Add it to the lower digit in the place of the ${placeName(at + 1).en}.`);
  const idle = range(1, work.digit.length - 1).filter((at) => work.carry[at] === 0 && (work.digit[at] as number) > 0);
  const turned = fromDigits(digitsOf(a).map((each, at) => Math.abs(each - digit(b, at))));
  const from = start(a, b);
  return {
    key: text,
    ...(told ? minusStory(rng, tier, a, b) : bare(text)),
    ...(told ? {} : { figure: onlyRows('−', [a, b]), shown: (value: number) => onlyRows('−', [a, b], value) }),
    answer,
    near: [],
    slips: [
      slip(turned, `Od ${upper} se ${lower} odečíst nedá a prohodit je nejde. Půjč si jednu zleva.`, `You cannot take ${lower} from ${upper}, and swapping them does not help. Borrow one from the left.`),
      forgot(first),
      ...borrowed.slice(1).map(forgot),
      borrowed.length > 1 && slip(answer + sum(borrowed.map((at) => 10 ** (at + 1))), 'Ani jedna půjčená jednička se tu nevrátila ke spodní číslici.', 'None of the borrowed ones has come back to the lower digits.'),
      idle.length > 0 && slip(answer - 10 ** (idle[0] as number), `Na místě ${placeName(idle[0] as number).cs} se nic nevracelo, a přesto je tu o jednu méně.`, `Nothing had to come back in the place of the ${placeName(idle[0] as number).en}, but there is one too few.`),
      ...[-1, 1].map((off) => slip(answer + off * 10 ** first, `Přepočítej místo ${name}: ${lower} a kolik je ${upper + 10}?`, `Check the place of the ${nameEn}: ${lower} and what makes ${upper + 10}?`)),
      tier < 3 && slip(a + b, 'Tohle vyjde, když se čísla sečtou. Tady se ale odčítá.', 'That is what you get by adding. But here you subtract.'),
    ],
    hints: [
      first === from
        ? say(
            `${begin(told, from).cs}. Od ${upper} se ${lower} odečíst nedá, tak si půjč: ${lower} a kolik je ${upper + 10}?`,
            `${begin(told, from).en}. You cannot take ${lower} from ${upper}, so borrow: ${lower} and what makes ${upper + 10}?`,
            onPaper('−', [a, b], work, from, from),
          )
        : say(`${begin(told, from).cs}: ${digit(b, from)} a kolik je ${digit(a, from)}?`, `${begin(told, from).en}: ${digit(b, from)} and what makes ${digit(a, from)}?`, onPaper('−', [a, b], work, from, from)),
      say(
        `Na místě ${name}: ${lower} + ${work.digit[first]} = ${upper + 10}. Napiš ${noted(work.digit[first] as number)} a půjčenou jedničku přičti vlevo ke spodní číslici.`,
        `In the place of the ${nameEn}: ${lower} + ${work.digit[first]} = ${upper + 10}. Write ${work.digit[first]} and add the borrowed one to the lower digit on the left.`,
        onPaper('−', [a, b], work, first + 1, first + 1),
      ),
    ],
    solution: say(`${text} = ${num(answer)}. Zkouška: ${num(answer)} + ${num(b)} = ${num(a)}.`, `${text} = ${num(answer)}. Check: ${num(answer)} + ${num(b)} = ${num(a)}.`, onPaper('−', [a, b], work)),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 3: three numbers, a missing digit
// ---------------------------------------------------------------------------------------------

function three(rng: Rng): Problem {
  let terms: number[];
  let work: Work;
  do {
    terms = [rng.int(105, 899), rng.int(chance(rng, 0.3) ? 25 : 105, 899), rng.int(105, 899)];
    work = adding(...terms);
  } while (!work.carry.slice(1, 3).includes(2));
  const answer = sum(terms);
  const text = terms.map(num).join(' + ');
  const [a, b, c] = terms as [number, number, number];
  const at = work.carry.indexOf(2) - 1;
  const { cs: name, en: nameEn } = placeName(at);
  const told = chance(rng, 0.4);
  const equation = `${column(terms.map((n) => digit(n, at)), work.carry[at] as number)} = ${work.total[at]}`;
  return {
    key: text,
    ...(told
      ? frame(
          t(`Do vlaku se nakládají tři pytle. V prvním je ${num(a)} dopisů, ve druhém ${num(b)} a ve třetím ${num(c)}.`, `Three sacks are loaded onto the train. There are ${num(a)} letters in the first, ${num(b)} in the second and ${num(c)} in the third.`),
          t('Kolik dopisů to je dohromady?', 'How many letters is that together?'),
          (n) => t(`Dohromady je to ${count(n, NOUNS.letter)}.`, `Together that is ${countEn(n, NOUNS.letter)}.`),
        )
      : { ...bare(text), figure: onlyRows('+', terms), shown: (value: number) => onlyRows('+', terms, value) }),
    answer,
    near: [],
    slips: [
      slip(answer - 10 ** (at + 1), `Na místě ${name} vyšlo ${work.total[at]}. Doleva tedy přejde dvojka, ne jednička.`, `The ${nameEn} made ${work.total[at]}. So a two is carried to the left, not a one.`),
      slip(answer - 2 * 10 ** (at + 1), `Na místě ${name} vyšlo ${work.total[at]}. Dvojka z toho patří ke sloupci vlevo, a tady chybí.`, `The ${nameEn} made ${work.total[at]}. The two in it belongs to the column on the left, and it is missing here.`),
      slip(a + b, 'Třetí číslo tu chybí. Sečti všechna tři.', 'The third number is missing here. Add all three.'),
      slip(fromDigits(range(0, 2).map((i) => sum(terms.map((n) => digit(n, i))) % 10)) + (Math.floor(sum(terms.map((n) => digit(n, 2))) / 10) * 1000), 'Nic tu nepřešlo do dalšího sloupce.', 'Nothing was carried to the next column here.'),
      slip(answer + 10 ** (at + 1), `Doleva přešla jen dvojka. Na místě ${placeName(at + 1).cs} je tu o jednu více.`, `Only a two was carried. There is one too many in the place of the ${placeName(at + 1).en}.`),
    ],
    hints: [
      say(`${begin(told, 0).cs} a sečti všechny tři: ${terms.map((n) => digit(n, 0)).join(' + ')}.`, `${begin(told, 0).en} and add all three: ${terms.map((n) => digit(n, 0)).join(' + ')}.`, onlyRows('+', terms, undefined, 0)),
      say(`Na místě ${name} vyjde ${equation}. Napiš ${noted(work.digit[at] as number)} a ${figure(2, 'acc')} přičti vlevo.`, `In the place of the ${nameEn} you get ${equation}. Write ${work.digit[at]} and add the two on the left.`, onPaper('+', terms, work, at + 1, at + 1)),
    ],
    solution: say(`${text} = ${num(answer)}.`, `${text} = ${num(answer)}.`, onPaper('+', terms, work)),
  };
}

/** 4□6 + 257 = 743 */
function missingDigit(rng: Rng): Problem {
  const minus = chance(rng, 0.35);
  for (;;) {
    const [x, y] = [rng.int(105, 899), rng.int(105, 899)];
    const whole = x + y;
    const work = adding(x, y);
    const at = rng.int(0, String(whole).length - 1);
    // Below the line of a sum, or in one of the two numbers above it; a subtraction is the same sum read upwards.
    const lines = minus ? [whole, y, x] : [x, y, whole];
    const row = rng.int(0, 2);
    const hidden = lines[row] as number;
    const answer = digit(hidden, at);
    if (whole > 999 && minus) continue;
    if (answer === 0 || at >= String(hidden).length || (at === String(hidden).length - 1 && at === 3)) continue;
    // Something has to be carried into this column or out of it.
    if (!work.carry[at] && !work.carry[at + 1]) continue;
    const write = (n: number, gap: string): string => [...String(n)].map((each, i, all) => (all.length - 1 - i === at ? gap : each)).join('');
    const withGap = (gap: string): ColumnFigure => {
      const shown = lines.map((n, i) => (i === row ? write(n, gap) : String(n)));
      return { kind: 'column', sign: minus ? '−' : '+', rows: shown.slice(0, 2), result: shown[2] as string };
    };
    const [dx, dy] = [digit(x, at), digit(y, at)];
    const into = work.carry[at] as number;
    const made = work.total[at] as number;
    const { cs: name, en: nameEn } = placeName(at);
    const isSum = hidden === whole && (minus ? row === 0 : row === 2);
    // The other number of the sum when one of them has the gap.
    const other = isSum ? 0 : row === (minus ? 2 : 0) ? y : x;
    const left = column([dx, dy], into);
    const wrong = (value: number): Slip => {
      const tried = Number(write(hidden, String(value)));
      return isSum
        ? slip(value, `Na místě ${name} je ${left}. Přepočítej to ještě jednou.`, `In the place of the ${nameEn} there is ${left}. Count again.`)
        : slip(value, `Zkouška: ${tried} + ${other} = ${num(tried + other)}. Má ale vyjít ${num(whole)}.`, `Check it: ${tried} + ${other} = ${num(tried + other)}. But it should make ${num(whole)}.`);
    };
    const forgot = isSum ? answer - 1 : answer + 1;
    const near = rng.shuffle(range(1, 9).filter((value) => value !== answer));
    return {
      key: `chybí ${withGap('□').rows.join(minus ? ' − ' : ' + ')} = ${withGap('□').result}`,
      prompt: t('Ve výpočtu chybí jedna číslice. Která to je?', 'One digit of the calculation is missing. Which one is it?'),
      figure: withGap('□'),
      claim: (value) => t(`Ve výpočtu chybí číslice ${value}.`, `The missing digit of the calculation is ${value}.`),
      answer,
      max: 9,
      near: [],
      slips: [
        into > 0 && slip(forgot, `Na místo ${name} ještě přešla jednička ze sloupce vpravo.`, `A one has been carried to the place of the ${nameEn} from the column on the right.`),
        !isSum && (work.carry[at + 1] as number) > 0 && wrong(Math.abs(digit(whole, at) - digit(other, at))),
        ...near.map(wrong),
      ],
      hints: [
        at === 0
          ? say('Dívej se na sloupec s okénkem. Je úplně vpravo, takže do něj nic nepřešlo.', 'Look at the column with the gap. It is on the very right, so nothing was carried into it.', { ...withGap('□'), mark: at })
          : say('Dívej se na sloupec s okénkem. Přešlo do něj něco ze sloupce vpravo?', 'Look at the column with the gap. Was anything carried into it from the right?', { ...withGap('□'), mark: at }),
        isSum
          ? say(`Ve sloupci je ${left}. Která číslice patří na místo ${name}?`, `In the column there is ${left}. Which digit belongs in the place of the ${nameEn}?`)
          : say(`Ve sloupci má vyjít ${made}: ${column([digit(other, at)], into)} + □ = ${made}.`, `The column should make ${made}: ${column([digit(other, at)], into)} + □ = ${made}.`),
      ],
      solution: say(`${left} = ${made}, takže chybí ${answer}.`, `${left} = ${made}, so ${answer} is missing.`, { ...withGap(String(answer)), mark: at }),
    };
  }
}
