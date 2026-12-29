/** pattern.figure: growing pictures made of stars. How many are in the fifth one? */

import { NOUNS, count, many, ordinal, verb } from '../czech';
import type { Noun } from '../czech';
import { countEn, ordinalEn } from '../english';
import type { Explanation, Generator, GridFigure, PatternFigure, Rng, TableFigure, Text, Tier } from '../types';
import { atPost } from './cast';
import { capital, chance, expr, join, pose, range, say, slip, t, weighted } from './kit';
import type { Problem } from './kit';

const SKILL = 'pattern.figure';

export const figurePattern: Generator = (tier, mechanic, rng, wish) => pose(SKILL, tier, mechanic, rng, problem(tier, rng, atPost(wish)));

type Cell = [number, number];

/** A family of growing pictures. */
interface Family {
  id: string;
  /** Cells of the n-th picture. */
  draw: (n: number) => Cell[];
  /** A better way to count the n-th picture than one by one. */
  see: (n: number) => Text;
}

const row = (y: number, from: number, to: number): Cell[] => range(from, to).map((x) => [x, y]);
const column = (x: number, from: number, to: number): Cell[] => range(from, to).map((y) => [x, y]);
const block = (width: number, height: number): Cell[] => range(0, height - 1).flatMap((y) => row(y, 0, width - 1));
const without = (cells: Cell[], [x, y]: Cell): Cell[] => cells.filter((cell) => cell[0] !== x || cell[1] !== y);

const inRows = (n: number, size: number): Text =>
  t(`Vidíš ${n} ${n < 5 ? 'řady' : 'řad'} po ${size}.`, `You can see ${n} rows of ${size}.`);

/** A bar that gets longer: k, 2k, 3k… */
const strip = (k: number): Family => ({
  id: `pás ${k}`,
  draw: (n) => block(n, k),
  see: (n) => t(`Vidíš ${n} ${n < 5 ? 'sloupce' : 'sloupců'} po ${k}.`, `You can see ${n} columns of ${k}.`),
});

/** An angle whose two arms grow: + 2. */
const angle = (extra: number): Family => ({
  id: `úhel ${extra}`,
  draw: (n) => {
    const arm = n - 1 + extra;
    return [...column(0, 0, arm), ...row(arm, 1, arm)];
  },
  see: (n) => t(`Vidíš roh a dvě ramena po ${n - 1 + extra}.`, `You can see a corner and two arms of ${n - 1 + extra}.`),
});

/** The letter V: + 2. */
const VEE: Family = {
  id: 'V',
  draw: (n) => range(0, n).flatMap((i): Cell[] => (i === n ? [[n, n]] : [[i, i], [2 * n - i, i]])),
  see: (n) => t(`Vidíš špičku a dvě ramena po ${n}.`, `You can see a tip and two arms of ${n}.`),
};

/** A mushroom on a growing stem: + 1. */
const TEE: Family = {
  id: 'T',
  draw: (n) => [...row(0, 0, 2), ...column(1, 1, n)],
  see: (n) => t(`Nahoře jsou 3 a noha má ${n}.`, `There are 3 on top and the stem has ${n}.`),
};

/** Three growing arms: + 3. */
const THREE_ARMS: Family = {
  id: 'tři ramena',
  draw: (n) => [...row(0, 0, 2 * n), ...column(n, 1, n)],
  see: (n) => t(`Vidíš střed a tři ramena po ${n}.`, `You can see the centre and three arms of ${n}.`),
};

/** Four growing arms: + 4. */
const CROSS: Family = {
  id: 'kříž',
  draw: (n) => {
    const arm = n - 1;
    return [...column(arm, 0, 2 * arm), ...without(row(arm, 0, 2 * arm), [arm, arm])];
  },
  see: (n) => t(`Vidíš střed a čtyři ramena po ${n - 1}.`, `You can see the centre and four arms of ${n - 1}.`),
};

/** An empty frame: + 4. */
const FRAME: Family = {
  id: 'rámeček',
  draw: (n) => block(n + 2, n + 2).filter(([x, y]) => x === 0 || y === 0 || x === n + 1 || y === n + 1),
  see: (n) => t(`Vidíš čtyři strany po ${n + 1}.`, `You can see four sides of ${n + 1}.`),
};

