/** story.price: price lists and postage: reading them, buying several things, the change, and the cheaper way. */

import { NOUNS, count, from, num, verb } from '../czech';
import type { Noun } from '../czech';
import { countEn } from '../english';
import type { Explanation, Generator, Mechanic, Rng, TableFigure, Text, Tier } from '../types';
import { CHILDREN, KRIKLA, PYTLIK, ZRZKA, he, him, toWhom } from './cast';
import type { Person } from './cast';
import { asked, bars, capital, chance, expr, piece, pose, poseNamed, row, same, say, slip, someRows, t, tableOf, weighted } from './kit';
import type { Named, Problem, Slip } from './kit';

const SKILL = 'story.price';

type Ask = (rng: Rng) => Problem | Named;

const ASKS: Record<Tier, readonly (readonly [Ask, number])[]> = {
  1: [[onePrice, 2], [twoThings, 4], [oneLetter, 3], [twoLetters, 3]],
  2: [[severalThings, 4], [change, 4], [severalLetters, 3], [tickets, 2]],
  3: [[atMost, 3], [dayTicket, 2], [sheet, 2], [family, 2], [together, 2], [bigShopping, 3]],
};
const NAMES: Partial<Record<Tier, readonly (readonly [Ask, number])[]>> = { 1: [[whatCosts, 2]], 3: [[bestStall, 4]] };

export const price: Generator = (tier, mechanic, rng) => {
  const ask = weighted(rng, mechanic === 'lock' ? ASKS[tier] : [...ASKS[tier], ...(NAMES[tier] ?? [])]);
  return asking(tier, mechanic, rng, ask(rng));
};

const asking = (tier: Tier, mechanic: Mechanic, rng: Rng, asks: Problem | Named) =>
  'right' in asks ? poseNamed(SKILL, tier, mechanic, rng, asks) : pose(SKILL, tier, mechanic, rng, { unit: 'Kč', near: [], ...asks });

const crowns = (n: number): string => `${num(n)}\u00A0Kč`;

const HOW_MUCH = t('Kolik korun to stojí dohromady?', 'How many crowns is that altogether?');
const altogether = (n: number): Text => t(`Dohromady to stojí ${crowns(n)}.`, `Altogether that is ${crowns(n)}.`);

/** Small mistakes in the last step. */
const recount = (answer: number, sum: string): Slip[] => [10, -10].map((off) => slip(answer + off, `Přepočítej to ještě jednou: ${sum}.`, `Work it out once more: ${sum}.`));

// ---------------------------------------------------------------------------------------------
// Things to buy
// ---------------------------------------------------------------------------------------------

interface Ware {
  thing: Noun;
  prices: readonly number[];
}
/** The shop at the post office and the market on the square, with prices of the year 2026. */
const SHOP: readonly Ware[] = [
  { thing: NOUNS.stamp, prices: [30] },
  { thing: NOUNS.postcard, prices: [15, 18, 20] },
  { thing: NOUNS.envelope, prices: [4, 5, 6] },
  { thing: NOUNS.box, prices: [25, 28, 35] },
  { thing: NOUNS.candle, prices: [40, 45, 50] },
];
const MARKET: readonly Ware[] = [
  { thing: NOUNS.gingerbread, prices: [35, 40, 45] },
  { thing: NOUNS.tea, prices: [25, 30] },
  { thing: NOUNS.apple, prices: [8, 10, 12] },
  { thing: NOUNS.bun, prices: [24, 28, 32] },
  { thing: NOUNS.bell, prices: [60, 70, 90] },
];

interface Item {
  thing: Noun;
  cost: number;
}
interface PriceList {
  items: Item[];
  figure: TableFigure;
}

function priceList(rng: Rng, wares: readonly Ware[] = rng.pick([SHOP, MARKET])): PriceList {
  const items = rng.shuffle(wares).slice(0, 4).map(({ thing, prices }) => ({ thing, cost: rng.pick(prices) }));
  return { items, figure: tableOf([['Zboží', 'Thing'], ['Cena', 'Price']], items.map(({ thing, cost }) => [t(thing.nom[0], thing.en[0]), crowns(cost)])) };
}

/** Two different lines of a price list, in the order in which they are named. */
function twoOf({ items }: PriceList, rng: Rng): [number, number] {
  const [i, k] = rng.shuffle(items.map((_, at) => at)) as [number, number];
  return [i, k];
}

const lookUp = (figure: TableFigure, which: readonly number[]): Explanation =>
  say(which.length > 1 ? 'Najdi v ceníku obě ceny.' : 'Najdi v ceníku správný řádek.', which.length > 1 ? 'Find both prices in the list.' : 'Find the right row in the list.', someRows(figure, which.slice().sort((a, b) => a - b)));

function onePrice(rng: Rng): Problem {
  const list = priceList(rng);
  const [i, k] = twoOf(list, rng);
  const { items, figure } = list;
  const [one, two] = [items[i], items[k]] as [Item, Item];
  const [dear, cheap] = one.cost > two.cost ? [one, two] : [two, one];
  const answer = dear.cost - cheap.cost;
  if (answer === 0) return onePrice(rng);
  return {
    key: `rozdíl ${dear.thing.en[0]} ${dear.cost} ${cheap.thing.en[0]} ${cheap.cost}`,
    prompt: t(`O kolik korun je ${dear.thing.nom[0]} dražší než ${cheap.thing.nom[0]}?`, `How many crowns more than one ${cheap.thing.en[0]} does one ${dear.thing.en[0]} cost?`),
    claim: (n) => t(`${capital(dear.thing.nom[0])} je dražší o ${crowns(n)} než ${cheap.thing.nom[0]}.`, `One ${dear.thing.en[0]} costs ${crowns(n)} more than one ${cheap.thing.en[0]}.`),
    figure,
    answer,
    slips: [
      slip(dear.cost + cheap.cost, 'Tohle je cena obou věcí dohromady. Hledá se rozdíl.', 'That is the price of both together. You need the difference.'),
      slip(dear.cost, `Tolik stojí ${dear.thing.nom[0]}. O kolik je to víc?`, `That is the price of one ${dear.thing.en[0]}. How much more is it?`),
      slip(cheap.cost, `Tolik stojí ${cheap.thing.nom[0]}. O kolik je to méně?`, `That is the price of one ${cheap.thing.en[0]}. How much less is it?`),
      ...recount(answer, `${dear.cost} − ${cheap.cost}`),
    ],
    hints: [lookUp(figure, [i, k]), say(`${crowns(dear.cost)} a ${crowns(cheap.cost)}. Jaký je mezi nimi rozdíl?`, `${crowns(dear.cost)} and ${crowns(cheap.cost)}. What is the difference?`, bars(row([piece(dear.cost)]), row([piece(cheap.cost, 'b'), asked(answer)])))],
    solution: say(`${dear.cost} − ${cheap.cost} = ${answer}. Rozdíl je ${crowns(answer)}.`, `${dear.cost} − ${cheap.cost} = ${answer}. The difference is ${crowns(answer)}.`),
  };
}

