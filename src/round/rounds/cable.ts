import type { BlockSpec, DangerSpec, RoundDef, Spot, Thing } from '../types';
import { arcs, block, bouncer, cones, cover, deck, glide, hollow, letter, low, part, rope, side, stamp, steps, stop, trail } from './kit';
import { type Heights, ramp, slide } from './slopes';

/**
 * Round 8: the cable car. Above a sea of clouds: on the roof of the old red cabin past the pylons, over swinging gondolas and a hanging
 * bridge, with the wind over an abyss, through the engine room to the summit, and down again with an avalanche behind.
 */

/** The old cabin: from where to where it goes, and how long that takes. */
const CAR = { at: 40.5, far: 100, high: 17, time: 11, roof: 0.1 } as const;
const GOES = { signal: 'car', s: CAR.far, y: CAR.high, time: CAR.time, again: true } as const;
/** A place on its roof as it comes by at `at`, `up` above the roof. */
const aboard = (at: number, x: number, up = 0): Spot => [at, x, CAR.roof + (CAR.high * Math.min(CAR.far, Math.max(0, at - CAR.at - 1))) / CAR.far + up];
/** Something that sticks out of a pylon right above the roof. */
const plank = (at: number): Thing => ({ kind: 'danger', at, x: 0, y: aboard(at, 0, 0.62)[2], look: 'catwalk', shape: 'box', size: [0.45, 5.6, 0.32] });
/** Snow that the wind blows off the cables on one half of the roof. */
const drift = (at: number, x: number): Thing => ({ kind: 'danger', at, x, y: aboard(at, 0, 2.6)[2], look: 'shower', shape: 'box', size: [1, 1.7, 2.6], cycle: { period: 2.4, on: 1.9 } });

/** Seats of the lift that go around a lying wheel. */
const seats = (at: number, y: number, radius: number, period: number, count: number, flat: 1 | -1): Thing[] =>
  Array.from({ length: count }, (_, i) => block(at, 0, y, 4.2, 5.4, 'chair', { thin: true, tall: 0.5, wheel: { radius, period, phase: i / count, flat } }));
/** Places on half a turn of the lying wheel, from its near side to its far side. */
const halfTurn = (at: number, y: number, radius: number, flat: 1 | -1): Spot[] =>
  Array.from({ length: 9 }, (_, i): Spot => {
    const a = Math.PI + (Math.PI * i) / 8;
    return [at + radius * Math.cos(a), radius * Math.sin(a) * flat, y];
  });
const gondola = (at: number, x: number, top: number, more: Partial<BlockSpec> = {}): Thing => block(at, x, top, 7.6, 5.8, 'gondola', { tall: 4.6, ...more });

/** Heights of the hanging bridge. */
const BRIDGE = { from: 20, to: 112, deep: 5 } as const;
const hang = (at: number): number => {
  const t = (at - (BRIDGE.from + BRIDGE.to) / 2) / ((BRIDGE.to - BRIDGE.from) / 2);
  return -BRIDGE.deep * (1 - t * t) + 0.1;
};
/** Its boards, each 2.9 long. After some of them others are missing: over a small hole one can run, over a large one one has to jump. */
const HOLES: Readonly<Record<number, number>> = { 3: 2.3, 7: 3.6, 11: 2.3, 17: 2.3, 20: 3.6 };
const boards = Array.from({ length: 24 }, (_, i) => i).reduce<number[]>((all, i) => {
  const at = i === 0 ? 21.9 : (all[i - 1] as number) + 2.9 + (HOLES[i - 1] ?? 0.25);
  // The rock in the middle carries it.
  all.push(i > 0 && (all[i - 1] as number) < 64 && at > 60.6 ? 71.4 : at);
  return all;
}, []).filter((at) => at < BRIDGE.to);

/** Pinnacles on the way to the summit. */
const PINNACLES = [[40.4, -0.6, 4.2], [48.6, 0.8, 4.5], [56.8, -0.6, 4.8], [65, 0.6, 5], [73.2, -0.8, 5.2], [81.4, 0.6, 5.5], [89.6, -0.6, 5.7], [97.6, 0.4, 5.9]] as const satisfies readonly Spot[];

