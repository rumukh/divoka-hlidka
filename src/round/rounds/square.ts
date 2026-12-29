import type { RoundDef, Spot, Thing } from '../types';
import { arcs, block, climb, cones, cover, deck, foe, glide, hollow, letter, low, part, rope, side, stamp, steps, stop, toss, trail, trunk } from './kit';

/**
 * Round 4: market day. The roofs of the stalls throw her up like trampolines, she runs over counters and around the rim of the fountain,
 * dances on the drums of the brass band and rides on the big wheel. At the top of the steep lane a cheese as large as a mill wheel breaks loose.
 */

/** The roof of a stall: it leans towards the way and throws her `high` up. Below it, on the side of the houses, stands the counter. */
const awning = (at: number, x: number, top: number, high: number, look = 'awning'): Thing[] => [
  block(at, x, top, 8.6, 5, look, { thin: true, tall: 0.5, bounce: Math.sqrt(72 * high), lean: { x: 0.14 * Math.sign(x) } }),
  block(at, x + 1.6 * (Math.sign(x) || 1), Math.min(2.1, top - 1.5), 6, 1.4, 'stall', { tall: 2.2 }),
];

/** Flowers on a lattice at the near end of a balcony: the way back up for whoever has missed it. */
const lattice = (at: number, x: number, top: number): Thing => block(at, x, top, 0.8, 3, 'trellis', { rough: true, tall: top });
/** A ladder from the ground up to a platform. */
const ladder = (at: number, x: number, top: number): Thing => block(at, x, top, 0.6, 1.8, 'ladder', { rough: true, tall: top });

/** From one roof of a stall to the next: [at, x, top, high]. Nuts in all arcs, the last one leads to `to`. */
function awnings(roofs: readonly (readonly [at: number, x: number, top: number, high: number])[], to: Spot, look?: string): Thing[] {
  return roofs.flatMap(([at, x, top, high], i) => {
    const next = roofs[i + 1];
    return [...awning(at, x, top, high, look), toss([at, x, top], next ? [next[0], next[1], next[2]] : to, high)];
  });
}

/** A long counter to run along. At both edges stand boxes of fruit, on which one can step. */
const counter = (mid: number, top: number, long: number): Thing[] => [
  block(mid, 0, top, long, 6, 'counter', { tall: top + 0.1 }),
  ...[-1, 1].map((edge) => block(mid, 2.5 * edge, top + 0.4, long, 1, 'part', { tall: 0.6 })),
];

/** Middle and radius of the fountain. */
const FOUNTAIN = { at: 74, wide: 14 };
/** A place on a circle around the fountain: 0 = beyond it, 90 = on the right. */
const around = (angle: number, radius: number, y: number): Spot => [FOUNTAIN.at + radius * Math.cos((angle * Math.PI) / 180), radius * Math.sin((angle * Math.PI) / 180), y];
/** Its rim is made of many small blocks; one of them is the picture of all. */
const rim = Array.from({ length: 40 }, (_, i): Thing => {
  const [at, x, y] = around(i * 9, FOUNTAIN.wide, 1.7);
  return block(at, x, y, 2.5, 2.5, 'part', { tall: 1.9 });
});

/** Somebody airs the beds: over the pillow onto the mattress, and up she goes. */
const bed = (mid: number, high: number): Thing[] =>
  low(block(mid - 3.6, 0, 0.55, 2.2, 6.4, 'pillow_big', { tall: 0.8 }), block(mid, 0, 1.1, 5, 6, 'mattress', { tall: 1.3, bounce: Math.sqrt(72 * high) }), trail([mid - 6, 0, 0], [mid, 0, 1.4]));

/** The big wheel: where a gondola is at an angle, 0 = at the top, -90 = on its way up. */
const WHEEL = { at: 147, x: -2, y: 11, radius: 9, period: 17 };
const onWheel = (angle: number): Spot => [WHEEL.at + WHEEL.radius * Math.sin((angle * Math.PI) / 180), WHEEL.x, WHEEL.y + WHEEL.radius * Math.cos((angle * Math.PI) / 180)];

/** Each is a boat with a high bow: nobody runs off by mistake, one has to jump. */
const gondolas = Array.from({ length: 8 }, (_, i): Thing[] => {
  const wheel = { radius: WHEEL.radius, period: WHEEL.period, phase: i / 8 };
  return [block(WHEEL.at, WHEEL.x, WHEEL.y, 4.4, 5, 'gondola', { thin: true, tall: 0.7, wheel }), block(WHEEL.at + 2.05, WHEEL.x, WHEEL.y + 1, 0.4, 5, 'part', { tall: 1, wheel })];
}).flat();

