import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import type { Land } from '../../../round/land';
import { lightShaft, mistField } from '../../air';
import { NO_MIRROR } from '../../scatter';
import { join } from '../shapes';
import type { Course } from './brook-course';
import type { Mills } from './brook-mills';
import { type Fall, waterfalls } from './brook-water';

/** Everything that falls and hangs in the air: waterfalls with their mist, and light that comes down between the trees. */

/** From the walls: zone, way position in it, side, width, and how far from the edge of the way its foot is. */
const CASCADES: readonly (readonly [zone: string, at: number, side: -1 | 1, wide: number])[] = [
  ['rim', 104, 1, 3.4],
  ['rim', 146, -1, 5],
  ['logs', 30, 1, 3.6],
  ['logs', 98, -1, 4.6],
  ['logs', 166, 1, 3],
  ['clinic', 40, 1, 3],
  ['mills', 26, 1, 3],
  ['mills', 80, -1, 4.4],
  ['mills', 128, 1, 3.4],
  ['mills', 196, 1, 4],
  ['pool', 84, 1, 5],
  ['pool', 196, 1, 3.6],
  ['weather', 48, 1, 3],
  ['falls', 32, -1, 3.4],
  ['hut', 22, -1, 4],
  ['ravine', 20, -1, 5],
  ['ravine', 24, 1, 6],
  ['desk', 20, 1, 3.4],
  ['works', 60, 1, 4],
  ['works', 124, 1, 3.2],
  ['works', 232, 1, 3],
  ['dam', 26, -1, 4.6],
  ['dam', 40, 1, 5],
  ['dam', 64, -1, 3.4],
  ['flood', 74, -1, 5],
  ['flood', 128, 1, 4],
  ['flood', 214, -1, 5],
  ['flood', 300, 1, 5],
];

/** Out of the dam: way position in the zone, place across, height, width, how far it falls, and how far it shoots out. */
const LEAKS: readonly (readonly [at: number, x: number, y: number, wide: number, high: number, leap: number])[] = [
  [84.6, -20, 9.4, 3.4, 10.6, 1.1],
  [84.6, -14.5, 6.6, 1.6, 7.8, 1.5],
  [84.6, -9.4, 11.6, 3, 12.8, 1.2],
  [84.6, -5.2, 5, 1.2, 6.2, 1.8],
  [84.6, 12.6, 10.4, 2.6, 11.6, 1.2],
  [84.6, 17, 7, 1.6, 8.2, 1.6],
  [84.6, 21, 12, 3.2, 13.2, 1.1],
  [91.6, -13, 21.4, 2.6, 5.7, 1],
  [91.6, 9, 20.6, 2.2, 4.9, 1.1],
  [91.6, 19, 21.8, 2.4, 6.1, 1],
];

export interface AirPlace {
  land: Land;
  course: Course;
  mills: Mills;
  random: Random;
  group: THREE.Group;
  start(zone: string): number;
  /** Height of the country. */
  height(s: number, x: number): number;
  point(s: number, x: number, y: number): THREE.Vector3;
}

interface Placed {
  s: number;
  fall: Fall;
}

/** Heights and places of the two steps of a wall: where water would fall over them. */
function brows(p: AirPlace, s: number, side: -1 | 1): { x: number; top: number; foot: number }[] {
  const wide = p.land.width(s);
  const { near } = p.course.wall(s, side);
  const steps: { x: number; top: number; foot: number }[] = [];
  let edge = near - 3;
  let last = p.height(s, side * (wide + edge));
  let foot = last;
  let rising = false;
  for (let out = edge; out < near + 17; out += 0.6) {
    const y = p.height(s, side * (wide + out));
    if (y - last > 0.75) {
      if (!rising) {
        foot = last;
        edge = out;
      }
      rising = true;
    } else if (rising) {
      if (last - foot > 3) steps.push({ x: side * (wide + (edge + out) / 2 - 0.8), top: last, foot });
      rising = false;
    }
    last = y;
  }
  return steps;
}

