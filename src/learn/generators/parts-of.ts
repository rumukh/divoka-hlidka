/** parts.of: a half, a third, a quarter of a number of things; what remains; the whole from a part. */

import { NOUNS, count, fraction, fractionOf, from, many, past, verb, words } from '../czech';
import type { Noun } from '../czech';
import { aFractionEn, countEn, doesEn, fractionEn, fractionOfEn } from '../english';
import type { Generator, Rng, Text, Tier } from '../types';
import { BATS, CHILDREN, GATHERERS, atPost, his, toWhom, twoOf } from './cast';
import { EQUAL_PART, asked, bars, capital, chance, join, piece, pose, row, same, say, slip, t, weighted } from './kit';
import type { Problem, Slip } from './kit';
import { pairFor } from './pairs';

const SKILL = 'parts.of';

export const partOf: Generator = (tier, mechanic, rng, wish) => pose(SKILL, tier, mechanic, rng, problem(tier, rng, atPost(wish)));

function problem(tier: Tier, rng: Rng, post: boolean): Problem {
  if (tier === 1) {
    const parts = rng.pick([2, 2, 3, 4]);
    return onePart(rng, parts, parts === 2 ? rng.int(3, 12) : rng.int(2, 9), post);
  }
  if (tier === 2) {
    const parts = rng.pick([3, 4, 5, 5, 6, 10, 10]);
    const size = parts < 5 ? rng.int(8, parts === 3 ? 20 : 15) : rng.int(3, 9);
    return onePart(rng, parts, size, post);
  }
  return weighted(rng, [
    [remains, 3],
    [moreByPart, 3],
    [wholeFromPart, 3],
    [severalParts, 2],
  ])(rng, post);
}

// ---------------------------------------------------------------------------------------------
// Scenes: a group of things and what a part of them does
// ---------------------------------------------------------------------------------------------

interface Scene {
  id: string;
  /** Largest believable group. */
  max: number;
  /** "Na leknínech sedí 12 žab." */
  whole(n: number): Text;
  /** "Třetina z nich spí."; `filled` parts decide between "bliká" and "blikají". */
  part(name: Text, filled: number): Text;
  /** "Kolik žab spí?" */
  ask: Text;
  claim(n: number): Text;
  /** "Kolik žab nespí?" */
  askRest: Text;
  claimRest(n: number): Text;
}

const of = (name: Text): string => `${capital(name.cs)} z nich`;
const ofEn = (name: Text): string => `${capital(name.en)} of them`;

/** What a part of the group does: Czech singular and plural, English. */
type Doing = [one: string, more: string, en: string];

function group(
  id: string,
  max: number,
  thing: Noun,
  [place, placeEn]: [string, string],
  [does, doPlural, doEn]: Doing,
  [stays, stayPlural, stayEn]: Doing,
): Scene {
  const things = thing.en[1];
  return {
    id,
    max,
    whole: (n) => t(`${place} ${count(n, thing)}.`, `There are ${countEn(n, thing)} ${placeEn}.`),
    part: (name, filled) => t(`${of(name)} ${verb(filled, does, doPlural)}.`, `${ofEn(name)} ${doEn}.`),
    ask: t(`Kolik ${many(thing)} ${does}?`, `How many ${things} ${doEn}?`),
    claim: (n) => t(`${capital(verb(n, does, doPlural))} ${count(n, thing)}.`, `${countEn(n, thing)} ${doesEn(n, doEn)}.`),
    askRest: t(`Kolik ${many(thing)} ${stays}?`, `How many ${things} ${stayEn}?`),
    claimRest: (n) => t(`${capital(verb(n, stays, stayPlural))} ${count(n, thing)}.`, `${countEn(n, thing)} ${doesEn(n, stayEn)}.`),
  };
}

