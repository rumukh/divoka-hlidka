import type { Hole, LevelDef, Motion, Spawn } from '../types';
import { action, adrift, bars, bugs, crossing, door, gem, helix, hole, hoops, jaws, jets, type Place, rain, rings, rush, sinking, slalom, task, trail, walls } from './kit';
import { LIBRARY_SECRETS, LIBRARY_TASKS } from './kit-library';

const TASKS = LIBRARY_TASKS.ink;

/** An opening that begins at the river: somebody has laid an open book above it like a roof, and the ink runs off on both sides. */
const under = (x: number, w = 2.9, top = 2): Hole => hole(x, (top - 6.8) / 2, w, (top + 6.8) / 2);

/** Two quills or legs that swing towards each other and apart again: the way leads through between them. */
function pair(at: number, look: string, o: { x?: number; open?: number; far?: number; radius?: number; period?: number; phase?: number } = {}): Spawn[] {
  const { x = 0, open = 4.8, far = 1.7, radius = 1.1, period = 4.4, phase = 0 } = o;
  return [-1, 1].map((side): Spawn => ({ kind: 'post', at, x: x + side * open, radius, look, move: { x: -side * far, period, phase } }));
}

/** A pair of compasses that walks: both legs go the same way, one a little later than the other. */
function walker(at: number, o: { far?: number; period?: number; phase?: number } = {}): Spawn[] {
  const { far = 3, period = 5.2, phase = 0 } = o;
  return [-1, 1].map((side): Spawn => ({ kind: 'post', at, x: side * 4.7, radius: 1.1, look: 'compass', move: { x: far, period, phase: phase + (side > 0 ? 0.09 : 0) } }));
}

/** Pens that reach over the river, one from the left and the next from the right, high and low in turn. */
const nibs = (at: number, count: number, gap: number, y = 1.7): Spawn[] =>
  Array.from({ length: count }, (_, i): Spawn => ({ kind: 'beam', at: at + i * gap, y: i % 2 ? -y : y, radius: 1.2, look: 'nib', ...(i % 4 < 2 ? { right: 8.6 } : { left: -8.6 }) }));

/** A blotter on its rockers, as large as a ship. */
const rocker = (at: number, x: number, phase: number): Spawn => ({ kind: 'post', at, x, radius: 3, top: 0.6, look: 'rocker', move: { x: 1.5, period: 4.6, phase } });

/** A paper boat that hangs from a crane and swings by itself. */
const hung = (at: number, x: number, far: number, phase: number, bottom = -2): Spawn => ({ kind: 'post', at, x, radius: 2, bottom, look: 'swing', move: { x: far, period: 4.2, phase } });

/** Every other place on the other side: where the stardust goes around things that stand right and left in turn. */
const aside = (at: number, count: number, gap: number, x: number, y = 0, first = 1): Place[] => Array.from({ length: count }, (_, i): Place => [at + i * gap, first * (i % 2 ? -x : x), y]);

const SWAY: Motion = { x: 0.9, period: 4.2 };

