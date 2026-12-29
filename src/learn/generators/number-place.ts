/** number.place: what a digit is worth, numbers in words, numbers put together from their parts or from cards. */

import { count, num, verb, words } from '../czech';
import type { Noun } from '../czech';
import { numberEn } from '../english';
import type { BlocksFigure, CardsFigure, Explanation, Generator, HuntTask, Rng, Tier } from '../types';
import { PLACES, digitsOf, emptyTable, expanded, like, named, partsOf, placeName, table } from './digits';
import { capital, chance, expr, hunt, line, pose, range, say, slip, t, weighted } from './kit';
import type { Problem, Slip } from './kit';

const SKILL = 'number.place';

/** Up to here the numbers of a tier go. A wrong letterbox may carry one digit more: "3 007" for "tři sta sedm". */
const HIGHEST: Record<Tier, number> = { 1: 1000, 2: 10_000, 3: 1_000_000 };

export const place: Generator = (tier, mechanic, rng) =>
  mechanic === 'hunt'
    ? swarm(tier, rng)
    : pose(SKILL, tier, mechanic, rng, { max: HIGHEST[tier] * (mechanic === 'pick' && tier < 3 ? 10 : 1), ...problem(tier, rng) });

const problem = (tier: Tier, rng: Rng): Problem =>
  tier === 1
    ? weighted(rng, [[heard, 4], [laidOut, 2], [gapInWords, 2], [sum, 2], [counted, 2]])(rng, 1)
    : tier === 2
      ? weighted(rng, [[heard, 3], [worth, 3], [products, 2], [gapInSum, 2], [oneStep, 3]])(rng, 2)
      : weighted(rng, [[heard, 4], [fromCards, 4], [worth, 2], [digitAt, 2], [counted, 2], [oneStep, 1]])(rng, 3);

/** Numbers in which zeros are in the way, and a few without any. */
const PATTERNS: Record<Tier, readonly string[]> = {
  1: ['x0x', 'x0x', 'x0x', 'xx0', 'xx0', 'xxx'],
  2: ['x0x0', 'x0x0', 'xx0x', 'xx0x', 'x00x', 'x0xx', 'x0xx', 'xxx0', 'xx00', 'xxxx'],
  3: ['xx0x0', 'xx00x', 'x0xx0', 'x00x0', 'xx0xx', 'x0x0x0', 'xxx0xx', 'x0xx00', 'xx0x00', 'xxx00x', 'x0x00x', 'xxx0x0'],
};
const numberFor = (rng: Rng, tier: Tier): number => {
  for (;;) {
    const n = like(rng, rng.pick(PATTERNS[tier]));
    // "Tisíc pět set" has no number in front of its thousand to hold on to.
    if (tier === 1 || String(n)[0] !== '1' || n >= 10_000) return n;
  }
};

/** What becomes of a number when a zero gets lost, moves or is written twice. Each one is read back to the child. */
function misread(n: number): Slip[] {
  const text = String(n);
  const back = (digits: string, cs: string, en: string): Slip => {
    const value = Number(digits);
    return slip(value, `${cs} Tohle se čte „${words(value)}“.`, `${en} This is “${numberEn(value)}”.`);
  };
  const turned = (i: number): string => text.slice(0, i) + text[i + 1] + text[i] + text.slice(i + 2);
  const zeros = range(1, text.length - 1).filter((i) => text[i] === '0');
  const inside = zeros.filter((i) => /[1-9]/.test(text.slice(i)));
  return [
    ...inside.filter((i) => text[i + 1] !== '0').map((i) => back(turned(i), 'Nula a číslice si prohodily místo.', 'The zero and a digit have changed places.')),
    ...zeros.slice(0, 1).map((i) => back(text.slice(0, i) + text.slice(i + 1), 'Jedna nula tu chybí.', 'One zero is missing here.')),
    ...zeros.filter((i) => i > 1 && text[i - 1] !== '0').map((i) => back(turned(i - 1), 'Nula a číslice si prohodily místo.', 'The zero and a digit have changed places.')),
    ...inside.slice(0, 1).map((i) => back(`${text.slice(0, i)}0${text.slice(i)}`, 'Jedna nula je tu navíc.', 'There is one zero too many.')),
    ...range(1, text.length - 2).reverse().filter((i) => text[i] !== '0' && text[i + 1] !== '0').map((i) => back(turned(i), 'Dvě číslice si prohodily místo.', 'Two digits have changed places.')),
    ...range(0, 0).filter(() => text[1] !== '0').map((i) => back(turned(i), 'První dvě číslice si prohodily místo.', 'The first two digits have changed places.')),
  ];
}

