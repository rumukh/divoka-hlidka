/** written.times: multiplying in parts, on paper with carries, and by whole tens. */

import { NOUNS, count, figure, from, num, times } from '../czech';
import { countEn, timesEn } from '../english';
import type { ExprFigure, Generator, Rng, Text, Tier } from '../types';
import { CHILDREN } from './cast';
import { firstCarry, multiplying, noted, onPaper, onlyRows } from './columns';
import { digitsOf, fromDigits, placeName } from './digits';
import { asked, bars, capital, chance, expr, line, piece, pose, range, row, say, slip, t, weighted } from './kit';
import type { Problem, Slip } from './kit';

const SKILL = 'written.times';

const HIGHEST: Record<Tier, number> = { 1: 1000, 2: 10_000, 3: 100_000 };

export const product: Generator = (tier, mechanic, rng) => pose(SKILL, tier, mechanic, rng, { max: HIGHEST[tier], ...problem(tier, rng) });

const problem = (tier: Tier, rng: Rng): Problem =>
  tier === 1 ? inParts(rng) : tier === 2 ? inColumns(rng, 3) : weighted(rng, [[(r: Rng) => inColumns(r, 4), 4], [byTens, 5]])(rng);

type Frame = Pick<Problem, 'story' | 'prompt' | 'claim'>;

const bare = (text: string): Frame => ({
  prompt: t(`Kolik je ${text}?`, `What is ${text}?`),
  claim: (value) => t(`${text} = ${num(value)}`, `${text} = ${num(value)}`),
});

/** Several equal amounts: `each` letters in every one of `howMany` sacks. */
function story(rng: Rng, howMany: number, each: number): Frame {
  const child = rng.pick(CHILDREN);
  const scenes: { fits: boolean; story: Text; prompt: Text; claim: Frame['claim'] }[] = [
    {
      fits: howMany < 10 && each < 1000,
      story: t(`Na poštu přivezli ${count(howMany, NOUNS.sack, 'acc')}. V každém je ${count(each, NOUNS.letter)}.`, `${countEn(howMany, NOUNS.sack)} came to the post office. There are ${countEn(each, NOUNS.letter)} in each.`),
      prompt: t('Kolik dopisů to je dohromady?', 'How many letters is that together?'),
      claim: (n) => t(`Dohromady je to ${count(n, NOUNS.letter)}.`, `Together that is ${countEn(n, NOUNS.letter)}.`),
    },
    {
      fits: howMany < 7 && each > 30 && each < 400,
      story: t(`Jízdenka na lanovku stojí ${each} Kč. ${child.name} jich kupuje ${howMany}.`, `A ticket for the cable car costs ${each} Kč. ${child.name} buys ${howMany} of them.`),
      prompt: t('Kolik korun to bude stát?', 'How many crowns will that cost?'),
      claim: (n) => t(`Bude to stát ${num(n)} Kč.`, `That will cost ${num(n)} Kč.`),
    },
    {
      fits: each < 100,
      story: t(`Na jeden arch se vejde ${count(each, NOUNS.stamp)}. Razítko tiskne ${num(howMany)} ${howMany < 5 ? 'archy' : 'archů'}.`, `One sheet holds ${countEn(each, NOUNS.stamp)}. Razítko prints ${num(howMany)} sheets.`),
      prompt: t('Kolik známek vytiskne?', 'How many stamps does he print?'),
      claim: (n) => t(`Vytiskne ${count(n, NOUNS.stamp, 'acc')}.`, `He prints ${countEn(n, NOUNS.stamp)}.`),
    },
    {
      fits: each > 9 && each < 100,
      story: t(`Poštovní vůz ujede každý den ${num(each)} km. Jezdí ${count(howMany, NOUNS.day, 'acc')}.`, `The mail coach travels ${num(each)} km every day. It goes for ${countEn(howMany, NOUNS.day)}.`),
      prompt: t('Kolik kilometrů to je celkem?', 'How many kilometres is that in all?'),
      claim: (n) => t(`Celkem je to ${num(n)} km.`, `That is ${num(n)} km in all.`),
    },
    {
      fits: each > 1000,
      story: t(`Poštovní vlak má ${count(howMany, NOUNS.wagon, 'acc')}. V každém je ${count(each, NOUNS.parcel)}.`, `The mail train has ${countEn(howMany, NOUNS.wagon)}. There are ${countEn(each, NOUNS.parcel)} in each.`),
      prompt: t('Kolik balíků veze?', 'How many parcels does it carry?'),
      claim: (n) => t(`Veze ${count(n, NOUNS.parcel, 'acc')}.`, `It carries ${countEn(n, NOUNS.parcel)}.`),
    },
    {
      fits: each > 1000,
      story: t(`Vlak ujede za měsíc ${num(each)} km.`, `The train travels ${num(each)} km in a month.`),
      prompt: t(`Kolik kilometrů ujede za ${howMany} ${howMany < 5 ? 'měsíce' : 'měsíců'}?`, `How many kilometres does it travel in ${howMany} months?`),
      claim: (n) => t(`Za ${howMany} ${howMany < 5 ? 'měsíce' : 'měsíců'} ujede ${num(n)} km.`, `In ${howMany} months it travels ${num(n)} km.`),
    },
  ];
  const { fits: _, ...chosen } = rng.pick(scenes.filter(({ fits }) => fits));
  return chosen;
}

