import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { Assets } from '../../assets';
import { type Point, type Tone, tones } from '../../mesher';
import { archedWall, archedWindow, BAY, pillar, SAND, SLATE, slates, valance } from './station-house';
import { BRASS, CREAM, forged, IRON, NAVY, pane, pillow, PLANK, RED, rod, WHITE } from './station-kit';

/** Models that belong to one place of the station only. */

const TIMBER = tones('#7a4c30', '#8f5d3a', '#643c26');

/** Roof over the other platform: a row of pillars in its middle, wings of slate to both sides. It lies along Z. */
export function islandRoof(assets: Assets): string {
  return forged(assets, 'st_island', (b) => {
    const half = BAY / 2;
    pillar(b, 0, 0, 7.4);
    const m = b.of('wood');
    for (const side of [-1, 1]) {
      m.tube(Array.from({ length: 8 }, (_, i): Point => [side * 3.4 * Math.sin((i / 7) * 1.5), 4.6 + 3.4 * (1 - Math.cos((i / 7) * 1.5)), 0]), 0.18, 7, TIMBER[1] as Tone);
      m.beam([0, 8, 0], [side * 4.4, 8.6, 0], 0.4, 0.4, TIMBER[0] as Tone);
      const [x0, x1] = [0, side * 4.7];
      b.of('roof').quad(side > 0 ? [[x0, 8.5, half], [x1, 9.1, half], [x1, 9.1, -half], [x0, 8.5, -half]] : [[x1, 9.1, half], [x0, 8.5, half], [x0, 8.5, -half], [x1, 9.1, -half]], SLATE[0] as Tone);
      m.quad(side > 0 ? [[x0, 8.3, -half], [x1, 8.9, -half], [x1, 8.9, half], [x0, 8.3, half]] : [[x1, 8.9, -half], [x0, 8.3, -half], [x0, 8.3, half], [x1, 8.9, half]], PLANK[0] as Tone, 0.8);
      b.of('metal').beam([x1, 8.96, half], [x1, 8.96, -half], 0.24, 0.5, NAVY[2] as Tone, 0.05);
    }
    b.of('glow').lathe([0, 6.9, 0], [0, -1, 0], [[0, 0.5], [0.3, 0.42], [0.5, 0.01]], 12, new THREE.Color('#ffcf80'));
  });
}

/** Wall of the street that runs below the tracks. It looks to +Z, its upper edge is at y = 0. */
export function quay(assets: Assets): string {
  return forged(assets, 'st_quay', (b) => {
    const half = BAY / 2;
    archedWall(b, 'stone', [-half, half], [-8.6, 0], { x: 0, half: 2.2, sill: -7.4, spring: -4.4 }, 0, 0.7, SAND[1] as Tone);
    archedWindow(b, { x: 0, half: 2.2, sill: -7.4, spring: -4.4 }, -0.6, IRON[1] as Tone, new Random('quay'), { light: 0.75, bars: [4, 2] });
    pillow(b.of('stone'), [0, 0, -0.2], [BAY, 0.4, 1.3], 0.1, SAND[2] as Tone, { fine: 1 });
    for (let i = 0; i < 4; i++) pillow(b.of('cloth'), [-half + (i + 0.5) * (BAY / 4), 0.22, -0.2], [BAY / 4 - 0.03, 0.06, 1.2], 0.02, i % 2 ? new THREE.Color('#f0b02e') : new THREE.Color('#2a2c38'), { fine: 1 });
  });
}