/** Which places are empty, and what belongs there. */
function zeroHint(n: number): readonly [string, string] {
  const missing = digitsOf(n).flatMap((digit, at) => (digit === 0 ? [at] : []));
  if (missing.length === 0) return ['Žádné místo není prázdné.', 'No place is empty.'];
  if (missing.length > 1) return ['Na každé prázdné místo patří nula.', 'A zero belongs in every empty place.'];
  const { cs, en } = placeName(missing[0] as number);
  return [`Na místě ${cs} nic není, a proto tam patří nula.`, `There is nothing in the place of the ${en}, so a zero belongs there.`];
}

// ---------------------------------------------------------------------------------------------
// Numbers in words
// ---------------------------------------------------------------------------------------------

function heard(rng: Rng, tier: Tier): Problem {
  const n = numberFor(rng, tier);
  const [thousands, rest] = [Math.floor(n / 1000), n % 1000];
  const parts = named(n);
  return {
    key: `slovy ${n}`,
    prompt: t(`Jak se číslicemi píše „${words(n)}“?`, `How do you write “${numberEn(n)}” in digits?`),
    claim: (value) => t(`Číslo „${words(n)}“ se píše ${num(value)}.`, `The number “${numberEn(n)}” is written ${num(value)}.`),
    answer: n,
    slips: misread(n),
    hints:
      thousands === 0
        ? [
            say('Rozděl si to: kolik slyšíš stovek, kolik desítek a kolik jednotek?', 'Take it apart: how many hundreds, tens and ones do you hear?', emptyTable(3)),
            say(`Slyšíš ${parts.cs}. ${zeroHint(n)[0]}`, `You hear ${parts.en}. ${zeroHint(n)[1]}`),
          ]
        : [
            say('Rozděl si to u tisíců. Kolik jich je a co přijde za nimi?', 'Take it apart at the thousands. How many are there, and what comes after them?', emptyTable(String(n).length)),
            rest >= 100
              ? say(`Tisíců je ${num(thousands)}, za nimi zbývá ještě ${rest}. Zapiš to vedle sebe.`, `There are ${num(thousands)} thousands, and ${rest} is left after them. Write them side by side.`)
              : say(`Tisíců je ${num(thousands)}, za nimi zbývá ${rest}. Za tisíci jsou ale vždycky tři místa.`, `There are ${num(thousands)} thousands, and ${rest} is left. But there are always three places after the thousands.`),
          ],
    solution: say(`${expanded(n)} = ${num(n)}.`, `${expanded(n)} = ${num(n)}.`, table([n])),
  };
}

// ---------------------------------------------------------------------------------------------
// Put together
// ---------------------------------------------------------------------------------------------

/** Squares, strips and little squares to count. */
function laidOut(rng: Rng): Problem {
  let n = like(rng, rng.pick(['x0x', 'xx0', 'xxx', 'xxx']));
  while (n > 699) n -= 500;
  const [ones, tens, hundreds] = digitsOf(n) as [number, number, number];
  const figure: BlocksFigure = { kind: 'blocks', hundreds, tens, ones };
  const swapped = 100 * hundreds + 10 * ones + tens;
  return {
    key: `obrázek ${n}`,
    story: t('Velký čtverec je stovka, proužek desítka a malý čtvereček jednotka.', 'A large square is a hundred, a strip is a ten and a little square is a one.'),
    prompt: t('Které číslo je na obrázku?', 'Which number is in the picture?'),
    figure,
    claim: (value) => t(`Na obrázku je číslo ${num(value)}.`, `The number in the picture is ${num(value)}.`),
    answer: n,
    near: [10, -10, 1, -1, 100],
    slips: [
      slip(swapped, 'Tady se spletly proužky a čtverečky. Proužek je desítka.', 'Strips and little squares were mixed up here. A strip is a ten.'),
      n % 100 < 10 && slip(10 * hundreds + ones, 'Není tu žádný proužek. Na místo desítek proto patří nula.', 'There is no strip. So a zero belongs in the place of the tens.'),
      ones === 0 && slip(10 * hundreds + tens, 'Není tu žádný malý čtvereček. Na místo jednotek proto patří nula.', 'There is no little square. So a zero belongs in the place of the ones.'),
      slip(hundreds + tens + ones, 'Tohle je počet všech kousků. Každý má ale jinou hodnotu.', 'This is how many pieces there are. But they are not worth the same.'),
      hundreds > 1 && slip(n - 100, 'Jedna stovka se ztratila. Přepočítej velké čtverce.', 'One hundred got lost. Count the large squares again.'),
      slip(n + 100, 'Jedna stovka je tu navíc. Přepočítej velké čtverce.', 'There is one hundred too many. Count the large squares again.'),
    ],
    hints: [
      say('Spočítej zvlášť velké čtverce, zvlášť proužky a zvlášť čtverečky.', 'Count the large squares, the strips and the little squares one after another.'),
      say(`Na obrázku vidíš ${named(n).cs}. Zapiš je na správná místa.`, `You can see ${named(n).en}. Write them in the right places.`, emptyTable(3)),
    ],
    solution: say(`${expanded(n)} = ${n}.`, `${expanded(n)} = ${n}.`, table([n])),
  };
}