/** The change tells what was bought. The names stand on the letterboxes, and those are Czech in both languages. */
function whatCosts(rng: Rng): Named {
  const { items, figure: list } = priceList(rng, MARKET);
  const figure: TableFigure = { ...list, rows: items.map(({ thing, cost }) => [t(thing.nom[0], `${thing.nom[0]} (${thing.en[0]})`), crowns(cost)]) };
  const i = rng.int(0, items.length - 1);
  const one = items[i] as Item;
  if (items.filter(({ cost }) => cost === one.cost).length > 1) return whatCosts(rng);
  const left = 100 - one.cost;
  const child = rng.pick(CHILDREN);
  return {
    key: `co stojí ${items.map(({ thing, cost }) => `${thing.en[0]} ${cost}`).join(' ')} ${one.cost}`,
    story: t(`${child.name} platí na trhu stokorunou za jednu věc. Vrátí ${toWhom(child)} ${crowns(left)}.`, `${child.name} pays for one thing at the market with a note of 100 Kč. ${child.female ? 'She' : 'He'} gets back ${crowns(left)}.`),
    prompt: t('Co si kupuje?', `What is ${he(child)} buying?`),
    claim: (label) => t(`Kupuje si ${label}.`, `It is the ${items.find(({ thing }) => thing.nom[0] === label)?.thing.en[0]}.`),
    figure,
    right: one.thing.nom[0],
    wrong: items
      .filter((_, at) => at !== i)
      .map(({ thing, cost }) => ({ label: thing.nom[0], why: t(`To by se vrátilo ${crowns(100 - cost)}.`, `That would give ${crowns(100 - cost)} back.`) })),
    hints: [say(`Kolik korun ta věc stála, když ze stovky zbylo ${left}?`, `How much did it cost when ${left} of the hundred were left?`, bars(row([asked(one.cost), piece(left, 'b')], '100'))), say('Zjisti cenu a najdi ji v ceníku.', 'Work out the price and find it in the list.')],
    solution: say(`100 − ${left} = ${one.cost}. Tolik stojí ${one.thing.nom[0]}.`, `100 − ${left} = ${one.cost}. That is the price of the ${one.thing.en[0]}.`, someRows(figure, [i])),
  };
}

function twoThings(rng: Rng): Problem {
  const list = priceList(rng);
  const [i, k] = twoOf(list, rng);
  const { items, figure } = list;
  const [one, two] = [items[i], items[k]] as [Item, Item];
  const other = items.find((_, at) => at !== i && at !== k) as Item;
  const answer = one.cost + two.cost;
  const child = rng.pick(CHILDREN);
  const only = (bought: typeof one, forgotten: typeof one): Slip => slip(bought.cost, `Tolik stojí jen ${bought.thing.nom[0]}. Přidej ještě cenu za ${forgotten.thing.acc[0]}.`, `That is only the ${bought.thing.en[0]}. Add the price of the ${forgotten.thing.en[0]}.`);
  return {
    key: `${one.thing.en[0]} ${one.cost} a ${two.thing.en[0]} ${two.cost}`,
    story: t(`${child.name} kupuje ${one.thing.acc[0]} a ${two.thing.acc[0]}.`, `${child.name} is buying one ${one.thing.en[0]} and one ${two.thing.en[0]}.`),
    prompt: HOW_MUCH,
    claim: altogether,
    figure,
    answer,
    slips: [
      only(one, two),
      slip(one.cost + other.cost, `Tolik stojí ${one.thing.nom[0]} a ${other.thing.nom[0]}.`, `That is one ${one.thing.en[0]} and one ${other.thing.en[0]}.`),
      only(two, one),
      slip(two.cost + other.cost, `Tolik stojí ${two.thing.nom[0]} a ${other.thing.nom[0]}.`, `That is one ${two.thing.en[0]} and one ${other.thing.en[0]}.`),
      ...recount(answer, `${one.cost} + ${two.cost}`),
    ],
    hints: [lookUp(figure, [i, k]), say(`${capital(one.thing.nom[0])} ${crowns(one.cost)}, ${two.thing.nom[0]} ${crowns(two.cost)}. Ceny sečti.`, `One ${one.thing.en[0]} ${crowns(one.cost)}, one ${two.thing.en[0]} ${crowns(two.cost)}. Add the prices.`)],
    solution: say(`${one.cost} + ${two.cost} = ${answer}. Dohromady to stojí ${crowns(answer)}.`, `${one.cost} + ${two.cost} = ${answer}. Altogether that is ${crowns(answer)}.`),
  };
}

// ---------------------------------------------------------------------------------------------
// Postage by weight
// ---------------------------------------------------------------------------------------------

interface Tariff {
  thing: Noun;
  unit: 'g' | 'kg';
  /** "do 50 g": the heaviest that still goes for the price. */
  limits: readonly [number, number, number];
  prices: readonly [number, number, number];
}
const LETTERS = { thing: NOUNS.letter, unit: 'g', limits: [50, 100, 500] } as const;
const PARCELS = { thing: NOUNS.parcel, unit: 'kg', limits: [2, 5, 10] } as const;
const TARIFFS: readonly Tariff[] = [
  { ...LETTERS, prices: [30, 36, 48] },
  { ...LETTERS, prices: [30, 38, 54] },
  { ...LETTERS, prices: [28, 34, 45] },
  { ...PARCELS, prices: [90, 110, 140] },
  { ...PARCELS, prices: [95, 120, 150] },
  { ...PARCELS, prices: [85, 105, 135] },
];

