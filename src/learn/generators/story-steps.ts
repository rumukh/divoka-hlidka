/** story.steps: stories that need two steps. */

import { NOUNS, count, from, inNum, ofThem, verb } from '../czech';
import { countEn } from '../english';
import type { Explanation, Generator, Rng, Text, Tier } from '../types';
import { BATS, CHILDREN, FROGS, did, didBoth, he, toWhom, twoOf } from './cast';
import { asked, bars, capital, expr, piece, pose, range, row, same, say, slip, t } from './kit';
import type { Problem, Slip } from './kit';

const SKILL = 'story.steps';

export const steps: Generator = (tier, mechanic, rng) => pose(SKILL, tier, mechanic, rng, rng.pick(STORIES[tier])(rng));

type Story = (rng: Rng) => Problem;

interface Told {
  key: string;
  story: Text;
  prompt: Text;
  /** Statement form, kept for completeness of the shared interface. */
  claim?: (n: number) => Text;
  answer: number;
  unit?: string;
  slips: (Slip | false | null)[];
  /** The guiding question of the first hint. */
  ask: Text;
  picture?: Explanation['figure'];
  /** The first computation, done; then what is left to do. */
  first: string;
  second: string;
}

const tell = ({ key, story, prompt, claim, answer, unit, slips, ask, picture, first, second }: Told): Problem => ({
  key,
  story,
  prompt,
  claim: claim ?? ((n) => t(`Vyjde ${n}.`, `It makes ${n}.`)),
  answer,
  ...(unit ? { unit } : {}),
  slips,
  hints: [
    picture ? { text: ask, figure: picture } : { text: ask },
    say(`První krok: ${first}. Teď ještě ${second}.`, `First step: ${first}. Now ${second}.`, expr(first, `${second} = □`)),
  ],
  solution: say(`${first} a ${second} = ${answer}.`, `${first} and ${second} = ${answer}.`, expr(first, `${second} = ${answer}`)),
});

const middle = (value: number, cs: string, en: string): Slip => slip(value, `${cs} Příběh má ještě druhý krok.`, `${en} The story has one more step.`);

// ---------------------------------------------------------------------------------------------
// Tier 1: plus and minus
// ---------------------------------------------------------------------------------------------

/** Some leave, some come. */
function comeAndGo(rng: Rng): Problem {
  const start = rng.int(15, 45);
  const out = rng.int(5, Math.min(12, start - 5));
  const back = rng.int(5, 12);
  const left = start - out;
  const answer = left + back;
  const [place, placeEn, thing] = rng.pick([
    ['Nad loukou svítí', 'over the meadow', NOUNS.firefly],
    ['Pod střechou visí', 'under the roof', NOUNS.bat],
  ] as const);
  return tell({
    key: `${start}−${out}+${back}`,
    story: t(
      `${place} ${count(start, thing)}. Potom jich ${out} odletí a ${back} nových přiletí.`,
      `There are ${countEn(start, thing)} ${placeEn}. Then ${out} fly away and ${back} new ones arrive.`,
    ),
    prompt: t(`Kolik ${thing.nom[2]} tam bude?`, `How many ${thing.en[1]} will there be?`),
    answer,
    slips: [
      middle(left, 'Tolik jich zbylo po odletu.', 'That is how many were left when some flew away.'),
      slip(start + out + back, `Těch ${out} odletělo, takže se odčítají.`, `Those ${out} flew away, so they are taken off.`),
      slip(start - out - back, `Těch ${back} přiletělo, takže se přičítají.`, `Those ${back} arrived, so they are added.`),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
    ],
    ask: t(`Kolik jich zůstane, když ${out} odletí?`, `How many stay when ${out} fly away?`),
    picture: bars(row([asked(left), piece(out, 'muted', `− ${out}`)], String(start))),
    first: `${start} − ${out} = ${left}`,
    second: `${left} + ${back}`,
  });
}

