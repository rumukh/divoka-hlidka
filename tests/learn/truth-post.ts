/**
 * The second opinion for what world 2 brings in maths: the right answer from the Czech text and the picture alone,
 * as in truth.ts.
 */

import type { CardsFigure, ColumnFigure, LinesFigure, PolygonFigure, SkillId, Spot, Task } from '../../src/learn/types';
import { answer, divides, evaluate, holds, numbers, plain, word } from './truth';
import type { Read, Truth } from './truth';
import { planned, priced } from './truth-plan';

export const POST_SOLVERS: Partial<Record<SkillId, (read: Read) => Truth | undefined>> = {
  'number.place': places,
  'number.compare': comparing,
  'number.round': rounding,
  'written.add': onPaper,
  'written.times': onPaper,
  'written.divide': dividing,
  'geometry.perimeter': roundShapes,
  'units.plan': planned,
  'story.price': priced,
};

/** Which items of a swarm have to be caught, by the prompt. */
export const POST_SWARMS: Partial<Record<SkillId, (prompt: string) => (label: string) => boolean>> = {
  'number.place': placeSwarm,
  'number.compare': comparingSwarm,
  'number.round': (prompt) => {
    const whole = numbers(prompt)[0] as number;
    return (label) => rounded(Number(plain(label)), unitIn(prompt)) === whole;
  },
};

// ---------------------------------------------------------------------------------------------
// Digits and places
// ---------------------------------------------------------------------------------------------

const SPOKEN: Record<string, number> = {
  jedna: 1, jeden: 1, dva: 2, dvě: 2, tři: 3, čtyři: 4, pět: 5, šest: 6, sedm: 7, osm: 8, devět: 9, deset: 10, jedenáct: 11, dvanáct: 12, třináct: 13, čtrnáct: 14, patnáct: 15, šestnáct: 16,
  sedmnáct: 17, osmnáct: 18, devatenáct: 19, dvacet: 20, třicet: 30, čtyřicet: 40, padesát: 50, šedesát: 60, sedmdesát: 70, osmdesát: 80, devadesát: 90,
};

/** "dvě stě pět tisíc třicet" is 205 030. */
export function spokenNumber(text: string): number {
  let [total, part] = [0, 0];
  for (const token of text.split(' ')) {
    if (/^tisíc/.test(token)) [total, part] = [total + (part || 1) * 1000, 0];
    else if (/^(sto|stě|sta|set)$/.test(token)) part = (part || 1) * 100;
    else if (SPOKEN[token] !== undefined) part += SPOKEN[token];
    else throw new Error(`no number word: "${token}"`);
  }
  return total + part;
}

/** "desítek", "tisíce", "statisíců" */
function unit(name: string): number {
  const found = ([[/^jednot/, 1], [/^desít/, 10], [/^stov/, 100], [/^tisíc/, 1000], [/^desetitis/, 10_000], [/^statis/, 100_000]] as const).find(([pattern]) => pattern.test(name));
  if (!found) throw new Error(`no place: "${name}"`);
  return found[1];
}
const digitAt = (n: number, size: number): number => Math.floor(n / size) % 10;
/** "4 stovky, žádnou desítku a 7 jednotek" */
const counted = (text: string): number => [...text.matchAll(/(\d+|žádnou) ((?:jednot|desít|stov|tisíc|desetitis|statis)\p{L}*)/gu)].reduce((sum, [, n, name]) => sum + (n === 'žádnou' ? 0 : Number(n)) * unit(name as string), 0);

function permutations(items: readonly string[]): string[] {
  return items.length === 0 ? [''] : items.flatMap((item, i) => permutations(items.filter((_, k) => k !== i)).map((rest) => item + rest));
}

