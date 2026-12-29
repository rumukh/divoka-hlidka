/** number.round: to tens, hundreds and thousands, estimating, and which numbers round to the same one. */

import { num, times, toNum } from '../czech';
import { timesEn } from '../english';
import type { Noun } from '../czech';
import type { Explanation, Generator, HuntTask, Mechanic, NumberLineFigure, Rng, Text, Tier } from '../types';
import { CHILDREN } from './cast';
import { PLACES, digitsOf, placeName, table } from './digits';
import { chance, expr, hunt, pose, range, say, slip, t, weighted } from './kit';
import type { Problem } from './kit';

const SKILL = 'number.round';

export const round: Generator = (tier, mechanic, rng) => (mechanic === 'hunt' ? swarm(tier, rng) : pose(SKILL, tier, mechanic, rng, problem(tier, mechanic, rng)));

function problem(tier: Tier, mechanic: Mechanic, rng: Rng): Problem {
  if (tier === 1) return toPlace(rng, 1, rng.pick([2, 3, 3, 3]));
  if (tier === 2) return chance(rng, 0.55) ? toPlace(rng, 2, rng.pick([3, 4, 4])) : toPlace(rng, 3, 4);
  return weighted(rng, [
    [estimate, 5],
    // Many numbers round to the same one, so nobody can type "the" right one.
    [sameAs, mechanic === 'lock' ? 0 : 3],
    [edge, 2],
    [(r: Rng) => toPlace(r, r.pick([3, 4, 4]), r.pick([5, 6])), 3],
  ])(rng);
}

const nearest = (n: number, unit: number): number => Math.floor(n / unit + 0.5) * unit;

/** "na desítky", "to tens" */
const toUnits = (at: number): Text => ({ cs: `na ${(PLACES[at] as Noun).acc[1]}`, en: `to ${placeName(at).en}` });

/** The stretch between two round numbers, with the middle, and an arrow at the number. */
const stretch = (low: number, unit: number, spot?: number): NumberLineFigure => ({
  kind: 'numberline',
  from: low,
  to: low + unit,
  step: unit / 10,
  labels: [low, low + unit / 2, low + unit],
  narrow: true,
  ...(spot === undefined || spot <= low || spot >= low + unit ? {} : { spot }),
});

// ---------------------------------------------------------------------------------------------
// Rounding one number
// ---------------------------------------------------------------------------------------------

/** Often a five or a trap for those who round twice: 3 447. */
function numberFor(rng: Rng, at: number, length: number): number {
  // Rounding up must not make the number longer than the lanterns allow.
  const digits = range(0, length - 1).map((i) => (i === length - 1 ? rng.int(1, at === length - 1 || length === 6 ? 8 : 9) : rng.int(0, 9)));
  const kind = weighted(rng, [['any', 5], ['five', 3], ['twice', at > 1 ? 3 : 0], ['full', 2]] as const);
  if (kind === 'five') digits[at - 1] = 5;
  if (kind === 'twice') [digits[at - 1], digits[at - 2]] = [4, rng.int(5, 9)];
  if (kind === 'full' && at < length - 1) [digits[at], digits[at - 1]] = [9, rng.int(5, 9)];
  if (digits.slice(0, at).every((digit) => digit === 0)) digits[at - 1] = rng.int(1, 9);
  return digits.reduce((all, digit, i) => all + digit * 10 ** i, 0);
}

interface Scene {
  story: (n: number) => Text;
  ask: Text;
  said: (n: number) => Text;
}

const SCENES: readonly Scene[] = [
  { story: (n) => t(`Cesta k mlýnu měří ${num(n)} m.`, `The way to the mill is ${num(n)} m long.`), ask: t('Kolik metrů to je', 'How many metres is that'), said: (n) => t(`je to ${num(n)} m`, `that is ${num(n)} m`) },
  { story: (n) => t(`Balík váží ${num(n)} g.`, `The parcel weighs ${num(n)} g.`), ask: t('Kolik gramů to je', 'How many grams is that'), said: (n) => t(`je to ${num(n)} g`, `that is ${num(n)} g`) },
  { story: (n) => t(`Na poštu dnes přišlo ${num(n)} dopisů.`, `${num(n)} letters came to the post office today.`), ask: t('Kolik dopisů to je', 'How many letters is that'), said: (n) => t(`je to ${num(n)} dopisů`, `that is ${num(n)} letters`) },
];

