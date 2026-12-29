import * as THREE from 'three';

import type { Solid } from '../../../round/land';
import { type Mesher, type Point, type Tone, tones } from '../../mesher';
import type { PieceMaker } from '../pieces';
import { clockFace, poster, SAND, SLATE, valance } from './station-house';
import { type Bench, BRASS, COAL, CREAM, IRON, lattice, made, NAVY, pane, pillow, PLANK, RED, ring, rod, WHITE } from './station-kit';

/** What she climbs and stands on: roofs over platforms, lamps, galleries and girders of iron, signals, a crane, a water tower. */

const LEAD = tones('#54618c', '#6a78a6');
const TIMBER = tones('#7a4c30', '#8f5d3a', '#643c26');
const WARM = new THREE.Color('#ffc667');
const AMBER = tones('#f0b02e', '#d9941e');
const GREEN = tones('#2f6a58', '#24523f', '#3f8670');

const tallOf = (solid: Solid): number => solid.top - solid.bottom;

/** Boards across the way, from one end to the other. `y`: their upper side. */
function planks(m: Mesher, halfX: number, halfS: number, y: number, tone: readonly Tone[], wide = 0.62): void {
  const count = Math.max(2, Math.round((halfS * 2) / wide));
  const step = (halfS * 2) / count;
  for (let i = 0; i < count; i++) pillow(m, [((i * 7) % 3) * 0.03 - 0.03, y - 0.1, -halfS + (i + 0.5) * step], [halfX * 2, 0.2, step - 0.03], 0.035, tone[(i * 5) % tone.length] as Tone, { fine: 1 });
}

/** The roof over the middle of the platform: slate on wood, carried by arms of iron that reach out from pillars beside the way. */
const canopy: PieceMaker = (solid, { below }) => {
  const { halfX, halfS } = solid;
  return made((b) => {
    b.of('roof').quad([[-halfX, 0, halfS], [halfX, 0, halfS], [halfX, 0, -halfS], [-halfX, 0, -halfS]], SLATE[0] as Tone, 1.05);
    const wood = b.of('wood');
    for (let i = 0; i < 10; i++) {
      const [x0, x1] = [-halfX + (i * halfX) / 5 + 0.02, -halfX + ((i + 1) * halfX) / 5 - 0.02];
      wood.quad([[x0, -0.55, -halfS], [x1, -0.55, -halfS], [x1, -0.55, halfS], [x0, -0.55, halfS]], PLANK[i % 4] as Tone, 0.8, [i * 1.7, 0]);
    }
    // A gutter of lead all around, and the little teeth of wood below it.
    const rim: Point[] = [[-halfX, -0.1, halfS], [halfX, -0.1, halfS], [halfX, -0.1, -halfS], [-halfX, -0.1, -halfS]];
    rim.forEach((p, i) => b.of('metal').beam(p, rim[(i + 1) % 4] as Point, 0.3, 0.34, LEAD[0] as Tone, 0.07));
    valance(wood, -halfX, halfX, -0.2, halfS + 0.06, TIMBER[1] as Tone);
    valance(wood, -halfX, halfX, -0.2, -halfS - 0.06, TIMBER[1] as Tone);
    for (const side of [-1, 1]) turnedValance(wood, -halfS, halfS, side * (halfX + 0.06), TIMBER[1] as Tone);
    // Pillars stand on the left beside the way; their arms carry everything.
    for (const z of [-halfS + 2.2, halfS - 2.2]) {
      const foot = -halfX - 2.1;
      const m = b.of('metal');
      m.lathe([foot, below, z], [0, 1, 0], [[0, 0.75], [0.7, 0.72], [0.9, 0.44], [-below - 3.2, 0.34], [-below - 3.1, 0.5], [-below - 2.8, 0.5], [-below - 2.7, 0.34], [-below - 0.7, 0.3]], 14, IRON[1] as Tone);
      m.beam([foot - 0.3, -0.72, z], [halfX - 0.3, -0.72, z], 0.3, 0.36, IRON[0] as Tone, 0.05);
      const bow = Array.from({ length: 11 }, (_, i): Point => {
        const t = i / 10;
        return [foot + 0.2 + (halfX * 2 - 0.4) * t, -4.6 + 3.8 * Math.sin((t * Math.PI) / 2), z];
      });
      m.tube(bow, 0.17, 7, IRON[1] as Tone);
      for (const [x, r] of [[foot + 1.4, 0.8], [foot + 3, 0.46]] as const) m.tube(ring(14, (a) => [x + Math.cos(a) * r, -1.1 - r + Math.sin(a) * r, z]), 0.07, 5, IRON[2] as Tone, { closed: true });
    }
  });
};

