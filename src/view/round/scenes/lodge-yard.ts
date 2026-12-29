import * as THREE from 'three';

import type { Point, Tone } from '../../mesher';
import { useClimate } from '../../surface';
import { tone } from '../shapes';
import { SNOWY } from '../winter-trees';
import { masonry } from './lodge-furniture';
import { type Bench, box, BRASS, CREAM, curved, DARK, each, flames, IRON, made, mix, nth, PINE, RED, STONES, TAU } from './lodge-kit';
import type { Steed } from './lodge-ride';
import type { LodgeSite } from './lodge-site';

/** Out in the snow at last: the house from outside with all its windows lit, lanterns along the drive, and the gate. */

const LIT = [tone('#b8762c'), tone('#a8641f'), tone('#c88a3c')] as const;
const TIMBER = [tone('#5a3622'), tone('#6c4229'), tone('#472a1a'), tone('#7e5034')] as const;

/** A window with light behind it. */
function lit(bench: Bench, x: number, y: number, wide: number, tall: number, kind: number): void {
  const wood = bench('wood');
  bench('glow').quad([[x - wide / 2, y, 0.1], [x + wide / 2, y, 0.1], [x + wide / 2, y + tall, 0.1], [x - wide / 2, y + tall, 0.1]], nth(LIT, kind));
  for (const s of [-1, 1]) {
    box(wood, x + s * (wide / 2 + 0.24), y - 0.3, y + tall + 0.3, 0.2, 0.5, 0.5, PINE[2] as Tone, 0.08, s);
    // Shutters with hearts.
    box(wood, x + s * (wide / 2 + 1.1), y, y + tall, 0.16, 1.2, 0.26, nth([RED[0], tone('#2f5a44')] as Tone[], kind), 0.08, s + 2);
    bench('skin').ball(x + s * (wide / 2 + 1.1), y + tall * 0.62, 0.3, [0.2, 0.22, 0.04], CREAM[1] as Tone, 8, 6);
  }
  box(wood, x, y - 0.5, y - 0.1, 0.5, wide + 1.6, 1.1, PINE[0] as Tone, 0.1);
  box(wood, x, y + tall + 0.1, y + tall + 0.6, 0.4, wide + 1.2, 0.9, PINE[2] as Tone, 0.1, 3);
  for (const k of each(Math.max(1, Math.round(wide / 1.8)) - 1)) box(wood, x - wide / 2 + ((k + 1) * wide) / Math.round(wide / 1.8), y, y + tall, 0.2, 0.16, 0.16, PINE[2] as Tone, 0.03);
  for (const k of each(Math.round(tall / 2) - 1)) box(wood, x, y + ((k + 1) * tall) / Math.round(tall / 2) - 0.08, y + ((k + 1) * tall) / Math.round(tall / 2) + 0.08, 0.2, wide, 0.16, PINE[2] as Tone, 0.03);
}

/** Half a roof: from the eaves up to the ridge, along X. */
function roof(bench: Bench, x0: number, x1: number, low: number, high: number, front: number, back: number): void {
  const wood = bench('wood');
  const rows = 9;
  for (const i of each(rows)) {
    const [k0, k1] = [i / rows, (i + 1) / rows];
    const [y0, y1, z0, z1] = [mix(low, high, k0), mix(low, high, k1), mix(front, back, k0), mix(front, back, k1)];
    const count = Math.round((x1 - x0) / 9);
    for (const j of each(count)) {
      const [a, b] = [mix(x0, x1, j / count), mix(x0, x1, (j + 1) / count)];
      wood.quad([[a, y0 + 0.3, z0 + 0.25], [b, y0 + 0.3, z0 + 0.25], [b, y1 + 0.06, z1], [a, y1 + 0.06, z1]], nth(TIMBER, i + j * 2), 0.9 + 0.1 * Math.sin(i * 3 + j));
      wood.quad([[a, y0, z0 + 0.25], [b, y0, z0 + 0.25], [b, y0 + 0.3, z0 + 0.25], [a, y0 + 0.3, z0 + 0.25]], TIMBER[2], 0.8);
    }
  }
}