function toPlace(rng: Rng, at: number, length: number): Problem {
  const n = numberFor(rng, at, length);
  const unit = 10 ** at;
  const low = Math.floor(n / unit) * unit;
  const answer = nearest(n, unit);
  const up = answer > low;
  const digit = digitsOf(n)[at - 1] as number;
  const { cs: units, en: unitsEn } = toUnits(at);
  const { cs: before, en: beforeEn } = placeName(at - 1);
  const scene = n < 10_000 && n > 99 && chance(rng, 0.35) ? rng.pick(SCENES) : undefined;
  const twice = at > 1 ? nearest(nearest(n, unit / 10), unit) : answer;
  const only = t(`Číslo ${num(n)} leží mezi ${num(low)} a ${num(low + unit)}. Vybírej jen z těch dvou.`, `The number ${num(n)} lies between ${num(low)} and ${num(low + unit)}. Choose one of these two.`);
  return {
    key: `${n} ${units}`,
    ...(scene
      ? {
          story: scene.story(n),
          prompt: t(`${scene.ask.cs}, zaokrouhleno ${units}?`, `${scene.ask.en}, rounded ${unitsEn}?`),
          claim: (value: number) => t(`Zaokrouhleno ${units} ${scene.said(value).cs}.`, `Rounded ${unitsEn}, ${scene.said(value).en}.`),
        }
      : {
          prompt: t(`Zaokrouhli číslo ${num(n)} ${units}.`, `Round the number ${num(n)} ${unitsEn}.`),
          claim: (value: number) => t(`Číslo ${num(n)} zaokrouhlené ${units} je ${num(value)}.`, `The number ${num(n)} rounded ${unitsEn} is ${num(value)}.`),
        }),
    answer,
    near: [],
    slips: [
      twice !== answer && slip(twice, `Tady se zaokrouhlovalo dvakrát po sobě. Dívej se rovnou na místo ${before}.`, `This was rounded twice in a row. Look at the place of the ${beforeEn} at once.`),
      up
        ? slip(low, digit === 5 ? `Na místě ${before} je pětka, a ta jde nahoru.` : `Konec čísla se tu jen uřízl. Na místě ${before} je ale ${digit}, a to jde nahoru.`, digit === 5 ? `There is a five in the place of the ${beforeEn}, and that goes up.` : `The end was just cut off. But there is ${digit} in the place of the ${beforeEn}, and that goes up.`)
        : slip(low + unit, `Na místě ${before} je ${digit}. Do čtyřky se jde dolů.`, `There is ${digit} in the place of the ${beforeEn}. Up to four, you go down.`),
      nearest(n, unit * 10) > 0 && slip(nearest(n, unit * 10), `Tohle je zaokrouhleno ${toUnits(at + 1).cs}, ne ${units}.`, `This is rounded ${toUnits(at + 1).en}, not ${unitsEn}.`),
      at > 1 && slip(nearest(n, unit / 10), `Tohle je zaokrouhleno ${toUnits(at - 1).cs}, ne ${units}.`, `This is rounded ${toUnits(at - 1).en}, not ${unitsEn}.`),
      up && slip(n + unit, 'Po zaokrouhlení musí být na konci nuly.', 'After rounding there must be zeros at the end.'),
      { value: low + 2 * unit, why: only },
      low > unit && { value: low - unit, why: only },
    ],
    hints: [
      n % unit === unit / 2
        ? say(`Číslo ${num(n)} leží přesně uprostřed. Kam se jde z prostředka?`, `The number ${num(n)} lies exactly in the middle. Which way do you go from there?`, stretch(low, unit, n))
        : say(`Najdi číslo ${num(n)} na ose. Ke kterému konci má blíž?`, `Find the number ${num(n)} on the line. Which end is nearer?`, stretch(low, unit, n)),
      say(`Rozhoduje číslice na místě ${before}. Od 0 do 4 jdi dolů, od 5 do 9 nahoru.`, `The digit in the place of the ${beforeEn} decides. From 0 to 4 go down, from 5 to 9 go up.`, table([n], at - 1)),
    ],
    solution: say(`Na místě ${before} je ${digit}, takže ${up ? 'nahoru' : 'dolů'}: ${num(answer)}.`, `There is ${digit} in the place of the ${beforeEn}, so ${up ? 'up' : 'down'}: ${num(answer)}.`, stretch(low, unit, n)),
  };
}

// ---------------------------------------------------------------------------------------------
// Estimating
// ---------------------------------------------------------------------------------------------