/** `valance` along the way. */
function turnedValance(m: Mesher, z0: number, z1: number, x: number, tone: Tone): void {
  const count = Math.round((z1 - z0) / 0.56);
  const step = (z1 - z0) / count;
  for (let i = 0; i < count; i++) {
    const [a, c] = [z0 + i * step + 0.02, z0 + (i + 1) * step - 0.02];
    const low = -0.2 - 0.95 * (i % 2 ? 1 : 0.78);
    for (const side of [-1, 1]) {
      const first = m.size;
      for (const [z, y] of [[a, -0.2], [a, low + 0.3], [(a + c) / 2, low], [c, low + 0.3], [c, -0.2]] as const) m.vertex(x + side * 0.06, y, z, side, 0, 0, z, -y, tone, 0.8 + 0.25 * (y - low));
      for (let k = 1; k < 4; k++) {
        if (side < 0) m.triangle(first, first + k, first + k + 1);
        else m.triangle(first, first + k + 1, first + k);
      }
    }
  }
}

/** The big station clock. One can stand on its little roof. */
const clock: PieceMaker = (solid) => {
  const { halfX, halfS } = solid;
  const r = halfX * 0.86;
  const y = -0.75 - r * 1.12;
  return made((b) => {
    pillow(b.of('metal'), [0, -0.16, 0], [halfX * 2, 0.34, halfS * 2], 0.1, NAVY[0] as Tone);
    pillow(b.of('gold'), [0, -0.42, 0], [halfX * 1.86, 0.22, halfS * 1.8], 0.08, BRASS[0] as Tone);
    pillow(b.of('metal'), [0, -0.72, 0], [halfX * 1.2, 0.5, halfS * 1.4], 0.12, NAVY[3] as Tone);
    b.of('metal').lathe([0, y, 0], [0, 0, 1], [[-halfS * 0.74, 0.1], [-halfS * 0.74, r * 1.1], [halfS * 0.74, r * 1.1], [halfS * 0.74, 0.1]], 34, NAVY[0] as Tone);
    clockFace(b, [0, y, halfS * 0.7], r * 0.95);
    // The arm that carries it comes from a pillar beside the way, and rolls up at its end.
    const m = b.of('metal');
    const post = -halfX - 3.2;
    m.lathe([post, -solid.top, 0], [0, 1, 0], [[0, 0.8], [0.8, 0.76], [1, 0.46], [solid.top + 0.5, 0.34], [solid.top + 0.9, 0.5], [solid.top + 1.4, 0.04]], 14, IRON[1] as Tone);
    m.beam([post, -1.6, 0], [-halfX * 0.9, -1.6, 0], 0.36, 0.36, IRON[0] as Tone);
    m.tube(Array.from({ length: 9 }, (_, i): Point => [post + 0.2 + 3 * (i / 8), -5.4 + 3.6 * Math.sin((i / 8) * 1.57), 0]), 0.16, 7, IRON[1] as Tone);
    b.of('gold').lathe([0, y - r * 1.12, 0], [0, -1, 0], [[0, 0.5], [0.2, 0.34], [0.5, 0.42], [0.8, 0.02]], 12, BRASS[0] as Tone);
    for (const side of [-1, 1]) m.tube(Array.from({ length: 14 }, (_, i): Point => {
      const a = i * 0.42;
      const far = 0.95 * (1 - i / 17);
      return [side * (halfX * 0.72 + 0.4 + Math.cos(a) * far * 0.8), -1.5 - Math.sin(a) * far, 0];
    }), 0.1, 6, BRASS[2] as Tone);
  });
};

/** A lantern that hangs at the end of an arm. */
export function lantern(b: Bench, [x, y, z]: Point, size = 1): void {
  const k = size;
  b.of('glow').lathe([x, y - 0.95 * k, z], [0, 1, 0], [[0, 0.26 * k], [0.85 * k, 0.42 * k]], 6, new THREE.Color('#ffbe5c'));
  const m = b.of('metal');
  m.lathe([x, y - 0.12 * k, z], [0, 1, 0], [[0, 0.56 * k], [0.12 * k, 0.5 * k], [0.36 * k, 0.2 * k], [0.5 * k, 0.12 * k], [0.62 * k, 0.03]], 6, IRON[1] as Tone);
  m.lathe([x, y - 1.1 * k, z], [0, 1, 0], [[-0.14 * k, 0.03], [0, 0.16 * k], [0.14 * k, 0.32 * k]], 6, IRON[1] as Tone);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    rod(m, [x + Math.sin(a) * 0.27 * k, y - 0.96 * k, z + Math.cos(a) * 0.27 * k], [x + Math.sin(a) * 0.43 * k, y - 0.1 * k, z + Math.cos(a) * 0.43 * k], 0.035 * k, IRON[1] as Tone, 4);
  }
}