/** Flight 2 of the library: a river of ink, from the gate of the library to the paper shore of a sea full of stars. */
export const INK: LevelDef = {
  id: 'ink',
  chapter: 'library',
  name: { cs: 'Inkoustová řeka', en: 'The River of Ink' },
  motto: { cs: 'Pozor na brka, mají ostré špičky.', en: 'Mind the quills, they have sharp tips.' },
  music: 'ink',
  par: 18000,
  swift: 999,
  ambience: 'amb_ink',
  skills: ['spell.first', 'spell.letters', 'words.meaning', 'read.facts', 'read.whole'],
  start: { x: 0, y: 40, z: 0 },
  sections: [
    // Towards the back of the library. In its gate stands an inkwell as large as a house, and somebody pulls at it.
    action(
      'gate',
      190,
      { width: 11.5, height: 6.2, rise: -4, turn: 0, say: 'ink.start', cues: [{ at: 82, cue: 'tip' }, { at: 108, cue: 'gush' }] },
      rings([[50, 0, 0], [98, -3, 1], [146, 2.6, 0.4]]),
      bugs('vee', 74, 7, -1.4, 0.6, 2.2),
      bugs('circle', 122, 6, 0, 0.6, 2.2),
      trail([[152, 2.6, 0.4], [186, 3.6, 0]]),
      bugs('line', 170, 4, 2, 0.4, 2.3),
    ),
    // The river finds its bed, and the way follows it. What the ink has taken along floats on it.
    action(
      'gate',
      430,
      { width: 11.2, height: 6.2, rise: -6, turn: 84, lines: [{ at: 34, line: 'ink.start2' }] },
      slalom(40, 4, 40, { look: 'pencil', radius: 1.3, top: 2.8, x: 2.8, lane: 3.8, first: -1 }),
      trail([[2, 3.6, 0], [36, 3.8, 0]]),
      bugs('line', 60, 3, 0, 0.4, 2.3),
      bugs('line', 100, 3, 0, 0.4, 2.3),
      bugs('circle', 140, 6, 0, 0.4, 2.1),
      rings([[204, 0, 0]]),
      trail([[162, -3.8, 0], [200, 0, 0]]),
      bugs('snake', 190, 10, 0, 0.8, 4.2),
      crossing(258, 3, 42, { look: 'cork', radius: 2, y: -3.4, wide: 17, time: 5, ahead: 62 }),
      trail([[208, 0, 0], [258, 0, 2.2], [342, 0, 2.2], [372, 0, 0]]),
      bugs('line', 279, 3, 0, 1.4, 2.4),
      bugs('line', 321, 3, 0, 1.4, 2.4),
      bugs('vee', 368, 7, 0, 0.6, 2.2),
      helix(384, 13, 3.4),
    ),
    task('quills', TASKS[0]),

    // Quills stand in the shallows like reeds, and the wind goes through them.
    action(
      'quills',
      700,
      { width: 11, height: 6.2, rise: 0, turn: -52, speed: 1.02, say: 'ink.quills', lines: [{ at: 78, line: 'ink.quills2' }], wind: { x: 3, gust: 0.9, period: 7 } },
      bugs('vee', 46, 7, 0, 0.6, 2.2),
      slalom(78, 5, 35, { look: 'quill', radius: 1.15, x: 2.7, lane: 3.9, move: SWAY }),
      trail([[36, 0, 0], [78, -3.9, 0]]),
      bugs('line', 95, 3, 0, 0.4, 2.2),
      bugs('line', 130, 3, 0, 0.4, 2.2),
      bugs('line', 165, 3, 0, 0.4, 2.2),
      bugs('line', 200, 3, 0, 0.4, 2.2),
      // Two that bow to each other.
      [262, 304, 346].flatMap((at, i) => pair(at, 'quill', { open: 4.9, far: 1.8, radius: 1.15, phase: i * 0.36 })),
      trail([[218, -3.9, 0], [250, 0, 0], [364, 0, 0]]),
      bugs('circle', 283, 6, 0, 0, 1.9),
      bugs('circle', 325, 6, 0, 0, 1.9),
      gem(330, 8, 3.6),
      bugs('snake', 366, 8, 0, 0.6, 4),
      // Some let go of the sky, tip first.
      rain(410, [2.6, -2.6, 0.2, -3], 38, { look: 'dart', radius: 1.15, top: 3.6, lane: 4.4 }),
      trail([[364, 0, 0], [396, -1.8, 0]]),
      bugs('line', 429, 3, 0, 0.6, 2.3),
      bugs('line', 467, 3, 1, 0.6, 2.3),
      bugs('line', 505, 3, 2, 0.6, 2.3),
      // The thicket: always two side by side.
      [566, 604, 642].flatMap((at, i): Spawn[] => (i % 2 ? [-1.4, -6.4] : [1.4, 6.4]).map((x, k): Spawn => ({ kind: 'post', at, x, radius: 1.15, look: 'quill', move: { ...SWAY, phase: i * 0.3 + k * 0.2 } }))),
      trail([[528, 1.4, 0], [566, -4.4, 0], [604, 4.4, 0], [642, -4.4, 0], [674, 0, 0]]),
      bugs('line', 585, 3, 0, 0.4, 2.2, { armored: true }),
      bugs('line', 623, 3, 0, 0.4, 2.2),
      bugs('circle', 672, 7, 0, 0.4, 2.2),
    ),
    task('quills', TASKS[1]),

    // The river goes down the stairs. Everywhere ink pours from the ledges, and somebody sits there and drinks.
    action(
      'falls',
      780,
      { width: 10.6, height: 6.2, rise: -40, turn: 48, speed: 1.03, say: 'ink.falls', lines: [{ at: 330, line: 'ink.kanka1' }, { at: 420, line: 'ink.kanka2' }], cues: [{ at: 316, cue: 'hik' }] },
      walls(70, 46, 'inkfall', [under(-3.4), under(3.4), [under(-4.4, 2.6), under(4.6, 2.3, 1)]]),
      bugs('line', 48, 3, -1.6, 0, 2.3),
      bugs('line', 93, 3, 0, -0.8, 2.2),
      bugs('line', 139, 3, 0, -0.8, 2.2),
      trail([[170, -4.4, -2.4], [202, 0, 0]]),
      jets(214, [-3, 3, 0], 38, { look: 'ink', radius: 1.9, period: 3.4, on: 1.4, wave: 0.36 }),
      trail([[202, 1, 0], [214, 3.6, 0], [252, -3.6, 0], [290, 4, 0], [318, 0, 0]]),
      bugs('vee', 184, 5, 0, 0.6, 2.2),
      bugs('line', 233, 3, 0, 0, 2.2),
      bugs('line', 271, 3, 0, 0, 2.2),
      // While he drinks, nothing falls.
      rings([[330, 0, 0], [378, 2.6, 0.8], [426, -2, 0]]),
      bugs('circle', 354, 6, 1.4, 0.4, 2.2),
      bugs('snake', 390, 9, 0, 0.6, 4),
      gem(452, 7.6, -3.8),
      // Droppers hang over the way and squeeze: these falls open and close.
      [494, 534, 574].flatMap((at, i) => jets(at, [-5.2, 0, 5.2], 0, { look: 'ink', from: 'roof', radius: 1.9, period: 4, on: 1.8, phase: i * 0.31, wave: 0.5 })),
      trail([[432, -2, 0], [470, 0, 0], [494, 2.6, 0], [534, -2.6, 0], [574, 2.6, 0], [604, 0, 0]]),
      bugs('line', 514, 3, 0, 0, 2.2),
      bugs('line', 554, 3, 0, 0, 2.2, { armored: true }),
      bugs('vee', 604, 7, 0, 0.6, 2.2),
      // Rings of brass that swing on their chains and keep a hole open in the curtain.
      walls(650, 48, 'inkfall', [hole(0, 0, 2.9, 2.9, true), hole(0, 0, 2.9, 2.9, true)], { move: { x: 3.2, period: 5.4 } }),
      trail([[604, 0, 0], [712, 0, 0]]),
      bugs('circle', 674, 6, 0, 0, 2),
      helix(716, 13, 3.4),
    ),
    task('falls', TASKS[2]),

    // The harbour, with lanterns in the masts.
    action(
      'harbour',
      740,
      { width: 11.2, height: 6.4, rise: 0, turn: -50, speed: 1.02, say: 'ink.boats' },
      rings([[44, 0, 1]]),
      bugs('vee', 66, 7, 0, 1.2, 2.2),
      crossing(108, 4, 42, { look: 'boat', radius: 2.6, y: -3.4, wide: 18, time: 5, ahead: 62 }),
      trail([[50, 0, 1], [96, 0, 2.6], [234, 0, 2.6], [262, 0, 0]]),
      bugs('line', 129, 3, 0, 1.4, 2.4),
      bugs('line', 171, 3, 0, 1.4, 2.4),
      bugs('line', 213, 3, 0, 1.4, 2.4),
      // They have no brakes.
      rush(322, [[-4, -3.2], [4, -3.2], [-3.6, -3.2]], 24, { look: 'boat', radius: 2.5, speed: 9 }),
      trail([[262, 0, 0], [288, 4, 0], [316, -4, 0.6], [344, 4, 0], [368, 0, 0]]),
      bugs('snake', 272, 8, 0, 0.8, 4),
      bugs('line', 356, 3, 0, 0.6, 2.4),
      // Some hang from the cranes.
      [398, 440, 482].map((at, i) => hung(at, 0, 4.6, i * 0.42)),
      trail([[368, 0, -1], [398, 0, -4], [482, 0, -4], [510, 0, 0]]),
      bugs('line', 419, 3, 0, -1.8, 2.4),
      bugs('circle', 461, 6, 0, -1.2, 2.1),
      gem(516, 0, 5.4),
      bars(544, 4, 40, { look: 'ruler', radius: 1.15, y: 1.7, lane: 3 }),
      trail([[510, 0, 0], [544, 0, -3]]),
      bugs('line', 564, 3, 0, 0, 2.4),
      bugs('line', 604, 3, 0, 0, 2.4),
      bugs('line', 644, 3, 0, 0, 2.4),
      trail([[664, 0, 3], [700, 0, 0]]),
      door(692, -7.6, 2.4),
      bugs('vee', 704, 7, 0, 0.6, 2.2),
    ),
    // The page has a raft to itself.
    task('raft', [TASKS[3], TASKS[4]], { say: 'ink.page' }),

    // Compasses walk through the river like giraffes, and draw while they walk.
    action(
      'compass',
      660,
      { width: 11, height: 6.4, rise: 0, turn: 46, speed: 1.02, say: 'ink.compass' },
      bugs('circle', 46, 6, 0, 0.4, 2.2),
      [84, 128, 172].flatMap((at, i) => pair(at, 'compass', { phase: i * 0.38 })),
      trail([[36, 0, 0], [196, 0, 0]]),
      bugs('line', 106, 3, 0, 0, 1.9),
      bugs('line', 150, 3, 0, 0, 1.9),
      bugs('vee', 200, 7, 0, 0.6, 2.2),
      [244, 290].flatMap((at, i) => walker(at, { phase: i * 0.4 })),
      trail([[196, 0, 0], [312, 0, 0]]),
      bugs('circle', 267, 6, 0, 0, 2),
      bugs('snake', 306, 7, 0, 0.6, 3.8),
      // A template from the pencil case: circles in all sizes.
      walls(354, 46, 'stencil', [[hole(-3.6, 0.6, 2.7, 2.7, true), hole(4.6, -1.8, 2.2, 2.2, true)], [hole(3.6, -0.6, 2.7, 2.7, true), hole(-4.6, 1.8, 2.2, 2.2, true)]]),
      trail([[312, 0, 0], [344, -3.6, 0.6]]),
      bugs('line', 377, 3, 0, 0, 2.2),
      trail([[406, 3.6, -0.6], [436, 0, 0]]),
      bugs('vee', 424, 7, 0, 0.6, 2.2),
      gem(446, -8, -3.9, true),
      // Pencils roll over the paper.
      crossing(478, 3, 40, { look: 'stub', radius: 1.9, y: [-3, 0.6, -3], wide: 17, time: 4.2, ahead: 60 }),
      trail([[436, 0, 0], [478, 0, 1.8], [518, 0, -3.2], [558, 0, 1.8], [590, 0, 0]]),
      bugs('line', 498, 3, 0, 0, 2.3),
      bugs('line', 538, 3, 0, 0, 2.3, { armored: true }),
      pair(606, 'compass', { open: 5, far: 2 }),
      trail([[590, 0, 0], [624, 0, 0]]),
      bugs('circle', 632, 7, 0, 0, 2.2),
    ),
    task('compass', TASKS[5]),

    // Bridges of steel: under one, over the next.
    action(
      'nibs',
      420,
      { width: 10.6, height: 6.2, rise: 0, turn: -30, speed: 1.03, say: 'ink.nibs' },
      bugs('vee', 44, 7, 0, 0.6, 2.2),
      nibs(74, 6, 38),
      trail([[36, 0, -1], ...Array.from({ length: 6 }, (_, i): Place => [74 + i * 38, i % 4 < 2 ? -1 : 1, i % 2 ? 3 : -3]), [292, 0, 0]]),
      bugs('line', 93, 3, 0, 0, 2.3),
      bugs('line', 131, 3, 0, 0, 2.3),
      bugs('line', 169, 3, 0, 0, 2.3),
      bugs('line', 207, 3, 0, 0, 2.3),
      bugs('circle', 245, 6, 0, 0, 2.1),
      // The tips snap at whoever comes near.
      jaws(320, 2, 42, { below: 'nib_up', above: 'nib_down', xs: [-6.4, -2.2, 2.2, 6.4], radius: 1.8, open: 3.5, bite: 1.9, period: 3.8, wave: 0.4 }),
      trail([[292, 0, 0], [384, 0, 0]]),
      bugs('line', 341, 3, 0, 0, 2.2),
      bugs('snake', 374, 8, 0, 0.4, 3.8),
    ),
    // And paper that drinks ink.
    action(
      'blotters',
      430,
      { width: 11, height: 6.2, rise: 0, turn: -24, speed: 1.02, say: 'ink.blotter', lines: [{ at: 116, line: 'ink.blotter2' }] },
      rings([[22, 0, 1]]),
      [70, 114, 158].map((at, i) => rocker(at, i % 2 ? -4 : 4, i * 0.3)),
      trail([[26, 0, 1], ...aside(70, 3, 44, 3.4, 0.6, -1), [190, 0, 1]]),
      bugs('line', 92, 3, 0, 1.4, 2.2),
      bugs('line', 136, 3, 0, 1.4, 2.2),
      bugs('vee', 184, 7, 0, 0.8, 2.2),
      // Dash through, or take the gap at the side.
      walls(232, 48, 'blotter', [hole(-5, 0.8, 2.6, 2.4), hole(5, -0.8, 2.6, 2.4), hole(-4.6, -1, 2.6, 2.4)], { brittle: true }),
      trail([[190, 0, 1], [222, -5, 0.8]]),
      bugs('line', 256, 3, 0, 0, 2.3),
      bugs('line', 304, 3, 0, 0, 2.3),
      trail([[334, -4.6, -1], [366, 0, 0]]),
      rocker(376, -5.2, 0.2),
      rocker(376, 5.2, 0.7),
      trail([[366, 0, 1], [400, 0, 1]]),
      bugs('snake', 384, 8, 0, 0.8, 3.8),
    ),
    // The page swims along.
    task('blotters', TASKS[6], { say: 'ink.whole' }),

    // He has jumped into the river like a cannonball. Now it is in a hurry.
    action(
      'flood',
      650,
      {
        width: 10.8,
        height: 6.2,
        rise: 0,
        turn: 44,
        speed: 1.14,
        say: 'ink.flood',
        lines: [{ at: 96, line: 'ink.flood2' }],
        cues: [{ at: 4, cue: 'leap' }, { at: 44, cue: 'splash' }],
        chase: { look: 'flood', gap: 24, pace: 1.02 },
      },
      rings([[52, 0, 1]]),
      bugs('vee', 74, 7, 0, 0.6, 2.2),
      // Bottles fall from the shelves of the gorge.
      rain(104, [2.6, -2.6, 0], 42, { look: 'bottle', radius: 1.8, top: 2, lane: 4.4 }),
      trail([[58, 0, 1], [90, -1.8, 0]]),
      bugs('line', 125, 3, 0, 0.6, 2.4),
      bugs('line', 167, 3, 1, 0.6, 2.4),
      bars(236, 3, 42, { look: 'pencil', radius: 1.2, y: 1.7, lane: 3, first: -1 }),
      trail([[188, 4.4, 0], [236, 0, 3]]),
      bugs('line', 257, 3, 0, 0, 2.4),
      bugs('line', 299, 3, 0, 0, 2.4),
      jets(362, [-3.4, 3.4, 0], 34, { look: 'ink', radius: 1.8, period: 3, on: 1.2, wave: 0.42 }),
      trail([[320, 0, 3], [350, 0, 0], [362, 3.6, 0], [396, -3.6, 0], [430, 4, 0], [456, 0, 0]]),
      bugs('circle', 379, 6, 0, 0, 2.1),
      bugs('line', 413, 3, 0, 0, 2.3),
      sinking(476, [-3, 3, -0.4], 34, { look: 'bottle', radius: 1.9, time: 4, ahead: 62, lane: 4.2 }),
      trail([[456, 0, 0], [470, 1.4, 0]]),
      bugs('circle', 493, 6, 0, 0, 2.1),
      bugs('line', 527, 3, 0, 0, 2.3),
      rings([[584, 0, 0]]),
      trail([[544, 3.8, 0], [578, 0, 0]]),
      bugs('snake', 556, 8, 0, 0.6, 4),
      { kind: 'dust', pattern: 'ring', at: 620, count: 14, amp: 3.8 },
      { kind: 'dust', pattern: 'ring', at: 634, count: 14, amp: 3.8 },
    ),
    // It curls over: for a moment the way leads through the wave itself, and then through the neck of a bottle.
    action(
      'tube',
      300,
      { width: 10.4, height: 6, rise: 0, turn: 18, speed: 1.16, cues: [{ at: 2, cue: 'tube' }], chase: { look: 'flood', gap: 24, pace: 1.02 } },
      rings([[30, 0, 0], [78, -3, 0.8], [126, 3, -0.4]]),
      bugs('vee', 54, 7, -1.4, 0.4, 2.2),
      bugs('circle', 102, 6, 0, 0.2, 2.1),
      helix(134, 15, 3.6),
      bugs('snake', 146, 7, 0, 0.4, 4),
      jets(196, [-4.4], 0, { look: 'ink', radius: 1.8, period: 3, on: 1.2, phase: 0.2 }),
      walls(252, 0, 'bottleneck', [hole(0, 0, 3, 3, true)]),
      trail([[176, 0, 0], [196, 2, 0], [232, 0, 0], [270, 0, 0]]),
      bugs('line', 222, 3, 0, 0, 2.2),
    ),
    task('mouth', TASKS[7]),

    // Silence. Stars above, stars below, and letters that look for their words.
    action(
      'sea',
      740,
      { width: 12, height: 6.6, rise: 0, turn: -40, speed: 0.98, say: 'ink.sea', lines: [{ at: 210, line: 'ink.fish' }, { at: 300, line: 'ink.fish2' }], cues: [{ at: 392, cue: 'whale' }] },
      helix(38, 16, 3.8),
      bugs('vee', 66, 9, 0, 0.6, 2.2),
      slalom(108, 3, 46, { look: 'wax', radius: 2.3, top: 3.4, x: 3, lane: 4.8 }),
      trail([[84, 0, 0], [108, -4.8, 0]]),
      bugs('line', 131, 3, 0, 0.4, 2.3),
      bugs('line', 177, 3, 0, 0.4, 2.3),
      rings([[246, 0, 0]]),
      trail([[200, -4.8, 0], [240, 0, 0]]),
      bugs('circle', 224, 6, -1, 0, 2.1),
      // They leap out of the sea and back again.
      crossing(292, 4, 38, { look: 'letter', radius: 2, y: -8.6, wide: 13, time: 3.6, high: 10.4, ahead: 58 }),
      trail([[252, 0, 0], [280, 0, -2.4], [292, 0, -3.6], [406, 0, -3.6], [434, 0, 0]]),
      bugs('line', 311, 3, 0, -1.8, 2.4),
      bugs('line', 349, 3, 0, -1.8, 2.4),
      bugs('line', 387, 3, 0, -1.8, 2.4),
      // The largest one has the way to itself.
      gem(470, 0, 5.4),
      { kind: 'dust', pattern: 'ring', at: 452, count: 16, amp: 4.4 },
      { kind: 'dust', pattern: 'ring', at: 474, count: 16, amp: 4.4 },
      bugs('wave', 486, 10, 0, 0, 4.4),
      trail([[434, 0, 0], [540, 0, 0]]),
      jets(566, [-3.4, 3.4, -1], 36, { look: 'ink', radius: 2, period: 3.8, on: 1.5, wave: 0.38 }),
      trail([[540, 0, 0], [566, 3.8, 0], [602, -3.8, 0], [638, 4, 0], [668, 0, 0]]),
      bugs('line', 584, 3, 0, 0, 2.3),
      bugs('line', 620, 3, 0, 0, 2.3),
      { kind: 'post', at: 682, x: -5, radius: 2.4, top: 4, look: 'wax' },
      { kind: 'post', at: 682, x: 5, radius: 2.4, top: 2.6, look: 'wax' },
      trail([[668, 0, 0], [704, 0, 0]]),
      bugs('circle', 704, 7, 0, 0, 2.3),
    ),
    task('sea', TASKS[8]),

    // The other shore: white cliffs made of the edges of a thousand pages.
    action(
      'shore',
      440,
      { width: 12.5, height: 7, rise: 40, turn: 12, say: 'ink.end', cues: [{ at: 150, cue: 'unfold' }] },
      rings([[44, 0, 0], [92, -4.4, 1.2], [140, 4.4, -0.4], [188, 0, 1]]),
      bugs('vee', 68, 9, -2, 0.8, 2.2),
      bugs('circle', 116, 7, 0, 0.6, 2.3),
      helix(196, 38, 4.8),
      bugs('snake', 214, 13, 0, 0.4, 5),
      { kind: 'dust', pattern: 'ring', at: 334, count: 16, amp: 4.6 },
      { kind: 'dust', pattern: 'ring', at: 356, count: 16, amp: 4.6 },
      { kind: 'dust', pattern: 'ring', at: 378, count: 16, amp: 4.6 },
    ),
  ],
  secrets: [
    {
      theme: 'cellar',
      sections: [
        action(
          'store',
          340,
          { width: 6.8, height: 4.8, turn: 56, say: 'ink.secret', lines: [{ at: 150, line: 'ink.secret2' }] },
          helix(36, 20, 2.7),
          bugs('snake', 58, 8, 0, 0, 3),
          // The invisible ink: one sees it only from near by.
          hoops([[178, 0, 0], [214, -1.8, 0.5], [250, 1.8, -0.4]], { look: 'unseen', radius: 3.4, thick: 0.55 }),
          adrift(142, [[3.6, 1.4]], 0, { look: 'cork', radius: 1.2, move: { y: 0.6, period: 3.4 } }),
          trail([[96, 0, 0], [170, 0, 0]]),
          rings([[290, 0, 0], [318, 0, 0]]),
        ),
        task('store', LIBRARY_SECRETS.ink, { width: 8, height: 5 }),
        action(
          'store',
          190,
          { width: 6.8, height: 4.8, turn: -48 },
          [40, 60, 80].map((at): Spawn => ({ kind: 'dust', pattern: 'ring', at, count: 14, amp: 3 })),
          helix(92, 26, 2.4),
        ),
      ],
    },
  ],
};