/** Two hunters together, then they eat. */
function huntAndEat(rng: Rng): Problem {
  const frogs = rng.next() < 0.4;
  const [a, b] = twoOf(rng, frogs ? FROGS : BATS);
  const thing = frogs ? NOUNS.fly : NOUNS.mosquito;
  const x = rng.int(6, 25);
  const y = rng.int(6, 20);
  const eaten = rng.int(5, Math.min(12, x + y - 5));
  const together = x + y;
  const answer = together - eaten;
  return tell({
    key: `${x}+${y}−${eaten}`,
    story: t(
      `${a.name} ${did(a, 'chytil')} ${count(x, thing, 'acc')}, ${b.name} ${y}. K večeři jich ${didBoth(a, b, 'snědl')} ${eaten}.`,
      `${a.name} caught ${countEn(x, thing)}, ${b.name} caught ${y}. They ate ${eaten} of them for dinner.`,
    ),
    prompt: t(`Kolik ${thing.nom[2]} jim zbylo?`, `How many ${thing.en[1]} do they have left?`),
    answer,
    slips: [
      middle(together, 'Tolik jich bylo před večeří.', 'That is how many there were before dinner.'),
      slip(together + eaten, 'Co se snědlo, to se odčítá.', 'What was eaten is taken away.'),
      slip(x - eaten > 0 ? x - eaten : y, `Tady chybí to, co ${did(b, 'chytil')} ${b.name}.`, `What ${b.name} caught is missing here.`),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
    ],
    ask: t('Kolik jich bylo před večeří?', 'How many were there before dinner?'),
    picture: bars(row([piece(x), piece(y, 'b')], '?')),
    first: `${x} + ${y} = ${together}`,
    second: `${together} − ${eaten}`,
  });
}

/** Marbles change hands. */
function giveAndTake(rng: Rng): Problem {
  const [a, b, c] = rng.shuffle(CHILDREN) as [typeof CHILDREN[number], typeof CHILDREN[number], typeof CHILDREN[number]];
  const thing = rng.pick([NOUNS.marble, NOUNS.sticker, NOUNS.chestnut]);
  const start = rng.int(14, 40);
  const got = rng.int(5, 15);
  const gave = rng.int(5, 12);
  const mid = start + got;
  const answer = mid - gave;
  if (got === gave) return giveAndTake(rng);
  return tell({
    key: `${start}+${got}−${gave}`,
    story: t(
      `${a.name} má ${count(start, thing, 'acc')}. Od ${b.gen} dostane ${got} a potom dá ${gave} ${c.dat}.`,
      `${a.name} has ${countEn(start, thing)}. ${capital(he(a))} gets ${got} from ${b.name} and then gives ${gave} to ${c.name}.`,
    ),
    prompt: t(`Kolik ${thing.nom[2]} má ${a.name} teď?`, `How many ${thing.en[1]} does ${a.name} have now?`),
    answer,
    slips: [
      middle(mid, `Tolik jich bylo, než ${a.name} ${did(a, 'dal')} ${gave} pryč.`, `That is how many there were before ${a.name} gave ${gave} away.`),
      slip(start - got + gave, 'Znaménka jsou obráceně: co dostane, přibude, co dá, ubude.', 'The signs are the other way round: what is received is added, what is given away is taken off.'),
      slip(start + got + gave, `Těch ${gave} jde pryč, takže se odčítají.`, `Those ${gave} are given away, so they are taken off.`),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
    ],
    ask: t(`Kolik jich ${a.name} má, když jich ${got} dostane?`, `How many does ${a.name} have after getting ${got}?`),
    picture: bars(row([piece(start), piece(got, 'b')], '?')),
    first: `${start} + ${got} = ${mid}`,
    second: `${mid} − ${gave}`,
  });
}