/** A lamp post with room for two feet on its top, and two lanterns below. */
const lamppost: PieceMaker = (solid, { below }) => {
  const r = solid.halfS;
  return made((b) => {
    const m = b.of('metal');
    const h = -below;
    m.lathe([0, below, 0], [0, 1, 0], [[0, r * 2.5], [0.4, r * 2.5], [0.6, r * 1.9], [1.7, r * 1.7], [1.9, r * 1.15], [h - 2.7, r * 0.82], [h - 2.6, r * 1.2], [h - 2.3, r * 1.2], [h - 2.2, r * 0.8], [h - 0.6, r * 0.8], [h - 0.35, r * 1.5], [h, r * 1.6], [h, 0.01]], 16, IRON[1] as Tone, (t, a) => 1 + (t > 0.3 && t < 0.7 ? 0.05 * Math.cos(a * 8) : 0));
    for (const y of [-2.45, -0.18]) m.lathe([0, y, 0], [0, 1, 0], [[-0.09, r * 1.62], [0, r * 1.72], [0.09, r * 1.62]], 16, BRASS[1] as Tone);
    for (const side of [-1, 1]) {
      const bow: readonly Point[] = [[side * r * 0.7, -2.2, 0], [side * 1.0, -1.7, 0], [side * 1.7, -1.25, 0], [side * 2.1, -1.55, 0], [side * 2.05, -1.9, 0]];
      m.tube(bow, 0.09, 7, IRON[1] as Tone);
      lantern(b, [side * 2.05, -2.0, 0], 1.25);
    }
  });
};

/** A gallery of iron: boards between two girders, hung up from the roof. `hung`: length of its rods. */
const gallery = (hung: number): PieceMaker => (solid) => {
  const { halfX, halfS } = solid;
  return made((b) => {
    planks(b.of('wood'), halfX - 0.1, halfS, 0, TIMBER);
    const m = b.of('metal');
    for (const side of [-1, 1]) {
      const x = side * (halfX - 0.05);
      m.beam([x, -0.06, halfS], [x, -0.06, -halfS], 0.24, 0.34, NAVY[2] as Tone, 0.05);
      lattice(m, [x, -0.3, halfS], [x, -0.3, -halfS], 1.15, NAVY[0] as Tone, 0.17);
      b.of('gold').beam([x + side * 0.13, -0.06, halfS], [x + side * 0.13, -0.06, -halfS], 0.05, 0.1, BRASS[0] as Tone, 0.01);
      const count = Math.max(2, Math.round(halfS / 3.4));
      for (let i = 0; i <= count && hung > 0; i++) rod(m, [x + side * 0.12, -1, -halfS + 0.4 + (i * (halfS * 2 - 0.8)) / count], [x + side * 0.12, hung, -halfS + 0.4 + (i * (halfS * 2 - 0.8)) / count], 0.075, IRON[2] as Tone, 6);
    }
    for (let z = -halfS + 1; z < halfS; z += 2.4) m.beam([-halfX, -0.42, z], [halfX, -0.42, z], 0.2, 0.2, NAVY[1] as Tone, 0.03);
  });
};

/** A girder of the roof: a plate with rivets on crossed bars. */
const girder: PieceMaker = (solid) => {
  const { halfX, halfS } = solid;
  return made((b) => {
    const m = b.of('metal');
    pillow(m, [0, -0.12, 0], [halfX * 2, 0.24, halfS * 2], 0.05, IRON[2] as Tone, { fine: 1 });
    for (const side of [-1, 1]) {
      pillow(m, [side * (halfX - 0.2), -0.02, 0], [0.4, 0.14, halfS * 2], 0.05, NAVY[2] as Tone, { fine: 1 });
      lattice(m, [side * (halfX - 0.4), -0.35, halfS], [side * (halfX - 0.4), -0.35, -halfS], 2.3, NAVY[1] as Tone, 0.26);
      for (let z = -halfS + 0.5; z < halfS; z += 0.9) b.of('gold').ball(side * (halfX - 0.2), 0.05, z, [0.11, 0.05, 0.11], BRASS[2] as Tone, 7, 4);
    }
    for (let z = -halfS + 1.4; z < halfS; z += 2.8) {
      m.beam([-halfX + 0.4, -2.5, z], [halfX - 0.4, -0.4, z], 0.14, 0.14, NAVY[1] as Tone, 0.02);
      m.beam([halfX - 0.4, -2.5, z], [-halfX + 0.4, -0.4, z], 0.14, 0.14, NAVY[1] as Tone, 0.02);
    }
  });
};