/** The front of the lodge. Its door is in the middle, at the origin; it looks to +Z. */
function front(): THREE.Group {
  const lights: [number, number, number, number][] = [];
  const g = made((bench) => {
    const stone = bench('plaster');
    const wood = bench('wood');
    const wall = tone('#e8cfa0');
    // Two wings and a gable between them.
    for (const s of [-1, 1]) {
      const [a, b] = [Math.min(s * 11, s * 38), Math.max(s * 11, s * 38)];
      masonry(stone, a, b, 0, 5.6, 0, 1.2, { course: 1.6 });
      stone.quad([[a, 5.6, -0.4], [b, 5.6, -0.4], [b, 16.4, -0.4], [a, 16.4, -0.4]], wall);
      for (const i of each(7)) box(wood, mix(a, b, i / 6), 5.6, 16.4, -0.2, 0.9, 0.6, nth(TIMBER, i), 0.12, i);
      for (const y of [5.7, 10.8, 16]) box(wood, (a + b) / 2, y - 0.45, y + 0.45, -0.1, b - a, 0.7, TIMBER[0], 0.12, y);
      for (const i of each(6)) if (i % 2) wood.beam([mix(a, b, i / 6), 6, -0.16], [mix(a, b, (i + 1) / 6), 10.6, -0.16], 0.6, 0.5, TIMBER[1], 0.1);
      for (const [i, x] of [17, 24.6, 32.4].entries()) {
        lit(bench, s * x, 1.8, 3, 2.9, i);
        lit(bench, s * x, 11.8, 2.8, 3.2, i + 1);
        lights.push([s * x, 3, 1.2, 0.8]);
      }
      roof(bench, a - 1.4, b + 1.4, 16.6, 32, 2.6, -14);
      // Dormers and a chimney.
      for (const x of [18, 28]) {
        box(wood, s * x, 19.6, 24, 0, 4.4, 4, TIMBER[1], 0.12, x);
        lit(bench, s * x, 20.4, 2, 2.6, x);
        for (const t of [-1, 1]) wood.beam([s * x + t * 3, 23.4, -0.4], [s * x, 26.4, -0.4], 0.5, 6, TIMBER[3], 0.1);
      }
      masonry(stone, s * 33 - 1.7, s * 33 + 1.7, 24, 36, -8, 3.4, { course: 1.3 });
      box(stone, s * 33, 36, 36.8, -9.7, 4.4, 4.4, STONES[3] as Tone, 0.16);
    }
    masonry(stone, -11.4, -4.4, 0, 8.4, 1.6, 2.6, { course: 1.6 });
    masonry(stone, 4.4, 11.4, 0, 8.4, 1.6, 2.6, { course: 1.6 });
    masonry(stone, -11.4, 11.4, 17.2, 19.4, 1.6, 2.6, { course: 1.1 });
    // The gable of timber, with a balcony and a round window.
    const [top, low, half] = [39, 19.4, 13.6];
    const rows = 13;
    for (const i of each(rows)) {
      const [y0, y1] = [mix(low, top, i / rows), mix(low, top, (i + 1) / rows)];
      const w = half * (1 - (y0 - low) / (top - low)) - 0.8;
      if (w > 0.4) box(wood, 0, y0, y1 - 0.05, 1.3, w * 2, 0.7, nth(TIMBER, i * 3), 0.1, i);
    }
    for (const s of [-1, 1]) wood.beam([s * (half + 1.8), low - 2.6, 1.8], [0, top + 1, 1.8], 1.2, 3.4, TIMBER[3], 0.2, s);
    for (const s of [-1, 1]) {
      const [e, r] = [[s * (half + 1.6), low - 2.2, 3.4], [0, top + 1.6, 3.4]] as const;
      wood.quad(s > 0 ? [e, [e[0], e[1], -16], [0, r[1], -16], r] : [[e[0], e[1], -16], e, r, [0, r[1], -16]], TIMBER[1], 1);
    }
    bench('glow').lathe([0, 27.4, 1.7], [0, 0, 1], [[0, 2.7], [0.06, 0.001]], 30, LIT[2]);
    wood.tube(each(26).map((i): Point => [Math.cos((i / 26) * TAU) * 2.8, 27.4 + Math.sin((i / 26) * TAU) * 2.8, 1.9]), 0.36, 7, PINE[0] as Tone, { closed: true });
    for (const a of [0, Math.PI / 2]) wood.beam([Math.cos(a) * 2.7, 27.4 + Math.sin(a) * 2.7, 1.9], [-Math.cos(a) * 2.7, 27.4 - Math.sin(a) * 2.7, 1.9], 0.24, 0.24, PINE[0] as Tone, 0.04);
    box(wood, 0, 19.2, 19.8, 3.4, 16, 4.2, TIMBER[0], 0.14, 9);
    for (const i of each(12)) wood.lathe([mix(-7.6, 7.6, i / 11), 19.8, 5.2], [0, 1, 0], [[0, 0.16], [0.5, 0.26], [1, 0.12], [1.7, 0.2], [2, 0.12]], 7, nth(TIMBER, i * 2));
    box(wood, 0, 21.7, 22.1, 5.2, 16, 0.6, TIMBER[3], 0.1, 5);
    for (const x of [-4.6, 4.6]) lit(bench, x, 20.4, 2.6, 3.8, x > 0 ? 1 : 2);
    // The great door with the small one in it.
    for (const i of each(6)) {
      const x = -7 + (i + 0.5) * (14 / 6);
      box(wood, x, Math.abs(x) < 4.2 ? 6 : 8.4, 17, 0.9, 14 / 6 - 0.05, 0.7, nth(DARK, i), 0.12, i);
    }
    for (const s of [-1, 1]) {
      box(wood, s * 8, 8.4, 17.6, 1.5, 1.8, 1.8, TIMBER[3], 0.18, s);
      box(wood, s * 4.3, 0, 6.4, 1.7, 0.6, 0.8, TIMBER[3], 0.12, s + 2);
      for (const y of [9.6, 15.4]) bench('metal').beam([s * 7, y, 1.36], [s * 1.2, y, 1.36], 0.6, 0.16, IRON[1] as Tone, 0.05);
      // Lanterns beside it.
      bench('metal').tube([[s * 10, 11, 1.8], [s * 10, 12.4, 2.6], [s * 10, 12, 3.4]], 0.13, 6, IRON[0] as Tone);
      bench('metal').lathe([s * 10, 11.4, 3.4], [0, 1, 0], [[0, 0.9], [0.3, 0.6], [0.7, 0.001]], 6, IRON[0] as Tone);
      bench('glow').lathe([s * 10, 9.9, 3.4], [0, 1, 0], [[0, 0.5], [1.4, 0.72]], 6, tone('#d8983c'));
      lights.push([s * 10, 10.6, 3.9, 1.6]);
      // Antlers of wood above everything.
      wood.tube([[s * 0.4, 17.6, 2.2], [s * 1.8, 18.6, 2.8], [s * 2.6, 20.2, 3.2], [s * 2.2, 21.6, 3.4]], (t) => 0.26 - 0.14 * t, 8, CREAM[2] as Tone);
      for (const [x, y] of [[1.6, 18.4], [2.4, 19.6]] as const) wood.tube([[s * x, y, 2.8], [s * (x + 1.2), y + 0.9, 3.1]], (t) => 0.18 - 0.1 * t, 7, CREAM[2] as Tone);
    }
    box(wood, 0, 6, 6.6, 1.7, 9.2, 0.8, TIMBER[3], 0.12, 7);
    box(wood, 0, 17, 18, 1.8, 18, 2.2, TIMBER[3], 0.2, 8);
    // Icicles along all eaves.
    for (const i of each(58)) {
      const x = -38 + i * 1.34;
      if (Math.abs(x) < 14.6) continue;
      bench('glass').crystal([x, 16.5, 2.9], [0, -1, 0], 0.7 + 1.5 * ((i * 0.618) % 1), 0.13, 5, tone('#cfe4ff'), tone('#ffffff'));
    }
  });
  g.add(flames(lights, '#ffb050'));
  return g;
}

