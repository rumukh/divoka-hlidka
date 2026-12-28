import type { LevelDef, Motion, Spawn } from '../types';
import { action, adrift, bars, bugs, crossing, door, gem, helix, hole, hoops, jaws, type Place, rain, rings, rush, sinking, slalom, task, trail, walls } from './kit';
import { LIBRARY_SECRETS, LIBRARY_TASKS } from './kit-library';

const TASKS = LIBRARY_TASKS.books;

/** A ladder on its rails. It reaches from far below to far above and rolls to and fro on one side of the way. */
const ladder = (at: number, x: number, far: number, phase: number, period = 5): Spawn => ({ kind: 'post', at, x, radius: 1.8, look: 'ladder', move: { x: far, period, phase } });

/** A row of thick volumes that slides out of both walls at once and back again: there is a gap in the middle that opens and closes. Each is as many posts long as it takes to the wall. */
function press(at: number, phase: number, period = 4.6): Spawn[] {
  return [-1, 1].flatMap((side) => [5.9, 9.7, 13.5, 17.3].map((x): Spawn => ({ kind: 'post', at, x: side * x, radius: 1.95, look: 'folio', move: { x: side * 2.5, period, phase } })));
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
const lamp = (at: number, x = 0, bottom = -2): Spawn => ({ kind: 'post', at, x, radius: 1.6, bottom, look: 'pendulum' });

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
  par: 26750,
  swift: 241,
  ambience: 'amb_library',
  skills: ['spell.first', 'words.family', 'read.facts', 'read.whole', 'words.meaning'],
  start: { x: 0, y: 58, z: 0 },
  sections: [
    // Over the tops of the spruces to the one large window that is still lit, and in.
    action(
      'hill',
      430,
      { width: 11, height: 6, rise: 4, turn: 10, say: 'books.start', lines: [{ at: 226, line: 'books.window' }], cues: [{ at: 188, cue: 'casement' }] },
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
      crossing(108, 4, 45, { look: 'flyer', radius: 1.9, y: [0, -1.4, 0.8, -0.6], wide: 17, time: 4.6, high: 1.8, ahead: 62 }),
      trail([[50, 0, 0], [84, 0, 0], ...aside(108, 4, 45, 3.6), [268, 0, 0]]),
      bugs('line', 130, 3, 0, 0, 2.2),
      bugs('circle', 175, 6, 0, 0.2, 1.9),
      bugs('line', 220, 3, 0, 0, 2.2),
      bugs('snake', 256, 9, 0, 0.6, 3.6),
      // These have found their place in the air and hover there.
      adrift(316, [[3, 0], [-3, 0.4], [2.8, -0.4], [-3, 0]], 38, { look: 'flyer', radius: 1.9, move: { y: 2.2, period: 3.6 } }),
      trail([[268, 0, 0], ...aside(316, 4, 38, 4, 0, -1), [452, 0, 0]]),
      bugs('line', 335, 3, 0, 0, 2),
      bugs('line', 373, 3, 0, 0, 2),
      bugs('line', 411, 3, 0, 0, 2),
      rings([[452, 0, 0]]),
      gem(470, -7.6, 4),
      bugs('vee', 474, 7, 0, -0.8, 2),
      // Little bridges from one gallery to the other.
      bars(512, 3, 50, { look: 'gangway', radius: 1.15, y: 2, lane: 2.7 }),
      trail([[458, 0, 0], [512, 0, -2.7]]),
      bugs('line', 537, 3, 0, 0, 2.2),
      bugs('line', 587, 3, 0, 0, 2.2),
      trail([[612, 0, -2.7], [632, 0, 0]]),
      rush(672, [[-3.8, 0.6], [3.6, -0.4], [-3.4, 0.2]], 28, { look: 'flyer', radius: 1.8, speed: 11 }),
      bugs('wave', 622, 8, 0, 0, 3.4),
      trail([[632, 0, 0], [646, 3, 0], [674, -3.4, 0], [702, 3.4, 0], [730, 0, 0]]),
      bugs('circle', 716, 6, 0, 0, 2),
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
      slalom(462, 4, 44, { look: 'pile', radius: 2.1, top: 3.2, x: 3.7, lane: 3.8, move: { x: 0.6, period: 4 } }),
      bugs('line', 484, 3, 0, 0.4, 2),
      bugs('circle', 528, 6, 0, 0.4, 1.9),
      bugs('line', 572, 3, 0, 0.4, 2),
      door(662, 7.2, 2.6),
      trail([[424, 0, 0], [462, -3.8, 0]]),
      // Closer to the shelf than there is a reason for: something hides there. But nobody falls through the door by just following the stardust.
      trail([[594, 3.8, 0], [654, 4, 0.2], [672, 3.4, 0.2], [688, 0, 0], [718, 0, 0]]),
      bugs('line', 624, 3, 0, 1.4, 4.4, { gun: true }),
      ladder(688, 0, 5.2, 0.1, 5.2),
      bugs('vee', 706, 7, 0, 0.6, 2),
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
      { width: 9.8, height: 5.9, rise: 0, turn: -26, speed: 1.02, say: 'books.drawers', lines: [{ at: 160, line: 'books.page' }] },
      rings([[20, 0, 0]]),
      [58, 96, 134, 172].flatMap((at, i) => [...drawer(at, i % 2 ? 1 : -1, 2.6, i * 0.25), ...drawer(at, i % 2 ? -1 : 1, -2.6, i * 0.25 + 0.5)]),
      trail([[26, 0, 0], ...[58, 96, 134, 172].map((at, i): Place => [at, i % 2 ? -3.4 : 3.4, 2.4]), [204, 0, 0]]),
      bugs('line', 77, 3, 0, 0.4, 2.2),
      bugs('line', 115, 3, 0, 0.4, 2.2),
      bugs('line', 153, 3, 0, 0.4, 2.2),
      bugs('vee', 200, 7, 0, 0.6, 2.2),
      walls(244, 52, 'cabinet', [[hole(-2.6, 0.5, 2.9, 2.5), hole(5, -1.5, 2.4, 2.1)], [hole(2.2, -0.2, 3.1, 2.7), hole(-5, 1.8, 2.3, 2)]]),
      walls(348, 0, 'cabinet', [hole(0, 0, 3, 2.6)], { move: { x: 3, period: 5.4 } }),
      trail([[204, 0, 0], [234, -2.6, 0.5]]),
      trail([[306, 2.2, -0.2], [338, 0, 0], [360, 0, 0]]),
      bugs('line', 270, 3, 0, 0.2, 2.2),
      bugs('circle', 322, 6, 1, 0, 2),
      bugs('snake', 372, 8, 0, 0.4, 3.6),
    ),
    // The page has a desk to itself. In the end the way leads over it, close enough to read and too high to touch.
    task('desk', [TASKS[3], TASKS[4]], { rise: 15 }),

    // The map room: worlds on stands, worlds on rails, and maps that one can fly through.
    action(
      'maps',
      730,
      { width: 10.4, height: 6, rise: 4, turn: 50, speed: 1.03, say: 'books.globes', lines: [{ at: 372, line: 'books.maps' }] },
      bugs('circle', 46, 6, 0, 0.4, 2.2),
      [76, 120, 164].flatMap((at, i) => globe(at, i % 2 ? -3.2 : 3.2)),
      trail([[38, 0, 0], ...aside(76, 3, 44, 4.2, 0, -1), [192, 0, 0]]),
      bugs('line', 98, 3, 0, 0.4, 2.1),
      bugs('line', 142, 3, 0, 0.4, 2.1),
      bugs('vee', 192, 7, 0, 0.6, 2),
      crossing(226, 3, 42, { look: 'globe', radius: 2.6, y: -2.6, wide: 17, time: 4.4, ahead: 62 }),
      trail([[192, 0, 0], [226, 0, 2.8], [310, 0, 2.8], [330, 0, 0]]),
      bugs('line', 247, 3, 0, 1.6, 2.2),
      bugs('line', 289, 3, 0, 1.6, 2.2),
      orrery(346, { long: 7.4, speed: 0.11 }),
      bugs('snake', 356, 7, 0, 0.6, 3.6),
      trail([[330, 0, 0], [340, 4.4, 1], [354, 4.4, 1], [388, 0, 0]]),
      walls(410, 48, 'map', [[hole(-2.9, 0.4, 3, 2.6, true), hole(5, -1.6, 2.3, 2, true)], [hole(2.9, -0.4, 3, 2.6, true), hole(-5, 1.6, 2.3, 2, true)], [hole(-0.8, 0.6, 3, 2.6, true)]]),
      bugs('line', 434, 3, 0, 0.2, 2.2),
      bugs('line', 482, 3, 1, 0.2, 2.2),
      trail([[388, 0, 0], [402, -2.9, 0.4]]),
      trail([[512, -0.8, 0.6], [538, 0, 0]]),
      bugs('vee', 532, 7, 0, 0.6, 2),
      orrery(568, { arms: 2, long: 6.2, speed: -0.08, phase: 0.2 }),
      orrery(616, { arms: 3, long: 6.8, speed: 0.09, phase: 0.5 }),
      bugs('line', 592, 3, 0, 0, 2.2, { armored: true }),
      glasses(666),
      trail([[538, 0, 0], [628, 0, 0], [658, -4.3, 0], [674, -4.3, 0], [704, 0, 0]]),
      bugs('circle', 640, 6, 0, 0.2, 2),
      bugs('snake', 680, 8, 0, 0.4, 3.6),
    ),
    task('maps', TASKS[5]),

    // The reading room. Everything is slower, and nobody speaks aloud.
    action(
      'reading',
      640,
      { width: 11.6, height: 6.6, rise: 0, turn: -38, speed: 0.94, say: 'books.quiet', lines: [{ at: 316, line: 'books.hush' }, { at: 476, line: 'books.whole' }] },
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
    task('reading', TASKS[6]),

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
        cues: [{ at: 6, cue: 'topple' }, { at: 494, cue: 'crash' }],
        chase: { look: 'avalanche', gap: 24, pace: 1.02 },
      },
      rings([[52, 0, 0]]),
      rain(98, [3.3, -3.3, 3], 44, { look: 'tome', radius: 1.8, top: 2.2, lane: 4.6 }),
      bugs('vee', 74, 7, 0, 0.6, 2.2),
      bugs('line', 120, 3, 0, 0.6, 2.2),
      bugs('line', 164, 3, 0, 0.6, 2.2),
      trail([[58, 0, 0], [86, -1.5, 0]]),
      bars(230, 3, 48, { look: 'plank', radius: 1.15, y: 2, lane: 2.7, first: -1 }),
      trail([[186, -1.6, 0], [230, 0, 2.7]]),
      bugs('vee', 208, 5, 0, 0.6, 2),
      bugs('line', 254, 3, 0, 0, 2.2),
      bugs('line', 302, 3, 0, 0, 2.2),
      sinking(364, [-3, 3, -3.2], 36, { look: 'tumbler', radius: 2, time: 4, ahead: 62, lane: 4.4 }),
      trail([[326, 0, 2.7], [346, 1.4, 0]]),
      bugs('circle', 382, 6, 0, 0, 2),
      bugs('line', 418, 3, 0, 0, 2.2),
      rings([[468, 0, 0]]),
      walls(524, 0, 'case', [[hole(-2.7, 0.4, 3, 2.7), hole(5, -1.4, 2.5, 2.2)]]),
      trail([[436, 1.5, 0], [462, 0, 0]]),
      trail([[474, 0, 0], [514, -2.7, 0.4], [532, -2.7, 0.4], [560, 0, 0]]),
      rain(578, [2.8, -2.8], 34, { look: 'tome', radius: 1.8, top: 2.4, lane: 4.6 }),
      bugs('snake', 540, 8, 0, 0.6, 4),
      bugs('line', 595, 3, 0, 0.6, 2.3),
    ),
    // Down and around the corner: there the bookcases are screwed to the wall.
    action(
      'corner',
      190,
      { width: 10.6, height: 6.2, rise: -15, turn: 58, speed: 1.1 },
      rings([[34, 0, 0], [84, 0, 0], [134, 0, 0]]),
      bugs('vee', 58, 7, 0, 0.6, 2.2),
      bugs('circle', 109, 7, 0, 0.2, 2.2),
      helix(142, 13, 3.4),
    ),
    task('corner', TASKS[7]),

    // Out of the canyon into the open. Somebody wakes the painted stars.
    action(
      'dome',
      150,
      { width: 11.6, height: 6.6, rise: 12, turn: 36, speed: 1.02, say: 'books.dome', cues: [{ at: 8, cue: 'stars' }] },
      rings([[44, 0, 0], [94, 0, 0], [140, 0, 0]]),
      bugs('vee', 69, 7, 0, 0.6, 1.9),
      bugs('circle', 118, 7, 0, 0.2, 2.1),
    ),
    // Up and around the great sphere.
    action(
      'dome',
      550,
      { width: 11.2, height: 6.4, rise: 72, turn: -150, speed: 1.04, lines: [{ at: 462, line: 'books.words' }] },
      crossing(40, 3, 40, { look: 'flyer', radius: 1.9, y: [-1, 1, 0], wide: 18, time: 4.4, high: 2, ahead: 62 }),
      trail([[2, 0, 0], ...aside(40, 3, 40, 3.9), [150, 0, 0]]),
      bugs('line', 60, 3, 0, 0, 2.3),
      bugs('line', 100, 3, 0, 0, 2.3),
      bugs('snake', 134, 9, 0, 0.6, 4),
      hoops([[184, 0, 0], [228, 0, 0], [272, 0, 0]], { look: 'armilla', radius: 4, thick: 0.6, move: { x: 3, y: 0.8, period: 5 } }),
      trail([[150, 0, 0], [290, 0, 0]]),
      bugs('circle', 206, 6, 0, 0, 2),
      bugs('circle', 250, 6, 0, 0, 2),
      bugs('vee', 302, 7, 0, 0.8, 2.2),
      adrift(340, [[-3.2, 0], [3.2, 0.6], [-3.2, -0.4]], 40, { look: 'planet', radius: 2.4, move: { x: 1.6, y: 1.6, period: 4.4 }, wave: 0.3 }),
      trail([[290, 0, 0], ...aside(340, 3, 40, 4.8), [446, 0, 0]]),
      bugs('line', 360, 3, 0, 0, 2.2),
      bugs('line', 400, 3, 0, 0, 2.2, { armored: true }),
      orrery(472, { arms: 2, long: 7.2, speed: 0.1 }),
      bugs('wave', 436, 8, 0, 0, 4),
      trail([[446, 0, 0], [490, 0, 0]]),
      helix(500, 14, 3.6),
      bugs('circle', 520, 7, 0, 0, 2.3),
    ),
    task('dome', TASKS[8], { turn: -4 }),

    // The little round window, and the night. Something runs down the hill.
    action(
      'night',
      440,
      { width: 12.5, height: 7, rise: -14, turn: 14, say: 'books.out', lines: [{ at: 238, line: 'books.end' }], cues: [{ at: 150, cue: 'ink' }] },
      rings([[34, 0, 0], [96, 0, 0], [142, -4.4, 1.4], [188, 4.4, -0.4]]),
      bugs('vee', 72, 9, 0, 0.6, 2.2),
      bugs('circle', 119, 7, -2, 0.6, 2.3),
      helix(196, 38, 4.8),
      bugs('snake', 218, 13, 0, 0.4, 5),
      bugs('circle', 300, 9, 0, 0.4, 3),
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
          240,
          { width: 6.6, height: 4.8, turn: 44, say: 'books.secret' },
          helix(36, 22, 2.7),
          bugs('snake', 58, 8, 0, 0, 3),
          hoops([[128, 0, 0], [164, -1.8, 0.5], [200, 1.8, -0.4]], { look: 'lens', radius: 3.3, thick: 0.55 }),
        ),
        // It gets wider before the answers come: long words would stick in the walls.
        action('secret', 80, { width: 9.8, height: 5.2, turn: 14 }, rings([[16, 0, 0], [52, 0, 0]])),
        task('secret', LIBRARY_SECRETS.books, { width: 9.8, height: 5.2 }),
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
