import type { BlockSpec, RoundDef, Spot, Thing } from '../types';
import { arcs, block, climb, cones, cover, deck, foe, glide, hollow, letter, part, rope, side, stamp, steps, stop, toss, trail, trunk } from './kit';

/**
 * Round 6: a rainy evening at the railway station. Belts carry her through the luggage hall, a turntable to another track, steam up under the
 * glass roof of the great hall, where the hands of the clock are a bridge. At the end the mail train leaves, with her on its roof.
 */

/**
 * A luggage belt between two places, [at, height of its upper side]: it carries her along with the speed `pull`. A slanting one is open below, but
 * nobody walks through its low end.
 */
function belt(x: number, [from, y0]: readonly [number, number], [to, y1]: readonly [number, number], pull: number, more: Partial<BlockSpec> = {}): Thing[] {
  const top = (y0 + y1) / 2;
  const lean = (y1 - y0) / (to - from);
  const main = block((from + to) / 2, x, top, to - from, 5, 'belt', { tall: lean === 0 ? top + 0.2 : 0.9, belt: { s: pull }, ...(lean === 0 ? {} : { lean: { s: lean } }), ...more });
  const foot: Thing[] = [];
  for (let at = 0; at < 6 && lean !== 0; at += 2) {
    const place = lean > 0 ? from + at + 1 : to - at - 1;
    const high = Math.min(y0, y1) + Math.abs(lean) * at - 0.25;
    if (high > 0.1 && high < 2.4) foot.push(block(place, x, high, 2, 4.8, 'part', { tall: high + 0.2 }));
  }
  return [main, ...foot];
}
/** Something high up to run on. She pulls herself up at its edge when a jump was a little short. */
const walkway = (mid: number, x: number, top: number, long: number, wide: number, look: string, more: Partial<BlockSpec> = {}): Thing => block(mid, x, top, long, wide, look, { tall: 0.7, ...more });

/** Umbrellas that open under her: [at, x, top, high], each throws her `high` up. Nuts in all arcs, the last one leads to `to`. */
function umbrellas(all: readonly (readonly [at: number, x: number, top: number, high: number])[], to: Spot): Thing[] {
  return all.flatMap(([at, x, top, high], i) => {
    const next = all[i + 1];
    return [block(at, x, top, 5, 5, 'umbrella', { thin: true, tall: 0.5, bounce: Math.sqrt(72 * high) }), toss([at, x, top], next ? [next[0], next[1], next[2]] : to, high)];
  });
}

/** Steam that bursts out of a valve. */
const valve = (at: number, x: number, y: number, period: number, phase = 0, size: readonly [number, number, number] = [1.1, 1.3, 1.3]): Thing => ({ kind: 'danger', at, x, y, look: 'valve', shape: 'box', size, cycle: { period, on: 1.1, phase } });

/** Middle of the turntable, and the bridge on it: pieces on both sides of the middle that go round with it. */
const TABLE = { at: 118, wide: 21, deep: 2.6 };
const bridge = [0, 0.5].flatMap((phase) => [2.1, 6.2, 10.3, 14.4, 18.5].map((radius): Thing => block(TABLE.at, 0, 0.2, 4.5, 4.5, 'part', { thin: true, tall: 0.8, wheel: { radius, period: 22, phase, flat: 1 } })));
/** What is left of the ground in the corners around its pit. */
const corners = [8.75, 11.25, 13.75, 16.25].flatMap((x) => [-1, 1].flatMap((side_): Thing[] => {
  const long = TABLE.wide - Math.sqrt(TABLE.wide ** 2 - x ** 2);
  return [block(TABLE.at - TABLE.wide + long / 2, x * side_, 0, long, 2.5, 'part', { tall: 2.8 }), block(TABLE.at + TABLE.wide - long / 2, x * side_, 0, long, 2.5, 'part', { tall: 2.8 })];
}));

/** The hands of the great clock stand upright until the lever is pulled; then they are a bridge to both sides. */
const CLOCK = { at: 108, y: 16 };
const hands = [3, 7.2, 11.4].flatMap((r): Thing[] => [
  block(CLOCK.at, 2, CLOCK.y + r, 4.6, 3.2, 'part', { thin: true, tall: 0.6, call: { signal: 'clock', s: r, y: -r, time: 1.6 } }),
  block(CLOCK.at, 2, CLOCK.y - r, 4.6, 3.2, 'part', { thin: true, tall: 0.6, call: { signal: 'clock', s: -r, y: r, time: 1.6 } }),
]);