/** Builds all of it. Returns what has to be hidden when it is far away. */
export function air(p: AirPlace): { mesh: THREE.Object3D; from: number; to: number }[] {
  const { land, mills, random, group } = p;
  const list: Placed[] = [];
  const mist: { s: number; position: THREE.Vector3; size: number }[] = [];
  const back = (s: number, turn = 0): THREE.Vector3 => {
    const a = land.path.heading(s) + turn;
    return new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
  };
  const add = (s: number, x: number, y: number, wide: number, high: number, leap = 1, out = back(s)): void => {
    list.push({ s, fall: { at: p.point(s, x, y), out, wide, high, leap } });
  };
  const fog = (s: number, x: number, y: number, size: number): void => {
    mist.push({ s, position: p.point(s, x, y), size });
  };

  for (const { s, x, hub, radius } of mills.places) {
    add(s + radius + 1.4, x, hub + radius * 0.42, 2.8, radius * 1.3, 0.9);
    fog(s + radius * 0.6, x, hub - radius * 0.9, radius * 0.7);
  }
  for (const [zone, at, side, wide] of CASCADES) {
    const s = p.start(zone) + at;
    // From the wall towards the way.
    const heading = land.path.heading(s);
    const out = new THREE.Vector3(-side * Math.cos(heading), 0, -side * Math.sin(heading));
    for (const { x, top, foot } of brows(p, s, side)) {
      add(s, x, top + 0.1, wide * random.range(0.8, 1.1), top - foot + 0.5, 0.8, out);
      fog(s + random.range(-1, 1), x - side * 3.4, foot + 1, 3 + wide * 0.5);
    }
  }
  const dam = p.start('dam');
  for (const [at, x, y, wide, high, leap] of LEAKS) {
    const base = land.ground(dam + 6);
    add(dam + at, x, base + y, wide, high, leap);
    if (at < 90) fog(dam + at - 3.4, x, base + 0.4, 3.6 + wide * 0.6);
  }
  // The brook comes over both steps beside the way up. Behind the first one there is something.
  const falls = p.start('falls');
  const low = land.ground(falls + 4);
  for (const x of [8.4, -10.6]) add(falls + 49.6, x, low + 8, x > 0 ? 6.4 : 3, 9.4, 1.5);
  add(falls + 64.6, 8.8, low + 19, 6.6, 11.4, 1.7);
  for (const x of [5, 8.6, 12]) fog(falls + 44.5, x, low + 0.6, 4.6);
  for (const x of [6, 10]) fog(falls + 59.4, x, low + 9, 3.6);

  const shown: { mesh: THREE.Object3D; from: number; to: number }[] = [];
  const cut = 120;
  for (let from = 0; from < land.path.length + 60; from += cut) {
    const here = list.filter(({ s }) => s >= from && s < from + cut);
    if (here.length > 0) shown.push({ mesh: waterfalls(here.map(({ fall }) => fall)), from, to: from + cut });
    // Mist also hangs over the brook where nothing falls.
    for (const reach of p.course.reaches) {
      if (reach.from < from || reach.from >= from + cut || reach.rough < 0.3) continue;
      for (let s = reach.from + 6; s < reach.to; s += random.range(15, 26)) fog(s, random.range(reach.left, reach.right) * 0.8, reach.level(s) + 1.2, random.range(4, 6.5));
    }
    const wet = mist.filter(({ s }) => s >= from && s < from + cut);
    if (wet.length > 0) shown.push({ mesh: mistField(wet, '#e6f4ec', 0.3), from, to: from + cut });
  }
  shown.push(...shafts(p));
  for (const { mesh } of shown) {
    mesh.layers.set(NO_MIRROR);
    group.add(mesh);
  }
  return shown;
}

const LIT: readonly (readonly [zone: string, from: number, to: number, high: number])[] = [
  ['rim', 80, 190, 24],
  ['logs', 10, 235, 24],
  ['mills', 6, 60, 22],
  ['mills', 104, 230, 20],
  ['pool', 10, 230, 19],
  ['slide', 10, 150, 18],
  ['ravine', 6, 80, 22],
  ['works', 6, 196, 22],
  ['dam', 4, 80, 26],
];

/** Beams of light that slant down from the sunny side. */
function shafts(p: AirPlace): { mesh: THREE.Object3D; from: number; to: number }[] {
  const { land, random } = p;
  const down = new THREE.Vector3(0, -1, 0);
  const all: { mesh: THREE.Mesh; s: number }[] = [];
  for (const [zone, from, to, high] of LIT) {
    const start = p.start(zone);
    for (let at = from; at < to; at += random.range(24, 40)) {
      const s = start + at;
      const x = random.range(-7, 7);
      const foot = p.point(s, x, p.height(s, x) - 1);
      // The sun stands ahead, a little to the right.
      const heading = land.path.heading(s) + 0.42 + random.range(-0.1, 0.1);
      const sun = new THREE.Vector3(Math.sin(heading) * 0.62, 1, -Math.cos(heading) * 0.62).normalize();
      const shaft = lightShaft('#ffe6b0', random.range(0.8, 1.6), random.range(2.6, 4.4), high * 1.18, 0.17);
      shaft.position.copy(foot).addScaledVector(sun, high * 1.18);
      shaft.quaternion.setFromUnitVectors(down, sun.negate());
      all.push({ mesh: shaft, s });
    }
  }
  // Those that stand together are one.
  const shown: { mesh: THREE.Object3D; from: number; to: number }[] = [];
  for (let from = 0; from < land.path.length; from += 120) {
    const here = all.filter(({ s }) => s >= from && s < from + 120).map(({ mesh }) => mesh);
    const first = here[0];
    if (!first) continue;
    for (const mesh of here) {
      mesh.updateMatrix();
      mesh.geometry.applyMatrix4(mesh.matrix);
    }
    const mesh = new THREE.Mesh(join(here.map((each) => each.geometry)), first.material);
    mesh.renderOrder = first.renderOrder;
    mesh.userData.own = true;
    shown.push({ mesh, from, to: from + 120 });
  }
  return shown;
}
