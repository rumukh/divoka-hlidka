/** calc.order: which operation comes first. */

import { NOUNS, count, verb, words } from '../czech';
import type { ExprFigure, Generator, Rng, Tier } from '../types';
import { ICONS, atPost } from './cast';
import { chance, expr, farApart, line, pose, say, slip, t, weighted } from './kit';
import type { Problem, Slip } from './kit';

const SKILL = 'calc.order';

/** Going from left to right can lead to huge numbers; those do not stand among the options. */
export const order: Generator = (tier, mechanic, rng, wish) => pose(SKILL, tier, mechanic, rng, { ...problem(tier, rng, atPost(wish)), max: tier === 3 ? 500 : 150 });

type Op = '+' | '−' | '·' | ':';

interface Operation {
  a: number;
  op: Op;
  b: number;
}

const NAMES: Record<Op, [string, string]> = {
  '+': ['plus', 'plus'],
  '−': ['minus', 'minus'],
  '·': ['krát', 'times'],
  ':': ['děleno', 'divided by'],
};

const compute = ({ a, op, b }: Operation): number =>
  op === '+' ? a + b : op === '−' ? a - b : op === '·' ? a * b : a / b;

const show = ({ a, op, b }: Operation): string => `${a} ${op} ${b}`;

const problem = (tier: Tier, rng: Rng, post: boolean): Problem =>
  tier === 1 ? timesFirst(rng, post) : tier === 2 ? brackets(rng) : weighted(rng, [
    [twoProducts, 3],
    [lessQuotient, 3],
    [bracketsAndMore, 2],
  ])(rng);

interface Plan {
  text: string;
  answer: number;
  slips: (Slip | false)[];
  /** Lines of the computation; the marked part of each line is done next. */
  lines: ExprFigure['lines'];
  /** What to look at first. */
  first: ReturnType<typeof say>;
  /** What is left after the first step. */
  second: ReturnType<typeof say>;
}

function build({ text, answer, slips, lines, first, second }: Plan): Problem {
  const chainOf = lines.map((each) => each.text).join(' = ');
  return {
    key: text,
    prompt: t(`Kolik je ${text}?`, `What is ${text}?`),
    claim: (value) => t(`${text} = ${value}`, `${text} = ${value}`),
    answer,
    slips,
    hints: [first, second],
    solution: say(`${chainOf}.`, `${chainOf}.`, expr(...lines)),
  };
}

const leftToRight = (value: number, important: string, importantEn: string): Slip =>
  slip(value, `Tohle vyjde, když se počítá zleva doprava. ${important}`, `That is what you get going from left to right. ${importantEn}`);

const TIMES_FIRST = ['Krát má přednost.', 'Times goes first.'] as const;

// ---------------------------------------------------------------------------------------------
// Tier 1: a + b · c
// ---------------------------------------------------------------------------------------------

function timesFirst(rng: Rng, post: boolean): Problem {
  const b = rng.int(2, 6);
  const c = b === 2 ? rng.int(3, 9) : rng.int(2, b > 4 ? 5 : 6);
  const product = b * c;
  const kind = weighted(rng, [
    ['plus', 6],
    ['behind', 2],
    ['minus', 2],
  ]);
  const inner = `${b} · ${c}`;
  if (kind === 'minus') {
    const a = product + rng.int(3, 20);
    const answer = a - product;
    const text = `${a} − ${inner}`;
    return build({
      text,
      answer,
      slips: [
        leftToRight((a - b) * c, ...TIMES_FIRST),
        slip(product, `To je jen ${inner}. Ještě to odečti od ${a}.`, `That is only ${inner}. Now take it from ${a}.`),
        slip(a - b - c, 'Mezi druhým a třetím číslem je krát, ne minus.', 'There is times between the second and the third number, not minus.'),
        slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      ],
      lines: [line(text, inner), line(`${a} − ${product}`), line(String(answer))],
      first: say('Co má přednost: minus, nebo krát?', 'What goes first: minus or times?', expr(line(text, inner))),
      second: say(`${inner} = ${product}. Teď zbývá ${a} − ${product}.`, `${inner} = ${product}. What is left is ${a} − ${product}.`, expr(line(text, inner), `${a} − ${product} = □`)),
    });
  }
  const a = rng.int(2, 20);
  const answer = a + product;
  const behind = kind === 'behind';
  const text = behind ? `${inner} + ${a}` : `${a} + ${inner}`;
  const left = behind ? `${product} + ${a}` : `${a} + ${product}`;
  const icon = rng.pick(ICONS[post ? 1 : 0]);
  const drawable = answer <= 36 && a <= 10;
  return build({
    text,
    answer,
    slips: [
      behind
        ? slip(b * (c + a), 'Plus přijde na řadu až po krát. Nejdřív násob.', 'Plus has to wait for times. Multiply first.')
        : leftToRight((a + b) * c, ...TIMES_FIRST),
      slip(product, `To je jen ${inner}. Ještě přičti ${a}.`, `That is only ${inner}. Now add ${a}.`),
      slip(a + b + c, 'Jedno ze znamének je krát, ne plus.', 'One of the signs is times, not plus.'),
      !behind && slip(a * b + c, `Znaménka jsou obráceně: nejdřív ${inner}, pak plus ${a}.`, `The signs are the other way round: first ${inner}, then plus ${a}.`),
    ],
    lines: [line(text, inner), line(left), line(String(answer))],
    first: say('Co má přednost: plus, nebo krát?', 'What goes first: plus or times?', expr(line(text, inner))),
    second: drawable
      ? say(
          `Nejdřív ${count(b, NOUNS.group, 'acc')} po ${words(c, 'loc', 'f')}, k nim přidej ${a}. Kolik to je?`,
          `First ${b} groups of ${c}, then add ${a}. How many is that?`,
          { kind: 'dots', icon, groups: [...Array.from({ length: b }, () => c), a], boxed: true },
        )
      : say(`${inner} = ${product}. Teď zbývá ${left}.`, `${inner} = ${product}. What is left is ${left}.`, expr(line(text, inner), `${left} = □`)),
  });
}

