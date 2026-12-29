/** calc.muldiv: times tables, division, round tens. */

import { NOUNS, count, figure, many, verb, words } from '../czech';
import { countEn } from '../english';
import type { Noun } from '../czech';
import type { ChainTask, DotsFigure, Generator, HuntTask, Rng, Tier } from '../types';
import { ICONS, atPost } from './cast';
import { capital, chain, chance, expr, hunt, jumpLine, line, pose, range, say, slip, t, weighted } from './kit';
import type { Problem } from './kit';

const SKILL = 'calc.muldiv';

export const muldiv: Generator = (tier, mechanic, rng, wish) => {
  if (mechanic === 'chain') return multiples(tier, rng);
  if (mechanic === 'hunt') return tier === 3 && chance(rng, 0.6) ? sameProduct(rng) : catchMultiples(tier, rng);
  return pose(SKILL, tier, mechanic, rng, problem(tier, rng, atPost(wish)));
};

const HARD = [6, 7, 8, 9] as const;

function problem(tier: Tier, rng: Rng, post: boolean): Problem {
  if (tier === 1) {
    const [a, b] = rng.shuffle([rng.pick([2, 3, 4, 5, 3, 4, 5, 10]), rng.int(3, 9)]) as [number, number];
    return product(rng, post, a, b);
  }
  if (tier === 2) {
    const factor = rng.pick(HARD);
    if (chance(rng, 0.5)) {
      const [a, b] = rng.shuffle([factor, rng.int(3, 9)]) as [number, number];
      return product(rng, post, a, b);
    }
    const divisor = chance(rng, 0.7) ? factor : rng.int(2, 5);
    return quotient(divisor, rng.int(divisor < 6 ? 5 : 3, 9));
  }
  return weighted(rng, [
    [overTen, 2],
    [roundProduct, 3],
    [roundQuotient, 3],
    [hardQuotient, 1],
  ])(rng);
}

const equals = (text: string) => (value: number) => t(`${text} = ${value}`, `${text} = ${value}`);
const question = (text: string) => t(`Kolik je ${text}?`, `What is ${text}?`);

// ---------------------------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------------------------

/** Confusions of children who learn the tables by ear. */
const MIXED_UP: Record<number, number> = { 54: 56, 56: 54, 42: 48, 48: 42, 63: 64, 64: 63, 72: 74, 49: 48, 36: 32, 24: 28, 28: 24, 32: 36 };

function product(rng: Rng, post: boolean, a: number, b: number): Problem {
  const text = `${a} · ${b}`;
  const result = a * b;
  const story = chance(rng, 0.35) && a >= 3 && a <= 9 && b <= 9 ? groupStory(rng, post, a, b) : undefined;
  const icon = story?.icon ?? rng.pick(ICONS[post ? 1 : 0]);
  return {
    key: [a, b].sort((x, y) => x - y).join(' · '),
    ...(story?.texts ?? { prompt: question(text), claim: equals(text) }),
    answer: result,
    max: 100,
    slips: [
      slip(a + b, `To je ${a} + ${b}. Krát ale znamená ${count(a, NOUNS.group, 'acc')} po ${b}.`, `That is ${a} + ${b}. Times means ${a} groups of ${b}.`),
      slip(result - b, `Tolik je ${a - 1} · ${b}. Jedna skupinka ještě chybí.`, `That is ${a - 1} · ${b}. One group is still missing.`),
      slip(result + b, `Tolik je ${a + 1} · ${b}. To je o jednu skupinku více.`, `That is ${a + 1} · ${b}. That is one group too many.`),
      MIXED_UP[result] !== undefined &&
        slip(MIXED_UP[result], 'Tyhle dva výsledky se pletou skoro každému. Přepočítej to.', 'Almost everyone mixes these two up. Count again.'),
      slip(result + a, `Tolik je ${a} · ${b + 1}. Přepočítej to ještě jednou.`, `That is ${a} · ${b + 1}. Count again.`),
      slip(result - a, `Tolik je ${a} · ${b - 1}. Přepočítej to ještě jednou.`, `That is ${a} · ${b - 1}. Count again.`),
    ],
    ...productSteps(a, b, icon),
  };
}