function places(read: Read): Truth {
  const { story, prompt, figure } = read;
  const n = numbers(prompt);
  const quoted = /„(.+)“/.exec(prompt);
  if (quoted) return answer(read, spokenNumber(quoted[1] as string));
  if (figure?.kind === 'blocks') return answer(read, 100 * figure.hundreds + 10 * figure.tens + figure.ones);
  if (figure?.kind === 'cards') return answer(read, byCards(figure, story, /nejmenší/i.test(prompt)));
  if (/^Co patří do okénka/.test(prompt)) return digitAt(n[0] as number, unit((/□ (\p{L}+)/u.exec(prompt) as RegExpExecArray)[1] as string));
  if (/□/.test(prompt)) {
    const [whole, parts] = (prompt.split('? ')[1] as string).split(' = ') as [string, string];
    return Number(whole) - evaluate(parts.replace('□', '0'));
  }
  if (/^Které číslo má /.test(prompt)) return counted(prompt);
  if (/^Číslo, které má /.test(prompt)) return n.at(-1) === counted(prompt);
  if (/^Číslo \d+ má /.test(prompt)) return n[0] === counted(prompt.replace(/^Číslo \d+ /, ''));
  if (/hodnotu/.test(prompt)) {
    const [digit, whole, said] = n as [number, number, number?];
    const at = String(whole).indexOf(String(digit));
    if (at !== String(whole).lastIndexOf(String(digit))) throw new Error(`the digit ${digit} stands twice in ${whole}`);
    return answer(read, digit * 10 ** (String(whole).length - 1 - at), said);
  }
  if (/na místě/.test(prompt)) return answer(read, digitAt(n[0] as number, unit((/na místě (\p{L}+)/u.exec(prompt) as RegExpExecArray)[1] as string)));
  if (/ o \d+ (?:větší|menší) než/.test(prompt)) {
    const [step, base] = n.slice(-2) as [number, number];
    return answer(read, /větší/.test(prompt) ? base + step : base - step, n[0]);
  }
  return read.claim ? holds(prompt) : evaluate((/Kolik je (.*)\?/.exec(prompt) as RegExpExecArray)[1] as string);
}

/** Tries every order of the cards that does not begin with a zero. */
function byCards({ cards }: CardsFigure, story: string, smallest: boolean): number {
  if (numbers(story).join() !== cards.join()) throw new Error('the text names other cards than the picture');
  const all = permutations(cards).filter((order) => !order.startsWith('0')).map(Number);
  return smallest ? Math.min(...all) : Math.max(...all);
}

function placeSwarm(prompt: string): (label: string) => boolean {
  const size = /na místě (\p{L}+)/u.exec(prompt);
  const [digit, value] = numbers(prompt) as [number, number?];
  if (value !== undefined) return (label) => digitAt(Number(plain(label)), value / digit) === digit;
  return (label) => digitAt(Number(plain(label)), unit((size as RegExpExecArray)[1] as string)) === (/nulu/.test(prompt) ? 0 : digit);
}

// ---------------------------------------------------------------------------------------------
// Greater and smaller
// ---------------------------------------------------------------------------------------------

/** What is offered, as numbers. */
const offered = (task: Task): number[] => ('options' in task ? task.options.map(({ label }) => numbers(label)[0] as number) : []);
const theOnly = <T>(items: readonly T[], what: string): T => {
  if (items.length !== 1) throw new Error(`${items.length} answers: ${what}`);
  return items[0] as T;
};

function comparing(read: Read): Truth {
  const { task, prompt, figure, claim } = read;
  const n = numbers(prompt);
  if (figure?.kind === 'table') {
    const rows = figure.rows.map(([name, value]) => ({ name: String(name), value: numbers(String(value))[0] as number })).sort((a, b) => b.value - a.value);
    return (/druh/.test(prompt) ? rows[1] : /nejméně|nejlehčí/.test(prompt) ? rows.at(-1) : rows[0])?.name as string;
  }
  const sorted = offered(task).sort((a, b) => a - b);
  if (/největší\?$/.test(prompt)) return sorted.at(-1) as number;
  if (/není ani/.test(prompt)) return sorted.length === 3 ? (sorted[1] as number) : NaN;
  if (/nejmenší\?$/.test(prompt)) return sorted[0] as number;
  if (/^Čísla/.test(prompt)) {
    const [a, b, c] = n as [number, number, number];
    return /k největšímu/.test(prompt) ? a < b && b < c : a > b && b > c;
  }
  if (/hned/i.test(prompt)) return answer(read, (n[0] as number) + (/hned za/i.test(prompt) ? 1 : -1));
  if (/mezi/.test(prompt)) {
    const [low, high] = n.slice(-2) as [number, number];
    return claim ? (n[0] as number) > low && (n[0] as number) < high : theOnly(sorted.filter((value) => value > low && value < high), prompt);
  }
  const [a, b] = n as [number, number];
  return /<|menší/.test(prompt) ? a < b : a > b;
}