/** A number not far from a round one, but not round itself. */
const about = (rng: Rng, whole: number, unit: number): number => whole * unit + (chance(rng, 0.5) ? 1 : -1) * Math.max(1, Math.round((unit * rng.int(3, 40)) / 100));

function estimate(rng: Rng): Problem {
  const kind = weighted(rng, [['+', 4], ['−', 3], ['·', 3], ['price', 2]] as const);
  if (kind === 'price') return roughPrice(rng);
  const at = rng.pick([2, 2, 3]);
  const unit = 10 ** at;
  const { cs: units, en: unitsEn } = toUnits(at);
  if (kind === '·') {
    const [factor, whole] = [rng.int(2, 7), rng.int(2, 9)];
    const n = about(rng, whole, unit);
    const answer = factor * whole * unit;
    const text = `${factor} · ${num(n)}`;
    return {
      key: `asi ${text}`,
      prompt: t(`Kolik je asi ${text}? Zaokrouhli větší číslo ${units}.`, `About how much is ${text}? Round the greater number ${unitsEn}.`),
      claim: (value) => t(`Když větší číslo zaokrouhlíš ${units}, je ${text} asi ${num(value)}.`, `If you round the greater number ${unitsEn}, ${text} is about ${num(value)}.`),
      answer,
      near: [],
      slips: [
        n < whole * unit ? slip(factor * (whole - 1) * unit, `Číslo ${num(n)} je mnohem blíž ${toNum(whole * unit)} ${num(whole * unit)}.`, `The number ${num(n)} is much nearer to ${num(whole * unit)}.`) : slip(factor * (whole + 1) * unit, `Číslo ${num(n)} je mnohem blíž ${toNum(whole * unit)} ${num(whole * unit)}.`, `The number ${num(n)} is much nearer to ${num(whole * unit)}.`),
        slip(answer / 10, 'Jedna nula se ztratila.', 'One zero got lost.'),
        slip((factor + whole) * unit, 'Mezi čísly je krát, ne plus.', 'There is times between the numbers, not plus.'),
        answer < 100_000 && slip(answer * 10, 'Jedna nula je tu navíc.', 'There is one zero too many.'),
        slip(answer + unit, `Tolik je ${num(factor * whole + 1)} krát ${num(unit)}. Přepočítej to.`, `That is ${num(factor * whole + 1)} times ${num(unit)}. Count again.`),
      ],
      hints: [
        say(`Které kulaté číslo je nejblíž číslu ${num(n)}?`, `Which round number is nearest to ${num(n)}?`, stretch(Math.floor(n / unit) * unit, unit, n)),
        say(`Číslo ${num(n)} je asi ${num(whole * unit)}. Kolik je to ${times(factor)}?`, `The number ${num(n)} is about ${num(whole * unit)}. How much is ${timesEn(factor)} that?`, expr(`${factor} · ${num(whole * unit)} = □`)),
      ],
      solution: say(`${factor} · ${num(whole * unit)} = ${num(answer)}.`, `${factor} · ${num(whole * unit)} = ${num(answer)}.`, expr(`${factor} · ${num(whole * unit)} = ${num(answer)}`)),
    };
  }
  const plus = kind === '+';
  const small = rng.int(1, 6);
  const big = plus ? rng.int(2, 9) : small + rng.int(2, 9 - small > 2 ? 9 - small : 2);
  const [a, b] = [about(rng, big, unit), about(rng, small, unit)];
  const [first, second] = plus && chance(rng, 0.4) ? [b, a] : [a, b];
  const [x, y] = [nearest(first, unit), nearest(second, unit)];
  const answer = plus ? x + y : x - y;
  const text = `${num(first)} ${kind} ${num(second)}`;
  const rough = `${num(x)} ${kind} ${num(y)}`;
  const cut = (n: number): number => Math.floor(n / unit) * unit;
  const cutOff = plus ? cut(first) + cut(second) : cut(first) - cut(second);
  return {
    key: `asi ${text}`,
    prompt: t(`Kolik je asi ${text}? Zaokrouhli obě čísla ${units}.`, `About how much is ${text}? Round both numbers ${unitsEn}.`),
    claim: (value) => t(`Když obě čísla zaokrouhlíš ${units}, je ${text} asi ${num(value)}.`, `If you round both numbers ${unitsEn}, ${text} is about ${num(value)}.`),
    answer,
    near: [],
    slips: [
      slip(cutOff, 'Konce čísel se tu jen uřízly. Hledej nejbližší kulaté číslo.', 'The ends were just cut off here. Look for the nearest round number.'),
      slip(plus ? Math.abs(x - y) : x + y, plus ? 'Mezi čísly je plus, ne minus.' : 'Mezi čísly je minus, ne plus.', plus ? 'There is a plus between the numbers, not a minus.' : 'There is a minus between the numbers, not a plus.'),
      slip(answer / 10, 'Jedna nula se ztratila.', 'One zero got lost.'),
      slip(answer + unit, 'Skoro. Jedno z čísel se zaokrouhlilo na druhou stranu.', 'Almost. One of the numbers was rounded the other way.'),
      slip(answer - unit, 'Skoro. Jedno z čísel se zaokrouhlilo na druhou stranu.', 'Almost. One of the numbers was rounded the other way.'),
    ],
    hints: [
      say(`Nahraď každé číslo nejbližším kulatým. Které je nejblíž číslu ${num(first)}?`, `Replace each number by the nearest round one. Which is nearest to ${num(first)}?`, stretch(cut(first), unit, first)),
      say(`Číslo ${num(first)} je asi ${num(x)} a ${num(second)} je asi ${num(y)}. Teď už to spočítáš z hlavy.`, `The number ${num(first)} is about ${num(x)}, and ${num(second)} is about ${num(y)}. Now you can do it in your head.`, expr(`${rough} = □`)),
    ],
    solution: say(`${rough} = ${num(answer)}.`, `${rough} = ${num(answer)}.`, expr(`${rough} = ${num(answer)}`)),
  };
}