/** One of the great lamps of the hall: a wide green shade that hangs on two rods. */
const lamp: PieceMaker = (solid) => {
  const r = Math.min(solid.halfX, solid.halfS) * 1.12;
  return made((b) => {
    const m = b.of('metal');
    m.lathe([0, 0, 0], [0, -1, 0], [[0, 0.01], [0, r * 0.9], [0.1, r], [0.34, r * 1.06], [0.9, r * 1.32], [1.05, r * 1.34]], 26, (t) => (t < 0.35 ? (GREEN[2] as Tone) : (GREEN[0] as Tone)));
    b.of('window').lathe([0, 0, 0], [0, -1, 0], [[1.04, r * 1.32], [0.7, r * 1.04], [0.6, 0.02]], 26, pane(CREAM[0] as Tone, 0.5));
    b.of('gold').tube(ring(26, (a) => [Math.cos(a) * r * 1.34, -1.05, Math.sin(a) * r * 1.34]), 0.09, 6, BRASS[1] as Tone, { closed: true });
    b.of('glow').ball(0, -1.15, 0, [0.62, 0.7, 0.62], WARM, 14, 10);
    for (const side of [-1, 1]) {
      rod(m, [side * r * 0.96, -0.1, 0], [side * r * 0.96, 3.2, 0], 0.07, BRASS[0] as Tone, 6);
      rod(m, [side * r * 0.96, 3.2, 0], [0, 5.2, 0], 0.07, BRASS[0] as Tone, 6);
    }
    rod(m, [0, 5.2, 0], [0, 15, 0], 0.09, IRON[1] as Tone, 6);
    b.of('gold').tube(ring(12, (a) => [Math.cos(a) * 0.32, 5.2 + Math.sin(a) * 0.32, 0]), 0.09, 6, BRASS[1] as Tone, { closed: true });
  });
};

/** A column of the hall. Leaves of iron around its head, and rings to climb on. */
const column: PieceMaker = (solid, { below }) => {
  const r = solid.halfS;
  const h = -below;
  return made((b) => {
    pillow(b.of('stone'), [0, below + 0.5, 0], [r * 3, 1.4, r * 3], 0.16, SAND[1] as Tone, { fine: 1 });
    const m = b.of('metal');
    m.lathe([0, below + 1.1, 0], [0, 1, 0], [[0, r * 1.3], [0.5, r * 1.26], [0.7, r], [h - 3.6, r * 0.9], [h - 3.5, r * 1.1], [h - 3.2, r * 1.1], [h - 3.1, r * 0.92], [h - 2.2, r * 1.02], [h - 1.5, r * 1.3], [h - 1.1, r * 1.36], [h - 1.1, 0.01]], 22, NAVY[0] as Tone, (t, a) => 1 + (t > 0.2 && t < 0.72 ? 0.045 * Math.cos(a * 10) : 0));
    for (let y = below + 3; y < -4; y += 2.1) m.lathe([0, y, 0], [0, 1, 0], [[-0.13, r * 0.98], [0, r * 1.1], [0.13, r * 0.98]], 22, BRASS[2] as Tone);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      b.of('gold').tube([[cos * r * 0.95, -2.3, sin * r * 0.95], [cos * r * 1.18, -1.3, sin * r * 1.18], [cos * r * 1.52, -0.72, sin * r * 1.52], [cos * r * 1.62, -1.02, sin * r * 1.62]], (t) => 0.2 * (1 - 0.55 * t), 6, BRASS[i % 2] as Tone);
    }
  });
};

/** A round column full of posters. She lands on its roof. */
const posters: PieceMaker = (solid, { below }) => {
  const r = solid.halfS;
  return made((b) => {
    const h = -below;
    pillow(b.of('stone'), [0, below + 0.4, 0], [r * 2.3, 1, r * 2.3], 0.2, SAND[1] as Tone, { fine: 1 });
    b.of('cloth').lathe([0, below + 0.8, 0], [0, 1, 0], [[0, r * 0.94], [h - 2.2, r * 0.94]], 28, CREAM[1] as Tone);
    b.of('metal').lathe([0, -1.5, 0], [0, 1, 0], [[-0.4, r * 0.95], [-0.2, r * 1.1], [0.1, r * 1.12], [0.5, r * 1.02], [1.1, r * 1.06], [1.3, r * 1.14], [1.5, r * 1.06], [1.5, 0.01]], 28, GREEN[0] as Tone);
    b.of('gold').tube(ring(28, (a) => [Math.cos(a) * r * 1.13, -0.2, Math.sin(a) * r * 1.13]), 0.1, 6, BRASS[1] as Tone, { closed: true });
    // Flat posters around a round column: six on each of two rows.
    for (let i = 0; i < 12; i++) {
      const a = ((i % 6) / 6) * Math.PI * 2 + (i > 5 ? 0.5 : 0);
      const one = made((p) => poster(p, [0, 0, 0], r * 0.86, 2.6, i * 3 + 1));
      one.rotation.y = a;
      one.position.set(Math.sin(a) * r * 0.9, i > 5 ? -3.3 : -6.2, Math.cos(a) * r * 0.9);
      one.updateMatrixWorld(true);
      one.traverse((node) => {
        if (node instanceof THREE.Mesh) b.add(node.material.name as string, (node.geometry as THREE.BufferGeometry).applyMatrix4(node.matrixWorld));
      });
    }
  });
};