type Steps = Pick<Problem, 'hints' | 'solution'>;

/** Up to this product the groups are drawn; larger ones are split. */
const DRAWN = 36;

function productSteps(a: number, b: number, icon: DotsFigure['icon']): Steps {
  const result = a * b;
  const text = `${a} · ${b}`;
  if (a === 10 || b === 10) {
    const other = a === 10 ? b : a;
    return {
      hints: [
        say('Krát deset: z jednotek se stanou desítky.', 'Times ten: ones turn into tens.'),
        say(
          `Kolik ${verb(other, 'je', 'jsou')} ${count(other, NOUNS.group)} po deseti? Připiš nulu.`,
          `How much is ${other} groups of ten? Write a zero at the end.`,
        ),
      ],
      solution: say(
        `${text} = ${result}. Číslo ${other} dostalo na konec nulu.`,
        `${text} = ${result}. The ${other} got a zero at the end.`,
        expr(`${text} = ${result}`),
      ),
    };
  }
  if (result <= DRAWN) {
    const picture: DotsFigure = { kind: 'dots', icon, groups: Array.from({ length: a }, () => b), boxed: true };
    const inGroups = `${count(a, NOUNS.group)} po ${words(b, 'loc', 'f')}`;
    const added = Array.from({ length: a }, () => b).join(' + ');
    const start = range(b, Math.min(result - b, b * 3), b).join(', ');
    return {
      hints: [
        say(
          `${text} ${verb(a, 'je', 'jsou')} ${inGroups}. Kolik je to dohromady?`,
          `${text} means ${a} groups of ${b}. How many is that altogether?`,
          picture,
        ),
        say(
          `Skákej po ${words(b, 'loc', 'f')}: ${start}… Skoků je celkem ${a}.`,
          `Jump in ${b}s: ${start}… There are ${a} jumps in all.`,
          jumpLine(range(0, result, b), range(1, a).map(() => `+ ${b}`), { step: b }),
        ),
      ],
      solution:
        a <= 5
          ? say(`${text} = ${added} = ${result}.`, `${text} = ${added} = ${result}.`, picture)
          : say(`${inGroups}: ${text} = ${result}.`, `${a} groups of ${b}: ${text} = ${result}.`, picture),
    };
  }
  // Split the harder factor: nine is ten less one, the others are five and something.
  const [split, kept] = a >= b ? [a, b] : [b, a];
  if (split === 9) {
    return {
      hints: [
        say(`Vezmi si na pomoc desítku. Kolik je 10 · ${kept}?`, `Let ten help you. What is 10 · ${kept}?`, expr(line(text), line(`10 · ${kept}`))),
        say(`10 · ${kept} = ${10 * kept}. To je o jednu ${figure(kept, 'acc')} více, tak ji uber.`, `10 · ${kept} = ${10 * kept}. That is one ${kept} too many, so take it away.`, expr(`10 · ${kept} = ${10 * kept}`, `${10 * kept} − ${kept} = □`)),
      ],
      solution: say(`10 · ${kept} = ${10 * kept} a ${10 * kept} − ${kept} = ${result}.`, `10 · ${kept} = ${10 * kept} and ${10 * kept} − ${kept} = ${result}.`, expr(`10 · ${kept} = ${10 * kept}`, `${10 * kept} − ${kept} = ${result}`)),
    };
  }
  const extra = split - 5;
  return {
    hints: [
      say(`Vezmi si na pomoc pětku. Kolik je 5 · ${kept}?`, `Let five help you. What is 5 · ${kept}?`, expr(line(text), line(`5 · ${kept}`))),
      say(
        `5 · ${kept} = ${5 * kept}. K tomu přidej ještě ${extra} · ${kept}.`,
        `5 · ${kept} = ${5 * kept}. Now add ${extra} · ${kept}.`,
        expr(`5 · ${kept} = ${5 * kept}`, `${extra} · ${kept} = ${extra * kept}`, `${5 * kept} + ${extra * kept} = □`),
      ),
    ],
    solution: say(
      `5 · ${kept} = ${5 * kept}, ${extra} · ${kept} = ${extra * kept}, dohromady ${result}.`,
      `5 · ${kept} = ${5 * kept}, ${extra} · ${kept} = ${extra * kept}, together ${result}.`,
      expr(`5 · ${kept} = ${5 * kept}`, `${extra} · ${kept} = ${extra * kept}`, `${text} = ${result}`),
    ),
  };
}

