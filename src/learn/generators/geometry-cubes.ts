/** geometry.cubes: how many cubes a building has, also those that cannot be seen. */

import { NOUNS, count, many, ofThem, verb, words } from '../czech';
import { countEn, manyEn, wordsEn } from '../english';
import type { CubesFigure, Explanation, Generator, Rng, Text, Tier } from '../types';
import { capital, chance, pose, range, say, slip, sum, t, weighted } from './kit';
import type { Problem } from './kit';

const SKILL = 'geometry.cubes';

export const cubes: Generator = (tier, mechanic, rng) => pose(SKILL, tier, mechanic, rng, problem(tier, rng));

const problem = (tier: Tier, rng: Rng): Problem =>
  tier === 1
    ? howMany(rng, chance(rng, 0.65) ? wall(rng) : floor(rng))
    : tier === 2
      ? weighted(rng, [[howManyWithHidden, 5], [howManyHidden, 1]])(rng)
      : weighted(rng, [[missingToBox, 5], [howManyWithHidden, 1]])(rng);

// ---------------------------------------------------------------------------------------------
// Buildings
// ---------------------------------------------------------------------------------------------

type Heights = number[][];

const total = (heights: Heights): number => sum(heights.flat());

/** Cubes in each layer, from the bottom. */
const layers = (heights: Heights): number[] => range(1, Math.max(...heights.flat())).map((z) => heights.flat().filter((h) => h >= z).length);

/**
 * Cubes that nobody can see. The picture shows the tops and the two sides that face the front
 * row and the last column; heights never grow towards the viewer, so nothing else is covered.
 */
export function unseen(heights: Heights): number {
  const tall = (y: number, x: number): number => heights[y]?.[x] ?? 0;
  return sum(heights.flatMap((row, y) => row.map((h, x) => range(0, h - 1).filter((z) => h > z + 1 && tall(y + 1, x) > z && tall(y, x + 1) > z).length)));
}

const figure = (heights: Heights): CubesFigure => ({ kind: 'cubes', heights });
const plan = (heights: Heights): string => heights.map((row) => row.join('')).join('/');

/** One cube deep, so that everything can be seen. */
function wall(rng: Rng): Heights {
  for (;;) {
    const columns = range(1, rng.int(3, 4)).map(() => rng.int(1, 3));
    const n = sum(columns);
    if (n < 4 || n > 10 || Math.max(...columns) < 2) continue;
    return chance(rng, 0.7) ? [columns] : columns.map((h) => [h]);
  }
}

/** One storey: a floor, sometimes with a missing corner. */
function floor(rng: Rng): Heights {
  const [rows, columns] = rng.pick([[2, 3], [3, 2], [2, 4], [3, 3], [3, 4], [2, 2]] as const);
  const heights = range(1, rows).map(() => range(1, columns).map(() => 1));
  if (rows * columns > 4) {
    for (let cut = rng.int(0, Math.min(2, columns - 1)); cut > 0; cut--) (heights[rows - 1] as number[])[columns - cut] = 0;
  }
  return heights;
}

/** A staircase: heights never grow towards the viewer, so every column shows its top. */
function stairs(rng: Rng, rows: number, columns: number, top: number): Heights {
  const heights: Heights = [];
  for (let y = 0; y < rows; y++) {
    const row: number[] = [];
    for (let x = 0; x < columns; x++) {
      const limit = Math.min(top, heights[y - 1]?.[x] ?? top, row[x - 1] ?? top);
      row.push(y === 0 && x === 0 ? top : Math.max(0, limit - weighted(rng, [[0, 5], [1, 4], [2, 1]])));
    }
    heights.push(row);
  }
  return heights;
}

function withHidden(rng: Rng, most: number): Heights {
  for (;;) {
    const [rows, columns] = rng.pick([[2, 2], [2, 3], [3, 2], [3, 3], [2, 4]] as const);
    const heights = stairs(rng, rows, columns, rng.pick([2, 2, 3]));
    const n = total(heights);
    const last = heights[rows - 1] as number[];
    if (n < 5 || n > most || unseen(heights) === 0) continue;
    // No empty row or column: the building fills its plan.
    if (last[0] === 0 || (heights[0] as number[])[columns - 1] === 0) continue;
    return heights;
  }
}

