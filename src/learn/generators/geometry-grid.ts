/** geometry.grid: squares inside a shape, the way round it, and half squares. */

import { NOUNS, count, from, many, num, verb } from '../czech';
import { countEn } from '../english';
import type { Generator, GridFigure, Rng, Tier } from '../types';
import { capital, chance, pose, range, say, slip, sum, t, weighted } from './kit';
import type { Problem } from './kit';

const SKILL = 'geometry.grid';

export const grid: Generator = (tier, mechanic, rng) => pose(SKILL, tier, mechanic, rng, problem(tier, rng));

const problem = (tier: Tier, rng: Rng): Problem =>
  tier === 1
    ? weighted(rng, [[area, 6], [missingTiles, 3]])(rng)
    : tier === 2
      ? fence(rng)
      : weighted(rng, [[halfSquares, 5], [difference, 2], [border, 3], [otherSide, 2]])(rng);

// ---------------------------------------------------------------------------------------------
// Shapes made of squares
// ---------------------------------------------------------------------------------------------

type Cell = [number, number];
const at = ([x, y]: Cell): string => `${x},${y}`;

/** All squares hang together, there is no hole, and no two touch only by a corner. */
function neat(cells: readonly Cell[], width: number, height: number): boolean {
  const filled = new Set(cells.map(at));
  const flood = (start: Cell, inside: (cell: Cell) => boolean): number => {
    const seen = new Set([at(start)]);
    const queue = [start];
    for (const [x, y] of queue) {
      for (const next of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as Cell[]) {
        if (!seen.has(at(next)) && inside(next)) {
          seen.add(at(next));
          queue.push(next);
        }
      }
    }
    return seen.size;
  };
  if (cells.length === 0 || flood(cells[0] as Cell, (cell) => filled.has(at(cell))) !== cells.length) return false;
  // The outside, seen from beyond the top left corner, must reach every empty square.
  const outside = flood([-1, -1], ([x, y]) => x >= -1 && y >= -1 && x <= width && y <= height && !filled.has(at([x, y])));
  if (outside !== (width + 2) * (height + 2) - cells.length) return false;
  return cells.every(([x, y]) => ([[1, 1], [-1, 1]] as const).every(([dx, dy]) => !filled.has(at([x + dx, y + dy])) || filled.has(at([x + dx, y])) || filled.has(at([x, y + dy]))));
}

/** A rectangle with pieces cut off at some corners: the letters L, T, S and stairs. */
function bitten(rng: Rng, width: number, height: number, bites: number): Cell[] {
  for (;;) {
    let cells = range(0, height - 1).flatMap((y) => range(0, width - 1).map((x): Cell => [x, y]));
    for (const corner of rng.shuffle([0, 1, 2, 3]).slice(0, bites)) {
      const w = rng.int(1, Math.max(1, width - 2));
      const h = rng.int(1, Math.max(1, height - 2));
      cells = cells.filter(([x, y]) => !((corner % 2 === 0 ? x < w : x >= width - w) && (corner < 2 ? y < h : y >= height - h)));
    }
    if (cells.length < 4 || !neat(cells, width, height)) continue;
    const spans = (values: number[], size: number): boolean => Math.min(...values) === 0 && Math.max(...values) === size - 1;
    if (spans(cells.map(([x]) => x), width) && spans(cells.map(([, y]) => y), height)) return cells;
  }
}

const shift = (cells: readonly Cell[], dx: number, dy: number): Cell[] => cells.map(([x, y]) => [x + dx, y + dy]);

/** How many squares each row has, from the top. */
function rowSizes(cells: readonly Cell[]): number[] {
  const rows = cells.map(([, y]) => y);
  return range(Math.min(...rows), Math.max(...rows)).map((y) => rows.filter((row) => row === y).length);
}

