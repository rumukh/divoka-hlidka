import type { BlockSpec, RoundDef, Spot, Stretch, Sway, Thing } from '../types';
import { block, bouncer, climb, cones, cover, foe, glide, hollow, letter, low, part, rope, side, stamp, stop, trail, trunk } from './kit';

/**
 * Round 12, the last one: Christmas Eve in the snowy town. Strings of small lights are roads now, carps throw her onto the roofs, and three
 * bells light the big tree on the square, one part after the other. Then Nimrod comes with his machine. And at the very end there is one
 * letter left, for somebody to whom nobody has ever written.
 */

/** The hill lies so far above the town. */
const HILL = 38;
/** Height of the ridges, of the top of the tree, and of the two floors of the bell tower. */
const RIDGE = 14;
const TOP = 55.6;
const LOFT = 17.6;
const GALLERY = 35.6;

/** Speed of a jump that goes so high. */
const spring = (high: number): number => Math.sqrt(72 * high);

/** Something thin with an edge to which she can pull herself up. */
const slab = (at: number, x: number, top: number, long: number, wide: number, look: string, more: Partial<BlockSpec> = {}): Thing => block(at, x, top, long, wide, look, { tall: 0.8, ...more });

/** A tub with a carp in it. Whoever steps on the water is thrown out again. */
const tub = (at: number, x: number, high: number): Thing => block(at, x, 1.9, 7.4, 7.4, 'carptub', { tall: 1.9, bounce: spring(high) });

/** A round floor that turns slowly to the right. */
const disc = (at: number, top: number, r: number, look: string, v = 2.6): Thing[] => [-1, 1].map((side_) => block(at, side_ * r * 0.44, top, r * 1.76, r * 0.88, side_ < 0 ? look : 'dischalf', { tall: 0.9, belt: { s: -side_ * v } }));

/** A bell of the carillon: it sounds, and throws her up to the next one. */
const chime = (at: number, x: number, top: number, high = 7.4): Thing => block(at, x, top, 6, 6, 'chime', { thin: true, tall: 0.7, bounce: spring(high) });

/** A snowball that flies across the street again and again, from the side `from`. */
const snowball = (at: number, from: -1 | 1, every: number, phase: number): Thing => ({ kind: 'danger', at, x: from * 11.5, y: 1.5, look: 'throwball', shape: 'ball', size: 0.6, run: { x: -from * 23, speed: 11, every, phase, hop: 1.1 } });

/** Somebody who has not learnt yet how to stop. */
const skater = (at: number, x: number, move: Sway): Thing => ({ kind: 'danger', at, x, y: 1.2, look: 'skater', shape: 'ball', size: 0.9, move });

/** A cat asleep beside a warm chimney: nuts lead over it in an arc. */
const cat = (at: number, x: number, y: number): Thing[] => [{ kind: 'foe', who: 'cat', beat: [[at, x]], y }, trail([at - 6.4, x, y], [at - 3.6, x, y + 1.7], [at, x, y + 3.2], [at + 3.6, x, y + 1.7], [at + 6.4, x, y])];

/** A house whose ridge runs along the way: one can run on the ridge and on both slopes. */
function along(from: number, to: number, x: number, top: number, deep = 4.6): Thing[] {
  const [mid, long] = [(from + to) / 2, to - from];
  const aside = 1.4 + deep / 2 - 0.05;
  const lower = top - 0.06 - 0.3 * deep;
  return [
    block(mid, x, top, long, 2.8, 'snowhouse', { tall: 14 }),
    block(mid, x - aside, lower, long, deep, 'slope', { tall: 12, lean: { x: 0.6 } }),
    block(mid, x + aside, lower, long, deep, 'slope', { tall: 12, lean: { x: -0.6 } }),
  ];
}

/** From one foothold to the next: along each of them from `from` to `to`, and in an arc that is `high` above the higher one. */
function hops(high: number, ...pads: readonly (readonly [from: number, to: number, x: number, y: number])[]): Thing {
  return trail(
    ...pads.flatMap(([from, to, x, y], i): Spot[] => {
      const next = pads[i + 1];
      const pad: Spot[] = to > from ? [[from, x, y], [to, x, y]] : [[from, x, y]];
      return next ? [...pad, [(to + next[0]) / 2, (x + next[2]) / 2, Math.max(y, next[3]) + high]] : pad;
    }),
  );
}