/** Lights go out twice. */
function lightsOut(rng: Rng): Problem {
  const start = rng.int(30, 70);
  const a = rng.int(6, 18);
  const b = rng.int(5, 12);
  const mid = start - a;
  const answer = mid - b;
  if (a === b) return lightsOut(rng);
  return tell({
    key: `${start}−${a}−${b}`,
    story: t(
      `V městečku svítí ${count(start, NOUNS.window)}. V osm hodin jich zhasne ${a}, v devět ještě ${b}.`,
      `There are ${start} lit windows in the town. At eight o’clock ${a} go dark, at nine ${b} more.`,
    ),
    prompt: t('Kolik oken svítí po deváté hodině?', 'How many windows are lit after nine?'),
    answer,
    slips: [
      middle(mid, 'Tolik oken svítí po osmé.', 'That is how many are lit after eight.'),
      slip(start - a + b, `Těch ${b} zhaslo, takže se také odčítají.`, `Those ${b} went dark, so they are taken away as well.`),
      slip(a + b, 'Tolik oken celkem zhaslo. Otázka je, kolik jich svítí.', 'That is how many went dark. The question is how many are lit.'),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
    ],
    ask: t('Kolik oken svítí po osmé hodině?', 'How many windows are lit after eight?'),
    picture: bars(row([asked(answer), piece(b, 'muted', `− ${b}`), piece(a, 'muted', `− ${a}`)], String(start))),
    first: `${start} − ${a} = ${mid}`,
    second: `${mid} − ${b}`,
  });
}

// ---------------------------------------------------------------------------------------------
// Tier 2: times, then plus or minus
// ---------------------------------------------------------------------------------------------

/** Four branches with six bats; five fly away or join. */
function groupsAndMore(rng: Rng): Problem {
  const [each, eachEn, place, thing, away, awayEn, come, comeEn, cap] = rng.pick([
    ['visí', 'hanging on every branch', NOUNS.branch, NOUNS.bat, 'odletí', 'fly away', 'přiletí', 'arrive', 8],
    ['sedí', 'on every water lily', NOUNS.waterlily, NOUNS.frog, 'odskočí', 'jump away', 'přiskočí', 'join them', 5],
    ['visí', 'on every garland', NOUNS.garland, NOUNS.lampion, 'zhasne', 'go out', null, null, 9],
  ] as const);
  const groups = rng.int(3, 6);
  const inEach = rng.int(3, cap);
  const product = groups * inEach;
  const change = rng.int(5, Math.min(9, product - 3));
  const plus = come !== null && rng.next() < 0.45;
  const answer = plus ? product + change : product - change;
  const what = plus ? (come as string) : away;
  const whatEn = plus ? (comeEn as string) : awayEn;
  const more = plus ? ' další' + (change >= 5 ? 'ch' : '') : '';
  const where = place === NOUNS.waterlily ? 'každém' : 'každé';
  return tell({
    key: `${groups}·${inEach}${plus ? '+' : '−'}${change}`,
    story: t(
      `Na ${where} ${from(groups)} ${count(groups, place, 'gen')} ${each} ${count(inEach, thing)}. Potom jich ${change}${more} ${what}.`,
      `There are ${countEn(inEach, thing)} ${eachEn}. There are ${countEn(groups, place)}. Then ${change} ${plus ? 'more ' : ''}${whatEn}.`,
    ),
    prompt: t(
      thing === NOUNS.lampion ? 'Kolik lampionů ještě svítí?' : `Kolik ${thing.nom[2]} ${plus ? 'tam bude' : 'zůstane'}?`,
      thing === NOUNS.lampion ? 'How many paper lanterns are still glowing?' : `How many ${thing.en[1]} ${plus ? 'will there be' : 'stay'}?`,
    ),
    answer,
    slips: [
      middle(product, 'Tolik jich bylo na začátku.', 'That is how many there were at the start.'),
      slip(plus ? groups + inEach + change : Math.abs(groups + inEach - change), `Na každém místě ${verb(inEach, 'je', 'jsou')} ${inEach}, takže se násobí: ${groups} · ${inEach}.`, `There are ${inEach} in every place, so multiply: ${groups} · ${inEach}.`),
      slip(plus ? product - change : product + change, plus ? 'Tady jich přibylo, takže se přičítá.' : 'Tady jich ubylo, takže se odčítá.', plus ? 'Here more came, so add.' : 'Here some went, so take away.'),
      slip(answer + inEach, 'Tady je jedna skupinka navíc.', 'There is one group too many here.'),
      slip(answer - inEach, 'Tady jedna skupinka chybí.', 'One group is missing here.'),
    ],
    ask: t('Kolik jich bylo na začátku? Kolik je to skupinek a po kolika?', 'How many were there at the start? How many groups and how many in each?'),
    picture: bars(row(same(groups, inEach), '?')),
    first: `${groups} · ${inEach} = ${product}`,
    second: `${product} ${plus ? '+' : '−'} ${change}`,
  });
}