/** "Číslo 407 má 4 stovky, žádnou desítku a □ jednotek." */
function gapInWords(rng: Rng): Problem {
  const n = like(rng, rng.pick(['xxx', 'xxx', 'x0x']));
  const digits = digitsOf(n);
  const at = rng.pick(range(0, 2).filter((i) => digits[i] !== 0));
  const answer = digits[at] as number;
  const thing = PLACES[at] as Noun;
  const tell = (gap: string, gapEn: string): readonly [string, string] => {
    const parts = [2, 1, 0].map((i): readonly [string, string] => {
      const [digit, noun] = [digits[i] as number, PLACES[i] as Noun];
      if (i === at) return [gap, gapEn];
      return digit === 0 ? [`žádnou ${noun.acc[0]}`, `no ${noun.en[1]}`] : [count(digit, noun, 'acc'), `${digit} ${noun.en[digit === 1 ? 0 : 1]}`];
    }) as [readonly [string, string], readonly [string, string], readonly [string, string]];
    const [a, b, c] = parts;
    return [`Číslo ${n} má ${a[0]}, ${b[0]} a ${c[0]}.`, `The number ${n} has ${a[1]}, ${b[1]} and ${c[1]}.`];
  };
  const [question, questionEn] = tell(`□ ${thing.nom[2]}`, `□ ${thing.en[1]}`);
  const upTo = Math.floor(n / 10 ** at);
  const others = [2, 1, 0].filter((i) => i !== at && digits[i] !== 0);
  const strange = rng.shuffle(range(1, 9).filter((digit) => !digits.includes(digit))).slice(0, 3);
  return {
    key: `okénko ${n}/${at}`,
    prompt: t(`Co patří do okénka? ${question}`, `What belongs in the box? ${questionEn}`),
    claim: (value) => t(...tell(count(value, thing, 'acc'), `${value} ${thing.en[value === 1 ? 0 : 1]}`)),
    answer,
    max: 99,
    near: [],
    slips: [
      ...others.map((i) => slip(digits[i] as number, `Číslice ${digits[i]} stojí na místě ${placeName(i).cs}, ne ${placeName(at).cs}.`, `The digit ${digits[i]} stands in the place of the ${placeName(i).en}, not of the ${placeName(at).en}.`)),
      at === 1 && slip(upTo, `Celých desítek je v čísle sice ${upTo}, ale stovky už jsou řečené zvlášť.`, `There are ${upTo} whole tens in the number, but the hundreds have been named already.`),
      ...strange.map((digit) => slip(digit, `Číslice ${digit} v čísle ${n} vůbec není. Podívej se na něj ještě jednou.`, `There is no digit ${digit} in ${n}. Look at it once more.`)),
    ],
    hints: [
      say(`Místa se jmenují odzadu: jednotky, desítky, stovky. Najdi místo ${placeName(at).cs}.`, `The places are named from the end: ones, tens, hundreds. Find the place of the ${placeName(at).en}.`),
      say(`Zapiš číslo do tabulky. Která číslice stojí na místě ${placeName(at).cs}?`, `Write the number in the table. Which digit is in the place of the ${placeName(at).en}?`, table([n])),
    ],
    solution: say(`Na místě ${placeName(at).cs} stojí číslice ${answer}.`, `The digit in the place of the ${placeName(at).en} is ${answer}.`, table([n], at)),
  };
}