/** Something throws her `high` up from one place to the next: one nut where she is highest. */
const leap = (from: Spot, to: Spot, high: number): Thing => trail([from[0] + (to[0] - from[0]) * 0.55, from[1] + (to[1] - from[1]) * 0.55, from[2] + high - 0.6]);

/** Like `glide`, for the longest one of all: with so many places that the nuts lie in one straight line. It falls one unit on `far / (height + 2.4)`. */
function soar(from: Spot, to: Spot, bow: number, take: number): Thing[] {
  const [far, top, flat] = [to[0] - from[0], from[2] + 2.4, 5];
  const at = (k: number): Spot => [from[0] + far * k, from[1] + (to[1] - from[1]) * k + bow * Math.sin(Math.PI * k), top + (to[2] - top) * Math.max(0, (k * far - flat) / (far - flat))];
  const line = (a: number, b: number): Spot[] => {
    const count = Math.round(((b - a) * far) / 5);
    return Array.from({ length: count + 1 }, (_, i) => at(a + ((b - a) * i) / count));
  };
  return [trail(from, ...line(flat / far, take)), letter(...at(take)), trail(...line(take, 1))];
}

/** Nuts in a circle around a place. */
const circle = (at: number, x: number, r: number, turns = 1): Thing => trail(...Array.from({ length: Math.round(8 * turns) + 1 }, (_, i): Spot => [at - r * Math.cos((i / 8) * Math.PI * 2), x + r * Math.sin((i / 8) * Math.PI * 2), 0]));

/** The floors of the tree: rings of branches, each beginning a little nearer to the trunk than the one below it. */
const FLOORS = [
  { from: 15, top: 6.4, wide: 22 },
  { from: 19, top: 14.4, wide: 19 },
  { from: 23, top: 22, wide: 16 },
  { from: 27, top: 30.6, wide: 13 },
  { from: 31.6, top: 38, wide: 10 },
  { from: 35, top: 45, wide: 7 },
] as const;

/** The ornament on which she stands in the tree. */
const pad = (at: number, x: number, top: number, look: string, size = 4.4): Thing => slab(at, x, top, size, size, look);

const chased = (gap: number, pace: number): Stretch['chase'] => ({ look: 'machine', gap, pace });

