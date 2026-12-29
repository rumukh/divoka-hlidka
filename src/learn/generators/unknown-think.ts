/** unknown.think: "I am thinking of a number…", solved by going backwards. */

import { count, fraction, times, verb, words } from '../czech';
import { aFractionEn, fractionEn, timesEn } from '../english';
import type { Explanation, Generator, Rng, Text } from '../types';
import { BODLIK, BURT, FOUSEK, HUKALKA, JISKRA, KRIKLA, KUNKA, PYTLIK, RAZITKO, TLAPKA, SKOKAN, VRAPEK, ZRZKA, atPost } from './cast';
import type { Person } from './cast';
import { EQUAL_PART, asked, bars, capital, chance, expr, jumpLine, piece, pose, row, same, say, slip, t, weighted } from './kit';
import type { Problem, Slip } from './kit';

const SKILL = 'unknown.think';

export const think: Generator = (tier, mechanic, rng, wish) =>
  pose(SKILL, tier, mechanic, rng, (tier === 1 ? oneStep : tier === 2 ? timesStep : twoSteps)(rng, atPost(wish)));

/** Who is thinking and how each of them talks. */
const THINKERS: readonly [Person, string, string][] = [
  [HUKALKA, 'houká', 'hoots'],
  [JISKRA, 'bliká', 'blinks'],
  [SKOKAN, 'kváká', 'croaks'],
  [KUNKA, 'kuňká', 'calls'],
  [VRAPEK, 'píská', 'squeaks'],
  [BODLIK, 'funí', 'puffs'],
  [TLAPKA, 'šeptá', 'whispers'],
  [FOUSEK, 'mumlá', 'mumbles'],
];
const POST_THINKERS: typeof THINKERS = [
  [KRIKLA, 'křičí', 'calls'],
  [RAZITKO, 'mručí', 'mumbles'],
  [ZRZKA, 'šeptá', 'whispers'],
  [PYTLIK, 'vzdychá', 'sighs'],
  [BURT, 'štěká', 'barks'],
  [BODLIK, 'funí', 'puffs'],
];

interface Riddle {
  key: string;
  /** What happened to the number, in the first person: "Když k němu přičtu 6, vyjde mi 14." */
  clue: Text;
  answer: number;
  slips: (Slip | false)[];
  hints: Explanation[];
  solution: Explanation;
}

function tell(rng: Rng, post: boolean, { key, clue, answer, slips, hints, solution }: Riddle): Problem {
  const [who, says, saysEn] = rng.pick(post ? POST_THINKERS : THINKERS);
  return {
    key,
    story: t(
      `„Myslím si číslo,“ ${says} ${who.name}. „${clue.cs}“`,
      `“I am thinking of a number,” ${saysEn} ${who.name}. “${clue.en}”`,
    ),
    prompt: t(`Které číslo si ${who.name} myslí?`, `Which number is ${who.name} thinking of?`),
    claim: (value) => t(`${who.name} si myslí číslo ${value}.`, `${who.name} is thinking of ${value}.`),
    answer,
    slips,
    hints,
    solution,
  };
}

const wrongWay = (value: number, [opposite, oppositeEn]: Both): Slip =>
  slip(value, `Jdi pozpátku. ${opposite}`, `Go backwards. ${oppositeEn}`);

type Both = readonly [cs: string, en: string];
const UNDO_PLUS: Both = ['Opakem přičítání je odčítání.', 'The opposite of adding is taking away.'];
const UNDO_MINUS: Both = ['Opakem odčítání je přičítání.', 'The opposite of taking away is adding.'];
const UNDO_TIMES: Both = ['Opakem násobení je dělení.', 'The opposite of multiplying is dividing.'];
const UNDO_DIVIDE: Both = ['Opakem dělení je násobení.', 'The opposite of dividing is multiplying.'];

/** Nothing when the check would run below zero: children have not met such numbers yet. */
const check = (value: number, sum: string, result: number, wanted: number): Slip | false =>
  result >= 0 &&
  slip(value, `Zkouška: ${sum} = ${result}. Má ale vyjít ${wanted}.`, `Check it: ${sum} = ${result}. But it should make ${wanted}.`);

// ---------------------------------------------------------------------------------------------
// Tier 1: something was added or taken away
// ---------------------------------------------------------------------------------------------

