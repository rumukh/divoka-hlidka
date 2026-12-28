import type { LevelDef, Spawn } from '../types';
import { action, bars, bugs, crossing, door, gem, helix, hole, jets, type Place, pinch, rain, rings, rush, slalom, task, trail, walls } from './kit';
import { LIBRARY_SECRETS, LIBRARY_TASKS } from './kit-library';

const TASKS = LIBRARY_TASKS.blot;

/** A rubber stamp as large as a house. It comes down in front of the bat, and stays where it has landed. */
const stamp = (at: number, x: number, radius = 2.9): Spawn => ({ kind: 'fall', at, x, radius, top: 16, look: 'stamp' });

/** Three stamps in one row that go up and down, one after the other. The way leads under those that are up. */
const press = (at: number, phase: number, way = 1): Spawn[] =>
  [-7, 0, 7].map((x, i): Spawn => ({ kind: 'post', at, x, radius: 2.8, bottom: 0.5, look: 'press', move: { y: 6.1, period: 3.2, phase: phase + (way * i) / 3 } }));

/** A jar that rolls off its shelf and falls across the way. The best place is where it came from. */
const jar = (at: number, side: 1 | -1, high = 5.4): Spawn => ({ kind: 'ball', at, x: side * 15, y: high, radius: 1.9, look: 'jar', cross: { x: -side * 14, y: -6.5, time: 3.2, high: 1.6, ahead: 56 } });

/** Something heavy on a chain, pushed by nobody. */
const swinging = (at: number, look: string, radius: number, far: number, phase: number, x = 0, y = 0): Spawn => ({ kind: 'ball', at, x, y, radius, look, move: { x: far, period: 4.2, phase } });

/** Every other place on the other side. */
const aside = (at: number, count: number, gap: number, x: number, y = 0): Place[] => Array.from({ length: count }, (_, i): Place => [at + i * gap, i % 2 ? -x : x, y]);