function comparingSwarm(prompt: string): (label: string) => boolean {
  const [a, b] = numbers(prompt) as [number, number];
  const value = (label: string): number => Number(plain(label));
  return /mezi/.test(prompt) ? (label) => value(label) > a && value(label) < b : /větší/.test(prompt) ? (label) => value(label) > a : (label) => value(label) < a;
}

// ---------------------------------------------------------------------------------------------
// Rounding
// ---------------------------------------------------------------------------------------------

/** The nearer of the two round neighbours; the middle goes up. */
function rounded(n: number, size: number): number {
  const low = n - (n % size);
  return n - low < low + size - n ? low : low + size;
}
/** "na stovky" */
const unitIn = (text: string): number => unit((/na ((?:desít|stov|tisíc|desetitis|statis)\p{L}+)/u.exec(text) as RegExpExecArray)[1] as string);

function rounding(read: Read): Truth {
  const { task, story, prompt, claim } = read;
  const size = unitIn(prompt);
  const n = numbers(prompt);
  if (/nejmenší|největší/i.test(prompt)) {
    const whole = n[0] as number;
    const all = Array.from({ length: 3 * size }, (_, i) => whole - Math.floor(1.5 * size) + i).filter((value) => rounded(value, size) === whole);
    return answer(read, (/nejmenší/i.test(prompt) ? all[0] : all.at(-1)) as number);
  }
  if (/ se na .* zaokrouhlí na/.test(prompt)) {
    const whole = n.at(-1) as number;
    return claim ? rounded(n[0] as number, size) === whole : theOnly(offered(task).filter((value) => rounded(value, size) === whole), prompt);
  }
  if (/asi/.test(prompt)) {
    if (story !== '') {
      const [price, pieces] = numbers(story) as [number, number];
      return answer(read, rounded(price, size) * pieces);
    }
    const [, a, sign, b] = /(\d+) ([+−·]) (\d+)/.exec(prompt) as RegExpExecArray;
    const terms = [Number(a), Number(b)] as const;
    const rough = terms.map((term) => (/větší/.test(prompt) && term !== Math.max(...terms) ? term : rounded(term, size)));
    return answer(read, evaluate(`${rough[0]} ${sign} ${rough[1]}`));
  }
  return answer(read, rounded((story === '' ? n[0] : numbers(story)[0]) as number, size));
}

// ---------------------------------------------------------------------------------------------
// Calculating on paper
// ---------------------------------------------------------------------------------------------

/** The result of the numbers above the line. */
export const underTheLine = ({ rows, sign }: ColumnFigure): number => evaluate(rows.join(` ${sign} `));

/** The only digit that makes a calculation with a gap true. */
function missingDigit(figure: ColumnFigure): number {
  const fill = (text: string, digit: number): string => text.replace('□', String(digit));
  const all = Array.from({ length: 10 }, (_, digit) => digit).filter((digit) => underTheLine({ ...figure, rows: figure.rows.map((row) => fill(row, digit)) }) === Number(fill(figure.result as string, digit)));
  return theOnly(all, JSON.stringify(figure));
}

function onPaper(read: Read): Truth {
  const { story, prompt, figure, claim } = read;
  if (figure?.kind === 'column' && [...figure.rows, figure.result].join('').includes('□')) return answer(read, missingDigit(figure));
  if (story !== '') {
    const n = numbers(story);
    if (read.task.skill === 'written.times') {
      // "Vlak ujede za měsíc 4 023 km. Kolik kilometrů ujede za 5 měsíců?"
      const months = /za (\d+) měsíc/i.exec(prompt);
      return answer(read, (n[0] as number) * (months ? Number(months[1]) : (n[1] as number)));
    }
    return answer(read, /rozneslo|už má|se vejde|Zatím/.test(story) ? (n[0] as number) - (n[1] as number) : n.reduce((a, b) => a + b));
  }
  const sum = claim ? prompt : ((/Kolik je (.*)\?/.exec(prompt) as RegExpExecArray)[1] as string);
  if (figure?.kind !== 'column') {
    // Parts and whole tens are done in the head.
    if (read.task.skill === 'written.times') return claim ? holds(sum) : evaluate(sum);
    throw new Error('nothing on paper');
  }
  const [left, said] = sum.split(' = ') as [string, string?];
  if (left !== figure.rows.join(` ${figure.sign} `) || figure.result !== (said ?? '?')) throw new Error(`the paper shows another sum than "${prompt}"`);
  return claim ? holds(sum) : evaluate(sum);
}