/** Three bags of marbles and some in the pocket. */
function bagsAndPocket(rng: Rng): Problem {
  const child = rng.pick(CHILDREN);
  const [thing, box, where, whereEn] = rng.pick([
    [NOUNS.marble, NOUNS.bag, 'v kapse', 'in the pocket'],
    [NOUNS.chestnut, NOUNS.bag, 'v kapse', 'in the pocket'],
    [NOUNS.sticker, NOUNS.box, 'na stole', 'on the table'],
  ] as const);
  const groups = rng.int(2, 6);
  const inEach = rng.int(4, 9);
  // Not the size of a group: it would look like one more bag.
  const extra = rng.pick(range(3, 12).filter((n) => n !== inEach));
  const product = groups * inEach;
  const answer = product + extra;
  return tell({
    key: `${groups}·${inEach}+${extra}`,
    story: t(
      `${child.name} má ${count(groups, box, 'acc')} a v ${box === NOUNS.box ? 'každé' : 'každém'} ${count(inEach, thing, 'acc')}. ${capital(where)} má ještě ${extra}.`,
      `${child.name} has ${countEn(groups, box)} with ${countEn(inEach, thing)} in each. There are ${extra} more ${whereEn}.`,
    ),
    prompt: t(`Kolik ${thing.nom[2]} má ${child.name} celkem?`, `How many ${thing.en[1]} does ${child.name} have in all?`),
    answer,
    slips: [
      middle(product, `Tolik jich je jen v ${box === NOUNS.box ? 'krabičkách' : 'pytlících'}.`, `That is only what is in the ${box.en[1]}.`),
      slip(groups + inEach + extra, `V ${box === NOUNS.box ? 'každé' : 'každém'} ${verb(inEach, 'je', 'jsou')} ${inEach}, takže se násobí: ${groups} · ${inEach}.`, `There are ${inEach} in each, so multiply: ${groups} · ${inEach}.`),
      slip(groups * (inEach + extra), `Těch ${extra} ${where} se počítá jen jednou.`, `The ${extra} ${whereEn} count only once.`),
      slip(answer - inEach, 'Tady jedna skupinka chybí.', 'One group is missing here.'),
      slip(answer + inEach, 'Tady je jedna skupinka navíc.', 'There is one group too many here.'),
    ],
    ask: t(`Kolik jich je ${box === NOUNS.box ? 'v krabičkách' : 'v pytlících'}?`, `How many are in the ${box.en[1]}?`),
    picture: bars(row([...same(groups, inEach), piece(extra, 'b')], '?')),
    first: `${groups} · ${inEach} = ${product}`,
    second: `${product} + ${extra}`,
  });
}