/** The long house behind two gates, from which the trains come. It lies along the way, open side to nobody. */
export function bigShed(assets: Assets): string {
  return forged(assets, 'st_bigshed', (b) => {
    const m = b.of('brick');
    const [half, long, high] = [12, 20, 15];
    const wall = (p: Point, q: Point): void => m.quad([[p[0], -3, p[2]], [q[0], -3, q[2]], [q[0], high, q[2]], [p[0], high, p[2]]], tones('#8f4c3c')[0] as Tone);
    wall([-half, 0, long], [half, 0, long]);
    wall([half, 0, long], [half, 0, -long]);
    wall([half, 0, -long], [-half, 0, -long]);
    wall([-half, 0, -long], [-half, 0, long]);
    const roof = b.of('roof');
    for (const side of [-1, 1]) roof.quad(side > 0 ? [[half + 1.4, high - 0.4, long + 1], [half + 1.4, high - 0.4, -long - 1], [0, high + 7.6, -long - 1], [0, high + 7.6, long + 1]] : [[-half - 1.4, high - 0.4, -long - 1], [-half - 1.4, high - 0.4, long + 1], [0, high + 7.6, long + 1], [0, high + 7.6, -long - 1]], SLATE[0] as Tone);
    for (const z of [long, -long]) {
      const first = m.size;
      for (const [x, y] of [[-half, high], [half, high], [0, high + 7.4]] as const) m.vertex(x, y, z, 0, 0, Math.sign(z), x, -y, tones('#8f4c3c')[0] as Tone);
      if (z > 0) m.triangle(first, first + 1, first + 2);
      else m.triangle(first, first + 2, first + 1);
    }
  });
}

/** A shop in the wall of the great hall: a wide arch with a warm window. It looks to +Z. */
export function arcade(assets: Assets, seed: number): string {
  return forged(assets, `st_arcade${seed}`, (b) => {
    const random = new Random(`arcade${seed}`);
    const half = BAY / 2;
    const arch = { x: 0, half: 3.2, sill: 1.6, spring: 6.4 };
    archedWall(b, 'stone', [-half, half], [-1, 11.4], arch, 0, 0.8, SAND[0] as Tone);
    archedWindow(b, arch, -0.7, tones('#2f5d50', '#7d2436', '#24387a', '#6a4a2a')[seed % 4] as Tone, random, { bars: [4, 3], light: 0.95 });
    for (const side of [-1, 1]) pillow(b.of('stone'), [side * half, 5.2, 0.24], [1.3, 12.6, 0.9], 0.12, SAND[1] as Tone, { fine: 1 });
    pillow(b.of('stone'), [0, 11.5, 0.3], [BAY, 0.7, 1.4], 0.14, SAND[2] as Tone, { fine: 1 });
    // A cloth over the window, striped.
    const m = b.of('cloth');
    const [one, two] = [tones('#c8433a', '#2f6a58', '#24387a', '#d99a2e')[seed % 4] as Tone, CREAM[0] as Tone];
    for (let i = 0; i < 9; i++) {
      const [x0, x1] = [-3.4 + (i * 6.8) / 9, -3.4 + ((i + 1) * 6.8) / 9];
      m.quad([[x0, 5.6, 2.2], [x1, 5.6, 2.2], [x1, 7.2, 0.3], [x0, 7.2, 0.3]], i % 2 ? two : one, 1.05);
      m.quad([[x0, 5.05, 2.2], [x1, 5.05, 2.2], [x1, 5.6, 2.2], [x0, 5.6, 2.2]], i % 2 ? two : one, 0.9);
    }
  });
}

