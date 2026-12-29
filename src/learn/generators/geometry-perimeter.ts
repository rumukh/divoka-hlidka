/** geometry.perimeter: the way round a shape from the lengths of its sides, and back from the perimeter to a side. */

import { glue, num } from '../czech';
import type { Generator, PolygonFigure, Rng, Text, Tier } from '../types';
import { asked, bars, chance, piece, pose, range, row, same, say, slip, sum, t, weighted } from './kit';
import type { Problem, Slip } from './kit';

const SKILL = 'geometry.perimeter';

export const perimeter: Generator = (tier, mechanic, rng) => pose(SKILL, tier, mechanic, rng, { max: tier === 1 ? 160 : 999, ...problem(tier, rng) });

const problem = (tier: Tier, rng: Rng): Problem =>
  tier === 1
    ? around(rng, anyShape(rng), 'all')
    : tier === 2
      ? around(rng, squareOrRectangle(rng), 'needed')
      : weighted(rng, [[sideOfSquare, 2], [sideOfRectangle, 3], [sideOfTriangle, 2], [withGate, 2], [corner, 3], [sideOfCorner, 3], [tee, 2], [stairs, 1]])(rng);

// ---------------------------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------------------------

type Corner = [number, number];
type Measure = 'cm' | 'm' | 'mm';

interface Kind {
  /** "Jaký obvod má čtverec?", "Obvod čtverce je …" */
  nom: string;
  gen: string;
  en: string;
  /** "čtvercová zahrada" without its ending, "a square garden" */
  adjective?: string;
  adjectiveEn?: string;
}
const TRIANGLE: Kind = { nom: 'trojúhelník', gen: 'trojúhelníku', en: 'triangle', adjective: 'trojúhelníkov', adjectiveEn: 'triangular' };
const RECTANGLE: Kind = { nom: 'obdélník', gen: 'obdélníku', en: 'rectangle', adjective: 'obdélníkov', adjectiveEn: 'rectangular' };
const SQUARE: Kind = { nom: 'čtverec', gen: 'čtverce', en: 'square', adjective: 'čtvercov', adjectiveEn: 'square' };
const FOUR_SIDES: Kind = { nom: 'čtyřúhelník', gen: 'čtyřúhelníku', en: 'quadrilateral' };
const COMPOUND: Kind = { nom: 'tvar', gen: 'tvaru', en: 'shape' };

/** "čtvercovou " with the ending `ou`; nothing when there is no such word. */
const shaped = ({ adjective }: Kind, ending: string): string => (adjective ? `${adjective}${ending} ` : '');
const shapedEn = ({ adjectiveEn }: Kind): string => (adjectiveEn ? `${adjectiveEn} ` : '');

interface Shape {
  kind: Kind;
  corners: Corner[];
  /** `sides[i]` leads from corner i to the next one. */
  sides: number[];
}

/** By its three sides, the last one lying below. */
export const triangle = (left: number, right: number, base: number): Shape => {
  const x = (left ** 2 - right ** 2 + base ** 2) / (2 * base);
  const top = Math.sqrt(left ** 2 - x ** 2);
  return { kind: TRIANGLE, corners: [[0, 0], [Math.round(x * 100) / 100, -Math.round(top * 100) / 100], [base, 0]], sides: [left, right, base] };
};

const rectangle = (width: number, height: number): Shape => ({
  kind: width === height ? SQUARE : RECTANGLE,
  corners: [[0, 0], [width, 0], [width, height], [0, height]],
  sides: [width, height, width, height],
});

/** A triangle that is not too flat to be drawn. */
function anyTriangle(rng: Rng, longest: number): Shape {
  for (;;) {
    const [left, right, base] = [rng.int(4, longest), rng.int(4, longest), rng.int(6, longest)];
    const shape = triangle(left, right, base);
    const [x, y] = shape.corners[1] as Corner;
    if (left + right > base + 1 && -y > base * 0.4 && x > base * 0.12 && x < base * 0.88) return shape;
  }
}

function anyRectangle(rng: Rng, low: number, high: number): Shape {
  for (;;) {
    const [width, height] = [rng.int(low, high), rng.int(low, high)];
    if (width !== height && Math.max(width, height) < 2.6 * Math.min(width, height)) return rectangle(width, height);
  }
}

/** A square and half a rectangle beside it: the slanting side of 3, 4, 5 is a whole number. */
function leaning(rng: Rng): Shape {
  const k = rng.int(1, 3);
  const top = rng.int(3 + k, 12);
  return turned({ kind: FOUR_SIDES, corners: [[0, 0], [top, 0], [top + 3 * k, 4 * k], [0, 4 * k]], sides: [top, 5 * k, top + 3 * k, 4 * k] }, chance(rng, 0.5), false);
}