const GOODS = [
  { cs: 'známka', en: 'stamp', low: 2, high: 4 },
  { cs: 'pohlednice', en: 'postcard', low: 2, high: 3 },
  { cs: 'kniha', en: 'book', low: 9, high: 12 },
] as const;

function roughPrice(rng: Rng): Problem {
  const { cs, en, low, high } = rng.pick(GOODS);
  const child = rng.pick(CHILDREN);
  const tens = rng.int(low, high);
  const price = 10 * tens + rng.pick([-1, -2, -1, 1, 2]);
  const pieces = rng.int(3, tens > 5 ? 5 : 8);
  const answer = pieces * 10 * tens;
  const inTens = 10 * tens;
  return {
    key: `asi ${pieces} · ${price} Kč`,
    story: t(`Jedna ${cs} stojí ${price} Kč. ${child.name} jich chce ${pieces}.`, `One ${en} costs ${price} Kč. ${child.name} wants ${pieces} of them.`),
    prompt: t('Kolik korun to bude asi stát? Zaokrouhli cenu na desítky.', 'About how many crowns will that cost? Round the price to tens.'),
    claim: (value) => t(`Když cenu zaokrouhlíš na desítky, bude to stát asi ${num(value)} Kč.`, `If you round the price to tens, it will cost about ${num(value)} Kč.`),
    answer,
    near: [],
    slips: [
      price < inTens ? slip(pieces * (inTens - 10), `Cena ${price} Kč je blíž ${toNum(inTens)} ${inTens} než ${toNum(inTens - 10)} ${inTens - 10}.`, `The price of ${price} Kč is nearer to ${inTens} than to ${inTens - 10}.`) : slip(pieces * (inTens + 10), `Cena ${price} Kč je blíž ${toNum(inTens)} ${inTens} než ${toNum(inTens + 10)} ${inTens + 10}.`, `The price of ${price} Kč is nearer to ${inTens} than to ${inTens + 10}.`),
      slip(pieces * tens, 'Jedna nula se ztratila.', 'One zero got lost.'),
      slip(inTens + pieces, 'Cena se násobí počtem kusů, nesčítá se s ním.', 'The price is multiplied by the number of pieces, not added to it.'),
      slip(answer + 10, `Skoro. Kolik je ${pieces} · ${tens}?`, `Almost. What is ${pieces} · ${tens}?`),
      slip(answer - inTens, 'Jeden kus tu chybí.', 'One piece is missing here.'),
    ],
    hints: [
      say(`Která celá desítka je nejblíž číslu ${price}?`, `Which whole ten is nearest to ${price}?`, stretch(Math.floor(price / 10) * 10, 10, price)),
      say(`Jeden kus stojí asi ${inTens} Kč. Kusů má být ${pieces}.`, `One piece costs about ${inTens} Kč. There should be ${pieces} of them.`, expr(`${pieces} · ${inTens} = □`)),
    ],
    solution: say(`${pieces} · ${inTens} = ${num(answer)}.`, `${pieces} · ${inTens} = ${num(answer)}.`, expr(`${pieces} · ${inTens} = ${num(answer)}`)),
  };
}

