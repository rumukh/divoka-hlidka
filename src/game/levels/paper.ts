import type { Hole, LevelDef, Motion, Spawn } from '../types';
import { action, bars, bugs, crossing, door, gem, helix, hole, hoops, type Place, rain, rings, rush, slalom, task, trail } from './kit';
import { LIBRARY_SECRETS, LIBRARY_TASKS } from './kit-library';

const TASKS = LIBRARY_TASKS.paper;

/** Every other place on the other side: where the stardust goes around things that come from the right and the left in turn. */
const aside = (at: number, count: number, gap: number, x: number, y = 0, first = 1): Place[] => Array.from({ length: count }, (_, i): Place => [at + i * gap, first * (i % 2 ? -x : x), y]);

/**
 * A pair of scissors as wide as the way. Their screw is outside of it, 15 units from the middle, and the blades
 * open like a mouth: narrow beside the screw, wide at the points. Each blade is eight posts that move as far as
 * the steel does there. Nobody can wait in flight, so near the points there is always room to get through.
 * `side`: where the screw is, +1 = right.
 */
export const SHEARS = { screw: 15, slope: 0.165, open: 0.1, xs: [-9.1, -6.5, -3.9, -1.3, 1.3, 3.9, 6.5, 9.1] } as const;
function shears(at: number, side: 1 | -1, phase: number, period = 3.4): Spawn[] {
  return [
    ...SHEARS.xs.flatMap((x): Spawn[] => {
      const d = Math.abs(x - side * SHEARS.screw);
      const move = (k: number): Motion => ({ y: k * d * SHEARS.open, period, phase });
      return [
        { kind: 'post', at, x, radius: 1.3, top: -d * SHEARS.slope, look: 'scissors', move: move(-1) },
        { kind: 'post', at, x, radius: 1.3, bottom: d * SHEARS.slope, look: 'scissors', move: move(1) },
      ];
    }),
    ...trail([[at - 14, -side * 4.6, 0], [at + 14, -side * 4.6, 0]]),
  ];
}

/** Two hedges on pull tabs that close and open again. */
const hedges = (at: number, phase: number, period = 4.4): Spawn[] => [-1, 1].flatMap((side) => [5.8, 9.6].map((x): Spawn => ({ kind: 'post', at, x: side * x, radius: 2, look: 'hedge', move: { x: side * 2.4, period, phase } })));

/** A figure that slides to and fro in a slit of the page. */
const slider = (at: number, look: string, far: number, phase: number, period = 4.4, x = 0): Spawn => ({ kind: 'post', at, x, radius: look === 'stork' ? 1.45 : 1.8, top: 2.2, look, move: { x: far, period, phase } });

/** Three hills that jump up side by side: over them. Three clouds that come down: under them. */
const hills = (at: number, top = -0.8): Spawn[] => [-6.8, 0, 6.8].map((x): Spawn => ({ kind: 'post', at, x, radius: 3.4, top, look: 'mound' }));
const clouds = (at: number, bottom = 0.8): Spawn[] => [-6.8, 0, 6.8].map((x): Spawn => ({ kind: 'post', at, x, radius: 3.4, bottom, look: 'cloudlet' }));

/** The jaws of a wolf that snap from one side. They do not reach to the other one. */
function wolf(at: number, side: 1 | -1, phase: number, period = 3.4): Spawn[] {
  const reach = side < 0 ? { right: 3 } : { left: -3 };
  return [1, -1].map((k): Spawn => ({ kind: 'beam', at, y: k * 2.5, radius: 1.4, look: 'wolf', ...reach, move: { y: k * 1.9, period, phase } }));
}

/** A dragon that winds across the way: head, body and tail, each link after the other. */
function serpent(at: number, side: 1 | -1, y: number): Spawn[] {
  return Array.from({ length: 9 }, (_, i): Spawn => {
    const x = side * (16 + i * 2.7);
    const high = y + 2 * Math.sin(i * 0.85 + 0.5);
    return { kind: 'ball', at, x, y: high, radius: 1.5, look: 'serpent', cross: { x: x - side * 56, y: high, time: 5.4, ahead: 84 } };
  });
}