const anyShape = (rng: Rng): Shape =>
  weighted(rng, [[() => anyTriangle(rng, 15), 5], [() => anyRectangle(rng, 3, 18), 3], [() => leaning(rng), 2], [() => square(rng.int(3, 15)), 1]])();

const square = (side: number): Shape => rectangle(side, side);

const squareOrRectangle = (rng: Rng): Shape => (chance(rng, 0.4) ? square(rng.int(6, 40)) : anyRectangle(rng, 5, 40));

/** Mirrored to the left or upside down; the corners still run clockwise. */
function turned({ kind, corners, sides }: Shape, left: boolean, down: boolean): Shape {
  const moved = corners.map(([x, y]): Corner => [left ? 0 - x : x, down ? 0 - y : y]);
  if (left === down) return { kind, corners: moved, sides };
  const last = sides.length - 1;
  return { kind, corners: moved.reverse(), sides: range(0, last).map((i) => sides[(2 * last - i) % sides.length] as number) };
}

/** The shape with some of its lengths; `ask` is the side with the question mark. */
function picture({ corners, sides }: Shape, unit: Measure | '', known: readonly number[], { ask, mark }: { ask?: number; mark?: readonly number[] } = {}): PolygonFigure {
  return {
    kind: 'polygon',
    corners,
    sides: sides.map((length, i) => (i === ask ? '?' : known.includes(i) ? glue(`${length} ${unit}`.trim()) : '')),
    ...(mark ? { mark: mark.slice() } : {}),
  };
}

// ---------------------------------------------------------------------------------------------
// Tiers 1 and 2: once round
// ---------------------------------------------------------------------------------------------

/** Why somebody wants to know. `four` is said only of squares and rectangles. */
const ERRANDS: readonly { unit: Measure; four?: boolean; story: (kind: Kind) => Text; prompt: Text; claim: (length: string) => Text }[] = [
  {
    unit: 'm',
    story: (kind) => t(`Buřt oběhne ${shaped(kind, 'ou')}zahradu u pošty jednou dokola.`, `Buřt runs once round the ${shapedEn(kind)}garden of the post office.`),
    prompt: t('Kolik metrů uběhne?', 'How many metres does he run?'),
    claim: (n) => t(`Uběhne ${n}.`, `He runs ${n}.`),
  },
  {
    unit: 'm',
    story: (kind) => t(`Razítko staví plot kolem celé ${shaped(kind, 'é')}zahrady.`, `Razítko is building a fence all round the ${shapedEn(kind)}garden.`),
    prompt: t('Kolik metrů plotu potřebuje?', 'How many metres of fence does he need?'),
    claim: (n) => t(`Potřebuje ${n} plotu.`, `He needs ${n} of fence.`),
  },
  {
    unit: 'cm',
    four: true,
    story: (kind) => t(`Pytlík převáže ${shaped(kind, 'ý')}balík provázkem jednou dokola. Na obrázku je balík shora.`, `Pytlík ties a string once round a ${shapedEn(kind)}parcel. The picture shows it from above.`),
    prompt: t('Kolik centimetrů provázku to je bez uzlu?', 'How many centimetres of string is that without the knot?'),
    claim: (n) => t(`Bez uzlu je to ${n} provázku.`, `Without the knot that is ${n} of string.`),
  },
  {
    unit: 'cm',
    four: true,
    story: (kind) => t(`Klára lepí barevnou pásku po celém okraji ${shaped(kind, 'é')}obálky.`, `Klára sticks coloured tape all along the edge of a ${shapedEn(kind)}envelope.`),
    prompt: t('Kolik centimetrů pásky potřebuje?', 'How many centimetres of tape does she need?'),
    claim: (n) => t(`Potřebuje ${n} pásky.`, `She needs ${n} of tape.`),
  },
  {
    unit: 'mm',
    four: true,
    story: (kind) => t(`Kolem celé ${shaped(kind, 'é')}známky vede tenký rámeček.`, `A thin frame runs all round a ${shapedEn(kind)}stamp.`),
    prompt: t('Kolik milimetrů měří rámeček dokola?', 'How many millimetres does the frame measure all round?'),
    claim: (n) => t(`Rámeček měří dokola ${n}.`, `The frame measures ${n} all round.`),
  },
];

const withUnit = (n: number, unit: Measure): string => `${num(n)} ${unit}`;