function dividing(read: Read): Truth {
  const { task, story, prompt, figure } = read;
  if (/zkouškou/.test(prompt)) {
    const [whole] = numbers(story);
    if (!divides(story)) throw new Error(`wrong division: "${story}"`);
    const fits = task.mechanic === 'pick' ? task.options.filter(({ text }) => evaluate(text?.cs as string) === whole) : [];
    return theOnly(fits.map(({ label }) => label), story);
  }
  if (/^Které číslo dělil|^Dělil číslo/.test(prompt)) {
    const [result, rest] = numbers(story) as [number, number];
    return answer(read, result * word((/číslo (\p{L}+)\./u.exec(story) as RegExpExecArray)[1] as string) + rest);
  }
  if (/ a zbud/.test(prompt)) return divides(prompt);
  // "do pěti pytlů", "po pěti", "5 vagonů"
  const inWords = /(?:do|po) (\p{L}+)(?: pytlů)?\./u.exec(story);
  const [a, b = 0] = numbers(story === '' ? prompt : story) as [number, number?];
  const [whole, divisor] = inWords ? [a, word(inWords[1] as string)] : [Math.max(a, b), Math.min(a, b)];
  if (figure?.kind === 'division' && (figure.dividend !== whole || figure.divisor !== divisor || (figure.quotient !== undefined && Number(figure.quotient) !== numbers(prompt).at(-1)))) throw new Error('the paper shows another division');
  if (/zbytek|zbude|zbudou/i.test(prompt)) return answer(read, whole % divisor);
  if (/plných|vejde/i.test(prompt)) return answer(read, Math.floor(whole / divisor), numbers(prompt).at(-1));
  if (whole % divisor !== 0) throw new Error(`${whole} : ${divisor} leaves a remainder`);
  return answer(read, whole / divisor);
}

// ---------------------------------------------------------------------------------------------
// The way round a shape
// ---------------------------------------------------------------------------------------------

const added = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);

/** What the labels say about the sides, and where the sides lead. */
function surveyed({ corners, sides }: PolygonFigure) {
  const known = sides.map((label) => numbers(label)[0]);
  const ways = corners.map(([x, y], i) => {
    const [nx, ny] = corners[(i + 1) % corners.length] as [number, number];
    return [nx - x, ny - y] as const;
  });
  /** Sides that lead right, left, down or up. */
  const leading = (axis: 0 | 1, sign: number): number[] => ways.flatMap((way, i) => (Math.sign(way[axis]) === sign && way[1 - axis] === 0 ? [i] : []));
  return { known, lengths: ways.map((way) => Math.hypot(...way)), leading };
}

/** The perimeter by the labels alone. What goes to the right has to come back to the left. */
function wayRound(figure: PolygonFigure, text: string): number {
  const { known, leading } = surveyed(figure);
  if (known.every((length) => length !== undefined)) return added(known as number[]);
  if (/čtver/i.test(text)) return 4 * theOnly(known.filter((length) => length !== undefined) as number[], text);
  return added(
    ([0, 1] as const).map((axis) => {
      const complete = [1, -1].map((sign) => leading(axis, sign).map((i) => known[i])).find((lengths) => lengths.length > 0 && lengths.every((length) => length !== undefined));
      if (!complete) throw new Error(`too few lengths: ${figure.sides.join(' | ')}`);
      return 2 * added(complete as number[]);
    }),
  );
}