/** A mast with irons to climb on, and arms for the wires. */
const mast: PieceMaker = (solid, { below }) => {
  const r = solid.halfS;
  return made((b) => {
    const h = -below;
    b.of('wood').lathe([0, below, 0], [0, 1, 0], [[0, r * 1.15], [h - 0.4, r * 0.85], [h - 0.35, r * 1.3], [h, r * 1.35], [h, 0.01]], 16, TIMBER[1] as Tone);
    for (let y = below + 1.4; y < -1.4; y += 0.9) for (const side of [-1, 1]) b.of('metal').tube([[side * r * 0.8, y, 0.2], [side * (r + 0.55), y, 0.2], [side * (r + 0.6), y + 0.22, 0.2]], 0.07, 6, IRON[1] as Tone);
    for (const y of [-1.6, -3]) {
      b.of('wood').beam([-2.6, y, -0.3], [2.6, y, -0.3], 0.3, 0.3, TIMBER[0] as Tone);
      for (const x of [-2.3, -1.5, 1.5, 2.3]) b.of('glass').lathe([x, y + 0.15, -0.3], [0, 1, 0], [[0, 0.2], [0.18, 0.24], [0.24, 0.16], [0.42, 0.18], [0.5, 0.02]], 10, new THREE.Color('#7fd0c8'));
    }
  });
};

/** Brass pipes of the pneumatic post, tied together. On top is a lid. */
const pipes: PieceMaker = (solid, { below }) => {
  const r = solid.halfS;
  return made((b) => {
    const m = b.of('gold');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62];
      const out: Point[] = i === 0 ? [[x + 1.6, below - 0.2, z], [x + 0.7, below + 1.1, z]] : [[x, below - 0.4, z]];
      m.tube([...out, [x, below + 2.4, z], [x, -1.4, z], [x * 0.9, -0.5, z * 0.9]], r * 0.36, 10, BRASS[i % 3] as Tone);
    }
    for (let y = below + 2; y < -1; y += 2.2) b.of('metal').lathe([0, y, 0], [0, 1, 0], [[-0.22, r * 0.98], [-0.2, r * 1.06], [0.2, r * 1.06], [0.22, r * 0.98]], 18, NAVY[0] as Tone);
    b.of('metal').lathe([0, -0.5, 0], [0, 1, 0], [[-0.2, r * 0.9], [0, r * 1.2], [0.4, r * 1.22], [0.5, r * 1.1], [0.5, 0.01]], 20, NAVY[2] as Tone);
    // A window through which one sees the capsules rush by, and a brass gauge.
    b.of('window').lathe([0, below + 4.4, r * 0.96], [0, 0, 1], [[0, 0.42], [0.12, 0.4], [0.14, 0.01]], 16, pane(CREAM[0] as Tone, 0.55));
    m.lathe([0, below + 4.4, r * 0.96], [0, 0, 1], [[0, 0.5], [0.18, 0.5], [0.2, 0.42]], 16, BRASS[1] as Tone);
  });
};

/** A tower of iron with a wide ladder in front. */
const ladder: PieceMaker = (solid) => {
  const { halfX, halfS } = solid;
  const h = tallOf(solid);
  return made((b) => {
    const m = b.of('metal');
    for (const side of [-1, 1]) {
      for (const z of [halfS - 0.15, -halfS + 0.15]) m.beam([side * (halfX - 0.16), -h, z], [side * (halfX - 0.16), 0, z], 0.32, 0.32, NAVY[0] as Tone, 0.05);
      for (let y = -h; y < -2; y += 2.6) m.beam([side * (halfX - 0.16), y, halfS - 0.15], [side * (halfX - 0.16), y + 2.6, -halfS + 0.15], 0.12, 0.12, IRON[2] as Tone, 0.02);
    }
    b.of('wood').quad([[-halfX + 0.2, -h, halfS - 0.42], [halfX - 0.2, -h, halfS - 0.42], [halfX - 0.2, 0, halfS - 0.42], [-halfX + 0.2, 0, halfS - 0.42]], TIMBER[0] as Tone, 0.72);
    for (let y = -h + 0.5; y < -0.2; y += 0.62) rod(b.of('gold'), [-halfX + 0.1, y, halfS + 0.04], [halfX - 0.1, y, halfS + 0.04], 0.11, BRASS[Math.round(y * 5) % 2 ? 0 : 2] as Tone, 8);
    pillow(b.of('wood'), [0, -0.1, 0], [halfX * 2, 0.2, halfS * 2], 0.05, PLANK[0] as Tone, { fine: 1 });
  });
};

/** A bridge for people over the tracks. */
const footbridge: PieceMaker = (solid, { below }) => {
  const { halfX, halfS } = solid;
  const base = gallery(0)(solid, {} as never) as THREE.Group;
  base.add(
    made((b) => {
      const m = b.of('metal');
      for (const z of [-halfS + 1, halfS - 1]) {
        for (const side of [-1, 1]) {
          m.beam([side * (halfX + 1), below, z], [side * (halfX - 0.3), -1.3, z], 0.44, 0.44, NAVY[0] as Tone, 0.06);
          pillow(b.of('stone'), [side * (halfX + 1), below + 0.4, z], [1.5, 1.2, 1.5], 0.14, SAND[1] as Tone, { fine: 1 });
        }
        for (let y = below + 1.5; y < -3; y += 3.4) {
          m.beam([-halfX - 0.8, y, z], [halfX + 0.6, y + 3, z], 0.15, 0.15, NAVY[1] as Tone, 0.02);
          m.beam([halfX + 0.8, y, z], [-halfX - 0.6, y + 3, z], 0.15, 0.15, NAVY[1] as Tone, 0.02);
        }
      }
    }),
  );
  return base;
};