function sharing(rng: Rng, post: boolean): Scene {
  const kids = chance(rng, 0.5);
  const [giver, taker] = twoOf(rng, kids ? CHILDREN : post ? GATHERERS : BATS);
  const thing: Noun = kids ? rng.pick(post ? [NOUNS.apple, NOUNS.marble, NOUNS.stamp] : [NOUNS.strawberry, NOUNS.marble, NOUNS.sticker]) : post ? NOUNS.nut : NOUNS.mosquito;
  return {
    id: `${giver.name}-${taker.name}`,
    max: 100,
    whole: (n) => t(`${giver.name} má ${count(n, thing, 'acc')}.`, `${giver.name} has ${countEn(n, thing)}.`),
    part: (name) => t(`${capital(name.cs)} dá ${taker.dat}.`, `${capital(name.en)} of them ${giver.female ? 'she' : 'he'} gives to ${taker.name}.`),
    ask: t(`Kolik ${many(thing)} dostane ${taker.name}?`, `How many ${thing.en[1]} does ${taker.name} get?`),
    claim: (n) => t(`${taker.name} dostane ${count(n, thing, 'acc')}.`, `${taker.name} gets ${countEn(n, thing)}.`),
    askRest: t(`Kolik ${many(thing)} ${toWhom(giver)} zbude?`, `How many ${thing.en[1]} does ${giver.name} keep?`),
    claimRest: (n) =>
      t(`${capital(giver.dat)} ${verb(n, 'zbude', 'zbudou')} ${count(n, thing)}.`, `${giver.name} keeps ${countEn(n, thing)}.`),
  };
}

const SCENES: readonly Scene[] = [
  group('žáby', 40, NOUNS.frog, ['Na leknínech sedí', 'on the water lilies'], ['spí', 'spí', 'are asleep'], ['nespí', 'nespí', 'are awake']),
  group('půda', 60, NOUNS.bat, ['Na půdě visí', 'hanging in the attic'], ['vyletí na lov', 'vyletí na lov', 'fly out to hunt'], ['zůstane doma', 'zůstanou doma', 'stay at home']),
  group('věž', 60, NOUNS.window, ['Věž má', 'on the tower'], ['svítí', 'svítí', 'are lit'], ['nesvítí', 'nesvítí', 'are dark']),
  group('světlušky', 100, NOUNS.firefly, ['Nad loukou letí', 'over the meadow'], ['bliká', 'blikají', 'are blinking'], ['nebliká', 'neblikají', 'are not blinking']),
  group('náměstí', 60, NOUNS.lampion, ['Na náměstí visí', 'in the square'], ['zhasne', 'zhasnou', 'go out'], ['dál svítí', 'dál svítí', 'keep glowing']),
];

const POST_SCENES: readonly Scene[] = [
  group('sojky', 40, NOUNS.jay, ['Na dubu sedí', 'in the oak'], ['spí', 'spí', 'are asleep'], ['nespí', 'nespí', 'are awake']),
  group('sklep', 60, NOUNS.mouse, ['Ve sklepě bydlí', 'living in the cellar'], ['vyběhne ven', 'vyběhnou ven', 'run outside'], ['zůstane doma', 'zůstanou doma', 'stay at home']),
  group('věž', 60, NOUNS.window, ['Věž má', 'on the tower'], ['svítí', 'svítí', 'are lit'], ['nesvítí', 'nesvítí', 'are dark']),
  group('dopisy', 100, NOUNS.letter, ['V pytli leží', 'in the sack'], ['putuje do hor', 'putují do hor', 'go to the mountains'], ['zůstane ve městě', 'zůstanou ve městě', 'stay in the town']),
  group('náměstí', 60, NOUNS.light, ['Na náměstí svítí', 'in the square'], ['zhasne', 'zhasnou', 'go out'], ['dál svítí', 'dál svítí', 'keep shining']),
];

/** A scene for a group of `n` things. */
function sceneFor(rng: Rng, n: number, post: boolean): Scene {
  if (chance(rng, 0.4)) return sharing(rng, post);
  return rng.pick((post ? POST_SCENES : SCENES).filter(({ max }) => n <= max));
}

const nameAcc = (parts: number): Text => t(fraction(parts, 'acc'), aFractionEn(parts).replace('a half', 'half'));
const nameNom = (parts: number): Text => t(fraction(parts), aFractionEn(parts).replace('a half', 'half'));

/** Sharing scenes need the accusative ("Třetinu dá Vlnce."), the others the nominative. */
const partText = (scene: Scene, parts: number): Text => scene.part(scene.id.includes('-') ? nameAcc(parts) : nameNom(parts), 1);