/** A board on two posts with a little roof: rows of small clocks, trains and arrows, no letters. It looks to +Z. */
export function timetable(assets: Assets): string {
  return forged(assets, 'st_timetable', (b) => {
    const wood = b.of('wood');
    for (const x of [-3.6, 3.6]) wood.beam([x, 0, 0], [x, 7.4, 0], 0.46, 0.46, TIMBER[0] as Tone, 0.06);
    pillow(wood, [0, 4.2, 0], [7.4, 5.2, 0.4], 0.08, tones('#24493f')[0] as Tone, { fine: 1 });
    slates(b, [-4.4, 4.4], [7.2, 1.3], [8.5, 0]);
    valance(wood, -4.4, 4.4, 7.2, 1.3, TIMBER[1] as Tone, 0.7);
    const face = b.of('window');
    const plate = (x: number, y: number, w: number, h: number, tone: Tone, up: number): void => face.quad([[x - w, y - h, up], [x + w, y - h, up], [x + w, y + h, up], [x - w, y + h, up]], tone);
    const cream = pane(CREAM[0] as Tone, 0.4);
    const ink = pane(NAVY[1] as Tone, 0.5);
    const colors = tones('#c8433a', '#2f55a8', '#d99a2e', '#3f8f74', '#a03a78');
    for (let i = 0; i < 5; i++) {
      const y = 6 - i * 0.92;
      plate(0, y, 3.3, 0.39, cream, 0.22);
      const at = -2.7;
      face.lathe([at, y, 0.23], [0, 0, 1], [[0, 0.3], [0.01, 0.01]], 14, ink);
      face.lathe([at, y, 0.24], [0, 0, 1], [[0, 0.25], [0.01, 0.01]], 14, cream);
      const hand = (a: number, l: number): void => b.of('claw').beam([at, y, 0.27], [at + Math.sin(a) * l, y + Math.cos(a) * l, 0.27], 0.05, 0.03, NAVY[3] as Tone, 0.01);
      hand(i * 1.3 + 0.5, 0.13);
      hand(i * 2.1, 0.2);
      for (let k = 0; k < 3; k++) plate(-1.5 + k * 0.62, y, 0.26, 0.17, pane(colors[(i + k) % 5] as Tone, 0.6), 0.24);
      for (let k = 0; k < 3; k++) plate(1.4 + k * 0.7 - (i % 2) * 0.3, y, 0.24, 0.05, ink, 0.24);
    }
    b.of('gold').lathe([0, 8.6, 0], [0, 1, 0], [[0, 0.3], [0.4, 0.2], [0.8, 0.02]], 10, BRASS[1] as Tone);
  });
}

/** A basket of iron full of glowing coal. */
export function brazier(assets: Assets): string {
  return forged(assets, 'st_brazier', (b) => {
    const m = b.of('metal');
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const at = (r: number, y: number): Point => [Math.cos(a) * r, y, Math.sin(a) * r];
      if (i % 3 === 0) m.tube([at(1.1, 0), at(0.5, 0.9), at(0.72, 1.3)], 0.08, 6, IRON[1] as Tone);
      m.tube([at(0.5, 1), at(0.85, 1.6), at(1, 2.5)], 0.06, 5, IRON[1] as Tone);
    }
    for (const [y, r] of [[1.15, 0.6], [1.8, 0.92], [2.45, 1]] as const) m.tube(Array.from({ length: 19 }, (_, i): Point => [Math.cos((i / 18) * 6.2832) * r, y, Math.sin((i / 18) * 6.2832) * r]), 0.07, 5, IRON[1] as Tone);
    const fire = tones('#ff7a24', '#ffb23a', '#e8431c', '#ffd76a');
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4;
      const r = 0.76 * Math.sqrt((i % 13) / 13);
      b.of('glow').ball(Math.cos(a) * r, 1.5 + (i / 26) * 0.9, Math.sin(a) * r, [0.26, 0.2, 0.24], fire[i % 3] as Tone, 7, 5);
    }
    // Three flames.
    for (const [x, z, h] of [[0, 0, 1.5], [0.36, 0.2, 1], [-0.32, 0.24, 1.1]] as const) b.of('glow').lathe([x, 2.3, z], [0.06, 1, 0], [[0, 0.1], [h * 0.25, 0.3], [h * 0.55, 0.2], [h, 0.01]], 9, (t) => (t < 0.5 ? (fire[1] as Tone) : (fire[0] as Tone)));
  });
}

/** A lantern on a mast. */
export function tall(assets: Assets): string {
  return forged(assets, 'st_tall', (b) => {
    b.of('metal').lathe([0, -0.2, 0], [0, 1, 0], [[0, 0.4], [0.3, 0.2], [3.2, 0.13]], 10, IRON[1] as Tone);
    b.of('glow').lathe([0, 3.2, 0], [0, 1, 0], [[0, 0.32], [1, 0.5]], 6, tones('#ffc468')[0] as Tone);
    b.of('metal').lathe([0, 4.2, 0], [0, 1, 0], [[-0.02, 0.68], [0.5, 0.2], [0.8, 0.03]], 6, IRON[1] as Tone);
  });
}