// ---------------------------------------------------------------------------------------------
// Questions
// ---------------------------------------------------------------------------------------------

const cubesOf = (n: number): string => count(n, NOUNS.cube);
const plus = (values: readonly number[]): string => values.join(' + ');
const listed = (values: readonly number[], and: string): string => (values.length === 1 ? String(values[0]) : `${values.slice(0, -1).join(', ')} ${and} ${values[values.length - 1]}`);

/** "Dole je 6 kostek, nad nimi 3 a úplně nahoře 1." */
function byLayer(heights: Heights): Text {
  const [ground, second, third] = layers(heights) as [number, number?, number?];
  const cs = [`Dole ${verb(ground, 'je', 'jsou')} ${cubesOf(ground)}`];
  const en = [`There are ${countEn(ground, NOUNS.cube)} at the bottom`];
  if (second && third) {
    cs.push(`, nad nimi ${second} a úplně nahoře ${third}.`);
    en.push(`, ${second} above them and ${third} at the very top.`);
  } else if (second) {
    cs.push(` a nad nimi ${second}.`);
    en.push(` and ${second} above them.`);
  } else {
    cs.push('.');
    en.push('.');
  }
  return t(cs.join(''), en.join(''));
}

const near = (answer: number, by = 'vrstvách', byEn = 'layer'): Problem['slips'] => [
  slip(answer - 1, `Jedna kostka se ztratila. Počítej po ${by}.`, `One cube got lost. Count ${byEn} by ${byEn}.`),
  slip(answer + 1, 'Jedna kostka se tu počítala dvakrát.', 'One cube was counted twice.'),
  slip(answer + 2, `Těsně vedle. Počítej po ${by}.`, `Very close. Count ${byEn} by ${byEn}.`),
];

function howMany(rng: Rng, heights: Heights): Problem {
  const answer = total(heights);
  const flat = Math.max(...heights.flat()) === 1;
  const columns = heights.length === 1 ? (heights[0] as number[]) : heights.map((row) => row[0] as number);
  const parts = flat ? heights.map((row) => sum(row)) : columns;
  const what = flat ? ['řadách', 'řadě', 'row'] : ['sloupcích', 'sloupci', 'column'];
  return {
    key: `kostky ${plan(heights)}`,
    prompt: rng.pick([
      t(`Kolik ${many(NOUNS.cube)} je ve stavbě?`, `How many ${manyEn(NOUNS.cube)} are in the building?`),
      t(`Z kolika ${many(NOUNS.cube)} je tahle stavba?`, `How many ${manyEn(NOUNS.cube)} is this building made of?`),
    ]),
    figure: figure(heights),
    claim: (n) => t(`Ve stavbě ${verb(n, 'je', 'jsou')} ${cubesOf(n)}.`, `There are ${countEn(n, NOUNS.cube)} in the building.`),
    answer,
    slips: [
      !flat && slip(columns.length, 'To je počet sloupců. Pod horní kostkou jsou ale další.', 'That is the number of columns. But there are more cubes under the top ones.'),
      ...near(answer, what[0], what[2]),
      slip(answer - (parts[parts.length - 1] as number), flat ? 'Tady chybí celá jedna řada.' : 'Tady chybí celý jeden sloupec.', flat ? 'A whole row is missing here.' : 'A whole column is missing here.'),
    ],
    hints: [
      say(`Počítej po ${what[0]}. Kolik kostek je v ${what[1] === 'řadě' ? 'každé řadě' : 'každém sloupci'}?`, `Count ${what[2]} by ${what[2]}. How many cubes are in each?`),
      say(`Po ${what[0]} je to ${listed(parts, 'a')}. Sečti ta čísla.`, `${capital(what[2] as string)} by ${what[2]} it is ${listed(parts, 'and')}. Add the numbers.`),
    ],
    solution: say(`${plus(parts)} = ${answer}.`, `${plus(parts)} = ${answer}.`),
  };
}