export const EVE: RoundDef = {
  id: 'eve',
  part: 'trackers',
  name: { cs: 'Štědrý večer', en: 'Christmas Eve' },
  motto: { cs: 'Tři zvony, jeden strom a poslední dopis.', en: 'Three bells, one tree and the last letter.' },
  music: 'eve',
  ambience: 'amb_eve',
  par: 10800,
  swift: 226,
  skills: ['number.round', 'story.price', 'grammar.sentence', 'geometry.lines', 'written.add', 'written.divide', 'spell.capitals', 'calc.muldiv', 'read.whole'],
  stretches: [
    // Down the hill on a sledge. Buřt pulls it.
    part(
      'hill',
      226,
      { width: 8.5, turn: 38, tip: 'ride', land: [[0, 0], [26, -1.5], [86, -14], [108, -15.4], [196, -HILL], [226, -HILL]], ride: { look: 'sledge', speed: 14 }, say: ['eve.start', 'eve.hello'], lines: [{ at: 186, line: 'eve.pull', free: true }] },
      low(trail([6, 0, 0], [30, 0, 0], [46, 3.6, 0], [64, -3.6, 0], [80, 0, 0], [92, 0, 0])),
      low(block(46, -1.6, 3.4, 2.8, 3, 'snowman', { tall: 3.4 }), block(64, 1.6, 3.4, 2.8, 3, 'snowman', { tall: 3.4 })),
      // A ramp, and a flight over a sledge with a Christmas tree.
      block(101, 0, -13.2, 8, 7, 'snowramp', { tall: 3, lean: { s: 0.32 } }),
      trail([97.4, 0, -14.2], [104, 0, -11.6], [110, 0, -9.4], [116, 0, -10.8], [122, 0, -15.6]),
      letter(111.6, 0, -9),
      low(block(113, 0, 1.3, 3, 9, 'treesledge', { tall: 1.3 })),
      low(trail([128, -2, 0], [142, -4, 0], [158, 3.6, 0], [176, 0, 0], [222, 0, 0])),
      low(block(142, 1, 3.4, 2.8, 3, 'snowman', { tall: 3.4 }), block(158, -1.4, 3.4, 2.8, 3, 'snowman', { tall: 3.4 })),
    ),
    stop('gate', 'hvezdar', { mechanic: 'hunt', skills: ['number.round', 'number.compare'] }, { say: 'eve.stars' }),
    // The Christmas market.
    part(
      'market',
      238,
      { width: 10, turn: -76, say: 'eve.market', lines: [{ at: 28, line: 'eve.carp' }, { at: 96, line: 'eve.pyramid' }, { at: 176, line: 'eve.gate' }] },
      trail([4, 0, 0], [15, 0, 0]),
      block(21, -0.6, 1.5, 4.4, 7, 'parcel', { tall: 1.5 }),
      block(25.6, 0.6, 3, 4.8, 6, 'parcel', { tall: 3 }),
      hops(1.3, [16.4, 16.4, -0.6, 0], [20.6, 21, -0.6, 1.5], [25, 26, 0.6, 3]),
      trail([31, 0.2, 1.4], [34, 0, 0], [37, -0.6, 0]),
      // Three tubs with carps.
      tub(44, -1, 5),
      tub(54.6, 1.2, 5),
      tub(65.2, -0.8, 5.6),
      hops(1.6, [37.6, 37.6, -0.6, 0], [43.6, 43.6, -1, 1.9]),
      leap([44, -1, 1.9], [54.6, 1.2, 1.9], 5),
      trail([54.4, 1.2, 1.9]),
      leap([54.6, 1.2, 1.9], [65.2, -0.8, 1.9], 5),
      letter(59.6, 0.2, 6.2),
      trail([65, -0.8, 1.9]),
      leap([65.2, -0.8, 1.9], [74.2, 0.6, 5.2], 5.6),
      // Over the snowy roofs of two stalls, and along the first string of lights.
      slab(77, 0.6, 5.2, 7, 7.6, 'stallroof'),
      slab(87, -2, 5.6, 7, 7.6, 'stallroof'),
      hops(1.5, [74.6, 79.4, 0.6, 5.2], [84.4, 89.6, -2, 5.6]),
      // Behind the gingerbread house lies something. From there parcels lead up again.
      side([90, 1.4, 4], [92.6, 5.4, 0.6], [97, 7.6, 0]),
      block(94.6, 9.4, 3.6, 5, 4.6, 'gingerhouse', { tall: 3.6 }),
      stamp(98.6, 9.4, 0.2),
      block(105, 6.6, 1.7, 4.4, 5, 'parcel', { tall: 1.7 }),
      block(110.6, 5.6, 3.8, 4.4, 5, 'parcel', { tall: 3.8 }),
      side([101.4, 7, 0.3], [103.2, 6.8, 2.8], [105.4, 6.4, 1.7], [108, 6.2, 5], [110.8, 5.4, 3.8], [113, 4, 7.2], [115, 2.4, 6.2]),
      rope([90.4, -2, 5.6], [113, 0.6, 6.2], 'lights', 1.3),
      trail([91, -1.9, 5.6], [101, -0.7, 4.7]),
      letter(102.4, -0.6, 4.7),
      trail([104, -0.4, 4.8], [112.4, 0.5, 6.2]),
      slab(116, 0.6, 6.2, 6, 7.6, 'stallroof'),
      // The Christmas pyramid: three floors that turn, and angels that fly around it.
      disc(134, 3.2, 10, 'disc'),
      disc(134, 6.4, 6.8, 'disc'),
      disc(134, 9.6, 4, 'disc'),
      hops(1.4, [113.6, 118, 0.4, 6.2], [125, 125, -2.4, 3.2], [128.4, 128.4, -2.6, 6.4], [131.6, 133, -2.2, 9.6]),
      ...[0, 0.25, 0.5, 0.75].map((phase) => block(134, 0, 10, 4, 4, 'angel', { thin: true, tall: 0.5, wheel: { radius: 9.6, period: 14, phase, flat: 1 } })),
      trail([134, -9.4, 10], [143.4, 0, 10]),
      // Whoever falls off climbs up here on the trellis.
      block(152.6, 0, 9.4, 8, 9, 'balcony', { tall: 9.4, rough: true }),
      hops(1.4, [144.4, 144.4, 0.2, 10], [150, 151, 0, 9.4]),
      letter(152.6, 2.8, 9.4),
      trail([154.4, 0.6, 9.4]),
      glide([156, 0, 9.4], [186, 0, 0], 3),
      trail([189, 0, 0], [196, 0, 0]),
      cones(199, 2.4),
      // The first bell hangs above the gate.
      { kind: 'switch', at: 209, x: 0, y: 8.6, signal: 'bell1', look: 'gatebell' },
      ...[-1, 1].map((x) => block(214, x * 8.2, 12, 4, 7.4, 'gatepier', { tall: 12 })),
      block(214, 0, 7.4, 0.9, 9, 'portcullis', { tall: 7.4, call: { signal: 'bell1', y: 7.2, time: 2.2 } }),
      trail([200, 0, 0], [207, 0, 0], [218, 0, 0], [234, 0, 0]),
    ),
    stop('stand', 'pekarka', { mechanic: 'lock', skills: ['story.price'] }, { say: 'eve.baker' }),
    // Over the roofs, and in a basket from one side of the street to the other.
    part(
      'roofs',
      268,
      { width: 12, turn: 64, say: 'eve.roofs', lines: [{ at: 42, line: 'eve.cats' }, { at: 120, line: 'eve.basket' }] },
      trail([4, 0, 0], [12, 0, 0]),
      block(18.6, 0, 2.4, 9, 9, 'drift', { tall: 3, lean: { s: 0.36 } }),
      block(29.8, 0, 4.8, 11.2, 11, 'shed', { tall: 4.8 }),
      trail([14.6, 0, 1], [22.4, 0, 3.8]),
      trail([25, 0, 5.2], [31.4, 0, 4.8]),
      trunk(34.4, 0, 0.45, RIDGE - 0.2, 'pipe', 4.6),
      climb(34.4, 0, 0.45, 4.8, RIDGE - 0.2),
      along(35.4, 68, 0, RIDGE),
      trail([36.6, 0, RIDGE], [41, 0, RIDGE]),
      cat(49, 0, RIDGE),
      side([56, 3.4, RIDGE - 1.2], [59, 5.4, RIDGE - 2.4]),
      hollow(61, 5.6, RIDGE - 2.5),
      trail([58, 0, RIDGE], [66, 0, RIDGE]),
      rope([68, 0, RIDGE], [94, -3, RIDGE + 1], 'lights', 1.5),
      trail([68.6, 0, RIDGE], [79, -1.3, RIDGE - 0.9]),
      letter(81.4, -1.5, RIDGE - 1),
      trail([84, -1.8, RIDGE - 0.9], [93.4, -2.9, RIDGE + 1]),
      ...[0, 1].map((i) => slab(75 + i * 12, -0.6 - i, 5, 11, 13, 'canopy', { thin: true, bounce: spring(12) })),
      block(96.4, -3, RIDGE + 1, 4.6, 4.6, 'chimney', { tall: 14, rough: true }),
      block(104, 1, RIDGE + 2.2, 4.4, 4.4, 'chimney', { tall: 15, rough: true }),
      hops(1.6, [96, 97, -3, RIDGE + 1], [103.6, 105, 1, RIDGE + 2.2]),
      // Warm air above the big chimney.
      { kind: 'draft', at: 109, long: 13, x: 0, wide: 11, y: 0, tall: 27, lift: 10, look: 'smoke' },
      trail([108, 1, RIDGE + 4.4], [112, 0.6, RIDGE + 5], [116, 0, RIDGE + 9], [121, 0, RIDGE + 12]),
      slab(130.6, 0, 23.6, 11, 11, 'turret', { tall: 1.2 }),
      trail([126, 0, 25], [130, 0, 23.6]),
      side([131, -3, 23.6], [133, -4.6, 23.6]),
      stamp(133.6, -4.8, 23.6),
      // The second bell: baskets with ornaments come up from the street, one after the other.
      { kind: 'switch', at: 134.6, x: 1.6, y: 24.6, signal: 'bell2', look: 'hoistbell', touch: true },
      trail([132, 0.6, 23.6], [134.6, 1.4, 23.6]),
      ...[0, 1, 2, 3].map((i) => slab(141.4 + i * 10, i % 2 ? -1 : 1, 3.8 - i * 0.6, 5, 5.4, 'basket', { call: { signal: 'bell2', y: 19, time: 1.8 + i * 0.7 } })),
      hops(1.5, [135.4, 135.4, 1, 23.6], [140.6, 142.4, 1, 22.8], [150.6, 151, -1, 22.2]),
      letter(151.6, -2.4, 22.2),
      hops(1.5, [152.4, 152.4, -1, 22.2], [160.6, 162.4, 1, 21.6], [170.6, 172.4, -1, 21], [181, 181, 0, 17.6]),
      // Snow slides down a gable. On the other side she slides with it.
      block(186, 0, 20.4, 14, 12, 'snowslide', { tall: 12, lean: { s: 0.5 }, belt: { s: -4 } }),
      trail([181.4, 0, 18.2], [192, 0, 23.4]),
      block(214, 0, 13.4, 42, 8, 'longroof', { tall: 12, lean: { s: -0.5 }, belt: { s: 6 }, slick: 0.6 }),
      trail([197, 0, 21.9], [212, 0.4, 14.4]),
      letter(216, 1.4, 12.6),
      trail([219, 0.4, 10.9], [233, 0, 3.9]),
      block(240, 0, 1.4, 7, 9, 'softdrift', { tall: 1.4, bounce: spring(3) }),
      trail([240, 0, 1.6], [243.6, 0, 4], [250, 0, 0.4], [264, 0, 0]),
    ),
    stop('terrace', 'kominice', { mechanic: 'pick', skills: ['grammar.sentence'] }, { say: 'eve.sweep' }),
    // Up the carillon, from the largest bell to the smallest, and then the longest glide of all.
    part(
      'chimes',
      216,
      { width: 12, turn: 28, say: 'eve.chimes', cues: [{ at: 178, cue: 'piglet' }], lines: [{ at: 88, line: 'eve.third' }, { at: 178, line: 'eve.piglet' }] },
      trail([4, 0, 0], [20, 0, 0]),
      block(33, 0, 1.2, 8, 16, 'churchsteps', { tall: 1.2 }),
      hops(1.2, [27, 27, 0, 0], [31, 35.4, 0, 1.2]),
      chime(42.6, -3, 2.4),
      chime(46.6, 3, 7.6),
      chime(50.2, -3, 12.8),
      hops(1.8, [36, 36, -1.4, 1.2], [42.2, 42.2, -2.8, 2.4]),
      leap([42.6, -3, 2.4], [46.6, 3, 7.6], 7.4),
      trail([46.4, 2.6, 7.6]),
      leap([46.6, 3, 7.6], [50.2, -3, 12.8], 7.4),
      trail([50, -2.6, 12.8]),
      leap([50.2, -3, 12.8], [55.4, -1, LOFT], 7.4),
      // Half way up there is a floor of boards.
      slab(60, 0, LOFT, 14, 18, 'loft', { tall: 1 }),
      side([57, 5, LOFT], [60, 7.4, LOFT]),
      letter(61, 7.8, LOFT),
      trail([56, -1, LOFT]),
      chime(59.4, 3, LOFT + 1.6),
      chime(62.6, -3.2, LOFT + 6.8),
      chime(66, 3.2, LOFT + 12),
      hops(1.2, [56.4, 56.4, 0.4, LOFT], [59.2, 59.2, 2.8, LOFT + 1.6]),
      leap([59.4, 3, LOFT + 1.6], [62.6, -3.2, LOFT + 6.8], 7.4),
      trail([62.4, -2.8, LOFT + 6.8]),
      leap([62.6, -3.2, LOFT + 6.8], [66, 3.2, LOFT + 12], 7.4),
      trail([65.8, 2.8, LOFT + 12]),
      leap([66, 3.2, LOFT + 12], [71, 0.6, GALLERY], 7.4),
      slab(74.4, 0, GALLERY, 10, 16, 'gallery', { tall: 1.2 }),
      trail([71.6, 0.4, GALLERY], [75, 0, GALLERY], [78, 0, GALLERY]),
      glide([78.6, 0, GALLERY], [177, -2, 0], 6, 0.45),
      trail([181, -1, 0], [188, 0, 0]),
      side([190, 4, 0], [195, 8, 0]),
      block(196.6, 9.4, 3, 4, 4.6, 'sleighbox', { tall: 3 }),
      letter(199.8, 10, 0),
      trail([194, 0, 0], [212, 0, 0]),
    ),
    stop('sleighs', 'vypravci', { mechanic: 'gates', skills: ['geometry.lines', 'units.time'] }, { say: 'eve.sleighs' }),
    // A snowball fight, a castle of snow, and people who learn to skate.
    part(
      'battle',
      148,
      { width: 10.5, turn: 77, say: 'eve.battle' },
      trail([4, 0, 0], [15, 0, 0]),
      block(22, -3, 1.4, 2.4, 10, 'snowwall', { tall: 1.4 }),
      block(34, 3, 1.4, 2.4, 10, 'snowwall', { tall: 1.4 }),
      block(46, -3, 1.4, 2.4, 10, 'snowwall', { tall: 1.4 }),
      snowball(28, -1, 2.6, 0),
      snowball(40, 1, 2.6, 0.5),
      snowball(52, -1, 2.6, 0.25),
      hops(1.3, [17.4, 17.4, -2, 0], [21.6, 22.4, -2, 1.4], [27, 29, 0, 0], [33.6, 34.4, 2, 1.4], [39, 41, 0, 0], [45.6, 46.4, -2, 1.4], [52, 55, 0, 0]),
      letter(34, 6.4, 1.4),
      // The castle: over its wall, up its tower, and down the slide.
      block(66, 0, 5.4, 5, 17, 'snowcastle', { tall: 5.4, rough: true }),
      trail([58, 0, 0], [62.6, 0, 0.6], [62.6, 0, 4.6], [65, 0, 5.4], [68, 0, 5.4]),
      block(77, 0, 10.4, 7, 9, 'snowtower', { tall: 10.4, rough: true }),
      trail([71, 0, 4], [72.6, 0, 3.4], [72.6, 0, 9.6], [75.4, 0, 10.4], [79, 0, 10.4]),
      letter(77.4, 3.2, 10.4),
      side([79, -5.6, 8.4], [81, -7.4, 3]),
      stamp(83, -7.4, 0.2),
      block(97, 0, 5.4, 33, 5.4, 'iceslide', { tall: 5, lean: { s: -0.3 }, belt: { s: 5 }, slick: 0.6 }),
      trail([82, 0, 9.8], [112, 0, 0.9]),
      trail([117, 0, 0], [144, 0, 0]),
    ),
    part(
      'battle',
      68,
      { width: 12, turn: -8, slick: 0.7 },
      skater(14, 0, { x: 7, period: 5.6 }),
      skater(30, 0, { x: 7, period: 6.4, phase: 0.4 }),
      skater(46, 0, { x: 7, period: 5.2, phase: 0.7 }),
      trail([3, 0, 0], [20, 2, 0]),
      side([24, 6, 0], [28, 8.4, 0]),
      letter(29, 9, 0),
      trail([38, -2, 0], [64, 0, 0]),
    ),
    stop('carols', 'kapelnik', { mechanic: 'tunnel', skills: ['compare.which', 'written.add'] }, { say: 'eve.band' }),
    // The yard in which Nimrod builds something.
    part(
      'yard',
      196,
      { width: 11.5, turn: -102, tip: 'hide', say: 'eve.yard', lines: [{ at: 74, line: 'eve.screw' }, { at: 122, line: 'eve.home' }] },
      trail([4, 0, 0], [18, -2, 0]),
      cover(30, -5, 'firs', 6, 6),
      cover(52, 5, 'firs', 6, 6),
      cover(76, -5, 'crate', 5.4, 5),
      cover(98, 5, 'firs', 6, 6),
      cover(122, -5, 'crate', 5.4, 5),
      cover(146, 5, 'firs', 6, 6),
      foe('nimrod', [54, -2], [94, 2]),
      foe('pytlik', [122, 3], [150, -3]),
      // Above their heads: along the lights from post to post.
      block(20, 9, 3, 4, 4.4, 'woodpile', { tall: 3 }),
      block(26, 9.4, 6.2, 4, 4, 'woodpile', { tall: 6.2 }),
      rope([28.4, 9.4, 6.2], [58, 9.6, 7.4], 'lights', 0.9),
      slab(61, 9.6, 7.4, 6, 4.6, 'shedroof'),
      rope([64, 9.6, 7.4], [96, 9.6, 7.6], 'lights', 0.9),
      slab(99, 9.6, 7.6, 6, 4.6, 'shedroof'),
      rope([102, 9.6, 7.6], [134, 9.4, 7.2], 'lights', 0.9),
      slab(137, 9.4, 7.2, 6, 4.6, 'shedroof'),
      side([15, 6, 0], [20, 9, 3], [23, 9.2, 6], [26, 9.4, 6.2], [43, 9.5, 5.9], [60, 9.6, 7.4]),
      letter(61.6, 9.6, 7.4),
      side([66, 9.6, 7.2], [80, 9.6, 6.6], [98, 9.6, 7.6]),
      letter(99.6, 9.6, 7.6),
      rope([140, 9.4, 7.2], [166, 9.2, 6.4], 'lights', 0.9),
      slab(169, 9.2, 6.4, 6, 4.6, 'shedroof'),
      side([104, 9.6, 7.4], [118, 9.5, 6.5], [136, 9.4, 7.2], [153, 9.3, 5.9], [168, 9.2, 6.4]),
      side([173, 8, 7.4], [184, 3, 1.6]),
      trail([22, -3.6, 0], [30, -5, 0], [40, 0, 0], [52, 5, 0], [64, 0, 0], [76, -5, 0], [87, 0, 0], [98, 5, 0], [110, 0, 0], [122, -5, 0], [134, 0, 0], [146, 5, 0], [158, 2, 0]),
      cones(162, 2),
      trail([163, 1, 0], [192, 0, 0]),
    ),
    stop('post', 'razitko', [{ mechanic: 'lock', skills: ['written.times', 'written.divide'] }, { mechanic: 'hunt', skills: ['spell.capitals', 'grammar.noun'] }], { say: 'eve.post' }),
    // The Veverkolap: half locomotive, half vacuum cleaner.
    part(
      'escape',
      226,
      { width: 10, turn: -64, hum: 'train_loop', chase: chased(22, 0.86), say: 'eve.machine', cues: [{ at: 1, cue: 'burst' }], lines: [{ at: 145, line: 'eve.pants' }] },
      trail([4, 0, 0], [34, 0, 0]),
      block(44, 0, 4, 3.4, 3.6, 'snowman', { tall: 4 }),
      trail([39, 2.4, 0], [44, 4, 0], [49, 2, 0], [78, 0, 0]),
      block(86, -3.4, 1.4, 3.4, 10, 'sledges', { tall: 1.4 }),
      block(98, 3.4, 1.4, 3.4, 10, 'sledges', { tall: 1.4 }),
      hops(1.4, [81.6, 81.6, -1, 0], [85.6, 86.6, -1, 1.4], [91, 93.4, 0, 0], [97.6, 98.6, 1, 1.4], [103, 106, 0, 0]),
      letter(98, 5.6, 1.4),
      // She fits below the washing. The machine does not.
      trail([112, 0, 0], [160, 0, 0]),
      block(170, 0, 1.6, 5, 7, 'parcel', { tall: 1.6 }),
      block(178, 0, 3.2, 5, 7, 'parcel', { tall: 3.2 }),
      hops(1.4, [165, 165, 0, 0], [169, 171, 0, 1.6], [177, 179, 0, 3.2]),
      letter(178.6, 2, 3.2),
      trail([183, 0, 2.4], [188, 0, 0], [222, 0, 0]),
    ),
    part(
      'alley',
      160,
      { width: 9.5, turn: -66, hum: 'train_loop', chase: chased(22, 0.88), lines: [{ at: 128, line: 'eve.rope' }] },
      trail([4, 0, 0], [22, 0, 0]),
      // Over the counter of a stall, below its roof.
      block(33, 0, 2, 13, 5.4, 'counter', { tall: 2 }),
      hops(1.2, [26, 26, 0, 0], [28.6, 38, 0, 2]),
      trail([42, 0, 0.6], [46, 0, 0], [72, 0, 0]),
      block(80, 3.6, 1.4, 3.4, 9, 'sledges', { tall: 1.4 }),
      block(92, -3.6, 1.4, 3.4, 9, 'sledges', { tall: 1.4 }),
      hops(1.4, [75, 75, 1, 0], [79.6, 80.6, 1, 1.4], [85, 87, 0, 0], [91.6, 92.6, -1, 1.4], [97, 100, 0, 0]),
      letter(92, -6, 1.4),
      trail([106, 0, 0], [130, 0, 0]),
      // The rope of the bell at the end of the lane.
      bouncer(142, 0, 1.4, 4.4, 'softdrift', 5),
      { kind: 'switch', at: 147, x: 0, y: 5.6, signal: 'avalanche', look: 'longrope', touch: true },
      trail([146.6, 0, 5.4]),
      trail([152, 0, 2], [156, 0, 0]),
    ),
    // The snow of a whole roof falls on it. It overtakes her on the left, and at the end of the lane it comes to pieces.
    part('wreck', 130, { width: 11, turn: -24, cues: [{ at: 1, cue: 'wreck' }], lines: [{ at: 52, line: 'eve.wreck' }] }, trail([2, 0, 0], [16, 3, 0], [84, 3, 0], [100, 1, 0], [126, 0, 0])),
    stop('stable', 'stracena', { mechanic: 'chain', skills: ['number.compare', 'calc.muldiv'] }, { say: 'eve.cow' }),
    // Up the tree, from ornament to ornament.
    part(
      'tree',
      36,
      { width: 11, turn: 66, say: 'eve.tree', lines: [{ at: 22, line: 'eve.quiet' }] },
      trail([3, 0, 0]),
      ...FLOORS.map(({ from, top, wide }, i) => block((from + 44) / 2, 0, top, 44 - from, wide, 'treefloor', { tall: top - (FLOORS[i - 1]?.top ?? 0) })),
      block(8, -2.4, 1.7, 4, 6, 'gift', { tall: 1.7 }),
      block(12.4, -3, 3.7, 4.8, 6, 'gift', { tall: 3.7 }),
      trail([8, -2.2, 1.7]),
      trail([12, -2.8, 3.7]),
      trail([16.4, -2.6, 6.4]),
      // A string of beads, a golden bell, and a glass ball that goes up and down.
      trunk(18.2, -3, 0.5, 14.4, 'beads', 6.4),
      climb(18.2, -3, 0.5, 6.4, 14.4),
      trail([20, -2.4, 14.4]),
      letter(21, -6.4, 14.4),
      slab(21.6, 2.8, 15.6, 4.6, 4.6, 'treebell', { thin: true, bounce: spring(8.4) }),
      hops(1.2, [20, 20, -0.4, 14.4], [21.4, 21.4, 2.6, 15.6]),
      leap([21.6, 2.8, 15.6], [24.6, 0.8, 22], 8.4),
      trail([24.6, 0.4, 22]),
      slab(24.6, -3, 26.4, 4.4, 4.4, 'ballpad', { move: { y: 4.4, period: 7 } }),
      trail([24.8, -1.8, 22.6]),
      trail([24.8, -2.6, 30.2]),
      trail([28.6, -1.4, 30.6]),
      pad(28.6, 3.4, 33, 'candlepad', 4.4),
      trail([28.6, 3, 33]),
      letter(28.8, 4.6, 33),
      pad(29.6, -1.8, 35.4, 'gingerpad', 4.4),
      trail([29.6, -1.2, 35.4]),
      trail([31, -1, 37.8], [33.2, -0.4, 38]),
    ),
    // From the star back to earth, over all the lights.
    part(
      'flight',
      191,
      { width: 12, turn: -20, lines: [{ at: 30, line: 'eve.star' }, { at: 92, line: 'eve.alone' }] },
      slab(-2.6, -2.2, 39.2, 4.4, 4.4, 'treebell', { thin: true, bounce: spring(7.6) }),
      trail([-3, 0.6, 38]),
      trail([-2.6, -2, 39.2]),
      leap([-2.6, -2, 39.2], [2, -0.4, 45], 7.6),
      trail([2, -0.4, 45]),
      trunk(5.6, 0, 0.7, TOP, 'treetop', 44),
      climb(5.6, 0, 0.7, 45, TOP),
      // Under the star there is room to stand.
      slab(9, 0, TOP, 6, 6, 'starfloor', { thin: true, tall: 0.5 }),
      trail([8.4, 0, TOP]),
      soar([11.4, 0, TOP], [177, 0, 0], -5, 0.4),
      trail([180, 0, 0], [188, 0, 0]),
    ),
    // The last letter.
    stop('letter', 'nimrod', { mechanic: 'pick', skills: ['read.whole'] }, {
      say: 'eve.letter',
      length: 84,
      lines: [{ at: 34, line: 'eve.dear' }, { at: 58, line: 'eve.bell' }],
      cues: [{ at: 57, cue: 'bell' }],
      // Rounds and rounds beside him, while he reads.
      things: [circle(28, -1, 4.4, 2.5), trail([36, 0, 0], [76, 0, 0])],
    }),
    // They all come for a photograph.
    part('photo', 84, { width: 12, say: ['eve.photo', 'eve.beside'], cues: [{ at: 1, cue: 'gather' }] }, trail([3, 0, 0], [48, 0, 0]), circle(58, 0, 6.4, 1.5), trail([67, 0, 0], [73, 0, 0])),
  ],
  secrets: [
    {
      theme: 'attic',
      stretches: [
        part('attic', 56, { width: 7, say: 'eve.attic' }, trail([4, 0, 0], [14, 0, 0]), block(20, -1, 1.5, 4, 5, 'coffer', { tall: 1.5 }), block(27, 1.4, 2.9, 4, 5, 'coffer', { tall: 2.9 }), hops(1.3, [16, 16, -1, 0], [19.6, 20.6, -1, 1.5], [26.6, 27.6, 1.4, 2.9]), letter(27.4, 2.6, 2.9), trail([32, 0.6, 1], [36, 0, 0], [52, 0, 0])),
        stop('attic', 'mysky', { mechanic: 'pick', skills: ['story.steps', 'story.price'], gold: true }, { say: 'eve.mice' }),
      ],
    },
  ],
};