/** Wrong ways round, the most common ones first. */
function detours({ kind, sides }: Shape, unit: Measure): Slip[] {
  const total = sum(sides);
  const [a, b] = sides as [number, number];
  const missing = (side: number): Slip => slip(total - side, `Tady chybí jedna strana, a to ${side} ${unit}.`, `One side is missing here: ${side} ${unit}.`);
  const twice = (side: number): Slip => slip(total + side, `Strana ${side} ${unit} je tu jednou navíc.`, `The side of ${side} ${unit} is counted once too often.`);
  const recount = [10, -10].map((off) => slip(total + off, 'Přepočítej ten součet ještě jednou.', 'Check the sum once more.'));
  if (kind !== RECTANGLE && kind !== SQUARE) return [missing(sides.at(-1) as number), twice(a), missing(a), ...recount, missing(b), twice(b)];
  return [
    slip(a + b, `To jsou jen dvě strany. ${kind === SQUARE ? 'Čtverec' : 'Obdélník'} má čtyři.`, `Those are only two sides. A ${kind.en} has four.`),
    slip(a * b, 'Tohle je obsah, tedy to, co je uvnitř. Obvod je cesta dokola.', 'That is the area, what is inside. The perimeter is the way round.'),
    missing(Math.min(a, b)),
    twice(Math.max(a, b)),
    missing(Math.max(a, b)),
    ...recount,
  ];
}

