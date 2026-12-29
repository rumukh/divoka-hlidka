/** number.compare: greater and smaller, the next neighbour, and counting on where many digits change at once. */

import { num, words } from '../czech';
import type { Noun } from '../czech';
import { wordsEn } from '../english';
import type { ChainTask, Explanation, Generator, HuntTask, NumberLineFigure, Option, PickTask, Rng, TableFigure, Text, Tier, TunnelTask } from '../types';
import { CHILDREN, POST } from './cast';
import { PLACES, digitsOf, placeName, table } from './digits';
import { chain, chance, hunt, offer, optionCount, pose, range, say, slip, state, t, unsupported, weighted } from './kit';
import type { Problem } from './kit';

const SKILL = 'number.compare';

const HIGHEST: Record<Tier, number> = { 1: 1000, 2: 10_000, 3: 1_000_000 };

export const compare: Generator = (tier, mechanic, rng) => {
  if (mechanic === 'chain') return countOn(tier, rng);
  if (mechanic === 'hunt') return swarm(tier, rng);
  const numeric = (make: (tier: Tier, rng: Rng) => Problem) => (): PickTask | TunnelTask => pose(SKILL, tier, mechanic, rng, { max: HIGHEST[tier] * (mechanic === 'pick' && tier < 3 ? 10 : 1), ...make(tier, rng) }) as PickTask | TunnelTask;
  if (mechanic === 'pick') return weighted(rng, [[() => extreme(tier, rng), 4], [() => fromTable(tier, rng), 3], [numeric(neighbour), 4], [numeric(between), 3]])();
  if (mechanic === 'tunnel') return weighted(rng, [[() => sign(tier, rng), 4], [() => inOrder(tier, rng), 2], [numeric(neighbour), 3], [numeric(between), 2]])();
  return unsupported(SKILL, mechanic);
};

// ---------------------------------------------------------------------------------------------
// Numbers that are easily mixed up
// ---------------------------------------------------------------------------------------------

/** The same digits in another order: 485, 458, 548. */
function alike(rng: Rng, tier: Tier, howMany: number): number[] {
  const length = tier === 1 ? 3 : tier === 2 ? 4 : rng.int(5, 6);
  const digits = rng.shuffle(range(0, 9)).slice(0, length);
  if (digits[0] === 0) digits.reverse();
  const found = new Set([Number(digits.join(''))]);
  while (found.size < howMany) {
    const [i, j] = rng.shuffle(range(0, length - 1)) as [number, number];
    const order = digitsOf(rng.pick([...found])).reverse();
    [order[i], order[j]] = [order[j] as number, order[i] as number];
    if (order[0] !== 0) found.add(Number(order.join('')));
  }
  return rng.shuffle([...found]);
}

const length = (n: number): number => String(n).length;

/** The first place from the left at which two numbers differ. */
function decides(a: number, b: number): number {
  const [x, y] = [digitsOf(a), digitsOf(b)];
  return Math.max(...range(0, Math.max(x.length, y.length) - 1).filter((at) => (x[at] ?? 0) !== (y[at] ?? 0)));
}

const digitAt = (n: number, at: number): number => digitsOf(n)[at] ?? 0;

/** "tři číslice", "pět číslic" */
const howLong = (n: number): Text => t(`${words(length(n), 'acc', 'f')} ${length(n) < 5 ? 'číslice' : 'číslic'}`, `${wordsEn(length(n))} digits`);

/** Why \`wrong\` is not the greatest or the smallest, without naming the one that is. */
function notThis(wrong: number, right: number): Text {
  const more = right > wrong;
  if (length(wrong) !== length(right)) return t(`${num(wrong)} má ${more ? 'jen ' : ''}${howLong(wrong).cs}. Některé číslo jich má ${more ? 'více' : 'méně'}.`, `${num(wrong)} has ${more ? 'only ' : ''}${howLong(wrong).en}. Another number has ${more ? 'more' : 'fewer'}.`);
  const at = decides(wrong, right);
  const { cs, en } = placeName(at);
  return t(
    `Číslo ${num(wrong)} má na místě ${cs} ${more ? 'jen ' : ''}${digitAt(wrong, at)}. Některé číslo tam má ${more ? 'více' : 'méně'}.`,
    `${num(wrong)} has ${more ? 'only ' : ''}${digitAt(wrong, at)} in the place of the ${en}. Another number has ${more ? 'more' : 'less'} there.`,
  );
}