/** Flying in rows with a gap. */
function rowsOfCaptains(rng: Rng): Problem {
  const rows = rng.int(3, 7);
  const inRow = rng.int(4, 9);
  const product = rows * inRow;
  const caught = rng.int(5, Math.min(12, product - 5));
  const answer = product - caught;
  return tell({
    key: `${rows}·${inRow}−${caught} řady`,
    story: t(
      `Komáři letí ${inNum(rows)} ${count(rows, NOUNS.row, 'loc')} po ${inRow}. Tvůj netopýr jich chytí ${caught}.`,
      `Mosquitoes fly in ${countEn(rows, NOUNS.row)} of ${inRow}. Your bat catches ${caught} of them.`,
    ),
    prompt: t('Kolik komárů zbude?', 'How many mosquitoes are left?'),
    answer,
    slips: [
      middle(product, 'Tolik jich letělo na začátku.', 'That is how many there were at the start.'),
      slip(Math.abs(rows + inRow - caught), `V každé řadě ${ofThem(inRow)}letí ${inRow}, takže se násobí: ${rows} · ${inRow}.`, `There are ${inRow} in every row, so multiply: ${rows} · ${inRow}.`),
      slip(product + caught, 'Chycení komáři ubyli, takže se odčítá.', 'The caught ones are gone, so take them away.'),
      slip(answer - inRow, 'Tady jedna řada chybí.', 'One row is missing here.'),
      slip(answer + inRow, 'Tady je jedna řada navíc.', 'There is one row too many here.'),
    ],
    ask: t('Kolik komárů letělo na začátku?', 'How many mosquitoes were there at the start?'),
    picture: rows * inRow <= 40 ? { kind: 'dots', icon: 'mosquito', groups: Array.from({ length: rows }, () => inRow), boxed: true } : bars(row(same(rows, inRow), '?')),
    first: `${rows} · ${inRow} = ${product}`,
    second: `${product} − ${caught}`,
  });
}

/** Full boats on the pond and a few children waiting. */
function boatsAndBank(rng: Rng): Problem {
  const boats = rng.int(3, 7);
  const inEach = rng.int(3, 6);
  const waiting = rng.pick(range(3, 9).filter((n) => n !== inEach));
  const product = boats * inEach;
  const answer = product + waiting;
  return tell({
    key: `${boats}·${inEach}+${waiting} loďky`,
    story: t(
      `Po rybníku ${verb(boats, 'pluje', 'plují')} ${count(boats, NOUNS.boat)} a v každé ${verb(inEach, 'sedí', 'sedí')} ${count(inEach, NOUNS.child)}. Na břehu ${verb(waiting, 'čeká', 'čekají')} ještě ${count(waiting, NOUNS.child)}.`,
      `There are ${countEn(boats, NOUNS.boat)} on the pond with ${countEn(inEach, NOUNS.child)} in each. ${countEn(waiting, NOUNS.child)} are still waiting on the bank.`,
    ),
    prompt: t('Kolik je tam dětí celkem?', 'How many children are there in all?'),
    answer,
    slips: [
      middle(product, 'Tolik dětí je jen v loďkách.', 'That is only the children in the boats.'),
      slip(boats + inEach + waiting, `V každé loďce ${verb(inEach, 'je', 'jsou')} ${inEach}, takže se násobí: ${boats} · ${inEach}.`, `There are ${inEach} in every boat, so multiply: ${boats} · ${inEach}.`),
      slip(boats * (inEach + waiting), `Děti na břehu se počítají jen jednou.`, 'The children on the bank count only once.'),
      slip(answer - inEach, 'Tady jedna loďka chybí.', 'One boat is missing here.'),
      slip(answer + inEach, 'Tady je jedna loďka navíc.', 'There is one boat too many here.'),
    ],
    ask: t('Kolik dětí sedí v loďkách?', 'How many children sit in the boats?'),
    picture: bars(row([...same(boats, inEach), piece(waiting, 'b')], '?')),
    first: `${boats} · ${inEach} = ${product}`,
    second: `${product} + ${waiting}`,
  });
}