// ---------------------------------------------------------------------------------------------
// Tier 2: brackets
// ---------------------------------------------------------------------------------------------

const withoutBracket = (value: number): Slip =>
  slip(value, 'Tohle by vyšlo bez závorky. Závorka má ale přednost.', 'That would be right without the bracket. But the bracket goes first.');

function brackets(rng: Rng): Problem {
  const kind = weighted(rng, [
    ['sum times', 4],
    ['difference times', 2],
    ['sum divided', 2],
    ['take away', 3],
  ]);
  if (kind === 'take away') {
    // 20 − (5 + 3): both numbers leave.
    const inner: Operation = { a: rng.int(3, 15), op: chance(rng, 0.7) ? '+' : '−', b: rng.int(2, 9) };
    if (inner.op === '−') inner.a += inner.b;
    const whole = compute(inner) + rng.int(4, 40);
    return around(`${whole} − (${show(inner)})`, inner, whole - compute(inner), [
      withoutBracket(inner.op === '+' ? whole - inner.a + inner.b : whole - inner.a - inner.b),
      slip(whole - inner.a, 'Poslední číslo ze závorky se tu ztratilo.', 'The last number in the bracket got lost here.'),
      slip(whole + compute(inner), 'Před závorkou je minus, ne plus.', 'There is a minus before the bracket, not a plus.'),
      slip(compute(inner), 'To je jen závorka. Ještě ji odečti.', 'That is only the bracket. Now take it away.'),
    ], (result) => `${whole} − ${result}`);
  }
  if (kind === 'sum divided') {
    const divisor = rng.int(2, 6);
    const result = rng.int(3, 9);
    const total = divisor * result;
    const minus = chance(rng, 0.3);
    const b = rng.int(2, Math.min(9, total - 2));
    const inner: Operation = minus ? { a: total + b, op: '−', b } : { a: total - b, op: '+', b };
    const without = minus ? inner.a - b / divisor : inner.a + b / divisor;
    return around(`(${show(inner)}) : ${divisor}`, inner, result, [
      withoutBracket(without),
      slip(total, `To je jen závorka. Ještě ji vyděl: ${total} : ${divisor}.`, `That is only the bracket. Now divide it: ${total} : ${divisor}.`),
      slip(total - divisor, 'Za závorkou je děleno, ne minus.', 'There is a division after the bracket, not a minus.'),
      slip(result + 1, `${result + 1} · ${divisor} = ${total + divisor}, a to je moc.`, `${result + 1} · ${divisor} = ${total + divisor}, and that is too much.`),
      slip(result - 1, `${result - 1} · ${divisor} = ${total - divisor}, a to je málo.`, `${result - 1} · ${divisor} = ${total - divisor}, and that is too little.`),
    ], (value) => `${value} : ${divisor}`);
  }
  const factor = rng.int(2, 6);
  const total = rng.int(4, factor > 4 ? 8 : 10);
  const minus = kind === 'difference times';
  const b = minus ? rng.int(2, 9) : rng.int(2, total - 2);
  const inner: Operation = minus ? { a: total + b, op: '−', b } : { a: total - b, op: '+', b };
  const front = !minus && chance(rng, 0.4);
  const answer = total * factor;
  const without = front ? factor * inner.a + b : minus ? inner.a - b * factor : inner.a + b * factor;
  return around(front ? `${factor} · (${show(inner)})` : `(${show(inner)}) · ${factor}`, inner, answer, [
    withoutBracket(without),
    slip(total, `To je jen závorka. Ještě ji vynásob: ${total} · ${factor}.`, `That is only the bracket. Now multiply it: ${total} · ${factor}.`),
    slip(total + factor, 'U závorky je krát, ne plus.', 'There is times next to the bracket, not plus.'),
    slip(answer + factor, `Tolik je ${total + 1} · ${factor}. Přepočítej to ještě jednou.`, `That is ${total + 1} · ${factor}. Count again.`),
    slip(answer - factor, `Tolik je ${total - 1} · ${factor}. Přepočítej to ještě jednou.`, `That is ${total - 1} · ${factor}. Count again.`),
  ], (value) => (front ? `${factor} · ${value}` : `${value} · ${factor}`));
}

