import type { LevelDef, Motion, Spawn } from '../types';
import { action, adrift, bars, bugs, crossing, door, gem, helix, hole, hoops, jaws, type Place, rain, rings, rush, sinking, slalom, task, trail, walls } from './kit';
import { LIBRARY_SECRETS, LIBRARY_TASKS } from './kit-library';

const TASKS = LIBRARY_TASKS.books;

/** A ladder on its rails. It reaches from far below to far above and rolls to and fro on one side of the way. */
const ladder = (at: number, x: number, far: number, phase: number, period = 5): Spawn => ({ kind: 'post', at, x, radius: 1.8, look: 'ladder', move: { x: far, period, phase } });

/** A row of thick volumes that slides out of both walls at once and back again: there is a gap in the middle that opens and closes. */
function press(at: number, phase: number, period = 4.6): Spawn[] {
  return [-1, 1].flatMap((side) => [5.9, 9.7].map((x): Spawn => ({ kind: 'post', at, x: side * x, radius: 1.95, look: 'folio', move: { x: side * 2.5, period, phase } })));
}

/** A long drawer that shoots out of one wall and back. It is as many balls long as it has to be to reach the wall. */
function drawer(at: number, side: 1 | -1, y: number, phase: number, reach = 0): Spawn[] {
  const move: Motion = { x: side * 4.4, period: 4.4, phase };
  return [0, 3, 6, 9].map((d): Spawn => ({ kind: 'ball', at, x: side * (reach + 4.6 + d), y, radius: 1.9, look: d === 0 ? 'drawer' : 'drawer_box', move }));
}

/** A globe on a stand of brass. */
const globe = (at: number, x: number, y = 0.2, radius = 2.7): Spawn[] => [
  { kind: 'ball', at, x, y, radius, look: 'globe' },
  { kind: 'post', at, x, radius: 0.7, top: y - radius + 0.3, look: 'stand' },
];

/** Brass arms with planets that turn around a sun. */
const orrery = (at: number, o: { x?: number; y?: number; arms?: number; long?: number; speed?: number; phase?: number } = {}): Spawn => ({
  kind: 'rotor',
  at,
  x: o.x ?? 0,
  y: o.y ?? 0,
  arms: o.arms ?? 2,
  long: o.long ?? 7,
  radius: 0.8,
  speed: o.speed ?? 0.12,
  look: 'orrery',
  phase: o.phase ?? 0,
});

/** A pair of spectacles, large enough to fly through one of its glasses. */
const glasses = (at: number, y = 0): Spawn[] => hoops([[at, -4.3, y], [at, 4.3, y]], { look: 'glasses', radius: 3.5, thick: 0.55, dust: false });

/** A lamp on a long rod that swings by itself. */
const lamp = (at: number, x = 0, bottom = -2): Spawn => ({ kind: 'post', at, x, radius: 1.8, bottom, look: 'pendulum' });

/** A chandelier that somebody has pushed. */
const chandelier = (at: number, x = 0, y = 0.4, far = 4.6, phase = 0, period = 4.6): Spawn => ({ kind: 'ball', at, x, y, radius: 2.3, look: 'chandelier', move: { x: far, period, phase } });

/** Every other place on the other side: where the stardust goes around things that come from the right and the left in turn. */
const aside = (at: number, count: number, gap: number, x: number, y = 0, first = 1): Place[] => Array.from({ length: count }, (_, i): Place => [at + i * gap, first * (i % 2 ? -x : x), y]);