function oneStep(rng: Rng, post: boolean): Problem {
  const step = rng.int(3, 15);
  const plus = chance(rng, 0.5);
  let start = plus ? rng.int(3, 25) : step + rng.int(3, 25);
  if (start === step) start += 1;
  const end = plus ? start + step : start - step;
  const sum = (n: number): string => `${n} ${plus ? '+' : '−'} ${step}`;
  const clue = plus
    ? rng.pick([
        t(`Když k němu přičtu ${step}, vyjde mi ${end}.`, `When I add ${step} to it, I get ${end}.`),
        t(`Když ho zvětším o ${step}, dostanu ${end}.`, `When I increase it by ${step}, I get ${end}.`),
      ])
    : rng.pick([
        t(`Když od něj odečtu ${step}, vyjde mi ${end}.`, `When I take away ${step}, I get ${end}.`),
        t(`Když ho zmenším o ${step}, dostanu ${end}.`, `When I decrease it by ${step}, I get ${end}.`),
      ]);
  const back = `${end} ${plus ? '−' : '+'} ${step}`;
  const wrong = plus ? end + step : Math.abs(end - step);
  return tell(rng, post, {
    key: `${plus ? '+' : '−'}${step}=${end}`,
    clue,
    answer: start,
    slips: [
      wrongWay(wrong, plus ? UNDO_PLUS : UNDO_MINUS),
      check(start + 1, sum(start + 1), end + 1, end),
      end > 1 && start - 1 >= (plus ? 1 : step) && check(start - 1, sum(start - 1), end - 1, end),
      check(start + 10, sum(start + 10), end + 10, end),
      start > 10 && start - 10 >= (plus ? 1 : step) && check(start - 10, sum(start - 10), end - 10, end),
    ],
    hints: [
      say(
        `Tajné číslo ${plus ? 'plus' : 'minus'} ${step} dá ${end}. Bylo na začátku větší, nebo menší než ${end}?`,
        `The secret number ${plus ? 'plus' : 'minus'} ${step} makes ${end}. Was it bigger or smaller than ${end}?`,
        expr(`□ ${plus ? '+' : '−'} ${step} = ${end}`),
      ),
      say(
        `Jdi pozpátku: ${plus ? `od čísla ${end} uber` : `k číslu ${end} přidej`} ${step}.`,
        `Go backwards: ${plus ? 'take' : 'add'} ${step} ${plus ? 'from' : 'to'} ${end}.`,
        step <= 10
          ? jumpLine([end, start], [`${plus ? '−' : '+'} ${step}`])
          : bars(plus ? row([asked(start), piece(step, 'b')], String(end)) : row([piece(end), piece(step, 'muted')], '?')),
      ),
    ],
    solution: say(`${back} = ${start}. Zkouška: ${sum(start)} = ${end}.`, `${back} = ${start}. Check: ${sum(start)} = ${end}.`, expr(`${back} = ${start}`, `${sum(start)} = ${end}`)),
  });
}

// ---------------------------------------------------------------------------------------------
// Tier 2: multiplied, divided, a part of it is known
// ---------------------------------------------------------------------------------------------