const NO_GAPS = t('Ve stavbě nejsou žádné díry.', 'There are no holes in the building.');

const HIDDEN_HINT = (): Explanation =>
  say('Některé kostky nejsou vidět. Žádná ale nevisí ve vzduchu, každá na něčem stojí.', 'Some cubes cannot be seen. But none of them hangs in the air, each one stands on something.');

function howManyWithHidden(rng: Rng): Problem {
  const heights = withHidden(rng, 16);
  const answer = total(heights);
  const hidden = unseen(heights);
  const levels = layers(heights);
  return {
    key: `kostky ${plan(heights)}`,
    story: NO_GAPS,
    prompt: t(`Kolik ${many(NOUNS.cube)} je ve stavbě?`, `How many ${manyEn(NOUNS.cube)} are in the building?`),
    figure: figure(heights),
    claim: (n) => t(`Ve stavbě ${verb(n, 'je', 'jsou')} ${cubesOf(n)}.`, `There are ${countEn(n, NOUNS.cube)} in the building.`),
    answer,
    slips: [
      slip(answer - hidden, 'To jsou jen kostky, které vidíš. Některé jsou schované pod jinými.', 'Those are only the cubes you can see. Some are hidden under others.'),
      slip(levels[0] as number, 'To je jen spodní vrstva. Spočítej i kostky nad ní.', 'That is only the bottom layer. Count the cubes above it too.'),
      ...near(answer),
      hidden > 1 && slip(answer - hidden + 1, 'Schovaných kostek je více než jedna.', 'More than one cube is hidden.'),
    ],
    hints: [HIDDEN_HINT(), { text: byLayer(heights) }],
    solution: say(
      `${plus(levels)} = ${answer}. Vidět ${verb(hidden, 'není', 'nejsou')} ${cubesOf(hidden)}.`,
      `${plus(levels)} = ${answer}. ${capital(wordsEn(hidden))} of them cannot be seen.`,
    ),
  };
}

function howManyHidden(rng: Rng): Problem {
  const heights = withHidden(rng, 16);
  const answer = unseen(heights);
  const all = total(heights);
  return {
    key: `schované ${plan(heights)}`,
    story: NO_GAPS,
    prompt: t('Kolik kostek ve stavbě není vidět?', 'How many cubes in the building cannot be seen?'),
    figure: figure(heights),
    claim: (n) => t(`Ve stavbě ${verb(n, 'není', 'nejsou')} vidět ${cubesOf(n)}.`, `${countEn(n, NOUNS.cube)} in the building cannot be seen.`),
    answer,
    near: [1, -1, 2, 3],
    slips: [
      slip(answer + 1, 'Jedna z nich kousek vidět je. Podívej se ještě jednou.', 'A bit of one of them can be seen. Look once more.'),
      slip(answer - 1, 'Je jich víc. Podívej se pod každý vyšší sloupec.', 'There are more. Look under every taller column.'),
      slip(all - answer, 'To jsou naopak kostky, které vidět jsou.', 'Those are the cubes that can be seen.'),
      slip(all, 'To jsou všechny kostky ve stavbě.', 'Those are all the cubes in the building.'),
    ],
    hints: [
      say('Schovaná kostka má jinou kostku nad sebou i z obou stran před sebou.', 'A hidden cube has another cube above it and in front of it on both sides.'),
      say(`Ve stavbě ${verb(all, 'je', 'jsou')} ${cubesOf(all)}. Kolik z nich vidíš?`, `There are ${countEn(all, NOUNS.cube)} in the building. How many of them can you see?`),
    ],
    solution: say(
      `Všech kostek je ${all}, vidět ${verb(all - answer, 'je', 'jsou')} ${all - answer}. ${all} − ${all - answer} = ${answer}.`,
      `There are ${all} cubes and ${all - answer} can be seen. ${all} − ${all - answer} = ${answer}.`,
    ),
  };
}