// ------------------------------------------------------------------- what the mail train passes

const RUBBLE = tones('#8f8a94', '#77727f', '#a59da4');

/** One piece of a platform that glides away, its upper side at y = 0: the one with the house to the left of the train, or the one behind the second track. */
export function slab(assets: Assets, far = false): string {
  return forged(assets, `st_slab${far}`, (b) => {
    const h = BAY / 2 + 0.01;
    const [x0, x1] = far ? [28.4, 37.6] : [-17.8, -4.7];
    b.of('paving').quad([[x0, 0.02, h], [x1, 0.02, h], [x1, 0.02, -h], [x0, 0.02, -h]], tones('#8d8a9a')[0] as Tone);
    for (const [x, side] of far ? ([[x0, -1], [x1, 1]] as const) : ([[x1, 1]] as const)) {
      const at = (out: number, y: number, z: number): Point => [x + side * out, y, z];
      const strip = (p: Point, q: Point, stuff: string, tone: Tone): void => {
        const [l, r] = side > 0 ? [p, q] : [q, p];
        b.of(stuff).quad([[l[0], l[1], h], [r[0], r[1], h], [r[0], r[1], -h], [l[0], l[1], -h]], tone);
      };
      strip(at(-0.8, 0.05, 0), at(0, 0.05, 0), 'stone', tones('#b3a9a6')[0] as Tone);
      strip(at(0, 0.05, 0), at(0, -2.9, 0), 'stone', tones('#8d8488')[0] as Tone);
      strip(at(-1.9, 0.05, 0), at(-1.45, 0.05, 0), 'cloth', CREAM[0] as Tone);
    }
  });
}
/** A pole of the telegraph with its wires, up to the next pole 40 units ahead. */
export function pole(assets: Assets): string {
  return forged(assets, 'st_pole', (b) => {
    b.of('wood').lathe([0, -0.6, 0], [0, 1, 0], [[0, 0.34], [12.4, 0.2], [12.6, 0.02]], 9, TIMBER[0] as Tone);
    for (const y of [10.2, 11.2]) {
      b.of('wood').beam([-2, y, 0], [2, y, 0], 0.24, 0.24, TIMBER[2] as Tone, 0.03);
      for (const x of [-1.8, -1, 1, 1.8]) {
        b.of('glass').lathe([x, y + 0.12, 0], [0, 1, 0], [[0, 0.16], [0.3, 0.14], [0.36, 0.02]], 7, tones('#7fd0c8')[0] as Tone);
        b.of('claw').tube(Array.from({ length: 9 }, (_, i): Point => [x, y + 0.3 - 1.5 * Math.sin((i / 8) * Math.PI), -i * 5]), 0.035, 4, IRON[1] as Tone);
      }
    }
    rod(b.of('metal'), [0, 7.4, 0], [2.6, -0.6, 0], 0.05, IRON[2] as Tone, 5);
  });
}

/** A white stone that counts the kilometres. */
export function kilometre(assets: Assets): string {
  return forged(assets, 'st_kilometre', (b) => {
    pillow(b.of('stone'), [0, 0.7, 0], [0.9, 1.7, 0.5], 0.2, WHITE);
    b.of('cloth').lathe([0, 1, 0.26], [0, 0, 1], [[0, 0.24], [0.03, 0.2], [0.04, 0.01]], 12, RED);
  });
}