const SQUARE: Family = { id: 'čtverec', draw: (n) => block(n, n), see: (n) => inRows(n, n) };
const RECTANGLE: Family = { id: 'obdélník', draw: (n) => block(n + 1, n), see: (n) => inRows(n, n + 1) };
const WIDE: Family = { id: 'široký', draw: (n) => block(n + 2, n), see: (n) => inRows(n, n + 2) };

const STAIRS: Family = {
  id: 'schody',
  draw: (n) => range(1, n).flatMap((k) => row(k - 1, 0, k - 1)),
  see: (n) => t(`Řady mají ${range(1, n).join(' + ')}.`, `The rows have ${range(1, n).join(' + ')}.`),
};

const PYRAMID: Family = {
  id: 'pyramida',
  draw: (n) => range(1, n).flatMap((k) => row(k - 1, n - k, n + k - 2)),
  see: (n) => t(`Řady mají ${range(1, n).map((k) => 2 * k - 1).join(' + ')}.`, `The rows have ${range(1, n).map((k) => 2 * k - 1).join(' + ')}.`),
};

const EASY = [strip(2), strip(3), strip(4), strip(5), angle(0), angle(1), angle(2), VEE, TEE, THREE_ARMS];
const HARDER = [CROSS, FRAME, SQUARE, SQUARE, RECTANGLE, WIDE, STAIRS, STAIRS, PYRAMID];

const ICONS: readonly [PatternFigure['icon'], Noun][] = [
  ['star', NOUNS.star],
  ['firefly', NOUNS.firefly],
  ['square', NOUNS.tile],
];

function problem(tier: Tier, rng: Rng, post: boolean): Problem {
  if (tier === 1) return howMany(rng, post, rng.pick(EASY), chance(rng, 0.6) ? 4 : 5);
  if (tier === 2) {
    return chance(rng, 0.25)
      ? howManyMore(rng, post, rng.pick([SQUARE, RECTANGLE, STAIRS, PYRAMID, WIDE]), chance(rng, 0.6) ? 4 : 5)
      : howMany(rng, post, rng.pick(HARDER), chance(rng, 0.5) ? 4 : 5);
  }
  return weighted(rng, [
    [() => howManyMore(rng, post, rng.pick([SQUARE, RECTANGLE, WIDE, STAIRS, PYRAMID]), rng.int(4, 6)), 3],
    [() => whichOne(rng, post, rng.pick([SQUARE, STAIRS, CROSS, FRAME, VEE, THREE_ARMS, strip(4)])), 3],
    [() => howMany(rng, post, rng.pick([SQUARE, RECTANGLE, STAIRS, FRAME, CROSS]), 6), 2],
  ])();
}

/** Pictures the child gets to see. */
const SHOWN = 3;

function gallery(rng: Rng, post: boolean, family: Family): { figure: PatternFigure; thing: Noun; counts: number[] } {
  const [icon, thing] = rng.pick(post ? ICONS.filter(([icon]) => icon !== 'firefly') : ICONS);
  const members = range(1, SHOWN).map(family.draw);
  return { figure: { kind: 'pattern', icon, members, ask: true }, thing, counts: members.map((m) => m.length) };
}

const size = (family: Family, n: number): number => family.draw(n).length;
const growth = (family: Family, n: number): number => size(family, n) - size(family, n - 1);
const isSteady = (family: Family): boolean => growth(family, 2) === growth(family, 3) && growth(family, 3) === growth(family, 4);
const jumps = (family: Family, upTo: number): string => range(2, upTo).map((n) => `+ ${growth(family, n)}`).join(', ');

/** A table with the number of pieces in every picture, the best tool for such tasks. */
const counted = (family: Family, upTo: number): TableFigure => ({
  kind: 'table',
  head: range(1, upTo).map((n) => t(`${n}.`, `${n}.`)),
  rows: [range(1, upTo).map((n) => String(size(family, n)))],
});

const fits = (cells: readonly Cell[]): boolean => cells.every(([x, y]) => x < 10 && y < 7);