/** How to compare a few numbers: from the left, place by place. */
function fromTheLeft(rng: Rng, numbers: readonly number[], at: number): Explanation[] {
  const rows = rng.shuffle(numbers);
  const top = Math.max(...numbers.map(length)) - 1;
  const [name, nameEn] = [(PLACES[top] as Noun).nom[1], placeName(top).en];
  const [other, otherEn] = [placeName(at).cs, placeName(at).en];
  return [
    say(`Porovnávej zleva. Nejdůležitější jsou ${name}.`, `Compare from the left. The ${nameEn} matter most.`, table(rows, top)),
    at === top
      ? say(`Tady rozhodnou hned ${name}. Číslice za nimi už nic nezmění.`, `Here the ${nameEn} decide at once. The digits after them change nothing.`, table(rows, top))
      : say(`Kde jsou začátky stejné, jdi o místo doprava. Rozhodne až místo ${other}.`, `Where the beginnings are the same, go one place to the right. The ${otherEn} decide.`, table(rows, at)),
  ];
}

// ---------------------------------------------------------------------------------------------
// The greatest, the smallest, the one in the middle
// ---------------------------------------------------------------------------------------------

function extreme(tier: Tier, rng: Rng): PickTask {
  const kind = rng.pick(['greatest', 'greatest', 'smallest', 'smallest', 'middle'] as const);
  const howMany = kind === 'middle' ? 3 : optionCount(tier, rng);
  const numbers = alike(rng, tier, howMany);
  // A shorter number with large digits looks great: 987 beside 1 002.
  if (kind === 'greatest' && chance(rng, 0.3)) numbers[0] = 9 * 10 ** (length(numbers[1] as number) - 2) + rng.int(10, 89);
  const up = numbers.slice().sort((a, b) => a - b);
  const right = (kind === 'smallest' ? up[0] : kind === 'middle' ? up[1] : up[howMany - 1]) as number;
  const rival = (kind === 'smallest' ? up[1] : kind === 'middle' ? up[2] : up[howMany - 2]) as number;
  const wrong = numbers.filter((n) => n !== right);
  const [question, questionEn] = {
    greatest: ['Které číslo je největší?', 'Which number is the greatest?'],
    smallest: ['Které číslo je nejmenší?', 'Which number is the smallest?'],
    middle: ['Které číslo není ani největší, ani nejmenší?', 'Which number is neither the greatest nor the smallest?'],
  }[kind] as [string, string];
  const list = up.slice().reverse().map(num).join(', ');
  return {
    ...offer(SKILL, tier, 'pick', rng, {
      key: `${kind} ${up.join(' ')}`,
      prompt: t(question, questionEn),
      right: { label: num(right) },
      wrong: wrong.map((n): Option => ({
        label: num(n),
        why: kind === 'middle' ? (n > right ? t('Tohle číslo je ze všech největší.', 'This number is the greatest of all.') : t('Tohle číslo je ze všech nejmenší.', 'This number is the smallest of all.')) : notThis(n, right),
      })),
      hints: fromTheLeft(rng, numbers, decides(right, rival)),
      solution: say(`Od největšího: ${list}. Správně je ${num(right)}.`, `From the greatest: ${list}. The answer is ${num(right)}.`, table(up.slice().reverse())),
    }),
  };
}

interface Scene {
  id: string;
  head: readonly [Text, Text];
  names: readonly string[];
  unit?: string;
  /** Most, least, the second one. */
  ask: readonly [Text, Text, Text];
}