/** Lengths of the sides on the way round, clockwise from the top left corner. */
export function wayRound(cells: readonly Cell[]): number[] {
  const filled = new Set(cells.map(at));
  const free = (x: number, y: number): boolean => !filled.has(at([x, y]));
  const next = new Map<string, { to: Cell; turn: number }>();
  for (const [x, y] of cells) {
    if (free(x, y - 1)) next.set(at([x, y]), { to: [x + 1, y], turn: 0 });
    if (free(x + 1, y)) next.set(at([x + 1, y]), { to: [x + 1, y + 1], turn: 1 });
    if (free(x, y + 1)) next.set(at([x + 1, y + 1]), { to: [x, y + 1], turn: 2 });
    if (free(x - 1, y)) next.set(at([x, y + 1]), { to: [x, y], turn: 3 });
  }
  const top = Math.min(...cells.map(([, y]) => y));
  const start: Cell = [Math.min(...cells.filter(([, y]) => y === top).map(([x]) => x)), top];
  const sides: number[] = [];
  let [here, facing] = [start, -1];
  do {
    const step = next.get(at(here)) as { to: Cell; turn: number };
    if (step.turn === facing) (sides[sides.length - 1] as number) += 1;
    else sides.push(1);
    [here, facing] = [step.to, step.turn];
  } while (at(here) !== at(start));
  return sides;
}

/** The figure with one free row and column around the shape. */
const framed = (cells: readonly Cell[], width: number, height: number, more: Partial<GridFigure> = {}): GridFigure => ({
  kind: 'grid',
  width: width + 2,
  height: height + 2,
  cells: shift(cells, 1, 1),
  ...more,
});

const plus = (values: readonly number[]): string => values.join(' + ');
const listed = (values: readonly number[], and: string): string => `${values.slice(0, -1).join(', ')} ${and} ${values[values.length - 1]}`;
const shapeKey = (cells: readonly Cell[]): string => cells.map(([x, y]) => `${x}${y}`).sort().join('');

// ---------------------------------------------------------------------------------------------
// Tier 1: counting squares
// ---------------------------------------------------------------------------------------------

function area(rng: Rng): Problem {
  const [width, height] = rng.pick([[4, 3], [5, 3], [5, 4], [6, 3], [6, 4], [4, 4], [7, 3], [3, 5], [4, 5]] as const);
  const cells = bitten(rng, width, height, rng.int(1, 2));
  const answer = cells.length;
  const whole = width * height;
  const rows = rowSizes(cells);
  return {
    key: `obsah ${shapeKey(cells)}`,
    prompt: t('Kolik čtverečků zabírá rybník?', 'How many squares does the pond cover?'),
    figure: framed(cells, width, height),
    claim: (n) => t(`Rybník zabírá ${count(n, NOUNS.tile, 'acc')}.`, `The pond covers ${countEn(n, NOUNS.tile)}.`),
    answer,
    slips: [
      slip(whole, 'To je celý obdélník i s prázdnými rohy.', 'That is the whole rectangle, empty corners included.'),
      slip(answer - 1, 'Jeden čtvereček se ztratil. Počítej po řádcích.', 'One square got lost. Count row by row.'),
      slip(answer + 1, 'Jeden čtvereček se tu počítal dvakrát.', 'One square was counted twice.'),
      slip(answer - (rows[rows.length - 1] as number), 'Tady chybí celý jeden řádek.', 'A whole row is missing here.'),
      slip(sum(wayRound(cells)), 'To jsou dílky po okraji. Ty počítáš čtverečky uvnitř.', 'Those are the pieces along the edge. You count the squares inside.'),
    ],
    hints: [
      say('Počítej po řádcích. Kolik čtverečků je v každém?', 'Count row by row. How many squares are in each?'),
      say(`Řádky mají postupně ${listed(rows, 'a')}. Sečti ta čísla.`, `The rows have ${listed(rows, 'and')}. Add them.`),
    ],
    solution: say(`${plus(rows)} = ${answer}.`, `${plus(rows)} = ${answer}.`),
  };
}