/** 400 + 30 + 7, also in another order. */
function sum(rng: Rng, tier: Tier): Problem {
  const n = numberFor(rng, tier);
  const parts = chance(rng, 0.35) ? rng.shuffle(partsOf(n)) : partsOf(n);
  const text = parts.map(num).join(' + ');
  return {
    key: `součet ${text}`,
    prompt: t(`Kolik je ${text}?`, `What is ${text}?`),
    claim: (value) => t(`${text} = ${num(value)}`, `${text} = ${num(value)}`),
    answer: n,
    slips: misread(n),
    hints: [
      say('Kolik je to stovek, kolik desítek a kolik jednotek? Každá číslice má své místo.', 'How many hundreds, tens and ones is that? Every digit has a place of its own.', emptyTable(String(n).length)),
      say(`Máš ${named(n).cs}. ${zeroHint(n)[0]}`, `You have ${named(n).en}. ${zeroHint(n)[1]}`),
    ],
    solution: say(`${expanded(n)} = ${num(n)}.`, `${expanded(n)} = ${num(n)}.`, table([n])),
  };
}

/** "Které číslo má 4 desetitisíce, 7 stovek a 2 jednotky?" */
function counted(rng: Rng, tier: Tier): Problem {
  const n = tier === 1 ? like(rng, rng.pick(['x0x', 'x0x', 'xx0', 'xxx'])) : like(rng, rng.pick(['x0x0x', 'xx00x', 'x0x00', 'x00xx', 'x0x0x0', 'x00x0x', 'xx0x00']));
  const places = digitsOf(n).flatMap((digit, at) => (digit > 0 ? [at] : [])).reverse();
  const order = chance(rng, 0.35) ? rng.shuffle(places) : places;
  const { cs, en } = named(n, order);
  return {
    key: `má ${cs}`,
    prompt: t(`Které číslo má ${cs}?`, `Which number has ${en}?`),
    claim: (value) => t(`Číslo, které má ${cs}, je ${num(value)}.`, `The number that has ${en} is ${num(value)}.`),
    answer: n,
    slips: misread(n),
    hints: [
      say('Zapiš si to do tabulky. Která místa zůstanou prázdná?', 'Write it into the table. Which places stay empty?', emptyTable(String(n).length)),
      say(`Jsou to čísla ${order.map((at) => num((digitsOf(n)[at] as number) * 10 ** at)).join(', ')}. ${zeroHint(n)[0]}`, `The parts are ${order.map((at) => num((digitsOf(n)[at] as number) * 10 ** at)).join(', ')}. ${zeroHint(n)[1]}`),
    ],
    solution: say(`${expanded(n)} = ${num(n)}.`, `${expanded(n)} = ${num(n)}.`, table([n])),
  };
}

/** 5 · 1 000 + 2 · 10 + 6 */
function products(rng: Rng, tier: Tier): Problem {
  const n = numberFor(rng, tier);
  const digits = digitsOf(n);
  const places = range(0, digits.length - 1).reverse().filter((at) => digits[at] !== 0);
  const text = places.map((at) => (at === 0 ? String(digits[0]) : `${digits[at]} · ${num(10 ** at)}`)).join(' + ');
  const first = `${digits[places[0] as number]} · ${num(10 ** (places[0] as number))}`;
  return {
    key: `rozklad ${n}`,
    prompt: t(`Kolik je ${text}?`, `What is ${text}?`),
    claim: (value) => t(`${text} = ${num(value)}`, `${text} = ${num(value)}`),
    answer: n,
    slips: misread(n),
    hints: [
      say(`Krát má přednost. Kolik je ${first}?`, `Times goes first. What is ${first}?`, expr(line(text, first))),
      say(`Je to ${expanded(n)}. ${zeroHint(n)[0]}`, `It is ${expanded(n)}. ${zeroHint(n)[1]}`, emptyTable(digits.length)),
    ],
    solution: say(`${expanded(n)} = ${num(n)}.`, `${expanded(n)} = ${num(n)}.`, table([n])),
  };
}

// ---------------------------------------------------------------------------------------------
// What a digit is worth
// ---------------------------------------------------------------------------------------------

/** A digit on a wrong place: ten times as much or a tenth. */
function wrongPlaces(digit: number, at: number, length: number): Slip[] {
  const place = (i: number): Slip => slip(digit * 10 ** i, `Tolik by to bylo na místě ${placeName(i).cs}.`, `It would be that much in the place of the ${placeName(i).en}.`);
  return [
    ...(at > 0 ? [slip(digit, 'To je jen číslice sama. Záleží i na tom, kde stojí.', 'That is only the digit itself. It matters where it stands.')] : []),
    ...[at - 1, at + 1, at - 2, at + 2].filter((i) => i > 0 && i < Math.max(length, at + 2) && i < 6).map(place),
  ];
}