/** The wanted picture itself when it is small enough, otherwise the table. */
function finished(family: Family, n: number): GridFigure | TableFigure {
  const cells = family.draw(n);
  if (!fits(cells)) return counted(family, n);
  return { kind: 'grid', width: Math.max(...cells.map(([x]) => x)) + 1, height: Math.max(...cells.map(([, y]) => y)) + 1, cells };
}

/** Adds the quick way of counting when the picture is there to look at. */
const seen = (family: Family, n: number, text: Text): Text => (fits(family.draw(n)) ? join(text, family.see(n)) : text);

/** The first differences as equations with a gap. */
const gaps = (counts: readonly number[]): Explanation['figure'] =>
  expr(...counts.slice(1).map((value, i) => `${counts[i]} + □ = ${value}`));

/** How many stars are in the n-th picture? */
function howMany(rng: Rng, post: boolean, family: Family, wanted: number): Problem {
  const { figure, thing, counts } = gallery(rng, post, family);
  const answer = size(family, wanted);
  const steady = isSteady(family);
  const last = counts[SHOWN - 1] as number;
  const jump = growth(family, SHOWN);
  const all = range(1, wanted).map((n) => size(family, n));
  const near = ['Těsně vedle. Spočítej znovu, kolik přibývá.', 'Very close. Work out again how many are added.'] as const;
  return {
    key: `${family.id} ${wanted}.`,
    prompt: t(`Kolik ${many(thing)} bude mít ${ordinal(wanted)} obrazec?`, `How many ${thing.en[1]} will the ${ordinalEn(wanted)} picture have?`),
    figure,
    claim: (n) => t(`${capital(ordinal(wanted))} obrazec bude mít ${count(n, thing, 'acc')}.`, `The ${ordinalEn(wanted)} picture will have ${countEn(n, thing)}.`),
    answer,
    slips: [
      slip(size(family, wanted - 1), `Tolik jich má ${ordinal(wanted - 1)} obrazec. Hledáš ${ordinal(wanted)}.`, `That is the ${ordinalEn(wanted - 1)} picture. You are looking for the ${ordinalEn(wanted)}.`),
      !steady && slip(last + jump * (wanted - SHOWN), `Pokaždé přibude víc než minule, ne pořád ${jump}.`, `Each time more are added than before, not always ${jump}.`),
      slip(size(family, wanted + 1), `Tolik jich má až ${ordinal(wanted + 1)} obrazec.`, `That is how many the ${ordinalEn(wanted + 1)} picture has.`),
      slip(answer + 1, ...near),
      slip(answer - 1, ...near),
      slip(last * 2, 'Obrazec se nezdvojnásobí. Spočítej, kolik přibývá.', 'The picture does not double. Work out how many are added.'),
    ],
    hints: [
      say(
        `Spočítej ${thing.acc[1]} v každém obrazci. Kolik jich pokaždé přibude?`,
        `Count the ${thing.en[1]} in each picture. How many are added each time?`,
        gaps(counts),
      ),
      steady
        ? say(`Pokaždé ${verb(jump, 'přibude', 'přibudou')} ${jump}. Pokračuj až k obrazci číslo ${wanted}.`, `Every time ${jump} ${jump === 1 ? 'is' : 'are'} added. Go on to picture number ${wanted}.`)
        : say(`Přibývá ${jumps(family, SHOWN)}. O kolik přibude příště?`, `The jumps are ${jumps(family, SHOWN)}. How many will be added next?`),
    ],
    solution: {
      text: seen(family, wanted, t(`Přibývá ${jumps(family, wanted)}: ${all.join(', ')}.`, `The jumps are ${jumps(family, wanted)}: ${all.join(', ')}.`)),
      figure: finished(family, wanted),
    },
  };
}