/** Flight 1 of the library: through the open window into a canyon of bookshelves, where books nest like birds. */
export const BOOKS: LevelDef = {
  id: 'books',
  chapter: 'library',
  name: { cs: 'Regálový kaňon', en: 'Bookshelf Canyon' },
  motto: { cs: 'Knihy tu hnízdí jako ptáci.', en: 'Here books nest like birds.' },
  music: 'library',
  par: 18000,
  swift: 999,
  ambience: 'amb_library',
  skills: ['spell.first', 'words.family', 'read.facts', 'read.whole', 'words.meaning'],
  start: { x: 0, y: 58, z: 0 },
  sections: [
    // Over the tops of the spruces to the one large window that is still lit, and in.
    action(
      'hill',
      430,
      { width: 11, height: 6, rise: 4, turn: 10, say: 'books.start', lines: [{ at: 205, line: 'books.window' }], cues: [{ at: 262, cue: 'casement' }] },
      rings([[48, 0, 0], [96, -4, 1], [144, 4, 0]]),
      bugs('vee', 72, 7, -2, 0.6, 2.2),
      bugs('circle', 120, 6, 0, 0.6, 2.2),
      slalom(196, 3, 40, { look: 'spruce', radius: 1.5, top: 2.2, x: 2.8, lane: 4, first: -1 }),
      trail([[150, 4, 0], [196, 4, 0]]),
      bugs('line', 216, 3, 0, 0.6, 2.4),
      bugs('snake', 246, 9, 0, 0.8, 4),
      trail([[276, 4, 0], [330, 0, 0]]),
      rings([[334, 0, 0], [384, 0, 0]]),
      bugs('circle', 359, 6, 0, 0, 2.1),
    ),
    action(
      'hall',
      130,
      { width: 11, height: 6.2, rise: 0 },
      trail([[2, 0, 0], [34, 0, 0]]),
      helix(36, 20, 3.6),
      bugs('vee', 66, 9, 0, 0.6, 2.2),
      bugs('circle', 104, 7, 0, 0.2, 2.3),
    ),
    task('hall', TASKS[0]),

    // The canyon. What flies about here are books.
    action(
      'canyon',
      740,
      { width: 10.6, height: 6.2, rise: 4, turn: -54, speed: 1.02, say: 'books.canyon', lines: [{ at: 118, line: 'books.birds' }, { at: 424, line: 'books.nest' }] },
      rings([[44, 0, 0]]),
      bugs('vee', 66, 7, 0, 0.6, 2.2),
      crossing(108, 4, 42, { look: 'flyer', radius: 1.9, y: [0, -1.4, 0.8, -0.6], wide: 17, time: 4.6, high: 1.8, ahead: 62 }),
      trail([[50, 0, 0], [84, 0, 0], ...aside(108, 4, 42, 3.8), [262, 0, 0]]),
      bugs('line', 129, 3, 0, 0, 2.4),
      bugs('circle', 171, 6, 0, 0.2, 2.1),
      bugs('line', 213, 3, 0, 0, 2.4),
      bugs('snake', 250, 10, 0, 0.6, 4.4),
      gem(278, -7.8, 4),
      // These have found their place in the air and hover there.
      adrift(312, [[-3, 0], [3, 0.4], [-2.8, -0.4], [3, 0]], 36, { look: 'flyer', radius: 2, move: { y: 2.2, period: 3.6 } }),
      trail([[262, 0, 0], ...aside(312, 4, 36, 4), [448, 0, 0]]),
      bugs('line', 330, 3, 0, 0, 2.2),
      bugs('line', 366, 3, 0, 0, 2.2),
      bugs('line', 402, 3, 0, 0, 2.2),
      rings([[446, 0, 0]]),
      bugs('vee', 462, 7, 0, 0.8, 2.2),
      // Little bridges from one gallery to the other.
      bars(500, 3, 44, { look: 'gangway', radius: 1.25, y: 1.7, lane: 3 }),
      trail([[452, 0, 0], [500, 0, -3]]),
      bugs('line', 522, 3, 0, 0, 2.4),
      bugs('line', 566, 3, 0, 0, 2.4),
      trail([[588, 0, -3], [616, 0, 0]]),
      rush(664, [[-3.6, 0.6], [3.4, -0.4], [-0.4, 0.2]], 22, { look: 'flyer', radius: 1.8, speed: 11 }),
      bugs('wave', 612, 9, 0, 0, 4),
      trail([[616, 0, 0], [640, 3, 0], [668, -3.6, 0], [700, 3.8, 0], [728, 0, 0]]),
      bugs('circle', 716, 6, 0, 0, 2.2),
    ),
    task('canyon', TASKS[1]),

    // Ladders roll along their rails, and the soldiers have found the ink.
    action(
      'ladders',
      730,
      { width: 10.4, height: 6.2, rise: -4, turn: 52, speed: 1.02, say: 'books.ladders', lines: [{ at: 330, line: 'books.captain' }] },
      bugs('circle', 48, 6, 0, 0.4, 2.2),
      [76, 118, 160, 202].map((at, i) => ladder(at, i % 2 ? -3.2 : 3.2, i % 2 ? -2.6 : 2.6, i * 0.3)),
      trail([[40, 0, 0], ...aside(76, 4, 42, 4.4, 0, -1), [232, 0, 0]]),
      bugs('line', 97, 3, 0, 0, 2.3),
      bugs('line', 139, 3, 0, 0, 2.3),
      bugs('line', 181, 3, 0, 0, 2.3),
      bugs('vee', 230, 7, 0, 0.6, 2.2),
      // Two that roll towards each other.
      [274, 318].flatMap((at, i) => [ladder(at, -5.6, 2.6, i * 0.5, 4.4), ladder(at, 5.6, -2.6, i * 0.5, 4.4)]),
      trail([[232, 0, 0], [340, 0, 0]]),
      bugs('line', 296, 3, 0, 0, 1.9),
      bugs('line', 366, 3, 0, 1.2, 4.2, { gun: true }),
      bugs('line', 392, 4, 0, -0.4, 2.6, { armored: true }),
      trail([[340, 0, 0], [366, 0, -2], [396, 0, 2.6], [424, 0, 0]]),
      gem(430, 8, -3.8, true),
      // Towers of books that nobody has put back for a hundred years.
      slalom(456, 4, 40, { look: 'pile', radius: 2.2, top: 3.2, x: 3, lane: 4.6, move: { x: 0.8, period: 4 } }),
      bugs('line', 476, 3, 0, 0.4, 2.2),
      bugs('circle', 516, 6, 0, 0.4, 2),
      bugs('line', 556, 3, 0, 0.4, 2.2),
      door(612, 7.2, 2.6),
      trail([[424, 0, 0], [456, -4.6, 0]]),
      trail([[576, 4.6, 0], [606, 0, 0]]),
      bugs('line', 634, 3, 0, 1.4, 4.4, { gun: true }),
      bugs('snake', 606, 10, 0, 0.4, 4),
      ladder(664, 0, 5.2, 0.1, 5.2),
      trail([[606, 0, 0], [640, 2, 0], [664, 0, 0], [716, 0, 0]]),
      bugs('vee', 694, 7, 0, 0.6, 2.2),
    ),
    task('ladders', TASKS[2]),

    // Here the shelves push.
    action(
      'folios',
      400,
      { width: 9.8, height: 5.9, rise: 0, turn: -26, speed: 1.02, say: 'books.push' },
      bugs('vee', 44, 7, 0, 0.6, 2.2),
      [84, 128, 172].flatMap((at, i) => press(at, i * 0.36)),
      trail([[38, 0, 0], [200, 0, 0]]),
      bugs('line', 106, 3, 0, 0, 1.8),
      bugs('line', 150, 3, 0, 0, 1.8),
      bugs('circle', 206, 6, 0, 0.4, 2.2),
      jaws(246, 3, 42, { below: 'folio', above: 'folio', xs: [-7.4, -3.7, 0, 3.7, 7.4], radius: 1.95, open: 3.4, bite: 2.1, period: 3.8, wave: 0.34 }),
      trail([[200, 0, 0], [356, 0, 0]]),
      bugs('line', 267, 3, 0, 0, 2.2),
      bugs('line', 309, 3, 0, 0, 2.2),
      bugs('snake', 344, 8, 0, 0.4, 3.8),
    ),
    // Hundreds of drawers.
    action(
      'drawers',
      420,
      { width: 9.8, height: 5.9, rise: 0, turn: -26, speed: 1.02, say: 'books.drawers' },
      rings([[20, 0, 0]]),
      [58, 96, 134, 172].flatMap((at, i) => [...drawer(at, i % 2 ? 1 : -1, 2.6, i * 0.25), ...drawer(at, i % 2 ? -1 : 1, -2.6, i * 0.25 + 0.5)]),
      trail([[26, 0, 0], ...[58, 96, 134, 172].map((at, i): Place => [at, i % 2 ? -3.4 : 3.4, 2.4]), [204, 0, 0]]),
      bugs('line', 77, 3, 0, 0.4, 2.2),
      bugs('line', 115, 3, 0, 0.4, 2.2),
      bugs('line', 153, 3, 0, 0.4, 2.2),
      bugs('vee', 200, 7, 0, 0.6, 2.2),
      walls(244, 46, 'cabinet', [[hole(-3.6, 0.6, 2.7, 2.3), hole(4.8, -1.4, 2.4, 2)], [hole(3.6, -0.4, 2.7, 2.3), hole(-5, 1.8, 2.3, 2)]]),
      walls(336, 0, 'cabinet', [hole(0, 0, 2.9, 2.4)], { move: { x: 3.2, period: 5.4 } }),
      trail([[204, 0, 0], [232, -3.6, 0.6]]),
      trail([[300, 3.6, -0.4], [326, 0, 0], [350, 0, 0]]),
      bugs('line', 267, 3, 0, 0.2, 2.2),
      bugs('circle', 313, 6, 1.4, 0, 2),
      bugs('snake', 362, 9, 0, 0.4, 3.8),
    ),
    // The page has a desk to itself.
    task('desk', [TASKS[3], TASKS[4]], { say: 'books.page' }),

    // The map room: worlds on stands, worlds on rails, and maps that one can fly through.
    action(
      'maps',
      730,
      { width: 10.4, height: 6, rise: 4, turn: 50, speed: 1.03, say: 'books.globes', lines: [{ at: 372, line: 'books.maps' }] },
      bugs('circle', 46, 6, 0, 0.4, 2.2),
      [78, 118, 158].flatMap((at, i) => globe(at, i % 2 ? -3 : 3)),
      trail([[38, 0, 0], ...aside(78, 3, 40, 4.6, 0, -1), [186, 0, 0]]),
      bugs('line', 98, 3, 0, 0.4, 2.2),
      bugs('line', 138, 3, 0, 0.4, 2.2),
      bugs('vee', 184, 7, 0, 0.6, 2.2),
      crossing(222, 3, 42, { look: 'globe', radius: 2.6, y: -2.6, wide: 17, time: 4.4, ahead: 62 }),
      trail([[186, 0, 0], [222, 0, 2.8], [306, 0, 2.8], [330, 0, 0]]),
      bugs('line', 243, 3, 0, 1.6, 2.4),
      bugs('line', 285, 3, 0, 1.6, 2.4),
      orrery(346, { long: 7.4, speed: 0.11 }),
      gem(366, 7.8, 4.2),
      bugs('snake', 356, 7, 0, 0.6, 3.8),
      trail([[330, 0, 0], [340, 4.4, 1], [354, 4.4, 1], [388, 0, 0]]),
      walls(410, 46, 'map', [[hole(-3.4, 0.4, 2.8, 2.4, true), hole(4.8, -1.6, 2.3, 2, true)], [hole(3.4, -0.4, 2.8, 2.4, true), hole(-4.8, 1.6, 2.3, 2, true)], [hole(-1, 0.8, 2.8, 2.4, true)]]),
      bugs('line', 433, 3, 0, 0.2, 2.2),
      bugs('line', 479, 3, 1, 0.2, 2.2),
      trail([[388, 0, 0], [402, -3.4, 0.4]]),
      trail([[508, -1, 0.8], [536, 0, 0]]),
      bugs('vee', 528, 7, 0, 0.6, 2.2),
      orrery(566, { arms: 3, long: 6.8, speed: -0.1, phase: 0.2 }),
      orrery(610, { arms: 3, long: 6.8, speed: 0.1, phase: 0.5 }),
      bugs('line', 588, 3, 0, 0, 2.2, { armored: true }),
      glasses(662),
      trail([[536, 0, 0], [624, 0, 0], [654, -4.3, 0], [670, -4.3, 0], [700, 0, 0]]),
      bugs('circle', 636, 6, 0, 0.2, 2.1),
      bugs('snake', 676, 8, 0, 0.4, 3.8),
    ),
    task('maps', TASKS[5]),

    // The reading room. Everything is slower, and nobody speaks aloud.
    action(
      'reading',
      640,
      { width: 11.6, height: 6.6, rise: 0, turn: -38, speed: 0.94, say: 'books.quiet', lines: [{ at: 316, line: 'books.hush' }] },
      helix(38, 16, 3.6),
      [96, 142, 188].map((at, i) => chandelier(at, 0, 0.4, 4.8, i * 0.4)),
      trail([[84, 0, -1.6], [96, 0, -4], [188, 0, -4], [220, 0, 0]]),
      bugs('line', 119, 3, 0, -1.8, 2.4),
      bugs('line', 165, 3, 0, -1.8, 2.4),
      bugs('snake', 210, 9, 0, 0.6, 4.2),
      hoops([[262, -2.6, 0.6], [308, 2.6, -0.4], [354, -1.4, 0.6]], { look: 'lens', radius: 3.7, thick: 0.6 }),
      trail([[220, 0, 0], [262, -2.6, 0.6]]),
      bugs('circle', 285, 6, 0, 0.2, 2),
      bugs('circle', 331, 6, 0.6, 0.2, 2),
      { kind: 'dust', pattern: 'ring', at: 380, count: 14, amp: 3.8 },
      { kind: 'dust', pattern: 'ring', at: 396, count: 14, amp: 3.8 },
      gem(398, 0, 5.4),
      [434, 478].flatMap((at, i) => [chandelier(at, -5.6, 0, 2.6, i * 0.4, 4), chandelier(at, 5.6, 0, -2.6, i * 0.4, 4)]),
      trail([[354, -1.4, 0.6], [410, 0, 0], [500, 0, 0]]),
      bugs('line', 456, 3, 0, 0, 1.9),
      [528, 570].map((at, i) => lamp(at, i ? 1.4 : -1.4)),
      trail([[500, 0, 0], [528, 0, -4], [570, 0, -4], [600, 0, 0]]),
      bugs('line', 549, 3, 0, -2, 2.4),
      bugs('vee', 604, 7, 0, 0.6, 2.2),
    ),
    task('reading', TASKS[6], { say: 'books.whole' }),

    // One bookcase falls against the next.
    action(
      'fall',
      640,
      {
        width: 11,
        height: 6.2,
        rise: 0,
        turn: 14,
        speed: 1.14,
        say: 'books.avalanche',
        lines: [{ at: 500, line: 'books.avalanche2' }],
        cues: [{ at: 4, cue: 'topple' }],
        chase: { look: 'avalanche', gap: 24, pace: 1.02 },
      },
      rings([[52, 0, 0]]),
      rain(96, [2.6, -2.6, 0], 42, { look: 'tome', radius: 1.8, top: 2.2, lane: 4.4 }),
      bugs('vee', 74, 7, 0, 0.6, 2.2),
      bugs('line', 117, 3, 0, 0.6, 2.4),
      bugs('line', 159, 3, 1, 0.6, 2.4),
      trail([[58, 0, 0], [84, -1.8, 0]]),
      bars(224, 3, 42, { look: 'plank', radius: 1.2, y: 1.7, lane: 3, first: -1 }),
      trail([[180, 4.4, 0], [224, 0, 3]]),
      bugs('line', 245, 3, 0, 0, 2.4),
      bugs('line', 287, 3, 0, 0, 2.4),
      sinking(356, [-3, 3, -0.4, -3.4], 34, { look: 'tumbler', radius: 2, time: 4, ahead: 62, lane: 4.2 }),
      trail([[308, 0, 3], [336, 1.6, 0]]),
      bugs('circle', 373, 6, 0, 0, 2.1),
      bugs('line', 407, 3, 0, 0, 2.3),
      rings([[488, 0, 0]]),
      walls(524, 0, 'case', [[hole(-3.6, 0.4, 2.7, 2.4), hole(4.6, -1.4, 2.5, 2.2)]]),
      trail([[458, 1.5, 0], [482, 0, 0]]),
      trail([[492, 0, 0], [516, -3.6, 0.4], [532, -3.6, 0.4], [560, 0, 0]]),
      rain(578, [2.8, -2.8], 34, { look: 'tome', radius: 1.8, top: 2.4, lane: 4.6 }),
      bugs('snake', 540, 8, 0, 0.6, 4),
      bugs('line', 595, 3, 0, 0.6, 2.3),
    ),
    // Around the corner the bookcases are screwed to the wall.
    action(
      'corner',
      190,
      { width: 10.6, height: 6.2, rise: 0, turn: 58, speed: 1.1, cues: [{ at: 26, cue: 'crash' }] },
      rings([[34, 0, 0], [84, 0, 0], [134, 0, 0]]),
      bugs('vee', 58, 7, 0, 0.6, 2.2),
      bugs('circle', 109, 7, 0, 0.2, 2.2),
      helix(142, 13, 3.4),
    ),
    task('corner', TASKS[7]),

    // Out of the canyon and up, round and round, under the painted stars.
    action(
      'dome',
      690,
      { width: 11.2, height: 6.4, rise: 96, turn: -168, speed: 1.04, say: 'books.dome' },
      rings([[46, 0, 0]]),
      bugs('vee', 68, 9, 0, 0.6, 2.2),
      crossing(116, 4, 40, { look: 'flyer', radius: 1.9, y: [-1, 1, 0, -0.6], wide: 18, time: 4.4, high: 2, ahead: 62 }),
      trail([[52, 0, 0], [92, 0, 0], ...aside(116, 4, 40, 3.9), [262, 0, 0]]),
      bugs('line', 136, 3, 0, 0, 2.3),
      bugs('line', 176, 3, 0, 0, 2.3),
      bugs('circle', 216, 6, 0, 0, 2.1),
      hoops([[292, 0, 0], [338, 0, 0], [384, 0, 0]], { look: 'armilla', radius: 4, thick: 0.6, move: { x: 3, y: 0.8, period: 5 } }),
      trail([[262, 0, 0], [400, 0, 0]]),
      bugs('snake', 250, 8, 0, 0.6, 4),
      bugs('circle', 315, 6, 0, 0, 2),
      bugs('circle', 361, 6, 0, 0, 2),
      bugs('vee', 414, 7, 0, 0.8, 2.2),
      adrift(452, [[-3.2, 0], [3.2, 0.6], [-3.2, -0.4]], 40, { look: 'planet', radius: 2.4, move: { x: 1.6, y: 1.6, period: 4.4 }, wave: 0.3 }),
      trail([[400, 0, 0], ...aside(452, 3, 40, 4.8), [562, 0, 0]]),
      bugs('line', 472, 3, 0, 0, 2.2),
      bugs('line', 512, 3, 0, 0, 2.2, { armored: true }),
      orrery(590, { arms: 3, long: 7, speed: 0.1 }),
      bugs('wave', 552, 8, 0, 0, 4),
      trail([[562, 0, 0], [608, 0, 0]]),
      helix(626, 16, 3.6),
      bugs('circle', 648, 7, 0, 0, 2.3),
    ),
    task('dome', TASKS[8], { say: 'books.words', turn: -6 }),

    // The little round window, and the night. Something runs down the hill.
    action(
      'night',
      440,
      { width: 12.5, height: 7, rise: -14, turn: 14, say: 'books.out', lines: [{ at: 236, line: 'books.end' }], cues: [{ at: 120, cue: 'ink' }] },
      rings([[40, 0, 0], [92, 0, 0], [138, -4.4, 1.4], [184, 4.4, -0.4]]),
      bugs('vee', 66, 9, 0, 0.6, 2.2),
      bugs('circle', 115, 7, -2, 0.6, 2.3),
      helix(192, 38, 4.8),
      bugs('snake', 214, 13, 0, 0.4, 5),
      { kind: 'dust', pattern: 'ring', at: 330, count: 16, amp: 4.6 },
      { kind: 'dust', pattern: 'ring', at: 352, count: 16, amp: 4.6 },
      { kind: 'dust', pattern: 'ring', at: 374, count: 16, amp: 4.6 },
    ),
  ],
  secrets: [
    {
      theme: 'cellar',
      sections: [
        action(
          'secret',
          320,
          { width: 6.6, height: 4.8, turn: 58, say: 'books.secret' },
          helix(36, 22, 2.7),
          bugs('snake', 58, 8, 0, 0, 3),
          hoops([[128, 0, 0], [164, -1.8, 0.5], [200, 1.8, -0.4]], { look: 'lens', radius: 3.3, thick: 0.55 }),
          rings([[256, 0, 0], [292, 0, 0]]),
        ),
        task('secret', LIBRARY_SECRETS.books, { width: 8, height: 5 }),
        action(
          'secret',
          190,
          { width: 6.6, height: 4.8, turn: -48 },
          [40, 60, 80].map((at): Spawn => ({ kind: 'dust', pattern: 'ring', at, count: 14, amp: 3 })),
          helix(92, 26, 2.4),
        ),
      ],
    },
  ],
};