/** Trays of buns. */
function trays(rng: Rng): Problem {
  const child = rng.pick(CHILDREN);
  const count1 = rng.int(2, 5);
  const inEach = rng.int(6, 10);
  const product = count1 * inEach;
  const eaten = rng.int(5, Math.min(12, product - 4));
  const answer = product - eaten;
  return tell({
    key: `${count1}·${inEach}−${eaten} koláče`,
    story: t(
      `${child.name} peče koláče: ${count1} ${verb(count1, 'plechů', 'plechy')} po ${inEach}. Kamarádi jich hned snědí ${eaten}.`,
      `${child.name} bakes buns: ${count1} trays of ${inEach}. Friends eat ${eaten} of them right away.`,
    ),
    prompt: t('Kolik koláčů zbude?', 'How many buns are left?'),
    answer,
    slips: [
      middle(product, 'Tolik koláčů se upeklo.', 'That is how many were baked.'),
      slip(Math.abs(count1 + inEach - eaten), `Na každém plechu ${verb(inEach, 'je', 'jsou')} ${inEach}, takže se násobí: ${count1} · ${inEach}.`, `There are ${inEach} on every tray, so multiply: ${count1} · ${inEach}.`),
      slip(product + eaten, 'Snědené koláče ubyly, takže se odčítá.', 'The eaten buns are gone, so take them away.'),
      slip(answer - inEach, 'Tady jeden plech chybí.', 'One tray is missing here.'),
      slip(answer + inEach, 'Tady je jeden plech navíc.', 'There is one tray too many here.'),
    ],
    ask: t('Kolik koláčů se upeklo?', 'How many buns were baked?'),
    picture: bars(row(same(count1, inEach), '?')),
    first: `${count1} · ${inEach} = ${product}`,
    second: `${product} − ${eaten}`,
  });
}

// ---------------------------------------------------------------------------------------------
// Tier 3: money, or a number that is not needed
// ---------------------------------------------------------------------------------------------

const GOODS = [
  { thing: NOUNS.candle, low: 7, high: 15 },
  { thing: NOUNS.bun, low: 12, high: 18 },
  { thing: NOUNS.lampion, low: 15, high: 25 },
] as const;

/** Change from a banknote. */
function change(rng: Rng): Problem {
  const child = rng.pick(CHILDREN);
  const { thing, low, high } = rng.pick(GOODS);
  const price = rng.int(low, high);
  const pieces = rng.int(2, 4);
  const cost = pieces * price;
  const money = [50, 100, 200].find((note) => note > cost + 1) as number;
  const answer = money - cost;
  return tell({
    key: `${money}−${pieces}·${price}`,
    story: t(
      `${child.name} má ${money} Kč. Koupí ${count(pieces, thing, 'acc')} po ${price} Kč.`,
      `${child.name} has ${money} crowns. ${capital(he(child))} buys ${countEn(pieces, thing)} for ${price} crowns each.`,
    ),
    prompt: t(`Kolik korun ${toWhom(child)} zbude?`, `How many crowns does ${he(child)} have left?`),
    answer,
    unit: 'Kč',
    slips: [
      middle(cost, 'Tolik stojí nákup.', 'That is what the shopping costs.'),
      slip(money - price, `Tady je zaplacený jen jeden kus, ale kupují se ${pieces}.`, `Only one is paid for here, but ${pieces} are bought.`),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
      slip(money - pieces - price, 'Kusy a cena se násobí, nesčítají.', 'The number of pieces and the price are multiplied, not added.'),
    ],
    ask: t('Kolik korun stojí celý nákup?', 'How many crowns does all the shopping cost?'),
    picture: bars(row([...same(pieces, price, 'b'), asked(answer)], String(money))),
    first: `${pieces} · ${price} = ${cost}`,
    second: `${money} − ${cost}`,
  });
}