/** Heights on the mail train, from the platform: its roofs, the floor of an open wagon, the plates between two wagons, the rails. */
const ROOF = 7.6;
const FLOOR = 1;
const PLATE = 2.6;
const RAILS = -1.6;
/** Under the rails the country lies lower: what runs past there is drawn by the scenery. */
const BED = -3.4;
/** So fast the world outside goes by when the train has got going. */
export const RIDE_SPEED = 34;
/** Between two wagons lies a plate with buffers, and at the next wagon there is a ladder. `base`: height of the place from which the stretch counts. */
const coupling = (from: number, to: number, base = 0, up = ROOF): Thing[] => [block((from + to) / 2, 0, PLATE - base, to - from + 0.8, 6.4, 'coupling', { tall: 1 }), block(to + 1.2, 0, up - base, 2.4, 8.6, 'part', { rough: true, tall: up - RAILS })];
/** Something of the world outside that comes towards the train, just as fast. It is seen between two places of the stretch, from the far one on. */
const passing = (far: number, near: number, x: number, y: number, look: string, size: readonly [number, number, number], every: number, phase = 0): Thing => ({ kind: 'danger', at: far, x, y, look, shape: 'box', size, run: { s: near - far, speed: RIDE_SPEED, every, phase } });
/** Branches on both sides: in the middle of the roof she is safe. */
const branches = (far: number, near: number, y: number, every: number): Thing[] => [passing(far, near, -3.5, y + 1.7, 'branch', [1, 2.3, 1.5], every), passing(far, near, 3.5, y + 1.7, 'branch', [1, 2.3, 1.5], every, 0.45)];
/** A low footbridge with signals on it: she has to jump over it. */
const signals = (far: number, near: number, y: number, every: number, phase = 0): Thing => passing(far, near, 0, y + 0.75, 'signalbar', [0.9, 6, 0.5], every, phase);
export const STATION: RoundDef = {
  id: 'station',
  part: 'streets',
  name: { cs: 'Nádraží', en: 'The Railway Station' },
  motto: { cs: 'Prší, kufry jezdí samy a poštovní vlak nečeká.', en: 'It rains, the suitcases travel by themselves, and the mail train does not wait.' },
  music: 'station',
  ambience: 'amb_station',
  par: 10050,
  swift: 223,
  skills: ['units.plan', 'units.time', 'calc.addsub', 'number.place', 'geometry.shapes', 'written.divide', 'number.compare', 'grammar.sentence', 'read.whole', 'spell.capitals'],
  stretches: [
    // Suitcases as stairs, umbrellas as trampolines, over the roof of the platform and down with the first belt.
    part(
      'platform',
      232,
      { width: 9.5, turn: 12, say: 'station.start', lines: [{ at: 38, line: 'station.umbrella' }, { at: 116, line: 'station.belt' }] },
      trail([4, 0, 0], [18, 1.4, 0]),
      block(24, 1.6, 1.4, 3.6, 4.8, 'suitcase', { tall: 1.6 }),
      block(29.6, 0.4, 2.8, 3.6, 4.6, 'suitcase', { tall: 3 }),
      block(38, 0, 4.2, 9, 5, 'mailcart', { tall: 4.4 }),
      trail(...arcs([[20.6, 1.6, 0], [24, 1.6, 1.4], [29.6, 0.4, 2.8], [35.6, 0, 4.2]], 1.2), [40, 0, 4.2]),
      letter(40.4, -1.4, 4.2),
      trail([42, 0.2, 4.2]),
      umbrellas([[46.4, 0.4, 2.6, 5.6], [57.4, -1.4, 2.6, 5.6], [68.4, 0.4, 2.6, 8.8]], [79, -2.6, 9.6]),
      walkway(87, -4, 9.6, 18, 8, 'canopy', { tall: 0.9 }),
      // Whoever falls through the gap climbs up at the lamp and is back on the roof.
      trunk(99.6, -1.4, 0.5, 9.6, 'lamppost'),
      walkway(110, -4, 9.6, 19, 8, 'canopy', { tall: 0.9 }),
      trail([80, -2.8, 9.6], [84, -3.6, 9.6], ...arcs([[93, -4, 9.6], [103, -4, 9.6]], 1.8), [116, -3.4, 9.6]),
      letter(91, -7, 9.6),
      block(123.4, -3, 11.6, 2.8, 7, 'clock', { tall: 7.2 }),
      trail([119.6, -3.2, 11.8], [123.2, -3, 11.6]),
      letter(123.4, -5.4, 11.6),
      belt(-2, [128, 9.4], [157, 0.9], 6),
      trail([126.4, -2.6, 10.8], [131, -2, 8.7], [153, -2, 2.5], [160, -1, 0]),
      side([158, 4, 0], [150, 3.4, 0], [144, 1.6, 0]),
      stamp(142, -2, 0),
      // Beer for the dining car, and the empty barrels back.
      { kind: 'danger', at: 178, x: -17, look: 'barrel', shape: 'ball', size: 1.15, run: { x: 33, speed: 8, every: 2.9 } },
      { kind: 'danger', at: 196, x: 16, look: 'barrel', shape: 'ball', size: 1.15, run: { x: -33, speed: 8.6, every: 2.7, phase: 0.4 } },
      trail([163, 0, 0], [187, 0.6, 0], [206, 1.4, 0]),
      side([207, 4, 0], [210.6, 6, 0]),
      trunk(212.4, 6.4, 0.5, 7.4, 'lamppost'),
      side([211.3, 6.4, 0.6], [211.3, 6.4, 6.2], [212.4, 6.4, 7.4]),
      letter(212.4, 6.4, 7.4),
      trail([210, 0.6, 0], [228, 0, 0]),
    ),
    stop('timetable', 'snek', { mechanic: 'pick', skills: ['units.plan'] }, { say: 'station.snail' }),
    // The luggage hall: with the belt, against it, from belt to belt, up one that runs down, over flaps, and out through the chute.
    part(
      'belts',
      274,
      { width: 10.5, turn: 34, say: 'station.stamper', lines: [{ at: 62, line: 'station.luggage' }, { at: 170, line: 'station.escalator' }, { at: 204, line: 'station.flaps' }] },
      trail([3, 0, 0], [12, 0, 0]),
      belt(0, [16, 1.5], [58, 1.5], 6),
      { kind: 'danger', at: 32, x: 0, y: 2.8, look: 'stamper', shape: 'box', size: [1.5, 2, 1.3], cycle: { period: 3.2, on: 0.9 } },
      { kind: 'danger', at: 46, x: 0, y: 2.8, look: 'stamper', shape: 'box', size: [1.5, 2, 1.3], cycle: { period: 3.2, on: 0.9, phase: 0.45 } },
      trail([14.4, 0, 0.6], [19, 0, 1.5], [56, 0, 1.5]),
      block(61.8, 1, 1.3, 3, 3.8, 'suitcase', { tall: 1.5 }),
      block(66.4, 2.4, 2.6, 4, 5, 'table', { tall: 2.8 }),
      belt(2.6, [68.6, 2.6], [102, 2.6], -6),
      { kind: 'danger', at: 101, x: 3.9, y: 3.25, look: 'parcel', shape: 'box', size: [0.9, 0.95, 0.65], run: { s: -30, speed: 6, every: 6.4 } },
      { kind: 'danger', at: 101, x: 1.3, y: 3.25, look: 'parcel', shape: 'box', size: [0.9, 0.95, 0.65], run: { s: -30, speed: 6, every: 6.4, phase: 0.5 } },
      trail([61.8, 1, 1.3], [66.4, 2.2, 2.6], [100, 2.6, 2.6]),
      letter(84, 2.6, 5),
      belt(0, [107, 2.6], [128, 2.6], 7),
      belt(5.6, [107, 2.6], [118, 2.6], -6),
      belt(-5.6, [107, 2.6], [136, 2.6], -6),
      belt(5.6, [121, 2.6], [148, 2.6], 7),
      belt(0, [132, 2.6], [168, 2.6], -6),
      belt(-5.6, [139, 2.6], [168, 2.6], 7),
      trail([103, 2, 3.6], [108.6, 0, 2.6], [122, 0.4, 2.6], [127, 5, 2.6], [140, 5.6, 2.6], [146, 1.6, 2.6], [151, -4.6, 2.6], [166, -5.6, 2.6]),
      // Beside the machine, for those who look around.
      side([171, 2, 0], [174, 5.4, 0]),
      ...[[177.6, 7.4, 1.6], [182.2, 6.2, 3.2], [186.8, 7.4, 4.8]].map(([at, x, top]): Thing => block(at as number, x as number, top as number, 3.4, 3.6, 'suitcase', { tall: (top as number) + 0.2 })),
      side([177.6, 7.4, 1.6], [182.2, 6.2, 3.2], [186.8, 7.4, 4.8]),
      letter(187.4, 7.4, 4.8),
      side([181, 3, 0.4], [174, -1, 0]),
      belt(-3, [175, 0.3], [203, 14], -4.6),
      // The cases come by turns on the left and on the right: between them there is just enough room.
      ...[-4.6, -1.4].map((x, i): Thing => ({ kind: 'danger', at: 202, x, y: 14.15, look: 'case', shape: 'box', size: [0.8, 0.8, 0.65], run: { s: -21, y: -10.3, speed: 6.2, every: 6.2, phase: i / 2 } })),
      trail([170, -4.6, 0.6], [175, -3, 0.4], [202, -3, 13.6]),
      walkway(208, -1.4, 14, 10, 8, 'gallery'),
      trail([204, -2.6, 14], [211, -0.4, 14]),
      letter(208, 1.8, 14),
      ...[0, 1, 2, 3, 4].map((i): Thing => block(216.4 + i * 4.6, 0, 14, 4.3, 5, 'flap', { thin: true, tall: 0.5, weak: 0.65 })),
      trail([213.4, 0, 14], [236, 0, 14]),
      belt(0, [238, 13.8], [264, 0.8], 7, { look: 'chute', slick: 0.85 }),
      trail([240, 0, 12.8], [263, 0, 1.4], [271, 0, 0]),
    ),
    stop('tour', 'kapelnik', { mechanic: 'lock', skills: ['units.plan', 'units.time'] }, { say: 'station.band' }),
    // Across the tracks, over a barrier that is a bridge, with the turntable to another track, and over wagons that are being shunted.
    part(
      'yard',
      244,
      {
        width: 15,
        turn: -30,
        land: [[TABLE.at - TABLE.wide, 0], [TABLE.at - TABLE.wide + 1, -TABLE.deep], [TABLE.at + TABLE.wide - 1, -TABLE.deep], [TABLE.at + TABLE.wide, 0], [244, 0]],
        gaps: [{ from: 64, to: 80, left: -8.5, look: 'street', y: -8 }],
        say: 'station.tracks',
        lines: [{ at: 50, line: 'station.lever' }, { at: 86, line: 'station.turntable' }],
      },
      { kind: 'danger', at: 26, x: -80, y: 4, look: 'shunter', shape: 'box', size: [3.4, 9, 4], run: { x: 160, speed: 20, every: 9 } },
      { kind: 'danger', at: 42, x: 80, y: 4, look: 'goods', shape: 'box', size: [3.4, 19, 4], run: { x: -160, speed: 17, every: 10.4, phase: 0.4 } },
      trail([3, 0, 0], [20, 0, 0], [34, 0, 0], [50, 2, 0], [58, 4.6, 0]),
      { kind: 'switch', at: 58, x: 4.8, y: 0.8, signal: 'barrier', look: 'lever', touch: true },
      ...[64.4, 68.9, 73.4, 77.9].map((at): Thing => block(at, 0, 0.3, 4.8, 3, 'part', { thin: true, tall: 0.6, call: { signal: 'barrier', y: -18, time: 1.5 } })).map((thing) => ({ ...thing, top: 18.3 }) as Thing),
      trail([60, 2.4, 0], [63, 0, 0.3], [79.6, 0, 0.3], [85, 2, 0]),
      valve(72, -11.6, 1.3, 3.4),
      letter(72, -13.4, 0),
      ...corners,
      ...bridge,
      trail([91, 5, 0], [97, 8.6, 0], [102, 8.4, 0.2], [110, 3.8, 0.2], [118, 0, 0.2], [126, 3.8, 0.2], [134, 8.4, 0.2], [140, 8, 0]),
      letter(118, 0, 0.2),
      valve(106, -5, -1.3, 3.6),
      valve(130, -4, -1.3, 3.6, 0.5),
      // The museum piece: a coach of the first railway, which was drawn by horses.
      side([143, 3, 0], [150, -7, 0]),
      block(155.4, -10, 1.7, 3.4, 4, 'crate', { tall: 1.9 }),
      block(160, -10.8, 3.4, 3.6, 4, 'crate', { tall: 3.6 }),
      block(167.4, -11, 5.2, 9.6, 5.4, 'horsecar', { tall: 5.4 }),
      side([155.4, -10, 1.7], [160, -10.8, 3.4], [164.4, -11, 5.2]),
      stamp(168.6, -11, 5.2),
      side([173, -8, 3], [172, -3, 0]),
      block(156, 1, 2.2, 8, 5.6, 'flatcar', { tall: 1.3, move: { s: 1.8, period: 6 } }),
      block(168, 1, 2.6, 8, 5.6, 'flatcar', { tall: 1.7, move: { s: 1.8, period: 6, phase: 0.5 } }),
      block(180, 1, 2.2, 8, 5.6, 'flatcar', { tall: 1.3, move: { s: 1.8, period: 6 } }),
      trail([144, 6, 0], [149, 2, 0.6], ...arcs([[156, 1, 2.2], [168, 1, 2.6], [180, 1, 2.2], [189, 1, 0]], 1.8)),
      letter(168, 2.6, 2.6),
      trail([192, 1, 0], [240, 0, 0]),
    ),
    stop('trip', 'mysky', { mechanic: 'tunnel', skills: ['grammar.sentence', 'grammar.verb'] }, { say: 'station.mice' }),
    // The great hall: up a column, over lamps and the hands of the clock, with the steam under the glass roof, and down in one long glide.
    part(
      'hall',
      302,
      { width: 16, turn: 44, say: 'station.hall', lines: [{ at: 86, line: 'station.clock' }, { at: 128, line: 'station.steam' }], cues: [{ at: 14, cue: 'pigeons' }, { at: 172, cue: 'doves' }] },
      trail([3, 0, 0], [22, -2.6, 0]),
      trunk(30, -4.6, 1.2, 14.4, 'column'),
      climb(30, -4.6, 1.2, 0, 14.4),
      valve(28.2, -4.6, 10, 3.4, 0.3),
      walkway(46, -4.6, 14.2, 28, 5, 'gallery'),
      trail([30, -4.6, 14.4], [34, -4.6, 14.2], [57, -4.6, 14.2]),
      letter(46, -6.2, 14.2),
      deck(65.4, -3, 14.8, 3.8, 3.8, 'lamp', { move: { x: 1.6, period: 5 } }),
      deck(72.6, -0.2, 15.4, 3.8, 3.8, 'lamp', { move: { x: -1.8, period: 5.6 } }),
      trail(...arcs([[58.6, -4.4, 14.2], [65.4, -3, 14.8], [72.6, -0.2, 15.4], [79.6, 2, 16]], 1.6)),
      walkway(85.6, 2, 16, 15, 5.4, 'gallery'),
      // Whoever has come down climbs up again here.
      trunk(82, 6.2, 1.1, 16, 'column'),
      trail([82, 2, 16], [90, 3.2, 16]),
      { kind: 'switch', at: 91, x: 3.6, y: 16.8, signal: 'clock', look: 'lever', touch: true },
      block(CLOCK.at, 2, CLOCK.y, 2.8, 3.2, 'part', { thin: true, tall: 0.6 }),
      ...hands,
      trail([93, 2.2, 16], [122, 2, 16]),
      letter(108, 2, 16),
      walkway(129.6, 2, 16, 16, 5.4, 'gallery'),
      trail([124, 2, 16], [135, 2, 16]),
      { kind: 'draft', at: 138, long: 18, x: 1, wide: 13, y: 2, tall: 28, lift: 13, look: 'steam' },
      trail([138, 1.8, 17.6], [143, 1.4, 20], [148, 1, 24.4], [152, 0.6, 27.4], [157, 0, 27.6]),
      walkway(167, 0, 26, 18, 4.6, 'girder'),
      { kind: 'danger', at: 169, x: 0, y: 27.4, look: 'globe', shape: 'ball', size: 1.1, move: { x: 4.6, period: 3 } },
      walkway(184, -1.6, 26.4, 9, 4, 'girder'),
      walkway(198.6, 0, 26.8, 11, 4.6, 'girder'),
      trail([161, 0, 26], [173, 0, 26], ...arcs([[175, -0.4, 26], [183, -1.6, 26.4], [194.6, 0, 26.8]], 1.6), [201, 0, 26.8]),
      letter(184, -3, 26.4),
      glide([203.6, 0, 26.8], [288, 0, 0], -5, 0.5),
      trail([291, 0, 0], [298, 0, 0]),
    ),
    stop('buffet', 'pekarka', { mechanic: 'hunt', skills: ['calc.addsub', 'number.place'] }, { say: 'station.baker', lines: [{ at: 22, line: 'station.porters' }] }),
    // Two strange porters. From basket to basket, over a tower of suitcases that wobbles, and above their caps.
    part(
      'porters',
      232,
      { width: 13.5, turn: -32, lines: [{ at: 40, line: 'station.wobble' }, { at: 112, line: 'station.nimrod', free: true }, { at: 188, line: 'station.pytlik', free: true }] },
      trail([3, 0, 0], [22, 0, 0]),
      cover(33, -4, 'basket', 5.4, 5.4),
      cover(52, 4.4, 'barrel', 5, 4.8),
      foe('pytlik', [62, -4], [43, 1.4], [64, 6]),
      trail([25, -1, 0], [33, -4, 0], [42.6, 0.4, 0], [52, 4.4, 0], [61, 1, 0]),
      side([62, -4, 0], [66, -9.6, 0]),
      hollow(68, -11.6, 0),
      side([69, -8, 0]),
      trail([65, 0, 0], [71, 0, 0]),
      ...[[76, 0, 1.6], [81.6, 1.2, 3.2], [87.2, -0.8, 4.8], [92.8, 0.6, 6.4]].map(([at, x, top]): Thing => block(at as number, x as number, top as number, 3.6, 4, 'wobble', { tall: (top as number) + 0.2, weak: 1.3 })),
      block(101, 0, 7.6, 9.4, 8, 'luggage', { tall: 7.8 }),
      trail(...arcs([[72.6, 0, 0], [76, 0, 1.6], [81.6, 1.2, 3.2], [87.2, -0.8, 4.8], [92.8, 0.6, 6.4], [98.6, 0, 7.6]], 1.1)),
      letter(102, -2.4, 7.6),
      cones(103.4, 1.6, 7.6),
      foe('nimrod', [110, -3], [126, 4]),
      cover(122, -7, 'basket', 5.4, 5.4),
      belt(1, [106, 7.4], [128.8, 8.6], 3.4, { wide: 3.8 }),
      trail([106.4, 0.6, 7.6], [117, 1, 8], [129, 1.6, 8.7]),
      trunk(132, 2, 3, 8.8, 'posters'),
      cover(146, 6, 'barrel', 5, 4.8),
      trail([132, 1.8, 8.8]),
      glide([134, 1.4, 8.8], [163, 0, 0]),
      cones(166, 1.6),
      { kind: 'trap', at: 174, x: 0, look: 'box' },
      { kind: 'trap', at: 182, x: -4.6, look: 'box' },
      { kind: 'trap', at: 184, x: 3.8, look: 'box' },
      trail([166, 0, 0], [174, 3.4, 0], [183, -0.4, 0], [194, 0, 0]),
      { kind: 'danger', at: 204, x: -26, y: 1.5, look: 'trolley', shape: 'box', size: [1.7, 5, 1.5], run: { x: 52, speed: 10, every: 5.2 } },
      trail([196, 0, 0], [228, 0, 0]),
    ),
    stop('platforms', 'vyr', { mechanic: 'gates', skills: ['units.time', 'geometry.shapes'] }, { say: 'station.owl' }),
    // Over a sleeping engine and its cat, up with its breath, and with a coal tub to the water tower.
    part(
      'depot',
      244,
      { width: 13, turn: 30, say: 'station.depot', lines: [{ at: 36, line: 'station.cat' }, { at: 116, line: 'station.spout' }] },
      trail([3, 0, 0], [16, 0, 0]),
      block(21, 0, 1.6, 3.6, 4.6, 'coalbox', { tall: 1.8 }),
      block(26, 0, 3.2, 3.6, 4.6, 'coalbox', { tall: 3.4 }),
      block(34.4, 0, 4.6, 9.4, 5.8, 'tender', { tall: 4.8 }),
      block(43.6, 0, 7.2, 7.4, 6.6, 'cab', { tall: 7.4 }),
      block(58.4, 0, 5.6, 22, 4.4, 'boiler', { tall: 5.8 }),
      { kind: 'foe', who: 'cat', beat: [[56, 0]], y: 5.6 },
      trail(...arcs([[17.6, 0, 0], [21, 0, 1.6], [26, 0, 3.2], [32, 0, 4.6]], 1.2), [37, 0, 4.6], [40, 0, 7], [46, 0, 7.2], [49.4, 0, 5.8], [52.4, 0, 7.4], [56, 0, 8.6], [59.6, 0, 7.2], [62, 0, 5.6], [65, 0, 5.6]),
      letter(45, 2, 7.2),
      trunk(67.4, 0, 1.2, 8.6, 'chimney'),
      trail([65.6, 0, 6.2], [65.6, 0, 7.8], [67.4, 0, 8.6]),
      { kind: 'draft', at: 66, long: 18, x: 0, wide: 11, y: 8, tall: 20, lift: 13, look: 'steam' },
      trail([70, 0, 11.6], [75, 0, 15.6], [80, 0, 19.6], [84, 0, 19.8]),
      walkway(91, 0, 18, 9, 5.4, 'gantry'),
      trail([88, 0, 18], [94, 0, 18]),
      block(107.6, 0, 17.4, 5, 5, 'tub', { thin: true, tall: 1.2, move: { s: 7.8, period: 8.4 } }),
      trail([97.6, 0, 18], [107.6, 0, 17.6], [117.6, 0, 18]),
      walkway(124.6, 0, 18, 10, 5.4, 'gantry'),
      cones(121.6, 1.7, 18),
      trail([121, 0, 18], [128, 0, 18]),
      { kind: 'switch', at: 141, x: 8, y: 21, signal: 'spout', look: 'bell' },
      ...[3, 7.2, 11.4, 15.2].map((r): Thing => block(147, r, 18, 4.6, 3.2, 'part', { thin: true, tall: 0.6, call: { signal: 'spout', s: -r, x: -r, time: 1.8 } })),
      walkway(152, 0, 18, 11, 9, 'watertower'),
      trail([130.6, 0, 18], [146, 0, 18], [154, 0, 18]),
      letter(152, -1.8, 18),
      glide([156.6, 0, 18], [210, 0, 0], 4, 0.5),
      trail([212, 0, 0], [240, 0, 0]),
    ),
    stop('captain', 'kanka', [{ mechanic: 'lock', skills: ['written.divide'] }, { mechanic: 'pick', skills: ['read.whole', 'read.facts'] }], { say: 'station.captain', how: 'station.answer' }),
    // Expresses cross the way. Up to the signals, whose arms are never still, and along the telegraph wire.
    part(
      'signals',
      226,
      { width: 15, turn: -26, say: 'station.express', lines: [{ at: 106, line: 'station.wire' }], cues: [{ at: 178, cue: 'waiting' }] },
      { kind: 'danger', at: 25, x: -140, y: 4.6, look: 'express', shape: 'box', size: [3.6, 34, 4.6], run: { x: 280, speed: 38, every: 8.4 } },
      { kind: 'danger', at: 42, x: 140, y: 4.6, look: 'express', shape: 'box', size: [3.6, 34, 4.6], run: { x: -280, speed: 38, every: 8.4, phase: 0.45 } },
      trail([3, 0, 0], [18, 0, 0], [33.6, 0, 0], [58, 0, 0]),
      block(63, 0, 12.4, 1.6, 5.4, 'ladder', { rough: true, tall: 12.6 }),
      trail([61.5, 0, 0.6], [61.5, 0, 11.6], [64, 0, 12.4]),
      walkway(71, 0, 12.4, 14.4, 5.4, 'footbridge'),
      trail([66, 0, 12.4], [76, 0, 12.4]),
      letter(71, 2, 12.4),
      walkway(83.2, 0, 12.6, 5, 4.6, 'semaphore', { move: { y: 1.2, period: 4.8 } }),
      walkway(90.8, -0.8, 13, 5, 4.6, 'semaphore', { move: { y: 1.2, period: 4.8, phase: 0.5 } }),
      walkway(98.2, 0.6, 13.4, 5, 4.6, 'semaphore', { move: { y: 1.2, period: 4.8 } }),
      // Whoever has come down climbs up again here.
      trunk(104, 3.4, 0.6, 13.6, 'mast'),
      trail(...arcs([[77, 0, 12.4], [83.2, 0, 12.6], [90.8, -0.8, 13], [98.2, 0.6, 13.4], [104.4, 0, 13.6]], 1.8)),
      walkway(107, 0, 13.6, 9, 5, 'footbridge'),
      rope([111.2, 0, 13.6], [137, 3, 12.8], 'wire', 1.2),
      trail([108, 0, 13.6], [111.6, 0, 13.6], [124, 1.5, 12], [136.6, 3, 12.8]),
      walkway(141, 3, 12.8, 8, 5.4, 'signalbox'),
      trail([139, 3, 12.8], [143, 3, 12.8]),
      glide([144.6, 2.8, 12.8], [184, 0, 0], 0),
      side([185, -5, 0], [189, -10, 0]),
      trunk(191.4, -10.6, 0.9, 8.6, 'pipes'),
      side([189.9, -10.6, 0.6], [189.9, -10.6, 7.4], [191.4, -10.6, 8.6]),
      stamp(191.4, -10.6, 8.6),
      trail([186, 0, 0], [222, 0, 0]),
    ),
    stop('departure', 'vypravci', { mechanic: 'chain', skills: ['calc.muldiv', 'number.compare'] }, { say: 'station.master' }),
    // All aboard: up the ladder of the last wagon. The surprise begins when she stands on its roof.
    part('boarding', 18, { width: 4.4, say: 'station.allaboard' }, trail([2, 0, 0], [15, 0, 0])),
    part(
      'train',
      166,
      {
        width: 4.4,
        turn: 20,
        land: [[1, 0], [3, ROOF], [166, ROOF]],
        country: [[0, BED]],
        deck: 'wagon',
        gaps: [[28, 32.4], [60, 64.8], [92, 97], [127, 132]].map(([from, to]) => ({ from: from as number, to: to as number, look: 'rails' as const, y: RAILS })),
        lines: [{ at: 24, line: 'station.moving' }, { at: 64, line: 'station.branches' }],
        hum: 'train_loop',
        cues: [{ at: 9, cue: 'depart' }],
      },
      block(14, 0, ROOF, 28, 8.6, 'part', { rough: true, tall: ROOF - RAILS }),
      trail([-0.6, 0, 0.6], [-0.6, 0, ROOF - 1], [3, 0, ROOF], [24, 0, ROOF]),
      ...[[28, 32.4], [60, 64.8], [92, 97], [127, 132]].flatMap(([from, to]) => coupling(from as number, to as number)),
      trail(...arcs([[26, 0, ROOF], [34.4, 0, ROOF]], 1.6), [46, 0, ROOF]),
      letter(48, -3, ROOF),
      trail([50, 0, ROOF], ...arcs([[58, 0, ROOF], [67, 0, ROOF]], 1.6), [80, 0, ROOF]),
      ...branches(230, 40, ROOF, 6.2),
      letter(82, 3, ROOF),
      trail([84, 0, ROOF], ...arcs([[90, 0, ROOF], [99, 0, ROOF]], 1.7)),
      block(110, 0, ROOF + 1.5, 10, 5, 'lantern', { tall: 1.6 }),
      trail(...arcs([[101.6, 0, ROOF], [107, 0, ROOF + 1.5]], 1.2), [109, 0, ROOF + 1.5]),
      letter(110.4, 0, ROOF + 4),
      trail([113.6, 0, ROOF + 1.5], [118, 0, ROOF], ...arcs([[125, 0, ROOF], [134, 0, ROOF]], 1.7), [162, 0, ROOF]),
    ),
    // Through the night: a barrel on wheels, a wagon full of pumpkins, hens and a cat, wagons that sway, signals and branches.
    part(
      'night',
      196,
      {
        width: 4.4,
        turn: -14,
        land: [[182, 0], [184, FLOOR - ROOF], [196, FLOOR - ROOF]],
        country: [[0, BED - ROOF]],
        deck: 'wagon',
        gaps: [[0, 72], [78, 146], [174, 179]].map(([from, to]) => ({ from: from as number, to: to as number, look: 'rails' as const, y: RAILS - ROOF })),
        lines: [{ at: 34, line: 'station.hens' }],
        hum: 'train_loop',
      },
      signals(150, 7, 0, 5.6),
      block(17, 0, -0.4, 26, 3.6, 'tank', { tall: 8 }),
      trail(...arcs([[-2, 0, 0], [6.4, 0, -0.4]], 1.6), [16, 0, -0.4]),
      letter(18, 0, 2.6),
      trail([20, 0, -0.4], [27, 0, -0.4]),
      // The open wagon: walls around a floor that lies deep.
      block(35.4, 0, -3.2, 1.2, 8.6, 'part', { tall: 6 }),
      block(53, 0, -5.8, 36, 8.6, 'openwagon', { tall: 3.2 }),
      trail([31, 0, 0.6], [36, 0, -2], [39, 0, -5.8]),
      block(44, -2.4, -4.2, 3, 3.4, 'pumpkin', { tall: 1.6 }),
      block(47.6, 1.6, -3.4, 3.2, 3.6, 'pumpkin', { tall: 2.4 }),
      { kind: 'foe', who: 'cat', beat: [[54, 0]], y: -5.8 },
      block(61, 0, -3.8, 4, 6, 'hay', { tall: 2 }),
      letter(47.4, -2.9, -5.8),
      trail([42, 1.4, -5.8], [47.6, 1.6, -3.4], [51, 0.8, -2.4], [54, 0, -1.6], [57, 0, -2.6], [61, 0, -3.8]),
      block(66.6, 0, -2.4, 3.4, 5, 'crate', { tall: 3.4 }),
      trail(...arcs([[61, 0, -3.8], [66.6, 0, -2.4]], 1.4), [69.6, 0, -1.6], [73.4, 0, 0]),
      block(73.2, 0, 0, 2.4, 8.6, 'part', { rough: true, tall: ROOF - RAILS }),
      // Two coaches that sway.
      block(95, 0, 0, 27, 8.6, 'swaying', { tall: 5, move: { x: 1.1, period: 4.4 } }),
      block(127, 0, 0, 27, 8.6, 'swaying', { tall: 5, move: { x: 1.1, period: 4.4, phase: 0.5 } }),
      block(80, 0, PLATE - ROOF, 4, 6.4, 'coupling', { tall: 1 }),
      block(111, 0, PLATE - ROOF, 6, 6.4, 'coupling', { tall: 1 }),
      block(143.4, 0, PLATE - ROOF, 6, 6.4, 'coupling', { tall: 1 }),
      ...[82.7, 114.7].map((at): Thing => block(at, 0, -0.2, 2, 7, 'part', { rough: true, tall: ROOF - RAILS })),
      block(147.2, 0, 0, 2.4, 8.6, 'part', { rough: true, tall: ROOF - RAILS }),
      ...branches(232, 60, 0, 7.4),
      trail(...arcs([[76, 0, 0], [84.6, 0, 0]], 1.7), [94, 0, 0]),
      trail([99, 0, 0], [105, 0, 0], ...arcs([[107, 0, 0], [116.6, 0, 0]], 1.8), [126, 0, 0]),
      trail([131, 0, 0], [137, 0, 0], ...arcs([[139, 0, 0], [149, 0, 0]], 1.8), [172, 0, 0]),
      ...coupling(174, 179, ROOF),
      trail(...arcs([[172, 0, 0], [180.6, 0, 0]], 1.6), [186, 0, -5.6], [193, 0, FLOOR - ROOF]),
    ),
    stop('mailcar', 'razitko', { mechanic: 'hunt', skills: ['spell.capitals', 'grammar.noun'] }, { width: 8.6, say: 'station.sorting', country: [[0, BED - FLOOR]], deck: 'mailcar', hum: 'train_loop' }),
    // Over the coal, through the warm smoke, along the engine to its very front. There the snow begins.
    part(
      'engine',
      118,
      {
        width: 4.4,
        turn: 10,
        country: [[0, BED - FLOOR]],
        gaps: [{ from: 8, to: 118, look: 'rails', y: RAILS - FLOOR }],
        deck: 'mailcar',
        say: 'station.coal',
        hum: 'train_loop',
        lines: [{ at: 44, line: 'station.driver' }, { at: 92, line: 'station.end' }],
        cues: [{ at: 40, cue: 'snow' }],
      },
      block(11, 0, PLATE - FLOOR, 6.6, 6.4, 'coupling', { tall: 1 }),
      block(26, 0, 5.4, 26, 8, 'mailtender', { rough: true, tall: 8 }),
      trail([3, 0, 0], ...arcs([[5, 0, 0], [10.6, 0, PLATE - FLOOR]], 1.3), [12.4, 0, 2.4], [12.4, 0, 4.4], [15, 0, 5.4]),
      steps(18.6, 3, { far: 5.6, high: 1.1, swing: 1.2, look: 'coal', first: 6.5, long: 3.8, wide: 4 }),
      { kind: 'draft', at: 34, long: 14, x: 0, wide: 9, y: 4, tall: 14, lift: 10, look: 'smoke' },
      trail([33, 0, 9.4], [38, 0, 11], [43, 0, 12], [48, 0, 9.8]),
      block(52.4, 0, 7.8, 13, 8.2, 'mailcab', { tall: 10 }),
      letter(52, -2.6, 7.8),
      trail([54, 0, 7.8], [57, 0, 7.8]),
      block(78, 0, 5.4, 38, 4.6, 'mailboiler', { tall: 8 }),
      block(66, 0, 6.8, 2.8, 2.8, 'dome', { tall: 1.6 }),
      block(74, 0, 6.8, 2.8, 2.8, 'dome', { tall: 1.6 }),
      trail([60, 0, 6.6], ...arcs([[62.6, 0, 5.4], [66, 0, 6.8], [74, 0, 6.8], [79, 0, 5.4]], 1.2), [94, 0, 5.4]),
      block(110, 0, 5.4, 26, 6, 'mailfront', { tall: 8 }),
      trail([98, 0, 5.4], [112, 0, 5.4]),
    ),
  ],
  secrets: [
    {
      theme: 'cellar',
      stretches: [
        part('lost', 74, { width: 6, turn: 40, say: 'station.lost' }, trail([3, 0, 0], [16, 0, 0]), steps(22, 4, { far: 5, high: 1.5, swing: 1.2, look: 'suitcase' }), deck(43, 0, 6.4, 6, 4, 'shelf'), trail([42, 0, 6.4], [46, 0, 6.4], [56, 0, 0], [71, 0, 0]), letter(43, 0, 6.4)),
        stop('lost', 'stracena', { mechanic: 'pick', skills: ['units.plan', 'story.steps'], gold: true }, { width: 8, say: 'station.cow' }),
      ],
    },
  ],
};