/** What comes down from the edge above, again and again, on those who climb. */
const cornice = (at: number, x: number, y: number, period: number, phase = 0): Thing => ({ kind: 'danger', at, x, y, look: 'cornice', shape: 'box', size: [1.1, 1.5, 1.5], cycle: { period, on: 1.1, phase } });
/** A bucket on a long rope that the wind swings to and fro. */
const bucket = (at: number, y: number, x: number, period: number, phase = 0): Thing => ({ kind: 'danger', at, x: 0, y, look: 'bucket', shape: 'ball', size: 0.95, move: { x, period, phase } });
const icicle = (at: number, x: number, drop = 13): Thing => ({ kind: 'danger', at, x, look: 'icicle', shape: 'ball', size: 0.8, drop });
/** Something in the snow that one should not run into. */
const inTheWay = (look: string, at: number, x: number, size: DangerSpec['size'] = 1): Thing => ({ kind: 'danger', at, x, look, shape: typeof size === 'number' ? 'ball' : 'box', size });

const SLOPE: Heights = [[10, 0], [62, -14], [112, -26], [166, -42], [226, -58]];
const CLIFF: Heights = [[50, -11], [96, -20], [124, -24]];

export const CABLE: RoundDef = {
  id: 'cable',
  part: 'peaks',
  name: { cs: 'Lanovka', en: 'The Cable Car' },
  motto: { cs: 'Nad mraky, nad ledem a hlavně nekoukat dolů!', en: 'Above the clouds, above the ice, and whatever you do, do not look down!' },
  music: 'cable',
  ambience: 'amb_peaks',
  par: 9750,
  swift: 223,
  skills: ['units.mass', 'number.compare', 'grammar.verb', 'geometry.lines', 'story.share', 'spell.capitals', 'story.price', 'grammar.sentence'],
  stretches: [
    // The yard of the valley station: old cabins, icicles, the first abyss and the first wire.
    part(
      'valley',
      190,
      { width: 11, turn: 16, land: [[62, 0], [92, 2], [190, 5]], gaps: [{ from: 98.4, to: 102.8, look: 'deep', y: -16 }, { from: 122, to: 148, look: 'deep', y: -14 }], say: ['cable.start', 'cable.hello'], lines: [{ at: 60, line: 'cable.icicles' }, { at: 106, line: 'cable.wire' }] },
      trail([6, 0, 0], [22, -0.4, 0]),
      block(27.6, -1, 2.3, 4.4, 6, 'drift', { tall: 3 }),
      block(38.4, -2.6, 4.6, 10, 6.4, 'oldcabin', { tall: 4.6 }),
      block(51.4, 5.2, 5.4, 9, 6.4, 'oldcabin', { tall: 5.4 }),
      trail(...arcs([[27.6, -1.4, 2.3], [35.4, -2, 4.6]], 1.2), [39, -1.8, 4.6]),
      letter(41.6, -3.6, 4.6),
      trail([42.6, -0.6, 4.6], [45.4, 1.6, 6.8], [48.6, 3.4, 5.4], [54, 4, 5.4], [58, 3, 4], [64, 0.6, 0.2]),
      icicle(72, 1.4),
      icicle(79, -1.2),
      icicle(86, 1.2),
      low(trail([68, 0, 0], [72, -1.2, 0], [79, 1.4, 0], [86, -1.2, 0], [95, 0, 0], [105, 0, 0])),
      low(block(100.6, 0, 0.12, 8, 3, 'plank', { tall: 0.4 })),
      low(block(112.4, 0, 2.2, 3.4, 5, 'spool')),
      deck(119, 0, 6.6, 5.4, 6, 'gantry'),
      rope([121.4, 0, 6.6], [148, 0, 7.6], 'wire', 0.9),
      deck(151, 0, 7.6, 7, 6, 'gantry'),
      low(trail([107, 0, 0], [112.4, 0, 2.2])),
      trail([115.4, 0, 6], [119, 0, 6.6], [122, 0, 6.6], [134, 0, 6.3], [147, 0, 7.5], [151, 0, 7.6]),
      letter(152.6, 2.2, 7.6),
      low(block(166, 0, 2.4, 9, 5.6, 'oldcabin', { tall: 3 })),
      trail([154, 0, 7.8], [159, 0, 9], [163, 0, 7], [168, 0, 6.8], [174, 0, 5.2]),
      low(trail([176, 0, 0], [187, 0, 0])),
    ),
    stop('depot', 'vypravci', { mechanic: 'lock', skills: ['units.mass', 'written.add'] }, { say: 'cable.depot' }),
    // On the roof of the old cabin, and on over the small ones.
    part(
      'ride',
      304,
      {
        width: 13,
        turn: -22,
        land: [[34, 0], [148, 17], [174, 17], [276, 27], [304, 28]],
        gaps: [
          { from: 34, to: 148, look: 'deep', y: -16 },
          { from: 176, to: 276, look: 'deep', y: 0 },
        ],
        say: 'cable.car',
        lines: [{ at: 54, line: 'cable.hold' }, { at: 164, line: 'cable.gondolas' }, { at: 201, line: 'cable.through' }],
      },
      trail([4, 0, 0], [36, 0, 0.1]),
      block(CAR.at, 0, CAR.roof, 11, 7, 'cablecar', { tall: 5.4, call: GOES }),
      // A rail in front, so that nobody runs over the edge.
      block(CAR.at + 5.2, 0, CAR.roof + 1, 0.4, 6.6, 'rail', { tall: 1, call: GOES }),
      { kind: 'switch', at: 40.8, x: 0, y: CAR.roof + 0.7, signal: 'car', look: 'cord', touch: true },
      plank(65),
      drift(83, 1.9),
      drift(100, -1.9),
      plank(117),
      trail([40.8, 0, 0.1], [44, 0, 0.1]),
      // The first ones come only when it goes fast.
      trail(aboard(62, 0, 1.2), aboard(65, 0, 2.4), aboard(68.6, 0, 1), aboard(72, 0), aboard(78, -1.7), aboard(86, -1.8), aboard(93, 0), aboard(100, 1.8), aboard(108, 0.6), aboard(114, 0), aboard(117, 0, 2.4)),
      letter(...aboard(120, 0, 2.6)),
      trail(aboard(126, 0), aboard(136, 0), [146, 0, 18.4], [150, 0, 17], [172, 0, 17]),
      cones(158, -3, 17),
      block(166, 9, 19.2, 5, 4.6, 'rock', { tall: 4 }),
      letter(166, 9, 19.2),
      gondola(182.6, 0, 17.4, { move: { s: 1.9, period: 6.4 } }),
      gondola(194.4, 0.8, 18.4, { move: { s: 1.9, period: 6.4, phase: 0.5 } }),
      trail(...arcs([[174.6, 0, 17], [182.6, 0, 17.4], [194.4, 0.8, 18.4]], 1.6)),
      // One of them stands open: through it, below its roof.
      ...([[0, 19, 5.8, 'opencabin', { tall: 0.5 }], [0, 23.6, 5.8, 'cabinroof', { tall: 0.4, thin: true }], [-2.95, 23.4, 0.3, 'cabinwall', { tall: 4.4 }], [2.95, 23.4, 0.3, 'cabinwall', { tall: 4.4 }]] as const).map(([x, top, wide, look, more]) => block(207.4, x, top, 10.4, wide, look, { ...more, move: { y: 1.3, period: 5.2 } })),
      trail([200.6, 0.4, 20.4], [205, 0, 19.2], [212.2, 0, 19.2]),
      deck(220, 0, 20.8, 7.4, 7, 'gantry'),
      trail([215, 0, 21.4], [218, 0, 20.8], [223, 0, 20.8]),
      rope([223.4, 0, 20.8], [248.6, 0, 24.6], 'wire', 1),
      deck(251.6, 0, 24.6, 6.4, 7, 'gantry'),
      letter(237, 0, 25),
      trail([225, 0, 20.8], [237, 0, 21.8], [248.6, 0, 24.6], [252, 0, 24.6]),
      gondola(260.8, -1.4, 25.2, { move: { x: 3.6, period: 6 } }),
      gondola(270, 1.4, 26.2, { move: { x: -3.6, period: 6 } }),
      trail(...arcs([[254, 0, 24.6], [260.8, 0, 25.2], [270, 0, 26.2], [278, 0, 27]], 1.6), [300, 0, 28]),
    ),
    stop('terrace', 'rys', { mechanic: 'pick', skills: ['number.compare', 'number.round'], or: ['tunnel'] }, { say: 'cable.terrace' }),
    // A narrow ledge above the depth, and a tall wall.
    part(
      'wall',
      128,
      {
        width: 10,
        turn: 24,
        land: [[24, 0], [84, 5], [92.5, 5], [101, 29], [128, 30]],
        gaps: [
          { from: 28, to: 84, left: -4.2, look: 'deep', y: -16 },
          { from: 64.6, to: 68.4, right: -4.2, look: 'deep', y: -16 },
        ],
        say: 'cable.ledge',
        lines: [{ at: 78, line: 'cable.buckets' }],
      },
      low(trail([4, 0, 0], [20, -2, 0], [30, -7, 0])),
      icicle(38, -6.4),
      icicle(45, -8),
      low(block(53, -7.2, 1.7, 2.4, 5.6, 'rock', { tall: 2.4 })),
      icicle(59, -6.4),
      icicle(76, -7.4),
      low(block(66.5, -7, 0.12, 7.4, 2.8, 'plank', { tall: 0.4 })),
      low(block(46, 1, 0.4, 3.6, 3.6, 'needle', { tall: 18 })),
      low(trail([38, -8.2, 0], [45, -6, 0]), side([45.4, -4.6, 1.4], [46, -1.6, 2.6]), letter(46, 1.2, 0.4), trail([49.6, -7, 0.4], [53, -7.2, 2], [59, -8, 0], [63, -7, 0], [70, -7, 0], [78, -6.8, 0], [86, -5.4, 0], [90, -1, 0])),
      block(98, 0, 29, 11, 21, 'cliff', { rough: true, tall: 27 }),
      bucket(91.6, 12, 6, 4.4),
      cornice(92.2, -4.4, 18.6, 3.4),
      bucket(91.6, 24, 6, 4, 0.5),
      trail([92, 0, 5.6], [92, 0, 8], [92, -4.4, 11], [92, -4.4, 15.6], [92, 1.6, 19], [92, 1.6, 27.4], [95, 1, 29]),
      letter(91.8, 7.2, 16),
      trail([99, 0, 29], [106, 0, 29.4]),
      low(side([108, -2, 0], [112, -6, 0]), hollow(114, -7.6, 0), side([116, -5, 0])),
      trail([110, 0, 29.6], [124, 0, 30]),
    ),
    // The eagle's crest: chains over clefts, and his shadow.
    part(
      'crest',
      126,
      { width: 8, turn: 14, land: [[26, 0], [56, 2], [126, 4]], gaps: [{ from: 32, to: 54, look: 'deep', y: -16 }, { from: 84.6, to: 89, look: 'deep', y: -14 }], owl: { every: 7.5 }, hum: 'wind_high', say: 'cable.eagle' },
      low(cover(18, -3, 'overhang', 6, 5.4), cover(70, 3, 'overhang', 6, 5.4), cover(104, -2.6, 'overhang', 6, 5.4)),
      low(trail([4, 0, 0], [18, -2.6, 0], [28, -1, 0])),
      ...[[35.6, -0.6, 0.3], [41.2, 0.4, 0.8], [46.8, 0, 1.3], [52, 0.6, 1.8]].map(([at, x, y]) => block(at as number, x as number, y as number, 3.6, 3.8, 'needle', { tall: 18 })),
      rope([31.4, -5.4, 0.4], [55, -4.6, 2.2], 'chain', 1.2),
      trail([30, -0.8, 0], [35.6, -0.6, 0.3], [41.2, 0.4, 0.8], [46.8, 0, 1.3], [55.6, 0.6, 2.1]),
      letter(43, -5, 1.4),
      low(trail([58, 1, 0], [70, 3, 0], [80, 0, 0], [83, 0, 0], [87, 0, 2.4], [91, 0, 0], [98, -1.6, 0])),
      low(block(99.6, 5.4, 3, 7, 3, 'rock', { tall: 4 })),
      low(side([96, 2, 0], [98.6, 4.4, 3]), stamp(100.6, 5.6, 3), side([104, 2.4, 0.6])),
      low(trail([104, -2.6, 0], [112, 0, 0], [122, 0, 0])),
    ),
    stop('chapel', 'kamzik', { mechanic: 'gates', skills: ['grammar.verb', 'words.family'], or: ['pick'] }, { say: 'cable.chapel' }),
    // The hanging bridge: boards that break, boards that are missing, and wind from the side.
    part(
      'bridge',
      134,
      { width: 9, turn: -18, land: [[112, 0], [134, 1]], gaps: [{ from: BRIDGE.from, to: BRIDGE.to, look: 'deep', y: -20 }], wind: { x: 4.6, gust: 1, period: 5 }, say: 'cable.bridge', lines: [{ at: 58, line: 'cable.gust' }] },
      trail([4, 0, 0], [19, 0, 0]),
      ...boards.map((at) => block(at, 0, hang(at), 2.9, 4.2, 'board', { tall: 0.3, weak: 1.3, thin: true })),
      block(66, 0, hang(66), 6.4, 6, 'needle', { tall: 18 }),
      trail(...boards.filter((at) => at < 62).map((at): Spot => [at, 0, hang(at)]), [66, 0, hang(66)]),
      letter(67, 2, hang(66)),
      trail(...boards.filter((at) => at > 70).map((at): Spot => [at, 0, hang(at)]), [114, 0, 0], [130, 0, 1]),
    ),
    // With the wind over the abyss.
    part(
      'gale',
      124,
      { width: 12, turn: 10, land: [[28, 0], [98, -6], [124, -6]], gaps: [{ from: 29, to: 98, look: 'deep', y: -26 }], wind: { s: 8, gust: 0.6, period: 5 }, say: 'cable.gale' },
      trail([4, 0, 0], [13.6, 0, 0]),
      block(17, 0, 9, 4, 4, 'pylon', { rough: true, tall: 9 }),
      deck(23.4, 0, 9.2, 8.6, 6, 'gantry'),
      trail([14.5, 0, 0.6], [14.5, 0, 8], [17, 0, 9.2], [21, 0, 9.2]),
      letter(22.4, -2.2, 9.2),
      trail([24, 0, 9.2], [26, 0, 9.2]),
      { kind: 'draft', at: 60, long: 10, x: 0, wide: 16, y: -22, tall: 30, lift: 12, look: 'snow' },
      trail([27.4, 0, 9.4], [31, 0, 11.6], [40, 1, 9.4], [60, 2, 4.2], [76, 1, 0], [96, 0, -5.4]),
      trail([100, 0, -6], [121, 0, -6]),
    ),
    stop('dome', 'hvezdar', { mechanic: 'tunnel', skills: ['geometry.lines', 'geometry.perimeter'] }, { say: 'cable.dome' }),
    // The chair lift: around the lying wheels, up with the upright one, and from seat to seat.
    part(
      'chairs',
      208,
      { width: 14, turn: -24, land: [[73, 0], [94, 0], [97, 12], [124, 12], [187, 14], [208, 14]], gaps: [{ from: 27, to: 69, look: 'deep', y: -18 }, { from: 126.4, to: 185.6, look: 'deep', y: -4 }], say: 'cable.chairs', lines: [{ at: 78, line: 'cable.pylon' }, { at: 116, line: 'cable.seats' }] },
      trail([4, 0, 0], [22.6, 0, 0]),
      ...seats(35.3, 0.55, 9, 18, 9, 1),
      ...seats(59.3, 0.55, 9, 18, 9, -1),
      trail(...halfTurn(35.3, 0.6, 9, 1)),
      trail(...halfTurn(59.3, 0.6, 9, -1)),
      letter(59.3, 10.6, 0.6),
      trail([71, 0, 0], [86, 0, 0]),
      block(91, 0, 12.6, 4.4, 4.4, 'pylon', { rough: true, tall: 12.6 }),
      trail([88.2, 0, 0.8], [88.2, 0, 11.6], [91, 0, 12.6], [96, 0, 13.4], [102, 0, 12], [122, 0, 12]),
      letter(88, 3, 9),
      // Two rows: while one goes up the other one comes down.
      ...Array.from({ length: 8 }, (_, i) => block(131 + i * 7.1, i % 2 ? 2 : -2, 12.3 + i * 0.22, 5, 4.4, 'chair', { thin: true, tall: 0.5, move: { s: i % 2 ? -2.1 : 2.1, period: 6.6 } })),
      trail([123, 0, 12], ...Array.from({ length: 8 }, (_, i): Spot => [131 + i * 7.1, i % 2 ? 1.6 : -1.6, 12.3 + i * 0.22]), [189, 0, 14], [204, 0, 14]),
      letter(166.5, 3, 14.3),
    ),
    stop('halfway', 'zajic', { mechanic: 'lock', skills: ['story.share', 'written.divide'], or: ['pick'] }, { say: 'cable.halfway' }),
    // The engine room: belts, weights, stamping pistons, and out through the chimney with the steam.
    part(
      'engine',
      212,
      { width: 9, turn: 12, land: [[52, 0], [69, 7], [134, 7], [136, 20], [212, 22]], gaps: [{ from: 52.4, to: 69, look: 'deep', y: -5 }], say: 'cable.engine', lines: [{ at: 46, line: 'cable.weights' }, { at: 112, line: 'cable.valve' }], hum: { loop: 'engine_loop', to: 132 } },
      trail([4, 0, 0], [17, -2, 0]),
      block(31, -2.5, 0.07, 26, 4.4, 'drivebelt', { tall: 0.4, belt: { s: 4.6 } }),
      block(31, 2.5, 0.07, 26, 4.4, 'drivebelt', { tall: 0.4, belt: { s: -4.6 } }),
      ...([[25, -2.5, 0], [32, 2.5, 0.4], [39, -2.5, 0.6]] as const).map(([at, x, phase]): Thing => ({ kind: 'danger', at, x, y: 1.4, look: 'steam', shape: 'box', size: [0.8, 2.3, 1.4], cycle: { period: 2.8, on: 1.1, phase } })),
      trail([20, -2.4, 0], [30, -2.4, 0], [42, -2, 0], [48, 0, 0]),
      block(54.6, 0, 0.9, 5.8, 6, 'weight', { tall: 3, move: { y: 1.7, period: 6 } }),
      block(60.5, 0, 3, 5.8, 6, 'weight', { tall: 3, move: { y: 1.7, period: 6, phase: 0.5 } }),
      block(66.4, 0, 5.1, 5.8, 6, 'weight', { tall: 3, move: { y: 1.7, period: 6 } }),
      trail(...arcs([[54.6, 0, 1.6], [60.5, 0, 3.4], [66.4, 0, 5.8]], 1), [72, 0, 7.2], [80, 0, 7]),
      ...([[88, 0], [95, 0.3], [102, 0.6]] as const).map(([at, phase]): Thing => ({ kind: 'danger', at, x: 0, y: 10, look: 'piston', shape: 'box', size: [0.75, 3.4, 0.9], move: { y: 2, period: 3, phase } })),
      block(82, -6.7, 9.6, 9, 3.4, 'boiler', { tall: 3 }),
      side([76.6, -3, 7], [79, -5.8, 9.8], [80, -6.7, 9.6]),
      stamp(82.4, -6.7, 9.6),
      trail([83, 0, 7], [105, 0, 7]),
      { kind: 'danger', at: 111, x: 0, y: 7.7, look: 'crank', shape: 'bar', size: [6.4, 0.3, 0.3], turn: 0.2 },
      trail([107, 1.4, 7], [111, 2.4, 9], [115, 0.4, 7], [119, 0.8, 7], [122.6, 0.8, 7]),
      { kind: 'switch', at: 122.6, x: 1, y: 7.8, signal: 'valve', look: 'valve', touch: true },
      { kind: 'draft', at: 129, long: 7, x: 0, wide: 9, y: 7, tall: 20, lift: 13, look: 'steam', signal: 'valve' },
      trail([126.4, 0.4, 7.6], [129, 0, 12], [129.4, 0.6, 14.6]),
      letter(129.6, 1.8, 17.4),
      trail([130, 0.6, 20], [131, 0, 22], [134, 0, 23.6], [141, 0, 21], [146, 0, 20.4]),
      low(block(162, 0, 2.2, 5, 8, 'drift', { tall: 3 })),
      low(trail([150, 0, 0], [158, 0, 0.4], [162, 0, 2.2], [167, 0, 0.4], [208, 0, 0])),
      low(cones(174, 0.4, 0)),
      low(letter(190, -5.6, 5.6, true)),
    ),
    stop('bells', 'vyr', { mechanic: 'hunt', skills: ['spell.capitals', 'spell.letters'], or: ['pick'] }, { say: 'cable.bells', cues: [{ at: 6, cue: 'bells' }] }),
    // Rising air at the warm rocks, and the nest of the eagle.
    part(
      'ridge',
      104,
      { width: 12, turn: -14, land: [[30, 0], [92, 5], [104, 5]], gaps: [{ from: 31, to: 90, look: 'deep', y: -18 }], hum: 'wind_high', say: 'cable.thermal', lines: [{ at: 60, line: 'cable.nest' }] },
      trail([4, 0, 0], [15, 0, 0]),
      low(block(18, 0, 2, 3.4, 6, 'rock', { tall: 3 })),
      block(24.4, 0, 4.4, 7, 8, 'rock', { tall: 5 }),
      { kind: 'draft', at: 50, long: 10, x: 0, wide: 13, y: -12, tall: 32, lift: 13, look: 'warm' },
      trail([18, 0, 2], [22.6, 0, 4.4], [26.6, 0, 4.4], [31, 0, 6.6], [45, 0, 2.4], [49, 0, 6], [50, 0, 13]),
      letter(50.6, -2.4, 15.6),
      trail([51, -0.8, 17.6], [53, 0, 17.6]),
      block(72, 3, 11, 4, 4, 'needle', { tall: 26 }),
      deck(72, 3, 12, 7, 7, 'nest'),
      trail([56, 0.8, 17], [70, 3, 12.4], [72, 3, 12]),
      stamp(73, 6, 14.6),
      trail([75, 2.6, 12], [78, 2, 14], [90, 0.4, 6.4], [94, 0, 5], [101, 0, 5]),
    ),
    // Over the pinnacles in a storm, past the vane, and up the last wall.
    part(
      'storm',
      164,
      { width: 11, turn: -14, land: [[34, 4], [104, 6], [138, 7], [144, 17], [164, 18]], gaps: [{ from: 36, to: 102, look: 'deep', y: -12 }], wind: { x: 5, gust: 1, period: 4.4 }, say: 'cable.storm' },
      low(trail([4, 0, 0], [30, 0, 0])),
      low(cover(16, 5.4, 'overhang', 6, 5)),
      ...PINNACLES.map(([at, x, y]) => block(at, x, y, 5.8, 5, 'needle', { tall: 24 })),
      trail([34, -0.4, 4], ...PINNACLES.slice(0, 4)),
      block(65, 6.4, 5.6, 3.8, 3.8, 'needle', { tall: 24 }),
      letter(65, 6.4, 5.6),
      trail(...PINNACLES.slice(4), [104, -0.6, 6]),
      { kind: 'danger', at: 118, x: 0, look: 'vane', shape: 'bar', size: [7, 0.32, 0.32], turn: 0.2 },
      low(trail([111, 1.4, 0], [118, 3, 2.4], [124, 0, 0], [134, 0, 0])),
      block(141, 0, 17, 6, 22, 'cliff', { rough: true, tall: 12 }),
      cornice(137.2, 0.4, 12, 3.2),
      trail([137, -1, 7.6], [137, -1, 9], [137, 3, 10.6], [137, 3, 15.8], [140, 2, 17], [160, 0, 18]),
    ),
    stop('summit', 'razitko', { mechanic: 'chain', skills: ['number.compare'] }, { say: 'cable.summit' }),
    // The avalanche.
    part(
      'slope',
      226,
      { width: 14, turn: 22, land: SLOPE, gaps: [{ from: 86, to: 92, look: 'deep', y: -28 }], chase: { look: 'avalanche', gap: 19, pace: 0.86 }, say: ['cable.crack', 'cable.run'], lines: [{ at: 96, line: 'cable.wave' }], cues: [{ at: 187, cue: 'back' }] },
      low(trail([4, 0, 0], [16, 0, 0], [28, 3, 0], [40, -3, 0], [52, 0, 0])),
      low(inTheWay('treetop', 28, -1.4), inTheWay('treetop', 30, 7), inTheWay('treetop', 40, 2), inTheWay('treetop', 41, -8)),
      ramp(60, 0, -13.6, { high: 4.6, wide: 7 }),
      trail([54, 0, -12], [60, 0, -11.6], [63.4, 0, -7.6], [68, 0, -9.6], [74, 0, -16.6]),
      letter(63.6, 0, -7.8),
      low(trail([78, 0, 0], [84, 0, 0], [89, 0, 2.6], [94, 0, 0])),
      slide(SLOPE, [[98, 0], [112, -3.4], [126, 3.4], [140, 0]], { wide: 7, pull: 5 }),
      low(inTheWay('treetop', 108, 4), inTheWay('treetop', 124, -3.4)),
      low(inTheWay('fence', 152, -4.4, [0.5, 5, 0.6]), inTheWay('fence', 164, 4.4, [0.5, 5, 0.6])),
      low(trail([144, 0, 0], [152, 4, 0], [164, -4, 0], [174, 0, 0])),
      low(letter(164, -7.6, 0)),
      ramp(186, 0, -46.9, { high: 5, wide: 8 }),
      trail([180, 0, -44.8], [186, 0, -44.8], [189.6, 0, -40.6], [195, 0, -43], [201, 0, -50.6]),
      low(inTheWay('treetop', 210, 3.4), inTheWay('treetop', 211, -4)),
      low(trail([205, 0, 0], [212, -0.4, 0], [223, 0, 0])),
    ),
    part(
      'cliff',
      124,
      { width: 12, turn: -10, land: CLIFF, chase: { look: 'avalanche', gap: 19, pace: 0.88 }, lines: [{ at: 84, line: 'cable.edge' }] },
      low(inTheWay('treetop', 16, 1.4), inTheWay('treetop', 17, -6.4), inTheWay('treetop', 30, -2), inTheWay('treetop', 31, 6)),
      low(trail([4, 0, 0], [16, -2.4, 0], [30, 2, 0], [40, 0, 0])),
      low(block(47, 0, 1.6, 2, 13, 'log', { tall: 2 })),
      low(trail([43, 0, 0.4], [47, 0, 2.4], [52, 0, 0], [60, 0, 0])),
      low(bouncer(66, 0, 0.9, 6, 'treetop', 4.4)),
      low(letter(69, 0, 7.6)),
      low(trail([74, 0, 1.4], [80, -3, 0], [92, 3, 0], [104, 0, 0], [122, 0, 0])),
      low(inTheWay('fence', 80, 4.4, [0.5, 5, 0.6]), inTheWay('fence', 92, -4.4, [0.5, 5, 0.6])),
    ),
    // Over the edge, while everything thunders down below her. Then it is quiet.
    part(
      'leap',
      70,
      { width: 13, turn: -4, land: [[1, 0], [50, -20], [70, -20]], gaps: [{ from: 1.4, to: 50, look: 'deep', y: -36 }] },
      { kind: 'draft', at: 30, long: 34, x: 0, wide: 26, y: -40, tall: 27, lift: 9, look: 'snow' },
      glide([0.6, 0, 0], [54, 0, -20], 1, 0.5),
    ),
    part('hush', 60, { width: 12, turn: 8, land: [[60, -1]], say: 'cable.hush' }, low(trail([4, 0, 0], [56, 0, 0]))),
    stop('rescue', 'bernardyn', [{ mechanic: 'pick', skills: ['story.price', 'data.chart'] }, { mechanic: 'tunnel', skills: ['grammar.sentence'], or: ['gates'] }], { say: 'cable.rescue' }),
    part('rescue', 50, { width: 12, say: 'cable.end' }, trail([3, 0, 0], [42, 0, 0])),
  ],
  secrets: [
    {
      theme: 'ice',
      stretches: [
        part('grotto', 76, { width: 6, turn: 36, say: 'cable.grotto' }, trail([3, 0, 0], [15, 0, 0]), steps(21, 3, { far: 5, high: 1.4, swing: 1.4, look: 'stone' }), letter(31, 1.4, 4.2), trail([35, 0.6, 3.4], [41, 0, 0], [72, 0, 0])),
        stop('grotto', 'hajny', { mechanic: 'lock', skills: ['story.steps', 'story.share'], or: ['pick'], gold: true }, { width: 8 }),
      ],
    },
  ],
};
