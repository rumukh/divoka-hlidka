/** written.divide: dividing in parts, on paper, with a remainder, and checking the result. */

import { NOUNS, count, figure, num, verb, words } from '../czech';
import type { Noun } from '../czech';
import { countEn } from '../english';
import type { DivisionFigure, Explanation, Generator, Mechanic, PickTask, Rng, Text, Tier } from '../types';
import { CHILDREN, GATHERERS } from './cast';
import { bars, chance, expr, offer, piece, pose, range, row, say, slip, t, weighted } from './kit';
import type { Problem, Slip } from './kit';

const SKILL = 'written.divide';

const HIGHEST: Record<Tier, number> = { 1: 1000, 2: 10_000, 3: 100_000 };

export const quotient: Generator = (tier, mechanic, rng) =>
  mechanic === 'pick' && tier === 3 && chance(rng, 0.25) ? rightCheck(rng) : pose(SKILL, tier, mechanic, rng, { max: HIGHEST[tier], ...problem(tier, mechanic, rng) });

const problem = (tier: Tier, mechanic: Mechanic, rng: Rng): Problem =>
  tier === 1 ? inParts(rng) : tier === 2 ? onPaper(rng) : weighted(rng, [[leftOver, 4], [howOften, 3], [backwards, 2], [resultAndRest, mechanic === 'tunnel' ? 4 : 0]])(rng);

type Frame = Pick<Problem, 'story' | 'prompt' | 'claim'>;

const bare = (text: string): Frame => ({
  prompt: t(`Kolik je ${text}?`, `What is ${text}?`),
  claim: (value) => t(`${text} = ${num(value)}`, `${text} = ${num(value)}`),
});

/** Something is shared out so that everyone, or every sack, gets the same. */
function shared(rng: Rng, whole: number, parts: number): Frame {
  const scenes: { fits: boolean; frame: () => Frame }[] = [
    {
      fits: true,
      frame: () => ({
        story: t(
          `Razítko rozdělí ${count(whole, NOUNS.letter, 'acc')} do ${words(parts, 'gen')} pytlů. V každém má být stejně.`,
          `Razítko puts ${countEn(whole, NOUNS.letter)} into ${countEn(parts, NOUNS.sack)}, the same number into each.`,
        ),
        prompt: t('Kolik dopisů bude v jednom pytli?', 'How many letters will be in one sack?'),
        claim: (n) => t(`V jednom pytli ${verb(n, 'bude', 'budou')} ${count(n, NOUNS.letter)}.`, `There will be ${countEn(n, NOUNS.letter)} in one sack.`),
      }),
    },
    {
      fits: whole < 300,
      frame: () => ({
        story: t(
          `Zrzka rozdělí ${count(whole, NOUNS.nut, 'acc')} mezi ${count(parts, NOUNS.squirrelKit, 'acc')}. Každé dostane stejně.`,
          `Zrzka shares ${countEn(whole, NOUNS.nut)} among ${countEn(parts, NOUNS.squirrelKit)}. Each gets the same.`,
        ),
        prompt: t('Kolik oříšků dostane jedno veverče?', 'How many nuts does one baby squirrel get?'),
        claim: (n) => t(`Jedno veverče dostane ${count(n, NOUNS.nut, 'acc')}.`, `One baby squirrel gets ${countEn(n, NOUNS.nut)}.`),
      }),
    },
    {
      fits: true,
      frame: () => ({
        story: t(
          `Vlak má ${count(parts, NOUNS.wagon, 'acc')} a veze ${count(whole, NOUNS.parcel, 'acc')}. V každém vagonu je jich stejně.`,
          `A train has ${countEn(parts, NOUNS.wagon)} and carries ${countEn(whole, NOUNS.parcel)}. Every wagon holds the same number.`,
        ),
        prompt: t('Kolik balíků je v jednom vagonu?', 'How many parcels does one wagon hold?'),
        claim: (n) => t(`V jednom vagonu ${verb(n, 'je', 'jsou')} ${count(n, NOUNS.parcel)}.`, `One wagon holds ${countEn(n, NOUNS.parcel)}.`),
      }),
    },
    {
      fits: whole >= 25 * parts && whole <= 150 * parts,
      frame: () => {
        const child = rng.pick(CHILDREN);
        return {
          story: t(
            `${child.name} koupí ${parts} stejně ${parts < 5 ? 'drahé jízdenky' : 'drahých jízdenek'} na lanovku. Zaplatí ${whole} Kč.`,
            `${child.name} buys ${parts} tickets for the cable car, all at the same price, and pays ${whole} Kč.`,
          ),
          prompt: t('Kolik korun stojí jedna jízdenka?', 'How many crowns does one ticket cost?'),
          claim: (n) => t(`Jedna jízdenka stojí ${num(n)} Kč.`, `One ticket costs ${num(n)} Kč.`),
        };
      },
    },
  ];
  return rng.pick(scenes.filter(({ fits }) => fits)).frame();
}