/** A bridge of stone over both tracks, with lamps on it. Its middle is between the tracks, its foot on the ground. */
export function bridge(assets: Assets): string {
  return forged(assets, 'st_bridge', (b) => {
    const [half, spring, top, deep, reach] = [15, 9, 26.5, 4, 46];
    for (const side of [1, -1] as const) {
      const part = { x: 0, half, sill: -2, spring };
      if (side > 0) archedWall(b, 'stone', [-reach, reach], [-2, top], part, deep, deep * 2, RUBBLE[0] as Tone, RUBBLE[2] as Tone);
      else {
        // The far side is only seen when one looks back.
        const m = b.of('stone');
        m.quad([[-half, -2, -deep], [-reach, -2, -deep], [-reach, top, -deep], [-half, top, -deep]], RUBBLE[1] as Tone);
        m.quad([[reach, -2, -deep], [half, -2, -deep], [half, top, -deep], [reach, top, -deep]], RUBBLE[1] as Tone);
        m.quad([[half, spring + half, -deep], [-half, spring + half, -deep], [-half, top, -deep], [half, top, -deep]], RUBBLE[1] as Tone);
      }
      pillow(b.of('stone'), [0, top + 0.6, side * (deep - 0.2)], [reach * 2, 1.7, 0.9], 0.16, RUBBLE[2] as Tone, { fine: 1 });
      for (const x of [-half - 2.4, half + 2.4]) pillow(b.of('stone'), [x, top / 2, side * (deep + 0.3)], [3, top + 3, 1], 0.16, RUBBLE[1] as Tone, { fine: 1 });
    }
    for (const x of [-half - 2.4, 0, half + 2.4]) {
      const y = top + 1.5;
      b.of('metal').lathe([x, y, deep - 0.2], [0, 1, 0], [[0, 0.4], [0.3, 0.2], [2.8, 0.14]], 9, IRON[1] as Tone);
      b.of('glow').lathe([x, y + 2.8, deep - 0.2], [0, 1, 0], [[0, 0.3], [0.9, 0.46]], 6, tones('#ffbe5c')[0] as Tone);
      b.of('metal').lathe([x, y + 3.7, deep - 0.2], [0, 1, 0], [[0, 0.62], [0.5, 0.08]], 6, IRON[1] as Tone);
    }
    // Lanterns hang in the arch and light the walls while the train rushes through.
    for (const x of [-half + 0.7, half - 0.7]) {
      b.of('glow').lathe([x, 6.4, 0], [0, 1, 0], [[0, 0.3], [0.8, 0.44]], 6, tones('#ffbe5c')[0] as Tone);
      b.of('metal').lathe([x, 7.2, 0], [0, 1, 0], [[0, 0.6], [0.4, 0.08]], 6, IRON[1] as Tone);
    }
  });
}

/** A road that crosses the line: barriers that are down, red lamps, and somebody with a lantern who waits. */
export function crossroad(assets: Assets): string {
  return forged(assets, 'st_crossroad', (b) => {
    const road = b.of('paving');
    for (const [x0, x1, y] of [[-60, -4, 0.28], [-4, 10.6, 1.13], [10.6, 18.8, 1.13], [18.8, 60, 0.28]] as const) road.quad([[x0, y, 4], [x1, y, 4], [x1, y, -4], [x0, y, -4]], tones('#8a8794')[0] as Tone);
    for (const [x, dir] of [[-7, -1], [22, 1]] as const) {
      for (const z of [4.6, -4.6]) {
        b.of('metal').lathe([x, 0, z], [0, 1, 0], [[0, 0.5], [0.5, 0.4], [4.6, 0.2], [4.8, 0.01]], 10, WHITE);
        for (const y of [1.2, 2.6]) b.of('metal').lathe([x, y, z], [0, 1, 0], [[0, 0.32], [0.7, 0.3]], 10, RED);
        b.of('glow').ball(x, 5, z, 0.42, tones('#ff3a28')[0] as Tone, 12, 9);
      }
      for (let i = 0; i < 7; i++) pillow(b.of('wood'), [x + dir * 0.4, 1.7, 4 - i * 1.33], [0.24, 0.36, 1.3], 0.05, i % 2 ? WHITE : RED, { fine: 1 });
    }
  });
}