// ---------------------------------------------------------------------------------------------
// Tiers 1 and 2: one part
// ---------------------------------------------------------------------------------------------

/** Mistakes that turn up with every fraction. */
function usualSlips(whole: number, parts: number, size: number): (Slip | false)[] {
  const name = fraction(parts);
  const half = whole / 2;
  return [
    slip(whole - parts, `Tohle je ${whole} − ${parts}. ${capital(name)} ale znamená dělit ${words(parts, 'ins')}.`, `That is ${whole} − ${parts}. But ${aFractionEn(parts)} means dividing by ${parts}.`),
    parts > 2 && whole % 2 === 0 && slip(half, `Tohle je polovina. ${capital(name)} je menší.`, `That is a half. ${capital(aFractionEn(parts))} is smaller.`),
    slip(parts, `Číslo ${parts} je počet dílů. Kolik je v jednom?`, `${parts} is the number of parts. How many are there in one?`),
    slip(size + 1, `Zkouška: ${parts} · ${size + 1} = ${parts * (size + 1)}. To je moc.`, `Check it: ${parts} · ${size + 1} = ${parts * (size + 1)}. That is too many.`),
    slip(size - 1, `Zkouška: ${parts} · ${size - 1} = ${parts * (size - 1)}. To je málo.`, `Check it: ${parts} · ${size - 1} = ${parts * (size - 1)}. That is too few.`),
    slip(size + 2, `Zkouška: ${parts} · ${size + 2} = ${parts * (size + 2)}. To je moc.`, `Check it: ${parts} · ${size + 2} = ${parts * (size + 2)}. That is too many.`),
  ];
}

const splitStrip = (whole: number, parts: number, size: number, label = '?'): ReturnType<typeof bars> =>
  bars(row(same(parts, size, label === '?' ? 'ask' : 'a', label), String(whole)));