/** A lantern on a post; its light is 5.2 above the ground. */
export function lanternPost(): THREE.Group {
  const g = made((bench) => {
    const iron = bench('metal');
    iron.lathe([0, 0, 0], [0, 1, 0], curved([[0, 0.5], [0.4, 0.46], [0.7, 0.2], [2.4, 0.15], [4.4, 0.12], [4.5, 0.3], [4.6, 0.34]]), 10, IRON[1] as Tone);
    for (const i of each(6)) iron.beam([Math.cos((i / 6) * TAU) * 0.34, 4.6, Math.sin((i / 6) * TAU) * 0.34], [Math.cos((i / 6) * TAU) * 0.52, 5.9, Math.sin((i / 6) * TAU) * 0.52], 0.07, 0.07, IRON[0] as Tone, 0.01);
    iron.lathe([0, 5.85, 0], [0, 1, 0], [[0, 0.72], [0.1, 0.7], [0.55, 0.24], [0.7, 0.16], [0.9, 0.001]], 6, IRON[1] as Tone);
    bench('glow').lathe([0, 4.7, 0], [0, 1, 0], [[0, 0.24], [1.1, 0.4]], 6, tone('#c8842c'));
  });
  g.add(flames([[0, 5.1, 0, 1.3]], '#ffae48'));
  return g;
}