function around(text: string, inner: Operation, answer: number, slips: (Slip | false)[], left: (value: number) => string): Problem {
  const value = compute(inner);
  const bracket = `(${show(inner)})`;
  return build({
    text,
    answer,
    slips,
    lines: [line(text, bracket), line(left(value)), line(String(answer))],
    first: say(
      `Závorka má vždycky přednost. Kolik je ${show(inner)}?`,
      `The bracket always goes first. What is ${show(inner)}?`,
      expr(line(text, bracket)),
    ),
    second: say(
      `V závorce ${verb(value, 'je', 'jsou')} ${value}. Teď zbývá ${left(value)}.`,
      `The bracket makes ${value}. What is left is ${left(value)}.`,
      expr(line(text, bracket), `${left(value)} = □`),
    ),
  });
}

// ---------------------------------------------------------------------------------------------
// Tier 3: two operations wait for a third one
// ---------------------------------------------------------------------------------------------

/** 3 · 4 + 2 · 5 and 24 : 4 + 3 · 2 */
function twoProducts(rng: Rng): Problem {
  const make = (): Operation => {
    if (chance(rng, 0.3)) {
      const b = rng.int(2, 6);
      return { a: b * rng.int(2, 8), op: ':', b };
    }
    return { a: rng.int(2, 7), op: '·', b: rng.int(2, 7) };
  };
  let first = make();
  let second = make();
  if (first.op === ':' && second.op === ':') second = { a: rng.int(2, 6), op: '·', b: rng.int(3, 6) };
  const minus = chance(rng, 0.35);
  if (minus && compute(first) < compute(second)) [first, second] = [second, first];
  const [x, y] = [compute(first), compute(second)];
  if (minus && x - y < 2) return twoProducts(rng);
  const op: Op = minus ? '−' : '+';
  const text = `${show(first)} ${op} ${show(second)}`;
  const answer = minus ? x - y : x + y;
  const straight = compute({ a: minus ? x - second.a : x + second.a, op: second.op, b: second.b });
  return build({
    text,
    answer,
    slips: [
      leftToRight(straight, 'Krát a děleno mají přednost.', 'Times and division go first.'),
      slip(x, `To je jen ${show(first)}. Ještě zbývá ${show(second)}.`, `That is only ${show(first)}. There is still ${show(second)}.`),
      (minus || farApart(x, y)) && slip(minus ? x + y : Math.abs(x - y), minus ? 'Mezi oběma výsledky je minus, ne plus.' : 'Mezi oběma výsledky je plus, ne minus.', minus ? 'There is a minus between the two results, not a plus.' : 'There is a plus between the two results, not a minus.'),
      slip(y, `To je jen ${show(second)}. Ještě zbývá ${show(first)}.`, `That is only ${show(second)}. There is still ${show(first)}.`),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
    ],
    lines: [line(text), line(`${x} ${op} ${y}`), line(String(answer))],
    first: say(
      `Nejdřív všechno krát a děleno, ${NAMES[op][0]} počká. Kolik je ${show(first)}?`,
      `First all the times and divisions, ${NAMES[op][1]} has to wait. What is ${show(first)}?`,
      expr(line(text, show(first))),
    ),
    second: say(
      `${show(first)} = ${x}. A kolik je ${show(second)}?`,
      `${show(first)} = ${x}. And what is ${show(second)}?`,
      expr(line(text, show(second)), `${x} ${op} □`),
    ),
  });
}