const people = [...CHILDREN, ...POST].map(({ name }) => name);
const PARCELS: Scene = {
  id: 'balíky',
  head: [t('Komu', 'For'), t('Balík váží', 'Parcel')],
  names: people,
  unit: 'g',
  ask: [t('Kdo má nejtěžší balík?', 'Who has the heaviest parcel?'), t('Kdo má nejlehčí balík?', 'Who has the lightest parcel?'), t('Kdo má druhý nejtěžší balík?', 'Who has the second heaviest parcel?')],
};
const STEPS: Scene = {
  id: 'kroky',
  head: [t('Jméno', 'Name'), t('Kroků za den', 'Steps a day')],
  names: people,
  ask: [t('Kdo ušel nejvíce kroků?', 'Who walked the most steps?'), t('Kdo ušel nejméně kroků?', 'Who walked the fewest steps?'), t('Kdo je druhý v počtu kroků?', 'Who comes second in the number of steps?')],
};
const OFFICES: Scene = {
  id: 'pošty',
  head: [t('Pošta', 'Post office'), t('Dopisů za rok', 'Letters a year')],
  names: ['Dub', 'Mlýn', 'Nádraží', 'Náměstí', 'Hory', 'Přístav'],
  ask: [t('Kterou poštou prošlo nejvíce dopisů?', 'Which post office had the most letters?'), t('Kterou poštou prošlo nejméně dopisů?', 'Which post office had the fewest letters?'), t('Která pošta je druhá v počtu dopisů?', 'Which post office comes second in the number of letters?')],
};

/** A small table; names stand on the letterboxes. */
function fromTable(tier: Tier, rng: Rng): PickTask {
  const scene = tier === 1 ? PARCELS : tier === 2 ? rng.pick([PARCELS, STEPS]) : OFFICES;
  const values = alike(rng, tier, 4);
  const names = rng.shuffle(scene.names).slice(0, 4);
  const down = range(0, 3).sort((a, b) => (values[b] as number) - (values[a] as number));
  const kind = rng.pick([0, 1, 2] as const);
  const right = (kind === 1 ? down[3] : down[kind === 2 ? 1 : 0]) as number;
  const rival = (kind === 1 ? down[2] : down[kind === 2 ? 2 : 1]) as number;
  const show = (i: number): string => `${num(values[i] as number)}${scene.unit ? `\u00A0${scene.unit}` : ''}`;
  const figure: TableFigure = { kind: 'table', head: [...scene.head], rows: names.map((name, i) => [name, show(i)]) };
  const why = (i: number): Text => {
    const more = (values[right] as number) > (values[i] as number);
    const office = scene === OFFICES;
    const name = office ? `Pošta ${names[i]}` : names[i];
    if (kind === 2 && !more) return t(`${name} má ${show(i)}, a to je úplně nejvíce.`, `${names[i]} has ${show(i)}, and that is the most of all.`);
    if (kind === 2) return t(`${name} má ${show(i)}. Více mají aspoň ${office ? 'dvě' : 'dva'} další.`, `${names[i]} has ${show(i)}. At least two others have more.`);
    return t(`${name} má ${show(i)}. ${office ? 'Některá pošta' : 'Někdo'} má ještě ${more ? 'více' : 'méně'}.`, `${names[i]} has ${show(i)}. Another one has even ${more ? 'more' : 'less'}.`);
  };
  return offer(SKILL, tier, 'pick', rng, {
    key: `${scene.id} ${kind} ${values.join(' ')}`,
    prompt: scene.ask[kind],
    figure,
    right: { label: names[right] as string },
    wrong: rng.shuffle(down.filter((i) => i !== right)).map((i): Option => ({ label: names[i] as string, why: why(i) })),
    hints: fromTheLeft(rng, values, decides(values[right] as number, values[rival] as number)),
    solution: say(
      `Od největšího: ${down.map((i) => `${names[i]} ${show(i)}`).join(', ')}.`,
      `From the greatest: ${down.map((i) => `${names[i]} ${show(i)}`).join(', ')}.`,
      table(down.map((i) => values[i] as number)),
    ),
  });
}

// ---------------------------------------------------------------------------------------------
// Just before, just after, between
// ---------------------------------------------------------------------------------------------

/** A number that ends in zeros, so that the one before it ends in nines. */
function border(tier: Tier, rng: Rng): { n: number; zeros: number } {
  const zeros = tier === 1 ? rng.pick([1, 1, 2]) : tier === 2 ? rng.pick([1, 2, 2, 3]) : rng.pick([2, 3, 3, 4]);
  const total = tier === 3 ? rng.int(5, 6) : tier + 2;
  const digits = range(0, total - 1).map((at) => (at < zeros ? 0 : at === zeros ? rng.int(1, 9) : rng.int(at === total - 1 ? 1 : 0, 9)));
  return { n: digits.reduce((all, digit, at) => all + digit * 10 ** at, 0), zeros };
}