/** The check by multiplying shows what is wrong. */
const check = (value: number, divisor: number, whole: number): Slip =>
  slip(
    value,
    `Zkouška: ${divisor} · ${value} = ${num(divisor * value)}. Má ale vyjít ${whole}.`,
    `Check it: ${divisor} · ${value} = ${num(divisor * value)}. But it should make ${whole}.`,
  );

// ---------------------------------------------------------------------------------------------
// Tier 1: 72 : 3 = 60 : 3 + 12 : 3
// ---------------------------------------------------------------------------------------------

function inParts(rng: Rng): Problem {
  let [divisor, answer] = [0, 0];
  do [divisor, answer] = [rng.int(2, 7), rng.int(12, 48)];
  while (divisor * answer > 99 || answer % 10 === 0 || (answer % 10 === 1 && chance(rng, 0.7)));
  const whole = divisor * answer;
  const ones = answer % 10;
  const tens = answer - ones;
  const [large, small] = [tens * divisor, ones * divisor];
  const text = `${whole} : ${divisor}`;
  const [first, second] = [`${large} : ${divisor}`, `${small} : ${divisor}`];
  const told = chance(rng, 0.4);
  return {
    key: text,
    ...(told ? shared(rng, whole, divisor) : bare(text)),
    answer,
    near: [],
    slips: [
      slip(tens, `To je jen ${first}. Ještě zbývá vydělit ${small}.`, `That is only ${first}. There is still ${small} to divide.`),
      slip(tens + small, `Dělí se obě části. Číslo ${small} tu zůstalo celé.`, `Both parts are divided. The ${small} was left as it was.`),
      check(answer + 1, divisor, whole),
      slip(tens / 10 + ones, `Pozor, ${large} : ${divisor} není ${tens / 10}, ale ${tens}.`, `Careful, ${large} : ${divisor} is not ${tens / 10}, but ${tens}.`),
      check(answer - 1, divisor, whole),
      check(answer + 10, divisor, whole),
    ],
    hints: [
      say(
        `${told ? `Dělíš ${text}. ` : ''}Rozděl si ${whole} na ${large} a ${small}. Obě části se dobře dělí ${words(divisor, 'ins')}.`,
        `${told ? `You need ${text}. ` : ''}Split ${whole} into ${large} and ${small}. Both are easy to divide by ${divisor}.`,
        bars(row([piece(large), piece(Math.max(small, large / 3), 'b', String(small))], String(whole))),
      ),
      say(
        `${first} = ${tens} a ${second} = ${ones}. Teď obě části sečti.`,
        `${first} = ${tens} and ${second} = ${ones}. Now add both parts.`,
        expr(`${first} = ${tens}`, `${second} = ${ones}`, `${tens} + ${ones} = □`),
      ),
    ],
    solution: say(
      `${text} = ${tens} + ${ones} = ${answer}. Zkouška: ${divisor} · ${answer} = ${whole}.`,
      `${text} = ${tens} + ${ones} = ${answer}. Check: ${divisor} · ${answer} = ${whole}.`,
      expr(`${first} = ${tens}`, `${second} = ${ones}`, `${tens} + ${ones} = ${answer}`),
    ),
  };
}

// ---------------------------------------------------------------------------------------------
// On paper
// ---------------------------------------------------------------------------------------------

interface Step {
  /** What is divided in this step. */
  part: number;
  /** The digit of the dividend up to which it reaches. */
  end: number;
  digit: number;
  rest: number;
}

/** 852 : 6 is 8 : 6, then 25 : 6, then 12 : 6. */
function stepsOf(whole: number, divisor: number): Step[] {
  const steps: Step[] = [];
  let rest = 0;
  [...String(whole)].map(Number).forEach((digit, end) => {
    const part = rest * 10 + digit;
    rest = part % divisor;
    if (steps.length > 0 || part >= divisor) steps.push({ part, end, digit: Math.floor(part / divisor), rest });
  });
  return steps;
}

