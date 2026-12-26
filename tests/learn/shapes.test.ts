/**
 * The shapes as `src/ui/figure.ts` really draws them have the properties that tasks and hints talk
 * about: a square with a corner cut off would make "geometry.shapes" lie.
 */

import { describe, expect, it } from 'vitest';
import { FOLDS, NEVER_FOLDS } from '../../src/learn/generators/geometry-symmetry';
import type { ShapeFigure, ShapeName, Task } from '../../src/learn/types';
import { shapePath } from '../../src/ui/figure';
import { COMBINATIONS, draw, each } from './checks';
import { plain } from './truth';

type Point = [number, number];

/** Corners of a shape made of straight lines; undefined for round ones. */
function corners(shape: ShapeName): Point[] | undefined {
  const path = shapePath(shape);
  if (/[ACQ]/i.test(path.replace(/^M/, ''))) return undefined;
  return path.replace(/^M|Z$/g, '').split('L').map((pair) => pair.trim().split(/[ ,]+/).map(Number) as Point);
}

function look(shape: ShapeName): { sides: number; equal: boolean; right: number } {
  const points = corners(shape);
  if (!points) return { sides: 0, equal: false, right: 0 };
  const n = points.length;
  const side = (i: number): Point => {
    const [a, b] = [points[i % n] as Point, points[(i + 1) % n] as Point];
    return [b[0] - a[0], b[1] - a[1]];
  };
  const lengths = points.map((_, i) => Math.hypot(...side(i)));
  const right = points.filter((_, i) => {
    const [a, b] = [side(i), side(i + 1)];
    // Turning inwards by 90 degrees; the bend of an L turns outwards and does not count.
    return Math.abs(a[0] * b[0] + a[1] * b[1]) < 0.02 * Math.hypot(...a) * Math.hypot(...b) && a[0] * b[1] - a[1] * b[0] > 0;
  }).length;
  return { sides: n, equal: Math.max(...lengths) / Math.min(...lengths) < 1.03, right };
}

/** Same on both sides of the upright line through the middle, compared point by point. */
function folds(shape: ShapeName): boolean {
  const numbers = shapePath(shape).match(/-?\d+(?:\.\d+)?/g)?.map(Number) as number[];
  const points = corners(shape) ?? numbers.reduce<Point[]>((all, n, i) => (i % 2 === 0 ? [...all, [n, 0]] : [...all.slice(0, -1), [all.at(-1)?.[0] as number, n]]), []);
  return points.every(([x, y]) => points.some(([a, b]) => Math.abs(a + x) < 0.011 && Math.abs(b - y) < 0.011));
}

const SIDES: Record<string, number> = { trojúhelník: 3, čtyřúhelník: 4, pětiúhelník: 5, šestiúhelník: 6, osmiúhelník: 8 };
const NAMES: Partial<Record<ShapeName, string>> = { circle: 'kruh', triangle: 'trojúhelník', rightTriangle: 'trojúhelník', square: 'čtverec', rectangle: 'obdélník' };

/** Does the picture fit the question? Reads the Czech prompt. */
function fits(prompt: string, { shape }: ShapeFigure): boolean {
  const { sides, equal, right } = look(shape);
  const number = /(\d+) (?:stran|vrchol)/.exec(prompt);
  const [, more, base] = /o (jednu stranu|dvě strany) více než (\p{L}+)/u.exec(prompt) ?? [];
  if (base) return sides === (base === 'čtverec' ? 4 : (SIDES[base] as number)) + (more === 'dvě strany' ? 2 : 1);
  if (/Pozor, je pootočený/.test(prompt)) return shape === 'square';
  if (/čtyři stejně dlouhé strany, ale žádný pravý úhel/.test(prompt)) return sides === 4 && equal && right === 0;
  if (/čtyři pravé úhly, ale strany nemá všechny stejné/.test(prompt)) return sides === 4 && right === 4 && !equal;
  if (/jen jeden pravý úhel/.test(prompt)) return right === 1;
  if (/žádný pravý úhel/.test(prompt)) return right === 0;
  if (/všechny strany stejně dlouhé/.test(prompt)) return equal;
  if (/čtverec, jen je pootočený/.test(prompt)) return shape === 'square';
  if (/čtyři pravé úhly/.test(prompt)) return right === 4;
  if (/aspoň jeden pravý úhel/.test(prompt)) return right > 0;
  if (/více stran než čtverec/.test(prompt)) return sides > 4;
  if (/méně stran než čtverec/.test(prompt)) return sides < 4;
  if (/žádný roh/.test(prompt)) return shape === 'circle';
  if (number) return sides === Number(number[1]);
  const [, not, name] = /(není |je )(\p{L}+)[?.]/u.exec(prompt) as RegExpExecArray;
  const is = SIDES[name as string] && name !== 'trojúhelník' ? sides === SIDES[name as string] : NAMES[shape] === name;
  return not === 'není ' ? !is : is;
}

const shapeTasks = COMBINATIONS.filter(({ skill }) => skill === 'geometry.shapes').flatMap((combination) => draw(combination, 250));

describe('drawn shapes', () => {
  it('fit the questions and statements about them', () => {
    each(shapeTasks, (task: Task) => {
      const prompt = plain(task.prompt.cs);
      if (task.mechanic === 'tunnel') {
        expect(fits(prompt, task.figure as ShapeFigure)).toBe(task.truth);
        return;
      }
      if (task.mechanic !== 'gates') throw new Error('only gates and tunnels');
      const figures = task.options.map(({ figure }) => figure as ShapeFigure);
      const best = /nejvíce|nejméně/.exec(prompt)?.[0];
      const counts = figures.map(({ shape }) => look(shape).sides);
      const right = best ? counts.map((n) => n === (best === 'nejvíce' ? Math.max(...counts) : Math.min(...counts))) : figures.map((figure) => fits(prompt, figure));
      expect(right).toEqual(figures.map((_, i) => i === task.correct));
    });
  });

  it('are symmetrical exactly when the symmetry tasks say so', () => {
    for (const shape of FOLDS) expect(folds(shape), shape).toBe(true);
    for (const shape of NEVER_FOLDS) expect(folds(shape), shape).toBe(false);
  });

  it('have either equal sides or plainly different ones, because nobody can measure them', () => {
    for (const shape of ['rectangle', 'trapezoid', 'rightTriangle', 'lopsided'] as const) {
      const points = corners(shape) as Point[];
      const lengths = points.map(([x, y], i) => Math.hypot(x - (points.at(i - 1) as Point)[0], y - (points.at(i - 1) as Point)[1]));
      expect(Math.max(...lengths) / Math.min(...lengths), shape).toBeGreaterThan(1.45);
    }
  });

  it('has a square on the diamond’s side: the rhombus must not look like a turned square', () => {
    const [top, right, bottom, left] = corners('rhombus') as [Point, Point, Point, Point];
    const [tall, wide] = [Math.hypot(top[0] - bottom[0], top[1] - bottom[1]), Math.hypot(left[0] - right[0], left[1] - right[1])];
    expect(Math.max(tall, wide) / Math.min(tall, wide)).toBeGreaterThan(1.25);
  });
});
