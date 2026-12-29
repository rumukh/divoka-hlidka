/**
 * The letters and lengths of a drawing can be read: nothing lies on top of anything else, and the name of a line
 * stands beside that line and no other.
 */

import { describe, expect, it } from 'vitest';
import { POST_LESSONS } from '../../src/learn/lessons-post';
import type { Figure, LinesFigure, PolygonFigure, Spot, Task } from '../../src/learn/types';
import { linesLayout, polygonLayout } from '../../src/ui/figure';
import { COMBINATIONS, draw, each, explanations, must } from './checks';

const away = ([x, y]: Spot, [[ax, ay], [bx, by]]: readonly [Spot, Spot]): number => {
  const length = Math.hypot(bx - ax, by - ay);
  const k = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length ** 2));
  return Math.hypot(x - ax - (bx - ax) * k, y - ay - (by - ay) * k);
};

/** The corners and the middles of the sides of a box. */
const rim = (x: number, y: number, w: number, h: number): Spot[] => [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((k): Spot => [x + (i * w) / 2, y + (k * h) / 2]));

function readable(figure: PolygonFigure): void {
  const { points, labels, width, height } = polygonLayout(figure);
  const strokes = points.map((a, i): [Spot, Spot] => [a, points[(i + 1) % points.length] as Spot]);
  labels.forEach(({ x, y, w, h, value }, i) => {
    must(x - w / 2 >= 0 && x + w / 2 <= width && y - h / 2 >= 0 && y + h / 2 <= height, `"${value}" is cut off`);
    for (const stroke of strokes) for (const spot of rim(x, y, w - 2, h - 5)) must(away(spot, stroke) > 1, `"${value}" lies on a side`);
    for (const other of labels.slice(i + 1)) must(Math.abs(x - other.x) >= (w + other.w) / 2 - 2 || Math.abs(y - other.y) >= (h + other.h) / 2 - 5, `"${value}" lies on "${other.value}"`);
  });
}

function legible(figure: LinesFigure): void {
  const { strokes, letters, marks } = linesLayout(figure);
  const { lines, circles = [], points = [] } = figure;
  letters.forEach(({ at: [x, y], value }, i) => {
    const [w, h] = [value.length === 1 ? 5 : value.length * 4.2, 6];
    for (const spot of rim(x, y, w, h)) {
      must(spot.every((v) => v > 1.5 && v < 98.5), `"${value}" is cut off`);
      for (const stroke of strokes) must(away(spot, stroke) > 1.2, `"${value}" lies on a line`);
      for (const { center, radius } of circles) must(Math.abs(Math.hypot(spot[0] - center[0], spot[1] - center[1]) - radius) > 1, `"${value}" lies on the circle`);
    }
    for (const { at } of marks) must(Math.hypot(x - at[0], y - at[1]) > 5.5, `"${value}" lies on a point`);
    for (const other of letters.slice(i + 1)) must(Math.abs(x - other.at[0]) > (w + (other.value.length === 1 ? 5 : other.value.length * 4.2)) / 2 || Math.abs(y - other.at[1]) > 8, `"${value}" lies on "${other.value}"`);
    // Whose name is it?
    const own = lines.findIndex(({ name }) => name === value);
    if (own >= 0) for (const [k, stroke] of strokes.entries()) must(k === own || away([x, y], stroke) > away([x, y], strokes[own] as [Spot, Spot]) + 3, `"${value}" could be the name of another line`);
    const point = points.find(({ name }) => name === value);
    if (point) for (const other of points) must(other === point || Math.hypot(x - other.at[0], y - other.at[1]) > Math.hypot(x - point.at[0], y - point.at[1]) + 3, `"${value}" could be the name of another point`);
  });
}

function look(figure: Figure | undefined): void {
  if (figure?.kind === 'polygon') readable(figure);
  if (figure?.kind === 'lines') legible(figure);
}

const figures = (task: Task): (Figure | undefined)[] => [task.figure, ...explanations(task).map((each) => each.figure), ...('options' in task ? task.options.map((each) => each.figure) : [])];

describe('drawings', () => {
  it.each(COMBINATIONS.filter(({ skill }) => skill === 'geometry.perimeter' || skill === 'geometry.lines'))('can be read in $skill, tier $tier, $mechanic', (combination) => {
    each(draw(combination, 400), (task) => figures(task).forEach(look));
  });

  it('can be read in the lessons', () => {
    expect(() => POST_LESSONS.flatMap(({ steps }) => steps).forEach(({ figure }) => look(figure))).not.toThrow();
  });
});