/** How many cubes are missing to a full cube or cuboid? */
function missingToBox(rng: Rng): Problem {
  const [rows, columns, top] = rng.pick([[2, 2, 2], [3, 3, 3], [3, 3, 3], [2, 3, 2], [3, 3, 2], [2, 4, 2], [2, 3, 3], [2, 2, 3]] as const);
  const box = rows * columns * top;
  let heights = stairs(rng, rows, columns, top);
  while (total(heights) > box - 2 || total(heights) < 3 || (heights[rows - 1] as number[])[0] === 0 || (heights[0] as number[])[columns - 1] === 0) heights = stairs(rng, rows, columns, top);
  const standing = total(heights);
  const answer = box - standing;
  const hidden = unseen(heights);
  const isCube = rows === columns && columns === top;
  const layer = rows * columns;
  const three = [columns, rows, top].map((n) => words(n, 'acc', 'f'));
  return {
    key: `do ${rows}x${columns}x${top} ${plan(heights)}`,
    story: isCube
      ? t(`Z kostek má být velká krychle: ${three[0]} na délku, na šířku i na výšku.`, `The cubes should make a big cube: ${wordsEn(top)} long, ${wordsEn(top)} wide and ${wordsEn(top)} high.`)
      : t(`Z kostek má být kvádr: ${three[0]} na délku, ${three[1]} na šířku a ${three[2]} na výšku.`, `The cubes should make a block: ${wordsEn(columns)} long, ${wordsEn(rows)} wide and ${wordsEn(top)} high.`),
    prompt: t('Kolik kostek ještě chybí?', 'How many cubes are still missing?'),
    figure: figure(heights),
    claim: (n) => t(`Ještě ${verb(n, 'chybí', 'chybí')} ${cubesOf(n)}.`, `${countEn(n, NOUNS.cube)} are still missing.`),
    answer,
    slips: [
      slip(standing, 'Tolik kostek už stojí. Kolik jich ještě chybí?', 'That many cubes are already there. How many are missing?'),
      hidden > 0 && slip(answer + hidden, 'Zapomnělo se na kostky, které stojí, ale nejsou vidět.', 'The cubes that are there but cannot be seen were forgotten.'),
      slip(box, `Tolik kostek má ${isCube ? 'celá krychle' : 'celý kvádr'}. Něco už ale stojí.`, `The whole ${isCube ? 'cube' : 'block'} has that many. But some are already there.`),
      slip(answer - 1, 'Jedna chybějící kostka se ztratila. Doplňuj po vrstvách.', 'One missing cube got lost. Fill in layer by layer.'),
      slip(answer + 1, 'Jedna kostka je tu navíc. Doplňuj po vrstvách.', 'That is one cube too many. Fill in layer by layer.'),
      layer > standing && slip(layer - standing, 'To by stačilo jen na spodní vrstvu.', 'That would only fill the bottom layer.'),
    ],
    hints: [
      say(
        `Kolik kostek má ${isCube ? 'celá krychle' : 'celý kvádr'}? V jedné vrstvě je ${columns} · ${rows}.`,
        `How many cubes are in the whole ${isCube ? 'cube' : 'block'}? One layer has ${columns} · ${rows}.`,
        figure(range(1, rows).map(() => range(1, columns).map(() => top))),
      ),
      say(
        `${isCube ? 'Celá krychle' : 'Celý kvádr'} má ${top} · ${layer} = ${cubesOf(box)}. Kolik jich už stojí?`,
        `The whole ${isCube ? 'cube' : 'block'} has ${top} · ${layer} = ${countEn(box, NOUNS.cube)}. How many are already there?`,
      ),
    ],
    solution: say(
      `${isCube ? 'Krychle' : 'Kvádr'} má ${cubesOf(box)}, stojí ${ofThem(standing)}${standing}. ${box} − ${standing} = ${answer}.`,
      `The ${isCube ? 'cube' : 'block'} has ${countEn(box, NOUNS.cube)}, ${standing} are there. ${box} − ${standing} = ${answer}.`,
    ),
  };
}