function timesStep(rng: Rng, post: boolean): Problem {
  const factor = rng.int(2, 8);
  const kind = weighted(rng, [
    ['times', 4],
    ['divided', 3],
    ['part', 3],
  ]);
  if (kind === 'times') {
    const start = rng.int(3, factor > 5 ? 9 : 12);
    const end = start * factor;
    const clue = rng.pick([
      t(`Když ho vynásobím ${words(factor, 'ins')}, vyjde mi ${end}.`, `When I multiply it by ${factor}, I get ${end}.`),
      t(`Když ho ${times(factor)} zvětším, dostanu ${end}.`, `When I make it ${timesEn(factor)} as big, I get ${end}.`),
    ]);
    return tell(rng, post, {
      key: `·${factor}=${end}`,
      clue,
      answer: start,
      slips: [
        slip(end - factor, 'Opakem násobení je dělení, ne odčítání.', 'The opposite of multiplying is dividing, not taking away.'),
        factor * end < 150 && wrongWay(factor * end, UNDO_TIMES),
        check(start + 1, `${start + 1} · ${factor}`, end + factor, end),
        check(start - 1, `${start - 1} · ${factor}`, end - factor, end),
        check(start + 2, `${start + 2} · ${factor}`, end + 2 * factor, end),
        start > 3 && check(start - 2, `${start - 2} · ${factor}`, end - 2 * factor, end),
      ],
      hints: [
        say(
          `Tajné číslo se do ${end} vejde ${times(factor)}. Jak velké je?`,
          `The secret number fits into ${end} ${timesEn(factor)}. How big is it?`,
          bars(row(same(factor, start, 'ask', '?'), String(end))),
        ),
        say(`Jdi pozpátku: opakem krát je děleno. Kolik je ${end} : ${factor}?`, `Go backwards: the opposite of times is divided by. What is ${end} : ${factor}?`, expr(`□ · ${factor} = ${end}`, `${end} : ${factor} = □`)),
      ],
      solution: say(`${end} : ${factor} = ${start}. Zkouška: ${start} · ${factor} = ${end}.`, `${end} : ${factor} = ${start}. Check: ${start} · ${factor} = ${end}.`, bars(row(same(factor, start), String(end)))),
    });
  }
  const end = rng.int(2, factor > 5 ? 9 : 10);
  const start = end * factor;
  const part = kind === 'part' && factor <= 6;
  const clue = part
    ? t(`Jeho ${fraction(factor)} je ${end}.`, `${factor === 2 ? 'Half' : capital(aFractionEn(factor))} of it is ${end}.`)
    : rng.pick([
        t(`Když ho vydělím ${words(factor, 'ins')}, vyjde mi ${end}.`, `When I divide it by ${factor}, I get ${end}.`),
        t(`Když ho ${times(factor)} zmenším, dostanu ${end}.`, `When I make it ${timesEn(factor)} smaller, I get ${end}.`),
      ]);
  const added = slip(
    end + factor,
    `To je ${end} + ${factor}. Ty ale skládáš ${count(factor, EQUAL_PART, 'acc')}, takže krát.`,
    `That is ${end} + ${factor}. But you are putting ${factor} equal parts together, so multiply.`,
  );
  return tell(rng, post, {
    key: `${part ? '1/' : ':'}${factor}=${end}`,
    clue,
    answer: start,
    slips: [
      end % factor === 0
        ? wrongWay(end / factor, UNDO_DIVIDE)
        : added,
      check(start + factor, `${start + factor} : ${factor}`, end + 1, end),
      end > 1 && check(start - factor, `${start - factor} : ${factor}`, end - 1, end),
      check(start + 2 * factor, `${start + 2 * factor} : ${factor}`, end + 2, end),
      added,
      start > 12 && start - 2 * factor > 0 && check(start - 2 * factor, `${start - 2 * factor} : ${factor}`, end - 2, end),
    ],
    hints: [
      say(
        part && factor === 2
          ? `Jedna polovina je ${end}. Kolik jsou obě dohromady?`
          : `Představ si tajné číslo rozdělené na ${count(factor, EQUAL_PART, 'acc')}. V jednom ${verb(end, 'je', 'jsou')} ${end}.`,
        part && factor === 2
          ? `One half is ${end}. How much are both of them together?`
          : `Imagine the secret number split into ${factor} equal parts. There ${end === 1 ? 'is' : 'are'} ${end} in one of them.`,
        bars(row(same(factor, end), '?')),
      ),
      say(`Slož díly zpátky dohromady: ${factor} · ${end}.`, `Put the parts back together: ${factor} · ${end}.`, expr(`□ : ${factor} = ${end}`, `${factor} · ${end} = □`)),
    ],
    solution: say(
      `${factor} · ${end} = ${start}. Zkouška: ${start} : ${factor} = ${end}.`,
      `${factor} · ${end} = ${start}. Check: ${part ? `a ${fractionEn(factor)} of ${start} is ${end}` : `${start} : ${factor} = ${end}`}.`,
      bars(row(same(factor, end), String(start))),
    ),
  });
}

// ---------------------------------------------------------------------------------------------
// Tier 3: two steps back
// ---------------------------------------------------------------------------------------------

type Step = { op: '+' | '−' | '·' | ':'; by: number };

const apply = (value: number, { op, by }: Step): number =>
  op === '+' ? value + by : op === '−' ? value - by : op === '·' ? value * by : value / by;
const INVERSE = { '+': '−', '−': '+', '·': ':', ':': '·' } as const;

/** "k němu přičtu 5", "výsledek vynásobím třemi" */
function doing({ op, by }: Step, first: boolean): Text {
  const [it, itEn] = first ? ['ho', 'it'] : ['výsledek', 'the result'];
  switch (op) {
    case '+':
      return t(first ? `k němu přičtu ${by}` : `přičtu ${by}`, first ? `add ${by} to it` : `add ${by}`);
    case '−':
      return t(first ? `od něj odečtu ${by}` : `odečtu ${by}`, `take away ${by}`);
    case '·':
      return t(`${it} vynásobím ${words(by, 'ins')}`, `multiply ${itEn} by ${by}`);
    case ':':
      return t(`${it} vydělím ${words(by, 'ins')}`, `divide ${itEn} by ${by}`);
  }
}