function worth(rng: Rng, tier: Tier): Problem {
  const n = tier === 2 ? like(rng, rng.pick(['xxxx', 'xxxx', 'xx0x', 'x0xx'])) : like(rng, rng.pick(['xxxxx', 'xxxxxx', 'xx0xxx', 'xxx0x']));
  const digits = digitsOf(n);
  const at = rng.pick(range(tier === 2 ? 1 : 2, digits.length - 1).filter((i) => digits[i] !== 0));
  const digit = digits[at] as number;
  const answer = digit * 10 ** at;
  const { cs, en } = placeName(at);
  return {
    key: `hodnota ${digit} v ${n}`,
    prompt: t(`Jakou hodnotu má číslice ${digit} v čísle ${num(n)}?`, `What is the digit ${digit} worth in the number ${num(n)}?`),
    claim: (value) => t(`Číslice ${digit} má v čísle ${num(n)} hodnotu ${num(value)}.`, `The digit ${digit} is worth ${num(value)} in the number ${num(n)}.`),
    answer,
    near: [],
    slips: wrongPlaces(digit, at, digits.length),
    hints: [
      say(`Najdi v tabulce číslici ${digit}. Jak se jmenuje její místo?`, `Find the digit ${digit} in the table. What is its place called?`, table([n])),
      say(`Číslice ${digit} stojí na místě ${cs}. Kolik nul má tedy za sebou?`, `The digit ${digit} is in the place of the ${en}. So how many zeros come after it?`),
    ],
    solution: say(`${capital(count(digit, PLACES[at] as Noun))} ${verb(digit, 'je', 'jsou')} ${num(answer)}.`, `${digit} ${(PLACES[at] as Noun).en[digit === 1 ? 0 : 1]} ${digit === 1 ? 'is' : 'are'} ${num(answer)}.`, table([n], at)),
  };
}

function digitAt(rng: Rng): Problem {
  const n = like(rng, rng.pick(['xxxxx', 'xxxxxx', 'xxxxxx']));
  const digits = digitsOf(n);
  const at = rng.int(2, digits.length - 1);
  const answer = digits[at] as number;
  const { cs, en } = placeName(at);
  return {
    key: `číslice ${at} v ${n}`,
    prompt: t(`Která číslice je v čísle ${num(n)} na místě ${cs}?`, `Which digit of ${num(n)} is in the place of the ${en}?`),
    claim: (value) => t(`V čísle ${num(n)} je na místě ${cs} číslice ${value}.`, `In the number ${num(n)} the digit in the place of the ${en} is ${value}.`),
    answer,
    max: 9,
    slips: [at + 1, at - 1, digits.length - 1 - at, at - 2]
      .filter((i) => i >= 0 && i < digits.length && i !== at)
      .map((i) => slip(digits[i] as number, `Číslice ${digits[i]} stojí na místě ${placeName(i).cs}.`, `The digit ${digits[i]} is in the place of the ${placeName(i).en}.`)),
    hints: [
      say('Místa se jmenují odzadu: jednotky, desítky, stovky, tisíce…', 'The places are named from the end: ones, tens, hundreds, thousands…'),
      say(`Zapiš číslo do tabulky a najdi místo ${cs}.`, `Write the number in the table and find the place of the ${en}.`, table([n])),
    ],
    solution: say(`Na místě ${cs} stojí číslice ${answer}.`, `The digit in the place of the ${en} is ${answer}.`, table([n], at)),
  };
}

/** 3 482 = 3 000 + □ + 80 + 2 */
function gapInSum(rng: Rng): Problem {
  const n = like(rng, rng.pick(['xxxx', 'xxxx', 'xx0x', 'xxx0', 'x0xx']));
  const digits = digitsOf(n);
  const at = rng.pick(range(1, 3).filter((i) => digits[i] !== 0));
  const digit = digits[at] as number;
  const answer = digit * 10 ** at;
  const write = (gap: string): string => `${num(n)} = ${partsOf(n).map((part) => (part === answer ? gap : num(part))).join(' + ')}`;
  return {
    key: `doplň ${write('□')}`,
    prompt: t(`Které číslo patří do okénka? ${write('□')}`, `Which number belongs in the box? ${write('□')}`),
    claim: (value) => t(write(num(value)), write(num(value))),
    answer,
    near: [],
    slips: wrongPlaces(digit, at, 4),
    hints: [
      say('Číslo je rozložené podle míst. Porovnej součet s tabulkou, číslici po číslici.', 'The number has been taken apart by its places. Compare the sum with the table, digit by digit.', table([n])),
      say(`Jde o ${PLACES[at]?.acc[1]}. Kolik ${verb(digit, 'je', 'jsou')} ${count(digit, PLACES[at] as Noun)}?`, `It is about the ${placeName(at).en}. How much ${digit === 1 ? 'is' : 'are'} ${digit} ${(PLACES[at] as Noun).en[digit === 1 ? 0 : 1]}?`),
    ],
    solution: say(`${write(num(answer))}.`, `${write(num(answer))}.`, table([n], at)),
  };
}