// ---------------------------------------------------------------------------------------------
// Back from the round number
// ---------------------------------------------------------------------------------------------

/** Both neighbours of a round number. */
const around = (whole: number, unit: number): NumberLineFigure => ({ kind: 'numberline', from: whole - unit, to: whole + unit, step: unit / 10, labels: [whole - unit, whole, whole + unit], narrow: true });

/** Numbers that round to \`whole\`, and numbers that just do not. */
function company(rng: Rng, whole: number, unit: number): { inside: number[]; outside: number[] } {
  const [half, tenth] = [unit / 2, unit / 10];
  const fine = Math.max(1, unit / 100);
  return {
    inside: [whole - half + fine * rng.int(1, 9), whole + half - fine * rng.int(1, 9), whole + tenth * rng.int(1, 3), whole - tenth * rng.int(1, 3), whole + half - 1, whole + tenth * 4],
    outside: [whole + half, whole - half - fine * rng.int(1, 9), whole + half + fine * rng.int(1, 9), whole - half - 1, whole + unit - tenth * rng.int(1, 3), whole - unit + tenth * rng.int(1, 3), whole + tenth * 6],
  };
}

function sameAs(rng: Rng): Problem {
  const at = rng.pick([2, 3, 3, 4]);
  const unit = 10 ** at;
  const whole = unit * rng.int(2, at === 4 ? 40 : 9);
  const { cs: units, en: unitsEn } = toUnits(at);
  const { inside, outside } = company(rng, whole, unit);
  const answer = rng.pick(inside);
  return {
    key: `na ${whole} ${units}: ${answer}`,
    prompt: t(`Které číslo se ${units} zaokrouhlí na ${num(whole)}?`, `Which number is ${num(whole)} when rounded ${unitsEn}?`),
    claim: (value) => t(`Číslo ${num(value)} se ${units} zaokrouhlí na ${num(whole)}.`, `The number ${num(value)} is ${num(whole)} when rounded ${unitsEn}.`),
    answer,
    near: [],
    slips: rng.shuffle(outside).map((value) =>
      value === whole + unit / 2
        ? slip(value, `Číslo ${num(value)} je přesně v půlce, a ta jde nahoru: na ${num(nearest(value, unit))}.`, `The number ${num(value)} is exactly in the middle, and that goes up: to ${num(nearest(value, unit))}.`)
        : slip(value, `Číslo ${num(value)} má blíž ${toNum(nearest(value, unit))} ${num(nearest(value, unit))}.`, `The number ${num(value)} is nearer to ${num(nearest(value, unit))}.`),
    ),
    hints: [
      say(`Na ${num(whole)} se zaokrouhlí jen to, co má k němu blíž než k sousedům na ose.`, `Only what is nearer to ${num(whole)} than to its neighbours on the line is rounded to it.`, around(whole, unit)),
      say('Hranice leží přesně v půlce mezi kulatými čísly. Půlka sama jde nahoru.', 'The border lies exactly halfway between the round numbers. The middle itself goes up.', stretch(whole, unit)),
    ],
    solution: say(`Číslo ${num(answer)} má nejblíž ${toNum(whole)} ${num(whole)}.`, `The number ${num(answer)} is nearest to ${num(whole)}.`, stretch(answer < whole ? whole - unit : whole, unit, answer)),
  };
}