/** The paper after so many digits of the quotient, or when all is done. */
export function division(whole: number, divisor: number, done?: number): DivisionFigure {
  const steps = stepsOf(whole, divisor);
  const [start, last] = [steps[0], steps.at(-1)] as [Step, Step];
  if (done === 0) return { kind: 'division', dividend: whole, divisor, mark: start.end + 1 };
  // When nothing is left over, a zero stands in front of the digit that is brought down.
  const known = steps.slice(0, done);
  const lines = steps.slice(1, known.length + 1).map(({ part, end }) => ({ text: String(part).padStart(2, '0'), end }));
  if (known.length === steps.length) lines.push({ text: String(last.rest), end: last.end });
  return { kind: 'division', dividend: whole, divisor, quotient: known.map(({ digit }) => digit).join(''), steps: lines };
}

function firstStep(whole: number, divisor: number, told: boolean): Explanation {
  const [{ part, end }] = stepsOf(whole, divisor) as [Step];
  const front = String(whole).charAt(0);
  return say(
    `${told ? `Dělíš ${whole} : ${divisor}. ` : ''}Začni zleva. ${end === 0 ? `Kolikrát se ${figure(divisor)} vejde do ${part}?` : `Do ${front} se ${figure(divisor)} nevejde. Kolikrát se vejde do ${part}?`}`,
    `${told ? `You need ${whole} : ${divisor}. ` : ''}Begin on the left. ${end === 0 ? `How many times does ${divisor} fit into ${part}?` : `${divisor} does not fit into ${front}. How many times does it fit into ${part}?`}`,
    division(whole, divisor, 0),
  );
}

/** What stays after the first step, and what comes next. */
function secondStep(whole: number, divisor: number, last?: Text): Explanation {
  const [first, second] = stepsOf(whole, divisor) as [Step, Step];
  const done = `${first.digit} · ${divisor} = ${first.digit * divisor}`;
  const [cs, en] =
    first.rest === 0
      ? [`${done} a nezbude nic.`, `${done} and nothing is left.`]
      : [`${done} a ${verb(first.rest, 'zbude', 'zbudou')} ${first.rest}.`, `${done} and ${first.rest} ${first.rest === 1 ? 'is' : 'are'} left.`];
  const next = last ??
    (second.digit === 0
      ? t(`Do další číslice ${second.part} se ${figure(divisor)} nevejde. Co se teď napíše do výsledku?`, `${divisor} does not fit into the next digit, ${second.part}. What is written in the result now?`)
      : t(`Připiš další číslici. Kolikrát se ${figure(divisor)} vejde do ${second.part}?`, `Bring down the next digit. How many times does ${divisor} fit into ${second.part}?`));
  return say(`${cs} ${next.cs}`, `${en} ${next.en}`, division(whole, divisor, 1));
}