/** A pinwheel on a stick. */
const pinwheel = (at: number, x: number, o: { y?: number; long?: number; speed?: number; phase?: number } = {}): Spawn[] => {
  const { y = 0, long = 5.4, speed = 0.18, phase = 0 } = o;
  return [
    { kind: 'rotor', at, x, y, arms: 4, long, radius: 0.8, speed, look: 'pinwheel', phase },
    { kind: 'post', at: at + 0.6, x, radius: 0.5, top: y - 0.6, look: 'stick' },
  ];
};

/** Figures that are cut out of a page as large as the world. What one can fly through is made of rounds, the scissors go around them. */
export const FIGURES: Readonly<Record<string, readonly Hole[]>> = {
  cut_moon: [hole(-3.1, 0, 2.1, 2.5, true), hole(-2, 3, 2.1, 1.7, true), hole(-2, -3, 2.1, 1.7, true)],
  cut_star: [hole(0, 0, 2.9, 2.7, true)],
  cut_leaf: [hole(0, 0, 2.5, 4.2, true)],
  cut_bat: [hole(0, 0, 2.7, 2, true), hole(-3.9, 0.5, 2, 1.4, true), hole(3.9, 0.5, 2, 1.4, true)],
};
type Turning = readonly [at: number, look: keyof typeof FIGURES, x: number, y?: number];

/** Pages that are turned: each stands up in front of the hero, and he goes through its figure. */
function pages(list: readonly Turning[]): Spawn[] {
  return [
    ...list.map(([at, look, x, y = 0]): Spawn => ({ kind: 'wall', at, look: look as string, holes: (FIGURES[look] as readonly Hole[]).map((h) => ({ ...h, x: h.x + x, y: h.y + y })) })),
    ...trail(list.flatMap(([at, look, x, y = 0]): Place[] => {
      const { x: hx, y: hy } = (FIGURES[look] as readonly Hole[])[0] as Hole;
      return [[at - 9, hx + x, hy + y], [at + 9, hx + x, hy + y]];
    })),
  ];
}
/** A moment before each of them: when it rises most quickly. */
const turning = (list: readonly Turning[], before: number): { at: number; cue: string }[] => list.map(([at]) => ({ at: Math.max(2, at - before), cue: 'turn' }));

const GREAT: readonly Turning[] = [[200, 'cut_moon', 2.4], [248, 'cut_star', -2.4], [296, 'cut_leaf', 2.6], [344, 'cut_bat', 0]];
const LEAFED: readonly Turning[] = [[122, 'cut_leaf', -2.4], [214, 'cut_moon', 2], [300, 'cut_bat', 0, 0.4], [380, 'cut_star', 2.8], [452, 'cut_leaf', -2], [518, 'cut_star', -2.2], [578, 'cut_bat', 0]];
const LAST: readonly Turning[] = [[188, 'cut_bat', 0]];