/** The disc of a distant signal: it lies flat on its mast, goes up and down, and has a lamp below. */
const semaphore: PieceMaker = (solid, { below }) => {
  const { halfX, halfS } = solid;
  return made((b) => {
    const m = b.of('metal');
    const plate = (kx: number, y: number, h: number, tone: Tone): void => pillow(m, [0, y, 0], [halfX * 2 * kx, h, halfS * 2 * kx], 0.06, tone, { fine: 1 });
    plate(1, -0.14, 0.28, WHITE);
    plate(0.88, 0, 0.05, AMBER[0] as Tone);
    plate(0.42, 0.02, 0.06, RED);
    for (const side of [-1, 1]) m.beam([side * halfX * 0.6, -0.4, halfS * 0.9], [side * halfX * 0.6, -0.4, -halfS * 0.9], 0.22, 0.28, IRON[1] as Tone, 0.04);
    // The mast is long enough for its deepest place.
    m.lathe([0, below - 2, 0], [0, 1, 0], [[0, 0.5], [-below + 1.4, 0.34], [-below + 1.5, 0.62], [-below + 1.7, 0.62]], 14, WHITE);
    for (let y = below; y < -2; y += 2.4) m.lathe([0, y, 0], [0, 1, 0], [[0, 0.47], [1.1, 0.46]], 14, RED);
    for (const side of [-1, 1]) {
      m.lathe([side * 1.1, -1.7, 0.3], [0, 0, 1], [[-0.2, 0.3], [0, 0.44], [0.3, 0.48], [0.34, 0.4]], 14, IRON[1] as Tone);
      b.of('glow').lathe([side * 1.1, -1.7, 0.5], [0, 0, 1], [[0, 0.36], [0.12, 0.26], [0.16, 0.01]], 14, new THREE.Color(side < 0 ? '#ff4a30' : '#30ff9a'));
      m.beam([0, -1.3, 0.1], [side * 1.1, -1.4, 0.3], 0.14, 0.14, IRON[1] as Tone, 0.02);
    }
  });
};

/** The cabin of the signalman: windows on all sides, levers behind them, and a flat roof. */
const signalbox: PieceMaker = (solid, { below }) => {
  const { halfX, halfS } = solid;
  return made((b) => {
    pillow(b.of('metal'), [0, -0.18, 0], [halfX * 2, 0.36, halfS * 2], 0.1, LEAD[0] as Tone);
    pillow(b.of('wood'), [0, -0.55, 0], [halfX * 1.92, 0.42, halfS * 1.94], 0.08, TIMBER[1] as Tone, { fine: 1 });
    const [w, l] = [halfX * 0.86, halfS * 0.86];
    const [sill, floor] = [-3.6, -5.6];
    const wood = b.of('wood');
    const glass = b.of('window');
    for (const [p, q] of [[[-w, l], [w, l]], [[w, l], [w, -l]], [[w, -l], [-w, -l]], [[-w, -l], [-w, l]]] as const) {
      const at = (t: number, y: number, out = 0): Point => {
        const [x, z] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
        return [x * (1 + out / w), y, z * (1 + out / l)];
      };
      wood.quad([at(0, floor), at(1, floor), at(1, sill), at(0, sill)], CREAM[1] as Tone, [0.8, 0.8, 1, 1]);
      glass.quad([at(0, sill), at(1, sill), at(1, -0.75), at(0, -0.75)], new THREE.Color('#ffbe62'), [0.75, 0.75, 1, 1]);
      const bars = Math.abs(q[0] - p[0]) > 0.1 ? 4 : 6;
      for (let i = 0; i <= bars; i++) wood.beam(at(i / bars, sill - 0.1, 0.06), at(i / bars, -0.7, 0.06), 0.2, 0.2, GREEN[0] as Tone, 0.03);
      for (const y of [sill, -1.7]) wood.beam(at(0, y, 0.06), at(1, y, 0.06), 0.24, 0.24, GREEN[0] as Tone, 0.03);
    }
    // Dark levers behind the front panes.
    for (let i = 0; i < 7; i++) glass.quad([[-1.6 + i * 0.5, sill, l + 0.02], [-1.5 + i * 0.5, sill, l + 0.02], [-1.35 + i * 0.5, sill + 1.1, l + 0.02], [-1.45 + i * 0.5, sill + 1.1, l + 0.02]], new THREE.Color('#5a2f16'), 0.6);
    pillow(wood, [0, floor - 0.15, 0], [w * 2.3, 0.3, l * 2.2], 0.06, TIMBER[0] as Tone, { fine: 1 });
    for (const x of [-w, w]) for (const z of [-l, l]) b.of('metal').beam([x * 1.3, below, z * 1.1], [x, floor - 0.2, z], 0.4, 0.4, NAVY[0] as Tone, 0.06);
    for (const z of [-l, l]) lattice(b.of('metal'), [-w * 1.1, floor - 1, z], [w * 1.1, floor - 1, z], 2, NAVY[1] as Tone, 0.18);
  });
};

