/** calc.addsub: adding and subtracting in the head. */

import { NOUNS, count, from as z, ofThem, plural, verb } from '../czech';
import { countEn } from '../english';
import type { Explanation, Generator, HuntTask, Rng, Text, Tier } from '../types';
import { CHILDREN, atPost, did, his } from './cast';
import { asked, bars, chance, expr, farApart, hunt, jumpLine, piece, pose, range, row, say, slip, t, weighted } from './kit';
import type { Problem, Slip } from './kit';

const SKILL = 'calc.addsub';

export const addsub: Generator = (tier, mechanic, rng, wish) =>
  mechanic === 'hunt' ? swarm(tier, rng) : pose(SKILL, tier, mechanic, rng, problem(tier, rng, atPost(wish)));

function problem(tier: Tier, rng: Rng, post: boolean): Problem {
  if (tier === 1) return easy(rng, post);
  if (tier === 2) return carrying(rng, post);
  return weighted(rng, [
    [threeNumbers, 3],
    [takeTwice, 2],
    [plusMinus, 2],
    [round, 4],
  ])(rng);
}

type Sign = '+' | '−';
type Steps = Pick<Problem, 'hints' | 'solution'>;

// ---------------------------------------------------------------------------------------------
// Two numbers within 100
// ---------------------------------------------------------------------------------------------

/** Within 100, no ten is ever crossed. */
function easy(rng: Rng, post: boolean): Problem {
  const kind = weighted(rng, [
    ['tens', 1],
    ['ones', 2],
    ['mixed', 2],
    ['both', 4],
  ]);
  const tens = rng.int(3, 9);
  const ones = kind === 'tens' ? 0 : rng.int(3, 9);
  const partTens = kind === 'ones' ? 0 : rng.int(1, tens - 1);
  const partOnes = kind === 'tens' || kind === 'mixed' ? 0 : rng.int(2, ones - 1);
  const whole = tens * 10 + ones;
  const part = partTens * 10 + partOnes;
  return chance(rng, 0.5) ? subtraction(rng, post, whole, part) : addition(rng, post, whole - part, part);
}

/** Within 100, a ten is always crossed. */
function carrying(rng: Rng, post: boolean): Problem {
  const kind = weighted(rng, [
    ['ones', 3],
    ['both', 6],
    ['round', 1],
  ]);
  if (kind === 'round') {
    // From a round number: 60 − 24, 100 − 36.
    const whole = rng.pick([50, 60, 70, 80, 90, 100, 100]);
    const part = rng.int(1, whole / 10 - 2) * 10 + rng.int(1, 9);
    return subtraction(rng, post, whole, part);
  }
  const partOnes = rng.int(3, 9);
  const tens = rng.int(3, 9);
  const whole = tens * 10 + rng.int(1, partOnes - 1);
  const part = partOnes + (kind === 'ones' ? 0 : 10 * rng.int(1, tens - 2));
  return chance(rng, 0.5) ? subtraction(rng, post, whole, part) : addition(rng, post, whole - part, part);
}