function missingTiles(rng: Rng): Problem {
  const [width, height] = rng.pick([[5, 4], [6, 4], [6, 5], [7, 4], [8, 4], [5, 5]] as const);
  const cells = bitten(rng, width, height, rng.int(1, 3));
  const laid = cells.length;
  const answer = width * height - laid;
  const filled = new Set(cells.map(at));
  const empty = rowSizes(range(0, height - 1).flatMap((y) => range(0, width - 1).map((x): Cell => [x, y])).filter((cell) => !filled.has(at(cell)))).filter((n) => n > 0);
  return {
    key: `chybí ${shapeKey(cells)}`,
    story: t('Na dvorku se skládají dlaždice. Modré už leží.', 'Tiles are being laid in the yard. The blue ones are already in place.'),
    prompt: t('Kolik dlaždic ještě chybí?', 'How many tiles are still missing?'),
    figure: { kind: 'grid', width, height, cells },
    claim: (n) => t(`Ještě ${verb(n, 'chybí', 'chybí')} ${count(n, NOUNS.flagstone)}.`, `${countEn(n, NOUNS.flagstone)} ${n === 1 ? 'is' : 'are'} still missing.`),
    answer,
    slips: [
      slip(laid, 'Tolik dlaždic už leží. Spočítej prázdná místa.', 'That many are already in place. Count the empty spots.'),
      slip(width * height, 'Tolik dlaždic má celý dvorek. Modré už ale leží.', 'The whole yard has that many. But the blue ones are already there.'),
      slip(answer + 1, 'Jedno prázdné místo se tu počítalo dvakrát.', 'One empty spot was counted twice.'),
      slip(answer - 1, 'Jedno prázdné místo se ztratilo. Počítej po řádcích.', 'One empty spot got lost. Count row by row.'),
      slip(answer + 2, 'Těsně vedle. Počítej prázdná místa po řádcích.', 'Very close. Count the empty spots row by row.'),
    ],
    hints: [
      say('Hledej prázdná místa. Projdi řádek po řádku.', 'Look for empty spots. Go row by row.'),
      empty.length > 1
        ? say(`V řádcích chybí postupně ${listed(empty, 'a')}. Kolik je to dohromady?`, `The rows miss ${listed(empty, 'and')}. How many is that together?`)
        : say('Všechna prázdná místa jsou v jednom řádku.', 'All the empty spots are in one row.'),
    ],
    solution: empty.length > 1 ? say(`${plus(empty)} = ${answer}.`, `${plus(empty)} = ${answer}.`) : say(`${verb(answer, 'Chybí', 'Chybí')} ${answer}.`, `${answer} ${answer === 1 ? 'is' : 'are'} missing.`),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 2: all the way round
// ---------------------------------------------------------------------------------------------

/** Squares that lie at the edge: what comes out when a child counts squares instead of sides. */
const edgeSquares = (cells: readonly Cell[]): number => {
  const filled = new Set(cells.map(at));
  return cells.filter(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !filled.has(at([x + (dx as number), y + (dy as number)])))).length;
};

const roundSlips = (cells: readonly Cell[], sides: readonly number[], thing: [string, string]): Problem['slips'] => {
  const answer = sum(sides);
  return [
    slip(cells.length, `To je počet čtverečků uvnitř. ${thing[0]} vede po okraji.`, `That is the number of squares inside. ${thing[1]} runs along the edge.`),
    sides.length === 4 && slip(answer / 2, 'To jsou jen dvě strany. Obejdi to celé dokola.', 'Those are only two sides. Go all the way round.'),
    edgeSquares(cells) !== cells.length && slip(edgeSquares(cells), 'Tohle jsou čtverečky u okraje. Počítej jejich vnější strany.', 'Those are the squares at the edge. Count their outer sides.'),
    slip(answer - (sides[sides.length - 1] as number), 'Poslední strana tu chybí. Dojdi až na začátek.', 'The last side is missing. Go all the way back to the start.'),
    slip(answer - 1, 'Jeden dílek se ztratil. Označ si, kde začínáš.', 'One piece got lost. Mark where you start.'),
    slip(answer + 1, 'Jeden dílek se tu počítal dvakrát. Označ si, kde začínáš.', 'One piece was counted twice. Mark where you start.'),
    slip(answer + 2, 'Těsně vedle. Obejdi okraj ještě jednou.', 'Very close. Go round the edge once more.'),
  ];
};

function fence(rng: Rng): Problem {
  const plain = chance(rng, 0.35);
  const [width, height] = plain
    ? rng.pick([[4, 3], [5, 3], [6, 2], [5, 2], [6, 3], [4, 4], [5, 4], [3, 3], [7, 2]] as const)
    : rng.pick([[4, 3], [5, 3], [4, 4], [5, 4], [3, 4], [6, 3], [3, 3]] as const);
  const cells = bitten(rng, width, height, plain ? 0 : rng.int(1, 2));
  const sides = wayRound(cells);
  const answer = sum(sides);
  return {
    key: `plot ${shapeKey(cells)}`,
    story: t('Kolem záhonu povede plot. Jeden dílek je dlouhý jako strana čtverečku.', 'A fence will run round the flower bed. One piece is as long as the side of a square.'),
    prompt: t(`Kolik ${many(NOUNS.unitSide)} bude mít celý plot?`, 'How many pieces will the whole fence have?'),
    figure: framed(cells, width, height, { outline: true }),
    claim: (n) => t(`Celý plot má ${count(n, NOUNS.unitSide, 'acc')}.`, `The whole fence has ${n} pieces.`),
    answer,
    slips: roundSlips(cells, sides, ['Plot', 'The fence']),
    hints: [
      say('Obejdi záhon dokola po okraji a počítej dílky. Zapamatuj si, kde začínáš.', 'Go round the bed along the edge and count the pieces. Remember where you start.'),
      sides.length === 4
        ? say(`Nahoře ${verb(width, 'je', 'jsou')} ${count(width, NOUNS.unitSide)}, vpravo ${height}. Strany naproti jsou stejně dlouhé.`, `There are ${width} pieces at the top and ${height} on the right. The opposite sides are equally long.`)
        : say(`Strany mají popořadě ${listed(sides, 'a')}. Sečti ta čísla.`, `The sides in order have ${listed(sides, 'and')}. Add them.`),
    ],
    solution: say(`${plus(sides)} = ${answer}.`, `${plus(sides)} = ${answer}.`),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 3: half squares, two shapes, the border in centimetres
// ---------------------------------------------------------------------------------------------

type Half = NonNullable<GridFigure['halves']>[number];

/** A body with a roof, a keel or pointed ends: houses, boats, fish and rockets. */
function pointed(rng: Rng): { cells: Cell[]; halves: Half[]; width: number; height: number } {
  const w = rng.pick([2, 4, 4, 3, 5]);
  const h = rng.int(1, 3);
  const cells: Cell[] = [];
  const halves: Half[] = [];
  const parts = rng.shuffle(['roof', 'keel', 'sides'] as const).slice(0, rng.pick([1, 1, 2, 2, 3]));
  const fill = (x0: number, x1: number, y: number): void => {
    for (let x = x0; x <= x1; x++) cells.push([x, y]);
  };
  for (let y = 0; y < h; y++) fill(0, w - 1, y);
  if (parts.includes('roof')) {
    // One row: ◢██◣, two rows on a wide body: a pointed roof.
    const rows = w === 4 && rng.next() < 0.5 ? 2 : 1;
    for (let i = 0; i < rows; i++) {
      halves.push({ x: i, y: -1 - i, corner: 'br' }, { x: w - 1 - i, y: -1 - i, corner: 'bl' });
      fill(i + 1, w - 2 - i, -1 - i);
    }
  }
  if (parts.includes('keel')) {
    halves.push({ x: 0, y: h, corner: 'tr' }, { x: w - 1, y: h, corner: 'tl' });
    fill(1, w - 2, h);
  }
  if (parts.includes('sides')) {
    if (h >= 2) halves.push({ x: -1, y: 0, corner: 'br' }, { x: -1, y: 1, corner: 'tr' }, { x: w, y: 0, corner: 'bl' }, { x: w, y: 1, corner: 'tl' });
    else halves.push({ x: -1, y: 0, corner: 'tr' }, { x: w, y: 0, corner: 'tl' });
  }
  const xs = [...cells.map(([x]) => x), ...halves.map((half) => half.x)];
  const ys = [...cells.map(([, y]) => y), ...halves.map((half) => half.y)];
  const [x0, y0] = [Math.min(...xs) - 1, Math.min(...ys) - 1];
  return {
    cells: shift(cells, -x0, -y0),
    halves: halves.map((half) => ({ ...half, x: half.x - x0, y: half.y - y0 })),
    width: Math.max(...xs) - x0 + 2,
    height: Math.max(...ys) - y0 + 2,
  };
}

function halfSquares(rng: Rng): Problem {
  let { cells, halves, width, height } = pointed(rng);
  while (height > 7) ({ cells, halves, width, height } = pointed(rng));
  const full = cells.length;
  const pairs = halves.length / 2;
  const answer = full + pairs;
  return {
    key: `půlky ${full}+${halves.length} ${width}x${height}`,
    prompt: t('Kolik čtverečků zabírá modrý obrazec?', 'How many squares does the blue shape cover?'),
    figure: { kind: 'grid', width, height, cells, halves },
    claim: (n) => t(`Modrý obrazec zabírá ${count(n, NOUNS.tile, 'acc')}.`, `The blue shape covers ${countEn(n, NOUNS.tile)}.`),
    answer,
    slips: [
      slip(full + halves.length, 'Půlky se tu počítaly jako celé. Dvě půlky jsou jeden čtvereček.', 'The halves were counted as whole ones. Two halves make one square.'),
      slip(full, 'Zapomnělo se na půlky.', 'The halves were forgotten.'),
      slip(answer + 1, 'Těsně vedle. Přepočítej celé čtverečky a pak dvojice půlek.', 'Very close. Count the full squares again and then the pairs of halves.'),
      slip(answer - 1, 'Těsně vedle. Přepočítej celé čtverečky a pak dvojice půlek.', 'Very close. Count the full squares again and then the pairs of halves.'),
      slip(answer + 2, 'Těsně vedle. Přepočítej celé čtverečky a pak dvojice půlek.', 'Very close. Count the full squares again and then the pairs of halves.'),
    ],
    hints: [
      say('Spočítej nejdřív celé čtverečky. Co dají dohromady dvě půlky?', 'Count the full squares first. What do two halves make together?', {
        kind: 'grid', width: 5, height: 1, cells: [[4, 0]], halves: [{ x: 0, y: 0, corner: 'bl' }, { x: 2, y: 0, corner: 'tr' }],
      }),
      say(
        `Celých čtverečků je ${full} a půlek ${halves.length}. Půlky spoj po dvou.`,
        `There are ${full} full squares and ${halves.length} halves. Join the halves in twos.`,
      ),
    ],
    solution: say(
      `${capital(from(halves.length))} ${halves.length} půlek ${verb(pairs, 'je', 'jsou')} ${count(pairs, NOUNS.tile)}. ${full} + ${pairs} = ${answer}.`,
      `${halves.length} halves make ${countEn(pairs, NOUNS.tile)}. ${full} + ${pairs} = ${answer}.`,
    ),
  };
}

function difference(rng: Rng): Problem {
  for (;;) {
    const [w1, h1] = rng.pick([[4, 4], [4, 5], [5, 4], [4, 3], [5, 3]] as const);
    const [w2, h2] = rng.pick([[3, 3], [3, 4], [4, 3], [2, 4], [4, 2]] as const);
    const big = bitten(rng, w1, h1, rng.int(0, 2));
    const small = bitten(rng, w2, h2, rng.int(0, 1));
    const answer = big.length - small.length;
    const width = w1 + w2 + 1;
    if (answer < 2 || width > 10) continue;
    const height = Math.max(h1, h2);
    const blueLeft = chance(rng, 0.5);
    const [a, b] = [rowSizes(big), rowSizes(small)];
    return {
      key: `rozdíl ${shapeKey(big)} ${shapeKey(small)}`,
      prompt: t('O kolik čtverečků je modrý záhon větší než oranžový?', 'How many squares bigger is the blue bed than the orange one?'),
      figure: {
        kind: 'grid',
        width,
        height,
        cells: shift(big, blueLeft ? 0 : w2 + 1, height - h1),
        second: shift(small, blueLeft ? w1 + 1 : 0, height - h2),
      },
      claim: (n) => t(`Modrý záhon je o ${count(n, NOUNS.tile, 'acc')} větší.`, `The blue bed is ${countEn(n, NOUNS.tile)} bigger.`),
      answer,
      slips: [
        slip(big.length + small.length, 'Tolik mají oba dohromady. Hledáš rozdíl.', 'That is both together. You are looking for the difference.'),
        slip(big.length, 'To je velikost modrého záhonu.', 'That is the size of the blue bed.'),
        slip(small.length, 'To je velikost oranžového záhonu.', 'That is the size of the orange bed.'),
        slip(answer + 1, 'Těsně vedle. Přepočítej oba záhony po řádcích.', 'Very close. Count both beds again row by row.'),
        slip(answer - 1, 'Těsně vedle. Přepočítej oba záhony po řádcích.', 'Very close. Count both beds again row by row.'),
      ],
      hints: [
        say('Kolik čtverečků má každý záhon? Počítej po řádcích.', 'How many squares does each bed have? Count row by row.'),
        say(`Modrý: ${plus(a)}. Oranžový: ${plus(b)}. Který je větší a o kolik?`, `Blue: ${plus(a)}. Orange: ${plus(b)}. Which one is bigger and by how many?`),
      ],
      solution: say(
        `Modrý má ${big.length}, oranžový ${small.length}. ${big.length} − ${small.length} = ${answer}.`,
        `The blue one has ${big.length}, the orange one ${small.length}. ${big.length} − ${small.length} = ${answer}.`,
      ),
    };
  }
}

function border(rng: Rng): Problem {
  const [width, height] = rng.pick([[5, 4], [6, 3], [5, 3], [4, 4], [6, 4], [4, 5]] as const);
  const cells = bitten(rng, width, height, rng.int(1, 3));
  const sides = wayRound(cells);
  const answer = sum(sides);
  return {
    key: `obvod ${shapeKey(cells)}`,
    story: t('Strana každého čtverečku měří 1 cm.', 'The side of every square is 1 cm long.'),
    prompt: t('Kolik centimetrů měří obvod modrého obrazce?', 'How many centimetres is it all the way round the blue shape?'),
    figure: framed(cells, width, height),
    claim: (n) => t(`Obvod modrého obrazce měří ${num(n)} cm.`, `The perimeter of the blue shape is ${num(n)} cm.`),
    answer,
    unit: 'cm',
    slips: roundSlips(cells, sides, ['Obvod', 'The perimeter']),
    hints: [
      say('Obvod je celá cesta kolem dokola. Projeď ji v duchu prstem.', 'The perimeter is the whole way round. Follow it with your finger in your mind.', framed(cells, width, height, { outline: true })),
      say(`Strany měří popořadě ${listed(sides, 'a')} cm. Sečti to.`, `The sides in order are ${listed(sides, 'and')} cm long. Add them.`),
    ],
    solution: say(`${plus(sides)} = ${answer}.`, `${plus(sides)} = ${answer}.`, framed(cells, width, height, { outline: true })),
  };
}

/** The way round is known, one side is not. */
function otherSide(rng: Rng): Problem {
  if (chance(rng, 0.4)) {
    const side = rng.int(3, 12);
    const round = side * 4;
    return {
      key: `čtverec obvod ${round}`,
      story: t(`Záhon má tvar čtverce. Plot kolem něj měří ${round} m.`, `A flower bed is a square. The fence round it is ${round} m long.`),
      prompt: t('Kolik metrů měří jedna strana záhonu?', 'How many metres is one side of the bed?'),
      claim: (n) => t(`Jedna strana záhonu měří ${n} m.`, `One side of the bed is ${n} m long.`),
      answer: side,
      unit: 'm',
      slips: [
        round / 2 !== side && slip(round / 2, 'Tolik měří dvě strany dohromady.', 'That is two sides together.'),
        slip(round - 4, 'Čtyři strany neznamenají o 4 méně. Plot se dělí na čtyři stejné díly.', 'Four sides do not mean 4 less. The fence is split into four equal parts.'),
        slip(side + 1, `Zkouška: 4 · ${side + 1} = ${4 * (side + 1)}. Plot má ale ${round} m.`, `Check it: 4 · ${side + 1} = ${4 * (side + 1)}. But the fence is ${round} m long.`),
        slip(side - 1, `Zkouška: 4 · ${side - 1} = ${4 * (side - 1)}. Plot má ale ${round} m.`, `Check it: 4 · ${side - 1} = ${4 * (side - 1)}. But the fence is ${round} m long.`),
      ],
      hints: [
        say('Kolik stran má čtverec? Jsou všechny stejně dlouhé?', 'How many sides does a square have? Are they all equally long?', { kind: 'shape', shape: 'square', sides: ['?', '?', '?', '?'] }),
        say(`Rozděl ${round} m na čtyři stejné díly.`, `Split ${round} m into four equal parts.`),
      ],
      solution: say(`${round} : 4 = ${side}.`, `${round} : 4 = ${side}.`, { kind: 'shape', shape: 'square', sides: [side, side, side, side].map(String) }),
    };
  }
  const short = rng.int(2, 6);
  const long = short + rng.int(1, 6);
  const round = 2 * (short + long);
  const askShort = chance(rng, 0.6);
  const [known, answer] = askShort ? [long, short] : [short, long];
  const [name, nameEn] = askShort ? ['kratší', 'shorter'] : ['delší', 'longer'];
  const [other, otherEn] = askShort ? ['Delší', 'longer'] : ['Kratší', 'shorter'];
  const picture = (value: string): Problem['figure'] => ({ kind: 'shape', shape: 'rectangle', sides: askShort ? [String(long), value, String(long), value] : [value, String(short), value, String(short)] });
  return {
    key: `obdélník obvod ${round}, ${known}`,
    story: t(`Plot kolem obdélníkového záhonu měří ${round} m. ${other} strana záhonu měří ${known} m.`, `The fence round a rectangular bed is ${round} m long. The ${otherEn} side of the bed is ${known} m.`),
    prompt: t(`Kolik metrů měří ${name} strana?`, `How many metres is the ${nameEn} side?`),
    claim: (n) => t(`${name === 'kratší' ? 'Kratší' : 'Delší'} strana měří ${n} m.`, `The ${nameEn} side is ${n} m long.`),
    answer,
    unit: 'm',
    slips: [
      slip(2 * answer, `Tolik měří obě ${name} strany dohromady.`, `That is both ${nameEn} sides together.`),
      slip(round - known, 'Odečetla se jen jedna strana. Naproti je ještě jedna stejná.', 'Only one side was taken away. There is an equal one opposite.'),
      slip(round / 2, `To je ${other.toLowerCase()} a ${name} strana dohromady.`, `That is the ${otherEn} and the ${nameEn} side together.`),
      slip(answer + 1, `Zkouška: ${known} + ${answer + 1} + ${known} + ${answer + 1} = ${round + 2}. Plot má ale ${round} m.`, `Check it: ${known} + ${answer + 1} + ${known} + ${answer + 1} = ${round + 2}. But the fence is ${round} m long.`),
      slip(answer - 1, `Zkouška: ${known} + ${answer - 1} + ${known} + ${answer - 1} = ${round - 2}. Plot má ale ${round} m.`, `Check it: ${known} + ${answer - 1} + ${known} + ${answer - 1} = ${round - 2}. But the fence is ${round} m long.`),
    ],
    hints: [
      say('Nakresli si obdélník. Které strany jsou stejně dlouhé?', 'Draw a rectangle. Which sides are equally long?', picture('?') as NonNullable<Problem['figure']>),
      say(
        `Dvě ${other.toLowerCase()} strany měří dohromady ${2 * known} m. Kolik zbývá na ty dvě ${name}?`,
        `The two ${otherEn} sides are ${2 * known} m together. How much is left for the two ${nameEn} ones?`,
      ),
    ],
    solution: say(
      `${round} − ${2 * known} = ${2 * answer} a ${2 * answer} : 2 = ${answer}.`,
      `${round} − ${2 * known} = ${2 * answer} and ${2 * answer} : 2 = ${answer}.`,
      picture(String(answer)) as NonNullable<Problem['figure']>,
    ),
  };
}