function around(rng: Rng, shape: Shape, written: 'all' | 'needed'): Problem {
  const { kind, sides } = shape;
  const four = kind === SQUARE || kind === RECTANGLE;
  const [a, b] = sides as [number, number];
  const longest = Math.max(...sides);
  const errands = ERRANDS.filter((each) => (four || !each.four) && (each.unit === 'mm') === longest > 24 && (each.unit !== 'm' || longest > 7));
  const told = errands.length > 0 && chance(rng, written === 'all' ? 0.35 : 0.5) ? rng.pick(errands) : undefined;
  const unit = told?.unit ?? (longest > 24 ? 'mm' : 'cm');
  const every = range(0, sides.length - 1);
  const known = written === 'all' ? every : kind === SQUARE ? [rng.int(0, 3)] : [rng.pick([0, 2]), rng.pick([1, 3])];
  // Now and then the shape has to be imagined.
  const spoken = written === 'needed' && !told && chance(rng, 0.35);
  const total = sum(sides);
  const show = (more?: Parameters<typeof picture>[3], labels: readonly number[] = every): PolygonFigure => picture(shape, unit, labels, more);
  const half = `${a} + ${b} = ${a + b}`;
  const [front, last] = [sides.slice(0, -1), sides.at(-1) as number];
  return {
    key: `${kind.en} ${sides.join(' ')}`,
    ...(told
      ? { story: told.story(kind), prompt: told.prompt, claim: (n: number) => told.claim(withUnit(n, unit)) }
      : spoken
        ? {
            story: kind === SQUARE ? t(`Čtverec má stranu ${a} ${unit}.`, `The side of a square is ${a} ${unit}.`) : t(`Obdélník má strany ${a} ${unit} a ${b} ${unit}.`, `The sides of a rectangle are ${a} ${unit} and ${b} ${unit}.`),
            prompt: t('Jaký má obvod?', 'What is its perimeter?'),
            claim: (n: number) => t(`Jeho obvod je ${withUnit(n, unit)}.`, `Its perimeter is ${withUnit(n, unit)}.`),
          }
        : {
            prompt: t(`Jaký obvod má ${kind.nom}?`, `What is the perimeter of the ${kind.en}?`),
            claim: (n: number) => t(`Obvod ${kind.gen} je ${withUnit(n, unit)}.`, `The perimeter of the ${kind.en} is ${withUnit(n, unit)}.`),
          }),
    ...(spoken ? {} : { figure: show({}, known) }),
    answer: total,
    unit,
    near: [],
    slips: detours(shape, unit),
    hints: [
      written === 'all'
        ? say('Obvod je cesta kolem dokola. Kolik stran při ní projdeš?', 'The perimeter is the way all round. How many sides do you walk along?', show({ mark: every }))
        : kind === SQUARE
          ? say('Čtverec má všechny strany stejně dlouhé. Kolik jich je?', 'All sides of a square are equally long. How many are there?', show({ mark: every }, known))
          : say('Protější strany obdélníku jsou stejně dlouhé. Které dvě tu nemají číslo?', 'Opposite sides of a rectangle are equally long. Which two have no number here?', show({ mark: every.filter((i) => !known.includes(i)) }, known)),
      kind === SQUARE
        ? say(`Dokola jdeš čtyřikrát ${a} ${unit}.`, `All round you walk ${a} ${unit} four times.`, show())
        : kind === RECTANGLE
          ? say(`${half}. To je půlka cesty dokola.`, `${half}. That is half of the way round.`, show({ mark: [0, 1] }))
          : say(`${front.join(' + ')} = ${sum(front)}. Zbývá ještě jedna strana.`, `${front.join(' + ')} = ${sum(front)}. There is one more side.`, show({ mark: [front.length] })),
    ],
    solution:
      kind === SQUARE
        ? say(`4 · ${a} = ${total}. Obvod je ${withUnit(total, unit)}.`, `4 · ${a} = ${total}. The perimeter is ${withUnit(total, unit)}.`, show())
        : kind === RECTANGLE
          ? say(`${half} a 2 · ${a + b} = ${total}. Obvod je ${withUnit(total, unit)}.`, `${half} and 2 · ${a + b} = ${total}. The perimeter is ${withUnit(total, unit)}.`, show())
          : say(`${sum(front)} + ${last} = ${total}. Obvod je ${withUnit(total, unit)}.`, `${sum(front)} + ${last} = ${total}. The perimeter is ${withUnit(total, unit)}.`, show()),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 3: from the perimeter to a side
// ---------------------------------------------------------------------------------------------

/** The side with the question mark. */
const theSide = (unit: Measure): Pick<Problem, 'prompt' | 'claim' | 'unit' | 'near'> => ({
  prompt: t('Jak dlouhá je strana s otazníkem?', 'How long is the side with the question mark?'),
  claim: (n) => t(`Strana s otazníkem měří ${withUnit(n, unit)}.`, `The side with the question mark measures ${withUnit(n, unit)}.`),
  unit,
  near: [],
});

function sideOfSquare(rng: Rng): Problem {
  const side = rng.int(6, 25);
  const total = 4 * side;
  const shape = square(side);
  const parcel = chance(rng, 0.5);
  const every = range(0, 3);
  const check = (value: number): Slip => slip(value, `Zkouška: 4 · ${value} = ${4 * value}. Má ale vyjít ${total}.`, `Check it: 4 · ${value} = ${4 * value}. But it should make ${total}.`);
  return {
    ...theSide('cm'),
    key: `strana čtverce ${total}`,
    story: parcel
      ? t(`Kolem čtvercového balíku vede jednou provázek. Bez uzlu měří ${total} cm.`, `A string runs once round a square parcel. Without the knot it measures ${total} cm.`)
      : t(`Obvod čtverce je ${total} cm.`, `The perimeter of a square is ${total} cm.`),
    figure: picture(shape, 'cm', [], { ask: rng.int(0, 3) }),
    answer: side,
    slips: [
      slip(total / 2, 'Tohle je půlka obvodu, tedy dvě strany dohromady.', 'That is half of the perimeter, two sides together.'),
      check(side + 1),
      total % 3 === 0 && slip(total / 3, 'Čtverec má čtyři strany, ne tři.', 'A square has four sides, not three.'),
      check(side - 1),
      check(side - 2),
      slip(total - 4, 'Obvod se tu nedělí na čtyři díly, jen se od něj odečítá.', 'The perimeter is not divided into four parts here, something is only taken away.'),
    ],
    hints: [
      say('Obvod tvoří čtyři stejně dlouhé strany.', 'The perimeter is made of four sides of the same length.', picture(shape, 'cm', [], { mark: every })),
      say(`Rozděl ${total} cm na čtyři stejné díly.`, `Divide ${total} cm into four equal parts.`, bars(row(same(4, side, 'ask', '?'), withUnit(total, 'cm')))),
    ],
    solution: say(`${total} : 4 = ${side}. Strana měří ${side} cm.`, `${total} : 4 = ${side}. The side measures ${side} cm.`, picture(shape, 'cm', every)),
  };
}

function sideOfRectangle(rng: Rng): Problem {
  const shape = anyRectangle(rng, 4, 24);
  const [a, b] = shape.sides as [number, number];
  const total = 2 * (a + b);
  const ask = rng.int(0, 3);
  const [asks, given] = ask % 2 === 0 ? [a, b] : [b, a];
  const known = (ask + rng.pick([1, 3])) % 4;
  const garden = chance(rng, 0.5) && given > 6;
  const unit = garden ? 'm' : 'cm';
  const half = a + b;
  return {
    ...theSide(unit),
    key: `strana obdélníku ${total} ${given}`,
    story: garden
      ? t(`Kolem poštovní zahrady vede plot dlouhý ${total} m. Zahrada má tvar obdélníku.`, `A fence of ${total} m runs round the garden of the post office. The garden is a rectangle.`)
      : t(`Obvod obdélníku je ${total} cm.`, `The perimeter of a rectangle is ${total} cm.`),
    figure: picture(shape, unit, [known], { ask }),
    answer: asks,
    slips: [
      slip(total - 2 * given, 'Tolik měří obě chybějící strany dohromady. Ještě to vyděl dvěma.', 'Both missing sides together measure that much. Divide it by two.'),
      slip(total - given, `Strany po ${given} ${unit} jsou tam dvě, a ještě jedna další chybí.`, `There are two sides of ${given} ${unit}, and one more is missing.`),
      slip(half, `Tolik je půlka obvodu. Ještě od ní odečti ${given}.`, `That is half of the perimeter. Take away ${given} from it.`),
      ...[-1, 1, -2, 2].map((off) => slip(asks + off, `Zkouška: ${given} + ${asks + off} = ${half + off}. Půlka obvodu je ale ${half}.`, `Check it: ${given} + ${asks + off} = ${half + off}. But half of the perimeter is ${half}.`)),
    ],
    hints: [
      say('Dvě sousední strany dají dohromady půlku obvodu. Kolik to je?', 'Two neighbouring sides make half of the perimeter. How much is that?', picture(shape, unit, [known], { ask, mark: [known, ask] })),
      say(`${total} : 2 = ${half}. Od toho odečti stranu, kterou znáš.`, `${total} : 2 = ${half}. Take away the side you know.`, bars(row([piece(given), asked(asks)], String(half)))),
    ],
    solution: say(`${total} : 2 = ${half} a ${half} − ${given} = ${asks}. Strana měří ${asks} ${unit}.`, `${total} : 2 = ${half} and ${half} − ${given} = ${asks}. The side measures ${asks} ${unit}.`, picture(shape, unit, range(0, 3))),
  };
}

function sideOfTriangle(rng: Rng): Problem {
  const shape = anyTriangle(rng, 16);
  const total = sum(shape.sides);
  const ask = rng.int(0, 2);
  const [first, second] = [(ask + 1) % 3, (ask + 2) % 3];
  const [a, b, side] = [first, second, ask].map((i) => shape.sides[i]) as [number, number, number];
  return {
    ...theSide('cm'),
    key: `strana trojúhelníku ${total} ${a} ${b}`,
    story: t(`Obvod trojúhelníku je ${total} cm.`, `The perimeter of a triangle is ${total} cm.`),
    figure: picture(shape, 'cm', [first, second], { ask }),
    answer: side,
    slips: [
      slip(a + b, 'To jsou jen obě známé strany dohromady.', 'That is only the two known sides together.'),
      slip(total - a, `Ještě je potřeba odečíst stranu ${b} cm.`, `The side of ${b} cm still has to be taken away.`),
      ...[-1, 1].map((off) => slip(side + off, `Zkouška: ${a} + ${b} + ${side + off} = ${total + off}. Obvod je ale ${total} cm.`, `Check it: ${a} + ${b} + ${side + off} = ${total + off}. But the perimeter is ${total} cm.`)),
      slip(total - b, `Ještě je potřeba odečíst stranu ${a} cm.`, `The side of ${a} cm still has to be taken away.`),
      slip(side - 2, `Zkouška: ${a} + ${b} + ${side - 2} = ${total - 2}. Obvod je ale ${total} cm.`, `Check it: ${a} + ${b} + ${side - 2} = ${total - 2}. But the perimeter is ${total} cm.`),
    ],
    hints: [
      say('Kolik měří dohromady obě strany, které znáš?', 'How much do the two sides you know measure together?', picture(shape, 'cm', [first, second], { ask, mark: [first, second] })),
      say(`${a} + ${b} = ${a + b}. Kolik zbývá do ${total}?`, `${a} + ${b} = ${a + b}. How much is missing to ${total}?`, bars(row([piece(a), piece(b), asked(side)], String(total)))),
    ],
    solution: say(`${total} − ${a + b} = ${side}. Strana měří ${side} cm.`, `${total} − ${a + b} = ${side}. The side measures ${side} cm.`, picture(shape, 'cm', range(0, 2))),
  };
}

/** A fence with a gap for the gate. */
function withGate(rng: Rng): Problem {
  const shape = chance(rng, 0.3) ? square(rng.int(8, 25)) : anyRectangle(rng, 8, 30);
  const [a, b] = shape.sides as [number, number];
  const gate = rng.int(2, 4);
  const total = 2 * (a + b);
  const known = shape.kind === SQUARE ? [rng.int(0, 3)] : [rng.pick([0, 2]), rng.pick([1, 3])];
  const every = range(0, 3);
  const [whole, wholeEn] = shape.kind === SQUARE ? [`4 · ${a} = ${total}`, `4 · ${a} = ${total}`] : ['a', 'and'].map((and) => `${a} + ${b} = ${a + b} ${and} 2 · ${a + b} = ${total}`);
  return {
    key: `plot ${a} ${b} branka ${gate}`,
    story: t(`Zahrada pošty má tvar ${shape.kind.gen}. Kolem ní vede plot, jen pro branku zůstaly volné ${gate} metry.`, `The garden of the post office is a ${shape.kind.en}. A fence runs round it, but ${gate} metres are left for the gate.`),
    prompt: t('Kolik metrů měří plot?', 'How many metres does the fence measure?'),
    claim: (n) => t(`Plot měří ${num(n)} m.`, `The fence measures ${num(n)} m.`),
    figure: picture(shape, 'm', known),
    answer: total - gate,
    unit: 'm',
    near: [],
    slips: [
      slip(total, `Tohle je celý obvod. Na brance ale plot není, takže odečti ${gate}.`, `That is the whole perimeter. But there is no fence at the gate, so take away ${gate}.`),
      slip(a + b - gate, 'Tady jsou jen dvě strany zahrady.', 'Those are only two sides of the garden.'),
      slip(total + gate, 'Na brance plot není, takže se odečítá, ne přičítá.', 'There is no fence at the gate, so you take away instead of adding.'),
      slip(total - gate - b, 'Tady jsou jen tři strany zahrady.', 'Those are only three sides of the garden.'),
      slip(a * b - gate, 'Tohle je obsah zahrady. Plot vede dokola.', 'That is the area of the garden. The fence runs round it.'),
    ],
    hints: [
      say('Nejdřív zjisti obvod celé zahrady. Na branku mysli až potom.', 'First find the perimeter of the whole garden. Think of the gate after that.', picture(shape, 'm', known, { mark: every })),
      say(`${whole}. A co branka?`, `${wholeEn}. And what about the gate?`, picture(shape, 'm', every)),
    ],
    solution: say(`${whole}. Bez branky: ${total} − ${gate} = ${total - gate}. Plot měří ${total - gate} m.`, `${wholeEn}. Without the gate: ${total} − ${gate} = ${total - gate}. The fence measures ${total - gate} m.`, picture(shape, 'm', every)),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 3: shapes made of rectangles
// ---------------------------------------------------------------------------------------------

const BUILT = t('Tvar je složený z obdélníků. Délky jsou v centimetrech.', 'The shape is made of rectangles. The lengths are in centimetres.');

const itsPerimeter: Pick<Problem, 'prompt' | 'claim' | 'unit' | 'near' | 'story'> = {
  story: BUILT,
  prompt: t('Jaký obvod má celý tvar?', 'What is the perimeter of the whole shape?'),
  claim: (n) => t(`Obvod celého tvaru je ${num(n)} cm.`, `The perimeter of the whole shape is ${num(n)} cm.`),
  unit: 'cm',
  near: [],
};

interface Corners {
  shape: Shape;
  /** Places of the sides in `shape`: the two whole ones, and the two pieces opposite to each of them. */
  across: { whole: number; pieces: [number, number] };
  down: { whole: number; pieces: [number, number] };
}

/** An L: a rectangle without one corner. */
function cornerShape(rng: Rng): Corners {
  const [width, height] = [rng.int(8, 14), rng.int(7, 10)];
  const [notchWide, notchHigh] = [rng.int(4, width - 3), rng.int(3, height - 3)];
  const [front, below] = [width - notchWide, height - notchHigh];
  const plain: Shape = {
    kind: COMPOUND,
    corners: [[0, 0], [front, 0], [front, notchHigh], [width, notchHigh], [width, height], [0, height]],
    sides: [front, notchHigh, notchWide, below, width, height],
  };
  const [left, down] = [chance(rng, 0.5), chance(rng, 0.5)];
  // A single mirror turns the order of the sides round.
  const at = (i: number): number => (left === down ? i : (10 - i) % 6);
  return { shape: turned(plain, left, down), across: { whole: at(4), pieces: [at(0), at(2)] }, down: { whole: at(5), pieces: [at(3), at(1)] } };
}

function corner(rng: Rng): Problem {
  const { shape, across, down } = cornerShape(rng);
  const { sides } = shape;
  const length = (i: number): number => sides[i] as number;
  // At most one of the two lengths inside the missing corner is written.
  const inside = rng.int(0, 2);
  const [knownAcross, hiddenAcross] = inside === 1 ? [across.pieces[1], across.pieces[0]] : across.pieces;
  const [knownDown, hiddenDown] = inside === 2 ? [down.pieces[1], down.pieces[0]] : down.pieces;
  const known = [across.whole, down.whole, knownAcross, knownDown];
  const hidden = [hiddenAcross, hiddenDown];
  const [wide, high] = [length(across.whole), length(down.whole)];
  const total = sum(sides);
  const written = sum(known.map(length));
  const found = [`${wide} − ${length(knownAcross)} = ${length(hiddenAcross)}`, `${high} − ${length(knownDown)} = ${length(hiddenDown)}`] as const;
  return {
    ...itsPerimeter,
    key: `roh ${sides.slice().sort((a, b) => a - b).join(' ')}`,
    figure: picture(shape, '', known),
    answer: total,
    slips: [
      slip(written, 'Sečetly se jen popsané strany. K obvodu patří i ty dvě bez čísla.', 'Only the sides with a number were added. The two without one belong to the perimeter, too.'),
      slip(wide * high - length(across.pieces[1]) * length(down.pieces[1]), 'Tohle je obsah, tedy to, co je uvnitř. Obvod je cesta dokola.', 'That is the area, what is inside. The perimeter is the way round.'),
      slip(written + length(hiddenAcross), 'Jedna strana bez čísla tu ještě chybí.', 'One side without a number is still missing here.'),
      slip(total + length(knownAcross), `Strana ${length(knownAcross)} cm je tu jednou navíc.`, `The side of ${length(knownAcross)} cm is counted once too often.`),
      slip(written + length(hiddenDown), 'Jedna strana bez čísla tu ještě chybí.', 'One side without a number is still missing here.'),
      slip(total + 10, 'Přepočítej ten součet ještě jednou.', 'Check the sum once more.'),
    ],
    hints: [
      say('Dvě strany nemají číslo. Spočítej je z těch protějších.', 'Two sides have no number. Work them out from the opposite ones.', picture(shape, '', known, { mark: hidden })),
      say(`${found[0]} a ${found[1]}. Teď obejdi celý tvar a sčítej.`, `${found[0]} and ${found[1]}. Now walk all round the shape and add up.`, picture(shape, '', range(0, 5), { mark: hidden })),
    ],
    solution: say(`${sides.join(' + ')} = ${total}. Obvod je ${total} cm.`, `${sides.join(' + ')} = ${total}. The perimeter is ${total} cm.`, picture(shape, '', range(0, 5))),
  };
}

function sideOfCorner(rng: Rng): Problem {
  const { shape, across, down } = cornerShape(rng);
  const length = (i: number): number => shape.sides[i] as number;
  const [mine, other] = chance(rng, 0.5) ? [across, down] : [down, across];
  const [given, ask] = chance(rng, 0.5) ? mine.pieces : [mine.pieces[1], mine.pieces[0]];
  const whole = length(mine.whole);
  const side = length(ask);
  const known = [mine.whole, given, other.whole, other.pieces[0]];
  const elsewhere = length(other.whole) - length(other.pieces[0]);
  return {
    ...theSide('cm'),
    key: `strana rohu ${whole} − ${length(given)}`,
    story: BUILT,
    figure: picture(shape, '', known, { ask }),
    answer: side,
    slips: [
      slip(whole + length(given), 'Tady se odečítá. Strana s otazníkem je jen kousek té dlouhé.', 'You have to subtract here. The side in question is only a piece of the long one.'),
      slip(elsewhere, 'Tohle platí pro druhý směr. Hledej strany, které vedou stejným směrem.', 'That is right for the other direction. Look for the sides that run the same way.'),
      slip(length(given), 'Obě části nejsou stejně dlouhé. Odečítej od celé strany.', 'The two pieces are not equally long. Subtract from the whole side.'),
      ...[1, -1, 2].map((off) => slip(side + off, `Zkouška: ${length(given)} + ${side + off} = ${whole + off}. Celá strana má ale ${whole} cm.`, `Check it: ${length(given)} + ${side + off} = ${whole + off}. But the whole side is ${whole} cm.`)),
      slip(whole, `Tolik měří celá protější strana.`, 'That is the whole opposite side.'),
    ],
    hints: [
      say('Která strana vede stejným směrem a je popsaná celá?', 'Which side runs the same way and is given as a whole?', picture(shape, '', known, { ask, mark: [ask, mine.whole] })),
      say(`Dva kousky dají dohromady ${whole}. Jeden z nich znáš.`, `Two pieces make ${whole} together. You know one of them.`, bars(row([piece(length(given)), asked(side)], String(whole)))),
    ],
    solution: say(`${whole} − ${length(given)} = ${side}. Strana měří ${side} cm.`, `${whole} − ${length(given)} = ${side}. The side measures ${side} cm.`, picture(shape, '', known.concat(ask), { mark: [ask] })),
  };
}

/** What a shape without slanting sides needs: there and back across, up and down. */
function thereAndBack(shape: Shape, known: readonly number[], wide: number, high: number, first: Problem['hints'][number], story: Text): Problem {
  const total = 2 * (wide + high);
  const [across, down] = [2 * wide, 2 * high];
  const upright = shape.corners.flatMap(([x], i) => (x === (shape.corners[(i + 1) % shape.corners.length] as Corner)[0] ? [i] : []));
  return {
    ...itsPerimeter,
    story,
    key: `${shape.sides.length} stran ${shape.sides.join(' ')}`,
    figure: picture(shape, '', known),
    answer: total,
    slips: [
      slip(sum(known.map((i) => shape.sides[i] as number)), 'Sečetly se jen popsané strany. K obvodu patří i ty bez čísla.', 'Only the sides with a number were added. Those without one belong to the perimeter, too.'),
      slip(wide * high, 'Tohle by byl obsah celého obdélníku. Obvod je cesta dokola.', 'That would be the area of the whole rectangle. The perimeter is the way round.'),
      slip(total - wide, 'Vodorovné strany se počítají tam i zpátky.', 'The level sides count there and back.'),
      slip(total + high, 'Svislé strany jsou tu jednou navíc.', 'The upright sides are counted once too often.'),
      slip(total - high, 'Svislé strany se počítají nahoru i dolů.', 'The upright sides count up and down.'),
      slip(total + 10, 'Přepočítej ten součet ještě jednou.', 'Check the sum once more.'),
    ],
    hints: [first, say(`Vodorovně je to ${wide} cm tam a ${wide} cm zpátky. A kolik svisle?`, `Level it is ${wide} cm there and ${wide} cm back. And how much is it up and down?`, picture(shape, '', known, { mark: upright }))],
    solution: say(
      `Vodorovně 2 · ${wide} = ${across}, svisle 2 · ${high} = ${down}. Obvod je ${across} + ${down} = ${total} cm.`,
      `Level 2 · ${wide} = ${across}, upright 2 · ${high} = ${down}. The perimeter is ${across} + ${down} = ${total} cm.`,
      picture(shape, '', known),
    ),
  };
}

function tee(rng: Rng): Problem {
  const [left, stem, right] = [rng.int(3, 5), rng.int(3, 5), rng.int(3, 5)];
  const [top, below] = [rng.int(3, 4), rng.int(4, 6)];
  const [wide, high] = [left + stem + right, top + below];
  const shape: Shape = {
    kind: COMPOUND,
    corners: [[0, 0], [wide, 0], [wide, top], [left + stem, top], [left + stem, high], [left, high], [left, top], [0, top]],
    sides: [wide, top, right, below, stem, below, left, top],
  };
  const known = [0, 1, 3, 4];
  return thereAndBack(shape, known, wide, high, say(`Horní strana měří ${wide} cm. Kolik dají dohromady vodorovné strany pod ní?`, `The top side is ${wide} cm long. How much do the level sides below it make together?`, picture(shape, '', known, { mark: [2, 4, 6] })), BUILT);
}

function stairs(rng: Rng): Problem {
  const [run, rise] = [rng.pick([20, 25, 30]), rng.pick([15, 16, 18, 20])];
  const [wide, high] = [3 * run, 3 * rise];
  const shape: Shape = {
    kind: COMPOUND,
    corners: [[0, 0], [run, 0], [run, rise], [2 * run, rise], [2 * run, 2 * rise], [wide, 2 * rise], [wide, high], [0, high]],
    sides: [run, rise, run, rise, run, rise, wide, high],
  };
  const known = [6, 7];
  return thereAndBack(
    shape,
    known,
    wide,
    high,
    say('Kolik dají dohromady vodorovné kousky všech tří schodů? Podívej se na spodní stranu.', 'How much do the level pieces of all three steps make together? Look at the side at the bottom.', picture(shape, '', known, { mark: [0, 2, 4] })),
    t('Takhle vypadají schody před poštou z boku. Délky jsou v centimetrech.', 'This is what the steps in front of the post office look like from the side. The lengths are in centimetres.'),
  );
}
