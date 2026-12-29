import type { RoundDef, Spot, Thing } from '../types';
import { arcs, block, cones, cover, deck, glide, hollow, letter, low, part, side, stamp, stones, stop, trail, trunk } from './kit';
import { type Heights, ramp, slide } from './slopes';

/**
 * Round 9: a clear night under the northern lights. Curtains of light carry her up, flowers of ice wake them. Over a dark lake, through a
 * labyrinth, under a glacier and up a frozen waterfall she comes to the highest peak, where a letter hangs in the light that is for her.
 */

/** A curtain of northern light from the height `y` up to `top`. */
const light = (at: number, long: number, x: number, wide: number, y: number, top: number, more: Partial<Extract<Thing, { kind: 'draft' }>> = {}): Thing => ({ kind: 'draft', at, long, x, wide, y, tall: top - y, lift: 9, look: 'aurora', ...more });
/** A flower of ice in which a light sleeps. It wakes when she comes near; `touch` false: only when a cone hits it. */
const flower = (at: number, x: number, y: number, signal: string, touch = true): Thing => ({ kind: 'switch', at, x, y, signal, look: 'iceflower', touch });
/** A wall of the labyrinth: from one place to another, along the way or across it. */
const wall = (from: readonly [at: number, x: number], to: readonly [at: number, x: number], more = {}): Thing => {
  const [long, wide] = [Math.abs(to[0] - from[0]) + 1.8, Math.abs(to[1] - from[1]) + 1.8];
  return block((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, 5.2, long, wide, 'icewall', { tall: 6, ...more });
};
/** What joins two walls above a passage. */
const arch = (from: readonly [at: number, x: number], to: readonly [at: number, x: number]): Thing => wall(from, to, { tall: 1.2, look: 'icearch' });
/** Where a glider is who has left the place `from` in the direction of another one. */
const sinks = (from: Spot, at: number, x: number): Spot => [at, x, from[2] - Math.hypot(at - from[0], x - from[1]) * 0.32];
/** Nuts along a glide that goes on through several places. */
const sail = (from: Spot, ...places: readonly (readonly [at: number, x: number])[]): Thing => {
  const all: Spot[] = [from];
  for (const [at, x] of places) all.push(sinks(all[all.length - 1] as Spot, at, x));
  return trail(...all);
};
/** An icicle that falls as soon as she comes. */
const icicle = (at: number, x: number, y: number, drop = 13): Thing => ({ kind: 'danger', at, x, y: y + 0.8, look: 'icicle', shape: 'ball', size: 0.8, drop });

/** Heights of the ground where slides have to follow it. */
const MAZE: Heights = [[118, 0], [168, -8], [214, -8]];
const GLACIER: Heights = [[18, 0], [68, -10], [77, -10], [120, -2], [177, -2], [187, -10], [330, -10]];
const DESCENT: Heights = [[14, 0], [48, -9], [80, -18], [92, -18.6], [114, -26], [150, -33], [188, -44], [206, -46], [236, -46]];

/** Crystals that sing, each a little higher than the one before. */
const NOTES = [[76, 0, -9], [81.2, -2.6, -8.3], [86.4, 0.4, -7.4], [91.6, 3, -6.2], [96.8, 0.2, -5.1], [102, -2.8, -4], [107.2, 0, -2.9], [112.4, 2.6, -1.8], [117.6, 0, -0.9]] as const;

export const AURORA: RoundDef = {
  id: 'aurora',
  part: 'peaks',
  name: { cs: 'Polární záře', en: 'Northern Lights' },
  motto: { cs: 'Nejkrásnější světla svítí nejtišeji.', en: 'The most beautiful lights are the quietest.' },
  music: 'aurora',
  ambience: 'amb_aurora',
  par: 14000,
  swift: 233,
  skills: ['pattern.sequence', 'geometry.perimeter', 'grammar.noun', 'unknown.box', 'geometry.lines', 'number.place', 'number.round', 'read.whole', 'written.times', 'words.meaning'],
  stretches: [
    // A path with lanterns, the first flower of ice, the first curtain of light.
    part(
      'lanterns',
      176,
      { width: 10, turn: 16, land: [[34, 1.4], [56, 0.4], [176, 0.4]], say: 'aurora.start', lines: [{ at: 60, line: 'aurora.flower' }, { at: 90, line: 'aurora.light' }, { at: 146, line: 'aurora.hello', free: true }] },
      low(trail([4, 0, 0], [22, -2.4, 0]), letter(23, -2.6, 0), trail([25, -2.4, 0], [33, 0, 0])),
      block(40, 0.6, 2.9, 5, 6.4, 'snowrock', { tall: 4 }),
      block(45.4, -1.6, 4.1, 5.4, 6, 'snowrock', { tall: 5 }),
      trail([35.4, 0.4, 1.8], [40, 0.6, 2.9], [42.6, -0.4, 4.6], [46, -1.6, 4.1], [50.6, -1.2, 2], [54, -0.6, 0.4]),
      block(66, 0, 0.46, 15, 19.4, 'icefloor', { tall: 0.5, slick: 0.85 }),
      trail([57, -0.6, 0.4], [66, 3.4, 0.4], [76, 0, 0.4]),
      flower(86, -2.2, 1.2, 'first'),
      trail([79, -1, 0.4], [86, -2.2, 0.4]),
      light(97, 12, 0.6, 11, 0.4, 14.6, { signal: 'first', lift: 8 }),
      block(120, 1, 10, 15, 11, 'snowcliff', { tall: 12 }),
      trail([91, -1, 0.4], [97.4, 0, 0.8], [100, 0.4, 3], [102, 0.6, 8], [106, 0.8, 12], [112, 1, 12], [116, 1, 10]),
      letter(119, 4.4, 10),
      trail([121, 1.4, 10], [125, 1, 10]),
      glide([126.6, 1, 10], [159, 0, 0.4], -3, 0.5),
      trail([161, 0, 0.4], [172, 0, 0.4]),
    ),
    stop('shore', 'zajic', { mechanic: 'chain', skills: ['pattern.sequence'] }, { say: 'aurora.hare' }),
    // The dark lake: floes that drift, pillars that rise out of it, a light above an iceberg, ice that breaks.
    part(
      'lake',
      268,
      { width: 17, turn: -26, land: [[8, 0], [28, -3], [268, -3]], gaps: [{ from: 40, to: 232, left: -92, right: 84, look: 'water', y: -4.2 }], say: 'aurora.lake', lines: [{ at: 88, line: 'aurora.pillars' }, { at: 192, line: 'aurora.thin' }] },
      low(trail([4, 0, 0], [26, 0, 0])),
      block(50, 0, -3, 23, 17, 'icefield', { tall: 1.6, slick: 0.8 }),
      trail([30, 0, -3], [42, -3, -3], [51, 3, -3], [59, 0.6, -3]),
      letter(51, 6, -3),
      block(66.4, -0.6, -3, 5.6, 5.6, 'floe', { tall: 1.6 }),
      block(74.4, 1.2, -3, 5.6, 5.6, 'floe', { tall: 1.6, move: { x: 2.6, period: 7 } }),
      block(82.4, -1.2, -3, 5.6, 5.6, 'floe', { tall: 1.6, move: { x: -2.6, period: 6.4 } }),
      trail(...arcs([[60.4, 0, -3], [66.4, -0.6, -3], [74.4, 0.8, -3], [82.4, -0.8, -3], [89.6, 0, -3]])),
      block(95, 0, -3, 13, 11, 'icefield', { tall: 1.6 }),
      flower(94, 0, -2.2, 'pillars'),
      trail([90, 0, -3], [100, -0.4, -3]),
      ...[[105.4, -1.6], [111.8, 1.6], [118.2, -1.6], [124.6, 1.6], [131, 0]].map(([at, x], i) => block(at as number, x as number, -5.8, 4.8, 4.8, 'pillar', { tall: 5, call: { signal: 'pillars', y: 3.4, time: 0.8 + i * 0.4 } })),
      trail(...arcs([[105.4, -1.6, -2.4], [111.8, 1.6, -2.4], [118.2, -1.6, -2.4], [124.6, 1.6, -2.4], [131, 0, -2.4], [137, 0, -3]], 1.6)),
      block(142, 0, -3, 15, 11, 'icefield', { tall: 1.6 }),
      light(138, 12, 0, 10, -3, 12.6, { lift: 8 }),
      block(159, 0, 9.4, 12, 7, 'berg', { tall: 14 }),
      trail([138.6, 0, -2.6], [141, 0, 1], [143.4, 0, 6], [147, 0, 10.4], [153, 0, 10.8], [157, 0, 9.4]),
      letter(159, -2.2, 9.4),
      trail([161, 0, 9.4], [163, 0, 9.4]),
      glide([164.2, 0, 9.4], [199, 0, -3], 3, 0.45),
      block(199.4, 0, -3, 6.4, 7, 'floe', { tall: 1.6 }),
      // A little iceberg that one sees from above.
      ...[[193.4, 7.4], [187.2, 10.8]].map(([at, x]) => block(at as number, x as number, -3, 4, 4, 'floe', { tall: 1.6 })),
      block(181.2, 12.6, -0.7, 4.6, 5, 'berg', { tall: 4 }),
      block(175.8, 12.8, 1.8, 5.6, 5.6, 'berg', { tall: 6 }),
      side([198, 2.6, -3], [193.4, 7.4, -3], [187.2, 10.8, -3], [181.2, 12.6, -0.7], [176.4, 12.8, 1.8]),
      stamp(175.6, 12.8, 1.8),
      side([181.2, 12.2, -0.7], [187.2, 10.4, -3], [193.4, 7, -3], [199, 2, -3]),
      ...[207, 214.4, 221.8, 229].map((at, i) => block(at, i % 2 ? 0.8 : -0.8, -3, 7.2, 8.4, 'thinice', { tall: 0.5, weak: 1.2 })),
      trail([200, 0, -3], [207, -0.6, -3], [214.4, 0.6, -3], [221.8, -0.6, -3], [229, 0.6, -3], [236, 0, -3], [264, 0, -3]),
      // The low way for those who come down too early.
      ...Array.from({ length: 26 }, (_, i) => block(63.4 + i * 6.6, -11.4 + (i % 2) * 1.4, -3, 4, 4, 'floe', { tall: 1.6 })),
    ),
    stop('rescue', 'bernardyn', { mechanic: 'pick', skills: ['geometry.perimeter'] }, { say: 'aurora.bernard' }),
    // A labyrinth of ice with shadows in its walls; its tops can be walked on. Then down a slide.
    part(
      'maze',
      214,
      { width: 12, turn: 28, land: MAZE, say: 'aurora.maze', lines: [{ at: 56, line: 'aurora.shadows' }, { at: 88, line: 'aurora.gate' }] },
      trail([4, 0, 0], [22, 0, 0]),
      block(66, 0, 0.06, 88, 23.6, 'icefloor', { tall: 0.4, slick: 0.5 }),
      wall([26, -11.1], [26, -4.3]),
      arch([26, -2.5], [26, 2.5]),
      wall([26, 4.3], [26, 11.1]),
      wall([40, -11.1], [40, 4.1]),
      arch([40, 5.9], [40, 11.1]),
      wall([41.8, -11.1], [52.2, -11.1]),
      arch([54, -11.1], [54, -5.5]),
      wall([54, -3.7], [54, 11.1]),
      wall([55.8, -3.7], [65, -3.7]),
      arch([66.8, -3.7], [73.4, -3.7]),
      wall([75.2, -3.7], [86.2, -3.7]),
      wall([88, -11.1], [88, 0.7]),
      arch([88, 2.5], [88, 7.1]),
      wall([88, 8.9], [88, 11.1]),
      wall([104, -11.1], [104, -4.5]),
      wall([104, 4.5], [104, 11.1]),
      block(104, 0, 5, 1.5, 7.2, 'icegate', { tall: 6, call: { signal: 'gate', y: -5.6, time: 1.5 } }),
      trail([24, 0, 0], [31, 0, 0]),
      // Up on the walls lies a stamp.
      block(34.6, -9, 2.6, 3.6, 4, 'iceblock', { tall: 4 }),
      side([29, -4, 0], [31.6, -8, 0.4], [34.6, -9, 2.6], [40, -10, 5.2], [46, -11.1, 5.2], [53, -11, 5.2], [54, -4.6, 5.2], [59, -3.7, 5.2], [86, -3.7, 5.2], [88, -2, 5.2], [88, 9.4, 5.2]),
      stamp(88, 10.4, 5.2),
      trail([34, 3, 0], [40, 8, 0], [47, 5, 0], [47, -4, 0], [50, -7.4, 0], [56, -7.4, 0], [66, -7.4, 0], [70.6, -5.6, 0]),
      side([76, -7.4, 0], [82, -8, 0]),
      letter(84, -7.6, 0),
      side([80, -7.4, 0], [73, -7, 0]),
      trail([70.6, -2, 0], [72, 1, 0]),
      side([66, 5, 0], [61, 8, 0]),
      letter(59, 8.6, 0),
      side([65, 7, 0], [73, 4.4, 0]),
      trail([78, 4, 0], [88, 4.5, 0], [92, 4, 0]),
      cones(93, 3.6),
      flower(98.4, 8.6, 6.2, 'gate', false),
      trail([95, 1.6, 0], [99.6, 0, 0], [110, 0, 0], [116, 0, 0]),
      slide(MAZE, [[118, 0], [130, 3.8], [144, -3.8], [157, 3], [170, 0]], { pull: 5.5, wide: 7 }),
      low(letter(144, -6.6, 0)),
      low(trail([172, 0, 0], [180, 0, 0])),
      trail([183, 0, -7.6], [188, 0, -5.8], [194, 0, -6.6], [200, 0, -8], [210, 0, -8]),
    ),
    stop('archive', 'vyr', { mechanic: 'hunt', skills: ['grammar.noun', 'grammar.verb'] }, { say: 'aurora.owl' }),
    // Under the glacier: crystals that sing, a bridge that grows, a light that breathes; and out through the mouth of the cave.
    part(
      'glacier',
      330,
      { width: 11, turn: -36, land: GLACIER, gaps: [{ from: 130.6, to: 168, look: 'deep', y: -34 }], say: 'aurora.glacier', lines: [{ at: 70, line: 'aurora.notes' }, { at: 118, line: 'aurora.bridge' }, { at: 184, line: 'aurora.breath' }] },
      low(trail([4, 0, 0], [15, 0, 0])),
      slide(GLACIER, [[18, 0], [30, 3], [44, -3], [56, 2.6], [69, 0]], { pull: 5, wide: 6.8 }),
      // Every one of them is a tone of the song.
      ...NOTES.map(([at, x, y]) => block(at, x, y, 3.5, 3.5, 'note', { tall: 2.4 })),
      trail(...arcs([[71, 0, -10], ...NOTES, [124, 0, -2]], 1.2)),
      letter(NOTES[5][0], NOTES[5][1], NOTES[5][2] + 0.6),
      flower(125.6, 0, -1.2, 'bridge'),
      trail([125.6, 0, -2], [128.4, 0, -2]),
      ...[133.8, 140, 146.2, 152.4, 158.6, 164.8].map((at, i) => block(at, i % 2 ? 9.2 : -9.2, -2, 6, 4.6, 'span', { tall: 1, call: { signal: 'bridge', x: i % 2 ? -9.2 : 9.2, time: 0.7 + i * 0.4 } })),
      icicle(143, 0.8, -2),
      icicle(156, -0.8, -2),
      trail([131, 0, -2], [143, -1.2, -2], [150, 0, -2], [156, 1.2, -2], [168, 0, -2], [174, 0, -2]),
      letter(150, 0, -1.6),
      low(trail([178, 0, 0], [192, 0, 0])),
      side([188, 4, -10], [194, 7.4, -10]),
      hollow(196, 9.4, -10),
      side([196, 7, -10], [200, 3, -10]),
      light(207, 13, 0, 13, -10, 11, { cycle: { period: 5.6, on: 4.2 } }),
      deck(230, 0, 7, 12, 7, 'iceshelf', { tall: 1.2 }),
      trail([203, 0, -10], [208, 0, -9], [211, 0, -4], [214, 0, 3], [218, 0, 9], [224, 0, 9], [229, 0, 7]),
      letter(231, -2.4, 7),
      ...[[241, 1.6, 7.2], [248.4, -1.6, 7.4], [255.8, 1.6, 7.6]].map(([at, x, y]) => deck(at as number, x as number, y as number, 5.6, 5, 'thinice', { weak: 1.1 })),
      deck(264, 0, 8, 8, 6, 'iceshelf', { tall: 1.2 }),
      trail(...arcs([[234, 0, 7], [241, 1.2, 7.2], [248.4, -1.2, 7.4], [255.8, 1.2, 7.6], [262.4, 0, 8]], 1.4)),
      glide([267.4, 0, 8], [316, 0, -10], 2),
      trail([318, 0, -10], [326, 0, -10]),
    ),
    stop('burrow', 'svist', { mechanic: 'lock', skills: ['unknown.box', 'unknown.think'] }, { say: 'aurora.marmot' }),
    // Up the frozen waterfall, against blocks that slide down the river, and over the gorge with two lights that breathe.
    part(
      'icefall',
      226,
      { width: 14, turn: 26, land: [[38, 0], [43, 24], [121, 24], [184, 12], [226, 9]], gaps: [{ from: 122, to: 184, look: 'deep', y: -4 }], say: 'aurora.fall', lines: [{ at: 50, line: 'aurora.river' }, { at: 106, line: 'aurora.gorge' }] },
      trail([4, 0, 0], [30, 0, 0]),
      block(48, 0, 24, 20, 21, 'icefall', { rough: true, tall: 26 }),
      deck(35.8, 4.6, 12.4, 3.4, 5, 'iceledge'),
      trail([36, 0, 0.2], [37.4, 0, 1], [37.4, 0, 6], [37.4, 3.6, 9], [37.4, 4, 11.6], [36.4, 4.4, 12.4]),
      letter(35.8, 6, 12.4),
      { kind: 'danger', at: 37.3, x: 0.6, y: 6.4, look: 'chunk', shape: 'box', size: [1.1, 1.5, 1.4], cycle: { period: 3.4, on: 1.1 } },
      { kind: 'danger', at: 37.3, x: -2.6, y: 18.4, look: 'chunk', shape: 'box', size: [1.1, 1.5, 1.4], cycle: { period: 3.2, on: 1, phase: 0.5 } },
      trail([37.2, 2, 13.6], [37.4, -2.4, 15.4], [37.4, -2.4, 23], [40, -2, 24], [46, 0, 24]),
      block(82, 0, 24.05, 46, 13, 'icefloor', { tall: 0.4, slick: 0.72 }),
      ...[-4.4, 0, 4.4].map((x, i): Thing => ({ kind: 'danger', at: 112, x, look: 'slider', shape: 'ball', size: 1.3, run: { s: -58, speed: 7.5, every: 3.9, phase: i * 0.36 } })),
      trail([56, 0, 24], [68, -2.2, 24], [80, 2.2, 24]),
      side([84, 5, 24], [86.4, 8, 24.4]),
      block(91, 9.4, 25.6, 6, 5.6, 'snowrock', { tall: 4 }),
      letter(90, 9.4, 25.6),
      trail([84, 2.2, 24], [100, -2.2, 24], [112, 0, 24], [118, 0, 24]),
      light(134, 14, 0, 18, -4, 25, { cycle: { period: 6, on: 3.8 } }),
      light(158, 14, 0, 18, -4, 25, { cycle: { period: 6, on: 3.8, phase: 0.45 } }),
      block(141, -5.6, 9, 6.6, 6.6, 'pinnacle', { tall: 16 }),
      block(165, 5.6, 9, 6.6, 6.6, 'pinnacle', { tall: 16 }),
      trail([120, 0, 24], [125, 0, 26], [134, 0, 23.4], [148, 0, 23]),
      letter(152, 0, 21.4),
      trail([155, 0, 20.6], [165, 0, 22.6], [172, 0, 22.4], [186, 0, 17.4], [200, 0, 12.4]),
      low(trail([204, 0, 0], [222, 0, 0])),
    ),
    stop('horns', 'kamzik', { mechanic: 'gates', skills: ['geometry.lines', 'parts.picture'] }, { say: 'aurora.chamois' }),
    // Footprints of the hunters in the snow, an owl above it, and light that shines out of a crevasse.
    part(
      'tracks',
      262,
      {
        width: 14,
        turn: -30,
        owl: { every: 6.5 },
        gaps: [
          { from: 126, to: 138, look: 'deep', y: -16 },
          { from: 208, to: 219, look: 'deep', y: -16 },
        ],
        say: 'aurora.tracks',
        lines: [{ at: 26, line: 'aurora.shadow' }, { at: 92, line: 'aurora.nets' }, { at: 116, line: 'aurora.crevasse' }],
      },
      trail([4, 0, 0], [24, 0, 0]),
      cover(34, -4.4, 'snow', 7, 6.4),
      cover(58, 4.6, 'snow', 7, 6.4),
      cover(83, -4.2, 'snow', 7, 6.4),
      trail([28, -2, 0], [34, -4.4, 0], [46, 0, 0], [58, 4.6, 0], [70, 0, 0], [83, -4.2, 0], [92, -1, 0]),
      letter(46, 8, 0),
      letter(70, -9, 0),
      cones(94, 1),
      { kind: 'trap', at: 104, x: 0, look: 'net' },
      { kind: 'trap', at: 112, x: -5, look: 'net' },
      { kind: 'trap', at: 113, x: 4.2, look: 'net' },
      trail([98, 2, 0], [104, 4, 0], [112, 0, 0], [123, 0, 0]),
      light(125, 14, 0, 20, -16, 10, { lift: 10 }),
      block(147, 0, 7, 11, 9, 'snowcliff', { tall: 9 }),
      trail([125.4, 0, 2], [129, 0, 2.4], [132, 0, 6], [136, 0, 9.4], [142, 0, 9], [146, 0, 7]),
      block(157.6, 1.8, 6.4, 4.8, 4.8, 'icetable', { tall: 0.8 }),
      block(165, -1.8, 7, 4.8, 4.8, 'icetable', { tall: 0.8 }),
      block(172.4, 1.4, 7.6, 4.8, 4.8, 'icetable', { tall: 0.8 }),
      trail(...arcs([[150.6, 0.6, 7], [157.6, 1.8, 6.4], [165, -1.8, 7], [172.4, 1.4, 7.6]], 1.4)),
      letter(165, -1.8, 7),
      glide([174, 1.4, 7.6], [200, 0, 0]),
      block(210.8, 0, 0.06, 5.6, 5, 'snowbridge', { tall: 0.9, weak: 0.9 }),
      block(216.4, 0, 0.06, 5.6, 5, 'snowbridge', { tall: 0.9, weak: 0.9 }),
      trail([203, 0, 0], [258, 0, 0]),
      letter(240, -8, 0),
    ),
    stop('listener', 'rys', { mechanic: 'tunnel', skills: ['number.place', 'number.round'] }, { say: 'aurora.lynx' }),
    // Up a needle of ice and out into the sky, from light to light.
    part(
      'sky',
      262,
      { width: 24, turn: 22, land: [[35, 0], [66, -36], [262, -36]], say: 'aurora.sky', lines: [{ at: 40, line: 'aurora.oxygen' }] },
      trail([4, 0, 0], [22, 0, 0]),
      trunk(26.6, 0, 1.3, 20, 'needle'),
      trail([24.7, 0, 0.5], [24.7, 0, 19.2]),
      deck(32, 0, 20, 8, 6, 'icecap', { tall: 1.4 }),
      trail([26.6, 0, 20], [34, 0, 20]),
      trail([36, 0, 21.6]),
      sail([41, 0, 22.4], [58, 3], [74, 5]),
      letter(74, 5, 11),
      sail([76, 5, 10.8], [88, 3]),
      light(88, 26, 3, 18, -36, 24, { lift: 14 }),
      trail([92, 3, 9], [101, 3, 19], [111, 1, 22.6]),
      sail([115, 0, 22.6], [131, -5], [150, -7]),
      light(152, 26, -6, 18, -36, 26, { lift: 14, cycle: { period: 7, on: 5 } }),
      trail([155, -7, 11], [165, -6, 21], [175, -4, 24.6]),
      sail([179, -3, 24.6], [206, 0], [230, 0]),
      block(240, 0, 4, 15, 9, 'pinnacle', { tall: 41 }),
      trail([234, 0, 5], [240, 0, 4]),
      letter(241, -3, 4),
      side([239, 3, 4], [238.4, 7.8, 7]),
      block(238, 14, 5.8, 5.4, 5.4, 'pinnacle', { tall: 42 }),
      side([238, 13, 5.8]),
      stamp(237.6, 14.6, 5.8),
      side([239, 11.8, 5.8], [241, 7, 6], [242, 2, 4]),
      trail([243, 0, 4], [246, 0, 4]),
      // Whoever has come down on the way finds a light down here as well.
      light(219, 14, 0, 30, -36, 9, { lift: 14 }),
    ),
    // The quiet flight, each light higher than the one before, up to the highest peak.
    part(
      'home',
      276,
      { width: 24, turn: -18, land: [[30, 0], [84, 14], [112, 44], [134, 76], [276, 76]], lines: [{ at: 192, line: 'aurora.babicka1' }, { at: 193, line: 'aurora.babicka2' }, { at: 194, line: 'aurora.babicka3' }], cues: [{ at: 6, cue: 'hush' }, { at: 188, cue: 'crown' }] },
      sail([-10, 0, 42.4], [10, 0]),
      light(12, 26, 0, 20, 0, 62, { lift: 14 }),
      trail([15, 0, 37], [26, 2, 50], [36, 2, 60.4]),
      sail([40, 2, 60.4], [55, 4]),
      light(56, 26, 4, 20, 0, 78, { lift: 14 }),
      trail([59, 4, 57], [70, 4, 69], [80, 2, 76.4]),
      sail([84, 1, 76.4], [99, -3]),
      light(100, 26, -3, 20, 0, 94, { lift: 14 }),
      trail([103, -3, 73], [114, -3, 85], [124, -1, 92.4]),
      sail([128, 0, 92.4], [150, 0], [172, 0]),
      trail([174, 0, 76], [182, 0, 76]),
      light(184, 9, 0, 9, 76, 90, { lift: 5 }),
      trail([186, 0, 77.4], [188, 0, 82], [189, 0, 86]),
      letter(189.5, 0, 87),
      trail([196, 0, 82], [206, 0, 77], [212, 0, 76], [272, 0, 76]),
    ),
    stop('observatory', 'hvezdar', [{ mechanic: 'pick', skills: ['read.whole', 'read.facts'] }, { mechanic: 'lock', skills: ['written.times', 'calc.order'] }], { say: 'aurora.astronomer' }),
    // Down again, on one long slide.
    part(
      'descent',
      236,
      { width: 10, turn: -34, land: DESCENT, gaps: [{ from: 91, to: 113, look: 'deep', y: -44 }], say: 'aurora.descent', lines: [{ at: 96, line: 'aurora.whee' }] },
      low(trail([4, 0, 0], [12, 0, 0])),
      slide(DESCENT, [[14, 0], [28, 4.4], [46, -4.4], [64, 4], [80, 0]], { pull: 6.5, wide: 7 }),
      low(letter(46, -5.6, 0)),
      ramp(89, 0, -18.6, { high: 4, long: 8, tall: 1.6, wide: 8 }),
      light(94, 20, 0, 18, -40, -8, { lift: 12 }),
      trail([84, 0, -17.6], [89, 0, -16.6], [92, 0, -13]),
      letter(100, 0, -12.6),
      trail([102, 0, -11.6], [110, 0, -10], [122, 0, -14], [134, 0, -22]),
      slide(DESCENT, [[137, 0], [152, -4.4], [170, 4.4], [188, -4], [204, 0]], { pull: 6.5, wide: 7 }),
      low(letter(170, 5.4, 0)),
      low(trail([207, 0, 0], [232, 0, 0])),
    ),
    stop('camp', 'razitko', { mechanic: 'pick', skills: ['words.meaning', 'grammar.sentence'] }, { say: 'aurora.badger' }),
    part('sack', 84, { width: 12, say: 'aurora.sack', lines: [{ at: 46, line: 'aurora.end' }] }, trail([3, 0, 0], [40, 0, 0], [74, 0, 0])),
  ],
  secrets: [
    {
      theme: 'ice',
      stretches: [
        part(
          'cave',
          78,
          { width: 6, turn: 40, say: 'aurora.cave' },
          trail([3, 0, 0], [14, 0, 0]),
          stones([[18, 0, 0.6], [23, 1.2, 1.4], [28, -0.6, 2.2]], 3.2, 'stone'),
          light(33, 9, 0, 8, 0, 9.4, { lift: 7 }),
          block(47, 0, 6, 8, 6, 'rock', { tall: 6 }),
          trail([33, 0, 3.4], [36, 0, 5], [38.6, 0, 8], [43, 0, 7.6], [46, 0, 6]),
          letter(47, 0, 6),
          trail([49, 0, 6], [57, 0, 0], [75, 0, 0]),
        ),
        stop('cave', 'echo', { mechanic: 'lock', skills: ['written.divide', 'geometry.perimeter'], gold: true }, { width: 8 }),
      ],
    },
  ],
};