const neighbourLine = (known: number, asked: number): NumberLineFigure => ({ kind: 'numberline', from: known - 4, to: known + 4, step: 1, labels: [known], mark: asked, narrow: true });

function neighbour(tier: Tier, rng: Rng): Problem {
  const before = chance(rng, 0.5);
  const easy = chance(rng, 0.2);
  const { n: round, zeros } = border(tier, rng);
  const known = (before ? round : round - 1) + (easy ? rng.int(2, 7) : 0);
  const answer = before ? known - 1 : known + 1;
  const [where, whereEn] = before ? ['před', 'before'] : ['za', 'after'];
  const sum = `${num(known)} ${before ? '−' : '+'} 1`;
  const far = [10, 100, 1000, 10_000].slice(0, Math.max(1, zeros));
  return {
    key: `${where} ${known}`,
    prompt: t(`Které číslo je hned ${where} číslem ${num(known)}?`, `Which number comes just ${whereEn} ${num(known)}?`),
    claim: (value) => t(`Hned ${where} číslem ${num(known)} je číslo ${num(value)}.`, `Just ${whereEn} ${num(known)} comes ${num(value)}.`),
    answer,
    near: [],
    slips: [
      slip(before ? known + 1 : known - 1, `Tohle číslo je hned ${before ? 'za' : 'před'} číslem ${num(known)}. Hledáš to z druhé strany.`, `This number comes just ${before ? 'after' : 'before'} ${num(known)}. You need the one on the other side.`),
      !before && !easy && slip(known + 10 ** zeros, `Tady se změnilo jen jedno místo. Co se stane s devítkami za ním?`, 'Only one place has changed here. What happens to the nines after it?'),
      !before && !easy && tier === 1 && slip(Number(`${Math.floor(known / 10)}10`), 'Po 9 se na konec nepíše 10. Bude tam nula a přibude jedna desítka.', 'After 9 you do not write 10 at the end. There will be a zero and one more ten.'),
      ...far.map((step) => slip(before ? known - step : known + step, `Tohle je o ${num(step)} ${before ? 'méně' : 'více'}, ne o jednu.`, `This is ${num(step)} ${before ? 'less' : 'more'}, not 1.`)),
      slip(before ? known - 11 : known + 11, `Tohle je o 11 ${before ? 'méně' : 'více'}, ne o jednu.`, `This is 11 ${before ? 'less' : 'more'}, not 1.`),
    ],
    hints: [
      say(`Hned ${where} znamená o jednu ${before ? 'méně' : 'více'}.`, `Just ${whereEn} means 1 ${before ? 'less' : 'more'}.`, neighbourLine(known, answer)),
      easy
        ? say('Změní se jen poslední číslice, a to o jednu.', 'Only the last digit changes, and by one.')
        : before
          ? say('Z nul na konci budou devítky. A číslice před nimi bude o jednu menší.', 'The zeros at the end become nines. And the digit before them goes down by one.')
          : say('Z devítek na konci budou nuly. A číslice před nimi bude o jednu větší.', 'The nines at the end become zeros. And the digit before them goes up by one.'),
    ],
    solution: say(`${sum} = ${num(answer)}.`, `${sum} = ${num(answer)}.`, table([known, answer])),
  };
}