/** The bridge of a crane high up in the shed. It rolls on legs beside the way. */
const gantry: PieceMaker = (solid, { below }) => {
  const { halfX, halfS } = solid;
  const root = girder(solid, {} as never) as THREE.Group;
  root.add(
    made((b) => {
      const m = b.of('metal');
      const reach = 14.6;
      for (const z of [-halfS * 0.6, halfS * 0.6]) {
        lattice(m, [-reach, -2.7, z], [reach, -2.7, z], 1.7, AMBER[1] as Tone, 0.24);
        for (const side of [-1, 1]) m.beam([side * reach, below, z * 1.5], [side * (reach - 0.4), -2.6, z], 0.6, 0.6, AMBER[0] as Tone, 0.08);
      }
      for (const side of [-1, 1]) pillow(m, [side * reach, below + 0.7, 0], [1.2, 1.1, halfS * 2.6], 0.2, IRON[1] as Tone, { fine: 1 });
      // Stripes at the ends, so that nobody runs into it.
      for (const z of [halfS + 0.02, -halfS - 0.02]) for (let i = 0; i < 7; i++) m.beam([-halfX + 0.4 + i * (halfX / 3.6), -0.32, z], [-halfX + 0.8 + i * (halfX / 3.6), 0.0, z], 0.3, 0.08, i % 2 ? (COAL[0] as Tone) : (AMBER[0] as Tone), 0.02);
    }),
  );
  return root;
};

/** A coal tub that hangs on a rail. */
const tub: PieceMaker = (solid) => {
  const { halfX, halfS } = solid;
  return made((b) => {
    const m = b.of('metal');
    const [w, l] = [halfX, halfS];
    const wall = (p: Point, q: Point, r: Point, t: Point): void => m.quad([p, q, r, t], IRON[0] as Tone, [0.7, 0.7, 1.05, 1.05]);
    const low = -2.3;
    const k = 0.72;
    wall([-w * k, low, l * k], [w * k, low, l * k], [w, 0, l], [-w, 0, l]);
    wall([w * k, low, -l * k], [-w * k, low, -l * k], [-w, 0, -l], [w, 0, -l]);
    wall([w * k, low, l * k], [w * k, low, -l * k], [w, 0, -l], [w, 0, l]);
    wall([-w * k, low, -l * k], [-w * k, low, l * k], [-w, 0, l], [-w, 0, -l]);
    const rim: Point[] = [[-w, -0.05, l], [w, -0.05, l], [w, -0.05, -l], [-w, -0.05, -l]];
    rim.forEach((p, i) => m.beam(p, rim[(i + 1) % 4] as Point, 0.26, 0.24, AMBER[0] as Tone, 0.05));
    coal(b, w * 0.93, l * 0.93, 0, 60);
    for (const side of [-1, 1]) {
      m.beam([side * (w + 0.1), -0.4, 0], [side * (w + 0.1), 3.4, 0], 0.24, 0.34, IRON[1] as Tone, 0.04);
      b.of('gold').lathe([side * (w + 0.1), -0.4, 0], [1, 0, 0], [[-0.24, 0.34], [0.24, 0.34]], 12, BRASS[0] as Tone);
    }
    m.beam([-w - 0.2, 3.4, 0], [w + 0.2, 3.4, 0], 0.32, 0.36, IRON[1] as Tone, 0.05);
    for (const z of [-0.7, 0.7]) m.lathe([0, 4.6, z], [1, 0, 0], [[-0.2, 0.62], [-0.1, 0.5], [0.1, 0.5], [0.2, 0.62]], 16, IRON[2] as Tone);
    m.beam([0, 3.5, 0], [0, 4.7, 0], 0.5, 1.6, IRON[1] as Tone, 0.06);
  });
};

/** Lumps of coal that fill a box; its upper side is level. */
export function coal(b: Bench, halfX: number, halfS: number, y: number, count: number, size = 1): void {
  const m = b.of('claw');
  m.quad([[-halfX, y - 0.22, halfS], [halfX, y - 0.22, halfS], [halfX, y - 0.22, -halfS], [-halfX, y - 0.22, -halfS]], COAL[2] as Tone);
  for (let i = 0; i < count; i++) {
    const [u, v] = [((i * 0.6180339) % 1) * 2 - 1, ((i * 0.7548776) % 1) * 2 - 1];
    const r = size * (0.3 + 0.16 * Math.sin(i * 5.3));
    pillow(m, [u * (halfX - r), y - r * 0.55, v * (halfS - r)], [r * 2, r * 1.5, r * 1.9], r * 0.3, COAL[i % 3] as Tone, { turn: i * 1.9, tilt: Math.sin(i * 3.1) * 0.3, fine: 1 });
  }
}