function onePart(rng: Rng, parts: number, size: number, post: boolean): Problem {
  const whole = parts * size;
  const plain = chance(rng, 0.3);
  const scene = sceneFor(rng, whole, post);
  const name = fraction(parts);
  return {
    key: `1/${parts} z ${whole}${plain ? '' : `:${scene.id}`}`,
    ...(plain
      ? {
          prompt: t(`Kolik je ${name} ${from(whole)} ${whole}?`, `What is ${aFractionEn(parts)} of ${whole}?`),
          claim: (n: number) => t(`${capital(name)} ${from(whole)} ${whole} je ${n}.`, `${capital(aFractionEn(parts))} of ${whole} is ${n}.`),
        }
      : { story: join(scene.whole(whole), partText(scene, parts)), prompt: scene.ask, claim: scene.claim }),
    answer: size,
    slips: [
      ...usualSlips(whole, parts, size),
      parts > 2 && !plain && slip(whole - size, `Tolik je zbytek. Otázka je jen na jednu ${fraction(parts, 'acc')}.`, `That is the rest. The question is about one ${fractionEn(parts)} only.`),
    ],
    hints: [
      say(
        `Rozděl pásek ${whole} na ${count(parts, EQUAL_PART, 'acc')}. ${capital(name)} je jeden z nich.`,
        `Split the strip of ${whole} into ${parts} equal parts. ${capital(aFractionEn(parts))} is one of them.`,
        splitStrip(whole, parts, size),
      ),
      say(
        `${capital(name)} znamená dělit ${words(parts, 'ins')}. Kolik je ${whole} : ${parts}?`,
        `${capital(aFractionEn(parts))} means divide by ${parts}. What is ${whole} : ${parts}?`,
      ),
    ],
    solution: say(
      `${capital(name)} ${from(whole)} ${whole}: ${whole} : ${parts} = ${size}.`,
      `${capital(aFractionEn(parts))} of ${whole}: ${whole} : ${parts} = ${size}.`,
      splitStrip(whole, parts, size, String(size)),
    ),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 3
// ---------------------------------------------------------------------------------------------

/** A third goes away. How many stay? */
function remains(rng: Rng, post: boolean): Problem {
  const parts = rng.int(3, 6);
  const size = rng.int(3, parts > 4 ? 8 : 10);
  const whole = parts * size;
  const answer = whole - size;
  const scene = sceneFor(rng, whole, post);
  return {
    key: `zbytek po 1/${parts} z ${whole}:${scene.id}`,
    story: join(scene.whole(whole), partText(scene, parts)),
    prompt: scene.askRest,
    claim: scene.claimRest,
    answer,
    slips: [
      slip(size, `Tolik je ta jedna ${fraction(parts)}. Otázka je na zbytek.`, `That is the one ${fractionEn(parts)}. The question is about the rest.`),
      slip(whole - parts, `Tohle je ${whole} − ${parts}. Nejdřív spočítej, kolik je ${fraction(parts)}.`, `That is ${whole} − ${parts}. First work out ${aFractionEn(parts)}.`),
      slip(answer - size, 'Jeden díl se tu odečetl dvakrát.', 'One part was taken away twice here.'),
      slip(answer + 1, 'Skoro. Přepočítej ještě to odčítání.', 'Almost. Check the subtraction again.'),
      slip(answer - 1, 'Skoro. Přepočítej ještě to odčítání.', 'Almost. Check the subtraction again.'),
    ],
    hints: [
      say(
        `Rozděl pásek na ${count(parts, EQUAL_PART, 'acc')}. Jeden jde pryč. Kolik dílů zbude?`,
        `Split the strip into ${parts} equal parts. One goes away. How many parts are left?`,
        bars(row([...same(parts - 1, size, 'ask', '?'), piece(size, 'muted', '')], String(whole))),
      ),
      say(
        `Jeden díl: ${whole} : ${parts} = ${size}. Kolik je bez něj?`,
        `One part: ${whole} : ${parts} = ${size}. How many are there without it?`,
        bars(row([...same(parts - 1, size), piece(size, 'muted')], String(whole))),
      ),
    ],
    solution: say(
      `${capital(fraction(parts))} je ${whole} : ${parts} = ${size}. Zbytek je ${whole} − ${size} = ${answer}.`,
      `${capital(aFractionEn(parts))} is ${whole} : ${parts} = ${size}. The rest is ${whole} − ${size} = ${answer}.`,
      bars(row([piece(answer), piece(size, 'muted')], String(whole))),
    ),
  };
}

/** "Vlnka jich chytila o třetinu více." */
function moreByPart(rng: Rng, post: boolean): Problem {
  const parts = rng.int(2, 5);
  const size = rng.int(2, parts > 3 ? 8 : 10);
  const known = parts * size;
  const fewer = chance(rng, 0.45);
  const answer = fewer ? known - size : known + size;
  const pair = pairFor(rng, Math.max(known, answer), post);
  const name = fraction(parts, 'acc');
  const relation = {
    text: t(`o ${name} ${fewer ? 'méně' : 'více'}`, parts === 2 ? `half as many${fewer ? '' : ' again'}` : `${aFractionEn(parts)} ${fewer ? 'fewer' : 'more'}`),
    link: 'than' as const,
  };
  const other = fewer ? known + size : known - size;
  return {
    key: `${known} ${fewer ? '−' : '+'}1/${parts}:${pair.id}`,
    story: join(pair.state(0, known), pair.relative(1, relation)),
    prompt: pair.ask(1),
    claim: (n) => pair.state(1, n),
    answer,
    slips: [
      slip(size, `Tolik je jen ta ${fraction(parts)}. Ještě ji ${fewer ? 'odečti' : 'přičti'}.`, `That is only the ${fractionEn(parts)}. Now ${fewer ? 'take it away' : 'add it'}.`),
      slip(fewer ? known - parts : known + parts, `V příběhu je o ${name}, ne o ${parts}.`, `The story says ${relation.text.en}, not ${parts}.`),
      other !== size && slip(other, `Pozor na směr: má to být ${fewer ? 'méně' : 'více'}.`, `Mind the direction: it should be ${fewer ? 'fewer' : 'more'}.`),
      slip(answer + 1, 'Skoro. Přepočítej to ještě jednou.', 'Almost. Count again.'),
      slip(answer - 1, 'Skoro. Přepočítej to ještě jednou.', 'Almost. Count again.'),
    ],
    hints: [
      say(
        `Kolik je ${fraction(parts)} ${from(known)} ${known}? O tolik ${fewer ? 'jich je méně' : 'jich je více'}.`,
        `What is ${aFractionEn(parts)} of ${known}? That is how many ${fewer ? 'fewer' : 'more'} there are.`,
        fewer
          ? bars(row(same(parts, size, 'a', ''), String(known), pair.labels[0]), row([...same(parts - 1, size, 'ask', ''), piece(size, 'muted', '')], undefined, pair.labels[1]))
          : bars(row(same(parts, size, 'a', ''), String(known), pair.labels[0]), row([...same(parts, size, 'a', ''), piece(size, 'ask', '')], '?', pair.labels[1])),
      ),
      say(
        `${capital(fraction(parts))} je ${known} : ${parts} = ${size}. Teď ${known} ${fewer ? '−' : '+'} ${size}.`,
        `${capital(aFractionEn(parts))} is ${known} : ${parts} = ${size}. Now ${known} ${fewer ? '−' : '+'} ${size}.`,
      ),
    ],
    solution: say(
      `${known} : ${parts} = ${size} a ${known} ${fewer ? '−' : '+'} ${size} = ${answer}.`,
      `${known} : ${parts} = ${size} and ${known} ${fewer ? '−' : '+'} ${size} = ${answer}.`,
      fewer
        ? bars(row(same(parts, size), String(known), pair.labels[0]), row([...same(parts - 1, size), piece(size, 'muted', '')], undefined, pair.labels[1]))
        : bars(row(same(parts, size), String(known), pair.labels[0]), row([...same(parts, size), piece(size, 'b')], String(answer), pair.labels[1])),
    ),
  };
}

/** "Tvůj netopýr chytil 6 komárů. To je čtvrtina roje." How big was the swarm? */
function wholeFromPart(rng: Rng, post: boolean): Problem {
  const parts = rng.int(2, 6);
  const size = rng.int(3, parts > 4 ? 8 : 12);
  const whole = parts * size;
  const name = fraction(parts);
  const child = rng.pick(CHILDREN);
  const tower = {
    id: 'věž',
    story: t(`Na věži svítí ${count(size, NOUNS.window)}. To je ${name} všech oken.`, `${countEn(size, NOUNS.window)} of the tower are lit. That is ${aFractionEn(parts)} of all its windows.`),
    ask: t('Kolik oken má věž?', 'How many windows does the tower have?'),
    claim: (n: number) => t(`Věž má ${count(n, NOUNS.window, 'acc')}.`, `The tower has ${countEn(n, NOUNS.window)}.`),
  };
  const scene = rng.pick(post ? [
    {
      id: 'pytel',
      story: t(`Tvoje poletuška roznesla ${count(size, NOUNS.letter, 'acc')}. To je ${name} celého pytle.`, `Your flying squirrel delivered ${countEn(size, NOUNS.letter)}. That is ${aFractionEn(parts)} of the whole sack.`),
      ask: t('Kolik dopisů bylo v celém pytli?', 'How many letters were in the whole sack?'),
      claim: (n: number) => t(`V celém pytli ${past(n, NOUNS.letter, 'byl')} ${count(n, NOUNS.letter)}.`, `There ${doesEn(n, 'were')} ${countEn(n, NOUNS.letter)} in the whole sack.`),
    },
    {
      id: 'sklep',
      story: t(`Ve sklepě už spí ${count(size, NOUNS.mouse)}. To je ${name} všech, co tam bydlí.`, `${countEn(size, NOUNS.mouse)} are already asleep in the cellar. That is ${aFractionEn(parts)} of all that live there.`),
      ask: t('Kolik myšek bydlí ve sklepě?', 'How many mice live in the cellar?'),
      claim: (n: number) => t(`Ve sklepě bydlí ${count(n, NOUNS.mouse)}.`, `${countEn(n, NOUNS.mouse)} ${doesEn(n, 'live')} in the cellar.`),
    },
    tower,
    {
      id: `album ${child.name}`,
      story: t(`${child.name} nalepí do alba ${count(size, NOUNS.stamp, 'acc')}. To je ${name} ${child.female ? 'její' : 'jeho'} sbírky.`, `${child.name} sticks ${countEn(size, NOUNS.stamp)} into an album. That is ${aFractionEn(parts)} of ${his(child)} collection.`),
      ask: t('Kolik známek má celá sbírka?', 'How many stamps are in the whole collection?'),
      claim: (n: number) => t(`Celá sbírka má ${count(n, NOUNS.stamp, 'acc')}.`, `There ${doesEn(n, 'are')} ${countEn(n, NOUNS.stamp)} in the whole collection.`),
    },
  ] : [
    {
      id: 'roj',
      story: t(`Tvůj netopýr chytil ${count(size, NOUNS.mosquito, 'acc')}. To je ${name} celého roje.`, `Your bat caught ${countEn(size, NOUNS.mosquito)}. That is ${aFractionEn(parts)} of the whole swarm.`),
      ask: t('Kolik komárů měl celý roj?', 'How many mosquitoes were in the whole swarm?'),
      claim: (n: number) => t(`Celý roj měl ${count(n, NOUNS.mosquito, 'acc')}.`, `There ${doesEn(n, 'were')} ${countEn(n, NOUNS.mosquito)} in the whole swarm.`),
    },
    {
      id: 'půda',
      story: t(`Na půdě už spí ${count(size, NOUNS.bat)}. To je ${name} všech, co tam bydlí.`, `${countEn(size, NOUNS.bat)} are already asleep in the attic. That is ${aFractionEn(parts)} of all that live there.`),
      ask: t('Kolik netopýrů bydlí na půdě?', 'How many bats live in the attic?'),
      claim: (n: number) => t(`Na půdě bydlí ${count(n, NOUNS.bat)}.`, `${countEn(n, NOUNS.bat)} ${doesEn(n, 'live')} in the attic.`),
    },
    tower,
    {
      id: child.name,
      story: t(`${child.name} dá do vázy ${count(size, NOUNS.tulip, 'acc')}. To je ${name} ${child.female ? 'její' : 'jeho'} kytice.`, `${child.name} puts ${countEn(size, NOUNS.tulip)} in a vase. That is ${aFractionEn(parts)} of ${his(child)} bunch.`),
      ask: t('Kolik tulipánů má celá kytice?', 'How many tulips are in the whole bunch?'),
      claim: (n: number) => t(`Celá kytice má ${count(n, NOUNS.tulip, 'acc')}.`, `There ${doesEn(n, 'are')} ${countEn(n, NOUNS.tulip)} in the whole bunch.`),
    },
  ]);
  return {
    key: `${size} je 1/${parts}:${scene.id}`,
    story: scene.story,
    prompt: scene.ask,
    claim: scene.claim,
    answer: whole,
    slips: [
      size % parts === 0
        ? slip(size / parts, `Tohle je ${name} ${from(size)} ${size}. Číslo ${size} už ale samo je ta ${name}.`, `That is ${aFractionEn(parts)} of ${size}. But ${size} already is the ${fractionEn(parts)}.`)
        : slip(size + parts, `Tohle je ${size} + ${parts}. Celek ale tvoří ${count(parts, EQUAL_PART)}.`, `That is ${size} + ${parts}. But the whole is ${parts} equal parts.`),
      slip(whole - size, `Tolik je zbytek bez té jedné ${fraction(parts, 'gen')}.`, `That is the rest without the one ${fractionEn(parts)}.`),
      slip(whole + size, `Tolik ${verb(parts + 1, 'je', 'jsou')} ${count(parts + 1, NOUNS.part)}. Celek má ale jen ${parts}.`, `That is ${parts + 1} parts. But the whole has only ${parts}.`),
      slip(size + parts, `Tohle je ${size} + ${parts}. Celek ale tvoří ${count(parts, EQUAL_PART)}.`, `That is ${size} + ${parts}. But the whole is ${parts} equal parts.`),
      slip(whole + 1, 'Skoro. Přepočítej to ještě jednou.', 'Almost. Count again.'),
      slip(whole - 1, 'Skoro. Přepočítej to ještě jednou.', 'Almost. Count again.'),
    ],
    hints: [
      say(
        `Znáš jen jeden díl: ${size}. Kolik takových dílů má celek, když je to ${name}?`,
        `You know just one part: ${size}. How many such parts are in the whole when this is ${aFractionEn(parts)}?`,
        bars(row([piece(size, 'b'), ...same(parts - 1, size, 'ask', '?')], '?')),
      ),
      say(`Celek ${verb(parts, 'je', 'jsou')} ${count(parts, NOUNS.part)} po ${size}. Kolik je ${parts} · ${size}?`, `The whole is ${parts} parts of ${size}. What is ${parts} · ${size}?`),
    ],
    solution: say(
      `Celek má ${count(parts, EQUAL_PART, 'acc')}: ${parts} · ${size} = ${whole}.`,
      `The whole has ${parts} equal parts: ${parts} · ${size} = ${whole}.`,
      bars(row(same(parts, size), String(whole))),
    ),
  };
}

/** "Dvě třetiny z nich spí." */
function severalParts(rng: Rng, post: boolean): Problem {
  const [filled, parts] = rng.pick([[2, 3], [3, 4], [2, 5], [3, 5], [4, 5]] as const);
  const size = rng.int(2, parts === 5 ? 8 : 10);
  const whole = parts * size;
  const answer = filled * size;
  const scene = rng.pick((post ? POST_SCENES : SCENES).filter(({ max }) => whole <= max));
  const name = t(fractionOf(filled, parts), fractionOfEn(filled, parts));
  return {
    key: `${filled}/${parts} z ${whole}:${scene.id}`,
    story: join(scene.whole(whole), scene.part(name, filled)),
    prompt: scene.ask,
    claim: scene.claim,
    answer,
    slips: [
      slip(size, `Tohle je jen jedna ${fraction(parts)}. V příběhu jsou ${fractionOf(filled, parts)}.`, `That is only one ${fractionEn(parts)}. The story says ${fractionOfEn(filled, parts)}.`),
      slip(whole - answer, 'Tolik je zbytek. Otázka je na tu druhou skupinu.', 'That is the rest. The question is about the other group.'),
      whole % filled === 0 && slip(whole / filled, `Dělí se počtem všech dílů, tedy ${words(parts, 'ins')}.`, `You divide by the number of all the parts, that is by ${parts}.`),
      filled + 1 === parts
        ? slip(whole, 'To je celá skupina, ne jen její část.', 'That is the whole group, not just a part of it.')
        : slip(answer + size, `Tolik ${verb(filled + 1, 'je', 'jsou')} ${fractionOf(filled + 1, parts)}.`, `That is ${fractionOfEn(filled + 1, parts)}.`),
      slip(answer + 1, 'Skoro. Přepočítej to ještě jednou.', 'Almost. Count again.'),
      slip(answer - 1, 'Skoro. Přepočítej to ještě jednou.', 'Almost. Count again.'),
    ],
    hints: [
      say(
        `Nejdřív zjisti, kolik je jedna ${fraction(parts)} ${from(whole)} ${whole}.`,
        `First find out what one ${fractionEn(parts)} of ${whole} is.`,
        bars(row([...same(filled, size, 'ask', '?'), ...same(parts - filled, size, 'muted', '')], String(whole))),
      ),
      say(
        `Jedna ${fraction(parts)} je ${whole} : ${parts} = ${size}. Kolik ${verb(filled, 'je', 'jsou')} ${fractionOf(filled, parts)}?`,
        `One ${fractionEn(parts)} is ${whole} : ${parts} = ${size}. How many are ${fractionOfEn(filled, parts)}?`,
        bars(row([...same(filled, size), ...same(parts - filled, size, 'muted', '')], String(whole))),
      ),
    ],
    solution: say(
      `${whole} : ${parts} = ${size} a ${filled} · ${size} = ${answer}.`,
      `${whole} : ${parts} = ${size} and ${filled} · ${size} = ${answer}.`,
      bars(row([asked(answer, String(answer)), piece(whole - answer, 'muted')], String(whole))),
    ),
  };
}