function between(tier: Tier, rng: Rng): Problem {
  const width = tier === 1 ? rng.pick([10, 10, 100]) : tier === 2 ? rng.pick([100, 100, 1000]) : rng.pick([1000, 10_000, 10_000]);
  const low = width * rng.int(tier === 3 ? 12 : 2, HIGHEST[tier] / width - 2);
  const high = low + width;
  const fine = tier === 1 ? 1 : width / 10;
  const answer = low + fine * rng.int(1, width / fine - 1);
  const outside = (value: number) => slip(value, `${num(value)} je ${value > high ? 'větší' : 'menší'} než ${num(value > high ? high : low)}.`, `${num(value)} is ${value > high ? 'greater' : 'smaller'} than ${num(value > high ? high : low)}.`);
  const turned = Number([...String(answer)].reverse().join(''));
  const wrong = [answer + width, answer - width, high + fine, low - fine, turned, answer + 10 * width, Math.round(answer / 10)].filter((value) => (value > high || value < low) && value > 0);
  return {
    key: `mezi ${low} a ${high}: ${answer}`,
    prompt: t(`Které číslo leží mezi ${num(low)} a ${num(high)}?`, `Which number lies between ${num(low)} and ${num(high)}?`),
    claim: (value) => t(`Číslo ${num(value)} leží mezi ${num(low)} a ${num(high)}.`, `The number ${num(value)} lies between ${num(low)} and ${num(high)}.`),
    answer,
    near: [],
    slips: wrong.map(outside),
    hints: [
      say(`Hledané číslo je větší než ${num(low)} a zároveň menší než ${num(high)}.`, `The number you want is greater than ${num(low)} and smaller than ${num(high)}.`, {
        kind: 'numberline', from: low - width / 2, to: high + width / 2, step: width / 10, labels: [low, high], jumps: [{ from: low, to: high }], narrow: true,
      }),
      say(`Všechna čísla mezi nimi začínají na ${low / width}.`, `All the numbers between them begin with ${low / width}.`),
    ],
    solution: say(`${num(answer)} je větší než ${num(low)} a menší než ${num(high)}.`, `${num(answer)} is greater than ${num(low)} and smaller than ${num(high)}.`, table([low, answer, high])),
  };
}

// ---------------------------------------------------------------------------------------------
// Statements
// ---------------------------------------------------------------------------------------------

/** 3 050 < 3 005 */
function sign(tier: Tier, rng: Rng): TunnelTask {
  const [a, b] = alike(rng, tier, 2) as [number, number];
  const truth = chance(rng, 0.5);
  const less = truth === a < b;
  const at = decides(a, b);
  const [name, nameEn] = [placeName(at).cs, placeName(at).en];
  const inWords = chance(rng, 0.4);
  return state(SKILL, tier, {
    key: `${a} ${less ? '<' : '>'} ${b}`,
    prompt: inWords
      ? t(`Číslo ${num(a)} je ${less ? 'menší' : 'větší'} než ${num(b)}.`, `The number ${num(a)} is ${less ? 'smaller' : 'greater'} than ${num(b)}.`)
      : t(`${num(a)} ${less ? '<' : '>'} ${num(b)}`, `${num(a)} ${less ? '<' : '>'} ${num(b)}`),
    truth,
    hints: [
      inWords
        ? say('Porovnávej zleva, číslici s číslicí pod ní.', 'Compare from the left, each digit with the one below it.', table([a, b]))
        : say('Znaménko se otevírá k většímu číslu. Které to je?', 'The sign opens towards the greater number. Which one is it?', table([a, b])),
      say(`Čísla se poprvé liší na místě ${name}. Které tam má více?`, `The numbers first differ in the place of the ${nameEn}. Which one has more there?`, table([a, b], at)),
    ],
    solution: say(`Číslo ${num(a)} je ${a < b ? 'menší' : 'větší'} než ${num(b)}.`, `The number ${num(a)} is ${a < b ? 'smaller' : 'greater'} than ${num(b)}.`, table([a, b], at)),
  });
}

function inOrder(tier: Tier, rng: Rng): TunnelTask {
  const up = alike(rng, tier, 3).sort((a, b) => a - b) as [number, number, number];
  const rising = chance(rng, 0.6);
  const right = rising ? up : (up.slice().reverse() as [number, number, number]);
  const truth = chance(rng, 0.5);
  const [x, y, z] = right;
  const shown = truth ? right : chance(rng, 0.5) ? [y, x, z] : [x, z, y];
  // The two that are easily mixed up: those that were, or else the closer ones.
  const at = truth ? Math.min(decides(x, y), decides(y, z)) : shown[0] === y ? decides(x, y) : decides(y, z);
  const list = (all: readonly number[], and: string): string => `${num(all[0] as number)}, ${num(all[1] as number)} ${and} ${num(all[2] as number)}`;
  return state(SKILL, tier, {
    key: `řada ${shown.join(' ')} ${rising ? 'nahoru' : 'dolů'}`,
    prompt: t(`Čísla ${list(shown, 'a')} jdou od ${rising ? 'nejmenšího k největšímu' : 'největšího k nejmenšímu'}.`, `The numbers ${list(shown, 'and')} go from the ${rising ? 'smallest to the greatest' : 'greatest to the smallest'}.`),
    truth,
    hints: [
      say('Porovnej první číslo s druhým a druhé se třetím.', 'Compare the first number with the second, and the second with the third.', table(shown)),
      say(`Zvlášť si všimni místa ${placeName(at).cs}.`, `Look at the place of the ${placeName(at).en} most of all.`, table(shown, at)),
    ],
    solution: say(`Správné pořadí je ${right.map(num).join(', ')}.`, `The right order is ${right.map(num).join(', ')}.`, table(right)),
  });
}