// ---------------------------------------------------------------------------------------------
// Ten, a hundred, a thousand more
// ---------------------------------------------------------------------------------------------

/** "O 100 větší než 2 950": the nine hundreds become ten. */
function oneStep(rng: Rng, tier: Tier): Problem {
  const at = tier === 2 ? rng.pick([1, 2, 2, 3]) : rng.pick([3, 4, 4]);
  const step = 10 ** at;
  const more = chance(rng, 0.6);
  // In two tasks out of three the place is full or empty, so that the next one changes as well.
  const across = at < (tier === 2 ? 3 : 5) && chance(rng, 0.67);
  const digits = digitsOf(like(rng, tier === 2 ? 'xxxx' : 'xxxxxx'));
  digits[at] = across ? (more ? 9 : 0) : rng.int(2, 7);
  if (across && digits[at + 1] === 9) digits[at + 1] = 4;
  if (chance(rng, 0.5)) digits[0] = 0;
  const base = digits.reduce((all, digit, i) => all + digit * 10 ** i, 0);
  const answer = more ? base + step : base - step;
  const [bigger, biggerEn] = more ? ['větší', 'greater'] : ['menší', 'smaller'];
  const { cs: name, en: nameEn } = placeName(at);
  const next = PLACES[at + 1] as Noun;
  const [one, that] = next.gender === 'f' ? ['jedna', 'Ta'] : ['jeden', 'Ten'];
  return {
    key: `${base} ${more ? '+' : '−'} ${step}`,
    prompt: t(`Které číslo je o ${num(step)} ${bigger} než ${num(base)}?`, `Which number is ${num(step)} ${biggerEn} than ${num(base)}?`),
    claim: (value) => t(`Číslo ${num(value)} je o ${num(step)} ${bigger} než ${num(base)}.`, `The number ${num(value)} is ${num(step)} ${biggerEn} than ${num(base)}.`),
    answer,
    near: [],
    slips: [
      across && (more
        ? slip(answer - 10 * step, `Deset ${name} je ${one} ${next.nom[0]}. ${that} tu chybí.`, `Ten ${nameEn} make one ${next.en[0]}. It is missing here.`)
        : slip(answer + 10 * step, `${capital(one)} ${next.nom[0]} se ${next.gender === 'f' ? 'rozměnila' : 'rozměnil'} na deset ${name}. ${that} má ubýt.`, `One ${next.en[0]} was changed into ten ${nameEn}. It has to go away.`)),
      slip(more ? base + step / 10 : base - step / 10, `Tohle je jen o ${num(step / 10)} ${bigger}.`, `This is only ${num(step / 10)} ${biggerEn}.`),
      base > 10 * step && slip(more ? base + 10 * step : base - 10 * step, `Tohle je o ${num(10 * step)} ${bigger}.`, `This is ${num(10 * step)} ${biggerEn}.`),
      slip(more ? base - step : base + step, `Tohle je o ${num(step)} ${more ? 'menší' : 'větší'}. Hledáš číslo ${bigger}.`, `This is ${num(step)} ${more ? 'smaller' : 'greater'}. You are looking for a ${biggerEn} number.`),
      base > 2 * step && slip(more ? base + 2 * step : base - 2 * step, `Tohle je až o ${num(2 * step)} ${bigger}, tedy dvakrát tolik.`, `This is ${num(2 * step)} ${biggerEn}, twice as much.`),
    ],
    hints: [
      say(`Která číslice se změní, když ${more ? 'přibude' : 'ubude'} ${num(step)}?`, `Which digit changes when ${num(step)} ${more ? 'is added' : 'goes away'}?`, table([base], at)),
      across
        ? more
          ? say(`Na místě ${name} už je 9. Když jedna přibude, je jich deset, a to se nevejde.`, `There are already 9 ${nameEn}. With one more there are ten, and that does not fit.`)
          : say(`Na místě ${name} je nula. Vezmi si jednu z místa vlevo, bude z ní deset.`, `There is a zero in the place of the ${nameEn}. Take one from the place on the left, it makes ten.`)
        : say(`Na místě ${name} je ${digits[at]}. O jednu ${more ? 'více' : 'méně'}, a ostatní číslice zůstanou.`, `There ${digits[at] === 1 ? 'is' : 'are'} ${digits[at]} in the place of the ${nameEn}. One ${more ? 'more' : 'fewer'}, and the other digits stay.`),
    ],
    solution: say(`${num(base)} ${more ? '+' : '−'} ${num(step)} = ${num(answer)}.`, `${num(base)} ${more ? '+' : '−'} ${num(step)} = ${num(answer)}.`, table([base, answer], at)),
  };
}