/** The side with the question mark. */
function askedSide(figure: PolygonFigure, story: string): number {
  const { known, lengths, leading } = surveyed(figure);
  const ask = figure.sides.indexOf('?');
  const value = ((): number => {
    if (/obdélníků/.test(story)) {
      const [axis, sign] = ([[0, 1], [0, -1], [1, 1], [1, -1]] as const).find(([axis, sign]) => leading(axis, sign).includes(ask)) as [0 | 1, number];
      const sums = [leading(axis, -sign), leading(axis, sign).filter((i) => i !== ask)].map((those) => added(those.map((i) => known[i] ?? NaN))) as [number, number];
      return sums[0] - sums[1];
    }
    const total = numbers(story)[0] as number;
    const others = added(known.filter((length) => length !== undefined) as number[]);
    return figure.corners.length === 3 ? total - others : /čtver/i.test(story) ? total / 4 : total / 2 - others;
  })();
  if (Math.abs(value - (lengths[ask] as number)) > 0.02) throw new Error(`${value} by the labels, but ${lengths[ask]} in the picture`);
  return value;
}

function roundShapes(read: Read): Truth {
  const { task, story, prompt, figure } = read;
  const said = task.mechanic === 'lock' ? [task.unit as string] : task.mechanic === 'pick' ? task.options.map(({ label }) => label) : [prompt];
  const units = [...said, ...(figure?.kind === 'polygon' ? figure.sides : []), story].flatMap((text) => plain(text).match(/(?<!\p{L})(?:mm|cm|m)(?!\p{L})/gu) ?? []);
  if (new Set(units).size !== 1) throw new Error(`mixed units: ${units.join()}`);
  if (figure?.kind !== 'polygon') {
    const [a, b] = numbers(story) as [number, number?];
    return answer(read, b === undefined && /^Čtverec/.test(story) ? 4 * a : 2 * (a + (b as number)));
  }
  if (figure.sides.includes('?')) return answer(read, askedSide(figure, story));
  const total = wayRound(figure, `${story} ${prompt}`);
  if (Math.abs(total - added(surveyed(figure).lengths)) > 0.05) throw new Error('the picture is not to scale');
  const gate = /branku zůstaly volné (\d+)/.exec(story);
  return answer(read, total - Number(gate?.[1] ?? 0));
}

// ---------------------------------------------------------------------------------------------
// Lines, triangles and circles
// ---------------------------------------------------------------------------------------------

/** The angle between two directions, from 0 to 90 degrees. */
export function between([ax, ay]: readonly [number, number], [bx, by]: readonly [number, number]): number {
  const cos = Math.abs(ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by));
  return (Math.acos(Math.min(1, cos)) * 180) / Math.PI;
}

const TELLS: readonly [RegExp, LinesFigure['lines'][number]['type']][] = [
  [/má začátek i konec|celá změřit/, 'segment'],
  [/má začátek, ale nemá konec|jen na jednu stranu/, 'ray'],
  [/nemá začátek ani konec|na obě strany/, 'line'],
];
const near = (a: Spot, b: Spot): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5;

/** Is a point on what is drawn of a segment, a half-line or a line? */
function passes({ type, a, b }: LinesFigure['lines'][number], at: Spot): boolean {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  const along = (at[0] - a[0]) * ux + (at[1] - a[1]) * uy;
  const beside = Math.abs((at[0] - a[0]) * uy - (at[1] - a[1]) * ux);
  return beside < 0.5 && (type === 'line' || along > -0.5) && (type !== 'segment' || along < length + 0.5);
}

/** Does the picture show what the question or the statement says? */
export function pictured(sentence: string, figure: LinesFigure | PolygonFigure): boolean {
  return figure.kind === 'polygon' ? triangular(sentence, figure) : linear(sentence, figure);
}

function triangular(sentence: string, { corners, sides }: PolygonFigure): boolean {
  if (corners.length !== 3) throw new Error('no triangle');
  if (/pravoúhlý/.test(sentence)) {
    const angles = corners.map(([x, y], i) => {
      const [[ax, ay], [bx, by]] = [corners[(i + 1) % 3], corners[(i + 2) % 3]] as [Spot, Spot];
      return (Math.acos(((ax - x) * (bx - x) + (ay - y) * (by - y)) / (Math.hypot(ax - x, ay - y) * Math.hypot(bx - x, by - y))) * 180) / Math.PI;
    });
    if (angles.some((angle) => Math.abs(angle - 90) > 0.5 && Math.abs(angle - 90) < 15)) throw new Error(`an angle that looks almost right: ${angles.join(', ')}`);
    return angles.some((angle) => Math.abs(angle - 90) < 0.5);
  }
  const different = new Set(sides.map((label) => numbers(label)[0])).size;
  if (/rovnostranný/.test(sentence)) return different === 1;
  if (/rovnoramenný/.test(sentence)) return different < 3;
  if (/jinak dlouhou/.test(sentence)) return different === 3;
  throw new Error(`unknown question "${sentence}"`);
}

