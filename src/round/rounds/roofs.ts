import type { RoundDef, Spot, Stretch, Thing } from '../types';
import { arcs, block, climb, cones, deck, glide, hollow, letter, part, rope, side, stamp, stop, toss, trail, trunk } from './kit';

/**
 * Round 5: over the roofs of the town in the blue hour. Smoke carries her up, weathercocks turn with her, washing lines are roads. At the end
 * she races the red squirrel Zrzka to the top of the church tower, and glides back over all the lights.
 */

/** The street lies so far below the roofs. */
const STREET = -22;
/** All of this part is roofs with streets between them; there is only ground from `from` back and from `to` on. */
const streets = (from: number, to: number, down = STREET): Stretch['gaps'] => [{ from, to, look: 'street', y: down }];

/** How steep a roof is. */
const STEEP = 0.6;
/** Width of a ridge on which one runs. */
const RIDGE = 2.8;

/** A house whose ridge runs along the way: one can run on the ridge and on both slopes, `deep` wide each. */
function along(from: number, to: number, x: number, top: number, deep = 4.6): Thing[] {
  const [mid, long] = [(from + to) / 2, to - from];
  const aside = RIDGE / 2 + deep / 2 - 0.05;
  const low = top - 0.06 - (STEEP * deep) / 2;
  return [
    block(mid, x, top, long, RIDGE, 'house', { tall: 16 }),
    block(mid, x - aside, low, long, deep, 'part', { tall: 14, lean: { x: STEEP } }),
    block(mid, x + aside, low, long, deep, 'part', { tall: 14, lean: { x: -STEEP } }),
  ];
}

/** A house whose ridge lies across the way: up one side of its roof and down the other. `eaves`: height of its lower edges. */
function across(from: number, to: number, x: number, eaves: number, wide = 11): Thing[] {
  const half = (to - from) / 2;
  const top = eaves + (STEEP * half) / 2;
  return [block(from + half / 2, x, top, half, wide, 'gable', { tall: 14, lean: { s: STEEP } }), block(to - half / 2, x, top, half, wide, 'part', { tall: 14, lean: { s: -STEEP } })];
}
/** The top of such a house. */
const crest = (from: number, to: number, x: number, eaves: number): Spot => [(from + to) / 2, x, eaves + (STEEP * (to - from)) / 2];

/** Only the first half of such a roof: a ramp that ends high above the street. */
const ramp = (from: number, to: number, x: number, eaves: number, wide = 11): Thing => block((from + to) / 2, x, eaves + (STEEP * (to - from)) / 2, to - from, wide, 'ramp', { tall: 14, lean: { s: STEEP } });

/** A chimney to stand on. Its bricks are rough enough to climb. */
const chimney = (at: number, x: number, top: number, size = 3.4): Thing => block(at, x, top, size, size, 'chimney', { rough: true, tall: 14 });
/** A low roof between high ones: whoever falls comes down here and climbs up again. */
const yard = (from: number, to: number, x: number, top: number, wide = 20): Thing => block((from + to) / 2, x, top, to - from, wide, 'yard', { tall: 8 });

/** Ivy on the wall of a house, from a low roof up to its eaves: whoever has fallen climbs back there. `side`: before the house or behind it. */
const ivy = (wall: number, x: number, top: number, low: number, wide = 4.6, side: -1 | 1 = -1): Thing => block(wall + side * 0.35, x, top, 0.8, wide, 'ivy', { rough: true, tall: top - low });

/** Warm smoke that carries a glider. The chimney stands below its middle. */
const smoke = (from: number, to: number, x: number, low: number, high: number, lift: number, cycle?: { period: number; on: number; phase?: number }): Thing => ({ kind: 'draft', at: from, long: to - from, x, wide: 10, y: low, tall: high - low, lift, look: 'smoke', ...(cycle ? { cycle } : {}) });

/** A cat asleep: nuts lead over it in an arc. */
const cat = (at: number, x: number, y: number): Thing[] => [{ kind: 'foe', who: 'cat', beat: [[at, x]], y }, trail([at - 7, x, y], [at - 3.6, x, y + 1.7], [at, x, y + 3.2], [at + 3.6, x, y + 1.7], [at + 7, x, y])];

/** A weathercock whose arrow sweeps over the ridge, about knee-high: jump over it. */
const cock = (at: number, x: number, y: number, turn: number, half = 3.6): Thing => ({ kind: 'danger', at, x, y: y + 0.75, look: 'cock', shape: 'bar', size: [half, 0.22, 0.3], turn });

/** A large weathercock with a platform at each point of the compass. She rides half a turn on it, from the near side to the far one. */
function compass(at: number, x: number, top: number, radius: number, period: number, way: 1 | -1 = 1): Thing[] {
  return [
    ...[0, 0.25, 0.5, 0.75].map((phase) => block(at, x, top, 3.6, 3.6, 'point', { thin: true, tall: 0.5, wheel: { radius, period, phase, flat: way } })),
    trail([at - radius, x, top]),
    trail([at + radius, x, top]),
  ];
}