/** A snowman with a moustache: Pytlík has made him. */
function snowman(): THREE.Group {
  return made((bench) => {
    const m = bench('cloth');
    const white = tone('#eef4ff');
    m.ball(0, 1.5, 0, [1.9, 1.7, 1.8], white, 20, 14);
    m.ball(0, 3.8, 0, [1.4, 1.25, 1.3], white, 18, 12);
    m.ball(0, 5.6, 0, [1, 0.95, 0.95], white, 16, 12);
    const skin = bench('skin');
    for (const s of [-1, 1]) {
      skin.ball(s * 0.36, 5.8, 0.86, [0.12, 0.14, 0.08], IRON[2] as Tone, 8, 6);
      bench('bark|still').tube([[s * 0.06, 5.32, 0.98], [s * 0.6, 5.22, 0.96], [s * 1.05, 5.5, 0.7]], (t) => 0.15 - 0.1 * t, 7, DARK[2] as Tone);
      bench('wood').tube([[s * 1.2, 4.1, 0.2], [s * 2.5, 4.9, 0.4], [s * 3, 5.6, 0.4]], (t) => 0.12 - 0.05 * t, 6, DARK[1] as Tone);
    }
    skin.crystal([0, 5.56, 0.9], [0, 0, 1], 1.1, 0.2, 8, tone('#e8762a'), tone('#f08a3a'));
    for (const y of [3, 3.8, 4.5]) skin.ball(0, y, 1.3 - 0.06 * Math.abs(y - 3.8), 0.14, IRON[2] as Tone, 8, 6);
    bench('cloth').lathe([0, 6.2, 0], [0, 1, 0], [[0, 1.5], [0.12, 1.5], [0.16, 0.85], [1.1, 0.7], [1.3, 0.001]], 18, tone('#7a2030'));
    bench('cloth').tube([[0.7, 6.6, 0.2], [1.1, 7.9, 0], [0.9, 8.8, -0.2]], (t) => 0.18 * (1 - 0.7 * t), 6, BRASS[1] as Tone);
    bench('cloth').tube(each(13).map((i): Point => [Math.cos((i / 12) * TAU) * 1.05, 4.8, Math.sin((i / 12) * TAU) * 1]), 0.24, 7, RED[1] as Tone, { closed: true });
  });
}

/** A sledge with a blanket. */
function sledge(): THREE.Group {
  return made((bench) => {
    const wood = bench('wood');
    for (const s of [-1, 1]) {
      wood.tube([[s * 1, 0.16, 2.4], [s * 1, 0.14, -1.8], [s * 1, 0.7, -2.7], [s * 1, 1.5, -2.6]], 0.13, 7, PINE[1] as Tone);
      for (const z of [-1.4, 0.4, 1.8]) wood.beam([s * 1, 0.2, z], [s * 0.86, 1, z], 0.2, 0.2, PINE[0] as Tone, 0.04);
    }
    for (const i of each(4)) box(wood, -0.75 + i * 0.5, 0.95, 1.1, 0, 0.44, 4.2, nth(PINE, i), 0.04, i);
    wood.beam([-1.1, 1.5, -2.6], [1.1, 1.5, -2.6], 0.2, 0.2, PINE[0] as Tone, 0.05);
    box(bench('cloth'), 0, 1.08, 1.3, 0.6, 2.1, 1.9, RED[1] as Tone, 0.1);
  });
}

/** A pillar of the gate, with a stag that looks to the side. */
function pillar(side: number): THREE.Group {
  return made((bench) => {
    const stone = bench('plaster');
    masonry(stone, -1.6, 1.6, 0, 8.6, 1.6, 3.2, { course: 1.2 });
    box(stone, 0, 8.6, 9.4, 0, 4, 4, STONES[3] as Tone, 0.18);
    const m = bench('plaster');
    m.lathe([0, 9.3, 0], [0, 1, 0], curved([[0, 1.2], [0.3, 1.1], [1.2, 0.9], [2, 0.7], [2.6, 0.5]]), 14, STONES[1] as Tone);
    m.tube([[0, 11.4, 0], [side * -0.5, 12.4, 0.2], [side * -1.5, 12.2, 0.4]], (t) => 0.62 - 0.26 * t, 11, STONES[1] as Tone);
    for (const s of [-1, 1]) {
      m.tube([[side * -0.3, 12.8, s * 0.3], [side * -0.1, 13.8, s * 1.1], [side * -0.6, 14.9, s * 1.3]], (t) => 0.16 - 0.08 * t, 7, STONES[3] as Tone);
      m.tube([[side * -0.1, 13.6, s * 1], [side * -0.9, 14.1, s * 1.5]], (t) => 0.12 - 0.05 * t, 6, STONES[3] as Tone);
    }
  });
}