// ---------------------------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------------------------

/** The greatest or the smallest number that can be laid with the cards. */
function fromCards(rng: Rng): Problem {
  const length = rng.pick([4, 4, 5, 5, 6]);
  const smallest = chance(rng, 0.55);
  const withZero = chance(rng, smallest ? 0.7 : 0.4);
  const digits = rng.shuffle([...rng.shuffle(range(1, 9)).slice(0, withZero ? length - 1 : length), ...(withZero ? [0] : [])]);
  const value = (order: readonly number[]): number => Number(order.join(''));
  const down = digits.slice().sort((a, b) => b - a);
  const up = down.slice().reverse();
  const swap = (order: readonly number[], i: number): number[] => order.map((digit, k) => (k === i ? (order[i + 1] as number) : k === i + 1 ? (order[i] as number) : digit));
  // The smallest digit that is not zero comes first.
  const least = withZero ? [up[1] as number, 0, ...up.slice(2)] : up;
  const best = smallest ? least : down;
  const answer = value(best);
  /** The most useful digit is used twice, and another card stays on the table. */
  const twice = smallest && withZero ? 0 : (best[0] as number);
  const doubled = smallest && withZero ? [best[0] as number, 0, 0, ...best.slice(2, -1)] : [twice, ...best.slice(0, -1)];
  const figure: CardsFigure = { kind: 'cards', cards: digits.map(String) };
  const [most, mostEn] = smallest ? ['nejmenší', 'smallest'] : ['největší', 'greatest'];
  const almost = t(`Skoro. Prohoď dvě číslice vedle sebe a číslo bude ještě ${smallest ? 'menší' : 'větší'}.`, `Almost. Swap two neighbours and the number gets even ${smallest ? 'smaller' : 'greater'}.`);
  return {
    key: `kartičky ${down.join('')} ${most}`,
    story: t(`Na kartičkách jsou číslice ${digits.slice(0, -1).join(', ')} a ${digits[length - 1]}. Použiješ všechny.`, `There are the digits ${digits.slice(0, -1).join(', ')} and ${digits[length - 1]} on the cards. You use all of them.`),
    prompt: t(`Které ${most} číslo z nich složíš?`, `What is the ${mostEn} number you can lay with them?`),
    figure,
    claim: (n) => t(`${capital(most)} číslo z těchto kartiček je ${num(n)}.`, `The ${mostEn} number from these cards is ${num(n)}.`),
    answer,
    min: 10 ** (length - 1),
    near: [],
    slips: [
      { value: value(swap(best, length - 2)), why: almost },
      slip(value(doubled), `Číslice ${twice} je na kartičkách jen jednou. A ${best[length - 1]} tu chybí.`, `There is only one card with ${twice}. And ${best[length - 1]} is missing.`),
      smallest
        ? slip(value(down), 'Tohle je největší číslo. Hledáš nejmenší.', 'This is the greatest number. You are looking for the smallest one.')
        : slip(value(least), 'Tohle je nejmenší číslo. Hledáš největší.', 'This is the smallest number. You are looking for the greatest one.'),
      smallest && withZero && slip(value([...least.slice(0, 1), ...up.slice(2), 0]), 'Nula může stát hned na druhém místě. Číslo pak bude menší.', 'The zero may stand in the second place. Then the number gets smaller.'),
      { value: value(swap(best, 1)), why: almost },
      slip(value(digits), 'V tomhle pořadí kartičky leží. Zkus je přerovnat.', 'This is how the cards lie there. Try to move them.'),
    ],
    hints: [
      withZero && smallest
        ? say('Která číslice může stát první, aby bylo číslo co nejmenší? Nulou číslo začínat nemůže.', 'Which digit can come first to make the number small? A number cannot begin with a zero.', emptyTable(length, length - 1))
        : say(`Která číslice má stát první, aby bylo číslo co ${most}?`, `Which digit should come first to make the number as ${smallest ? 'small' : 'great'} as possible?`, emptyTable(length, length - 1)),
      say(
        withZero && smallest ? `První bude ${best[0]}. Hned za ní může stát nula. Co dál?` : `První bude ${best[0]}. Kterou číslici dáš na druhé místo?`,
        withZero && smallest ? `${best[0]} comes first. The zero may stand right behind it. What next?` : `${best[0]} comes first. Which digit do you put in the second place?`,
      ),
    ],
    solution: say(
      withZero && smallest ? `První nesmí být nula, dál jdou číslice od nejmenší: ${num(answer)}.` : `Číslice jdou od ${smallest ? 'nejmenší k největší' : 'největší k nejmenší'}: ${num(answer)}.`,
      withZero && smallest ? `The first one must not be zero, then the digits go up from the smallest: ${num(answer)}.` : `The digits go from the ${smallest ? 'smallest to the greatest' : 'greatest to the smallest'}: ${num(answer)}.`,
      { kind: 'cards', cards: best.map(String) },
    ),
  };
}