interface Scene {
  each: string;
  eachEn: string;
  place: Noun;
  thing: Noun;
  icon: DotsFigure['icon'];
  /** Verb for two to four things, where it differs. */
  verbs: [string, string];
  /** How many things fit there. */
  max: number;
}

const LIT_WINDOW: Noun = { ...NOUNS.window, en: ['lit window', 'lit windows'] };
const SCENES: readonly Scene[] = [
  { each: 'Na každém leknínu', eachEn: 'on every water lily', place: NOUNS.waterlily, thing: NOUNS.frog, icon: 'frog', verbs: ['sedí', 'sedí'], max: 6 },
  { each: 'Na každé větvi', eachEn: 'on every branch', place: NOUNS.branch, thing: NOUNS.bat, icon: 'star', verbs: ['visí', 'visí'], max: 9 },
  { each: 'V každém domě', eachEn: 'in every house', place: NOUNS.house, thing: LIT_WINDOW, icon: 'lantern', verbs: ['svítí', 'svítí'], max: 9 },
  { each: 'Na každé girlandě', eachEn: 'on every garland', place: NOUNS.garland, thing: NOUNS.lampion, icon: 'lantern', verbs: ['visí', 'visí'], max: 9 },
  { each: 'V každé krabičce', eachEn: 'in every box', place: NOUNS.box, thing: NOUNS.crystal, icon: 'star', verbs: ['je', 'jsou'], max: 9 },
];

const POST_SCENES: readonly Scene[] = [
  { each: 'V každé obálce', eachEn: 'in every envelope', place: NOUNS.envelope, thing: NOUNS.stamp, icon: 'star', verbs: ['je', 'jsou'], max: 9 },
  { each: 'Na každé větvi', eachEn: 'on every branch', place: NOUNS.branch, thing: NOUNS.jay, icon: 'star', verbs: ['sedí', 'sedí'], max: 9 },
  { each: 'V každém domě', eachEn: 'in every house', place: NOUNS.house, thing: LIT_WINDOW, icon: 'star', verbs: ['svítí', 'svítí'], max: 9 },
  { each: 'V každém pytli', eachEn: 'in every sack', place: NOUNS.sack, thing: NOUNS.letter, icon: 'letter', verbs: ['je', 'jsou'], max: 9 },
  { each: 'V každém pytlíku', eachEn: 'in every bag', place: NOUNS.bag, thing: NOUNS.nut, icon: 'nut', verbs: ['je', 'jsou'], max: 9 },
];

/** "Na každém leknínu sedí 4 žáby. Leknínů je 6." */
function groupStory(rng: Rng, post: boolean, a: number, b: number): { texts: Pick<Problem, 'story' | 'prompt' | 'claim'>; icon: DotsFigure['icon'] } {
  const { each, eachEn, place, thing, icon, verbs } = rng.pick((post ? POST_SCENES : SCENES).filter(({ max }) => b <= max));
  const places = a >= 5 ? `${capital(many(place))} je` : `${capital(place.nom[1])} jsou`;
  return {
    icon,
    texts: {
      story: t(
        `${each} ${verb(b, ...verbs)} ${count(b, thing)}. ${places} ${a}.`,
        `There ${b === 1 ? 'is' : 'are'} ${countEn(b, thing)} ${eachEn}. There are ${countEn(a, place)}.`,
      ),
      prompt: t(`Kolik ${many(thing)} je to celkem?`, `How many ${thing.en[1]} is that in all?`),
      claim: (n) => t(`Celkem je to ${count(n, thing)}.`, `That is ${countEn(n, thing)} in all.`),
    },
  };
}
// ---------------------------------------------------------------------------------------------
// Quotients
// ---------------------------------------------------------------------------------------------