/** An open leaf of the iron gate. */
function leaf(side: number): THREE.Group {
  return made((bench) => {
    const iron = bench('metal');
    for (const i of each(9)) {
      const x = side * (0.4 + i * 0.7);
      iron.tube([[x, 0.4, 0], [x, 6.4 + 0.9 * Math.sin((i / 8) * Math.PI * 0.5), 0]], 0.08, 5, IRON[1] as Tone);
      iron.crystal([x, 6.3 + 0.9 * Math.sin((i / 8) * Math.PI * 0.5), 0], [0, 1, 0], 0.7, 0.16, 4, BRASS[1] as Tone, BRASS[3] as Tone);
    }
    for (const y of [0.8, 3.4, 5.6]) iron.beam([side * 0.2, y, 0], [side * 6.2, y, 0], 0.16, 0.2, IRON[0] as Tone, 0.03);
  });
}

/** Everything outside. Snow lies on it. */
export function yard(site: LodgeSite, steed: Steed): void {
  const { from, to } = site.span('yard');
  useClimate({ clear: true, snow: true });
  const turned = (thing: THREE.Object3D, turn: number): THREE.Group => {
    const hold = new THREE.Group();
    thing.rotation.y = turn;
    hold.add(thing);
    return hold;
  };
  const [soon, late] = [from - 24, to + 40];
  const set = (thing: THREE.Object3D, s: number, x: number, turn = 0): void => void site.loose(turned(thing, turn), [s, x, 0], soon, late);
  set(front(), from + 0.4, 0, Math.PI);
  // White snow throws back so much light that a little is enough.
  for (const s of [-1, 1]) site.lamp(site.point(from + 5, s * 12, 10), '#ff9a40', 34, 0.5, 0.08);
  for (const [i, s] of [26, 54, 82, 112].entries()) for (const x of [-1, 1]) {
    set(lanternPost(), from + s, x * 14.4);
    if ((i + (x > 0 ? 1 : 0)) % 2 === 0) site.lamp(site.point(from + s, x * 13.4, 5.2), '#ffa045', 28, 0.72, 0.06, 5);
  }
  set(snowman(), from + 34, -17.4, 0.7);
  set(sledge(), from + 60, 16.4, -0.5);
  for (const x of [-1, 1]) {
    set(pillar(x), to + 5, x * 14.6);
    set(leaf(x), to + 5, x * 12.6, x * 1.2);
  }
  // Spruces: a few along the drive, and a whole wood around them.
  const { random } = site;
  for (const i of each(210)) {
    const s = from - 40 + 230 * random.next();
    const near = s > from - 14 && s < from + 22;
    const x = random.pick([-1, 1]) * ((near ? 48 : 21) + 90 * random.next() ** 1.3);
    if (s < from + 4 && Math.abs(x) < 46) continue;
    site.grow(i % 2 ? SNOWY.spruceA : SNOWY.spruceB, s, x, random.range(0.75, 1.25), SNOWY.spruceFar);
  }
  for (const i of each(46)) site.grow(nth([SNOWY.firA, SNOWY.firB, SNOWY.berries, SNOWY.firC], i), from + 16 + random.range(0, to - from), random.pick([-1, 1]) * random.range(16.4, 24), random.range(0.7, 1.3));
  useClimate({ clear: true });
  // The dachshund sits beside the sack until everything has been told.
  const stop = from + 14 + 15;
  const gaze = new THREE.Vector3(0, 1, 6);
  site.tick(from - 1, late, (_now, dt, round) => {
    if (round.riding) return;
    site.set(steed.root, stop + 4.4, -5.6, 0);
    steed.root.rotateY(-2.3);
    steed.root.visible = true;
    steed.load.visible = true;
    steed.load.position.set(2.2, 0, 1.4);
    steed.load.rotation.set(0, 2.6, 0);
    steed.rest(dt, 'wait', 0, gaze);
  });
}