// ---------------------------------------------------------------------------------------------
// Swarms: the same digit, but in the right place
// ---------------------------------------------------------------------------------------------

function swarm(tier: Tier, rng: Rng): HuntTask {
  const kind = weighted(rng, [['place', 4], ['worth', tier === 1 ? 0 : 3], ['zero', 2]] as const);
  const length = (): number => (tier === 1 ? 3 : tier === 2 ? 4 : rng.pick([5, 6]));
  const at = tier === 1 ? rng.int(0, 2) : tier === 2 ? rng.int(1, 3) : rng.int(3, 4);
  const digit = kind === 'zero' ? 0 : rng.int(2, 9);
  const place = kind === 'zero' ? Math.min(at, length() - 2) : at;
  /** A number in which the digit stands in the given places and nowhere else. */
  const make = (places: readonly number[]): number => {
    const size = length();
    const digits = range(0, size - 1).map((i) => (places.includes(i) ? digit : rng.pick(range(i === size - 1 ? 1 : 0, 9).filter((other) => other !== digit))));
    return digits.reduce((all, each, i) => all + each * 10 ** i, 0);
  };
  const others = range(0, (tier === 1 ? 3 : tier === 2 ? 4 : 5) - (digit === 0 ? 2 : 1)).filter((i) => i !== place);
  const good = range(1, 6).map((i) => make(i > 4 ? [place, rng.pick(others)] : [place]));
  const bad = [...others, ...others, ...others].slice(0, 6).map((i) => make([i])).concat(make([]), make([]));
  const { cs, en } = placeName(place);
  const value = num(digit * 10 ** place);
  const [prompt, promptEn] =
    kind === 'worth'
      ? [`Chytej čísla, ve kterých má číslice ${digit} hodnotu ${value}.`, `Catch the numbers in which the digit ${digit} is worth ${value}.`]
      : kind === 'zero'
        ? [`Chytej čísla, která mají na místě ${cs} nulu.`, `Catch the numbers with a zero in the place of the ${en}.`]
        : [`Chytej čísla, která mají na místě ${cs} číslici ${digit}.`, `Catch the numbers with the digit ${digit} in the place of the ${en}.`];
  const example = (yes: string, no: string): Explanation =>
    say(`Například číslo ${yes} chytej. Číslo ${no} nech letět.`, `Catch ${yes}, for example. Let ${no} fly.`, table([yes.replace(/\D/g, ''), no.replace(/\D/g, '')], place));
  return hunt(SKILL, tier, rng, {
    key: `${kind} ${digit}/${place}:${good[0]}`,
    prompt: t(prompt, promptEn),
    good: good.map(num),
    bad: bad.map(num),
    hints: (goods, bads) => [
      kind === 'worth'
        ? say(`Na kterém místě musí číslice ${digit} stát, aby měla hodnotu ${value}?`, `In which place must the digit ${digit} stand to be worth ${value}?`, emptyTable(Math.max(3, place + 1), place))
        : say('Počítej místa odzadu: jednotky, desítky, stovky… Dívej se jen na to jedno.', 'Count the places from the end: ones, tens, hundreds… Look only at that one.', emptyTable(Math.max(3, place + 1), place)),
      example(goods[0] as string, bads.find((label) => label.includes(String(digit))) ?? (bads[0] as string)),
    ],
    solution: (goods) =>
      say(`${digit === 0 ? 'Nulu' : `Číslici ${digit}`} na místě ${cs} mají: ${goods.join(', ')}.`, `These have ${digit === 0 ? 'a zero' : `the digit ${digit}`} in the place of the ${en}: ${goods.join(', ')}.`),
  });
}