/** One group too few or too many. */
const groups = (n: number, factor: number): Slip[] =>
  (factor > 2 ? [-1, 1] : [1]).map((off) => slip((factor + off) * n, `Tohle je číslo ${num(n)} ${off < 0 ? 'jen' : 'už'} ${times(factor + off)}.`, `That is ${num(n)} ${off < 0 ? 'only ' : ''}${timesEn(factor + off)}.`));

// ---------------------------------------------------------------------------------------------
// Tier 1: 4 · 23 = 80 + 12
// ---------------------------------------------------------------------------------------------

function inParts(rng: Rng): Problem {
  let [n, factor] = [0, 0];
  do [n, factor] = [rng.int(12, 89), rng.int(2, 7)];
  while (n % 10 < 2 || n * factor > 400 || ((n % 10) * factor < 10 && chance(rng, 0.7)));
  const ones = n % 10;
  const tens = n - ones;
  const [large, small] = [tens * factor, ones * factor];
  const answer = n * factor;
  const text = chance(rng, 0.5) ? `${factor} · ${n}` : `${n} · ${factor}`;
  const [first, second] = [`${factor} · ${tens}`, `${factor} · ${ones}`];
  const told = chance(rng, 0.4);
  return {
    key: `${factor} · ${n}`,
    ...(told ? story(rng, factor, n) : bare(text)),
    answer,
    near: [],
    slips: [
      slip(large + ones, `Násobí se obě části. Jednotky tu zůstaly jen jednou: patří tam ${second}.`, `Both parts are multiplied. The ones were taken only once here: it should be ${second}.`),
      small > 9 && slip(Number(`${(tens / 10) * factor}${small}`), `Čísla ${large} a ${small} se sčítají, nepíšou se vedle sebe.`, `${large} and ${small} are added, not written side by side.`),
      slip(tens + small, `Násobí se obě části. Desítky tu zůstaly jen jednou: patří tam ${first}.`, `Both parts are multiplied. The tens were taken only once here: it should be ${first}.`),
      small > 9 && slip(large + (small % 10), `${second} = ${small}. Desítka z toho se tu ztratila.`, `${second} = ${small}. The ten in it got lost here.`),
      ...groups(n, factor).reverse(),
      slip(answer + 10, `Přepočítej součet: kolik je ${large} + ${small}?`, `Check the sum: what is ${large} + ${small}?`),
    ],
    hints: [
      say(`Rozděl si ${n} na ${tens} a ${ones}. Kolik je ${first} a kolik ${second}?`, `Split ${n} into ${tens} and ${ones}. What is ${first}, and what is ${second}?`, bars(row([asked(tens * 3, first), asked(Math.max(ones * 3, tens), second)], '?'))),
      say(`${first} = ${large} a ${second} = ${small}. Teď obě části sečti.`, `${first} = ${large} and ${second} = ${small}. Now add both parts.`, expr(`${first} = ${large}`, `${second} = ${small}`, `${large} + ${small} = □`)),
    ],
    solution: say(`${large} + ${small} = ${answer}.`, `${large} + ${small} = ${answer}.`, bars(row([piece(tens * 3, 'a', String(large)), piece(Math.max(ones * 3, tens), 'b', String(small))], String(answer)))),
  };
}