/** Flight 3 of the library: a pop-up book as large as a hill. A world of paper unfolds out of it, page after page. */
export const PAPER: LevelDef = {
  id: 'paper',
  chapter: 'library',
  name: { cs: 'Papírový les', en: 'The Paper Forest' },
  motto: { cs: 'Rozevře se, až kolem poletíš.', en: 'It unfolds as you fly by.' },
  music: 'paper',
  par: 23850,
  swift: 254,
  ambience: 'amb_paper',
  skills: ['spell.second', 'grammar.kinds', 'words.family', 'read.facts', 'read.whole'],
  start: { x: 0, y: 94, z: 0 },
  sections: [
    // From the shore of the sea of ink up to a closed book. Its clasp springs open.
    action(
      'shore',
      240,
      { width: 11, height: 6, rise: -40, say: 'paper.start', cues: [{ at: 136, cue: 'clasp' }, { at: 148, cue: 'open' }] },
      rings([[46, 0, 0], [94, -4, 1], [142, 4, 0]]),
      bugs('vee', 70, 7, -2, 0.6, 2.2),
      bugs('circle', 118, 6, 0, 0.6, 2.2),
      trail([[148, 4, 0], [196, -2, 0.6], [238, 0, 0]]),
      bugs('snake', 168, 11, 0, 0.6, 4.2),
    ),
    // Over the open book. The first tree jumps out of it, and then all the others.
    action(
      'cover',
      330,
      { width: 11, height: 6.2, rise: 0, lines: [{ at: 74, line: 'paper.open' }], cues: [{ at: 58, cue: 'land' }, { at: 72, cue: 'unfold' }, { at: 100, cue: 'unfold' }, { at: 126, cue: 'unfold' }] },
      rings([[24, 0, 0]]),
      bugs('vee', 48, 9, 0, 0.6, 2.2),
      helix(66, 18, 3.6),
      slalom(150, 4, 42, { look: 'papertree', radius: 1.6, x: 2.8, lane: 4.2, first: -1 }),
      trail([[120, 0, 0], [150, 4.2, 0]]),
      bugs('line', 171, 3, 0, 0.4, 2.3),
      bugs('line', 213, 3, 0, 0.4, 2.3),
      bugs('line', 255, 3, 0, 0.4, 2.3),
      trail([[276, -4.2, 0], [304, 0, 0]]),
      rings([[306, 0, 0]]),
    ),
    task('meadow', TASKS[0]),

    // A meadow in rows, like a stage. Flowers open, hills jump up, clouds come down on their strings.
    action(
      'meadow',
      390,
      { width: 11, height: 6.2, rise: 0, turn: -44, speed: 1.02, say: 'paper.meadow' },
      bugs('circle', 44, 6, 0, 0.4, 2.2),
      slalom(70, 4, 37, { look: 'bloom', radius: 1.7, top: 2.8, x: 3, lane: 4.3 }),
      trail([[36, 0, 0], [70, -4.3, 0]]),
      bugs('line', 88, 3, 0, 0.6, 2.3),
      bugs('line', 125, 3, 0, 0.6, 2.3),
      bugs('line', 162, 3, 0, 0.6, 2.3),
      trail([[185, 4.3, 0], [212, 0, 0]]),
      gem(204, 7.8, 3.8),
      bugs('vee', 208, 7, 0, 0.6, 2.2),
      hills(248),
      clouds(288),
      hills(328),
      trail([[220, 0, 0], [240, 0, 3.4], [256, 0, 3.4], [280, 0, -3.4], [296, 0, -3.4], [320, 0, 3.4], [336, 0, 3.4], [366, 0, 0]]),
      bugs('line', 268, 3, 0, 0, 2.4),
      bugs('line', 308, 3, 0, 0, 2.4),
      bugs('snake', 344, 8, 0, 0.6, 4),
    ),
    // The wood. Trees stand up left, right and across the way.
    action(
      'woods',
      440,
      { width: 10.8, height: 6.2, rise: 0, turn: 42, speed: 1.02, say: 'paper.woods' },
      slalom(52, 5, 38, { look: 'papertree', radius: 1.6, x: 2.8, lane: 4.2, first: -1 }),
      trail([[24, 0, 0], [52, 4.2, 0]]),
      bugs('line', 71, 3, 0, 0.4, 2.3),
      bugs('line', 109, 3, 0, 0.4, 2.3),
      bugs('line', 147, 3, 0, 0.4, 2.3),
      bugs('circle', 185, 6, 0, 0.4, 2.1),
      trail([[204, 4.2, 0], [232, 0, 0]]),
      bugs('vee', 230, 7, 0, 0.6, 2.2),
      bars(266, 3, 42, { look: 'bough', radius: 1.2, y: 1.8, lane: 3 }),
      trail([[232, 0, 0], [266, 0, -3]]),
      bugs('line', 287, 3, 0, 0, 2.4),
      bugs('line', 329, 3, 0, 0, 2.4),
      trail([[350, 0, -3], [380, 0, 0]]),
      // Two that stand side by side, and one in the middle.
      [-5.4, 5.4].map((x): Spawn => ({ kind: 'post', at: 388, x, radius: 1.8, look: 'papertree' })),
      { kind: 'post', at: 427, x: 0.6, radius: 1.8, look: 'papertree' },
      trail([[380, 0, 0], [392, 0, 0], [424, -4.4, 0], [438, -3, 0]]),
      bugs('snake', 398, 7, -3.6, 0.6, 2.6),
    ),
    task('woods', TASKS[1]),

    // Somebody has let the scissors loose.
    action(
      'cut',
      750,
      { width: 10.4, height: 6.2, rise: 0, turn: -50, speed: 1.02, say: 'paper.scissors', lines: [{ at: 322, line: 'paper.captain' }] },
      bugs('circle', 44, 6, 0, 0.4, 2.2),
      shears(84, -1, 0),
      shears(130, 1, 0.3),
      shears(176, -1, 0.6),
      trail([[40, 0, 0], [70, 4.6, 0]]),
      trail([[98, 4.6, 0], [116, -4.6, 0]]),
      trail([[144, -4.6, 0], [162, 4.6, 0]]),
      bugs('line', 107, 3, 0, 0, 2.2),
      bugs('line', 153, 3, 0, 0, 2.2),
      trail([[190, 4.6, 0], [222, 0, 0]]),
      bugs('vee', 214, 7, 0, 0.6, 2.2),
      rain(256, [2.8, -2.8, 2.6], 40, { look: 'knife', radius: 1.5, top: 2.2, lane: 4.4 }),
      trail([[222, 0, 0], [256, -1.6, 0]]),
      bugs('line', 276, 3, 0, 0.4, 2.3),
      bugs('line', 316, 3, 0, 0.4, 2.3),
      trail([[336, -1.8, 0], [364, 0, 0]]),
      bugs('line', 366, 3, 0, 1.4, 4.4, { gun: true }),
      bugs('line', 392, 4, 0, -0.4, 2.6, { armored: true }),
      trail([[364, 0, 0], [394, 0, 2.6], [420, 0, 0]]),
      door(424, 7.2, 2.6),
      bars(456, 3, 47, { look: 'garland', radius: 1.2, y: 1.7, lane: 3.1, move: { y: 1, period: 3.6 } }),
      trail([[420, 0, 0], [456, 0, -3.1]]),
      bugs('line', 480, 3, 0, 0, 2.4),
      bugs('line', 527, 3, 0, 0, 2.4),
      trail([[554, 0, -3.1], [576, 0, 0]]),
      gem(568, -8, -4, true),
      bugs('snake', 562, 8, 0, 0.4, 4),
      shears(612, 1, 0.1, 3.2),
      shears(656, -1, 0.55, 3.2),
      trail([[576, 0, 0], [598, -4.6, 0]]),
      trail([[626, -4.6, 0], [642, 4.6, 0]]),
      { kind: 'fall', at: 700, x: -3, radius: 1.5, top: 2.2, look: 'knife' },
      trail([[670, 4.6, 0], [700, 2.4, 0], [736, 0, 0]]),
      bugs('line', 634, 3, 0, 0, 2.2),
      bugs('line', 680, 3, 1.4, 0, 2.2, { armored: true }),
      bugs('circle', 722, 6, 0, 0.2, 2.2),
    ),
    task('cut', TASKS[2]),

    // A garden on pull tabs: whatever is printed with an arrow slides to and fro.
    action(
      'garden',
      590,
      { width: 10.6, height: 6.2, rise: 0, turn: 46, speed: 1.02, lines: [{ at: 426, line: 'paper.page' }] },
      bugs('vee', 40, 7, 0, 0.6, 2.2),
      slider(72, 'scarecrow', 4.4, 0),
      slider(114, 'stork', -4.4, 0.3),
      slider(156, 'scarecrow', 4.4, 0.55),
      trail([[36, 0, 0], [58, 4.4, 2], [72, 4.4, 2.4], [114, -4.4, 2.4], [156, 4.4, 2.4], [186, 0, 0]]),
      bugs('line', 93, 3, 0, 1, 2.3),
      bugs('line', 135, 3, 0, 1, 2.3),
      bugs('circle', 188, 6, 0, 0.4, 2.2),
      bars(222, 3, 48, { look: 'washing', radius: 1.3, y: 1.9, lane: 3.2, first: -1 }),
      trail([[186, 0, 0], [222, 0, 3.1]]),
      bugs('line', 246, 3, 0, 0, 2.4),
      bugs('line', 294, 3, 0, 0, 2.4),
      trail([[322, 0, 3.2], [344, 0, 0]]),
      [358, 402, 446].flatMap((at, i) => hedges(at, i * 0.34)),
      trail([[344, 0, 0], [470, 0, 0]]),
      bugs('vee', 334, 7, 0, 0.6, 2.2),
      bugs('line', 380, 3, 0, 0, 1.9),
      bugs('line', 424, 3, 0, 0, 1.9),
      slider(500, 'stork', 4.6, 0.2, 4),
      { kind: 'beam', at: 540, y: 1.9, radius: 1.3, look: 'washing' },
      trail([[470, 0, 0], [500, -4.4, 2], [524, 0, -1], [540, 0, -3], [566, 0, 0]]),
      bugs('line', 478, 3, 0, 0.4, 2.4),
      bugs('line', 520, 3, 0, 0, 2.4, { armored: true }),
      bugs('circle', 566, 6, 0, 0.2, 2.2),
    ),
    // Between two trees hangs a page of the Book of Nights.
    task('garden', [TASKS[3], TASKS[4]]),

    // Over a sea of paper clouds. Squadrons of planes, cranes, and a dragon that turns in the wind.
    action(
      'clouds',
      720,
      { width: 11.2, height: 6.4, rise: 0, turn: -48, speed: 1.03, say: 'paper.planes', lines: [{ at: 128, line: 'paper.planes2' }] },
      bugs('circle', 42, 6, 0, 0.4, 2.2),
      rush(118, [[-3.4, 0.4], [3.2, -0.4], [-0.4, 0.4]], 26, { look: 'plane', radius: 1.4, speed: 15 }),
      trail([[30, 0, 0], [66, 0, 0], [80, 3.2, 0], [100, -3, 0], [120, 3.8, 0], [150, 0, 0]]),
      bugs('line', 96, 3, 0, 0, 2.3),
      bugs('vee', 148, 7, 0, 0.6, 2.2),
      rush(222, [[-5, 0], [5, 0]], 0, { look: 'plane', radius: 1.4, speed: 15 }),
      rush(252, [[0, 2.6], [0, -2.6]], 0, { look: 'plane', radius: 1.4, speed: 15 }),
      rush(290, [[-5, 2], [0, -1.6], [5, 2]], 0, { look: 'plane', radius: 1.4, speed: 15 }),
      trail([[150, 0, 0], [186, 0, 0], [206, 4.6, 0], [222, 4.6, 0], [246, 0, 2.6], [262, 0, 2.6], [292, 0, 0]]),
      bugs('line', 196, 3, 0, 0, 2),
      bugs('line', 238, 3, 2, 1, 2),
      bugs('snake', 268, 9, 0, 0.6, 4.2),
      crossing(352, 4, 46, { look: 'crane', radius: 2, y: [0, -1.4, 1, -0.4], wide: 18, time: 4.6, high: 1.6, ahead: 62 }),
      trail([[292, 0, 0], [326, 0, 0], ...aside(352, 4, 46, 4), [514, 0, 0]]),
      bugs('line', 375, 3, 0, 0, 2.3),
      bugs('circle', 421, 6, 0, 0.2, 2.1),
      bugs('line', 467, 3, 0, 0, 2.3),
      bugs('vee', 512, 7, 0, 0.6, 2.2),
      hoops([[546, 0, 0], [592, 0, 0], [638, 0, 0]], { look: 'dragon', radius: 4, thick: 0.8, move: { x: 2.2, y: 0.8, period: 5 } }),
      trail([[514, 0, 0], [660, 0, 0]]),
      bugs('circle', 569, 6, 0, 0, 2),
      bugs('circle', 615, 6, 0, 0, 2),
      bugs('snake', 662, 9, 0, 0.4, 4),
      helix(676, 13, 3.4),
    ),
    task('clouds', TASKS[5]),

    // The page turns. It is as large as the world, and there are figures cut out of it.
    action(
      'turn',
      400,
      { width: 11, height: 6.2, rise: 0, lines: [{ at: 38, line: 'paper.turn' }, { at: 354, line: 'paper.turn2' }], cues: turning(GREAT, 118) },
      rings([[44, 0, 0], [96, 0, 0]]),
      bugs('vee', 68, 9, 0, 0.6, 2.2),
      bugs('circle', 122, 7, 0, 0.2, 2.3),
      trail([[102, 0, 0], [186, -0.7, 0]]),
      bugs('line', 160, 3, 0, 0.4, 2.3),
      pages(GREAT),
      bugs('line', 224, 3, -1.4, 0, 1.8),
      bugs('line', 272, 3, 0, 0, 1.8),
      bugs('line', 320, 3, 1.4, 0, 1.8),
      { kind: 'dust', pattern: 'ring', at: 376, count: 14, amp: 3.8 },
    ),
    // And behind it is a fair.
    action(
      'fair',
      560,
      { width: 11.2, height: 6.4, rise: 0, turn: 46, speed: 1.03, lines: [{ at: 34, line: 'paper.mills' }, { at: 396, line: 'paper.whole' }] },
      rings([[24, 0, 0]]),
      pinwheel(70, -3.8, { phase: 0.05 }),
      pinwheel(114, 3.8, { speed: -0.18, phase: 0.2 }),
      pinwheel(158, -3.6, { speed: 0.2, phase: 0.4 }),
      trail([[30, 0, 0], [62, 5.6, 0], [78, 5.6, 0], [106, -5.6, 0], [122, -5.6, 0], [150, 5.6, 0], [166, 5.6, 0], [190, 0, 0]]),
      bugs('line', 92, 3, 0, 0, 2.4),
      bugs('line', 136, 3, 0, 0, 2.4),
      bugs('vee', 186, 7, 0, 0.6, 2.2),
      [218, 260].flatMap((at, i) => [...pinwheel(at, -7.2, { long: 4.4, speed: 0.2, phase: i * 0.13 }), ...pinwheel(at, 7.2, { long: 4.4, speed: -0.2, phase: 0.25 + i * 0.13 })]),
      trail([[190, 0, 0], [282, 0, 0]]),
      bugs('line', 239, 3, 0, 0, 1.9),
      bugs('circle', 284, 6, 0, 0.2, 2.1),
      hoops([[316, 0, 0], [360, 0, 0]], { look: 'lampions', radius: 3.8, thick: 0.75, move: { x: 3, period: 4.2 } }),
      trail([[282, 0, 0], [376, 0, 0]]),
      bugs('circle', 338, 6, 0, 0, 2),
      [408, 446, 484].map((at, i): Spawn => ({ kind: 'post', at, x: 0, radius: 1.8, bottom: -2.4, look: 'horse', move: { x: 5, period: 4.8, phase: i * 0.36 } })),
      trail([[376, 0, 0], [392, 0, -2], [408, 0, -4.6], [484, 0, -4.6], [512, 0, 0]]),
      bugs('line', 427, 3, 0, -2, 2.4),
      bugs('line', 465, 3, 0, -2, 2.4),
      bugs('snake', 500, 10, 0, 0.6, 4.4),
    ),
    task('fair', TASKS[6]),

    // Black card, pricked with a pin. Shadows come out from behind the hills.
    action(
      'night',
      740,
      { width: 11, height: 6.3, rise: 0, turn: -50, speed: 1.02, say: 'paper.night', lines: [{ at: 150, line: 'paper.shadows' }] },
      helix(36, 12, 3.4),
      slalom(76, 3, 40, { look: 'blackpine', radius: 1.6, top: 3, x: 2.8, lane: 4.2 }),
      trail([[70, 0, 0], [76, -4.2, 0]]),
      bugs('line', 96, 3, 0, 0.6, 2.3),
      bugs('line', 136, 3, 0, 0.6, 2.3),
      trail([[156, -4.2, 0], [184, 0, 0]]),
      bugs('vee', 182, 7, 0, 0.6, 2.2),
      wolf(218, -1, 0),
      wolf(272, 1, 0.4),
      wolf(326, -1, 0.75),
      trail([[184, 0, 0], [206, 5.4, 0], [226, 5.4, 0], [260, -5.4, 0], [280, -5.4, 0], [314, 5.4, 0], [334, 5.4, 0], [354, 0, 0]]),
      bugs('line', 245, 3, 0, 0, 2.2),
      bugs('line', 299, 3, 0, 0, 2.2),
      serpent(390, 1, -0.6),
      serpent(440, -1, 0.6),
      trail([[354, 0, 0], [378, 0, 4.4], [450, 0, 4.6], [472, 0, 0]]),
      bugs('line', 358, 4, 0, 0.6, 2.4),
      bugs('line', 415, 3, 0, 2.6, 2.4),
      bugs('snake', 456, 9, 0, 0.4, 4),
      crossing(512, 3, 42, { look: 'rabbit', radius: 2.4, y: -4.6, wide: 16, time: 3.6, high: 7.4, ahead: 58 }),
      trail([[472, 0, 0], [504, 0, 0], [512, 4.6, 0], [554, -4.6, 0], [596, 4.6, 0], [624, 0, 0]]),
      gem(574, 0, 5.4),
      bugs('line', 533, 3, 0, 0, 2.3),
      bugs('line', 575, 3, 0, 0, 2.3, { armored: true }),
      wolf(650, -1, 0.2, 3.2),
      wolf(704, 1, 0.6, 3.2),
      trail([[624, 0, 0], [640, 5.4, 0], [658, 5.4, 0], [692, -5.4, 0], [712, -5.4, 0], [734, 0, 0]]),
      bugs('line', 677, 3, 0, 0, 2.2),
      bugs('circle', 722, 6, 0, 0.2, 2.2),
    ),
    task('night', TASKS[7]),

    // Somebody leafs through the book. One world after another goes by.
    action(
      'leafing',
      760,
      { width: 11, height: 6.3, rise: 0, speed: 1.05, say: 'paper.wind', lines: [{ at: 330, line: 'paper.kanka' }], cues: turning(LEAFED, 92), wind: { x: 4.6, gust: 0.9, period: 4.6 } },
      bugs('circle', 46, 6, 0, 0.2, 2.2),
      pages(LEAFED),
      trail([[36, 0, 0], [84, 0, 0], [112, -2.4, 0]]),
      bugs('line', 84, 3, 0, 0, 2.3),
      crossing(168, 1, 0, { look: 'loose', radius: 1.8, y: 2.4, wide: 17, time: 4, high: 1.2, ahead: 60, first: -1 }),
      crossing(257, 1, 0, { look: 'loose', radius: 1.8, y: -2.6, wide: 17, time: 4, high: 1.2, ahead: 60 }),
      bugs('line', 146, 3, 0, 0, 2),
      bugs('line', 236, 3, 0, 0.4, 2),
      bugs('line', 340, 3, 1.4, 0, 2),
      bugs('line', 416, 3, 0, 0, 2),
      bugs('line', 486, 3, -2, 0, 1.8),
      bugs('line', 548, 3, -1, 0, 1.8),
      trail([[588, 0, 0], [620, 0, 0]]),
      rush(676, [[-3.4, 0], [3.2, 0.6], [-0.4, -0.6]], 24, { look: 'loose', radius: 1.8, speed: 9 }),
      bugs('vee', 606, 7, 0, 0.6, 2.2),
      bugs('line', 650, 3, 0, 0, 2.2, { armored: true }),
      trail([[620, 0, 0], [634, 3.4, 0], [656, -3.4, 0], [680, 3.4, 0], [712, 0, 0]]),
      bugs('snake', 696, 9, 0, 0.4, 4),
    ),
    task('still', TASKS[8]),

    // The last page is white. Nearly.
    action(
      'blank',
      480,
      { width: 12, height: 6.8, rise: 0, lines: [{ at: 210, line: 'paper.end' }], cues: [...turning(LAST, 118), { at: 212, cue: 'blot' }] },
      rings([[48, 0, 0], [104, 0, 0]]),
      bugs('vee', 74, 9, 0, 0.6, 2.2),
      bugs('circle', 132, 7, 0, 0.2, 2.3),
      trail([[110, 0, 0], [180, 0, 0]]),
      pages(LAST),
      helix(214, 34, 4.4),
      bugs('snake', 232, 12, 0, 0.4, 4.8),
      rings([[322, 0, 0]]),
      { kind: 'dust', pattern: 'ring', at: 352, count: 16, amp: 4.4 },
      { kind: 'dust', pattern: 'ring', at: 376, count: 16, amp: 4.4 },
      { kind: 'dust', pattern: 'ring', at: 400, count: 16, amp: 4.4 },
    ),
  ],
  secrets: [
    {
      theme: 'cloud',
      sections: [
        action(
          'snippets',
          240,
          { width: 7, height: 4.8, turn: 42, say: 'paper.secret' },
          helix(36, 22, 2.7),
          bugs('snake', 60, 8, 0, 0, 3),
          rings([[128, 0, 0], [172, -2, 0.6], [216, 2, -0.4]]),
        ),
        // It gets wider before the answers come: long words would cover each other.
        action('snippets', 80, { width: 9.8, height: 5.2, turn: 14 }, rings([[20, 0, 0]]), { kind: 'dust', pattern: 'ring', at: 48, count: 14, amp: 3 }),
        task('snippets', LIBRARY_SECRETS.paper, { width: 9.8, height: 5.2 }),
        action(
          'snippets',
          190,
          { width: 7, height: 4.8, turn: -46 },
          [40, 60, 80].map((at): Spawn => ({ kind: 'dust', pattern: 'ring', at, count: 14, amp: 3 })),
          helix(92, 26, 2.4),
        ),
      ],
    },
  ],
};