/** The first and the last number that round to 500. */
function edge(rng: Rng): Problem {
  const at = rng.pick([1, 2, 2, 3]);
  const unit = 10 ** at;
  const whole = unit * rng.int(at === 1 ? 12 : 2, at === 1 ? 90 : 9);
  const least = chance(rng, 0.5);
  const { cs: units, en: unitsEn } = toUnits(at);
  const answer = least ? whole - unit / 2 : whole + unit / 2 - 1;
  const [most, mostEn] = least ? ['nejmenší', 'smallest'] : ['největší', 'greatest'];
  const goes = (value: number) => slip(value, `Číslo ${num(value)} se zaokrouhlí na ${num(nearest(value, unit))}.`, `The number ${num(value)} is rounded to ${num(nearest(value, unit))}.`);
  const further = (value: number) => slip(value, `Číslo ${num(value)} se sice hodí, ale není ${most}.`, `The number ${num(value)} fits, but it is not the ${mostEn} one.`);
  return {
    key: `${most} na ${whole} ${units}`,
    prompt: t(`Které ${most} celé číslo se ${units} zaokrouhlí na ${num(whole)}?`, `What is the ${mostEn} whole number that is ${num(whole)} when rounded ${unitsEn}?`),
    claim: (value) => t(`${least ? 'Nejmenší' : 'Největší'} celé číslo, které se ${units} zaokrouhlí na ${num(whole)}, je ${num(value)}.`, `The ${mostEn} whole number that is ${num(whole)} when rounded ${unitsEn} is ${num(value)}.`),
    answer,
    near: [],
    slips: least
      ? [goes(answer - 1), further(answer + 1), further(whole), goes(whole - unit + 1), further(whole - 1)]
      : [goes(answer + 1), further(answer - 1), goes(whole + unit - 1), further(whole), at > 1 && further(answer - 9)],
    hints: [
      say(`Kde je půlka mezi ${num(least ? whole - unit : whole)} a ${num(least ? whole : whole + unit)}?`, `Where is the middle between ${num(least ? whole - unit : whole)} and ${num(least ? whole : whole + unit)}?`, around(whole, unit)),
      least
        ? say('Půlka sama se zaokrouhluje nahoru, takže ještě patří k němu. Co je pod ní, už ne.', 'The middle itself is rounded up, so it still belongs here. What is below it does not.')
        : say('Půlka sama se zaokrouhluje nahoru, takže už sem nepatří. Které číslo je těsně před ní?', 'The middle itself is rounded up, so it does not belong here. Which number is just before it?'),
    ],
    solution: least
      ? say(`Půlka mezi ${num(whole - unit)} a ${num(whole)} je ${num(answer)}, a ta jde nahoru.`, `The middle between ${num(whole - unit)} and ${num(whole)} is ${num(answer)}, and it goes up.`, stretch(whole - unit, unit, answer))
      : say(`Číslo ${num(answer + 1)} už jde nahoru, takže poslední je ${num(answer)}.`, `The number ${num(answer + 1)} goes up already, so the last one is ${num(answer)}.`, stretch(whole, unit, answer)),
  };
}

// ---------------------------------------------------------------------------------------------
// Swarms
// ---------------------------------------------------------------------------------------------

function swarm(tier: Tier, rng: Rng): HuntTask {
  const at = tier === 1 ? 1 : tier === 2 ? rng.pick([2, 2, 3]) : rng.pick([3, 4, 4]);
  const unit = 10 ** at;
  const whole = unit * (tier === 1 ? rng.int(6, 95) : tier === 2 ? rng.int(2, at === 2 ? 60 : 9) : rng.int(at === 3 ? 12 : 3, at === 3 ? 80 : 60));
  const { cs: units, en: unitsEn } = toUnits(at);
  const { inside, outside } = tier === 1 ? { inside: range(whole - 5, whole + 4).filter((n) => n !== whole), outside: [whole - 6, whole - 7, whole + 5, whole + 6, whole + 8, whole - 10, whole + 10, whole - 8] } : company(rng, whole, unit);
  const value = (label: string): number => Number(label.replace(/\D/g, ''));
  const example = (yes: string, no: string): Explanation =>
    say(
      `Číslo ${yes} chytej. Číslo ${no} se zaokrouhlí na ${num(nearest(value(no), unit))}, nech ho letět.`,
      `Catch ${yes}. ${no} goes to ${num(nearest(value(no), unit))}, let it fly.`,
      stretch(Math.floor(value(yes) / unit) * unit, unit, value(yes)),
    );
  return hunt(SKILL, tier, rng, {
    key: `na ${whole} ${units}:${rng.shuffle(inside)[0]}`,
    prompt: t(`Chytej čísla, která se ${units} zaokrouhlí na ${num(whole)}.`, `Catch the numbers that are ${num(whole)} when rounded ${unitsEn}.`),
    good: inside.map(num),
    bad: outside.map(num),
    hints: (goods, bads) => [
      say(`Která čísla mají ${toNum(whole)} ${num(whole)} blíž než k sousedům na ose?`, `Which numbers are nearer to ${num(whole)} than to its neighbours on the line?`, around(whole, unit)),
      example(goods[0] as string, bads[0] as string),
    ],
    solution: (goods) => {
      const sorted = goods.slice().sort((a, b) => value(a) - value(b)).join(', ');
      return say(`Na ${num(whole)} se zaokrouhlí: ${sorted}.`, `These are rounded to ${num(whole)}: ${sorted}.`);
    },
  });
}