/** Bedding put out to air: it throws her `high` up. */
const quilt = (at: number, x: number, top: number, high: number, long = 5): Thing => block(at, x, top, long, 5.4, 'quilt', { thin: true, tall: 0.8, bounce: Math.sqrt(72 * high) });

/** The awnings of a street far below: they throw whoever falls back to the height of the roofs, `high` up. */
function awnings(from: number, to: number, x: number, top: number, high: number): Thing[] {
  const count = Math.max(1, Math.round((to - from) / 9.4));
  const long = (to - from) / count;
  return Array.from({ length: count }, (_, i) => block(from + (i + 0.5) * long, x + (i % 2 ? 0.6 : -0.6), top - (i % 2) * 0.5, long - 0.5, 14, 'canopy', { thin: true, tall: 0.6, bounce: Math.sqrt(72 * high) }));
}

/** Loose tiles: they break off soon after she has stepped on them. */
const loose = (...places: readonly Spot[]): Thing[] => places.map(([at, x, y]) => block(at, x, y, 3.8, 4.6, 'tiles', { thin: true, tall: 0.5, weak: 0.8 }));

/** Heights of the last part: the roof of the nave, and the gallery of the tower. */
const NAVE = 12;
const GALLERY = 36;

export const ROOFS: RoundDef = {
  id: 'roofs',
  part: 'streets',
  name: { cs: 'Střechy', en: 'The Rooftops' },
  motto: { cs: 'Kouř je výtah, prádelní šňůra je silnice.', en: 'Smoke is a lift, and a washing line is a road.' },
  music: 'roofs',
  ambience: 'amb_roofs',
  par: 10500,
  swift: 224,
  skills: ['geometry.symmetry', 'geometry.perimeter', 'pattern.sequence', 'number.round', 'written.divide', 'units.time', 'words.family', 'grammar.kinds', 'grammar.sentence'],
  stretches: [
    // Out of the skylight of the branch office, and over the first ridges.
    part(
      'eaves',
      150,
      { width: 11, turn: -16, country: [[0, STREET]], deck: 'terrace', gaps: streets(17, 142), say: ['roofs.start', 'roofs.hello'] },
      trail([4, 0, 0], [14, 0, 0]),
      along(19.4, 50, 0, 0.5),
      trail(...arcs([[14, 0, 0], [21, 0, 0.5]], 1.4)),
      trail([23, 0, 0.5], [36, 0, 0.5]),
      side([38, 3, -0.6], [42, 5.2, -1.9]),
      letter(43.6, 5.2, -2),
      trail([38, 0, 0.5], [47, 0, 0.5]),
      yard(50, 67, 0, -4.4),
      chimney(55, 1.4, 1.4),
      chimney(61.4, -1.2, 2.6),
      trail(...arcs([[48.4, 0.2, 0.5], [55, 1.4, 1.4], [61.4, -1.2, 2.6], [68.4, 0, 1.4]], 1.5)),
      ivy(50, 0, 0.45, -4.4, 2.8, 1),
      ivy(67, 0.6, 0.6, -4.4),
      across(67, 83, 0, 0.6),
      trail([70, 0, 2.4], crest(67, 83, 0, 0.6), [80, 0, 2.4]),
      rope([83, 0.4, 0.6], [107, 3.4, 0.4], 'washing', 1.2),
      trail([83.6, 0.4, 0.6], [95, 1.9, -0.7], [106, 3.3, 0.4]),
      letter(95, 1.9, -0.7),
      awnings(84, 107, 2, -9, 12),
      along(106.4, 136, 3, 0.6),
      trail([108.6, 3, 0.6], [120, 3, 0.6], [134, 2.8, 0.6]),
      yard(136, 142, 2, -3),
      trail(...arcs([[134.8, 2.6, 0.6], [143.4, 1.4, 0]], 1.4)),
      trail([145, 1, 0], [148, 0.4, 0]),
    ),
    stop('sweep', 'kominice', { mechanic: 'gates', skills: ['geometry.symmetry', 'geometry.lines'] }, { say: 'roofs.sweep', country: [[0, STREET]], deck: 'terrace' }),
    // Smoke is a lift.
    part(
      'smoke',
      240,
      { width: 12, turn: 26, country: [[0, STREET]], deck: 'terrace', gaps: streets(9, 216), say: 'roofs.smoke', lines: [{ at: 66, line: 'roofs.cats' }, { at: 126, line: 'roofs.puffs' }] },
      trail([3, 0, 0], [7.4, 0, 0]),
      // Up a roof, off its edge, and into the smoke.
      ramp(10.6, 26, 0, 0.3, 13),
      trail(...arcs([[7.4, 0, 0], [12, 0, 1.1]], 1.2)),
      trail([14, 0, 2.3], [24.6, 0, 8.7]),
      yard(26, 60, 0, -4),
      chimney(41, 0, -0.6, 4.4),
      smoke(34, 49, 0, -4, 17, 10),
      trail([28, 0, 10.4], [34, 0, 9]),
      trail([37, 0, 9.6], [42, 0, 12], [48, 0, 15]),
      trail([54, 0, 13.6], [60, 0, 11.6]),
      along(59, 98, 0, 10),
      trail([64, 0, 10], [68, 0, 10]),
      cat(75, 0, 10),
      cat(89, 0, 10),
      side([80, -3.6, 8.2], [84, -5.6, 7]),
      letter(85, -5.6, 7),
      trail([96, 0, 10]),
      // Down over a gable and a chimney.
      yard(98, 131, 0, -3.6),
      ivy(98, 0, 9.95, -3.6, 2.8, 1),
      ivy(102, 1, 4, -3.6),
      across(102, 117, 1, 4),
      trail(...arcs([[96.8, 0.2, 10], [103.4, 1, 4.8]], 1)),
      trail(crest(102, 117, 1, 4), [115.4, 1, 5]),
      chimney(122.4, -1, 4.6),
      letter(122.4, -1, 4.6),
      trail(...arcs([[116.6, 0.8, 4.4], [122.4, -1, 4.6], [130.6, -2, 0.6]], 1.4)),
      // Two chimneys that puff in turn, above a low roof.
      ivy(129, 0, 0.55, -3.6, 2.8),
      along(129, 190, 0, 0.6, 5.4),
      trail([132, -2, 0.4], [137, -3, -0.2]),
      smoke(134, 147, -3, -1, 14, 10, { period: 4.6, on: 3 }),
      smoke(157, 170, 3, -1, 17, 10, { period: 4.6, on: 3, phase: 0.5 }),
      trail([139, -3, 4], [142, -2.8, 8], [146, -2, 12]),
      // Only from up here one sees what lies on the highest chimney.
      chimney(151, -6, 10.4, 3),
      side([148, -4, 12.4], [151, -5.8, 10.4]),
      stamp(151, -6, 10.4),
      trail([152, 0, 11.2], [157, 2, 9.6]),
      trail([160, 2.6, 11], [164, 2.8, 14], [169, 2.8, 16]),
      deck(182, 3, 12, 10, 8, 'turret'),
      trail([175, 3, 14.4], [180, 3, 12], [185, 2.6, 12]),
      letter(184, 5.4, 12),
      glide([186.4, 2.4, 12], [219, 0, 0], -3),
      // For those who have missed the last smoke and come along the ridge.
      awnings(191, 215, 0, -9, 13),
      trail([223, 0, 0], [237, 0, 0]),
    ),
    stop('nest', 'cap', { mechanic: 'lock', skills: ['geometry.perimeter', 'geometry.grid'] }, { say: 'roofs.stork', country: [[0, STREET]], deck: 'terrace' }),
    // Washing lines are roads.
    part(
      'lines',
      240,
      { width: 12, turn: -28, country: [[0, STREET], [240, STREET]], land: [[214.6, 0], [215.6, -5]], deck: 'attic', gaps: streets(10, 214.4), say: 'roofs.lines', lines: [{ at: 70, line: 'roofs.pulley' }, { at: 116, line: 'roofs.quilts' }] },
      trail([3, 0, 0], [8.6, 0, 0]),
      rope([8.6, 0, 0], [37.4, -5, -2.4], 'washing', 1.4),
      trail([10, -0.1, 0], [23, -2.4, -2.6], [36, -4.8, -2.4]),
      awnings(10, 37, -2, -11.5, 13.4),
      deck(41.4, -6, -2.4, 10, 6, 'ledge'),
      trail([38, -5.4, -2.4], [43.6, -6, -2.4]),
      letter(41, -7.8, -2.4),
      trunk(46, -6, 0.42, 7.4, 'pipe', -2.4),
      climb(46, -6, 0.42, -2.4, 7.4),
      along(47, 72, -5, 7.6),
      trail([48, -5.6, 7.6], [58, -5, 7.6], [70, -4.8, 7.6]),
      // Somebody hauls in her laundry: the shirts come towards her.
      rope([72, -4.6, 7.6], [102, 4, 6.6], 'washing', 0.7),
      { kind: 'danger', at: 99, x: 3.1, y: 7.6, look: 'shirt', shape: 'box', size: [0.24, 0.8, 0.75], run: { s: -24, x: -6.9, y: 0.6, speed: 4.6, every: 4.4 } },
      trail([73, -4.4, 7.6], [87, -0.3, 6.4], [101, 3.7, 6.6]),
      awnings(72, 102, 0, -5, 13.4),
      across(102, 116, 4, 4.4),
      trail([104, 4, 5.8], crest(102, 116, 4, 4.4), [115, 3.6, 5]),
      ivy(116, 3.4, 4.4, -2, 4.6, 1),
      yard(116, 143, 2, -2),
      // Down a chimney like a step; from the low roof it is the way back up.
      chimney(118.4, 1.4, 3.6, 3),
      quilt(124.4, 0.4, 3, 7.2, 8),
      quilt(135, 3, 4.4, 8.4),
      trail([118.4, 1.6, 3.6]),
      toss([124, 0.4, 3], [135, 3, 4.4], 7.2),
      toss([135, 3, 4.4], [145, 0.4, 9.6], 8.4),
      chimney(139.6, 1.6, 7.8, 3),
      along(143, 160, 0, 9.6),
      trail([144.6, 0, 9.6], [158, 0, 9.6]),
      side([150, 3.4, 8], [153, 5.2, 7]),
      letter(154, 5.2, 7),
      rope([160, 0, 9.6], [193, -2, 2.4], 'washing', 1.4),
      trail([160.4, 0, 9.6], [176, -1, 4.6], [192, -2, 2.4]),
      letter(176.6, -1, 4.6),
      awnings(160, 193, -1, -8.6, 14),
      along(193, 215, -1, 2.4),
      trail([195, -1.4, 2.4], [213, -1, 2.4]),
      // Through the hatch into the attic.
      trail([215.8, -0.7, 2.3], [217.4, -0.55, 1.4], [219, -0.4, -0.7], [220.6, -0.3, -3.6]),
      trail([229, 0, -5], [237, 0, -5]),
    ),
    stop('granny', 'mysky', { mechanic: 'pick', skills: ['words.meaning', 'words.family'] }, { say: 'roofs.mice', country: [[0, STREET + 5]], deck: 'attic' }),
    // The attic: trunks, beams, and something white that sighs.
    part(
      'attic',
      200,
      { width: 11, turn: 18, country: [[0, STREET + 5]], land: [[176, 0], [177, 0], [178, 1]], deck: 'attic', gaps: streets(178, 193, STREET + 5), say: 'roofs.attic', lines: [{ at: 84, line: 'roofs.ghost' }] },
      trail([3, 0, 0], [12, 1, 0]),
      block(17.5, 2, 1.5, 4, 5, 'coffer', { tall: 1.6 }),
      block(22.6, 0.8, 3, 4, 4.4, 'coffer', { rough: true, tall: 3.1 }),
      block(29, -0.8, 4.2, 5, 5, 'wardrobe', { rough: true, tall: 4.3 }),
      trail(...arcs([[13.6, 1.6, 0], [17.5, 2, 1.5], [22.6, 0.8, 3], [29, -0.8, 4.2], [37, 0, 5.4]], 1.3)),
      block(54.8, 0, 5.4, 40, 3.2, 'beam', { thin: true, tall: 0.8 }),
      // Whoever falls climbs up one of its posts.
      ...[39, 48, 57, 66].map((at) => trunk(at, 0, 0.5, 5.3, 'post', 0)),
      // A pendulum of an old clock swings across the beam.
      { kind: 'danger', at: 48, x: 0, y: 6.5, look: 'pendulum', shape: 'ball', size: 0.9, move: { x: 5.4, period: 3.4 } },
      { kind: 'danger', at: 61, x: 0, y: 6.5, look: 'pendulum', shape: 'ball', size: 0.9, move: { x: 5.4, period: 3.4, phase: 0.35 } },
      trail([39, 0, 5.4], [72, 0, 5.4]),
      block(69, -5.4, 6.2, 5, 5, 'wardrobe', { tall: 6.3 }),
      side([66, -2.4, 7.6], [68.6, -5, 6.2]),
      letter(69, -5.8, 6.2),
      trail(...arcs([[73.8, 0, 5.4], [84, 0, 0]], 0.5)),
      trail([86, 0, 0], [92, 0, 0]),
      side([94, -4, 0], [98, -7.4, 0]),
      hollow(100, -8.6, 0),
      // Swings, a hobby horse, and the wheel of the sewing machine.
      trail([95, 1, 0], [104, 2, 0]),
      block(109, 3, 1, 4, 4, 'coffer', { tall: 1.1 }),
      deck(117.4, 1.4, 1.8, 4.6, 4.4, 'swing', { move: { s: 2, y: 0.3, period: 4.4 } }),
      deck(127.4, -1.4, 3, 4.6, 4.4, 'swing', { move: { s: -1.4, y: 0.3, period: 4.8 } }),
      block(136.4, 0, 4, 6, 6, 'wardrobe', { rough: true, tall: 4.1 }),
      trail(...arcs([[105.4, 2.6, 0], [109, 3, 1], [117.4, 1.4, 1.8], [127.6, -1.4, 3], [136, 0, 4]], 1.5)),
      letter(138, 2, 4),
      trail(...arcs([[138.6, 0, 4], [148, 0, 0]], 0.6)),
      trail([150, 0, 0], [164, 0, 0]),
      // Out through the round window.
      block(170, 0, 1.4, 4, 6, 'coffer', { tall: 1.5 }),
      trail(...arcs([[166, 0, 0], [170, 0, 1.4], [176, 0, 1]], 1)),
      across(180, 192, 0, -0.6, 12),
      trail([180.6, 0, 0.4], crest(180, 192, 0, -0.6), [191, 0, 0.4]),
      trail([195, 0, 1], [198, 0, 1]),
    ),
    stop('practice', 'kapelnik', { mechanic: 'chain', skills: ['pattern.sequence'] }, { say: 'roofs.practice', country: [[0, STREET + 4]], deck: 'terrace' }),
    // The wind has woken all the weathercocks.
    part(
      'cocks',
      236,
      { width: 12, turn: 30, country: [[0, STREET + 4]], deck: 'terrace', gaps: streets(9, 224, STREET + 4), say: 'roofs.cocks', lines: [{ at: 38, line: 'roofs.compass' }] },
      trail([3, 0, 0], [7.6, 0, 0]),
      along(11.6, 42, 0, 0.6),
      trail(...arcs([[7.6, 0, 0], [13.4, 0, 0.6]], 1.2)),
      trail([16, 0, 0.6], [39, 0, 0.6]),
      cock(27, 0, 0.6, 0.2),
      compass(55, 0, 1.4, 6, 11),
      awnings(42, 68, 0, -8.6, 13),
      across(68, 84, 0, 0.6),
      trail([69.4, 0, 1.6], crest(68, 84, 0, 0.6), [82.6, 0, 1.6]),
      letter(76, -4.6, 5.2),
      // Up the ladder of a spire, and round again high above the street.
      trail([84.6, 0.6, 1]),
      deck(91, 2, 1.4, 6, 6, 'turret'),
      awnings(84, 99.6, 1, -8.6, 13),
      trail(...arcs([[83.6, 0.4, 1], [90, 1.8, 1.4]], 1.3)),
      trunk(95.4, 3, 0.6, 12, 'mast', 1.4),
      climb(95.4, 3, 0.6, 1.4, 12),
      deck(97.4, 3, 12, 4.4, 5, 'crow'),
      trail([97, 3, 12]),
      letter(98.4, 4.6, 12),
      compass(111, 1, 12.4, 6.4, 12, -1),
      stamp(111, 1, 14.4),
      block(111, 1, 14.4, 2.8, 2.8, 'hub', { thin: true, tall: 0.5 }),
      awnings(100, 122, 1, -4, 19),
      deck(127, 0, 12, 9, 9, 'turret'),
      trail([124.4, 0, 12], [128.6, 0, 12]),
      glide([130.4, 0, 12], [162, 0, 0.6], 4, 0.6),
      along(157, 222, 0, 0.4, 5),
      awnings(132, 156, 0, -8.6, 13),
      cock(177, 0, 0.4, 0.2),
      cock(192, 0, 0.4, -0.23),
      cock(207, 0, 0.4, 0.26),
      trail([166, 0, 0.4], [218, 0, 0.4]),
      letter(200, 5.4, -2),
      trail(...arcs([[219.6, 0, 0.4], [226, 0, 0]], 1)),
      trail([228, 0, 0], [233, 0, 0]),
    ),
    stop('stargazer', 'hvezdar', { mechanic: 'tunnel', skills: ['number.round', 'number.compare'] }, { say: 'roofs.stars', country: [[0, STREET + 4]], deck: 'terrace' }),
    // Down in the street somebody shines a lantern up. Loose tiles, and the river with the steamboat.
    part(
      'lantern',
      240,
      { width: 12, turn: -30, country: [[0, STREET + 4]], deck: 'terrace', gaps: [{ from: 9, to: 94, look: 'street', y: STREET + 4 }, { from: 94, to: 154, look: 'water', y: STREET + 3 }, { from: 154, to: 226, look: 'street', y: STREET + 4 }], say: 'roofs.lantern', lines: [{ at: 26, line: 'roofs.tiles' }, { at: 86, line: 'roofs.steamer' }] },
      trail([3, 0, 0], [7.6, 0, 0]),
      along(11.6, 40, 0, 0.6),
      trail(...arcs([[7.6, 0, 0], [13.4, 0, 0.6]], 1.2)),
      trail([16, 0, 0.6], [38, 0, 0.6]),
      { kind: 'danger', at: 23, x: 0, y: 1.2, look: 'beam', shape: 'ball', size: 1.4, move: { x: 6, period: 4.8 } },
      { kind: 'danger', at: 33, x: 0, y: 1.2, look: 'beam', shape: 'ball', size: 1.4, move: { x: 6, period: 4.8, phase: 0.45 } },
      loose([43.8, 0, 0.6], [48.6, 1.2, 0.8], [53.4, -0.4, 1]),
      trail(...arcs([[39, 0, 0.6], [43.8, 0, 0.6], [48.6, 1.2, 0.8], [53.4, -0.4, 1], [58, 0.4, 0.8], [62.6, 0, 0.8]], 1.2)),
      ivy(40, 0, 0.55, -4, 2.8, 1),
      yard(40, 61, 0, -4),
      chimney(58, 0.4, 0.8),
      along(61, 80, 0, 0.8),
      trail([65, 0, 0.8], [70, 0, 0.8]),
      side([66, 3.4, -0.4], [69, 5.2, -1.6]),
      letter(70, 5.2, -1.7),
      chimney(78, 0, 2.6, 3.6),
      chimney(84.6, 0, 4.6, 4),
      yard(80, 91, 0, -2),
      trail(...arcs([[71.6, 0, 0.8], [77.6, 0, 2.6], [84.4, 0, 4.6]], 1.4)),
      // Over the river on the steam of a boat.
      { kind: 'draft', at: 100, long: 27, x: 0, wide: 12, y: -14, tall: 28, lift: 11, look: 'steam' },
      trail([87.8, 0, 6.2], [95, 0, 4.4], [100, 0, 3]),
      trail([105, 0, 4.4], [113, 0, 8.8], [123, 0, 13]),
      letter(114, 3.4, 8),
      trail([131, 0, 11.4], [145, 0, 6], [158, 0, 0.8]),
      along(156, 186, 0, 0.6),
      trail([163, 0, 0.6], [183, 0, 0.6]),
      { kind: 'danger', at: 173, x: 0, y: 1.2, look: 'beam', shape: 'ball', size: 1.5, move: { s: 6, x: 3, period: 5 } },
      loose([189.8, 0, 0.6], [194.6, -1.2, 0.8]),
      trail(...arcs([[185, 0, 0.6], [189.8, 0, 0.6], [194.6, -1.2, 0.8], [199.4, 0.2, 0.8], [204.4, 0, 1.4]], 1.2)),
      ivy(186, 0, 0.55, -4, 2.8, 1),
      yard(186, 202, 0, -4),
      chimney(199.2, 0.2, 0.8),
      across(202, 222, 0, 0),
      trail(crest(202, 222, 0, 0), [220.6, 0, 0.8]),
      letter(212, -4.4, 6),
      trail(...arcs([[221, 0, 0.6], [228, 0, 0]], 1)),
      trail([230, 0, 0], [237, 0, 0]),
    ),
    stop('professor', 'vyr', [{ mechanic: 'hunt', skills: ['grammar.verb', 'grammar.kinds'] }, { mechanic: 'lock', skills: ['written.divide', 'parts.of'] }], { say: 'roofs.owl', how: 'roofs.exams', country: [[0, STREET + 4]], deck: 'terrace' }),
    // The bell that lets down the bridge, the dovecote, and three chimneys in a row.
    part(
      'doves',
      240,
      { width: 12, turn: 24, country: [[0, STREET + 4]], deck: 'terrace', gaps: streets(12, 218, STREET + 4), say: 'roofs.bell', lines: [{ at: 52, line: 'roofs.doves' }, { at: 128, line: 'roofs.three' }], cues: [{ at: 60, cue: 'doves' }] },
      cones(6, 2),
      trail([3, 0, 0], [6, 2, 0], [10, 0, 0]),
      { kind: 'switch', at: 24, x: 6.4, y: 5.4, signal: 'bridge', look: 'gong' },
      block(24.4, 0, -7, 23, 5, 'bridge', { tall: 0.8, call: { signal: 'bridge', y: 7.2, time: 1.8 } }),
      trail([13, 0, 0.2], [35, 0, 0.2]),
      awnings(13, 36, 0, -9, 13),
      along(37, 58, 0, 0.6),
      trail([38, 0, 0.6], [55, 0, 0.6]),
      // The dovecote: up its round wall and over its roof.
      trunk(62, 0, 2.4, 11, 'dovecote', STREET + 4),
      trail([58.6, 0, 0.6]),
      climb(62, 0, 2.4, 0.6, 11),
      trail([62, 0, 11]),
      letter(63, 1, 11),
      rope([64.4, 0, 11], [92.6, -3.8, 8.6], 'washing', 1.3),
      trail([65, 0, 11], [78, -2, 8.6], [91, -3.7, 8.6]),
      awnings(66, 92, 0, -6, 15),
      along(92, 124, -3, 8.6),
      trail([93.4, -3.4, 8.6]),
      cat(100, -3, 8.6),
      // Below the eaves, where nobody looks: a balcony, and a pipe back up.
      deck(111.4, -10, 3.2, 8, 3, 'ledge'),
      side([107.6, -5, 7.8], [109, -8.4, 6.1], [110.4, -10, 3.2]),
      stamp(112.4, -10.2, 3.2),
      trunk(115.4, -10, 0.42, 7.4, 'pipe', 3.2),
      side([114.3, -10, 3.6], [114.3, -10, 6.6], [116.4, -7, 7]),
      trail([109, -3, 8.6], [122, -3, 8.6]),
      side([117.6, 0.6, 7], [119.4, 2.6, 6]),
      letter(120.4, 2.6, 5.9),
      // They puff one after the other, like an organ.
      along(126, 208, 0, -3, 5.4),
      // Whoever has come down too early climbs up here and glides across.
      chimney(204, 0, 2.8, 3.6),
      smoke(130, 142, -2, -4, 14, 9, { period: 4.8, on: 3 }),
      smoke(151, 163, 2, -4, 16, 9, { period: 4.8, on: 3, phase: 0.62 }),
      smoke(172, 184, -1, -4, 18, 9, { period: 4.8, on: 3, phase: 0.24 }),
      trail([124.6, -2.8, 10.6], [129, -2.4, 10]),
      trail([133, -2, 11], [138, -1.8, 12.6], [142, -1.4, 13]),
      trail([147, 0, 11.6], [151, 1.2, 10.4]),
      trail([155, 1.8, 12], [160, 2, 14.4], [163, 2, 15]),
      trail([168, 0.6, 13.6], [172, -0.4, 12.2]),
      trail([176, -0.8, 13.6], [181, -0.8, 16.4], [184, -0.6, 17]),
      letter(182.6, 0.8, 16.2),
      trail([190, -0.4, 15.6], [204, 0, 10.6], [218, 0, 5.6], [230, 0, 1.4]),
      trail([232, 0, 0], [237, 0, 0]),
    ),
    stop('belfry', 'echo', { mechanic: 'pick', skills: ['units.time', 'data.chart'] }, { say: 'roofs.echo', country: [[0, STREET + 4]], deck: 'terrace' }),
    // The race. Who dares takes the washing line, everybody else the roofs below it.
    part(
      'race',
      196,
      { width: 12, turn: -22, country: [[0, STREET + 4]], deck: 'terrace', gaps: streets(12, 186, STREET + 4), race: { stretches: 3, pace: 0.86 }, lines: [{ at: 46, line: 'roofs.race' }], tip: 'express' },
      trail([3, 0, 0], [10.6, 0, 0]),
      along(14.6, 48, 0, 0.6),
      trail(...arcs([[10.6, 0, 0], [16.6, 0, 0.6]], 1.2)),
      trail([19, 0, 0.6], [45, 0, 0.6]),
      cock(33, 0, 0.6, 0.24),
      yard(48, 87, 0, -4),
      ivy(48, 0, 0.55, -4, 2.8, 1),
      ivy(53, 1.6, 0.8, -4),
      across(53, 70, 2, 0.8),
      trail(...arcs([[46.6, 0.4, 0.6], [55, 1.6, 2]], 1.2)),
      trail(crest(53, 70, 2, 0.8), [68.8, 2, 1.6]),
      quilt(75, 1.4, 0.4, 11, 7),
      chimney(82.4, 0.6, 5.4, 3),
      trail([71, 1.8, 1.2]),
      toss([75, 1.4, 0.4], [87.4, 0, 7], 11),
      along(86, 112, 0, 7),
      trail([88, 0, 7], [111, 0, 7]),
      rope([112, 0, 7], [146, -3, 1.4], 'washing', 1.2),
      trail([112.4, 0, 7], [129, -1.5, 3], [145, -2.9, 1.4]),
      along(146, 182, -2, 1.4),
      trail([147.6, -2.6, 1.4], [180, -2, 1.4]),
      chimney(164, 1.6, 4, 3),
      letter(164, 1.6, 4),
      awnings(112, 146, -1, -8, 13),
      trail(...arcs([[180.6, -1.8, 1.4], [188, -0.6, 0]], 1)),
      trail([190, -0.4, 0], [194, 0, 0]),
    ),
    part(
      'nave',
      176,
      { width: 12, turn: 14, country: [[0, STREET + 4]], land: [[0, 0], [166, 0], [170, NAVE]], deck: 'stone', gaps: streets(9, 170, STREET + 4), say: 'roofs.church' },
      trail([2, 0, 0], [7.6, 0, 0]),
      // Up the buttresses onto the roof of the church.
      yard(9, 45, 0, -4),
      block(15, 1.4, 2, 7, 6, 'buttress', { rough: true, tall: 14 }),
      block(23, -1.6, 4.6, 6, 5, 'buttress', { rough: true, tall: 14 }),
      block(31, 1.6, 7.2, 6, 5, 'buttress', { rough: true, tall: 14 }),
      block(39, -1, 9.8, 6, 5, 'buttress', { rough: true, tall: 14 }),
      trail(...arcs([[7.4, 0.4, 0], [14.6, 1.4, 2], [22.6, -1.4, 4.6], [30.6, 1.4, 7.2], [38.6, -0.8, 9.8], [47, 0, NAVE]], 1.3)),
      block(108, 0, NAVE, 126, RIDGE, 'nave', { tall: 16 }),
      block(108, -4.65, NAVE - 1.8, 126, 6.6, 'part', { tall: 14, lean: { x: STEEP } }),
      block(108, 4.65, NAVE - 1.8, 126, 6.6, 'part', { tall: 14, lean: { x: -STEEP } }),
      trail([50, 0, NAVE], [66, 0, NAVE]),
      block(72, 0, NAVE + 1.4, 2.4, 3, 'pinnacle', { tall: 2 }),
      block(94, 0, NAVE + 1.4, 2.4, 3, 'pinnacle', { tall: 2 }),
      trail(...arcs([[68.4, 0, NAVE], [72, 0, NAVE + 1.4], [76.4, 0, NAVE]], 1.2)),
      trail([79, 0, NAVE], [88, 0, NAVE]),
      trail(...arcs([[90.4, 0, NAVE], [94, 0, NAVE + 1.4], [98.4, 0, NAVE]], 1.2)),
      trail([101, 0, NAVE], [113, 0, NAVE]),
      side([104, 3.4, NAVE - 1.2], [108, 6, NAVE - 2.8]),
      letter(109, 6, NAVE - 2.8),
      cock(122, 0, NAVE, 0.2),
      trail([115, 0, NAVE], [168, 0, NAVE]),
      { kind: 'danger', at: 150, x: 5.4, y: NAVE - 0.6, look: 'bats', shape: 'ball', size: 0.9, run: { x: -13, y: 2.4, speed: 7, every: 2.8 } },
      trail([171.6, 0, NAVE], [174, 0, NAVE]),
    ),
    part(
      'spire',
      132,
      { width: 12, turn: 0, country: [[0, STREET + 4 - NAVE]], land: [[0, 0], [100, 0], [104, GALLERY - NAVE]], deck: 'stone', gaps: streets(9, 104, STREET + 4 - NAVE), say: 'roofs.tower', lines: [{ at: 60, line: 'roofs.top' }] },
      trail([2, 0, 0], [7.6, 0, 0]),
      // The tower: up the ivy, around by the hands of the clock, and through the belfry.
      block(18, 0, 9, 8, 14, 'ivywall', { rough: true, tall: 22 }),
      trail([12.6, 0, 0.6]),
      trail([13.4, 0, 0.8], [13.4, 0, 8]),
      trail([16, 0, 9], [20, 0, 9]),
      letter(18, 5.4, 9),
      compass(31, 0, 9.6, 5.6, 9),
      awnings(22, 40, 0, 1, 10.4),
      block(45, 0, 10, 9, 10, 'ledge', { tall: 1 }),
      trail([42.4, 0, 10], [46, 0, 10]),
      quilt(54, 0, 9, 9, 7),
      trail([49.6, 0, 10]),
      toss([54, 0, 9], [64.4, 0, 16], 9),
      block(70, 0, 16, 14, 11, 'belfry', { tall: 1 }),
      trail([64.4, 0, 16], [76, 0, 16]),
      { kind: 'danger', at: 70, x: 0, y: 17.6, look: 'clapper', shape: 'ball', size: 1.3, move: { x: 5.4, period: 3.4 } },
      block(83, 0, 24, 5, 9, 'ivywall', { rough: true, tall: 10 }),
      trail([79.4, 0, 16.4], [79.7, 0, 17], [79.7, 0, 23]),
      trail([83, 0, 24]),
      letter(83.6, 3.4, 24),
      trail(...arcs([[85, 0, 24], [94.6, 0, GALLERY - NAVE]], 1.4)),
      block(97, 0, GALLERY - NAVE, 9, 12, 'step', { tall: 2 }),
      trail([96, 0, GALLERY - NAVE], [128, 0, GALLERY - NAVE]),
    ),
    stop('gallery', 'zrzka', { mechanic: 'gates', skills: ['grammar.sentence'], or: ['pick'] }, { say: 'roofs.zrzka', country: [[0, STREET + 4 - GALLERY]], deck: 'stone' }),
    // Home, over all the lights.
    part(
      'home',
      176,
      { width: 14, turn: -24, country: [[0, STREET + 4 - GALLERY]], land: [[0, 0], [146, 0], [150, 2 - GALLERY]], deck: 'terrace', gaps: streets(12, 150, STREET + 4 - GALLERY), say: 'roofs.flight', lines: [{ at: 156, line: 'roofs.end' }] },
      trail([3, 0, 0], [10.6, 0, 0]),
      glide([11.4, 0, 0], [70, 3, -20.6], 5),
      awnings(42, 58, 2, -29, 11),
      along(58, 96, 2, -20.8, 5.4),
      smoke(100, 113, 0, -28, -8, 9),
      trail([72, 2.6, -20.8], [94, 1.6, -20.8]),
      trail([98, 1, -18.6], [103, 0.4, -16], [108, 0, -12.4], [113, 0, -9.6]),
      letter(108, 3, -12.4),
      trail([120, 0, -11.6], [136, 0, -17.4], [152, 0, -23], [160, 0, 2.4 - GALLERY]),
      trail([163, 0, 2 - GALLERY], [172, 0, 2 - GALLERY]),
    ),
  ],
  secrets: [
    {
      theme: 'attic',
      stretches: [
        part('attic', 76, { width: 6.4, turn: 24, say: 'roofs.sheets' }, rope([9, -4.4, 5], [32, -4.5, 4.8], 'sheets', 0.4), rope([22, 4.4, 5], [48, 4.4, 4.8], 'sheets', 0.4), rope([42, -4.4, 5], [68, -4.4, 4.8], 'sheets', 0.4), trail([3, 0, 0], [18, 0, 0]), block(24, 0.6, 1.4, 3.6, 4, 'coffer', { tall: 1.5 }), block(30, -0.6, 2.8, 3.6, 4, 'coffer', { tall: 2.9 }), trail(...arcs([[20.4, 0, 0], [24, 0.6, 1.4], [30, -0.6, 2.8], [38, 0, 0]], 1.3)), letter(30, -0.6, 2.8), trail([40, 0, 0], [72, 0, 0])),
        stop('attic', 'kanka', { mechanic: 'lock', skills: ['written.divide'], gold: true }, { width: 8, say: 'roofs.boo' }),
      ],
    },
  ],
};