/** How many more than in the picture before? */
function howManyMore(rng: Rng, post: boolean, family: Family, wanted: number): Problem {
  const { figure, thing, counts } = gallery(rng, post, family);
  const answer = growth(family, wanted);
  const [now, before] = [size(family, wanted), size(family, wanted - 1)];
  const [name, nameEn] = [ordinal(wanted), ordinalEn(wanted)];
  const [previous, previousEn] = [ordinal(wanted - 1), ordinalEn(wanted - 1)];
  const near = ['Těsně vedle. Spočítej znovu, kolik přibývá.', 'Very close. Work out again how many are added.'] as const;
  return {
    key: `${family.id} ${wanted}. o kolik více`,
    prompt: t(`O kolik ${many(thing)} více má ${name} obrazec než ${previous}?`, `How many more ${thing.en[1]} are in the ${nameEn} picture than in the ${previousEn}?`),
    figure,
    claim: (n) => t(`${capital(name)} obrazec má o ${count(n, thing, 'acc')} více než ${previous}.`, `The ${nameEn} picture has ${n} more than the ${previousEn}.`),
    answer,
    slips: [
      slip(now, `Tolik jich má celý ${name} obrazec. Otázka je, o kolik více.`, `That is all of the ${nameEn} picture. The question is how many more.`),
      slip(growth(family, wanted - 1), `O tolik více má ${previous} obrazec než ${ordinal(wanted - 2)}.`, `That is how many more the ${previousEn} has than the ${ordinalEn(wanted - 2)}.`),
      slip(growth(family, wanted + 1), `O tolik více má až ${ordinal(wanted + 1)} obrazec.`, `That is the step to the ${ordinalEn(wanted + 1)} picture.`),
      slip(answer + 1, ...near),
      slip(answer - 1, ...near),
    ],
    hints: [
      say('O kolik více má druhý obrazec než první? A třetí než druhý?', 'How many more does the second picture have than the first? And the third than the second?', gaps(counts)),
      say(`Přibývá ${jumps(family, SHOWN)}. Jak bude tahle řada pokračovat?`, `The jumps are ${jumps(family, SHOWN)}. How will this row go on?`),
    ],
    solution: say(
      `Přibývá ${jumps(family, wanted)}. A opravdu: ${now} − ${before} = ${answer}.`,
      `The jumps are ${jumps(family, wanted)}. And indeed: ${now} − ${before} = ${answer}.`,
      counted(family, wanted),
    ),
  };
}

/** Which picture has 25 stars? */
function whichOne(rng: Rng, post: boolean, family: Family): Problem {
  const answer = rng.int(5, family === SQUARE || family === STAIRS ? 7 : 6);
  const { figure, thing, counts } = gallery(rng, post, family);
  const amount = size(family, answer);
  const check = (n: number, already: string, alreadyEn: string) =>
    slip(
      n,
      `${capital(ordinal(n))} obrazec ${already} ${count(size(family, n), thing, 'acc')}.`,
      `The ${ordinalEn(n)} picture ${alreadyEn} ${countEn(size(family, n), thing)}.`,
    );
  return {
    key: `${family.id} s ${amount}`,
    prompt: t(`Kolikátý obrazec bude mít ${count(amount, thing, 'acc')}?`, `Which picture in the row will have ${countEn(amount, thing)}?`),
    figure,
    claim: (n) => t(`${capital(ordinal(n))} obrazec bude mít ${count(amount, thing, 'acc')}.`, `The ${ordinalEn(n)} picture will have ${countEn(amount, thing)}.`),
    answer,
    label: (n) => `${n}.`,
    near: [1, -1, 2, -2, 3],
    max: 12,
    slips: [
      check(answer - 1, 'má jen', 'has only'),
      check(answer + 1, 'už má', 'already has'),
      check(answer - 2, 'má jen', 'has only'),
      check(answer + 2, 'už má', 'already has'),
    ],
    hints: [
      say('Kolik jich pokaždé přibude? Pokračuj, dokud k tomu číslu nedojdeš.', 'How many are added each time? Go on until you reach that number.', gaps(counts)),
      say(`Třetí obrazec má ${counts[2]}, čtvrtý ${size(family, 4)}. Kolik má další?`, `The third picture has ${counts[2]}, the fourth ${size(family, 4)}. And the next one?`),
    ],
    solution: {
      text: t(
        `Od třetího obrazce: ${range(3, answer).map((n) => size(family, n)).join(', ')}. Je to ${ordinal(answer)} obrazec.`,
        `From the third picture on: ${range(3, answer).map((n) => size(family, n)).join(', ')}. It is the ${ordinalEn(answer)} picture.`,
      ),
      figure: counted(family, answer),
    },
  };
}