/** A bunker of boards full of coal. */
const coalbox: PieceMaker = (solid) => {
  const { halfX, halfS } = solid;
  const h = tallOf(solid);
  return made((b) => {
    coal(b, halfX - 0.12, halfS - 0.12, 0, Math.round(halfX * halfS * 9));
    const m = b.of('wood');
    for (let y = -h; y < -0.3; y += 0.62) {
      const tone = TIMBER[Math.abs(Math.round(y * 3)) % 3] as Tone;
      for (const side of [-1, 1]) {
        pillow(m, [side * (halfX - 0.08), y + 0.3, 0], [0.18, 0.58, halfS * 2], 0.04, tone, { fine: 1 });
        pillow(m, [0, y + 0.3, side * (halfS - 0.08)], [halfX * 2, 0.58, 0.18], 0.04, tone, { fine: 1 });
      }
    }
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.of('metal').beam([x * (halfX - 0.02), -h, z * (halfS - 0.02)], [x * (halfX - 0.02), 0.02, z * (halfS - 0.02)], 0.3, 0.3, IRON[1] as Tone, 0.05);
  });
};

/** The water tower: a tub of thick boards with hoops of iron, on a frame of beams. */
const watertower: PieceMaker = (solid, { below }) => {
  const { halfX, halfS } = solid;
  return made((b) => {
    planks(b.of('wood'), halfX, halfS, 0, TIMBER, 0.8);
    const [w, l] = [halfX * 0.94, halfS * 0.94];
    const deep = 6.4;
    const m = b.of('wood');
    const around: Point[] = [];
    const n = 44;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const k = 1 / (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** 0.2;
      around.push([c * w * k, 0, s * l * k]);
    }
    around.forEach(([x, , z], i) => {
      const [nx, , nz] = around[(i + 1) % n] as Point;
      m.quad([[nx * 0.96, -deep, nz * 0.96], [x * 0.96, -deep, z * 0.96], [x, -0.2, z], [nx, -0.2, nz]], PLANK[(i * 3) % 4] as Tone, [0.72, 0.72, 1, 1], [i * 2.3, 0]);
    });
    for (const y of [-0.7, -2.4, -4.2, -5.9]) b.of('metal').tube(around.map(([x, , z]): Point => [x * (1.01 + y * 0.006), y, z * (1.01 + y * 0.006)]), 0.13, 6, IRON[1] as Tone, { closed: true });
    pillow(m, [0, -deep - 0.3, 0], [w * 2.05, 0.6, l * 2.05], 0.1, TIMBER[0] as Tone, { fine: 1 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.beam([x * (w + 0.7), below, z * (l + 0.4)], [x * w * 0.84, -deep - 0.5, z * l * 0.84], 0.66, 0.66, TIMBER[0] as Tone, 0.08);
    for (let y = below + 1; y < -deep - 3; y += 4) {
      for (const z of [-1, 1]) {
        m.beam([-w - 0.5, y, z * (l + 0.2)], [w * 0.95, y + 3.6, z * l * 0.95], 0.26, 0.26, TIMBER[2] as Tone);
        m.beam([w + 0.5, y, z * (l + 0.2)], [-w * 0.95, y + 3.6, z * l * 0.95], 0.26, 0.26, TIMBER[2] as Tone);
      }
    }
    // The pipe that brings the water up.
    b.of('metal').tube([[0, below, 0], [0, -deep, 0]], 0.5, 12, NAVY[0] as Tone);
  });
};

/** Two wires of the telegraph, twisted, on which she can run. */
const wire: PieceMaker = (solid) => {
  const { halfS, aside, sag, riseS } = solid;
  const at = (t: number, dx = 0, dy = 0): Point => [(aside / 2) * t + dx, riseS * halfS * t - sag * (1 - t * t) - 0.14 + dy, -halfS * t];
  return made((b) => {
    for (const k of [0, 1]) b.of('gold').tube(Array.from({ length: 61 }, (_, i) => at(-1 + i / 30, Math.cos(i * 0.9 + k * 3.14) * 0.09, Math.sin(i * 0.9 + k * 3.14) * 0.09)), 0.09, 6, tones('#c9773c', '#e0935a')[k] as Tone);
    for (const dy of [2.4, 3.4]) b.of('claw').tube(Array.from({ length: 21 }, (_, i) => at(-1 + i / 10, 2.4 * (dy > 3 ? 1 : -1), dy)), 0.05, 5, IRON[1] as Tone);
  });
};

export const IRON_PIECES: Readonly<Record<string, PieceMaker>> = { canopy, clock, lamppost, gallery: gallery(9), girder, lamp, column, posters, mast, pipes, ladder, footbridge, semaphore, signalbox, gantry, tub, coalbox, watertower, wire };