const tariffTable = ({ thing, unit, limits, prices }: Tariff): TableFigure =>
  tableOf([[capital(thing.nom[0]), capital(thing.en[0])], ['Cena', 'Price']], limits.map((limit, i) => [t(`do ${limit} ${unit}`, `up to ${limit} ${unit}`), crowns(prices[i] as number)]));

/** A weight that belongs to one line of the table and is not at its edge. */
function weightIn(rng: Rng, { unit, limits }: Tariff, at: number): number {
  const [low, high] = [at === 0 ? 0 : (limits[at - 1] as number), limits[at] as number];
  if (unit === 'kg') return rng.int(low + 1, high);
  return at === 2 ? 10 * rng.int(11, 45) : low + 5 * rng.int(2, 9);
}

/** Why another line of the table is wrong. */
function otherLine({ thing, unit, limits }: Tariff, at: number, right: number, weight: number): readonly [string, string] {
  const limit = limits[at] as number;
  return at < right
    ? [`Tahle cena platí jen do ${limit} ${unit}. ${weight} ${unit} ${verb(weight, 'je', 'jsou')} víc.`, `That price is only for up to ${limit} ${unit}. ${weight} ${unit} is more.`]
    : [`Tolik stojí těžší ${thing.nom[0]}. ${weight} ${unit} se ${verb(weight, 'vejde', 'vejdou')} do levnější ceny.`, `That is the price of a heavier ${thing.en[0]}. ${weight} ${unit} still belongs to a cheaper line.`];
}

const findLine = ({ unit }: Tariff, weight: number, figure: TableFigure): Explanation[] => [
  say(`Jdi v ceníku odshora. Který řádek jako první stačí na ${weight} ${unit}?`, `Go down the list. Which row is the first one that is enough for ${weight} ${unit}?`, figure),
];

function oneLetter(rng: Rng): Problem {
  const tariff = rng.pick(TARIFFS);
  const { thing, unit, limits, prices } = tariff;
  const at = rng.int(0, 2);
  const weight = weightIn(rng, tariff, at);
  const answer = prices[at] as number;
  const figure = tariffTable(tariff);
  return {
    key: `${thing.en[0]} ${weight} ${answer}`,
    story: t(`Na váze leží ${thing.nom[0]}. Váží ${weight} ${unit}.`, `There is a ${thing.en[0]} on the scales. It weighs ${weight} ${unit}.`),
    prompt: t('Kolik korun se za něj zaplatí?', 'How many crowns does it cost to send it?'),
    claim: (n) => t(`Zaplatí se za něj ${crowns(n)}.`, `It costs ${crowns(n)} to send it.`),
    figure,
    answer,
    slips: [
      ...[0, 1, 2].filter((each) => each !== at).map((each) => slip(prices[each] as number, ...otherLine(tariff, each, at, weight))),
      slip(weight, 'To je váha, ne cena.', 'That is the weight, not the price.'),
      ...[10, -10].map((off) => slip(answer + off, 'Taková cena v ceníku vůbec není.', 'There is no such price in the list.')),
    ],
    hints: [...findLine(tariff, weight, figure), at === 0 ? say(`Vejde se do ${limits[0]} ${unit}?`, `Is it no more than ${limits[0]} ${unit}?`) : say(`Do ${limits[at - 1]} ${unit} se nevejde. Stačí mu další řádek?`, `It is more than ${limits[at - 1]} ${unit}. Is the next row enough?`)],
    solution: say(`${weight} ${unit} se ${verb(weight, 'vejde', 'vejdou')} do ${limits[at]} ${unit}, takže to stojí ${crowns(answer)}.`, `${weight} ${unit} is no more than ${limits[at]} ${unit}, so it costs ${crowns(answer)}.`, someRows(figure, [at])),
  };
}