/** 45 − 15 : 5 and 8 + 30 : 6 */
function lessQuotient(rng: Rng): Problem {
  const divisor = rng.int(2, 6);
  const part = rng.int(2, 8);
  const divided = divisor * part;
  const inner = `${divided} : ${divisor}`;
  const minus = chance(rng, 0.65);
  // Often a number that also divides nicely, so that the trap looks inviting.
  const a = minus ? divided + divisor * rng.int(1, 6) : divisor * rng.int(1, 6);
  const answer = minus ? a - part : a + part;
  const op: Op = minus ? '−' : '+';
  const text = `${a} ${op} ${inner}`;
  const together = minus ? a - divided : a + divided;
  return build({
    text,
    answer,
    slips: [
      leftToRight(together / divisor, 'Děleno má přednost.', 'Division goes first.'),
      slip(part, `To je jen ${inner}. Vrať se ještě k číslu ${a}.`, `That is only ${inner}. Now go back to ${a}.`),
      slip(together - divisor, 'Mezi posledními dvěma čísly je děleno, ne minus.', 'There is a division between the last two numbers, not a minus.'),
      slip(minus ? a + part : Math.abs(a - part), minus ? 'Znaménko uprostřed je minus.' : 'Znaménko uprostřed je plus.', minus ? 'The sign in the middle is a minus.' : 'The sign in the middle is a plus.'),
      slip(answer - 1, `${inner} vyjde jinak. Přepočítej to.`, `${inner} makes something else. Count again.`),
      slip(answer + 1, `${inner} vyjde jinak. Přepočítej to.`, `${inner} makes something else. Count again.`),
    ],
    lines: [line(text, inner), line(`${a} ${op} ${part}`), line(String(answer))],
    first: say(`Co má přednost: ${NAMES[op][0]}, nebo děleno?`, `What goes first: ${NAMES[op][1]} or division?`, expr(line(text, inner))),
    second: say(`${inner} = ${part}. Teď zbývá ${a} ${op} ${part}.`, `${inner} = ${part}. What is left is ${a} ${op} ${part}.`, expr(line(text, inner), `${a} ${op} ${part} = □`)),
  });
}

/** 50 − 4 · (3 + 5): the bracket, then times, then minus. */
function bracketsAndMore(rng: Rng): Problem {
  const factor = rng.int(2, 5);
  const x = rng.int(2, 5);
  const y = rng.int(2, 5);
  const total = x + y;
  const product = factor * total;
  const minus = chance(rng, 0.6);
  const a = minus ? product + rng.int(2, 30) : rng.int(5, 30);
  const op: Op = minus ? '−' : '+';
  const bracket = `(${x} + ${y})`;
  const text = `${a} ${op} ${factor} · ${bracket}`;
  const answer = minus ? a - product : a + product;
  const noBracket = minus ? a - factor * x + y : a + factor * x + y;
  return build({
    text,
    answer,
    slips: [
      slip(noBracket, 'Tady se zapomnělo na závorku. Ta má přednost.', 'The bracket was forgotten here. It goes first.'),
      leftToRight((minus ? a - factor : a + factor) * total, 'Po závorce přijde krát.', 'After the bracket comes times.'),
      slip(product, `To je jen ${factor} · ${bracket}. Vrať se ještě k číslu ${a}.`, `That is only ${factor} · ${bracket}. Now go back to ${a}.`),
      slip(minus ? a - factor - total : a + factor + total, 'Před závorkou je krát.', 'There is times before the bracket.'),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
    ],
    lines: [line(text, bracket), line(`${a} ${op} ${factor} · ${total}`, `${factor} · ${total}`), line(`${a} ${op} ${product}`), line(String(answer))],
    first: say('Najdi závorku a začni tam. Co přijde na řadu po ní?', 'Find the bracket and start there. What comes after it?', expr(line(text, bracket))),
    second: say(
      `V závorce ${verb(total, 'je', 'jsou')} ${total}. Teď krát: ${factor} · ${total}. A ${NAMES[op][0]} až nakonec.`,
      `The bracket makes ${total}. Now times: ${factor} · ${total}. And ${NAMES[op][1]} comes last.`,
      expr(line(text, bracket), line(`${a} ${op} ${factor} · ${total}`, `${factor} · ${total}`)),
    ),
  });
}