/** The money is not enough. */
function missing(rng: Rng): Problem {
  const child = rng.pick(CHILDREN);
  const { thing, low, high } = rng.pick(GOODS);
  const price = rng.int(low, high);
  const pieces = rng.int(3, 5);
  const cost = pieces * price;
  const money = 5 * rng.int(4, Math.floor((cost - 3) / 5));
  const answer = cost - money;
  return tell({
    key: `${pieces}·${price}−${money} chybí`,
    story: t(
      `${child.name} chce ${count(pieces, thing, 'acc')} po ${price} Kč. V kapse má ale jen ${money} Kč.`,
      `${child.name} wants ${countEn(pieces, thing)} for ${price} crowns each. But ${he(child)} has only ${money} crowns.`,
    ),
    prompt: t(`Kolik korun ${toWhom(child)} chybí?`, `How many crowns is ${he(child)} short of?`),
    answer,
    unit: 'Kč',
    slips: [
      middle(cost, 'Tolik by stál celý nákup.', 'That is what all the shopping would cost.'),
      slip(cost + money, 'Peníze v kapse se od ceny odečítají.', 'The money in the pocket is taken off the price.'),
      slip(Math.abs(money - price), 'Tady je zaplacený jen jeden kus.', 'Only one is paid for here.'),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
    ],
    ask: t('Kolik korun by stál celý nákup?', 'How many crowns would all the shopping cost?'),
    picture: bars(row(same(pieces, price, 'b'), '?'), row([piece(money), asked(answer)])),
    first: `${pieces} · ${price} = ${cost}`,
    second: `${cost} − ${money}`,
  });
}

/** Two kinds of goods. */
function shopping(rng: Rng): Problem {
  const child = rng.pick(CHILDREN);
  const candle = rng.int(6, 12);
  const lampion = 5 * rng.int(4, 8);
  const pieces = rng.int(2, 5);
  const cost = pieces * candle;
  const answer = lampion + cost;
  return tell({
    key: `${lampion}+${pieces}·${candle}`,
    story: t(
      `Lampion stojí ${lampion} Kč a svíčka ${candle} Kč. ${child.name} koupí jeden lampion a ${count(pieces, NOUNS.candle, 'acc')}.`,
      `A paper lantern costs ${lampion} crowns and a candle ${candle} crowns. ${child.name} buys one lantern and ${countEn(pieces, NOUNS.candle)}.`,
    ),
    prompt: t(`Kolik korun ${child.name} zaplatí?`, `How many crowns does ${child.name} pay?`),
    answer,
    unit: 'Kč',
    slips: [
      slip(lampion + candle, `Tady je jen jedna svíčka. ${child.name} jich kupuje ${pieces}.`, `There is only one candle here. ${child.name} buys ${pieces}.`),
      middle(cost, 'Tolik stojí jen svíčky.', 'That is the price of the candles only.'),
      slip(pieces * (lampion + candle), `Lampion se kupuje jen jeden, ne ${pieces}.`, `Only one lantern is bought, not ${pieces}.`),
      slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
      slip(answer - candle, 'Tady jedna svíčka chybí.', 'One candle is missing here.'),
    ],
    ask: t(`Kolik korun stojí ${count(pieces, NOUNS.candle)}?`, `How many crowns do ${countEn(pieces, NOUNS.candle)} cost?`),
    picture: bars(row([piece(lampion, 'a'), ...same(pieces, candle, 'b')], '?')),
    first: `${pieces} · ${candle} = ${cost}`,
    second: `${lampion} + ${cost}`,
  });
}

