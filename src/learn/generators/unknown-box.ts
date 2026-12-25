/** unknown.box: the missing number in an equation. */

import { NOUNS, count, from, verb } from '../czech';
import type { Explanation, Figure, Generator, Rng, Text } from '../types';
import { EQUAL_PART, asked, bars, chance, expr, line, piece, pose, row, same, say, slip, t, weighted } from './kit';
import type { Problem, Slip } from './kit';

const SKILL = 'unknown.box';

export const box: Generator = (tier, mechanic, rng) =>
  pose(SKILL, tier, mechanic, rng, tier === 1 ? oneStep(rng) : tier === 2 ? timesStep(rng) : twoSteps(rng));

/** What a wrong number would make: "Zkouška: 23 + 8 = 31. Má ale vyjít 15." */
const check = (value: number, sum: string, result: number, wanted: number): Slip =>
  slip(
    value,
    `Zkouška: ${sum} = ${result}. Má ale vyjít ${wanted}.`,
    `Check it: ${sum} = ${result}. But it should make ${wanted}.`,
  );

function ask(rng: Rng, equation: string): Text {
  const [cs, en] = rng.pick([
    ['Které číslo patří do okénka?', 'Which number goes into the box?'],
    ['Doplň číslo, ať to platí:', 'Fill in the number to make it true:'],
    ['Které číslo se schovalo?', 'Which number is hiding?'],
  ] as const);
  return t(`${cs} ${equation}`, `${en} ${equation}`);
}

interface Plan {
  equation: string;
  answer: number;
  /** The equation with a number in the box. */
  fill: (value: number) => string;
  slips: (Slip | false)[];
  hints: Explanation[];
  /** The computation that finds the number. */
  how: Explanation;
  figure?: Figure;
}