function onPaper(rng: Rng): Problem {
  // The zero in the quotient is what gets lost.
  const kind = weighted(rng, [['any', 6], ['inside', 4], ['end', 1]] as const);
  let [divisor, answer] = [0, 0];
  do {
    divisor = rng.int(2, 9);
    answer = kind === 'inside' ? 100 * rng.int(1, 4) + rng.int(1, 9) : kind === 'end' ? 10 * rng.int(11, 49) : rng.int(13, 480);
  } while (divisor * answer < 104 || divisor * answer > 999 || (kind === 'any' && String(answer).includes('0')));
  const whole = divisor * answer;
  const text = `${whole} : ${divisor}`;
  const told = chance(rng, 0.4);
  const without = Number(String(answer).replace('0', ''));
  const open: DivisionFigure = { kind: 'division', dividend: whole, divisor };
  return {
    key: text,
    ...(told ? shared(rng, whole, divisor) : { ...bare(text), figure: open, shown: (value: number) => ({ ...open, quotient: String(value) }) }),
    answer,
    near: [],
    slips: [
      kind === 'any'
        ? slip(Math.floor(answer / 10), 'Dělení tu skončilo moc brzy. Zbývá ještě poslední číslice.', 'The division stopped too early here. There is one more digit.')
        : slip(without, `Zkouška: ${divisor} · ${without} = ${divisor * without}, a to je málo. Ve výsledku chybí nula.`, `Check it: ${divisor} · ${without} = ${divisor * without}, and that is too little. A zero is missing in the result.`),
      kind === 'inside' && slip(without * 10, 'Nula patří doprostřed, ne na konec. Ověř si to zkouškou.', 'The zero belongs in the middle, not at the end. Check it by multiplying.'),
      check(answer + 10, divisor, whole),
      check(answer - 1, divisor, whole),
      check(answer + 1, divisor, whole),
      answer > 20 && check(answer - 10, divisor, whole),
    ],
    hints: [firstStep(whole, divisor, told), secondStep(whole, divisor)],
    solution: say(`${text} = ${answer}. Zkouška: ${divisor} · ${answer} = ${whole}.`, `${text} = ${answer}. Check: ${divisor} · ${answer} = ${whole}.`, division(whole, divisor)),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 3: something is left over
// ---------------------------------------------------------------------------------------------

interface Division {
  whole: number;
  divisor: number;
  result: number;
  rest: number;
}

function withRest(rng: Rng, highest = 999): Division {
  for (;;) {
    const [divisor, result] = [rng.int(3, 9), rng.int(12, 210)];
    const rest = rng.int(1, divisor - 1);
    const whole = divisor * result + rest;
    if (whole > 60 && whole <= highest) return { divisor, result, rest, whole };
  }
}

/** "437 : 5 = 87 a zbudou 2" */
const written = ({ whole, divisor, result, rest }: Division): Text => ({
  cs: `${whole} : ${divisor} = ${result} a ${verb(rest, 'zbude', 'zbudou')} ${rest}`,
  en: `${whole} : ${divisor} = ${result}, remainder ${rest}`,
});

function solved(task: Division): Explanation {
  const { whole, divisor, result, rest } = task;
  const { cs, en } = written(task);
  return say(`${cs}. Zkouška: ${result} · ${divisor} + ${rest} = ${whole}.`, `${en}. Check: ${result} · ${divisor} + ${rest} = ${whole}.`, division(whole, divisor));
}

interface Packing {
  story: Text;
  rest: Pick<Problem, 'prompt' | 'claim'>;
  packs: Pick<Problem, 'prompt' | 'claim'>;
}

/** Things that are packed by fives or sixes; the last pack does not get full. */
function packing(rng: Rng, whole: number, size: number): Packing {
  const by = words(size, 'loc');
  const left = (thing: Noun): Packing['rest'] => ({
    prompt: t(`Kolik ${thing.nom[2]} zbude?`, `How many ${thing.en[1]} are left over?`),
    claim: (n) => t(`${verb(n, 'Zbude', 'Zbudou')} ${count(n, thing)}.`, `${countEn(n, thing)} ${n === 1 ? 'is' : 'are'} left over.`),
  });
  const full = (cs: string, en: string): Packing['packs'] => ({
    prompt: t(`Kolik plných ${cs} z toho bude?`, `How many full ${en} does that make?`),
    claim: (n) => t(`Plných ${cs} z toho bude ${num(n)}.`, `The number of full ${en} is ${num(n)}.`),
  });
  const who = rng.pick(GATHERERS).name;
  return rng.pick([
    {
      story: t(`${who} dává oříšky do sáčků po ${by}. Má jich ${whole}.`, `${who} puts nuts into bags of ${size} and has ${whole} nuts.`),
      rest: left(NOUNS.nut),
      packs: full('sáčků', 'bags'),
    },
    {
      story: t(`Razítko svazuje dopisy do balíčků po ${by}. Má jich ${whole}.`, `Razítko ties letters into bundles of ${size} and has ${whole} letters.`),
      rest: left(NOUNS.letter),
      packs: full('balíčků', 'bundles'),
    },
    {
      story: t(`Pytlík balí perníky do krabic po ${by}. Má jich ${whole}.`, `Pytlík packs gingerbreads into boxes of ${size} and has ${whole} of them.`),
      rest: left(NOUNS.gingerbread),
      packs: full('krabic', 'boxes'),
    },
  ]);
}

function leftOver(rng: Rng): Problem {
  const task = withRest(rng);
  const { whole, divisor, result, rest } = task;
  const told = chance(rng, 0.6);
  const text = `${whole} : ${divisor}`;
  const { story, rest: ask } = packing(rng, whole, divisor);
  const others = rng.shuffle(range(1, divisor - 1).filter((n) => n !== rest));
  return {
    key: `zbytek ${text}`,
    ...(told
      ? { story, ...ask }
      : {
          prompt: t(`Jaký je zbytek při dělení ${text}?`, `What is the remainder of ${text}?`),
          claim: (n: number) => t(`Při dělení ${text} je zbytek ${n}.`, `The remainder of ${text} is ${n}.`),
          figure: { kind: 'division', dividend: whole, divisor } as DivisionFigure,
        }),
    answer: rest,
    near: [],
    slips: [
      slip(result, 'Tolik vyjde. Otázka se ale ptá na zbytek.', 'That is the result. But the question is about the remainder.'),
      divisor - rest !== rest && slip(divisor - rest, `Tolik naopak chybí do čísla ${whole + divisor - rest}. Zbytek je to, co přebývá.`, `That much is missing to ${whole + divisor - rest}. The remainder is what is left over.`),
      slip(rest + divisor, `Zbytek musí být menší než ${divisor}. Tady se dá ještě jednou dělit.`, `A remainder has to be smaller than ${divisor}. Here you can divide once more.`),
      ...others.map((n) => slip(n, `Zkouška: ${result} · ${divisor} + ${n} = ${result * divisor + n}. Má ale vyjít ${whole}.`, `Check it: ${result} · ${divisor} + ${n} = ${result * divisor + n}. But it should make ${whole}.`)),
    ],
    hints: [
      firstStep(whole, divisor, told),
      secondStep(whole, divisor, t('Dopočítej to. Zbytek je až to, co zůstane úplně na konci.', 'Finish it. The remainder is what stays at the very end.')),
    ],
    solution: solved(task),
  };
}

function howOften(rng: Rng): Problem {
  const task = withRest(rng);
  const { whole, divisor, result, rest } = task;
  const told = chance(rng, 0.6);
  const { story, packs } = packing(rng, whole, divisor);
  const tooMuch = (value: number): Slip =>
    slip(value, `Zkouška: ${value} · ${divisor} = ${num(value * divisor)}, a to je víc než ${whole}.`, `Check it: ${value} · ${divisor} = ${num(value * divisor)}, and that is more than ${whole}.`);
  const tooFew = (value: number): Slip =>
    slip(value, `Zkouška: ${value} · ${divisor} = ${value * divisor}. Zbývá ještě ${whole - value * divisor}, a to se dá dál dělit.`, `Check it: ${value} · ${divisor} = ${value * divisor}. That leaves ${whole - value * divisor}, and you can go on dividing.`);
  return {
    key: `kolikrát ${divisor} do ${whole}`,
    ...(told
      ? { story, ...packs }
      : {
          prompt: t(`Kolikrát se ${divisor} vejde do ${whole}?`, `How many times does ${divisor} fit into ${whole}?`),
          claim: (n: number) => t(`Číslo ${divisor} se do ${whole} vejde ${n}krát.`, `The number ${divisor} fits ${n} times into ${whole}.`),
        }),
    answer: result,
    near: [],
    slips: [
      tooMuch(result + 1),
      slip(rest, 'To je jen zbytek, který už se dělit nedá.', 'That is only the remainder that cannot be divided any more.'),
      tooFew(result - 1),
      tooMuch(result + 10),
      result > 20 && tooFew(result - 10),
    ],
    hints: [firstStep(whole, divisor, told), secondStep(whole, divisor)],
    solution: solved(task),
  };
}

/** A complete result, true or not: the check by multiplying decides. */
function resultAndRest(rng: Rng): Problem {
  const task = withRest(rng);
  const { whole, divisor, result, rest } = task;
  // One group fewer leaves a remainder that is too large.
  const claimed = (value: number): Text => written({ ...task, result: value, rest: value === result - 1 ? rest + divisor : rest });
  const wrong = (value: number): Slip => slip(value, 'Zkouška nevyjde.', 'The check does not work out.');
  return {
    key: `${whole} : ${divisor} se zbytkem`,
    prompt: t(`Kolik je ${whole} : ${divisor}?`, `What is ${whole} : ${divisor}?`),
    claim: (value) => t(`${claimed(value).cs}.`, `${claimed(value).en}.`),
    answer: result,
    near: [],
    slips: [wrong(result - 1), wrong(result + 1), wrong(result + 10), result > 20 && wrong(result - 10)],
    hints: [
      say('Nemusíš dělit znovu. Vynásob výsledek dělitelem a přičti zbytek.', 'There is no need to divide again. Multiply the result by the divisor and add the remainder.'),
      say(`Zkouška musí dát ${whole} a zbytek musí být menší než ${divisor}.`, `The check has to make ${whole}, and the remainder has to be smaller than ${divisor}.`, { kind: 'division', dividend: whole, divisor }),
    ],
    solution: solved(task),
  };
}

/** From the result back to the number: what a check does. */
function backwards(rng: Rng): Problem {
  const task = withRest(rng, 500);
  const { whole, divisor, result, rest } = task;
  const product = result * divisor;
  return {
    key: `zpátky ${result} · ${divisor} + ${rest}`,
    story: t(`Razítko dělil jedno číslo ${words(divisor, 'ins')}. Vyšlo mu ${result} a zbytek ${rest}.`, `Razítko divided a number by ${divisor}. He got ${result} and the remainder ${rest}.`),
    prompt: t('Které číslo dělil?', 'Which number did he divide?'),
    claim: (n) => t(`Dělil číslo ${num(n)}.`, `He divided the number ${num(n)}.`),
    answer: whole,
    near: [],
    slips: [
      slip(product, `Ještě je potřeba přičíst zbytek ${rest}.`, `The remainder ${rest} still has to be added.`),
      slip(whole + 10, `Přepočítej, kolik je ${result} · ${divisor}.`, `Check what ${result} · ${divisor} is.`),
      slip(product - rest, 'Zbytek se přičítá, ne odečítá.', 'The remainder is added, not taken away.'),
      slip(whole + divisor, `Tolik je ${result + 1} · ${divisor} + ${rest}. Přepočítej to.`, `That is ${result + 1} · ${divisor} + ${rest}. Count again.`),
      slip(result + divisor + rest, 'Pozpátku se místo dělení násobí.', 'Going backwards, you multiply instead of dividing.'),
    ],
    hints: [
      say(`Jdi pozpátku. Co je opak dělení ${words(divisor, 'ins')}?`, `Go backwards. What is the opposite of dividing by ${divisor}?`),
      say(`${result} · ${divisor} = ${product}. A co s tím, co zbylo?`, `${result} · ${divisor} = ${product}. And what about the remainder?`, expr(`${result} · ${divisor} = ${product}`, `${product} + ${rest} = □`)),
    ],
    solution: say(`${result} · ${divisor} + ${rest} = ${whole}.`, `${result} · ${divisor} + ${rest} = ${whole}.`, division(whole, divisor)),
  };
}

/** Three or four checks to choose from; the wrong ones mix the numbers up. */
function rightCheck(rng: Rng): PickTask {
  const task = withRest(rng, 500);
  const { whole, divisor, result, rest } = task;
  const wrong = (text: string, value: number, cs: string, en: string) => ({ label: '', text: t(text, text), why: t(`${cs} Takhle vyjde ${value}.`, `${en} This makes ${value}.`) });
  return offer(SKILL, 3, 'pick', rng, {
    key: `zkouška ${whole} : ${divisor}`,
    story: t(`${written(task).cs}.`, `${written(task).en}.`),
    prompt: t('Kterou zkouškou se to ověří?', 'Which check proves it?'),
    right: { label: '', text: t(`${result} · ${divisor} + ${rest}`, `${result} · ${divisor} + ${rest}`) },
    wrong: rng.shuffle([
      wrong(`${result} · ${divisor} − ${rest}`, result * divisor - rest, 'Zbytek se přičítá.', 'The remainder is added.'),
      wrong(`${result} · ${rest} + ${divisor}`, result * rest + divisor, 'Dělitel je tu prohozený se zbytkem.', 'The divisor and the remainder have changed places.'),
      wrong(`${result} · ${divisor}`, result * divisor, 'Chybí tu zbytek.', 'The remainder is missing.'),
      wrong(`${result} + ${divisor} + ${rest}`, result + divisor + rest, 'Dělení se ověřuje násobením.', 'A division is checked by multiplying.'),
    ]),
    hints: [
      say(`Zkouška jde pozpátku. Musí z ní zase vyjít ${whole}.`, `A check goes backwards. It has to make ${whole} again.`),
      say(`${result} · ${divisor} = ${result * divisor}. Kolik ještě chybí do ${whole}?`, `${result} · ${divisor} = ${result * divisor}. How much is missing to ${whole}?`, division(whole, divisor)),
    ],
    solution: say(`${result} · ${divisor} + ${rest} = ${whole}.`, `${result} · ${divisor} + ${rest} = ${whole}.`, division(whole, divisor)),
  });
}