function linear(sentence: string, figure: LinesFigure): boolean {
  const { lines, points = [], circles = [] } = figure;
  const [line] = lines as [LinesFigure['lines'][number]];
  const point = (name: string): Spot => points.find((each) => each.name === name)?.at ?? [NaN, NaN];
  if (circles.length > 0) return round(sentence, figure);

  const tells = TELLS.find(([pattern]) => pattern.test(sentence));
  if (tells) return line.type === tells[1];
  const [, pointName, onType] = /bod ([A-Z]) (?:leží )?na (úsečce|polopřímce) AB|/iu.exec(sentence.replace(/^Na kterém obrázku leží /, '')) ?? [];
  if (onType) return near(line.a, point('A')) && line.type === (onType === 'úsečce' ? 'segment' : 'ray') && passes(line, point(pointName as string));
  const named = /obrázku je (úsečka|polopřímka|přímka)(?: ([A-Z])([A-Z]))?/.exec(sentence);
  if (named) {
    const [, type, first, second] = named;
    const right = line.type === { úsečka: 'segment', polopřímka: 'ray', přímka: 'line' }[type as string];
    if (!first) return right;
    const [a, b] = [point(first), point(second as string)];
    return right && ((near(line.a, a) && near(line.b, b)) || (line.type !== 'ray' && near(line.a, b) && near(line.b, a)));
  }

  const way = ({ a, b }: LinesFigure['lines'][number]): Spot => [b[0] - a[0], b[1] - a[1]];
  for (const one of lines) for (const two of lines) {
    const angle = between(way(one), way(two));
    if (one !== two && angle > 0.5 && angle < 89.5 && (angle < 14 || angle > 72)) throw new Error(`lines at ${angle} degrees are hard to judge`);
  }
  const letters = /přím(?:ky|ek) ([a-z]) a ([a-z])(?!\p{L})/iu.exec(sentence);
  const couple = letters ? letters.slice(1, 3).map((name) => lines.find((each) => each.name === name) as LinesFigure['lines'][number]) : lines;
  if (couple.length !== 2) throw new Error(`which lines? "${sentence}"`);
  const [one, two] = couple as [LinesFigure['lines'][number], LinesFigure['lines'][number]];
  if (/průsečík/.test(sentence)) return passes(one, point('X')) && passes(two, point('X'));
  const angle = between(way(one), way(two));
  if (/rovnoběž/.test(sentence)) return angle < 0.5;
  if (/kolm/.test(sentence)) return angle > 89.5;
  if (/různoběž/.test(sentence)) return angle > 0.5;
  throw new Error(`unknown question "${sentence}"`);
}

/** Radius and diameter, by their ends or by their lengths. */
function round(sentence: string, { lines: [line], points = [], circles: [circle] = [] }: LinesFigure): boolean {
  if (!line || !circle) throw new Error('nothing to look at');
  const onCircle = (at: Spot): boolean => Math.abs(Math.hypot(at[0] - circle.center[0], at[1] - circle.center[1]) - circle.radius) < 0.5;
  const isRadius = near(line.a, circle.center) && onCircle(line.b);
  const isDiameter = onCircle(line.a) && onCircle(line.b) && passes(line, circle.center);
  if (!points.some(({ at, name }) => name === 'S' && near(at, circle.center))) throw new Error('the centre has no name');
  const asksRadius = /poloměr/i.test(sentence);
  const [length] = numbers(sentence);
  if (length !== undefined) {
    const shown = numbers(line.name as string)[0] as number;
    if (isRadius === isDiameter) throw new Error('neither a radius nor a diameter');
    const radius = isRadius ? shown : shown / 2;
    return length === (asksRadius ? radius : 2 * radius);
  }
  const named = /Úsečka ([A-Z])([A-Z])/.exec(sentence);
  if (named && !named.slice(1).every((name) => points.some((each) => each.name === name && (near(each.at, line.a) || near(each.at, line.b))))) throw new Error('another segment is meant');
  return asksRadius ? isRadius : isDiameter;
}