function twoLetters(rng: Rng): Problem {
  const tariff = rng.pick(TARIFFS);
  const { thing, unit, prices } = tariff;
  const [a, b] = rng.shuffle([0, 1, 2]) as [number, number];
  const [first, second] = [weightIn(rng, tariff, a), weightIn(rng, tariff, b)];
  const [one, two] = [prices[a], prices[b]] as [number, number];
  const third = prices[3 - a - b] as number;
  const answer = one + two;
  const figure = tariffTable(tariff);
  const child = rng.pick(CHILDREN);
  return {
    key: `${thing.en[1]} ${first} ${second} ${answer}`,
    story: t(`${child.name} posílá dva ${thing.nom[1]}. Jeden váží ${first} ${unit} a druhý ${second} ${unit}.`, `${child.name} is sending two ${thing.en[1]}. One weighs ${first} ${unit} and the other one ${second} ${unit}.`),
    prompt: HOW_MUCH,
    claim: altogether,
    figure,
    answer,
    slips: [
      slip(one + third, ...otherLine(tariff, 3 - a - b, b, second)),
      slip(two + third, ...otherLine(tariff, 3 - a - b, a, first)),
      slip(2 * one, `Každý ${thing.nom[0]} váží jinak, a tak má jinou cenu.`, `The ${thing.en[1]} weigh different amounts, so their prices are different.`),
      slip(one, `To je jen první ${thing.nom[0]}. Přidej druhý.`, `That is only the first ${thing.en[0]}. Add the second one.`),
      slip(2 * two, `Každý ${thing.nom[0]} váží jinak, a tak má jinou cenu.`, `The ${thing.en[1]} weigh different amounts, so their prices are different.`),
      ...recount(answer, `${one} + ${two}`),
    ],
    hints: [say(`Najdi zvlášť cenu pro ${first} ${unit} a zvlášť pro ${second} ${unit}.`, `Find one price for ${first} ${unit} and another one for ${second} ${unit}.`, figure), say(`První stojí ${crowns(one)}, druhý ${crowns(two)}. Ceny sečti.`, `The first one costs ${crowns(one)}, the second one ${crowns(two)}. Add the prices.`)],
    solution: say(`${one} + ${two} = ${answer}. Dohromady to stojí ${crowns(answer)}.`, `${one} + ${two} = ${answer}. Altogether that is ${crowns(answer)}.`),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 2: several pieces and the change
// ---------------------------------------------------------------------------------------------

/** "3 · 15 = 45 a 2 · 30 = 60. Teď obě částky sečti." */
const bothTotals = (a: string, b: string): Explanation => say(`${a} a ${b}. Teď obě částky sečti.`, `${a} and ${b}. Now add both amounts.`, expr(a, b));

function severalThings(rng: Rng): Problem {
  const list = priceList(rng);
  const [i, k] = twoOf(list, rng);
  const { items, figure } = list;
  const [one, two] = [items[i], items[k]] as [Item, Item];
  const [n, m] = [rng.int(2, 5), rng.int(1, 3)];
  const [first, second] = [n * one.cost, m * two.cost];
  const answer = first + second;
  const child = rng.pick(CHILDREN);
  return {
    key: `${n} ${one.thing.en[0]} ${one.cost}, ${m} ${two.thing.en[0]} ${two.cost}`,
    story: t(`${child.name} kupuje ${count(n, one.thing, 'acc')} a ${count(m, two.thing, 'acc')}.`, `${child.name} is buying ${countEn(n, one.thing)} and ${countEn(m, two.thing)}.`),
    prompt: HOW_MUCH,
    claim: altogether,
    figure,
    answer,
    slips: [
      slip(one.cost + two.cost, 'Tohle je jen jeden kus od každého.', 'That is only one piece of each.'),
      slip(first, `To jsou jen ${one.thing.nom[1]}. Přidej ještě ${two.thing.acc[m === 1 ? 0 : 1]}.`, `Those are only the ${one.thing.en[1]}. Add the ${two.thing.en[m === 1 ? 0 : 1]}.`),
      m > 1 && slip(first + two.cost, `${capital(two.thing.nom[1])} jsou tu ${m}, ne jen 1.`, `There are ${m} ${two.thing.en[1]}, not just 1.`),
      slip((n + m) * one.cost, 'Každá věc má svou cenu, nedají se počítat všechny stejně.', 'Everything has a price of its own. They cannot all be counted alike.'),
      slip(answer + one.cost, 'Tady je o jeden kus víc.', 'That is one piece too many.'),
      ...recount(answer, `${first} + ${second}`),
    ],
    hints: [say(`Kolik stojí ${count(n, one.thing)}? A kolik ${count(m, two.thing)}?`, `How much do ${countEn(n, one.thing)} cost? And how much ${m === 1 ? 'does' : 'do'} ${countEn(m, two.thing)} cost?`, someRows(figure, [i, k].sort((a, b) => a - b))), m === 1 ? say(`${n} · ${one.cost} = ${first}. K tomu přidej ${two.cost}.`, `${n} · ${one.cost} = ${first}. Add ${two.cost}.`) : bothTotals(`${n} · ${one.cost} = ${first}`, `${m} · ${two.cost} = ${second}`)],
    solution: say(`${n} · ${one.cost} = ${first}${m === 1 ? '' : `, ${m} · ${two.cost} = ${second}`} a ${first} + ${second} = ${answer}. Stojí to ${crowns(answer)}.`, `${n} · ${one.cost} = ${first}${m === 1 ? '' : `, ${m} · ${two.cost} = ${second}`} and ${first} + ${second} = ${answer}. That is ${crowns(answer)}.`),
  };
}

/** Notes to pay with: "platí stokorunou". */
const NOTES = [[50, 'padesátikorunou'], [100, 'stokorunou'], [200, 'dvoustovkou'], [500, 'pětistovkou']] as const;
const noteFor = (cost: number): (typeof NOTES)[number] => NOTES.find(([note]) => note > cost) as (typeof NOTES)[number];

/** "Kolik korun jí vrátí?" */
const comesBack = (who: Person): Pick<Problem, 'prompt' | 'claim'> => ({
  prompt: t(`Kolik korun ${toWhom(who)} vrátí?`, `How many crowns does ${he(who)} get back?`),
  claim: (n) => t(`Vrátí ${toWhom(who)} ${crowns(n)}.`, `${who.female ? 'She' : 'He'} gets back ${crowns(n)}.`),
});

function change(rng: Rng): Problem {
  const { items, figure } = priceList(rng);
  const i = rng.int(0, 3);
  const { thing, cost } = items[i] as Item;
  const n = rng.int(2, 5);
  const total = n * cost;
  const [note, byNote] = noteFor(total);
  const answer = note - total;
  const child = rng.pick(CHILDREN);
  return {
    key: `vrátí ${n} ${thing.en[0]} ${cost} ${note}`,
    story: t(`${child.name} kupuje ${count(n, thing, 'acc')} a platí ${byNote}.`, `${child.name} is buying ${countEn(n, thing)} and pays with a note of ${crowns(note)}.`),
    ...comesBack(child),
    figure,
    answer,
    slips: [
      slip(total, 'Tolik stojí celý nákup. Kolik zbude z toho, čím se platí?', 'That is the price of everything. How much is left of the note?'),
      slip(note - cost, `${count(n, thing)} stojí víc než jeden kus.`, `${countEn(n, thing)} cost more than one piece.`),
      slip(note - total + cost, 'Tady je zaplaceno o jeden kus méně.', 'One piece has not been paid for here.'),
      ...recount(answer, `${note} − ${total}`),
      slip(note - total - cost, 'Tady je zaplaceno o jeden kus víc.', 'One piece too many has been paid for here.'),
    ],
    hints: [say(`Nejdřív spočítej, kolik stojí ${count(n, thing)}.`, `First work out how much ${countEn(n, thing)} cost.`, someRows(figure, [i])), say(`${n} · ${cost} = ${total}. Kolik zbude ${from(note)} ${note}?`, `${n} · ${cost} = ${total}. How much is left of ${note}?`, bars(row([piece(total), asked(answer)], String(note))))],
    solution: say(`${n} · ${cost} = ${total} a ${note} − ${total} = ${answer}. Vrátí se ${crowns(answer)}.`, `${n} · ${cost} = ${total} and ${note} − ${total} = ${answer}. The change is ${crowns(answer)}.`, bars(row([piece(total), piece(answer, 'b')], String(note)))),
  };
}

function severalLetters(rng: Rng): Problem {
  const tariff = rng.pick(TARIFFS);
  const { thing, unit, prices } = tariff;
  const at = rng.int(0, 2);
  const weight = weightIn(rng, tariff, at);
  const n = rng.int(3, 6);
  const cost = prices[at] as number;
  const answer = n * cost;
  const figure = tariffTable(tariff);
  return {
    key: `${n} ${thing.en[0]} ${weight} ${answer}`,
    story: t(`Na poštu ${verb(n, 'přišlo', 'přišly')} ${count(n, thing)}. Každý váží ${weight} ${unit}.`, `${countEn(n, thing)} came to the post office. Each of them weighs ${weight} ${unit}.`),
    prompt: t('Kolik korun se zaplatí za všechny?', 'How many crowns does it cost to send them all?'),
    claim: (value) => t(`Za všechny se zaplatí ${crowns(value)}.`, `It costs ${crowns(value)} to send them all.`),
    figure,
    answer,
    slips: [
      slip(cost, `Tolik stojí jen jeden ${thing.nom[0]}.`, `That is the price of only one ${thing.en[0]}.`),
      ...[0, 1, 2].filter((each) => each !== at).map((each) => slip(n * (prices[each] as number), ...otherLine(tariff, each, at, weight))),
      slip((n - 1) * cost, `Tolik stojí ${count(n - 1, thing)}.`, `That is the price of ${countEn(n - 1, thing)}.`),
      slip((n + 1) * cost, `Tolik stojí ${count(n + 1, thing)}.`, `That is the price of ${countEn(n + 1, thing)}.`),
      ...recount(answer, `${n} · ${cost}`),
    ],
    hints: [...findLine(tariff, weight, figure), say(`Jeden ${thing.nom[0]} stojí ${crowns(cost)}. Kolik se zaplatí za ${n}?`, `One ${thing.en[0]} costs ${crowns(cost)}. How much do ${n} cost?`, bars(row(same(n, cost), '?')))],
    solution: say(`${n} · ${cost} = ${answer}. Stojí to ${crowns(answer)}.`, `${n} · ${cost} = ${answer}. That is ${crowns(answer)}.`),
  };
}

/** Tickets for the cable car. */
interface Fares {
  adult: number;
  child: number;
  figure: TableFigure;
}
function fares(rng: Rng, extra: readonly [Text, number][] = []): Fares {
  const [adult, child] = rng.pick([[90, 60], [80, 50], [120, 70], [100, 65], [110, 80]] as const);
  return {
    adult,
    child,
    figure: tableOf([['Jízdenka na lanovku', 'Cable car ticket'], ['Cena', 'Price']], [[t('dospělý', 'adult'), crowns(adult)], [t('dítě', 'child'), crowns(child)], ...extra.map(([what, cost]) => [what, crowns(cost)])]),
  };
}

const people = (adults: number, children: number): readonly [string, string] => [`${adults === 1 ? '1 dospělý' : `${adults} dospělí`} a ${count(children, NOUNS.child)}`, `${adults === 1 ? 'One adult' : `${adults} adults`} and ${children === 1 ? 'one child' : countEn(children, NOUNS.child)}`];

function tickets(rng: Rng): Problem {
  const { adult, child, figure } = fares(rng);
  const [adults, children] = [rng.int(1, 3), rng.int(2, 4)];
  const [first, second] = [adults * adult, children * child];
  const answer = first + second;
  const [cs, en] = people(adults, children);
  return {
    key: `lanovka ${adults} ${adult} ${children} ${child}`,
    story: t(`Na lanovku ${adults === 1 ? 'jde' : 'jdou'} ${cs}.`, `${en} are going up by cable car.`),
    prompt: HOW_MUCH,
    claim: altogether,
    figure,
    answer,
    slips: [
      slip(adult + child, 'Tohle je jen jeden dospělý a jedno dítě.', 'That is only one adult and one child.'),
      slip((adults + children) * adult, 'Děti mají levnější jízdenku.', 'Children have a cheaper ticket.'),
      slip(adult + second, adults > 1 ? `Dospělí jsou ${adults}, ne jeden.` : 'Přepočítej to ještě jednou.', `There are ${adults} adults, not one.`),
      slip(first + child, `Děti jsou ${children}, ne jen jedno.`, `There are ${children} children, not one.`),
      slip((adults + children) * child, 'Dospělí mají dražší jízdenku.', 'Adults have a more expensive ticket.'),
      ...recount(answer, `${first} + ${second}`),
    ],
    hints: [say('Spočítej zvlášť dospělé a zvlášť děti.', 'Work out the adults and the children separately.', figure), adults === 1 ? say(`Děti: ${children} · ${child} = ${second}. K tomu přidej dospělého za ${crowns(adult)}.`, `The children: ${children} · ${child} = ${second}. Add the adult for ${crowns(adult)}.`) : bothTotals(`${adults} · ${adult} = ${first}`, `${children} · ${child} = ${second}`)],
    solution: say(`${adults > 1 ? `${adults} · ${adult} = ${first}, ` : ''}${children} · ${child} = ${second} a ${first} + ${second} = ${answer}. Stojí to ${crowns(answer)}.`, `${adults > 1 ? `${adults} · ${adult} = ${first}, ` : ''}${children} · ${child} = ${second} and ${first} + ${second} = ${answer}. That is ${crowns(answer)}.`),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 3: the cheaper way, as many as possible, three steps
// ---------------------------------------------------------------------------------------------

function atMost(rng: Rng): Problem {
  const { items, figure } = priceList(rng);
  const i = rng.int(0, 3);
  const { thing, cost } = items[i] as Item;
  const money = rng.pick([36, 48, 50, 75, 80, 95, 100, 130, 150, 170, 200, 250, 300].filter((each) => each > 2 * cost && each < 13 * cost && each % cost !== 0));
  const most = Math.floor(money / cost);
  const left = money - most * cost;
  const child = rng.pick(CHILDREN);
  const asksRest = chance(rng, 0.4);
  const told = { key: `${asksRest ? 'zbude' : 'nejvýš'} ${thing.en[0]} ${cost} ${money}`, figure, near: [] };
  const hints = [
    say(`Kolik stojí ${thing.nom[0]}? Kolikrát se ta cena vejde do ${money}?`, `How much is one ${thing.en[0]}? How many times does the price fit into ${money}?`, someRows(figure, [i])),
    say(`Zkoušej násobky: ${Math.max(2, most - 2)} · ${cost} = ${Math.max(2, most - 2) * cost}. Dá se koupit ještě víc?`, `Try multiples: ${Math.max(2, most - 2)} · ${cost} = ${Math.max(2, most - 2) * cost}. Is there enough for more?`),
  ];
  const solution = say(`${most} · ${cost} = ${most * cost} a ${verb(left, 'zbude', 'zbudou')} ${crowns(left)}. Na další už to nestačí.`, `${most} · ${cost} = ${most * cost}, and that leaves ${crowns(left)}. It is not enough for one more.`, bars(row([...(most > 6 ? [piece(most * cost)] : same(most, cost)), piece(left, 'muted')], String(money))));
  if (asksRest) {
    return {
      ...told,
      story: t(`${child.name} má ${crowns(money)}. Koupí za ně co nejvíc ${thing.nom[2]}.`, `${child.name} has ${crowns(money)} and buys as many ${thing.en[1]} as possible.`),
      prompt: t(`Kolik korun ${toWhom(child)} zbude?`, 'How many crowns are left?'),
      claim: (n) => t(`${verb(n, 'Zbude', 'Zbudou')} ${toWhom(child)} ${crowns(n)}.`, `That leaves ${crowns(n)}.`),
      answer: left,
      slips: [
        slip(left + cost, 'Za to se dá koupit ještě jeden kus.', 'That is enough for one more piece.'),
        slip(most, 'To je počet kusů. Ptáme se na koruny.', 'That is the number of pieces. The question is about crowns.'),
        slip(cost - left, 'Tolik naopak chybí na další kus.', 'That much is missing for the next piece.'),
        slip(money - cost, 'Tady je koupený jen jeden kus.', 'Only one piece has been bought here.'),
        slip(most * cost, 'Tolik nákup stojí. Kolik zbude?', 'That is what everything costs. How much is left?'),
        ...recount(left, `${money} − ${most * cost}`),
      ],
      hints,
      solution,
    };
  }
  const enough = (n: number): Slip => slip(n, `${n} · ${cost} = ${n * cost}. ${verb(money - n * cost, 'Zbude', 'Zbudou')} ${crowns(money - n * cost)}, a to stačí ještě na jeden kus.`, `${n} · ${cost} = ${n * cost}. That leaves ${crowns(money - n * cost)}, enough for one more.`);
  const tooMany = (n: number): Slip => slip(n, `${n} · ${cost} = ${n * cost}, a to je víc než ${crowns(money)}.`, `${n} · ${cost} = ${n * cost}, and that is more than ${crowns(money)}.`);
  return {
    ...told,
    story: t(`${child.name} má ${crowns(money)}. Chce za ně jen ${thing.acc[1]}.`, `${child.name} has ${crowns(money)} and wants to buy only ${thing.en[1]}.`),
    prompt: t(`Kolik ${thing.nom[2]} si může nejvýš koupit?`, `How many ${thing.en[1]} can ${he(child)} buy at most?`),
    claim: (n) => t(`Může si koupit nejvýš ${count(n, thing, 'acc')}.`, `${child.female ? 'She' : 'He'} can buy ${countEn(n, thing)} at most.`),
    answer: most,
    unit: '',
    slips: [tooMany(most + 1), enough(most - 1), slip(left, 'To jsou koruny, které zbudou, ne počet kusů.', 'Those are the crowns that are left, not the number of pieces.'), tooMany(most + 2), most > 2 && enough(most - 2), slip(money - cost, 'Tady se neodečítá. Kolikrát se cena vejde do peněz?', 'You do not subtract here. How many times does the price fit into the money?')],
    hints,
    solution,
  };
}

/** What is saved by the cheaper of two ways. */
interface Ways {
  first: { sum: string; cost: number; cs: string; en: string };
  second: { cost: number; cs: string; en: string };
}

function saved({ first, second }: Ways, slips: readonly (Slip | false)[]): Pick<Problem, 'answer' | 'slips' | 'solution'> {
  const [dear, cheap] = first.cost > second.cost ? [first.cost, second.cost] : [second.cost, first.cost];
  const answer = dear - cheap;
  return {
    answer,
    slips: [
      slip(cheap, 'Tolik stojí ta levnější možnost. O kolik je levnější?', 'That is the price of the cheaper way. By how much is it cheaper?'),
      ...slips,
      slip(dear, 'Tolik stojí ta dražší možnost. O kolik je dražší?', 'That is the price of the more expensive way. By how much is it more expensive?'),
      ...recount(answer, `${dear} − ${cheap}`).reverse(),
      slip(dear + cheap, 'Ceny se nesčítají. Hledá se rozdíl.', 'The prices are not added. You need the difference.'),
    ],
    solution: say(`${first.cs}: ${first.sum} Kč. ${second.cs}: ${second.cost} Kč. ${dear} − ${cheap} = ${answer}.`, `${first.en}: ${first.sum} Kč. ${second.en}: ${second.cost} Kč. ${dear} − ${cheap} = ${answer}.`, bars(row([piece(dear)]), row([piece(cheap, 'b'), piece(answer, 'muted')]))),
  };
}

const saves = (n: number): Text => t(`Levnější možnost ušetří ${crowns(n)}.`, `The cheaper way saves ${crowns(n)}.`);
const HOW_MUCH_SAVED = t('Kolik korun ušetří levnější možnost?', 'How many crowns does the cheaper way save?');

function dayTicket(rng: Rng): Problem {
  const single = rng.pick([25, 30, 35, 40]);
  const day = rng.pick([120, 130, 140, 150]);
  const rides = rng.int(3, 7);
  const all = rides * single;
  if (Math.abs(all - day) < 10) return dayTicket(rng);
  const child = rng.pick(CHILDREN);
  const figure = tableOf([['Jízdenka na lanovku', 'Cable car ticket'], ['Cena', 'Price']], [[t('na jednu jízdu', 'for one ride'), crowns(single)], [t('na celý den', 'for the whole day'), crowns(day)]]);
  return {
    key: `den ${single} ${day} ${rides}`,
    story: t(`${child.name} pojede lanovkou ${rides}krát za den.`, `${child.name} is going to ride the cable car ${rides} times in one day.`),
    prompt: HOW_MUCH_SAVED,
    claim: saves,
    figure,
    ...saved({ first: { sum: `${rides} · ${single} = ${all}`, cost: all, cs: 'Po jedné', en: 'One by one' }, second: { cost: day, cs: 'Na celý den', en: 'For the whole day' } }, [slip(Math.abs(all - single - day), `Tohle by platilo pro ${rides - 1} ${rides < 6 ? 'jízdy' : 'jízd'}. Pojede se ale ${rides}krát.`, `That would be right for ${rides - 1} rides. But there are ${rides}.`), slip(day - single, `Pojede se ${rides}krát, ne jen jednou.`, `There are ${rides} rides, not one.`)]),
    hints: [say(`Kolik by se zaplatilo za ${rides} ${rides < 5 ? 'jízdy' : 'jízd'} po jedné? Porovnej to s jízdenkou na celý den.`, `How much would ${rides} single rides cost? Compare it with the ticket for the whole day.`, figure), say(`${rides} · ${single} = ${all}. Celý den stojí ${day}. Jaký je rozdíl?`, `${rides} · ${single} = ${all}. The whole day costs ${day}. What is the difference?`)],
  };
}

function sheet(rng: Rng): Problem {
  const single = 30;
  const [size, whole] = rng.pick([[10, 270], [10, 260], [5, 140], [5, 135], [8, 220], [6, 160], [6, 165], [8, 210]] as const);
  const all = size * single;
  const figure = tableOf([['Známky', 'Stamps'], ['Cena', 'Price']], [[t('jedna známka', 'one stamp'), crowns(single)], [t(`arch ${size} známek`, `sheet of ${size} stamps`), crowns(whole)]]);
  const who = rng.pick([...CHILDREN, PYTLIK, ZRZKA]);
  return {
    key: `arch ${size} ${whole} ${who.name}`,
    story: t(`${who.name} potřebuje ${size} známek. Dají se koupit po jedné, nebo celý arch.`, `${who.name} needs ${size} stamps. They can be bought one by one or as a whole sheet.`),
    prompt: HOW_MUCH_SAVED,
    claim: saves,
    figure,
    ...saved({ first: { sum: `${size} · ${single} = ${all}`, cost: all, cs: 'Po jedné', en: 'One by one' }, second: { cost: whole, cs: 'Arch', en: 'The sheet' } }, [slip(all - single - whole, `Tohle by platilo pro ${count(size - 1, NOUNS.stamp, 'acc')}. Je jich ale ${size}.`, `That would be right for ${countEn(size - 1, NOUNS.stamp)}. But there are ${size}.`), slip(whole - single, `Známek je ${size}, ne jedna.`, `There are ${size} stamps, not one.`)]),
    hints: [say(`Kolik by stálo ${size} známek po jedné?`, `How much would ${size} single stamps cost?`, figure), say(`${size} · ${single} = ${all}. Arch stojí ${whole}. Jaký je rozdíl?`, `${size} · ${single} = ${all}. The sheet costs ${whole}. What is the difference?`)],
  };
}

function family(rng: Rng): Problem {
  const [adults, children] = [2, rng.int(1, 3)];
  const base = fares(rng);
  const all = adults * base.adult + children * base.child;
  const whole = all - 10 * rng.int(3, 7);
  const figure: TableFigure = { ...base.figure, rows: [...base.figure.rows, [t('rodinná', 'family'), crowns(whole)]] };
  const [cs, en] = people(adults, children);
  const [first, second] = [adults * base.adult, children * base.child];
  return {
    key: `rodina ${children} ${base.adult} ${whole}`,
    story: t(`Na lanovku jdou ${cs}. Stačí jim jedna rodinná jízdenka.`, `${en} are going up by cable car. One family ticket is enough for them.`),
    prompt: t('Kolik korun jim rodinná jízdenka ušetří?', 'How many crowns does the family ticket save them?'),
    claim: (n) => t(`Rodinná jízdenka jim ušetří ${crowns(n)}.`, `The family ticket saves them ${crowns(n)}.`),
    figure,
    ...saved({ first: { sum: `${first} + ${second} = ${all}`, cost: all, cs: 'Zvlášť', en: 'Separately' }, second: { cost: whole, cs: 'Rodinná', en: 'Family' } }, [slip(all - base.child - whole, 'Na jedno dítě se zapomnělo.', 'One child was forgotten.'), slip(Math.abs(whole - base.adult - base.child), 'Počítej všechny lidi, ne jen jednoho dospělého a jedno dítě.', 'Count everybody, not just one adult and one child.')]),
    hints: [say('Kolik by zaplatili, kdyby měl každý svou jízdenku?', 'How much would they pay if everybody had a ticket of their own?', figure), say(`Dospělí ${first} Kč, ${children === 1 ? 'dítě' : 'děti'} ${second} Kč. Porovnej to s rodinnou.`, `The adults ${first} Kč, the ${children === 1 ? 'child' : 'children'} ${second} Kč. Compare it with the family ticket.`)],
  };
}

/** Two letters in one envelope. */
function together(rng: Rng): Problem {
  const tariff = rng.pick(TARIFFS.filter(({ unit }) => unit === 'g'));
  const { prices } = tariff;
  const figure = tariffTable(tariff);
  // Each one alone belongs to the middle line or to the first one, both together to the next.
  const heavy = chance(rng, 0.5);
  const weight = heavy ? 5 * rng.int(11, 19) : 5 * rng.int(6, 9);
  const [alone, both] = heavy ? [prices[1], prices[2]] : [prices[0], prices[1]];
  const child = rng.pick(CHILDREN);
  return {
    key: `spolu ${weight} ${alone} ${both}`,
    story: t(`${child.name} má dva dopisy na stejnou adresu, každý po ${weight} g. Může je poslat zvlášť, nebo spolu jako jeden dopis.`, `${child.name} has two letters for the same address, ${weight} g each. ${child.female ? 'She' : 'He'} can send them separately or as one letter.`),
    prompt: HOW_MUCH_SAVED,
    claim: saves,
    figure,
    ...saved({ first: { sum: `2 · ${alone} = ${2 * alone}`, cost: 2 * alone, cs: 'Zvlášť', en: 'Separately' }, second: { cost: both, cs: 'Spolu', en: 'Together' } }, [slip(both - alone, 'Zvlášť se platí dvakrát, za každý dopis.', 'Sent separately, both letters have to be paid for.')]),
    hints: [say('Kolik gramů váží oba dopisy dohromady?', 'How many grams do both letters weigh together?', figure), say(`Zvlášť 2 · ${alone} = ${2 * alone}. Spolu váží ${2 * weight} g. Kolik to stojí?`, `Separately 2 · ${alone} = ${2 * alone}. Together they weigh ${2 * weight} g. How much is that?`)],
  };
}

function bigShopping(rng: Rng): Problem {
  const list = priceList(rng);
  const [i, k] = twoOf(list, rng);
  const { items, figure } = list;
  const [one, two] = [items[i], items[k]] as [Item, Item];
  const [n, m] = [rng.int(2, 4), rng.int(2, 3)];
  const [first, second] = [n * one.cost, m * two.cost];
  const total = first + second;
  const [note, byNote] = noteFor(total);
  const answer = note - total;
  const child = rng.pick(CHILDREN);
  return {
    key: `nákup ${n} ${one.thing.en[0]} ${one.cost} ${m} ${two.thing.en[0]} ${two.cost}`,
    story: t(`${child.name} kupuje ${count(n, one.thing, 'acc')} a ${count(m, two.thing, 'acc')}. Platí ${byNote}.`, `${child.name} is buying ${countEn(n, one.thing)} and ${countEn(m, two.thing)} and pays with a note of ${crowns(note)}.`),
    ...comesBack(child),
    figure,
    answer,
    slips: [
      slip(total, 'Tolik stojí celý nákup. Kolik se z peněz vrátí?', 'That is the price of everything. How much comes back?'),
      slip(note - first, `Zapomnělo se na ${two.thing.acc[1]}.`, `The ${two.thing.en[1]} were forgotten.`),
      slip(note - one.cost - two.cost, 'Tady je zaplacený jen jeden kus od každého.', 'Only one piece of each has been paid for here.'),
      slip(answer - two.cost, 'Tady je zaplaceno o jeden kus víc.', 'One piece too many has been paid for here.'),
      ...recount(answer, `${note} − ${total}`).reverse(),
      slip(note - second, `Zapomnělo se na ${one.thing.acc[1]}.`, `The ${one.thing.en[1]} were forgotten.`),
    ],
    hints: [say('Spočítej nejdřív celý nákup, a teprve potom vrácené peníze.', 'First work out the whole price, and only then the change.', someRows(figure, [i, k].sort((a, b) => a - b))), say(`${n} · ${one.cost} = ${first} a ${m} · ${two.cost} = ${second}. Kolik je to dohromady a kolik zbude ${from(note)} ${note}?`, `${n} · ${one.cost} = ${first} and ${m} · ${two.cost} = ${second}. How much is that together, and how much is left of ${note}?`)],
    solution: say(`${first} + ${second} = ${total} a ${note} − ${total} = ${answer}. Vrátí se ${crowns(answer)}.`, `${first} + ${second} = ${total} and ${note} − ${total} = ${answer}. The change is ${crowns(answer)}.`, bars(row([piece(first), piece(second, 'b'), piece(answer, 'muted')], String(note)))),
  };
}

/** The same things at three stalls: where is it cheapest? */
function bestStall(rng: Rng): Named {
  const [one, two] = rng.shuffle([MARKET[0], MARKET[1], MARKET[3]]) as [Ware, Ware];
  const [n, m] = [rng.int(2, 4), rng.int(1, 3)];
  const stalls = [ZRZKA, PYTLIK, KRIKLA].map((who) => ({ who, a: rng.pick([28, 30, 32, 35, 38, 40]), b: rng.pick([22, 25, 28, 30, 35]) }));
  const total = ({ a, b }: { a: number; b: number }): number => n * a + m * b;
  const sorted = stalls.slice().sort((x, y) => total(x) - total(y)) as [(typeof stalls)[number], (typeof stalls)[number], (typeof stalls)[number]];
  // Clear, but not to be seen at a glance: nobody is the cheapest for both things.
  if (total(sorted[1]) - total(sorted[0]) < 4 || (sorted[0].a <= Math.min(sorted[1].a, sorted[2].a) && sorted[0].b <= Math.min(sorted[1].b, sorted[2].b))) return bestStall(rng);
  const child = rng.pick(CHILDREN);
  const figure = tableOf([['Stánek', 'Stall'], [one.thing.nom[0], one.thing.en[0]], [two.thing.nom[0], two.thing.en[0]]], stalls.map(({ who, a, b }) => [who.name, crowns(a), crowns(b)]));
  const cost = ({ a, b }: { a: number; b: number }): string => `${n} · ${a} + ${m === 1 ? '' : `${m} · `}${b}`;
  const [best] = sorted;
  return {
    key: `stánky ${stalls.map(({ a, b }) => `${a} ${b}`).join(' ')} ${n} ${m}`,
    story: t(`${child.name} chce koupit u jednoho stánku ${count(n, one.thing, 'acc')} a ${count(m, two.thing, 'acc')}.`, `${child.name} wants to buy ${countEn(n, one.thing)} and ${countEn(m, two.thing)} at one stall.`),
    prompt: t('U koho zaplatí nejméně?', `Whose stall is the cheapest for ${him(child)}?`),
    claim: (label) => t(`Nejméně zaplatí u stánku, který má ${label}.`, `The stall of ${label} is the cheapest.`),
    figure,
    right: best.who.name,
    wrong: sorted.slice(1).map((stall) => ({ label: stall.who.name, why: t(`Tady by to stálo ${total(stall)} Kč. Jinde to jde levněji.`, `Here it would cost ${total(stall)} Kč. There is a cheaper stall.`) })),
    hints: [
      say('Spočítej celý nákup u každého stánku zvlášť.', 'Work out the whole price at every stall.', figure),
      say(`${sorted[2].who.name}: ${cost(sorted[2])} = ${total(sorted[2])} Kč. A co ostatní?`, `${sorted[2].who.name}: ${cost(sorted[2])} = ${total(sorted[2])} Kč. And the others?`),
    ],
    solution: say(sorted.map((stall) => `${stall.who.name} ${total(stall)} Kč`).join(', ').concat(`. Nejlevnější je ${best.who.name}.`), sorted.map((stall) => `${stall.who.name} ${total(stall)} Kč`).join(', ').concat(`. ${best.who.name} is the cheapest.`)),
  };
}