function build(rng: Rng, { equation, answer, fill, slips, hints, how, figure }: Plan): Problem {
  return {
    key: equation,
    prompt: ask(rng, equation),
    claim: (value) => t(fill(value), fill(value)),
    answer,
    slips,
    hints,
    solution: {
      text: t(`${how.text.cs} Zkouška: ${fill(answer)}.`, `${how.text.en} Check: ${fill(answer)}.`),
      figure: figure ?? how.figure ?? expr(fill(answer)),
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 1: plus and minus
// ---------------------------------------------------------------------------------------------

function oneStep(rng: Rng): Problem {
  const small = chance(rng, 0.5);
  const answer = rng.int(3, small ? 12 : 40);
  let other = rng.int(3, small ? 12 : 30);
  if (other === answer) other += 1;
  const kind = weighted(rng, [
    ['plus', 5],
    ['taken', 3],
    ['left', 3],
  ]);
  if (kind === 'plus') {
    const total = answer + other;
    const front = chance(rng, 0.5);
    const fill = (value: number | string): string => (front ? `${value} + ${other}` : `${other} + ${value}`);
    const segments = (label: string) =>
      front ? [asked(answer, label), piece(other, 'b')] : [piece(other, 'b'), asked(answer, label)];
    return build(rng, {
      equation: `${fill('□')} = ${total}`,
      answer,
      fill: (value) => `${fill(value)} = ${total}`,
      slips: [
        check(total + other, fill(total + other), total + 2 * other, total),
        check(answer + 1, fill(answer + 1), total + 1, total),
        check(answer - 1, fill(answer - 1), total - 1, total),
        answer > 10 && check(answer - 10, fill(answer - 10), total - 10, total),
        check(answer + 10, fill(answer + 10), total + 10, total),
      ],
      hints: [
        say(
          `Celý pásek má ${total}, jeden kousek ${other}. Kolik má ten druhý?`,
          `The whole strip is ${total}, one piece is ${other}. How long is the other?`,
          bars(row(segments('?'), String(total))),
        ),
        say(`Kolik chybí od ${other} do ${total}? Zkus ${total} − ${other}.`, `How much is missing from ${other} to ${total}? Try ${total} − ${other}.`, expr(`${fill('□')} = ${total}`, `${total} − ${other} = □`)),
      ],
      how: say(`${total} − ${other} = ${answer}.`, `${total} − ${other} = ${answer}.`),
      figure: bars(row(segments(String(answer)), String(total))),
    });
  }
  if (kind === 'left') {
    // a − □ = b
    const total = answer + other;
    const fill = (value: number): string => `${total} − ${value} = ${other}`;
    return build(rng, {
      equation: `${total} − □ = ${other}`,
      answer,
      fill,
      slips: [
        slip(total + other, `Od ${total} se nedá ubrat víc než ${total}.`, `You cannot take more than ${total} from ${total}.`),
        check(answer + 1, `${total} − ${answer + 1}`, other - 1, other),
        check(answer - 1, `${total} − ${answer - 1}`, other + 1, other),
        answer > 10 && check(answer - 10, `${total} − ${answer - 10}`, other + 10, other),
        other > 10 && check(answer + 10, `${total} − ${answer + 10}`, other - 10, other),
      ],
      hints: [
        say(
          `Z celého pásku ${total} zůstalo ${other}. Kolik se ubralo?`,
          `Of the whole strip of ${total}, ${other} is left. How much was taken?`,
          bars(row([piece(other, 'b'), asked(answer)], String(total))),
        ),
        say(`Kolik chybí od ${other} do ${total}?`, `How much is missing from ${other} to ${total}?`, expr(`${total} − □ = ${other}`, `${total} − ${other} = □`)),
      ],
      how: say(`${total} − ${other} = ${answer}.`, `${total} − ${other} = ${answer}.`),
      figure: bars(row([piece(other, 'b'), piece(answer, 'ask')], String(total))),
    });
  }
  // □ − a = b: the box is the whole.
  const whole = answer + other;
  const taken = other;
  const rest = answer;
  const fill = (value: number): string => `${value} − ${taken} = ${rest}`;
  return build(rng, {
    equation: `□ − ${taken} = ${rest}`,
    answer: whole,
    fill,
    slips: [
      rest >= 2 * taken
        ? check(rest - taken, `${rest - taken} − ${taken}`, rest - 2 * taken, rest)
        : slip(Math.abs(rest - taken), `Od ${Math.abs(rest - taken)} se ${taken} odečíst nedá.`, `You cannot take ${taken} from ${Math.abs(rest - taken)}.`),
      check(whole - 1, `${whole - 1} − ${taken}`, rest - 1, rest),
      check(whole + 1, `${whole + 1} − ${taken}`, rest + 1, rest),
      check(whole + 10, `${whole + 10} − ${taken}`, rest + 10, rest),
      rest > 10 && check(whole - 10, `${whole - 10} − ${taken}`, rest - 10, rest),
    ],
    hints: [
      say(
        `Celý pásek neznáš. Ubralo se z něj ${taken} a zůstalo ${rest}. Jak byl dlouhý?`,
        `You do not know the whole strip. ${taken} was taken and ${rest} is left. How long was it?`,
        bars(row([piece(rest, 'b'), piece(taken, 'muted')], '?')),
      ),
      say(`Vrať to, co se ubralo: ${rest} + ${taken}.`, `Put back what was taken: ${rest} + ${taken}.`, expr(`□ − ${taken} = ${rest}`, `${rest} + ${taken} = □`)),
    ],
    how: say(`${rest} + ${taken} = ${whole}.`, `${rest} + ${taken} = ${whole}.`),
    figure: bars(row([piece(rest, 'b'), piece(taken, 'muted')], String(whole))),
  });
}

// ---------------------------------------------------------------------------------------------
// Tier 2: times and divided by
// ---------------------------------------------------------------------------------------------

function timesStep(rng: Rng): Problem {
  const factor = rng.int(2, 9);
  const answer = rng.int(3, factor > 5 ? 8 : 10);
  const kind = weighted(rng, [
    ['times', 5],
    ['whole', 3],
    ['divisor', 2],
  ]);
  if (kind === 'times') {
    const product = factor * answer;
    const front = chance(rng, 0.5);
    const fill = (value: number | string): string => (front ? `${value} · ${factor}` : `${factor} · ${value}`);
    return build(rng, {
      equation: `${fill('□')} = ${product}`,
      answer,
      fill: (value) => `${fill(value)} = ${product}`,
      slips: [
        slip(product - factor, `Tohle vyjde, když se odčítá. ${fill(product - factor)} je mnohem víc.`, `That is what you get by subtracting. ${fill(product - factor)} is much more.`),
        check(answer + 1, fill(answer + 1), product + factor, product),
        check(answer - 1, fill(answer - 1), product - factor, product),
        check(answer + 2, fill(answer + 2), product + 2 * factor, product),
        answer > 3 && check(answer - 2, fill(answer - 2), product - 2 * factor, product),
      ],
      hints: [
        say(
          `Celý pásek má ${product} a skládá se ${from(factor)} ${count(factor, EQUAL_PART, 'gen')}. Jak velký je jeden?`,
          `The strip of ${product} is made of ${factor} equal parts. How big is one?`,
          bars(row(same(factor, answer, 'ask', '?'), String(product))),
        ),
        say(`Zkus to obráceně: ${product} : ${factor}.`, `Turn it around: ${product} : ${factor}.`, expr(`${fill('□')} = ${product}`, `${product} : ${factor} = □`)),
      ],
      how: say(`${product} : ${factor} = ${answer}.`, `${product} : ${factor} = ${answer}.`),
      figure: bars(row(same(factor, answer), String(product))),
    });
  }
  if (kind === 'whole') {
    // □ : 5 = 6
    const whole = factor * answer;
    return build(rng, {
      equation: `□ : ${factor} = ${answer}`,
      answer: whole,
      fill: (value) => `${value} : ${factor} = ${answer}`,
      slips: [
        slip(factor + answer, 'Tohle vyjde, když se čísla sečtou. Tady se ale dělí.', 'That is what you get by adding. But this is a division.'),
        check(whole - factor, `${whole - factor} : ${factor}`, answer - 1, answer),
        check(whole + factor, `${whole + factor} : ${factor}`, answer + 1, answer),
        whole % 10 === 0 && check(whole + 2 * factor, `${whole + 2 * factor} : ${factor}`, answer + 2, answer),
        check(whole - 2 * factor, `${whole - 2 * factor} : ${factor}`, answer - 2, answer),
      ],
      hints: [
        say(
          `Něco se rozdělilo na ${count(factor, NOUNS.part)} a v každém ${verb(answer, 'je', 'jsou')} ${answer}. Kolik to bylo?`,
          `Something was split into ${factor} parts with ${answer} in each. How much was it?`,
          bars(row(same(factor, answer), '?')),
        ),
        say(`Slož ty díly zpátky: ${factor} · ${answer}.`, `Put the parts back together: ${factor} · ${answer}.`, expr(`□ : ${factor} = ${answer}`, `${factor} · ${answer} = □`)),
      ],
      how: say(`${factor} · ${answer} = ${whole}.`, `${factor} · ${answer} = ${whole}.`),
      figure: bars(row(same(factor, answer), String(whole))),
    });
  }
  // 36 : □ = 9
  const whole = factor * answer;
  return build(rng, {
    equation: `${whole} : □ = ${factor}`,
    answer,
    fill: (value) => `${whole} : ${value} = ${factor}`,
    slips: [
      slip(whole - factor, 'Tohle vyjde, když se odčítá. Tady se ale dělí.', 'That is what you get by subtracting. But this is a division.'),
      slip(answer + 1, `Zkouška: ${answer + 1} · ${factor} = ${whole + factor}. To už je moc.`, `Check it: ${answer + 1} · ${factor} = ${whole + factor}. That is too much.`),
      slip(answer - 1, `Zkouška: ${answer - 1} · ${factor} = ${whole - factor}. To je málo.`, `Check it: ${answer - 1} · ${factor} = ${whole - factor}. That is too little.`),
      slip(answer + 2, `Zkouška: ${answer + 2} · ${factor} = ${whole + 2 * factor}. To už je moc.`, `Check it: ${answer + 2} · ${factor} = ${whole + 2 * factor}. That is too much.`),
      answer > 3 && slip(answer - 2, `Zkouška: ${answer - 2} · ${factor} = ${whole - 2 * factor}. To je málo.`, `Check it: ${answer - 2} · ${factor} = ${whole - 2 * factor}. That is too little.`),
    ],
    hints: [
      say(
        `Na kolik stejných dílů se ${whole} rozdělí, když v každém ${verb(factor, 'je', 'jsou')} ${factor}?`,
        `Into how many equal parts is ${whole} split when there are ${factor} in each?`,
        expr(`${whole} : □ = ${factor}`),
      ),
      say(`Zkus to přes krát: □ · ${factor} = ${whole}.`, `Try it with times: □ · ${factor} = ${whole}.`, expr(`□ · ${factor} = ${whole}`)),
    ],
    how: say(`${whole} : ${factor} = ${answer}.`, `${whole} : ${factor} = ${answer}.`),
    figure: bars(row(same(answer, factor), String(whole))),
  });
}

// ---------------------------------------------------------------------------------------------
// Tier 3: two operations, solved by covering
// ---------------------------------------------------------------------------------------------

function twoSteps(rng: Rng): Problem {
  const factor = rng.int(2, 6);
  const answer = rng.int(2, 9);
  const other = rng.int(2, 12);
  const kind = weighted(rng, [
    ['times plus', 4],
    ['times minus', 3],
    ['divided plus', 2],
    ['bracket', 3],
  ]);
  if (kind === 'bracket') {
    // (□ + 3) · 4 = 36
    const inner = answer + other;
    const result = inner * factor;
    if (inner > 10) return twoSteps(rng);
    const cover = `(□ + ${other})`;
    const equation = `${cover} · ${factor} = ${result}`;
    return build(rng, {
      equation,
      answer,
      fill: (value) => `(${value} + ${other}) · ${factor} = ${result}`,
      slips: [
        slip(inner, `Číslo ${inner} je celá závorka. Uber ještě ${other}.`, `${inner} is the entire bracket. Now take away ${other}.`),
        slip(inner + other, `Celá závorka je ${inner}. Od ní se ${other} odečítá, ne přičítá.`, `The entire bracket is ${inner}. Take ${other} away, do not add it.`),
        check(answer + 1, `(${answer + 1} + ${other}) · ${factor}`, result + factor, result),
        answer > 1 && check(answer - 1, `(${answer - 1} + ${other}) · ${factor}`, result - factor, result),
      ],
      hints: [
        say(
          `Zakryj si celou závorku dlaní. Kolik musí být pod ní, aby to krát ${factor} bylo ${result}?`,
          `Cover the entire bracket with your hand. What must be under it, so that times ${factor} makes ${result}?`,
          expr(line(equation, cover)),
        ),
        say(`Pod dlaní ${verb(inner, 'je', 'jsou')} ${inner}. Teď už jen: □ + ${other} = ${inner}.`, `Under your hand is ${inner}. Now just: □ + ${other} = ${inner}.`, expr(line(equation, cover), `□ + ${other} = ${inner}`)),
      ],
      how: say(`${result} : ${factor} = ${inner} a ${inner} − ${other} = ${answer}.`, `${result} : ${factor} = ${inner} and ${inner} − ${other} = ${answer}.`),
      figure: expr(`${result} : ${factor} = ${inner}`, `${inner} − ${other} = ${answer}`, `(${answer} + ${other}) · ${factor} = ${result}`),
    });
  }
  if (kind === 'divided plus') {
    // □ : 3 + 4 = 10
    const whole = factor * answer;
    const result = answer + other;
    const cover = `□ : ${factor}`;
    const equation = `${cover} + ${other} = ${result}`;
    return build(rng, {
      equation,
      answer: whole,
      fill: (value) => `${value} : ${factor} + ${other} = ${result}`,
      slips: [
        slip(answer, `Číslo ${answer} je celé □ : ${factor}. Ještě ho vynásob: ${answer} · ${factor}.`, `${answer} is all of □ : ${factor}. Now multiply it: ${answer} · ${factor}.`),
        slip(factor * result, `Nejdřív je potřeba odečíst ${other}, teprve potom násobit.`, `First take away ${other}, only then multiply.`),
        check(whole + factor, `${whole + factor} : ${factor} + ${other}`, result + 1, result),
        check(whole - factor, `${whole - factor} : ${factor} + ${other}`, result - 1, result),
      ],
      hints: [
        say(
          `Zakryj si dlaní ${cover}. Kolik musí být pod ní, aby to plus ${other} bylo ${result}?`,
          `Cover ${cover} with your hand. What must be under it, so that plus ${other} makes ${result}?`,
          expr(line(equation, cover)),
        ),
        say(`Pod dlaní ${verb(answer, 'je', 'jsou')} ${answer}. Teď už jen: ${cover} = ${answer}.`, `Under your hand is ${answer}. Now just: ${cover} = ${answer}.`, expr(line(equation, cover), `${cover} = ${answer}`)),
      ],
      how: say(`${result} − ${other} = ${answer} a ${answer} · ${factor} = ${whole}.`, `${result} − ${other} = ${answer} and ${answer} · ${factor} = ${whole}.`),
      figure: expr(`${result} − ${other} = ${answer}`, `${answer} · ${factor} = ${whole}`, `${whole} : ${factor} + ${other} = ${result}`),
    });
  }
  const plus = kind === 'times plus';
  const product = factor * answer;
  if (!plus && product <= other + 1) return twoSteps(rng);
  const result = plus ? product + other : product - other;
  const front = chance(rng, 0.5);
  const cover = front ? `□ · ${factor}` : `${factor} · □`;
  const sign = plus ? '+' : '−';
  const equation = `${cover} ${sign} ${other} = ${result}`;
  const fill = (value: number): string => `${cover.replace('□', String(value))} ${sign} ${other} = ${result}`;
  const wrongWay = plus ? result + other : result - other;
  return build(rng, {
    equation,
    answer,
    fill,
    slips: [
      slip(product, `Číslo ${product} je celé ${cover}. Ještě ho vyděl: ${product} : ${factor}.`, `${product} is all of ${cover}. Now divide it: ${product} : ${factor}.`),
      wrongWay > 0 && wrongWay % factor === 0 &&
        slip(wrongWay / factor, plus ? `Zpátky se jde opačně: ${other} se odečítá, ne přičítá.` : `Zpátky se jde opačně: ${other} se přičítá, ne odečítá.`, plus ? `Going back you do the opposite: take ${other} away.` : `Going back you do the opposite: add ${other}.`),
      slip(product - factor, 'Opakem násobení není odčítání, ale dělení.', 'The opposite of multiplying is dividing, not subtracting.'),
      check(answer + 1, `${cover.replace('□', String(answer + 1))} ${sign} ${other}`, result + factor, result),
      answer > 1 && result > factor && check(answer - 1, `${cover.replace('□', String(answer - 1))} ${sign} ${other}`, result - factor, result),
    ],
    hints: [
      say(
        `Zakryj si dlaní ${cover}. Kolik musí být pod ní, aby to ${plus ? 'plus' : 'minus'} ${other} bylo ${result}?`,
        `Cover ${cover} with your hand. What must be under it, so that ${plus ? 'plus' : 'minus'} ${other} makes ${result}?`,
        expr(line(equation, cover)),
      ),
      say(`Pod dlaní ${verb(product, 'je', 'jsou')} ${product}. Teď už jen: ${cover} = ${product}.`, `Under your hand is ${product}. Now just: ${cover} = ${product}.`, expr(line(equation, cover), `${cover} = ${product}`)),
    ],
    how: say(
      `${result} ${plus ? '−' : '+'} ${other} = ${product} a ${product} : ${factor} = ${answer}.`,
      `${result} ${plus ? '−' : '+'} ${other} = ${product} and ${product} : ${factor} = ${answer}.`,
    ),
    figure: expr(`${result} ${plus ? '−' : '+'} ${other} = ${product}`, `${product} : ${factor} = ${answer}`, fill(answer)),
  });
}