// ---------------------------------------------------------------------------------------------
// Swarms
// ---------------------------------------------------------------------------------------------

function swarm(tier: Tier, rng: Rng): HuntTask {
  const unit = tier === 1 ? 10 : tier === 2 ? 100 : rng.pick([1000, 10_000]);
  const limit = unit * rng.int(23, 78);
  const width = unit * rng.pick([5, 10]);
  const inside = chance(rng, 0.35);
  const turned = Number([...String(limit / unit)].reverse().join('')) * unit;
  const small = Math.max(1, unit / 10);
  const above = [limit + small, limit + unit, limit + unit * rng.int(2, 4), limit + unit * rng.int(5, 9) + small, limit + 10 * unit + small, limit + 1];
  const below = [limit - small, limit - unit, limit - unit * rng.int(2, 4), limit - unit * rng.int(5, 9) + small, limit / 10, limit - 10 * unit - small, limit - 1];
  let good: number[];
  let bad: number[];
  let prompt: Text;
  const top = limit + width;
  const greater = chance(rng, 0.5);
  if (inside) {
    good = [limit + small, limit + unit, limit + width - small, limit + width / 2, limit + width / 2 + small, limit + 1];
    bad = [limit - small, limit - unit, top + small, top + unit, limit - width, top + width, limit / 10, turned].filter((n) => n < limit || n > top);
    prompt = t(`Chytej čísla, která leží mezi ${num(limit)} a ${num(top)}.`, `Catch the numbers that lie between ${num(limit)} and ${num(top)}.`);
  } else {
    [good, bad] = greater ? [above, below] : [below, above];
    // The border itself is neither greater nor smaller.
    if (chance(rng, 0.5)) bad.unshift(limit);
    if (turned !== limit) (turned > limit === greater ? good : bad).push(turned);
    prompt = t(`Chytej čísla ${greater ? 'větší' : 'menší'} než ${num(limit)}.`, `Catch the numbers ${greater ? 'greater' : 'smaller'} than ${num(limit)}.`);
  }
  const value = (label: string): number => Number(label.replace(/\D/g, ''));
  const at = length(limit) - 1;
  const [name, nameEn] = [(PLACES[at] as Noun).nom[1], placeName(at).en];
  return hunt(SKILL, tier, rng, {
    key: `${inside ? 'mezi' : greater ? '>' : '<'} ${limit}:${rng.shuffle(good)[0]}`,
    prompt,
    good: good.map(num),
    bad: bad.map(num),
    hints: (goods, bads) => [
      say(`Porovnávej zleva: nejdřív ${name}, potom místo za nimi.`, `Compare from the left: first the ${nameEn}, then the place after them.`, table(inside ? [limit, top] : [limit], at)),
      say(
        `Číslo ${goods[0]} chytej. Číslo ${bads[0]} ${inside ? 'mezi ně nepatří' : value(bads[0] as string) === limit ? 'je stejné, to nestačí' : `je ${greater ? 'menší' : 'větší'}`}.`,
        `Catch ${goods[0]}. ${bads[0]} ${inside ? 'does not belong between them' : value(bads[0] as string) === limit ? 'is equal, that is not enough' : `is ${greater ? 'smaller' : 'greater'}`}.`,
      ),
    ],
    solution: (goods) => {
      const sorted = goods.slice().sort((a, b) => value(a) - value(b)).join(', ');
      return say(`${inside ? 'Mezi ně patří' : greater ? 'Větší jsou' : 'Menší jsou'}: ${sorted}.`, `${inside ? 'These lie between them' : greater ? 'These are greater' : 'These are smaller'}: ${sorted}.`);
    },
  });
}