function twoSteps(rng: Rng, post: boolean): Problem {
  const factor = rng.int(2, 5);
  const amount = rng.int(2, 9);
  const kind = weighted(rng, [
    ['· +', 3],
    ['· −', 3],
    ['+ ·', 3],
    [': +', 2],
    [': −', 2],
  ]);
  let start = rng.int(2, 9);
  let steps: [Step, Step];
  if (kind === '· +') steps = [{ op: '·', by: factor }, { op: '+', by: amount }];
  else if (kind === '· −') steps = [{ op: '·', by: factor }, { op: '−', by: amount }];
  else if (kind === '+ ·') steps = [{ op: '+', by: amount }, { op: '·', by: factor }];
  else {
    start = factor * rng.int(kind === ': −' ? amount + 2 : 2, kind === ': −' ? amount + 6 : 9);
    if (start > 60) return twoSteps(rng, post);
    steps = [{ op: ':', by: factor }, { op: kind === ': +' ? '+' : '−', by: amount }];
  }
  const [one, two] = steps;
  const middle = apply(start, one);
  const end = apply(middle, two);
  if (end < 2 || end > 80 || (kind === '+ ·' && middle > 12)) return twoSteps(rng, post);

  const back2: Step = { op: INVERSE[two.op], by: two.by };
  const back1: Step = { op: INVERSE[one.op], by: one.by };
  const [first, second] = [doing(one, true), doing(two, false)];
  const symbol = ({ op, by }: Step): string => `${op} ${by}`;
  // The same way back, but in the wrong order or without turning the signs round.
  const wrongOrder = apply(apply(end, back1), back2);
  const notTurned = apply(end, { op: two.op === '+' ? '+' : two.op === '−' ? '−' : back2.op, by: two.by });
  const halfTurned = apply(notTurned, back1);
  return tell(rng, post, {
    key: `${symbol(one)} ${symbol(two)} = ${end}`,
    clue: t(
      `Nejdřív ${first.cs}, pak ${second.cs}. Vyjde mi ${end}.`,
      `First I ${first.en}, then I ${second.en}. I get ${end}.`,
    ),
    answer: start,
    slips: [
      slip(middle, 'Tolik to bylo po prvním kroku. Ten je potřeba vrátit taky.', 'That is the number after the first step. That step must be undone as well.'),
      slip(halfTurned, `Pozpátku se všechno obrací: místo ${symbol(two)} přijde ${symbol(back2)}.`, `Going back, everything turns round: instead of ${symbol(two)} comes ${symbol(back2)}.`),
      slip(wrongOrder, 'Začni od konce: nejdřív vrať poslední krok.', 'Start from the end: undo the last step first.'),
      check(start + 1, `${bracketed(start + 1, one, two)}`, apply(apply(start + 1, one), two), end),
      start > 1 && check(start - 1, `${bracketed(start - 1, one, two)}`, apply(apply(start - 1, one), two), end),
      one.op === ':' && check(start + factor, bracketed(start + factor, one, two), end + 1, end),
      one.op === ':' && check(start - factor, bracketed(start - factor, one, two), end - 1, end),
    ].filter((each) => each && !/[.,]\d/.test(each.why.cs)),
    hints: [
      say(
        `Jdi pozpátku od čísla ${end}. Který krok byl poslední? Ten vrať jako první.`,
        `Go backwards from ${end}. Which step was the last? Undo that one first.`,
        expr(`${bracketedBox(one, two)} = ${end}`),
      ),
      say(
        `Poslední krok byl ${symbol(two)}. Před ním to bylo ${end} ${symbol(back2)} = ${middle}. A co předtím?`,
        `The last step was ${symbol(two)}. Before it there was ${end} ${symbol(back2)} = ${middle}. And before that?`,
        expr(`${end} ${symbol(back2)} = ${middle}`, `${middle} ${symbol(back1)} = □`),
      ),
    ],
    solution: say(
      `Pozpátku: ${end} ${symbol(back2)} = ${middle} a ${middle} ${symbol(back1)} = ${start}.`,
      `Backwards: ${end} ${symbol(back2)} = ${middle} and ${middle} ${symbol(back1)} = ${start}.`,
      expr(`${end} ${symbol(back2)} = ${middle}`, `${middle} ${symbol(back1)} = ${start}`),
    ),
  });
}

/** Both steps as one expression, with a bracket where the order needs it. */
function bracketed(value: number | string, one: Step, two: Step): string {
  const inner = `${value} ${one.op} ${one.by}`;
  const outer = two.op === '·' || two.op === ':' ? `(${inner})` : inner;
  return `${outer} ${two.op} ${two.by}`;
}
const bracketedBox = (one: Step, two: Step): string => bracketed('□', one, two);
