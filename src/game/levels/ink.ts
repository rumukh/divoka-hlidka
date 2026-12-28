import type { Hole, LevelDef, Motion, Spawn } from '../types';
import { action, adrift, bars, bugs, crossing, door, gem, helix, hole, hoops, jaws, jets, type Place, rain, rings, rush, sinking, slalom, task, trail, walls } from './kit';
import { LIBRARY_SECRETS, LIBRARY_TASKS } from './kit-library';

const TASKS = LIBRARY_TASKS.ink;

/** An opening that begins at the river: somebody has laid an open book above it like a roof, and the ink runs off on both sides. */
const under = (x: number, w = 2.9, top = 2): Hole => hole(x, (top - 6.8) / 2, w, (top + 6.8) / 2);

/** Two quills or legs that swing towards each other and apart again: the way leads through between them. */
function pair(at: number, look: string, o: { x?: number; open?: number; far?: number; radius?: number; period?: number; phase?: number } = {}): Spawn[] {
  const { x = 0, open = 4.8, far = 1.7, radius = 1, period = 4.4, phase = 0 } = o;
  return [-1, 1].map((side): Spawn => ({ kind: 'post', at, x: x + side * open, radius, look, move: { x: -side * far, period, phase } }));
}

/** A pair of compasses that walks: both legs go the same way, one a little later than the other. */
function walker(at: number, o: { far?: number; period?: number; phase?: number } = {}): Spawn[] {
  const { far = 3, period = 5.2, phase = 0 } = o;
  return [-1, 1].map((side): Spawn => ({ kind: 'post', at, x: side * 4.7, radius: 1, look: 'compass', move: { x: far, period, phase: phase + (side > 0 ? 0.09 : 0) } }));
}

/** Pens that reach over the river, one from the left and the next from the right, high and low in turn. */
const nibs = (at: number, count: number, gap: number, y = 1.9): Spawn[] =>
  Array.from({ length: count }, (_, i): Spawn => ({ kind: 'beam', at: at + i * gap, y: i % 2 ? -y : y, radius: 1.2, look: 'nib', ...(i % 4 < 2 ? { right: 8.6 } : { left: -8.6 }) }));