// ---------------------------------------------------------------------------------------------
// Counting on across the borders
// ---------------------------------------------------------------------------------------------

/** "po jedné", "po desítkách" */
const inSteps = (at: number): string => (at === 0 ? 'po jedné' : `po ${(PLACES[at] as Noun).loc}`);

function countOn(tier: Tier, rng: Rng): ChainTask {
  const rows = rng.int(4, 5);
  const at = tier === 1 ? rng.pick([0, 0, 1, 1, 1, 2]) : tier === 2 ? rng.pick([1, 1, 2, 2, 3]) : rng.pick([2, 3, 3, 4, 4]);
  const step = 10 ** at;
  const up = chance(rng, 0.6);
  const most = HIGHEST[tier];
  const last = rows + 2;
  // The member at which a place is full stands among those that are asked for; some rows end in other digits than zeros.
  const place = rng.int(3, last - 1);
  const rest = at > 0 && chance(rng, 0.35) ? (step / 10) * rng.int(1, 9) : 0;
  const fits: number[] = [];
  for (let full = 10 * step; full < most + 10 * step; full += 10 * step) {
    const start = full + rest + (up ? -place : place - 1) * step;
    const end = start + (up ? last : -last) * step;
    if (Math.min(start, end) > 0 && Math.max(start, end) <= most) fits.push(start);
  }
  const start = fits.length > 0 ? rng.pick(fits) : up ? step * rng.int(1, most / step - last) : step * rng.int(last + 1, most / step);
  const members = range(0, last).map((i) => start + (up ? i : -i) * step);
  const given = members.slice(0, 3) as [number, number, number];
  const [a, b, c] = given;
  const far = c + (up ? step : -step);
  const jump = up ? `+ ${num(step)}` : `− ${num(step)}`;
  const crossing = fits.length > 0;
  return chain(SKILL, tier, rng, {
    key: `${jump}: ${start} (${rows})`,
    prompt: up ? t(`Počítej dál ${inSteps(at)}.`, `Count on in ${at === 0 ? 'ones' : placeName(at).en}.`) : t(`Počítej ${inSteps(at)} zpátky.`, `Count back in ${at === 0 ? 'ones' : placeName(at).en}.`),
    given,
    next: members.slice(3),
    wrong: (_, right, previous) => {
      const way = up ? 1 : -1;
      const real = [previous + way * 10 * step, right - way * 10 * step, right + way * step, previous + (way * step) / 10, previous - way * step];
      return rng.shuffle(real).filter((value) => Number.isInteger(value) && value > 0 && value <= most * (tier === 3 ? 1 : 1.1));
    },
    hints: [
      say(`Podívej se, o kolik se čísla mění: ${given.map(num).join(', ')}.`, `Look by how much the numbers change: ${given.map(num).join(', ')}.`, {
        kind: 'numberline', from: Math.min(a, far), to: Math.max(a, far), step, narrow: true, labels: [a, b, c].sort((x, y) => x - y), jumps: [{ from: a, to: b, label: jump }, { from: b, to: c, label: jump }, { from: c, to: far, label: up ? '+ ?' : '− ?' }],
      }),
      crossing
        ? up
          ? say(`Po devítce na místě ${placeName(at).cs} přijde nula a číslice vlevo se o jednu zvětší.`, `After a nine in the place of the ${placeName(at).en} comes a zero, and the digit on the left goes up by one.`, table([c], at))
          : say(`Před nulou na místě ${placeName(at).cs} je devítka a číslice vlevo se o jednu zmenší.`, `Before a zero in the place of the ${placeName(at).en} there is a nine, and the digit on the left goes down by one.`, table([c], at))
        : say(`Mění se jen ${(PLACES[at] as Noun).nom[1]}, ostatní číslice zůstanou.`, `Only the ${placeName(at).en} change, the other digits stay.`, table([a, b, c], at)),
    ],
    solution: say(`Celá řada: ${members.map(num).join(', ')}.`, `The whole row: ${members.map(num).join(', ')}.`),
  });
}