function quotient(divisor: number, result: number): Problem {
  const whole = divisor * result;
  const text = `${whole} : ${divisor}`;
  const known = result > 5 ? 5 : 2;
  return {
    key: text,
    prompt: question(text),
    claim: equals(text),
    answer: result,
    near: [1, -1, 2, -2, 10],
    slips: [
      slip(result + 1, `${result + 1} · ${divisor} = ${whole + divisor}, a to je moc.`, `${result + 1} · ${divisor} = ${whole + divisor}, and that is too much.`),
      result > 1 && slip(result - 1, `${result - 1} · ${divisor} = ${whole - divisor}, a to je málo.`, `${result - 1} · ${divisor} = ${whole - divisor}, and that is too little.`),
      slip(whole - divisor, 'Tohle vyjde, když se odčítá. Tady se ale dělí.', 'That is what you get by subtracting. But here you divide.'),
      result > 3 && slip(result - 2, `${result - 2} · ${divisor} = ${whole - 2 * divisor}, a to je málo.`, `${result - 2} · ${divisor} = ${whole - 2 * divisor}, and that is too little.`),
      slip(result + 2, `${result + 2} · ${divisor} = ${whole + 2 * divisor}, a to je moc.`, `${result + 2} · ${divisor} = ${whole + 2 * divisor}, and that is too much.`),
    ],
    hints: [
      say(`Kolikrát se ${figure(divisor)} vejde do ${whole}?`, `How many times does ${divisor} fit into ${whole}?`, expr(text, `□ · ${divisor} = ${whole}`)),
      say(
        `${known} · ${divisor} = ${known * divisor}. Kolik ještě chybí do ${whole}?`,
        `${known} · ${divisor} = ${known * divisor}. How much is missing to ${whole}?`,
        expr(`${known} · ${divisor} = ${known * divisor}`, `□ · ${divisor} = ${whole}`),
      ),
    ],
    solution: say(`${result} · ${divisor} = ${whole}, takže ${text} = ${result}.`, `${result} · ${divisor} = ${whole}, so ${text} = ${result}.`, expr(`${result} · ${divisor} = ${whole}`, `${text} = ${result}`)),
  };
}

const hardQuotient = (rng: Rng): Problem => quotient(rng.pick(HARD), rng.int(6, 9));

// ---------------------------------------------------------------------------------------------
// Tier 3
// ---------------------------------------------------------------------------------------------