/** A blotter on its rockers, as large as a ship. */
const rocker = (at: number, x: number, phase: number): Spawn => ({ kind: 'post', at, x, radius: 2.6, top: -0.4, look: 'rocker', move: { x: 0.9, period: 4.6, phase } });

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
  par: 26500,
  swift: 252,
  ambience: 'amb_ink',
  skills: ['spell.first', 'spell.letters', 'words.meaning', 'read.facts', 'read.whole'],
  start: { x: 0, y: 40, z: 0 },
  sections: [
    // Towards the back of the library. In its gate stands an inkwell as large as a house, and somebody pulls at it.
    action(
      'gate',
      190,
      { width: 11.5, height: 6.2, rise: -4, turn: 0, say: 'ink.start', cues: [{ at: 98, cue: 'tip' }, { at: 123, cue: 'gush' }] },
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
      crossing(258, 3, 42, { look: 'cork', radius: 2.8, y: -3.6, wide: 17, time: 5, ahead: 62 }),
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
      760,
      { width: 11, height: 6.2, rise: 0, turn: -52, speed: 1.02, say: 'ink.quills', lines: [{ at: 78, line: 'ink.quills2' }], wind: { x: 2, gust: 0.9, period: 7 } },
      bugs('vee', 46, 7, 0, 0.6, 2.2),
      slalom(80, 5, 41, { look: 'quill', radius: 1.15, x: 2.7, lane: 3.9, move: SWAY }),
      trail([[36, 0, 0], [80, -3.9, 0]]),
      bugs('line', 100, 3, 0, 0.4, 2.2),
      bugs('line', 141, 3, 0, 0.4, 2.2),
      bugs('line', 182, 3, 0, 0.4, 2.2),
      bugs('line', 223, 3, 0, 0.4, 2.2),
      // Two that bow to each other.
      [290, 334, 378].flatMap((at, i) => pair(at, 'quill', { open: 5.2, far: 1.7, radius: 1.15, phase: i * 0.36 })),
      trail([[244, -3.9, 0], [276, 0, 0], [396, 0, 0]]),
      bugs('circle', 312, 6, 0, 0, 1.9),
      bugs('circle', 356, 6, 0, 0, 1.9),
      gem(360, 8, 3.6),
      bugs('snake', 396, 8, 0, 0.6, 4),
      // Some let go of the sky, tip first.
      rain(440, [2.9, -2.9, 2.7, -3.1], 40, { look: 'dart', radius: 1.15, top: 3.6, lane: 4.4 }),
      trail([[396, 0, 0], [428, -1.5, 0]]),
      bugs('line', 460, 3, 0, 0.6, 2.3),
      bugs('line', 500, 3, 0, 0.6, 2.3),
      bugs('line', 540, 3, 0, 0.6, 2.3),
      // The thicket: always two side by side.
      [606, 654, 702].flatMap((at, i): Spawn[] => (i % 2 ? [-1.7, -6.7] : [1.7, 6.7]).map((x, k): Spawn => ({ kind: 'post', at, x, radius: 1.15, look: 'quill', move: { ...SWAY, phase: i * 0.3 + k * 0.2 } }))),
      trail([[560, 1.5, 0], [606, -3.8, 0], [654, 3.8, 0], [702, -3.8, 0], [734, 0, 0]]),
      bugs('line', 630, 3, 0, 0.4, 2.2, { armored: true }),
      bugs('line', 678, 3, 0, 0.4, 2.2),
      bugs('circle', 732, 7, 0, 0.4, 2.2),
    ),
    task('quills', TASKS[1]),

    // The river goes down the stairs. Everywhere ink pours from the ledges, and somebody sits there and drinks.
    action(
      'falls',
      780,
      { width: 10.6, height: 6.2, rise: -40, turn: 48, speed: 1.03, say: 'ink.falls', lines: [{ at: 352, line: 'ink.kanka1' }, { at: 430, line: 'ink.kanka2' }], cues: [{ at: 350, cue: 'hik' }] },
      walls(70, 46, 'inkfall', [under(-3.4), under(3.4), [under(-4.4, 2.6), under(4.6, 2.3, 1)]]),
      bugs('line', 48, 3, -1.6, 0, 2.3),
      bugs('line', 93, 3, 0, -0.8, 2.2),
      bugs('line', 139, 3, 0, -0.8, 2.2),
      trail([[170, -4.4, -2.4], [202, 0, 0]]),
      jets(214, [-3.2, 3.2, -3.2], 40, { look: 'ink', radius: 1.9, period: 3.6, on: 1.4, wave: 0.36 }),
      trail([[202, 1, 0], [214, 3.4, 0], [254, -3.4, 0], [294, 3.4, 0], [324, 0, 0]]),
      bugs('vee', 184, 5, 0, 0.6, 2.2),
      bugs('line', 234, 3, 0, 0, 2.2),
      bugs('line', 274, 3, 0, 0, 2.2),
      // While he drinks, nothing falls.
      rings([[334, 0, 0], [380, 2.6, 0.8], [426, -2, 0]]),
      bugs('circle', 354, 6, 1.4, 0.4, 2.2),
      bugs('snake', 390, 9, 0, 0.6, 4),
      gem(452, 7.6, -3.8),
      // Droppers hang over the way and squeeze: these falls open and close.
      [494, 537, 580].flatMap((at, i) => jets(at, [-5.2, 0, 5.2], 0, { look: 'ink', from: 'roof', radius: 1.9, period: 4.6, on: 1.7, phase: i * 0.31, wave: 0.5 })),
      trail([[432, -2, 0], [470, 0, 0], [494, 2.6, 0], [537, -2.6, 0], [580, 2.6, 0], [608, 0, 0]]),
      bugs('line', 515, 3, 0, 0, 2.2),
      bugs('line', 558, 3, 0, 0, 2.2, { armored: true }),
      bugs('vee', 610, 7, 0, 0.6, 2.2),
      // Rings of brass that swing on their chains and keep a hole open in the curtain.
      walls(650, 48, 'inkfall', [hole(0, 0, 2.9, 2.9, true), hole(0, 0, 2.9, 2.9, true)], { move: { x: 3.2, period: 5.4 } }),
      trail([[608, 0, 0], [712, 0, 0]]),
      bugs('circle', 674, 6, 0, 0, 2),
      helix(716, 13, 3.4),
    ),
    task('falls', TASKS[2]),

    // The harbour, with lanterns in the masts.
    action(
      'harbour',
      774,
      { width: 11.2, height: 6.4, rise: 0, turn: -50, speed: 1.02, say: 'ink.boats', lines: [{ at: 616, line: 'ink.page' }] },
      rings([[44, 0, 1]]),
      bugs('vee', 66, 7, 0, 1.2, 2.2),
      crossing(108, 4, 42, { look: 'boat', radius: 3.3, y: -2.7, wide: 19, time: 5, ahead: 62 }),
      trail([[50, 0, 1], [96, 0, 2.6], [234, 0, 2.6], [262, 0, 0]]),
      bugs('line', 129, 3, 0, 1.4, 2.4),
      bugs('line', 171, 3, 0, 1.4, 2.4),
      bugs('line', 213, 3, 0, 1.4, 2.4),
      // They have no brakes.
      rush(322, [[-4, -2.7], [4, -2.7], [-3.6, -2.7]], 24, { look: 'boat', radius: 3.2, speed: 9 }),
      trail([[262, 0, 0], [288, 4, 0], [316, -4, 0.6], [344, 4, 0], [368, 0, 0]]),
      bugs('snake', 272, 8, 0, 0.8, 4),
      bugs('line', 356, 3, 0, 0.6, 2.4),
      // Some hang from the cranes.
      [398, 440, 482].map((at, i) => hung(at, 0, 4.6, i * 0.42)),
      trail([[368, 0, -1], [398, 0, -4], [482, 0, -4], [510, 0, 0]]),
      bugs('line', 419, 3, 0, -1.8, 2.4),
      bugs('circle', 461, 6, 0, -1.2, 2.1),
      gem(516, 0, 5.4),
      bars(542, 4, 46, { look: 'ruler', radius: 1.15, y: 1.9, lane: 3 }),
      trail([[510, 0, 0], [542, 0, -3]]),
      bugs('line', 565, 3, 0, 0, 2.4),
      bugs('line', 611, 3, 0, 0, 2.4),
      bugs('line', 657, 3, 0, 0, 2.4),
      trail([[680, 0, 3], [716, 0, 0]]),
      door(724, -7.6, 2.4),
      bugs('vee', 734, 7, 0, 0.6, 2.2),
    ),
    // The page has a raft to itself.
    task('raft', [TASKS[3], TASKS[4]]),

    // Compasses walk through the river like giraffes, and draw while they walk.
    action(
      'compass',
      668,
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
      walls(352, 56, 'stencil', [[hole(-3.6, 0.4, 3.1, 3.1, true), hole(5, -1.8, 2.2, 2.2, true)], [hole(3.6, -0.4, 3.1, 3.1, true), hole(-5, 1.8, 2.2, 2.2, true)]]),
      trail([[312, 0, 0], [342, -3.6, 0.4]]),
      bugs('line', 380, 3, 0, 0, 2.2),
      trail([[414, 3.6, -0.4], [444, 0, 0]]),
      bugs('vee', 432, 7, 0, 0.6, 2.2),
      gem(452, -8, -3.9, true),
      // Somebody has sharpened a pencil: the wind rolls the shavings along.
      crossing(488, 3, 40, { look: 'shaving', radius: 1.9, y: [-3, 0.6, -3], wide: 17, time: 4.4, ahead: 60 }),
      trail([[444, 0, 0], [488, 0, 1.8], [528, 0, -3.2], [568, 0, 1.8], [598, 0, 0]]),
      bugs('line', 508, 3, 0, 0, 2.3),
      bugs('line', 548, 3, 0, 0, 2.3, { armored: true }),
      pair(614, 'compass', { open: 5, far: 2 }),
      trail([[598, 0, 0], [632, 0, 0]]),
      bugs('circle', 640, 7, 0, 0, 2.2),
    ),
    task('compass', TASKS[5]),

    // Bridges of steel: under one, over the next.
    action(
      'nibs',
      456,
      { width: 10.6, height: 6.2, rise: 0, turn: -30, speed: 1.03, say: 'ink.nibs' },
      bugs('vee', 44, 7, 0, 0.6, 2.2),
      nibs(74, 6, 45),
      trail([[36, 0, -1], ...Array.from({ length: 6 }, (_, i): Place => [74 + i * 45, i % 4 < 2 ? -1 : 1, i % 2 ? 3 : -3]), [330, 0, 0]]),
      bugs('line', 96, 3, 0, 0, 2.3),
      bugs('line', 141, 3, 0, 0, 2.3),
      bugs('line', 186, 3, 0, 0, 2.3),
      bugs('line', 231, 3, 0, 0, 2.3),
      bugs('circle', 276, 6, 0, 0, 2.1),
      // The tips snap at whoever comes near.
      jaws(356, 2, 44, { below: 'nib_up', above: 'nib_down', xs: [-6.4, -2.2, 2.2, 6.4], radius: 1.8, open: 3.5, bite: 1.9, period: 3.8, wave: 0.4 }),
      trail([[330, 0, 0], [420, 0, 0]]),
      bugs('line', 378, 3, 0, 0, 2.2),
      bugs('snake', 410, 8, 0, 0.4, 3.8),
    ),
    // And paper that drinks ink.
    action(
      'blotters',
      430,
      { width: 11, height: 6.2, rise: 0, turn: -24, speed: 1.02, say: 'ink.blotter', lines: [{ at: 116, line: 'ink.blotter2' }, { at: 270, line: 'ink.whole' }] },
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
    task('blotters', TASKS[6]),

    // He has jumped into the river like a cannonball. Now it is in a hurry.
    action(
      'flood',
      700,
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
      rain(104, [2.8, -2.8, 2.6], 44, { look: 'bottle', radius: 1.8, top: 2, lane: 4.4 }),
      trail([[58, 0, 1], [90, -1.6, 0]]),
      bugs('line', 126, 3, 0, 0.6, 2.4),
      bugs('line', 170, 3, 0, 0.6, 2.4),
      bars(248, 3, 47, { look: 'pencil', radius: 1.2, y: 2.1, lane: 3, first: -1 }),
      trail([[192, -1.8, 0], [248, 0, 3]]),
      bugs('line', 271, 3, 0, 0, 2.4),
      bugs('line', 318, 3, 0, 0, 2.4),
      jets(390, [-3.6, 3.6, -3.6], 40, { look: 'ink', radius: 1.8, period: 3.2, on: 1.2, wave: 0.42 }),
      trail([[342, 0, 3], [376, 0, 0], [390, 3.2, 0], [430, -3.2, 0], [470, 3.2, 0], [494, 0, 0]]),
      bugs('circle', 410, 6, 0, 0, 2.1),
      bugs('line', 450, 3, 0, 0, 2.3),
      sinking(516, [-3.2, 3.2, -3], 40, { look: 'bottle', radius: 1.8, time: 4.2, ahead: 62, lane: 4.6 }),
      trail([[494, 0, 0], [510, 1.4, 0]]),
      bugs('circle', 536, 6, 0, 0, 2.1),
      bugs('line', 576, 3, 0, 0, 2.3),
      rings([[636, 0, 0]]),
      trail([[596, 1.6, 0], [630, 0, 0]]),
      bugs('snake', 610, 8, 0, 0.6, 4),
      { kind: 'dust', pattern: 'ring', at: 668, count: 14, amp: 3.8 },
      { kind: 'dust', pattern: 'ring', at: 682, count: 14, amp: 3.8 },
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
      760,
      { width: 12, height: 6.6, rise: 0, turn: -40, speed: 0.98, say: 'ink.sea', lines: [{ at: 222, line: 'ink.fish' }, { at: 306, line: 'ink.fish2' }], cues: [{ at: 412, cue: 'whale' }] },
      helix(38, 16, 3.8),
      bugs('vee', 66, 9, 0, 0.6, 2.2),
      slalom(108, 3, 54, { look: 'wax', radius: 2.3, top: 3.4, x: 3.2, lane: 4.4 }),
      trail([[84, 0, 0], [108, -4.4, 0]]),
      bugs('line', 135, 3, 0, 0.4, 2.3),
      bugs('line', 189, 3, 0, 0.4, 2.3),
      rings([[260, 0, 0]]),
      trail([[216, -4.4, 0], [254, 0, 0]]),
      bugs('circle', 238, 6, -1, 0, 2.1),
      // They leap out of the sea and back again.
      crossing(306, 4, 38, { look: 'letter', radius: 1.7, y: -8.6, wide: 13, time: 3.6, high: 10.4, ahead: 58 }),
      trail([[266, 0, 0], [294, 0, -2.4], [306, 0, -3.6], [420, 0, -3.6], [448, 0, 0]]),
      bugs('line', 325, 3, 0, -1.8, 2.4),
      bugs('line', 363, 3, 0, -1.8, 2.4),
      bugs('line', 401, 3, 0, -1.8, 2.4),
      // The largest one has the way to itself.
      gem(482, 0, 5.4),
      { kind: 'dust', pattern: 'ring', at: 464, count: 16, amp: 4.4 },
      { kind: 'dust', pattern: 'ring', at: 486, count: 16, amp: 4.4 },
      bugs('wave', 498, 10, 0, 0, 4.4),
      trail([[448, 0, 0], [550, 0, 0]]),
      jets(578, [-3.6, 3.6, -3.6], 40, { look: 'ink', radius: 2, period: 3.8, on: 1.4, wave: 0.38 }),
      trail([[550, 0, 0], [578, 3.4, 0], [618, -3.4, 0], [658, 3.4, 0], [688, 0, 0]]),
      bugs('line', 598, 3, 0, 0, 2.3),
      bugs('line', 638, 3, 0, 0, 2.3),
      { kind: 'post', at: 702, x: -5.8, radius: 2.4, top: 4, look: 'wax' },
      { kind: 'post', at: 702, x: 5.8, radius: 2.4, top: 2.6, look: 'wax' },
      trail([[688, 0, 0], [724, 0, 0]]),
      bugs('circle', 724, 7, 0, 0, 2.3),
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
      { kind: 'dust', pattern: 'ring', at: 312, count: 16, amp: 4.6 },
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
          262,
          { width: 6.8, height: 4.8, turn: 42, say: 'ink.secret', lines: [{ at: 150, line: 'ink.secret2' }] },
          helix(36, 20, 2.7),
          bugs('snake', 58, 8, 0, 0, 3),
          // The invisible ink: one sees it only from near by.
          hoops([[178, 0, 0], [214, -1.8, 0.5], [250, 1.8, -0.4]], { look: 'unseen', radius: 3.4, thick: 0.55 }),
          adrift(142, [[3.6, 1.4]], 0, { look: 'cork', radius: 1.2, move: { y: 0.6, period: 3.4 } }),
          trail([[96, 0, 0], [170, 0, 0]]),
        ),
        // It gets wider before the answers come: long words would stick in the shelves.
        action('store', 78, { width: 9.8, height: 5.2, turn: 14 }, rings([[28, 0, 0], [56, 0, 0]])),
        task('store', LIBRARY_SECRETS.ink, { width: 9.8, height: 5.2 }),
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