export const SQUARE: RoundDef = {
  id: 'square',
  part: 'streets',
  name: { cs: 'Náměstí', en: 'The Market Square' },
  motto: { cs: 'Je trh! Stánky pruží a sýr má naspěch.', en: 'It is market day! The stalls are springy, and the cheese is in a hurry.' },
  music: 'square',
  ambience: 'amb_square',
  par: 13150,
  swift: 257,
  skills: ['story.price', 'compare.more', 'written.add', 'number.compare', 'geometry.shapes', 'units.mass', 'spell.capitals', 'grammar.sentence', 'read.facts'],
  stretches: [
    // Over a hay cart, through the gate, and there is the town.
    part(
      'gate',
      150,
      { width: 9, turn: 14, land: [[40, 0.8], [90, 1.6], [150, 2.4]], say: ['square.start', 'square.hello'] },
      trail([4, 0, 0], [15, 1.4, 0]),
      block(22, 1.4, 1.25, 8, 3.2, 'ramp', { tall: 1.4, lean: { s: 0.31 } }),
      block(31, 1.4, 2.6, 10, 4.6, 'haycart', { tall: 2.8 }),
      trail([18, 1.4, 0.2], [26, 1.4, 2.6], [32, 1.4, 2.6]),
      letter(33, 1.4, 2.6),
      trail([35, 1.4, 2.6], [41, 1, 0.8], [47, -1.6, 1]),
      block(53, -2, 2.2, 3.2, 3.2, 'crate'),
      block(58.5, 0.6, 3.5, 3.4, 3.4, 'crates', { tall: 3 }),
      trail(...arcs([[50, -2, 1], [53, -2, 2.2], [58.5, 0.6, 3.5], [66, 0.4, 1.2]], 1.4)),
      low(trail([68, 0, 0], [104, 0, 0])),
      block(116, 0, 3.6, 7, 4, 'handcart', { tall: 1.6, move: { x: 4, period: 6 } }),
      low(trail([106, 0, 0], [110, 0, 0], [116, 0, 2.6], [122, 0, 0], [146, 0, 0])),
    ),
    stop('milk', 'stracena', { mechanic: 'lock', skills: ['story.price'] }, { say: 'square.cow' }),
    // The first awnings, up to a balcony, over a washing line, and back down from roof to roof.
    part(
      'street',
      256,
      { width: 9.6, turn: -30, say: 'square.awnings' },
      trail([3, 0, 0], [18, 3, 0], [28, 4.8, 0]),
      awnings([[35, 4.8, 3, 5.6], [46.5, 4.8, 3.8, 5.6], [58, 4.8, 4.4, 5.6], [69.5, 4.8, 4.8, 8]], [81, 6.6, 10]),
      deck(84, 7.4, 10, 10, 4.4, 'balcony'),
      lattice(78.7, 6.8, 10),
      trail([81, 6.6, 10], [83, 6.6, 10]),
      letter(84.4, 7.8, 10),
      side([85, 8.1, 10], [85, 8.2, 11.4], [85, 8.2, 13.6], [85, 9, 14.4]),
      block(86, 9.2, 14.4, 9, 0.9, 'trellis', { rough: true, tall: 4.6 }),
      stamp(88.6, 9, 14.4),
      rope([88.6, 6.2, 10], [110, -6.2, 9.2], 'washing', 1),
      trail([88, 6.3, 10], [99, 0, 8.7], [109, -6, 9.2]),
      deck(114, -7.4, 9.2, 9, 4.4, 'balcony'),
      lattice(109.2, -6.8, 9.2),
      trail([111, -6.4, 9.2], [117, -6.2, 9.2], [121, -5.2, 7.6]),
      awnings([[126, -4.8, 4.6, 5], [137, -4.8, 4.2, 5]], [148, -2, 1.8], 'awning_b'),
      block(150, -2, 1.8, 8, 4.4, 'handcart', { tall: 1.6, move: { s: 5, period: 7 } }),
      trail([148, -2, 1.8], [153, -1, 1.8], [160, 1, 0], [170, 2, 0]),
      steps(176, 3, { far: 5, high: 1.4, x: 3.4, swing: 1.2, look: 'crate' }),
      letter(186, 4.6, 4.2),
      trail([189, 3.4, 3], [193, 3.2, 0]),
      awnings([[199, 3.8, 3, 9], [210, -3.8, 3.8, 9], [221, 3.8, 4.6, 8]], [232, 6.2, 9.2], 'awning_c'),
      deck(236.5, 7.4, 9.2, 8, 4.4, 'balcony'),
      lattice(232.2, 6.8, 9.2),
      letter(237, 8, 9.2),
      trail([234, 6.4, 9.2], [239, 6, 9.2], [244, 3.6, 3], [247, 2, 0], [252, 0, 0]),
    ),
    stop('queue', 'snek', { mechanic: 'tunnel', skills: ['story.price', 'compare.more'] }, { say: 'square.snail' }),
    // Along the counters: apples roll towards her, the scales go up and down, honey jars are pillars.
    part(
      'fruit',
      250,
      { width: 10.5, turn: 34, gaps: [{ from: 196, to: 216, left: -10.4, right: 10.4, look: 'water', y: -0.9 }], say: 'square.counter', lines: [{ at: 58, line: 'square.scales' }, { at: 188, line: 'square.carp' }] },
      trail([3, 0, 0], [12, 0, 0]),
      block(17, 0, 1.2, 3.2, 3.2, 'crate'),
      ...counter(41, 2.3, 38),
      { kind: 'danger', at: 59, x: 1.1, y: 2.96, look: 'cabbage', shape: 'ball', size: 0.66, run: { s: -36, speed: 5.6, every: 4.2 } },
      { kind: 'danger', at: 59, x: -1.1, y: 2.96, look: 'cabbage', shape: 'ball', size: 0.66, run: { s: -36, speed: 5.6, every: 4.2, phase: 0.5 } },
      trail([14, 0, 0.6], [17, 0, 1.2], [24, 0, 2.3], [34, -1, 2.3]),
      block(40, 0.9, 3.6, 2.4, 2.4, 'pumpkin', { tall: 1.4 }),
      trail([36, -1.2, 2.3], [46, -1, 2.3]),
      letter(48, 1.5, 2.3),
      trail([50, 0, 2.3], [54, 0, 2.3]),
      deck(66, 0, 3.6, 4.6, 4.6, 'pan', { move: { y: 1.2, period: 4.6 } }),
      deck(74, 0, 3.6, 4.6, 4.6, 'pan', { move: { y: 1.2, period: 4.6, phase: 0.5 } }),
      trail(...arcs([[58, 0, 2.3], [66, 0, 3.6], [74, 0, 3.6], [81.5, 0, 2.7]], 1.8)),
      block(78.2, 0, 1.4, 2.8, 3.2, 'crate'),
      ...counter(98, 2.7, 36),
      trunk(88, -1, 1.1, 4.7, 'cheesestack', 2.6),
      trunk(93, 0.9, 1.1, 6.6, 'cheesestack', 2.6),
      trunk(98, -0.8, 1.1, 8.5, 'cheesestack', 2.6),
      trail(...arcs([[84, -0.6, 2.7], [88, -1, 4.7], [93, 0.9, 6.6], [98, -0.8, 8.5]], 1.1)),
      deck(106.5, 0, 9, 10, 3.4, 'gantry'),
      trail([102.5, -0.4, 9], [108, 0, 9]),
      letter(109, 0.8, 9),
      rope([111, 0, 9], [132, -4, 8.2], 'garlic', 1.1),
      trail([111, 0, 9], [121, -2, 7.6], [131, -3.9, 8.2]),
      awnings([[138, -4.8, 4.6, 5.4]], [149, -1, 0]),
      // Pumpkins hop down from a cart.
      { kind: 'danger', at: 160, x: 17, look: 'pumpkin', shape: 'ball', size: 1.25, run: { x: -34, speed: 8, every: 2.7, hop: 1.6 } },
      { kind: 'danger', at: 173, x: -17, look: 'pumpkin', shape: 'ball', size: 1.25, run: { x: 34, speed: 8.5, every: 2.9, phase: 0.4, hop: 1.6 } },
      trail([150, -1, 0], [166.5, 0, 0], [180, 0, 0], [192, 0, 0]),
      // Carps wait in a basin, as every autumn.
      block(199.5, 0, -0.2, 3.6, 3.6, 'float', { tall: 1, move: { x: 1.6, period: 5 } }),
      block(206, 0.6, 0, 3.6, 3.6, 'float', { tall: 1, move: { x: -1.8, period: 5.6 } }),
      block(212.6, 0, -0.2, 3.6, 3.6, 'float', { tall: 1, move: { x: 1.6, period: 5, phase: 0.3 } }),
      { kind: 'danger', at: 202.8, x: 12, look: 'carp', shape: 'ball', size: 0.8, run: { x: -24, speed: 7.5, every: 3.4, hop: 3.4 } },
      { kind: 'danger', at: 209.4, x: -12, look: 'carp', shape: 'ball', size: 0.8, run: { x: 24, speed: 7.5, every: 3.7, phase: 0.5, hop: 3.4 } },
      trail(...arcs([[193.6, 0, 0], [199.5, 0, -0.2], [206, 0.3, 0]], 1.6)),
      letter(206, 0.6, 2.2),
      trail(...arcs([[206, 0.3, 0], [212.6, 0, -0.2], [218.6, 0, 0]], 1.6)),
      trail([221, 0, 0], [246, 0, 0]),
    ),
    stop('school', 'mysky', { mechanic: 'hunt', skills: ['spell.capitals', 'spell.letters'] }, { say: 'square.mice' }),
    // The fountain: around its rim, up the shells and the statue, and along the lampions.
    part(
      'fountain',
      176,
      { width: 19, say: 'square.fountain', lines: [{ at: 66, line: 'square.jets' }], gaps: [{ from: FOUNTAIN.at - 13, to: FOUNTAIN.at + 13, left: -13, right: 13, look: 'deep', y: 0.2 }], cues: [{ at: 40, cue: 'pigeons' }] },
      trail([3, 0, 0], [50, 2, 0], [56, 1, 0]),
      ...rim,
      block(FOUNTAIN.at, 0, 0, 1, 1, 'fountain', { tall: 0.4 }),
      trail([58, 0.6, 1.2], around(176, 14, 1.7)),
      side(around(190, 14, 1.7), around(230, 14, 1.7), around(268, 13.8, 1.7), around(270, 9, 2.2)),
      block(...around(270, 9, 2.2), 3.2, 3.2, 'shell', { tall: 2.2 }),
      stamp(...around(270, 8.6, 2.2)),
      trail(around(168, 14, 1.7), around(150, 14, 1.7), around(125, 14, 1.7), around(100, 14, 1.7), around(76, 14, 1.7), around(60, 13.4, 1.7)),
      { kind: 'danger', at: around(148, 14, 0)[0], x: around(148, 14, 0)[1], y: 3, look: 'jet', shape: 'ball', size: 1.2, cycle: { period: 3.2, on: 1.3 } },
      { kind: 'danger', at: around(116, 14, 0)[0], x: around(116, 14, 0)[1], y: 3, look: 'jet', shape: 'ball', size: 1.2, cycle: { period: 3.2, on: 1.3, phase: 0.45 } },
      { kind: 'danger', at: around(84, 14, 0)[0], x: around(84, 14, 0)[1], y: 3, look: 'jet', shape: 'ball', size: 1.2, cycle: { period: 3.2, on: 1.3, phase: 0.85 } },
      block(...around(60, 9.4, 3), 3.6, 3.6, 'shell', { tall: 2.8 }),
      block(...around(118, 8.2, 4.4), 3.6, 3.6, 'shell', { tall: 3.4 }),
      trail(...arcs([around(60, 9.4, 3), around(118, 8.2, 4.4), around(140, 3.6, 6.2)], 1.5)),
      trunk(FOUNTAIN.at, 0, 5, 6.2, 'bowl', 4.6),
      letter(FOUNTAIN.at + 2.8, 2.4, 6.2),
      trunk(FOUNTAIN.at, 0, 1, 14, 'putto', 6.2),
      climb(FOUNTAIN.at, 0, 1, 6.2, 14),
      rope([FOUNTAIN.at + 0.6, 0, 14], [112, 3.4, 13], 'lampions', 1.6),
      trunk(114, 3.6, 1.7, 13, 'column'),
      trail([FOUNTAIN.at, 0, 14], [93, 1.8, 11.9], [111, 3.3, 13], [114, 3.6, 13]),
      letter(114.4, 3.8, 13),
      glide([115.4, 3.6, 13], [156, 0, 0], -2),
      trail([158, 0, 0], [172, 0, 0]),
    ),
    // Up the pyramid of flowers, with a parasol onto the arcades, where the cats sleep.
    part(
      'flowers',
      216,
      { width: 13, turn: -36, say: 'square.flowers', lines: [{ at: 84, line: 'square.cat' }] },
      trail([3, 0, 0], [22, 0, 0]),
      block(45, 0, 1.8, 32, 18, 'tier', { tall: 2 }),
      block(47, 0, 3.6, 24, 13.4, 'tier', { tall: 1.8 }),
      block(49, 0, 5.4, 16, 9, 'tier', { tall: 1.8 }),
      block(51, 0, 7.2, 9, 5.4, 'tier', { tall: 1.8 }),
      trail([25, 0, 0.6], [31, -1.6, 1.8], [37, 1.6, 3.6]),
      side([39, 4, 3.6], [47, 5.6, 3.6]),
      letter(50, 5.7, 3.6),
      trail([39, 1, 3.6], [43, -1, 5.4], [48.5, 0, 7.2], [54, 0, 7.2]),
      { kind: 'danger', at: 38, x: -2.6, y: 4.6, look: 'can', shape: 'ball', size: 1.2, cycle: { period: 3.4, on: 1.4 } },
      { kind: 'danger', at: 43, x: 2.8, y: 6.4, look: 'can', shape: 'ball', size: 1.2, cycle: { period: 3.4, on: 1.4, phase: 0.5 } },
      block(64, -0.6, 5.4, 6.4, 6.4, 'parasol', { thin: true, tall: 0.5, bounce: Math.sqrt(72 * 9) }),
      trail([56, 0, 7.2], [60, -0.4, 6.6]),
      toss([64, -0.6, 5.4], [74.6, -4.6, 12], 9),
      block(72, -5.8, 11.9, 1.6, 5, 'trellis', { rough: true, tall: 12 }),
      block(107, -5.8, 12, 68, 7, 'arcade', { tall: 1.4 }),
      { kind: 'foe', who: 'cat', beat: [[92, -5.8]], y: 12 },
      { kind: 'foe', who: 'cat', beat: [[118, -5.4]], y: 12 },
      trail([74.6, -4.6, 12], [86, -5.4, 12], [88, -5.6, 13.6], [92, -5.8, 15.2], [96, -5.8, 13.6], [99, -5.6, 12]),
      letter(105, -8, 12),
      trail([107, -5.6, 12], [112, -5.4, 12], [114, -5.4, 13.6], [118, -5.4, 15.2], [122, -5.4, 13.6], [125, -5.4, 12], [138, -5.2, 12]),
      glide([140.6, -5, 12], [180, 0, 0], 2),
      trail([182, 0, 0], [212, 0, 0]),
    ),
    stop('florist', 'kvetinarka', { mechanic: 'pick', skills: ['written.add'] }, { say: 'square.florist', lines: [{ at: 33, line: 'square.traders' }] }),
    // Two strange traders at the flea market: from hiding place to hiding place, or over the wardrobes.
    part(
      'junk',
      262,
      { width: 13.5, turn: 28, say: 'square.boxes', lines: [{ at: 74, line: 'square.offer', free: true }, { at: 124, line: 'square.moustache', free: true }, { at: 170, line: 'square.sale', free: true }] },
      trail([3, 0, 0], [16, 1, 0]),
      // The high way leads over the furniture and the awnings.
      block(21, 9, 1.5, 3.4, 3.6, 'chest', { tall: 1.7 }),
      block(26, 9.6, 3.2, 3.6, 4, 'dresser', { tall: 3.4 }),
      block(32.5, 9.8, 5.6, 5, 4.4, 'wardrobe', { tall: 5.8 }),
      side([17, 6, 0], [21, 8.8, 1.5], [26, 9.4, 3.2], [32, 9.6, 5.6]),
      letter(33.4, 10, 5.6),
      cover(34, 3.6, 'barrel', 5, 4.6),
      cover(56, -4, 'flowers', 5, 5),
      cover(80, 4.4, 'basket', 5, 5),
      foe('pytlik', [72, -3], [47, 1.4], [74, 6]),
      trail([20, 1.6, 0], [34, 3.6, 0], [45, 0, 0], [56, -4, 0], [68, 0, 0], [80, 4.4, 0], [92, 1, 0]),
      awning(44, 9.4, 4.4, 5.6, 'awning_b'),
      awning(55.5, 9.4, 4.4, 5.6, 'awning_c'),
      awning(67, 9.4, 4.4, 5, 'awning_b'),
      { kind: 'trap', at: 46, x: -3.4, look: 'box' },
      { kind: 'trap', at: 67, x: 3.4, look: 'box' },
      cones(98, 1.6),
      { kind: 'trap', at: 112, x: 0, look: 'box' },
      trail([96, 1, 0], [106, -2.6, 0], [114, -4, 0], [122, -4.6, 0]),
      cover(127, -5, 'barrel', 5, 4.6),
      cover(152, 5, 'hay', 6, 5.4),
      cover(178, -4.6, 'flowers', 5, 5),
      foe('nimrod', [140, 4], [166, -3], [184, 5]),
      trail([127, -5, 0], [140, 0, 0], [152, 5, 0], [165, 0, 0], [178, -4.6, 0], [192, 0, 0]),
      cones(190, 0),
      side([190, 5, 0], [194, 8.8, 0]),
      trunk(196, 9.6, 0.5, 9, 'lamppost'),
      side([194.9, 9.6, 0.6], [194.9, 9.6, 7.8], [196, 9.6, 9]),
      letter(196, 9.6, 9),
      letter(218, -7, 7.2, true),
      // The last one stands in his own stall.
      steps(206, 3, { far: 5, high: 1.5, swing: 1.4, look: 'chest' }),
      awnings([[224, 0, 3.4, 6]], [235, 0, 0]),
      trail([236, 0, 0], [258, 0, 0]),
    ),
    stop('baton', 'kapelnik', { mechanic: 'chain', skills: ['number.compare', 'calc.muldiv'] }, { say: 'square.band' }),
    // Over the drums onto the stage, up with the tuba, and a ride on the big wheel.
    part(
      'band',
      252,
      { width: 17, turn: -24, say: 'square.drums', lines: [{ at: 74, line: 'square.tuba' }, { at: 124, line: 'square.wheel' }], cues: [{ at: 12, cue: 'music' }] },
      trail([3, 0, 0], [16, -1, 0]),
      block(23, -1.6, 1.5, 4, 4, 'drum', { tall: 1.7, bounce: Math.sqrt(72 * 4.8) }),
      block(32.6, 0.8, 2.3, 5, 5, 'drum', { tall: 2.5, bounce: Math.sqrt(72 * 5.6) }),
      block(43.2, -0.6, 3.2, 6.4, 6.4, 'drum', { tall: 3.4, bounce: Math.sqrt(72 * 7) }),
      trail([19, -1.4, 0.4]),
      toss([23, -1.6, 1.5], [32.6, 0.8, 2.3], 4.8),
      toss([32.6, 0.8, 2.3], [43.2, -0.6, 3.2], 5.6),
      toss([43.2, -0.6, 3.2], [55.6, 0, 3.4], 7),
      block(51.8, 0, 1.7, 3.6, 4, 'crate'),
      block(74, 0, 3.4, 40, 26, 'stage', { tall: 3.6 }),
      { kind: 'danger', at: 65, x: 0, y: 4.5, look: 'slide', shape: 'box', size: [0.4, 2.4, 0.45], move: { x: 3.2, period: 2.6 } },
      { kind: 'danger', at: 75, x: -1, y: 4.8, look: 'cymbals', shape: 'box', size: [0.8, 1.6, 1.4], cycle: { period: 2.4, on: 0.8 } },
      trail([55.6, 0, 3.4]),
      side([58, -4, 3.4], [61, -7.6, 3.4]),
      letter(62, -8.8, 3.4),
      trail([58, 0, 3.4], [61.6, 0, 3.4], [65, 0.4, 5.4], [68.4, 0.6, 3.4], [72, 2.6, 3.4], [78, 3.4, 3.4], [82, 4, 3.4]),
      { kind: 'draft', at: 82, long: 9, x: 4.4, wide: 9, y: 4, tall: 17, lift: 13, look: 'music', cycle: { period: 3, on: 1.9 } },
      trail([86, 4.4, 5.6], [86.6, 4.4, 9], [87.4, 4.2, 14], [89, 4, 18]),
      deck(98, 3, 16, 6, 6, 'crowsnest'),
      trail([94, 3.4, 17.6], [97.6, 3, 16]),
      letter(98.8, 4.4, 16),
      rope([100.6, 3, 16], [128, -2, 11.6], 'lampions', 1.2),
      trail([101, 3, 16], [114, 0.4, 12.6], [127, -1.9, 11.6]),
      deck(131, -2, 11.6, 6, 6, 'crowsnest'),
      ladder(127.7, -2, 11.6),
      ...gondolas,
      trail([129, -2, 11.6], [133, -2, 11.6]),
      // They lie where the gondola carries her.
      trail(onWheel(-86)),
      trail(onWheel(-46), onWheel(-20)),
      letter(...onWheel(0)),
      // From the highest gondola there is a roof to glide to, and a long way over the whole fair.
      side([152, -1, 21], [160, 1.4, 17.6], [168, 4, 14.4], [176, 6.8, 11.6]),
      block(180, 8, 10, 11, 11, 'carousel', { thin: true, tall: 0.6 }),
      stamp(180, 8, 10),
      glide([149, -2, 20], [206, 0, 0], 4),
      trail([209, 0, 0], [248, 0, 0]),
    ),
    stop('gloves', 'hajny', [{ mechanic: 'gates', skills: ['parts.picture', 'geometry.shapes'] }, { mechanic: 'pick', skills: ['grammar.sentence'] }], { say: 'square.gamekeeper', how: 'square.thorough' }),
    // Up to the castle with hoists, stairs and ivy. At the top stands the cheese.
    part(
      'steps',
      196,
      { width: 10, turn: 46, land: [[24, 0], [60, 5], [100, 12], [140, 19], [170, 24], [196, 24]], say: 'square.steps', lines: [{ at: 136, line: 'square.smell' }], cues: [{ at: 157, cue: 'cheese' }] },
      trail([3, 0, 0], [16, 2.6, 0]),
      block(24.6, 3.8, 1.4, 3.4, 3.4, 'crate'),
      deck(31, 5, 5.2, 6, 5.4, 'hoist', { move: { y: 3.4, period: 7 } }),
      trail([21.4, 3.2, 0.6], [24.6, 3.8, 1.4], [27.6, 4.4, 3.4], [31, 5, 5.2]),
      deck(42, 7.6, 9.6, 11, 4.8, 'balcony'),
      lattice(36.2, 6.8, 9.6),
      trail([34, 5.6, 9], [38.6, 6.4, 9.6], [45, 6.2, 9.6]),
      letter(43, 8.4, 9.6),
      rope([47.4, 6.2, 9.6], [68, -6.2, 13], 'flags', 0.9),
      trail([47.6, 6, 9.6], [58, 0, 10.6], [67, -5.8, 13]),
      deck(72, -7.6, 13, 8, 4.8, 'balcony'),
      trail([69, -6.4, 13], [74, -6.2, 13]),
      block(84, -6, 21, 5, 7.6, 'trellis', { rough: true, tall: 14 }),
      trail([80.8, -6, 13], [80.9, -6, 14], [80.9, -6, 20.2], [84, -5.4, 21]),
      letter(84.6, -8, 21),
      glide([86, -4.4, 21], [111.5, 0, 13.5]),
      low(trail([114, 0, 0], [126, 0, 0])),
      low(side([129, -4, 0], [134, -8.2, 0])),
      low(hollow(136, -8.6, 0)),
      low(trail([130, 0, 0], [148, 0, 0])),
      low(block(160, 0, 1.6, 4, 12, 'cheesestall', { tall: 1.8 })),
      low(trail([152, 0, 0], [156.6, 0, 0.6], [160, 0, 1.6], [164, 0, 0.4], [192, 0, 0])),
    ),
    // Run! Down the steep lane with the cheese behind.
    part(
      'lane',
      184,
      { width: 8, turn: 30, land: [[20, -0.6], [48, -6], [66, -7], [96, -13], [112, -13.6], [146, -21], [184, -25]], chase: { look: 'cheese', gap: 15, pace: 0.8 }, say: 'square.run', lines: [{ at: 120, line: 'square.faster' }], tip: 'express' },
      low(trail([3, 0, 0], [22, 0, 0])),
      low(block(30, 0, 1.2, 1.8, 16, 'barrels', { tall: 1.4 })),
      low(trail([26, 0, 0], [30, 0, 2.6], [35, 0, 0], [46, -2.4, 0])),
      low(block(54, 3.4, 3.4, 3.4, 9.4, 'handcart_big', { tall: 3.6 })),
      low(trail([54, -4, 0], [62, -2, 0], [68, 0, 0])),
      { kind: 'danger', at: 71, x: 1.6, look: 'pot', shape: 'ball', size: 0.85, drop: 10 },
      { kind: 'danger', at: 80, x: -1.6, look: 'pot', shape: 'ball', size: 0.85, drop: 10 },
      low(trail([72, -1.4, 0], [80, 1.4, 0], [88, 0, 0])),
      low(block(94, 0, 1.3, 2, 16, 'barrels', { tall: 1.5 })),
      low(trail([90, 0, 0], [94, 0, 2.7], [99, 0, 0], [108, 0, 0])),
      bed(116, 6),
      block(124.6, 0, -11.6, 1.8, 16, 'wall', { tall: 7 }),
      trail([118, 0, -10], [121, 0, -7.4]),
      letter(124.6, 0, -8.6),
      trail([129, 0, -13]),
      low(trail([131, 0, -0.6], [140, 2.4, 0], [150, -2, 0], [162, 0, 0], [180, 0, 0])),
      low(block(146, 4.4, 3, 3.4, 7.4, 'handcart_big', { tall: 3.2 })),
      low(block(158, -4.6, 3, 3.4, 7, 'handcart_big', { tall: 3.2 })),
    ),
    part(
      'bend',
      206,
      { width: 8, turn: -44, land: [[30, -4], [62, -10], [80, -10.6], [120, -18], [150, -22], [206, -24]], chase: { look: 'cheese', gap: 15, pace: 0.8 }, say: 'square.wall', lines: [{ at: 132, line: 'square.door' }] },
      low(trail([2, 0, 0], [16, 0, 0])),
      low(block(24, 0, 1.2, 1.8, 16, 'barrels', { tall: 1.4 })),
      low(trail([20, 0, 0], [24, 0, 2.6], [29, 0, 0], [38, 2.6, 0])),
      low(block(44, -3.2, 3.4, 3.6, 9, 'handcart_big', { tall: 3.6 })),
      { kind: 'danger', at: 52, x: 0, look: 'handcart', shape: 'box', size: [1.7, 1.5, 1.1], move: { x: 4.6, period: 3.6 } },
      low(trail([44, 3.4, 0], [52, 3, 0], [60, 0, 0], [68, 0, 0])),
      bed(76, 7.5),
      // It begins right behind the bed: whoever drifts aside still comes down on it.
      deck(86.8, 0, -4.6, 12.6, 11, 'shed'),
      deck(101.6, 0, -8.4, 8, 9, 'shed'),
      trail([79, 0, -5.4], [83, 0, -2.6], [88, 0, -4.6], [95, 0, -4.4]),
      letter(101, 0, -8.4),
      trail([104, 0, -8.4], [110, 0, -12]),
      low(trail([114, 0, 0], [124, -1.6, 0])),
      { kind: 'danger', at: 128, x: -1.6, look: 'pot', shape: 'ball', size: 0.85, drop: 10 },
      { kind: 'danger', at: 137, x: 1.6, look: 'pot', shape: 'ball', size: 0.85, drop: 10 },
      low(trail([128, 1.4, 0], [137, -1.4, 0], [146, 0, 0])),
      low(block(154, 0, 1.3, 2, 16, 'barrels', { tall: 1.5 })),
      low(trail([150, 0, 0], [154, 0, 2.7], [159, 0, 0], [202, 0, 0])),
    ),
    stop('bakery', 'pekarka', { mechanic: 'lock', skills: ['units.mass', 'written.times'] }, { say: 'square.baker' }),
    // Evening over the market: warm air from the oven, everything she has learned, and one long glide.
    part(
      'evening',
      262,
      { width: 15, turn: 34, say: 'square.oven', lines: [{ at: 150, line: 'square.lights' }] },
      trail([3, 0, 0], [16, 2, 0]),
      awnings([[24, 4.8, 3.4, 6], [35, 4, 4.4, 8]], [44, 1.6, 9.6], 'awning_c'),
      { kind: 'draft', at: 40, long: 14, x: 1, wide: 11, y: 1.2, tall: 22, lift: 9, look: 'warm' },
      trail([44, 1.6, 12], [47, 1.4, 17], [51, 1, 21.6]),
      deck(64, 0, 20, 9, 7, 'crowsnest'),
      trail([58, 0.4, 21.6], [62, 0, 20], [67, 0, 20]),
      letter(65, 2.4, 20),
      glide([68.4, 0, 20], [127, 1, 0], -6, 0.5),
      trail([129, 1, 0], [142, 4, 0]),
      awnings([[150, 3.8, 3, 9], [161, -3.8, 3.8, 9], [172, 3.8, 4.6, 9]], [184, 0, 9], 'awning'),
      block(187, 0, 9, 7, 5, 'swing', { thin: true, tall: 0.7, move: { s: 2.8, y: 0.6, period: 4.6 } }),
      trail([186, 0, 9], [189, 0, 9]),
      deck(200, -3.4, 10.4, 10, 7, 'crowsnest'),
      ladder(194.7, -3.4, 10.4),
      trail(...arcs([[190.4, -0.4, 9], [197, -2.8, 10.4]], 1.6)),
      letter(201, -5.4, 10.4),
      glide([204.6, -3, 10.4], [238, 0, 0], -2),
      trail([240, 0, 0], [258, 0, 0]),
    ),
    stop('branch', 'razitko', { mechanic: 'tunnel', skills: ['read.facts'], or: ['pick'] }, { say: 'square.branch', how: 'square.page' }),
    part('branch', 52, { width: 12, say: 'square.end' }, trail([3, 0, 0], [44, 0, 0])),
  ],
  secrets: [
    {
      theme: 'cellar',
      stretches: [
        part('cellar', 84, { width: 6, turn: -36, say: 'square.cellar' }, trail([3, 0, 0], [15, 0, 0]), steps(21, 4, { far: 5, high: 1.4, swing: 1.2, look: 'wheel' }), deck(43, 0, 6.2, 7, 4, 'shelf'), trail([41.6, 0, 6.2], [46, 0, 6.2], [55, 0, 0], [80, 0, 0]), letter(43.4, 0.6, 6.2)),
        stop('cellar', 'mysky', { mechanic: 'pick', skills: ['story.price'], gold: true }, { width: 8, say: 'square.nibble' }),
      ],
    },
  ],
};