const tenTooMany = (value: number): Slip =>
  slip(value, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.');
const tenTooFew = (value: number): Slip =>
  slip(value, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.');
const forgotTen = (value: number): Slip =>
  slip(value, 'Z jednotek vznikla ještě jedna desítka. Nezapomeň ji přičíst.', 'The ones made one more ten. Do not forget to add it.');
const wasPlus = (value: number): Slip =>
  slip(value, 'Tohle vyjde, když se čísla odečtou. Tady je ale plus.', 'That is what you get by subtracting. But this is a plus.');
const wasMinus = (value: number): Slip =>
  slip(value, 'Tohle vyjde, když se čísla sečtou. Tady je ale minus.', 'That is what you get by adding. But this is a minus.');

function addition(rng: Rng, post: boolean, a: number, b: number): Problem {
  const total = a + b;
  const carry = (a % 10) + (b % 10) >= 10;
  const text = `${a} + ${b}`;
  return {
    key: text,
    ...frame(rng, post, a, b, '+'),
    answer: total,
    slips: [
      carry && forgotTen(total - 10),
      !carry && b < 10 && a + 10 * b < 100 &&
        slip(a + 10 * b, `Číslo ${b} patří k jednotkám, ne k desítkám.`, `${b} belongs to the ones, not to the tens.`),
      b % 10 === 0 && a % 10 !== 0 &&
        slip(a + b / 10, 'Přičítáš celé desítky, jednotky se nezmění.', 'You are adding whole tens, the ones stay the same.'),
      farApart(a, b) && wasPlus(Math.abs(a - b)),
      tenTooMany(total + 10),
      tenTooFew(total - 10),
    ],
    ...addingSteps(a, b),
  };
}

function subtraction(rng: Rng, post: boolean, a: number, b: number): Problem {
  const rest = a - b;
  const [aOnes, bOnes] = [a % 10, b % 10];
  const borrow = aOnes < bOnes;
  const text = `${a} − ${b}`;
  const swapped = (Math.floor(a / 10) - Math.floor(b / 10)) * 10 + (bOnes - aOnes);
  return {
    key: text,
    ...frame(rng, post, a, b, '−'),
    answer: rest,
    max: 130,
    slips: [
      borrow &&
        slip(rest + 10, 'Jedna desítka se rozdělí na jednotky. Desítek pak zbude méně.', 'One ten is split into ones, so fewer tens are left.'),
      borrow && a < 100 &&
        slip(swapped, `Od ${aOnes} se ${bOnes} odečíst nedá a prohodit je nejde.`, `You cannot take ${bOnes} from ${aOnes}, and swapping them does not help.`),
      bOnes === 0 && aOnes !== 0 &&
        slip(a - b / 10, 'Ubíráš celé desítky, jednotky se nezmění.', 'You are taking away whole tens, the ones stay the same.'),
      !borrow && b < 10 &&
        slip(a - 10 * b, `Číslo ${b} patří k jednotkám, ne k desítkám.`, `${b} belongs to the ones, not to the tens.`),
      wasMinus(a + b),
      tenTooFew(rest - 10),
      tenTooMany(rest + 10),
    ],
    ...takingSteps(a, b),
  };
}

/** "47 + 20 = 67 a 67 + 8 = 75." */
const twoSteps = (first: string, second: string): Explanation =>
  say(`${first} a ${second}.`, `${first} and ${second}.`, expr(first, second));

function addingSteps(a: number, b: number): Steps {
  const total = a + b;
  const [aOnes, bOnes] = [a % 10, b % 10];
  const aTens = a - aOnes;
  if (aOnes === 0 && bOnes === 0) return roundSteps(a, b, '+', 10);
  if (bOnes === 0) {
    return {
      hints: [
        say(
          `Jednotky zůstanou. Kolik je ${aTens} + ${b}?`,
          `The ones stay. What is ${aTens} + ${b}?`,
          bars(row([piece(aTens), piece(aOnes, 'muted'), piece(b, 'b')], '?')),
        ),
        say(
          `${aTens} + ${b} = ${aTens + b}. Teď vrať jednotky: ${aOnes}.`,
          `${aTens} + ${b} = ${aTens + b}. Now put the ones back: ${aOnes}.`,
          expr(`${aTens} + ${b} = ${aTens + b}`, `${aTens + b} + ${aOnes} = □`),
        ),
      ],
      solution: twoSteps(`${aTens} + ${b} = ${aTens + b}`, `${aTens + b} + ${aOnes} = ${total}`),
    };
  }
  if (b < 10 && aOnes + b < 10) {
    return {
      hints: [
        say(`Desítky zůstanou. Kolik je ${aOnes} + ${b}?`, `The tens stay. What is ${aOnes} + ${b}?`),
        say(`Skoč po číselné ose o ${b} doprava.`, `Jump ${b} to the right along the number line.`, jumpLine([a, total], [`+ ${b}`])),
      ],
      solution: say(
        `${aOnes} + ${b} = ${aOnes + b}, takže ${a} + ${b} = ${total}.`,
        `${aOnes} + ${b} = ${aOnes + b}, so ${a} + ${b} = ${total}.`,
        jumpLine([a, total], [`+ ${b}`], { show: [total] }),
      ),
    };
  }
  if (b < 10) {
    const next = aTens + 10;
    const first = next - a;
    return {
      hints: [
        say(`Kolik chybí od ${a} do ${next}?`, `How many are missing from ${a} to ${next}?`, jumpLine([a, next], ['?'], { show: [next] })),
        say(
          `Přičti nejdřív ${first}, to je ${next}. Kolik ti ${z(b)} ${b} ještě zbývá?`,
          `Add ${first} first, that makes ${next}. How much of the ${b} is still left?`,
          jumpLine([a, next, total], [`+ ${first}`, '+ ?'], { show: [next] }),
        ),
      ],
      solution: twoSteps(`${a} + ${first} = ${next}`, `${next} + ${b - first} = ${total}`),
    };
  }
  const bTens = b - bOnes;
  const middle = a + bTens;
  const next = middle - aOnes + 10;
  return {
    hints: [
      say(
        `Přičti nejdřív desítky. Kolik je ${a} + ${bTens}?`,
        `Add the tens first. What is ${a} + ${bTens}?`,
        bars(row([piece(a), piece(bTens, 'b'), piece(bOnes, 'b')], '?')),
      ),
      aOnes + bOnes > 10
        ? say(
            `${a} + ${bTens} = ${middle}. Teď přičti ${bOnes}: nejdřív ${next - middle}, to je ${next}, a pak zbytek.`,
            `${a} + ${bTens} = ${middle}. Now add ${bOnes}: first ${next - middle}, that is ${next}, then the rest.`,
            jumpLine([middle, next, total], [`+ ${next - middle}`, '+ ?'], { show: [next] }),
          )
        : say(
            `${a} + ${bTens} = ${middle}. Teď přičti ještě ${bOnes}.`,
            `${a} + ${bTens} = ${middle}. Now add ${bOnes} more.`,
            expr(`${a} + ${bTens} = ${middle}`, `${middle} + ${bOnes} = □`),
          ),
    ],
    solution: twoSteps(`${a} + ${bTens} = ${middle}`, `${middle} + ${bOnes} = ${total}`),
  };
}

function takingSteps(a: number, b: number): Steps {
  const rest = a - b;
  const [aOnes, bOnes] = [a % 10, b % 10];
  const aTens = a - aOnes;
  if (aOnes === 0 && bOnes === 0) return roundSteps(a, b, '−', 10);
  if (rest < 10 && b > 20) return countUp(a, b);
  if (bOnes === 0) {
    return {
      hints: [
        say(
          `Jednotky zůstanou. Kolik je ${aTens} − ${b}?`,
          `The ones stay. What is ${aTens} − ${b}?`,
          bars(row([asked(rest), piece(b, 'muted')], String(a))),
        ),
        say(
          `${aTens} − ${b} = ${aTens - b}. Teď vrať jednotky: ${aOnes}.`,
          `${aTens} − ${b} = ${aTens - b}. Now put the ones back: ${aOnes}.`,
          expr(`${aTens} − ${b} = ${aTens - b}`, `${aTens - b} + ${aOnes} = □`),
        ),
      ],
      solution: twoSteps(`${aTens} − ${b} = ${aTens - b}`, `${aTens - b} + ${aOnes} = ${rest}`),
    };
  }
  if (b < 10 && aOnes >= b) {
    return {
      hints: [
        say(`Desítky zůstanou. Kolik je ${aOnes} − ${b}?`, `The tens stay. What is ${aOnes} − ${b}?`),
        say(`Skoč po číselné ose o ${b} doleva.`, `Jump ${b} to the left along the number line.`, jumpLine([a, rest], [`− ${b}`])),
      ],
      solution: say(
        `${aOnes} − ${b} = ${aOnes - b}, takže ${a} − ${b} = ${rest}.`,
        `${aOnes} − ${b} = ${aOnes - b}, so ${a} − ${b} = ${rest}.`,
        jumpLine([a, rest], [`− ${b}`], { show: [rest] }),
      ),
    };
  }
  if (b < 10) {
    return {
      hints: [
        say(
          `Kolik je potřeba ubrat, aby ${z(a)} ${a} zbylo ${aTens}?`,
          `How much must go so that ${aTens} is left of ${a}?`,
          jumpLine([a, aTens], ['?'], { show: [aTens] }),
        ),
        say(
          `Uber nejdřív ${aOnes}, zbude ${aTens}. Kolik ti ${z(b)} ${b} ještě zbývá ubrat?`,
          `Take away ${aOnes} first, ${aTens} is left. How much of the ${b} is still to go?`,
          jumpLine([a, aTens, rest], [`− ${aOnes}`, '− ?'], { show: [aTens] }),
        ),
      ],
      solution: twoSteps(`${a} − ${aOnes} = ${aTens}`, `${aTens} − ${b - aOnes} = ${rest}`),
    };
  }
  const bTens = b - bOnes;
  const middle = a - bTens;
  const down = middle - aOnes;
  return {
    hints: [
      say(
        `Uber nejdřív desítky. Kolik je ${a} − ${bTens}?`,
        `Take away the tens first. What is ${a} − ${bTens}?`,
        bars(row([asked(rest), piece(bOnes, 'muted'), piece(bTens, 'muted')], String(a))),
      ),
      aOnes > 0 && aOnes < bOnes
        ? say(
            `${a} − ${bTens} = ${middle}. Teď uber ${bOnes}: nejdřív ${aOnes}, to je ${down}, a pak zbytek.`,
            `${a} − ${bTens} = ${middle}. Now take away ${bOnes}: first ${aOnes}, that is ${down}, then the rest.`,
            jumpLine([middle, down, rest], [`− ${aOnes}`, '− ?'], { show: [down] }),
          )
        : say(
            `${a} − ${bTens} = ${middle}. Teď uber ještě ${bOnes}.`,
            `${a} − ${bTens} = ${middle}. Now take away ${bOnes} more.`,
            expr(`${a} − ${bTens} = ${middle}`, `${middle} − ${bOnes} = □`),
          ),
    ],
    solution: twoSteps(`${a} − ${bTens} = ${middle}`, `${middle} − ${bOnes} = ${rest}`),
  };
}

/** Close numbers, 63 − 58: it is easier to count up from the smaller one. */
function countUp(a: number, b: number): Steps {
  const next = b - (b % 10) + 10;
  const over = next < a && b % 10 !== 0;
  const first = say(
    `Ta čísla jsou blízko u sebe. Kolik chybí od ${b} do ${a}?`,
    `The numbers are close together. How many are missing from ${b} to ${a}?`,
    jumpLine([b, a], ['?'], { show: [a] }),
  );
  if (!over) {
    return {
      hints: [first, say(`Počítej kroky po jedné od ${b} do ${a}.`, `Count the steps by one from ${b} to ${a}.`)],
      solution: say(
        `Od ${b} do ${a} chybí ${a - b}, takže ${a} − ${b} = ${a - b}.`,
        `From ${b} to ${a} it is ${a - b}, so ${a} − ${b} = ${a - b}.`,
        jumpLine([b, a], [`+ ${a - b}`], { show: [a] }),
      ),
    };
  }
  return {
    hints: [
      first,
      say(`Skoč nejdřív na ${next} a potom na ${a}.`, `Jump to ${next} first and then to ${a}.`, jumpLine([b, next, a], ['+ ?', '+ ?'], { show: [next, a] })),
    ],
    solution: say(
      `Od ${b} do ${next} chybí ${next - b}, od ${next} do ${a} chybí ${a - next}. Dohromady ${a - b}.`,
      `From ${b} to ${next} it is ${next - b}, from ${next} to ${a} it is ${a - next}. Together ${a - b}.`,
      jumpLine([b, next, a], [`+ ${next - b}`, `+ ${a - next}`], { show: [next, a] }),
    ),
  };
}

const tape = (a: number, b: number, sign: Sign): Explanation['figure'] =>
  bars(sign === '+' ? row([piece(a), piece(b, 'b')], '?') : row([asked(a - b), piece(b, 'muted')], String(a)));

/** Whole tens or hundreds: count them like single things. */
function roundSteps(a: number, b: number, sign: Sign, unit: 10 | 100): Steps {
  const [x, y] = [a / unit, b / unit];
  const result = sign === '+' ? x + y : x - y;
  const short = `${x} ${sign} ${y}`;
  const inTens = unit === 10;
  return {
    hints: [
      say(
        `Počítej po ${inTens ? 'desítkách' : 'stovkách'}. Kolik je ${short}?`,
        `Count in ${inTens ? 'tens' : 'hundreds'}. What is ${short}?`,
        tape(a, b, sign),
      ),
      say(
        `${short} = ${result}. A teď z toho udělej ${inTens ? 'desítky' : 'stovky'}.`,
        `${short} = ${result}. Now turn that into ${inTens ? 'tens' : 'hundreds'}.`,
        expr(`${short} = ${result}`, `${a} ${sign} ${b} = □`),
      ),
    ],
    solution: so(short, result, a, b, sign, unit),
  };
}

/** Cover the last zero of both numbers, compute, uncover it again. */
function hiddenZero(a: number, b: number, sign: Sign): Steps {
  const short = `${a / 10} ${sign} ${b / 10}`;
  const result = (sign === '+' ? a + b : a - b) / 10;
  return {
    hints: [
      say(`Zakryj u obou čísel poslední nulu. Kolik je ${short}?`, `Cover the last zero of both numbers. What is ${short}?`, tape(a, b, sign)),
      say(`${short} = ${result}. Teď nulu zase odkryj.`, `${short} = ${result}. Now uncover the zero again.`, expr(`${short} = ${result}`, `${a} ${sign} ${b} = □`)),
    ],
    solution: so(short, result, a, b, sign, 10),
  };
}

function so(short: string, result: number, a: number, b: number, sign: Sign, unit: number): Explanation {
  const full = `${a} ${sign} ${b} = ${result * unit}`;
  return say(`${short} = ${result}, takže ${full}.`, `${short} = ${result}, so ${full}.`, expr(`${short} = ${result}`, full));
}

// ---------------------------------------------------------------------------------------------
// Little stories
// ---------------------------------------------------------------------------------------------

interface Frame {
  story: Text;
  prompt: Text;
  claim: (value: number) => Text;
}

/** "Přiletí 7 dalších", "Přiletí 3 další" */
const others = (n: number): string => (plural(n) === 2 ? 'dalších' : 'další');

const firefliesAndLanterns = (a: number, b: number): Frame[] => [
  {
    story: t(
      `Nad loukou svítí ${count(a, NOUNS.firefly)}. Přiletí ${b} ${others(b)}.`,
      `There are ${countEn(a, NOUNS.firefly)} over the meadow. Then ${b} more arrive.`,
    ),
    prompt: t('Kolik jich svítí teď?', 'How many are there now?'),
    claim: (n) => t(`Teď svítí ${count(n, NOUNS.firefly)}.`, `Now there are ${countEn(n, NOUNS.firefly)}.`),
  },
  {
    story: t(
      `Na náměstí visí ${count(a, NOUNS.lampion)}. Děti pověsí ještě ${b}.`,
      `There are ${countEn(a, NOUNS.lampion)} in the square. The children hang up ${b} more.`,
    ),
    prompt: t('Kolik jich tam bude viset?', 'How many will there be?'),
    claim: (n) => t(`${verb(n, 'Bude', 'Budou')} tam viset ${count(n, NOUNS.lampion)}.`, `There will be ${countEn(n, NOUNS.lampion)}.`),
  },
];

const pigeonsAndLetters = (a: number, b: number): Frame[] => [
  {
    story: t(
      `Na střeše sedí ${count(a, NOUNS.pigeon)}. Přiletí ${b} ${others(b)}.`,
      `There are ${countEn(a, NOUNS.pigeon)} on the roof. Then ${b} more arrive.`,
    ),
    prompt: t('Kolik jich tam sedí teď?', 'How many are there now?'),
    claim: (n) => t(`Teď na střeše sedí ${count(n, NOUNS.pigeon)}.`, `Now there are ${countEn(n, NOUNS.pigeon)}.`),
  },
  {
    story: t(
      `Na poště leží ${count(a, NOUNS.letter)}. Křikla přinese ještě ${b}.`,
      `There are ${countEn(a, NOUNS.letter)} at the post office. Křikla brings ${b} more.`,
    ),
    prompt: t('Kolik jich tam bude ležet?', 'How many will there be?'),
    claim: (n) => t(`${verb(n, 'Bude', 'Budou')} tam ležet ${count(n, NOUNS.letter)}.`, `There will be ${countEn(n, NOUNS.letter)}.`),
  },
];

const fromTheSwarm = (a: number, b: number): Frame => ({
  story: t(
    `V roji letí ${count(a, NOUNS.mosquito)}. Tvůj netopýr ${ofThem(b)}chytí ${b}.`,
    `A swarm of ${countEn(a, NOUNS.mosquito)} flies by. Your bat catches ${b}.`,
  ),
  prompt: t('Kolik jich zbude?', 'How many are left?'),
  claim: (n) =>
    t(`${verb(n, 'Zbude', 'Zbudou')} ${count(n, NOUNS.mosquito)}.`, `${countEn(n, NOUNS.mosquito)} ${n === 1 ? 'is' : 'are'} left.`),
});

const fromTheSack = (a: number, b: number): Frame => ({
  story: t(
    `V pytli ${verb(a, 'je', 'jsou')} ${count(a, NOUNS.letter)}. Tvoje poletuška ${ofThem(b)}roznese ${b}.`,
    `There are ${countEn(a, NOUNS.letter)} in the sack. Your flying squirrel delivers ${b}.`,
  ),
  prompt: t('Kolik jich zbude?', 'How many are left?'),
  claim: (n) => t(`${verb(n, 'Zbude', 'Zbudou')} ${count(n, NOUNS.letter)}.`, `${countEn(n, NOUNS.letter)} ${n === 1 ? 'is' : 'are'} left.`),
});

/** The bare sum, or in about a third of the tasks a one-step story around it. */
function frame(rng: Rng, post: boolean, a: number, b: number, sign: Sign): Pick<Problem, 'prompt' | 'story' | 'claim'> {
  const sum = `${a} ${sign} ${b}`;
  if (a < 11 || !chance(rng, 0.35)) return bare(sum);
  const child = rng.pick(CHILDREN);
  const arriving: Frame[] = [
    ...(post ? pigeonsAndLetters : firefliesAndLanterns)(a, b),
    {
      story: t(
        `${child.name} vyjde na věž ${count(a, NOUNS.step, 'acc')}, vydechne si a vyjde ještě ${b}.`,
        `${child.name} climbs ${countEn(a, NOUNS.step)} of the tower, catches ${his(child)} breath and climbs ${b} more.`,
      ),
      prompt: t('Kolik schodů to je celkem?', 'How many steps is that in all?'),
      claim: (n) => t(`Celkem je to ${count(n, NOUNS.step)}.`, `That is ${countEn(n, NOUNS.step)} in all.`),
    },
  ];
  const leaving: Frame[] = [
    (post ? fromTheSack : fromTheSwarm)(a, b),
    {
      story: t(
        `V městečku svítí ${count(a, NOUNS.window)}. Potom ${count(b, NOUNS.window)} ${verb(b, 'zhasne', 'zhasnou')}.`,
        `There are ${a} lit windows in the town. Then ${b} of them ${b === 1 ? 'goes' : 'go'} dark.`,
      ),
      prompt: t('Kolik oken ještě svítí?', 'How many windows are still lit?'),
      claim: (n) => t(`Ještě svítí ${count(n, NOUNS.window)}.`, `${countEn(n, NOUNS.window)} ${n === 1 ? 'is' : 'are'} still lit.`),
    },
    {
      story: t(
        `Na věž vede ${count(a, NOUNS.step)}. ${child.name} už ${ofThem(b)}${did(child, 'vyšel', 'vyšl')} ${b}.`,
        `There are ${countEn(a, NOUNS.step)} up the tower. ${child.name} has already climbed ${b}.`,
      ),
      prompt: t('Kolik schodů ještě zbývá?', 'How many steps are left?'),
      claim: (n) =>
        t(`Ještě ${verb(n, 'zbývá', 'zbývají')} ${count(n, NOUNS.step)}.`, `${countEn(n, NOUNS.step)} ${n === 1 ? 'is' : 'are'} left.`),
    },
  ];
  return rng.pick(sign === '+' ? arriving : leaving);
}

const bare = (sum: string): Pick<Problem, 'prompt' | 'claim'> => ({
  prompt: t(`Kolik je ${sum}?`, `What is ${sum}?`),
  claim: (value) => t(`${sum} = ${value}`, `${sum} = ${value}`),
});

// ---------------------------------------------------------------------------------------------
// Tier 3: three numbers, round hundreds
// ---------------------------------------------------------------------------------------------

/** A number that is not a whole ten. */
const uneven = (rng: Rng, low: number, high: number): number => {
  const n = rng.int(low, high);
  return n % 10 === 0 ? n - rng.int(1, 4) : n;
};

/** 25 + 36 + 14: two of the numbers make whole tens. */
function threeNumbers(rng: Rng): Problem {
  const tens = 10 * rng.int(3, 7);
  const x = uneven(rng, 15, tens - 11);
  const y = tens - x;
  const other = rng.int(6, 38);
  const order = weighted(rng, [
    [[other, x, y], 3],
    [[x, other, y], 4],
    [[x, y, other], 1],
  ]);
  const text = order.join(' + ');
  const total = tens + other;
  const last = order[2] as number;
  return {
    key: text,
    ...bare(text),
    answer: total,
    slips: [
      slip(total - last, `Ještě zbývá přičíst poslední číslo: ${last}.`, `The last number is still to be added: ${last}.`),
      forgotTen(total - 10),
      tenTooMany(total + 10),
    ],
    hints: [
      say('Najdi dvě čísla, která spolu dají celé desítky. Začni jimi.', 'Find two numbers that make whole tens. Start with them.', expr(text)),
      say(`${x} + ${y} = ${tens}. K tomu přičti ${other}.`, `${x} + ${y} = ${tens}. Add ${other} to that.`, expr(`${x} + ${y} = ${tens}`, `${tens} + ${other} = □`)),
    ],
    solution: twoSteps(`${x} + ${y} = ${tens}`, `${tens} + ${other} = ${total}`),
  };
}

/** 90 − 17 − 23: both numbers can go at once. */
function takeTwice(rng: Rng): Problem {
  const tens = 10 * rng.int(2, 6);
  const b = uneven(rng, 7, tens - 5);
  const c = tens - b;
  const rest = rng.int(11, 100 - tens);
  const a = tens + rest;
  const text = `${a} − ${b} − ${c}`;
  return {
    key: text,
    ...bare(text),
    answer: rest,
    max: 120,
    slips: [
      slip(a - b, `Ještě zbývá odečíst ${c}.`, `${c} is still to be taken away.`),
      slip(a - b + c, `Číslo ${c} se má také odečíst, ne přičíst.`, `${c} is to be taken away as well, not added.`),
      tenTooFew(rest - 10),
      tenTooMany(rest + 10),
    ],
    hints: [
      say(
        `Ubíráš dvakrát. Kolik je to dohromady: ${b} + ${c}?`,
        `You take away twice. How much is it together: ${b} + ${c}?`,
        bars(row([asked(rest), piece(b, 'muted'), piece(c, 'muted')], String(a))),
      ),
      say(`Dohromady ubíráš ${tens}. Kolik je ${a} − ${tens}?`, `Together you take away ${tens}. What is ${a} − ${tens}?`, expr(`${b} + ${c} = ${tens}`, `${a} − ${tens} = □`)),
    ],
    solution: twoSteps(`${b} + ${c} = ${tens}`, `${a} − ${tens} = ${rest}`),
  };
}

/** 48 + 35 − 28: a clever order makes it easy. */
function plusMinus(rng: Rng): Problem {
  const tens = 10 * rng.int(1, 5);
  const c = uneven(rng, 15, 49);
  const a = c + tens;
  const b = rng.int(6, 39);
  const answer = tens + b;
  const text = `${a} + ${b} − ${c}`;
  return {
    key: text,
    ...bare(text),
    answer,
    slips: [
      slip(a + b, `Ještě zbývá odečíst ${c}.`, `${c} is still to be taken away.`),
      slip(tens, `Ještě zbývá přičíst ${b}.`, `${b} is still to be added.`),
      tenTooMany(answer + 10),
      tenTooFew(answer - 10),
    ],
    hints: [
      say(`Pořadí si můžeš vybrat. Zkus nejdřív ${a} − ${c}.`, `You may choose the order. Try ${a} − ${c} first.`, expr(text)),
      say(`${a} − ${c} = ${tens}. Teď přičti ${b}.`, `${a} − ${c} = ${tens}. Now add ${b}.`, expr(`${a} − ${c} = ${tens}`, `${tens} + ${b} = □`)),
    ],
    solution: twoSteps(`${a} − ${c} = ${tens}`, `${tens} + ${b} = ${answer}`),
  };
}

/** 180 + 40, 720 − 300: hundreds and tens. */
function round(rng: Rng): Problem {
  const kind = weighted(rng, [
    ['hundreds', 1],
    ['cross', 3],
    ['big', 2],
  ]);
  let whole: number;
  let part: number;
  if (kind === 'hundreds') {
    whole = 100 * rng.int(5, 10);
    part = 100 * rng.int(2, whole / 100 - 2);
  } else if (kind === 'cross') {
    const tens = 10 * rng.int(0, 6);
    whole = 100 * rng.int(2, 8) + tens;
    part = tens + 10 * rng.int(1, 9 - tens / 10);
  } else {
    whole = 100 * rng.int(4, 9) + 10 * rng.int(1, 9);
    part = 100 * rng.int(1, Math.floor(whole / 100) - 2);
  }
  const minus = chance(rng, 0.5);
  const sign: Sign = minus ? '−' : '+';
  const a = minus ? whole : whole - part;
  const answer = minus ? whole - part : whole;
  const ofTen = minus ? a - part / 10 : a + part / 10;
  const text = `${a} ${sign} ${part}`;
  return {
    key: text,
    ...bare(text),
    answer,
    max: 1200,
    slips: [
      part % 100 !== 0 && minus &&
        slip(answer + 100, 'Jedna stovka se rozdělí na desítky. Stovek pak zbude méně.', 'One hundred is split into tens, so fewer hundreds are left.'),
      part % 100 !== 0 && !minus &&
        slip(answer - 100, 'Z desítek vznikla ještě jedna stovka. Nezapomeň ji přičíst.', 'The tens made one more hundred. Do not forget to add it.'),
      part % 100 === 0
        ? slip(ofTen, `Pozor, ${part} jsou stovky, ne desítky.`, `${part} means hundreds, not tens.`)
        : slip(ofTen, `Pozor, ${part} jsou desítky, ne jednotky.`, `${part} means tens, not ones.`),
      minus ? wasMinus(a + part) : farApart(a, part) && wasPlus(Math.abs(a - part)),
      tenTooMany(answer + 10),
      tenTooFew(answer - 10),
    ],
    ...(a % 100 === 0 && part % 100 === 0 ? roundSteps(a, part, sign, 100) : hiddenZero(a, part, sign)),
  };
}

// ---------------------------------------------------------------------------------------------
// Swarms: sums with the same result, or over a hundred
// ---------------------------------------------------------------------------------------------

/** Two-digit sums and differences with the given result that need carrying, or that do not. */
function sumsOf(result: number, carry: boolean): string[] {
  const found: string[] = [];
  for (const b of range(2, result - 2)) {
    const a = result - b;
    if (a > 99 || b > 99 || (a < b && !carry)) continue;
    if ((a % 10) + (b % 10) >= 10 === carry) found.push(`${a} + ${b}`);
  }
  for (const b of range(2, 99 - result)) {
    const a = result + b;
    if (a % 10 < b % 10 === carry) found.push(`${a} − ${b}`);
  }
  return found;
}

/** Result of "a + b" or "a − b". */
function valueOf(label: string): number {
  const [a, sign, b] = label.split(' ') as [string, Sign, string];
  return sign === '+' ? Number(a) + Number(b) : Number(a) - Number(b);
}

const equation = (label: string): string => `${label} = ${valueOf(label)}`;

/** Shows one item to catch and one to let go. */
const example = (good: string, bad: string): Explanation =>
  say(
    `${good} je ${valueOf(good)}, ten chytej. ${bad} je ${valueOf(bad)}, ten nech letět.`,
    `${good} is ${valueOf(good)}, catch it. ${bad} is ${valueOf(bad)}, let it fly.`,
    expr(equation(good), equation(bad)),
  );

function swarm(tier: Tier, rng: Rng): HuntTask {
  if (tier === 3 && chance(rng, 0.4)) return overHundred(rng);
  const carry = tier > 1;
  const result =
    tier === 1
      ? 10 * rng.int(2, 7) + rng.int(3, 8)
      : tier === 2
        ? 10 * rng.int(3, 8) + rng.int(1, 6)
        : rng.pick([100, 100, 100, 110, 120]);
  const digits = result % 10;
  const swapped = digits * 10 + Math.floor(result / 10);
  const wrong = [result + 10, result - 10, result + 1, result - 1, result - 2];
  if (tier < 3 && digits > 1 && swapped !== result) wrong.push(swapped);
  // Half of the items are differences, where the numbers stay within 100.
  const some = (value: number, howMany: number): string[] => {
    const labels = rng.shuffle(sumsOf(value, carry && value !== 99));
    const minus = labels.filter((label) => label.includes('−')).slice(0, Math.floor(howMany / 2));
    const plus = labels.filter((label) => label.includes('+'));
    return [...minus, ...plus.slice(0, howMany - minus.length)];
  };
  const good = some(result, 5);
  return hunt(SKILL, tier, rng, {
    key: `=${result}:${good[good.length - 1]}`,
    prompt: t(`Chytej příklady s výsledkem ${result}.`, `Catch the sums that make ${result}.`),
    good,
    bad: wrong.flatMap((value) => some(value, 2)),
    hints: (goods, bads) => [
      say(
        `Spočítej nejdřív jednotky: výsledek musí končit číslicí ${digits}. Pak zkontroluj i desítky.`,
        `Work out the ones first: the result must end in ${digits}. Then check the tens as well.`,
      ),
      example(goods[0] as string, bads[0] as string),
    ],
    solution: (goods) =>
      say(
        `Výsledek ${result} mají: ${goods.join(', ')}.`,
        `These make ${result}: ${goods.join(', ')}.`,
        expr(...goods.map(equation)),
      ),
  });
}

/** Over a hundred: a rough look is enough, except close to the border. */
function overHundred(rng: Rng): HuntTask {
  const make = (low: number, high: number, howMany: number): string[] =>
    range(1, howMany).map(() => {
      const total = rng.int(low, high);
      const a = rng.int(Math.max(12, total - 88), Math.min(88, total - 12));
      return `${a} + ${total - a}`;
    });
  const good = [...make(101, 105, 2), ...make(106, 140, 4)];
  const exact = 10 * rng.int(2, 8);
  return hunt(SKILL, 3, rng, {
    key: `>100:${good[0]}`,
    prompt: t('Chytej příklady s výsledkem větším než 100.', 'Catch the sums that make more than 100.'),
    good,
    bad: [`${exact} + ${100 - exact}`, ...make(94, 99, 3), ...make(70, 93, 5)],
    hints: (goods, bads) => [
      say(
        'Sečti nejdřív jen desítky. Kde jsou skoro na stovce, přidej i jednotky.',
        'Add just the tens first. Where they are close to a hundred, add the ones too.',
      ),
      example(goods[0] as string, bads[0] as string),
    ],
    solution: (goods) =>
      say(`Více než 100 mají: ${goods.join(', ')}.`, `These make more than 100: ${goods.join(', ')}.`, expr(...goods.map(equation))),
  });
}