/** Flight 4 of the library: through a fountain pen into the den of Captain Kaňka, and up again with all the letters he has drunk. */
export const BLOT: LevelDef = {
  id: 'blot',
  chapter: 'library',
  name: { cs: 'Kaňkovo doupě', en: 'Kaňka’s Den' },
  motto: { cs: 'Tady končí každé ukradené písmeno.', en: 'This is where every stolen letter ends up.' },
  music: 'den',
  par: 20800,
  swift: 248,
  ambience: 'amb_den',
  skills: ['spell.second', 'spell.letters', 'grammar.kinds', 'read.facts', 'read.whole'],
  start: { x: 0, y: 70, z: 0 },
  sections: [
    // The last page of the book, white and empty but for one wet blot. A pen rises out of it, and its nib opens.
    action(
      'page',
      256,
      { width: 11.5, height: 6.2, rise: 0, turn: 0, say: 'blot.start', cues: [{ at: 66, cue: 'nib' }, { at: 70, cue: 'gush' }, { at: 158, cue: 'slit' }] },
      rings([[52, 0, 0], [100, -3.4, 1]]),
      bugs('vee', 76, 7, -1.6, 0.6, 2.2),
      jets(146, [3.8, -3.8], 40, { look: 'inkjet', radius: 1.8, period: 3.2, on: 1.2, phase: 0.1, wave: 0.4 }),
      trail([[104, -3.4, 1], [146, -4, 0], [186, 4, 0], [222, 0, 0], [252, 0, 0]]),
      bugs('line', 124, 3, -1, 0.4, 2.2),
      bugs('line', 166, 3, 0, 0, 2.2),
      bugs('circle', 206, 6, 0, 0.2, 2.2),
    ),
    // Down through the barrel. Ink rises behind the glass, a spring trembles, and the pump never rests.
    action(
      'pen',
      480,
      { width: 10, height: 6, rise: -120, turn: -36, speed: 1.04, say: 'blot.pen' },
      helix(20, 15, 3.6),
      bugs('snake', 34, 8, 0, 0.4, 3.8),
      // The spring: five turns, one after another.
      [84, 100, 116, 132, 148].map((at, i): Spawn => ({ kind: 'hoop', at, x: 0, y: 0, radius: 5.2, thick: 0.7, look: 'coil', move: { y: 0.8, period: 3.4, phase: i * 0.12 } })),
      trail([[66, 0, 0], [166, 0, 0]]),
      bugs('line', 108, 3, 0, 0, 2),
      bugs('line', 140, 3, 0, 0, 2),
      // The pump.
      [206, 248, 290].flatMap((at, i) =>
        [-6.6, -2.2, 2.2, 6.6].map((x, k): Spawn =>
          (i + k) % 2
            ? { kind: 'post', at, x, radius: 2, top: -3.3, look: 'piston', move: { y: 3.1, period: 3.2, phase: i * 0.31 + k * 0.12 } }
            : { kind: 'post', at, x, radius: 2, bottom: 3.3, look: 'piston', move: { y: -3.1, period: 3.2, phase: i * 0.31 + k * 0.12 } },
        ),
      ),
      trail([[166, 0, 0], [312, 0, 0]]),
      bugs('line', 227, 3, 0, 0, 2.2),
      bugs('line', 269, 3, 0, 0, 2.2),
      bugs('vee', 312, 7, 0, 0.6, 2.2),
      // The glass is old, and here and there it leaks.
      jets(350, [0, 0, 0], 34, { look: 'inkjet', from: 'left', y: 2.6, radius: 1.5, period: 3, on: 1.3, wave: 0.4 }).map((jet, i): Spawn => (i % 2 ? { ...jet, from: 'right', y: -2.6 } as Spawn : jet)),
      trail([[318, 0, 0], [350, 0, -3], [384, 0, 3], [418, 0, -3], [446, 0, 0]]),
      bugs('line', 367, 3, 0, 0, 2.2),
      bugs('line', 401, 3, 0, 0, 2.2),
      bugs('circle', 446, 7, 0, 0, 2.3),
    ),
    task('tank', TASKS[0]),

    // The post office of the den. Whatever is stolen gets a stamp, or two, or three.
    action(
      'stamps',
      860,
      { width: 11, height: 6.2, rise: 0, turn: 44, speed: 1.02, say: 'blot.stamps', lines: [{ at: 372, line: 'blot.stamps2' }, { at: 676, line: 'blot.page' }] },
      bugs('vee', 40, 7, 0, 0.6, 2.2),
      // Bum. Bum. Bum. One in a second, left and right and in the middle.
      [[80, -3.8], [112, 3.8], [144, -3.8], [176, 3.8], [208, -3.8]].map(([at, x]) => stamp(at as number, x as number)),
      trail([[36, 0, 0], ...aside(80, 5, 32, 3.7), [232, 0, -1]]),
      bugs('line', 96, 3, 0, 0.4, 2.2),
      bugs('line', 128, 3, 0, 0.4, 2.2),
      bugs('line', 160, 3, 0, 0.4, 2.2),
      bugs('line', 192, 3, 0, 0.4, 2.2),
      // The great press.
      press(250, 0),
      press(294, 0.4, -1),
      press(338, 0.1),
      trail([[232, 0, -1], [250, 0, -4], [338, 0, -4], [366, 0, 0]]),
      bugs('line', 272, 3, 0, -2.6, 2.4),
      bugs('line', 316, 3, 0, -2.6, 2.4),
      gem(372, -8.4, 3.8),
      bugs('snake', 364, 9, 0, 0.6, 4),
      // Belts, over and under each other, and what has fallen off them.
      bars(420, 4, 40, { look: 'belt', radius: 1.2, y: 2.3, lane: 2.9 }),
      trail([[394, 0, 0], [420, 0, -2.9]]),
      bugs('line', 440, 3, 0, 0, 2.4),
      bugs('line', 480, 3, 0, 0, 2.4),
      bugs('line', 520, 3, 0, 0, 2.4),
      crossing(584, 3, 38, { look: 'parcel', radius: 1.8, y: [-1.6, 1.4, -1], wide: 16, time: 3.7, ahead: 60 }),
      trail([[540, 0, 2.9], [566, 2, 0], [584, 4.6, 0], [622, -4.6, 0], [660, 4.6, 0], [684, 0, 0]]),
      bugs('line', 603, 3, 0, 0, 2.3),
      bugs('line', 641, 3, 0, 0, 2.3, { armored: true }),
      // Pigeonholes.
      walls(710, 0, 'pigeonholes', [[hole(-3.4, 0.2, 3.3, 3), hole(5.2, -1, 2.8, 2.5)]]),
      trail([[684, 0, 0], [698, -3.2, 0.2], [720, -3.4, 0.2]]),
      bugs('circle', 728, 6, -1, 0, 2.1),
      // Two, one, two: the last beats come faster.
      [[758, -7.4], [758, 7.4], [796, 3.4], [832, -7.4], [832, 7.4]].map(([at, x]) => stamp(at as number, x as number)),
      trail([[720, -3.4, 0.2], [744, 0, 0], [762, 0, 0], [796, -3.4, 0], [826, 0, 0], [850, 0, 0]]),
      bugs('line', 777, 3, -1.6, 0, 2),
      bugs('line', 814, 3, -1.6, 0, 2),
    ),
    // His bedroom, and what he hides under the pillow.
    task('bed', [TASKS[1], TASKS[2]]),

    // Where the seals are made. The hottest place under the whole library.
    action(
      'wax',
      840,
      { width: 11, height: 6.2, rise: 0, turn: -46, speed: 1.03, say: 'blot.wax', lines: [{ at: 252, line: 'blot.wax2' }] },
      bugs('circle', 44, 6, 0, 0.4, 2.2),
      rain(84, [3.4, -3.4, 3.4, -3.4], 38, { look: 'waxdrop', radius: 1.7, top: 2.2, lane: 6.8 }),
      trail([[36, 0, 0], [84, -3, 0]]),
      bugs('line', 104, 3, 0, 0.6, 2.2),
      bugs('line', 144, 3, 0, 0.6, 2.2),
      bugs('line', 184, 3, 0, 0.6, 2.2),
      bugs('vee', 224, 7, 0, 0.6, 2.2),
      // Curtains.
      walls(258, 48, 'waxfall', [hole(-2.8, 0.2, 3.4, 3), hole(2.8, -0.2, 3.4, 3), [hole(-3.8, 0.4, 3.1, 2.8), hole(4.8, -0.4, 3, 2.7)]]),
      trail([[204, 3, 0], [230, 0, 0], [246, -2.8, 0.2]]),
      bugs('line', 282, 3, 0, 0, 2.2),
      bugs('line', 330, 3, 0, 0, 2.2),
      trail([[360, -3.8, 0.4], [380, 0, 0]]),
      gem(384, 7.8, -3.9),
      bugs('snake', 374, 7, 0, 0.6, 4),
      // The kettles boil over.
      jets(418, [-4, 4, -4], 38, { look: 'wax', radius: 1.8, period: 3.4, on: 1.3, wave: 0.38 }),
      trail([[380, 0, 0], [418, 3.4, 0], [456, -3.4, 0], [494, 3.4, 0], [518, 0, 0]]),
      bugs('line', 437, 3, 0, 0, 2.2),
      bugs('line', 475, 3, 0, 0, 2.2),
      // Seals as large as shields.
      pinch(546, 3, 42, { look: 'seal', radius: 2.6, x: 6.6, close: 1.8, period: 4.6, wave: 0.36 }),
      trail([[518, 0, 0], [546, 0, 0]]),
      bugs('line', 565, 3, 0, 0, 1.9),
      bugs('line', 607, 3, 0, 0, 1.9, { armored: true }),
      bugs('vee', 654, 7, 0, 0.6, 2.2),
      // Sticks that melt over the way, and candles that nobody has put out.
      bars(686, 2, 46, { look: 'waxstick', radius: 1.2, y: 2.7, lane: 2.6, first: -1 }),
      trail([[630, 0, 0], [686, 0, 2.6]]),
      bugs('line', 709, 3, 0, 0, 2.3),
      slalom(772, 2, 40, { look: 'candle', radius: 1.5, top: 3, x: 4, lane: 3.4 }),
      trail([[732, 0, -2.6], [772, -3.4, 0]]),
      bugs('line', 792, 3, 0, 0.6, 2.2),
      trail([[812, 3.4, 0], [832, 0, 0]]),
      bugs('circle', 830, 6, 0, 0.2, 2.2),
    ),
    task('wax', TASKS[3]),

    // The larder: all the letters that are missing in the books.
    action(
      'larder',
      890,
      { width: 11, height: 6.2, rise: 0, turn: 48, speed: 1.02, say: 'blot.larder', lines: [{ at: 176, line: 'blot.larder2' }, { at: 716, line: 'blot.whole' }] },
      bugs('vee', 42, 7, 0, 0.6, 2.2),
      slalom(84, 4, 38, { look: 'ham', radius: 1.7, bottom: -2.3, x: 3, lane: 3.9, move: { x: 0.7, period: 4 } }),
      trail([[36, 0, 0], [84, -3.9, 0]]),
      bugs('line', 103, 3, 0, -0.6, 2.2),
      bugs('line', 141, 3, 0, -0.6, 2.2),
      bugs('line', 179, 3, 0, -0.6, 2.2),
      bars(248, 3, 42, { look: 'sausages', radius: 1.2, y: 2.3, lane: 2.9 }),
      trail([[198, 3.9, 0], [224, 0, 0], [248, 0, -2.9]]),
      bugs('line', 269, 3, 0, 0, 2.4),
      bugs('line', 311, 3, 0, 0, 2.4),
      // Something rolls on the shelves up there.
      jar(368, 1),
      jar(404, -1),
      jar(440, 1, 4.6),
      jar(476, -1),
      trail([[332, 0, -2.9], [350, 3, 0], [368, 4.6, 0], [404, -4.6, 0], [440, 4.6, 0], [476, -4.6, 0], [500, 0, 0]]),
      bugs('line', 386, 3, 0, 0, 2.3),
      bugs('line', 422, 3, 0, 0, 2.3),
      bugs('line', 458, 3, 0, 0, 2.3),
      // The great bottle. Nothing is in the way there: one has to look.
      rings([[520, 0, 0], [566, 2.4, 1]]),
      bugs('snake', 508, 9, 0, 0.6, 4),
      helix(574, 13, 3.6),
      gem(596, 8.2, -3.8, true),
      // Taps that nobody has closed, and corks that nobody can hold.
      jets(644, [-4, 4, -4], 36, { look: 'tap', from: 'roof', radius: 1.6, period: 3.2, on: 1.3, wave: 0.4 }),
      trail([[616, 0, 0], [644, 3.4, 0], [680, -3.4, 0], [716, 3.4, 0], [740, 0, -1]]),
      crossing(662, 2, 36, { look: 'cork', radius: 1.3, y: -7.4, wide: 11, time: 2.4, high: 9.6, ahead: 42 }),
      bugs('line', 698, 3, 0, 0, 2.3),
      // A swing of ladles.
      [764, 802].map((at, i) => swinging(at, 'ladle', 2, 4.6, i * 0.45, 0, 1.2)),
      trail([[740, 0, -1], [764, 0, -3.6], [802, 0, -3.6], [824, 0, 0]]),
      bugs('circle', 783, 6, 0, -1.4, 2.1),
      door(838, 7.4, 1.6),
      trail([[824, 0, 0], [878, 0, 0]]),
      bugs('vee', 846, 5, 0, 0.4, 2.2),
    ),
    // One last quiet room. The door at its end is as round as its owner.
    task('belly', TASKS[4]),

    // The hall. He is at home.
    action(
      'hall',
      620,
      {
        width: 11.6,
        height: 6.4,
        rise: 0,
        turn: -40,
        speed: 1.04,
        say: 'blot.kanka1',
        lines: [{ at: 236, line: 'blot.kanka2' }],
        foe: { who: 'kanka', attacks: [{ at: 62, kind: 'fan', count: 4 }, { at: 134, kind: 'aim', count: 3 }, { at: 308, kind: 'fan', count: 5 }, { at: 464, kind: 'aim', count: 3 }] },
      },
      rings([[46, 0, 0], [96, 0, 1]]),
      bugs('vee', 70, 7, 0, 0.6, 2.2),
      trail([[100, 0, 1], [140, -3.6, 0.4], [178, 3, 0], [206, 1.6, 0]]),
      // The quills of his chandelier do not sit very fast.
      rain(214, [-3.8, 3.8, -3.8], 40, { look: 'quill', radius: 1.2, top: 15, lane: 7 }),
      bugs('circle', 128, 6, -2, 0.4, 2.2),
      bugs('line', 233, 3, 0, 0.4, 2.3),
      bugs('line', 275, 3, 0, 0.4, 2.3),
      trail([[294, 3.2, 0], [328, 0, 0.6]]),
      slalom(368, 3, 42, { look: 'pile', radius: 2, top: 2.4, x: 3.5, lane: 3.8 }),
      trail([[328, 0, 0.6], [368, -3.8, 0]]),
      bugs('line', 389, 3, 0, 0.4, 2.3),
      bugs('line', 431, 3, 0, 0.4, 2.3),
      trail([[452, -3.8, 0], [482, 0, 1]]),
      bugs('snake', 470, 9, 0, 1, 4.2),
      rush(574, [[-4, -3.4], [4, -3.4]], 30, { look: 'blotlet', radius: 1.8, speed: 8 }),
      trail([[482, 0, 1], [544, 2.8, 1.2], [576, -2.8, 1.2], [604, 0, 0]]),
      bugs('vee', 596, 5, 0, 0.6, 2.2),
    ),
    task('hall', TASKS[5], { foe: { who: 'kanka' } }),
    // The floor is not as tight as it looks.
    action(
      'hall',
      620,
      {
        width: 11.6,
        height: 6.4,
        rise: 0,
        turn: 42,
        speed: 1.06,
        say: ['blot.hit1', 'blot.kanka3'],
        lines: [{ at: 322, line: 'blot.charge' }],
        foe: { who: 'kanka', attacks: [{ at: 34, kind: 'aim', count: 2 }, { at: 164, kind: 'spiral', count: 13 }, { at: 412, kind: 'charge' }, { at: 526, kind: 'curtain' }] },
      },
      bugs('circle', 50, 7, 0, 0.6, 2.3),
      jets(106, [-4, 4], 40, { look: 'inkjet', radius: 1.8, period: 3.2, on: 1.3, wave: 0.42 }),
      trail([[40, 0, 0], [106, 3.4, 0], [146, -3.4, 0], [176, 0, 0]]),
      bugs('line', 124, 3, 0, 0, 2.3),
      bugs('snake', 176, 9, 0, 0.6, 4.2),
      trail([[176, 0, 0], [206, -4, 0.6], [240, 0, 0]]),
      // His little ones hop from one puddle into the next.
      crossing(268, 3, 40, { look: 'blotlet', radius: 1.8, y: -6.8, wide: 13, time: 3, high: 7.6, ahead: 48 }),
      trail([[240, 0, 0], [268, 4, -1.4], [308, -4, -1.4], [348, 4, -1.4], [372, 0, 0]]),
      bugs('line', 288, 3, 0, 0.4, 2.3),
      bugs('line', 328, 3, 0, 0.4, 2.3),
      rings([[380, 0, 0]]),
      bugs('vee', 392, 7, 0, 0.6, 2.2),
      trail([[376, 0, 0], [420, 0, 0], [452, 3.6, 0.6], [482, 0, 0]]),
      jets(494, [-6, 6], 0, { look: 'inkjet', radius: 1.9, period: 3.4, on: 1.6, wave: 0 }),
      trail([[482, 0, 0], [516, 0, 0], [552, -3.6, 0], [590, 0, 0]]),
      bugs('wave', 520, 11, 0, 0.4, 4.6),
      helix(580, 10, 3.2),
    ),
    task('hall', TASKS[6], { foe: { who: 'kanka' } }),
    // Everything comes down from up there, and he does not look at the words.
    action(
      'hall',
      620,
      {
        width: 11.6,
        height: 6.4,
        rise: 0,
        turn: -42,
        speed: 1.08,
        say: 'blot.hit2',
        lines: [{ at: 222, line: 'blot.doubt' }, { at: 324, line: 'blot.doubt2' }],
        foe: { who: 'kanka', attacks: [{ at: 28, kind: 'fan', count: 4 }, { at: 190, kind: 'charge' }, { at: 256, kind: 'curtain' }, { at: 414, kind: 'aim', count: 3 }, { at: 546, kind: 'charge' }] },
      },
      bugs('vee', 44, 7, 0, 0.6, 2.2),
      [[94, -4.8], [132, 4.8], [170, -4.8]].map(([at, x]) => stamp(at as number, x as number, 2.6)),
      trail([[38, 0, 0], ...aside(94, 3, 38, 3), [194, 0, 0.6]]),
      bugs('line', 113, 3, 0, 0.6, 2.2),
      bugs('line', 151, 3, 0, 0.6, 2.2),
      rings([[214, 0, 0]]),
      bugs('snake', 206, 9, 0, 0.6, 4.2),
      trail([[196, 0, 0.6], [210, 0, 0]]),
      rush(350, [[-4.4, -3], [4.4, -3], [-4.4, -3]], 40, { look: 'paperball', radius: 1.9, speed: 9 }),
      trail([[218, 0, 0], [282, 2, 0.6], [320, 3, 1], [360, -3, 1], [400, 3, 1], [424, 0, 0]]),
      bugs('circle', 300, 7, 0, 0.6, 2.3),
      bugs('line', 380, 3, 0, 0.6, 2.3, { armored: true }),
      trail([[428, 0, 0], [462, 0, 0.6]]),
      rain(490, [3.8, -3.8], 40, { look: 'quill', radius: 1.2, top: 15, lane: 7 }),
      bugs('line', 510, 3, 0, 0.6, 2.3),
      trail([[534, 3.2, 0], [596, 0, 0]]),
      bugs('vee', 592, 7, 0, 0.6, 2.2),
    ),
    task('hall', TASKS[7], { foe: { who: 'kanka' } }),
    // The fountain runs over.
    action(
      'hall',
      640,
      {
        width: 11.6,
        height: 6.4,
        rise: 0,
        turn: 40,
        speed: 1.12,
        say: 'blot.kanka4',
        lines: [{ at: 512, line: 'blot.hit3' }],
        cues: [{ at: 6, cue: 'gush' }],
        foe: { who: 'kanka', attacks: [{ at: 190, kind: 'curtain' }, { at: 230, kind: 'charge' }, { at: 372, kind: 'spiral', count: 15 }, { at: 498, kind: 'fan', count: 6 }] },
      },
      // The blots attack: always two, and the third place is free.
      [[96, 0], [132, 1], [168, 2]].flatMap(([at, free]) => [-5.4, 0, 5.4].flatMap((x, k): Spawn[] => (k === free ? [] : [{ kind: 'ball', at: (at as number) + 34, x, y: -3, radius: 1.9, look: 'blotlet', rush: 8 }]))),
      trail([[38, 0, 1], [98, -4.6, 0.8], [134, 0, 0.8], [168, 4.6, 0.8], [196, 0, 0.8]]),
      bugs('vee', 48, 7, 0, 1, 2.2),
      bugs('line', 116, 3, -2, 1.2, 2.3),
      bugs('circle', 204, 6, 0, 0.8, 2.2),
      rings([[232, 0, 0]]),
      trail([[200, 0, 0.8], [246, 0, 0], [292, -2.6, 0]]),
      walls(304, 50, 'inkfall', [hole(-2.6, 0, 3.8, 3.3), hole(2.6, 0, 3.8, 3.3)]),
      bugs('line', 329, 3, 0, 0, 2.2),
      trail([[362, 2.6, 0], [394, 0, 0], [430, -2.4, 0], [456, -3.4, 0], [492, 3.4, 0], [518, 0, 0]]),
      bugs('snake', 384, 9, 0, 0.6, 4.2),
      jets(456, [4, -4], 36, { look: 'inkjet', radius: 1.8, period: 3, on: 1.2, wave: 0.42 }),
      bugs('line', 474, 3, 0, 0.4, 2.3),
      // He has stopped, and only looks at her.
      rings([[540, 0, 0.6]]),
      helix(548, 16, 3.6),
      bugs('wave', 556, 9, 0, 0.6, 4.4),
    ),
    task('hall', TASKS[8], { how: 'blot.last', foe: { who: 'kanka' } }),

    // He hangs in the air, slim and shy, and says what nobody knows. Then all the jars open.
    action(
      'free',
      300,
      { width: 12, height: 6.8, rise: 34, turn: 0, speed: 0.94, say: ['blot.win', 'blot.free'], lines: [{ at: 262, line: 'blot.end' }], cues: [{ at: 236, cue: 'letters' }] },
      rings([[56, -3, 0], [110, -4, 0.8]]),
      trail([[60, -3, 0], [106, -4, 0.8]]),
      helix(120, 26, 3.6, -2, 0),
      bugs('circle', 82, 6, -3.4, 0.4, 2.1),
      bugs('vee', 156, 7, -2, 0.6, 2.2),
      trail([[194, -2, 0], [230, 0, 0]]),
      helix(236, 22, 4.6),
    ),
    // Up through the library with them, along the shelves where they belong.
    action(
      'shaft',
      250,
      { width: 11.5, height: 6.8, rise: 176, turn: 0, speed: 1.12 },
      rings([[24, 0, 0], [92, 0, 0], [160, 0, 0]]),
      [44, 60, 76, 112, 128, 144, 180, 196, 212].map((at): Spawn => ({ kind: 'dust', pattern: 'ring', at, count: 16, amp: 4.8 })),
      helix(30, 26, 3.2),
      helix(120, 26, 3.2),
      bugs('snake', 98, 11, 0, 0, 4.4),
      helix(206, 14, 4.4),
    ),
    // And out into the night above the roof.
    action(
      'roof',
      210,
      { width: 13, height: 7.4, rise: 26, turn: 0, speed: 0.96 },
      rings([[30, 0, 0], [96, 0, 1]]),
      helix(36, 40, 5),
      { kind: 'dust', pattern: 'ring', at: 130, count: 18, amp: 5 },
      { kind: 'dust', pattern: 'ring', at: 148, count: 18, amp: 5 },
      { kind: 'dust', pattern: 'ring', at: 166, count: 18, amp: 5 },
    ),
  ],
  secrets: [
    {
      theme: 'cellar',
      sections: [
        action(
          'school',
          262,
          { width: 6.8, height: 4.8, turn: -42, say: 'blot.secret' },
          helix(36, 20, 2.7),
          bugs('snake', 58, 8, 0, 0, 3),
          trail([[100, 0, 0], [136, -2, 0.4], [178, 2, -0.2], [220, 0, 0]]),
          bugs('circle', 158, 6, 0, 0.2, 1.8),
          { kind: 'dust', pattern: 'ring', at: 226, count: 14, amp: 3 },
          bugs('line', 246, 4, 0, 0, 1.9),
        ),
        // It gets wider before the answers come: long words would stick in the walls.
        action('school', 78, { width: 9.8, height: 5.2, turn: -14 }, rings([[22, 0, 0], [54, 0, 0]])),
        task('school', LIBRARY_SECRETS.blot, { width: 9.8, height: 5.2 }),
        action(
          'school',
          190,
          { width: 6.8, height: 4.8, turn: 48 },
          [40, 60, 80].map((at): Spawn => ({ kind: 'dust', pattern: 'ring', at, count: 14, amp: 3 })),
          helix(92, 26, 2.4),
        ),
      ],
    },
  ],
};