/** The tower has windows as well, but nobody asks about them. */
function towerClimb(rng: Rng): Problem {
  const child = rng.pick(CHILDREN);
  const total = 10 * rng.int(8, 15);
  const a = rng.int(24, 45);
  const b = rng.int(12, 30);
  const windows = rng.int(4, 9);
  const mid = a + b;
  const answer = total - mid;
  if (answer < 5) return towerClimb(rng);
  return tell({
    key: `${total}−${a}−${b} věž`,
    story: t(
      `Věž má ${count(total, NOUNS.step, 'acc')} a ${count(windows, NOUNS.window, 'acc')}. ${child.name} vyjde ${a} schodů, odpočine si a vyjde ještě ${b}.`,
      `The tower has ${countEn(total, NOUNS.step)} and ${countEn(windows, NOUNS.window)}. ${child.name} climbs ${a} steps, has a rest and climbs ${b} more.`,
    ),
    prompt: t('Kolik schodů zbývá až nahoru?', 'How many steps are left to the top?'),
    answer,
    slips: [
      slip(answer - windows, `Okna se do schodů nepočítají. Číslo ${windows} tu nepotřebuješ.`, `Windows do not count as steps. You do not need the number ${windows}.`),
      middle(mid, 'Tolik schodů už má za sebou.', 'That many steps are already done.'),
      slip(total - a, `Tady chybí těch ${b} schodů po odpočinku.`, `The ${b} steps after the rest are missing here.`),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
    ],
    ask: t(`Které číslo se schodů netýká? Zjisti, kolik schodů už má ${child.name} za sebou.`, `Which number is not about steps? Find out how many steps ${child.name} has already done.`),
    picture: bars(row([piece(a, 'b'), piece(b, 'b'), asked(answer)], String(total))),
    first: `${a} + ${b} = ${mid}`,
    second: `${total} − ${mid}`,
  });
}

/** Several nights of hunting; the moths are not asked for. */
function nightsOfHunting(rng: Rng): Problem {
  const bat = rng.pick(BATS);
  const nights = rng.int(3, 5);
  const perNight = 10 * rng.int(2, 6);
  const moths = rng.int(4, 9);
  const given = 5 * rng.int(2, 6);
  const product = nights * perNight;
  const answer = product - given;
  return tell({
    key: `${nights}·${perNight}−${given} noci`,
    story: t(
      `${bat.name} chytí každou noc ${count(perNight, NOUNS.mosquito, 'acc')} a ${count(moths, NOUNS.moth, 'acc')}. Po ${count(nights, NOUNS.night, 'loc')} dá ${given} komárů kamarádům.`,
      `Every night ${bat.name} catches ${countEn(perNight, NOUNS.mosquito)} and ${countEn(moths, NOUNS.moth)}. After ${countEn(nights, NOUNS.night)} ${he(bat)} gives ${given} mosquitoes to friends.`,
    ),
    prompt: t(`Kolik komárů ${toWhom(bat)} zbude?`, `How many mosquitoes does ${he(bat)} have left?`),
    answer,
    slips: [
      middle(product, `Tolik komárů ${bat.name} chytí za všechny noci.`, `That is how many mosquitoes ${bat.name} catches in all the nights.`),
      slip(nights * (perNight + moths) - given, 'Můry se nepočítají, otázka je jen na komáry.', 'Moths do not count, the question is about mosquitoes.'),
      slip(perNight - given > 0 ? perNight - given : perNight + given, `Tady je jen jedna noc. V příběhu ${verb(nights, 'je', 'jsou')} ${nights}.`, `This is just one night. There are ${nights} in the story.`),
      slip(answer - perNight, 'Tady jedna noc chybí.', 'One night is missing here.'),
      slip(answer + perNight, 'Tady je jedna noc navíc.', 'There is one night too many here.'),
    ],
    ask: t(`Můry teď nech být. Kolik komárů je to za ${count(nights, NOUNS.night, 'acc')}?`, `Leave the moths alone. How many mosquitoes is that in ${countEn(nights, NOUNS.night)}?`),
    picture: bars(row(same(nights, perNight), '?')),
    first: `${nights} · ${perNight} = ${product}`,
    second: `${product} − ${given}`,
  });
}

const STORIES: Record<Tier, readonly Story[]> = {
  1: [comeAndGo, huntAndEat, giveAndTake, lightsOut],
  2: [groupsAndMore, bagsAndPocket, rowsOfCaptains, boatsAndBank, trays],
  3: [change, missing, shopping, towerClimb, nightsOfHunting],
};