/** 12 · 7: ten sevens and two sevens. */
function overTen(rng: Rng): Problem {
  const big = rng.pick([11, 12, 12, 13, 15]);
  const b = rng.int(3, big > 12 ? 5 : 8);
  const ones = big - 10;
  const result = big * b;
  const text = chance(rng, 0.6) ? `${big} · ${b}` : `${b} · ${big}`;
  return {
    key: `${b} · ${big}`,
    prompt: question(text),
    claim: equals(text),
    answer: result,
    slips: [
      slip(10 * b + ones, `Krát ${b} je potřeba vzít desítku i jednotky.`, `Both the ten and the ones must be taken ${b} times.`),
      slip(result - b, `Tolik je ${big - 1} · ${b}. Ještě jednou ${b} chybí.`, `That is ${big - 1} · ${b}. One more ${b} is missing.`),
      slip(result + b, `Tolik je ${big + 1} · ${b}. To je o ${b} více.`, `That is ${big + 1} · ${b}. That is ${b} too many.`),
      slip(big + b, 'Tohle vyjde, když se čísla sečtou. Tady je ale krát.', 'That is what you get by adding. But this is times.'),
      slip(result + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
    ],
    hints: [
      say(`Rozděl si ${big} na 10 a ${ones}. Kolik je 10 · ${b}?`, `Split ${big} into 10 and ${ones}. What is 10 · ${b}?`, expr(text)),
      say(
        `10 · ${b} = ${10 * b}. K tomu přidej ještě ${ones} · ${b}.`,
        `10 · ${b} = ${10 * b}. Now add ${ones} · ${b}.`,
        expr(`10 · ${b} = ${10 * b}`, `${ones} · ${b} = ${ones * b}`, `${10 * b} + ${ones * b} = □`),
      ),
    ],
    solution: say(
      `10 · ${b} = ${10 * b}, ${ones} · ${b} = ${ones * b}, dohromady ${result}.`,
      `10 · ${b} = ${10 * b}, ${ones} · ${b} = ${ones * b}, together ${result}.`,
      expr(`10 · ${b} = ${10 * b}`, `${ones} · ${b} = ${ones * b}`, `${text} = ${result}`),
    ),
  };
}

const forgotZero = (value: number) =>
  slip(value, 'Nula z konce se ztratila. Vrať ji zpátky.', 'The zero at the end got lost. Put it back.');
const extraZero = (value: number) => slip(value, 'Tady je jedna nula navíc.', 'There is one zero too many.');

/** 30 · 4: three fours are twelve, so thirty fours are 120. */
function roundProduct(rng: Rng): Problem {
  const a = rng.int(2, 9);
  const b = rng.int(3, 9);
  const small = a * b;
  const text = chance(rng, 0.6) ? `${10 * a} · ${b}` : `${b} · ${10 * a}`;
  const short = text.replace(String(10 * a), String(a));
  return {
    key: `${10 * a} · ${b}`,
    prompt: question(text),
    claim: equals(text),
    answer: 10 * small,
    slips: [
      forgotZero(small),
      slip(10 * (small - b), `Tolik je ${10 * (a - 1)} · ${b}. Přepočítej to ještě jednou.`, `That is ${10 * (a - 1)} · ${b}. Count again.`),
      slip(10 * (small + b), `Tolik je ${10 * (a + 1)} · ${b}. Přepočítej to ještě jednou.`, `That is ${10 * (a + 1)} · ${b}. Count again.`),
      slip(10 * a + b, 'Tohle vyjde, když se čísla sečtou. Tady je ale krát.', 'That is what you get by adding. But this is times.'),
      small < 30 && extraZero(100 * small),
    ],
    hints: [
      say(`Zakryj nulu na konci čísla ${10 * a}. Kolik je ${short}?`, `Cover the zero at the end of ${10 * a}. What is ${short}?`, expr(text, short)),
      say(`${short} = ${small}. Jsou to ale desítky, tak nulu zase vrať.`, `${short} = ${small}. But these are tens, so put the zero back.`, expr(`${short} = ${small}`, `${text} = □`)),
    ],
    solution: say(`${short} = ${small}, takže ${text} = ${10 * small}.`, `${short} = ${small}, so ${text} = ${10 * small}.`, expr(`${short} = ${small}`, `${text} = ${10 * small}`)),
  };
}

/** 240 : 6: twenty-four by six is four, so 240 by six is forty. */
function roundQuotient(rng: Rng): Problem {
  const divisor = rng.int(2, 9);
  const small = rng.int(divisor < 4 ? 3 : 2, 9);
  const whole = 10 * divisor * small;
  const text = `${whole} : ${divisor}`;
  const short = `${divisor * small} : ${divisor}`;
  return {
    key: text,
    prompt: question(text),
    claim: equals(text),
    answer: 10 * small,
    slips: [
      forgotZero(small),
      slip(10 * (small + 1), `${10 * (small + 1)} · ${divisor} = ${whole + 10 * divisor}, a to je moc.`, `${10 * (small + 1)} · ${divisor} = ${whole + 10 * divisor}, and that is too much.`),
      slip(10 * (small - 1), `${10 * (small - 1)} · ${divisor} = ${whole - 10 * divisor}, a to je málo.`, `${10 * (small - 1)} · ${divisor} = ${whole - 10 * divisor}, and that is too little.`),
      extraZero(100 * small),
      slip(whole - divisor, 'Tohle vyjde, když se odčítá. Tady se ale dělí.', 'That is what you get by subtracting. But here you divide.'),
    ],
    hints: [
      say(`Zakryj nulu na konci čísla ${whole}. Kolik je ${short}?`, `Cover the zero at the end of ${whole}. What is ${short}?`, expr(text, short)),
      say(`${short} = ${small}. Jsou to ale desítky, tak nulu zase vrať.`, `${short} = ${small}. But these are tens, so put the zero back.`, expr(`${short} = ${small}`, `${text} = □`)),
    ],
    solution: say(`${short} = ${small}, takže ${text} = ${10 * small}.`, `${short} = ${small}, so ${text} = ${10 * small}.`, expr(`${short} = ${small}`, `${text} = ${10 * small}`)),
  };
}

// ---------------------------------------------------------------------------------------------
// Rows and swarms of multiples
// ---------------------------------------------------------------------------------------------

function multiples(tier: Tier, rng: Rng): ChainTask {
  const factor =
    tier === 1 ? rng.pick([2, 3, 4, 3, 4, 5, 10]) : tier === 2 ? rng.pick(HARD) : rng.pick([11, 12, 12, 15, 20, 25, 30, 40, 50]);
  const start = rng.int(1, tier === 1 ? 4 : tier === 2 ? 3 : 2);
  const rows = tier === 3 ? 4 : rng.int(4, 5);
  const members = range(start, start + 2 + rows).map((k) => k * factor);
  const [a, b, c] = members as [number, number, number];
  const next = members[3] as number;
  const notMultiple = (value: number): boolean => value % factor !== 0;
  return chain(SKILL, tier, rng, {
    key: `×${factor}:${start}-${rows}`,
    prompt: t(`Pokračuj v řadě násobků čísla ${factor}.`, `Go on along the multiples of ${factor}.`),
    given: [a, b, c],
    next: members.slice(3),
    wrong: (_, right, previous) => {
      const near = [right + 1, right - 1, right + 2, right - 2, right + 10, right - 10, previous + 10];
      const round = [right + 5, right - 5, right + 10, right - 10, right + 15];
      return rng.shuffle(factor % 10 === 0 || factor === 25 ? round : near).filter((v) => notMultiple(v) && v > previous);
    },
    hints: [
      say(
        `Podívej se, o kolik čísla rostou: ${a}, ${b}, ${c}.`,
        `Look how much the numbers grow: ${a}, ${b}, ${c}.`,
        jumpLine([a, b, c, next], [`+ ${factor}`, `+ ${factor}`, '+ ?'], { step: factor, show: [b, c] }),
      ),
      say(
        `Každé další číslo je o ${factor} větší. Kolik je ${c} + ${factor}?`,
        `Every next number is ${factor} more. What is ${c} + ${factor}?`,
        expr(`${a} + ${factor} = ${b}`, `${b} + ${factor} = ${c}`, `${c} + ${factor} = □`),
      ),
    ],
    solution: say(
      `Pořád se přičítá ${factor}: ${members.join(', ')}.`,
      `Keep adding ${factor}: ${members.join(', ')}.`,
      expr(...members.slice(2, -1).map((m) => `${m} + ${factor} = ${m + factor}`)),
    ),
  });
}

function catchMultiples(tier: Tier, rng: Rng): HuntTask {
  const factor = tier === 1 ? rng.pick([3, 4, 3, 4, 5, 10]) : tier === 2 ? rng.pick(HARD) : rng.pick([11, 12, 15, 25]);
  const good = rng.shuffle(range(2, tier === 3 ? 8 : 10)).slice(0, 5).map((k) => k * factor);
  const bad = new Set<number>();
  // Close to a multiple, or a multiple of a neighbour from the tables.
  while (bad.size < 7) {
    const value = chance(rng, 0.6)
      ? factor * rng.int(2, 9) + rng.pick([1, -1, 2, -2])
      : (factor + rng.pick([1, -1])) * rng.int(2, 9);
    if (value > factor && value % factor !== 0) bad.add(value);
  }
  return hunt(SKILL, tier, rng, {
    key: `násobky ${factor}:${good.slice(0, 2).join(',')}`,
    prompt: t(`Chytej násobky čísla ${factor}.`, `Catch the multiples of ${factor}.`),
    good: good.map(String),
    bad: [...bad].map(String),
    hints: (goods, bads) => [
      factor === 5 || factor === 10
        ? say('Podívej se na poslední číslici. Podle ní je to poznat.', 'Look at the last digit. It tells you.')
        : say(
            `Řekni si řadu: ${range(1, 4).map((k) => k * factor).join(', ')}… Která čísla v ní jsou?`,
            `Say the row: ${range(1, 4).map((k) => k * factor).join(', ')}… Which numbers are in it?`,
          ),
      say(
        `${goods[0]} = ${Number(goods[0]) / factor} · ${factor}, to chytej. ${bads[0]} v řadě není, to nech letět.`,
        `${goods[0]} = ${Number(goods[0]) / factor} · ${factor}, catch it. ${bads[0]} is not in the row, let it fly.`,
      ),
    ],
    solution: (goods) => {
      const sorted = goods.map(Number).sort((x, y) => x - y);
      return say(
        `Násobky čísla ${factor} jsou: ${sorted.join(', ')}.`,
        `The multiples of ${factor} are: ${sorted.join(', ')}.`,
        expr(...sorted.map((m) => `${m / factor} · ${factor} = ${m}`)),
      );
    },
  });
}

/** Products and quotients with the same result: 4 · 9, 6 · 6, 12 · 3, 72 : 2. */
function sameProduct(rng: Rng): HuntTask {
  const result = rng.pick([12, 16, 18, 20, 24, 30, 36, 40]);
  const options = (value: number): string[] => [
    ...range(2, 12)
      .filter((a) => value % a === 0 && value / a >= 2 && value / a <= 20)
      .map((a) => `${a} · ${value / a}`),
    ...[2, 3, 4, 5, 10].filter((d) => value * d < 100).map((d) => `${value * d} : ${d}`),
  ];
  const near = [result - 4, result - 3, result - 2, result + 2, result + 3, result + 4, result + 6].filter((v) => v > 5);
  const compute = (label: string): number => {
    const [a, sign, b] = label.split(' ') as [string, string, string];
    return sign === '·' ? Number(a) * Number(b) : Number(a) / Number(b);
  };
  const good = rng.shuffle(options(result));
  const bad = near.flatMap((value) => rng.shuffle(options(value)).slice(0, 2));
  return hunt(SKILL, 3, rng, {
    key: `=${result}:${good[0]}`,
    prompt: t(`Chytej příklady s výsledkem ${result}.`, `Catch the problems that make ${result}.`),
    good: good.slice(0, 5),
    bad,
    hints: (goods, bads) => [
      say(
        `Počítej jeden příklad po druhém. U dělení se ptej: kolikrát se to tam vejde?`,
        `Take one at a time. When dividing, ask: how many times does it fit?`,
      ),
      say(
        `${goods[0]} je ${result}, ten chytej. ${bads[0]} je ${compute(bads[0] as string)}, ten nech letět.`,
        `${goods[0]} is ${result}, catch it. ${bads[0]} is ${compute(bads[0] as string)}, let it fly.`,
        expr(`${goods[0]} = ${result}`, `${bads[0]} = ${compute(bads[0] as string)}`),
      ),
    ],
    solution: (goods) =>
      say(`Výsledek ${result} mají: ${goods.join(', ')}.`, `These make ${result}: ${goods.join(', ')}.`, expr(...goods.map((label) => `${label} = ${result}`))),
  });
}