// ---------------------------------------------------------------------------------------------
// Tiers 2 and 3: on paper
// ---------------------------------------------------------------------------------------------

/** Every column without what comes from the right. */
const nothingCarried = (n: number, factor: number): number => {
  const digits = digitsOf(n);
  return fromDigits(digits.map((digit, at) => (at === digits.length - 1 ? digit * factor : (digit * factor) % 10)));
};

function inColumns(rng: Rng, length: 3 | 4): Problem {
  let [n, factor] = [0, 0];
  do {
    n = rng.int(10 ** (length - 1) + 2, 10 ** length - 1);
    // A zero inside gets lost easily.
    if (chance(rng, 0.3)) n = fromDigits(digitsOf(n).map((digit, at) => (at === length - 2 ? 0 : digit)));
    factor = rng.int(2, 9);
  } while (n * factor >= (length === 3 ? 6000 : 30_000) || multiplying(n, factor).carry.slice(1, length).filter((each) => each > 0).length < (length === 3 ? 1 : 2) || n % 10 === 0);
  const answer = n * factor;
  const text = `${num(n)} · ${factor}`;
  const work = multiplying(n, factor);
  const digits = digitsOf(n);
  const first = firstCarry(work);
  const carried = range(0, length - 2).filter((at) => (work.carry[at + 1] as number) > 0);
  const told = chance(rng, 0.4);
  const { cs: name, en: nameEn } = placeName(first);
  const hold = (at: number): number => work.carry[at + 1] as number;
  const forgot = (at: number): Slip =>
    slip(answer - hold(at) * 10 ** (at + 1), `Na místě ${placeName(at).cs} vyšlo ${work.total[at]}. ${capital(figure(hold(at)))} z toho patří doleva, a tady chybí.`, `The ${placeName(at).en} made ${work.total[at]}. The ${hold(at)} in it belongs to the left, and it is missing here.`);
  const zero = digits.findIndex((digit, at) => at > 0 && digit === 0);
  const last = digits.length - 1;
  return {
    key: text,
    ...(told ? story(rng, factor, n) : bare(text)),
    ...(told ? {} : { figure: onlyRows('·', [n, factor]), shown: (value: number) => onlyRows('·', [n, factor], value) }),
    answer,
    near: [],
    slips: [
      forgot(first),
      slip(nothingCarried(n, factor), 'Nic tu nepřešlo do dalšího sloupce.', 'Nothing was carried to the next column here.'),
      zero > 0 && slip(Number(String(n).replace('0', '')) * factor, `V čísle ${num(n)} se ztratila nula uprostřed. I ta má své místo.`, `The zero inside ${num(n)} got lost. It has a place of its own, too.`),
      slip(n - (digits[0] as number) + (digits[0] as number) * factor, `Násobit se musí všechny číslice, ne jen jednotky.`, 'All the digits have to be multiplied, not just the ones.'),
      ...carried.slice(1).map(forgot),
      slip(answer - (digits[last] as number) * 10 ** last, `Přepočítej místo ${placeName(last).cs}: kolik je ${factor} · ${digits[last]}?`, `Check the place of the ${placeName(last).en}: what is ${factor} · ${digits[last]}?`),
      ...groups(n, factor),
      slip(answer + 10 ** (first + 1), `Přepočítej, co přešlo na místo ${placeName(first + 1).cs}.`, `Check what was carried to the place of the ${placeName(first + 1).en}.`),
    ],
    hints: [
      say(
        `${told ? `Napiš si ${factor} pod ${num(n)}. ` : ''}Začni od jednotek: kolik je ${factor} · ${digits[0]}?`,
        `${told ? `Write ${factor} below ${num(n)}. ` : ''}Begin with the ones: what is ${factor} · ${digits[0]}?`,
        onPaper('·', [n, factor], work, 0, 0),
      ),
      say(
        `Na místě ${name}: ${factor} · ${digits[first]}${work.carry[first] ? ` + ${work.carry[first]}` : ''} = ${work.total[first]}. Napiš ${noted(work.digit[first] as number)} a ${figure(hold(first), 'acc')} přičti k dalšímu součinu.`,
        `In the place of the ${nameEn}: ${factor} · ${digits[first]}${work.carry[first] ? ` + ${work.carry[first]}` : ''} = ${work.total[first]}. Write ${work.digit[first]} and add ${hold(first)} to the next product.`,
        onPaper('·', [n, factor], work, first + 1, first + 1),
      ),
    ],
    solution: say(`${text} = ${num(answer)}.`, `${text} = ${num(answer)}.`, onPaper('·', [n, factor], work)),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 3: 24 · 30
// ---------------------------------------------------------------------------------------------

function byTens(rng: Rng): Problem {
  let [n, small] = [0, 0];
  do [n, small] = [rng.int(12, 89), rng.int(2, 9)];
  while (n % 10 < 2 || n * small > 500);
  const tens = 10 * small;
  const short = n * small;
  const answer = 10 * short;
  const [ones, front] = [n % 10, n - (n % 10)];
  const told = chance(rng, 0.4);
  const text = chance(rng, 0.7) ? `${n} · ${tens}` : `${tens} · ${n}`;
  const lines: ExprFigure = expr(`${n} · ${small} = ${short}`, `${n} · ${tens} = □`);
  const [large, rest] = [front * small, ones * small];
  return {
    key: `${n} · ${tens}`,
    ...(told ? story(rng, tens, n) : bare(text)),
    answer,
    near: [],
    slips: [
      slip(short, `Tolik je ${n} · ${small}. Nula ${from(tens)} ${tens} se tu ztratila.`, `That is ${n} · ${small}. The zero of ${tens} got lost here.`),
      rest > 9 && slip(10 * (large + (rest % 10)), `${small} · ${ones} = ${rest}. Desítka z toho se tu ztratila.`, `${small} · ${ones} = ${rest}. The ten in it got lost here.`),
      slip(front * tens + ones, `Tohle je ${front} · ${tens} + ${ones}. I jednotky se násobí číslem ${tens}.`, `That is ${front} · ${tens} + ${ones}. The ones are multiplied by ${tens}, too.`),
      slip(answer * 10, 'Jedna nula je tu navíc.', 'There is one zero too many.'),
      slip(n + tens, 'Tohle vyjde, když se čísla sečtou. Tady je ale krát.', 'That is what you get by adding. But this is times.'),
      slip(10 * n * (small - 1), `Tolik je ${n} · ${tens - 10}. Přepočítej to.`, `That is ${n} · ${tens - 10}. Count again.`),
      slip(10 * n * (small + 1), `Tolik je ${n} · ${tens + 10}. Přepočítej to.`, `That is ${n} · ${tens + 10}. Count again.`),
    ],
    hints: [
      say(`Zakryj nulu na konci čísla ${tens}. Kolik je ${n} · ${small}?`, `Cover the zero at the end of ${tens}. What is ${n} · ${small}?`, expr(line(`${n} · ${small}`), line(`${large} + ${rest}`))),
      say(`${n} · ${small} = ${short}. Číslo ${tens} je ale desetkrát větší než ${small}.`, `${n} · ${small} = ${short}. But ${tens} is ten times as much as ${small}.`, lines),
    ],
    solution: say(`${n} · ${small} = ${short}, takže ${n} · ${tens} = ${num(answer)}.`, `${n} · ${small} = ${short}, so ${n} · ${tens} = ${num(answer)}.`, expr(`${n} · ${small} = ${short}`, `${n} · ${tens} = ${num(answer)}`)),
  };
}
