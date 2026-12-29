import * as THREE from 'three';

import { Random } from '../../core/rng';
import { Mesher, tones } from '../mesher';
import { surface } from '../surface';

/** Pigeons of the town: they walk about and peck, and fly up when somebody comes too near. */

const GREY = tones('#8d97a8', '#6f7a90', '#a9b2c0', '#b7a49a');
const NECK = tones('#4f7f78', '#7a5a86');
const DARK = new THREE.Color('#39404e');
const PINK = new THREE.Color('#e08a78');
const WHITE = new THREE.Color('#eef0f4');

/** The body without wings; it looks to +Z, its feet are at y = 0. */
function body(): THREE.BufferGeometry {
  const m = new Mesher();
  m.ball(0, 0.36, -0.02, [0.21, 0.21, 0.36], GREY[0] as THREE.Color, 12, 9);
  m.ball(0, 0.44, 0.22, [0.15, 0.2, 0.17], NECK[0] as THREE.Color, 10, 8);
  m.ball(0, 0.68, 0.33, [0.115, 0.12, 0.13], GREY[1] as THREE.Color, 10, 8);
  m.lathe([0, 0.66, 0.44], [0, -0.25, 1], [[0, 0.045], [0.13, 0.004]], 6, DARK);
  m.ball(0, 0.7, 0.45, [0.035, 0.03, 0.03], WHITE, 6, 4);
  for (const s of [-1, 1]) {
    m.ball(s * 0.1, 0.71, 0.38, 0.026, new THREE.Color('#e8742a'), 6, 5);
    m.ball(s * 0.118, 0.712, 0.385, 0.013, DARK, 5, 4);
    m.tube([[s * 0.08, 0.2, 0.02], [s * 0.09, 0.02, 0.03]], 0.02, 5, PINK);
    for (const a of [-0.5, 0, 0.5]) m.tube([[s * 0.09, 0.02, 0.03], [s * 0.09 + Math.sin(a) * 0.1, 0.012, 0.03 + Math.cos(a) * 0.1]], 0.014, 4, PINK);
  }
  // The tail, with a dark band at its end.
  m.board(-0.12, 0.12, [0, 0], [0.3, 0.3], 0.02, 0.04, GREY[0] as THREE.Color, 0.01);
  const g = m.geometry();
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  // The board above is the tail: it lies behind the body.
  const last = p.count - 40;
  for (let i = last; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    p.setXYZ(i, x * (1 + y), 0.34 + z - y * 0.12, -0.26 - y);
  }
  g.computeVertexNormals();
  return g;
}

/** A wing that is spread to the right (+X) from its shoulder at the origin. */
function wing(): THREE.BufferGeometry {
  const m = new Mesher();
  const outline: readonly (readonly [x: number, front: number, back: number])[] = [[0, 0.16, -0.24], [0.2, 0.2, -0.26], [0.42, 0.18, -0.26], [0.62, 0.08, -0.24], [0.78, -0.08, -0.2]];
  for (const side of [1, -1]) {
    const first = m.size;
    for (const [x, front, back] of outline) for (const t of [0, 0.5, 1]) m.vertex(x, 0.015 * side + 0.03 * Math.sin(t * Math.PI), front + (back - front) * t, 0, side, 0, 0, 0, t === 1 ? DARK : t === 0.5 ? (GREY[2] as THREE.Color) : (GREY[1] as THREE.Color), side > 0 ? 1 : 0.8);
    for (let i = 0; i < outline.length - 1; i++) for (let k = 0; k < 2; k++) {
      const q = first + i * 3 + k;
      const quad = [q, q + 1, q + 4, q + 3] as const;
      if (side > 0) {
        m.triangle(quad[0], quad[1], quad[2]);
        m.triangle(quad[0], quad[2], quad[3]);
      } else {
        m.triangle(quad[0], quad[2], quad[1]);
        m.triangle(quad[0], quad[3], quad[2]);
      }
    }
  }
  return m.geometry();
}

interface Pigeon {
  s: number;
  home: THREE.Vector3;
  turn: number;
  phase: number;
  size: number;
  /** Seconds since it flew up, or -1. */
  up: number;
  /** Direction of its flight. */
  away: THREE.Vector3;
}

export interface PigeonPlace {
  s: number;
  /** World place of its feet. */
  at: THREE.Vector3;
  size?: number;
}

const m4 = new THREE.Matrix4();
const local = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const p = new THREE.Vector3();
const scale = new THREE.Vector3();
const flat = new THREE.Vector3();

export class Pigeons {
  readonly group = new THREE.Group();
  private readonly birds: Pigeon[];
  private readonly bodies: THREE.InstancedMesh;
  private readonly wings: THREE.InstancedMesh;

  /** `fly`: called when some of them take off together. */
  constructor(places: readonly PigeonPlace[], private readonly fly: () => void = () => undefined, seed = 'pigeons') {
    const random = new Random(seed);
    this.birds = places.map(({ s, at, size = 1.35 }) => ({ s, home: at.clone(), turn: random.range(0, 6.28), phase: random.range(0, 20), size: size * random.range(0.9, 1.1), up: -1, away: new THREE.Vector3() }));
    this.bodies = new THREE.InstancedMesh(body(), surface('skin'), this.birds.length);
    this.wings = new THREE.InstancedMesh(wing(), surface('petal'), this.birds.length * 2);
    for (const mesh of [this.bodies, this.wings]) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  /** All that are near fly up, whether she is there or not. */
  scare(from: THREE.Vector3, far = 30): void {
    for (const bird of this.birds) if (bird.up < 0 && bird.home.distanceTo(from) < far) this.leave(bird, from, Math.random() * 0.5);
  }

  private leave(bird: Pigeon, from: THREE.Vector3, wait = 0): void {
    bird.up = -wait;
    if (bird.up === 0) bird.up = 0.001;
    bird.away.subVectors(bird.home, from).setY(0);
    if (bird.away.lengthSq() < 0.01) bird.away.set(1, 0, 0);
    bird.away.normalize().applyAxisAngle(UP, (Math.random() - 0.5) * 1.6);
  }

  /** `s`: where she is on the way. */
  update(dt: number, hero: THREE.Vector3, time: number, s: number): void {
    let n = 0;
    let started = 0;
    for (const bird of this.birds) {
      if (Math.abs(bird.s - s) > 120) {
        if (bird.up > 0) bird.up = -1;
        continue;
      }
      if (bird.up === -1 && flat.subVectors(bird.home, hero).setY((bird.home.y - hero.y) * 0.5).length() < 6.5) {
        this.leave(bird, hero, Math.random() * 0.22);
        started++;
      }
      const t = time + bird.phase;
      let [flap, fold] = [0, 1];
      if (bird.up !== -1) bird.up += dt;
      if (bird.up > 0) {
        // Up in a steep curve, a round over the roofs, and away.
        const u = bird.up;
        if (u > 9) continue;
        const far = 5.5 * u + 1.1 * u * u;
        const turn = Math.atan2(bird.away.x, bird.away.z) + 0.16 * u;
        p.copy(bird.home).addScaledVector(bird.away, far);
        p.x += Math.sin(turn + 1.57) * u * u * 0.35;
        p.z += Math.cos(turn + 1.57) * u * u * 0.35;
        p.y += 7.5 * u * Math.exp(-u * 0.12);
        flap = Math.sin(u * 34 + bird.phase) * (u < 2 ? 1.05 : 0.7);
        fold = 0;
        e.set(-0.55 * Math.exp(-u * 0.9), turn, 0.2 * Math.sin(u * 2), 'YXZ');
      } else {
        // It walks a few steps, stops, and pecks.
        const walk = Math.floor(t / 2.4);
        const peck = walk % 3 === 0 ? Math.max(0, Math.sin(t * 7)) ** 2 : 0;
        const step = walk % 3 === 1 ? (t % 2.4) / 2.4 : 0;
        const heading = bird.turn + Math.sin(walk * 2.1) * 1.4;
        p.copy(bird.home);
        p.x += Math.sin(heading) * step * 0.5;
        p.z += Math.cos(heading) * step * 0.5;
        e.set(peck * 0.85 + (step ? 0.09 * Math.sin(t * 13) : 0), heading, 0, 'YXZ');
      }
      m4.compose(p, q.setFromEuler(e), scale.setScalar(bird.size));
      this.bodies.setMatrixAt(n, m4);
      for (const side of [1, -1]) {
        // Folded wings lie along the body.
        local.makeRotationFromEuler(e2.set(0, fold * side * 1.42, side * (flap + fold * -0.18), 'YZX')).scale(scale2.set(side, 1, 1)).setPosition(side * (0.13 + 0.06 * fold), 0.5 - 0.06 * fold, 0.05 + 0.1 * fold);
        this.wings.setMatrixAt(n * 2 + (side > 0 ? 0 : 1), local.premultiply(m4));
      }
      n++;
    }
    this.bodies.count = n;
    this.wings.count = n * 2;
    this.group.visible = n > 0;
    this.bodies.instanceMatrix.needsUpdate = this.wings.instanceMatrix.needsUpdate = true;
    if (started > 1) this.fly();
  }

  dispose(): void {
    for (const mesh of [this.bodies, this.wings]) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
  }
}
const UP = new THREE.Vector3(0, 1, 0);
const e2 = new THREE.Euler();
const scale2 = new THREE.Vector3();

/** Where pigeons sit: scattered around a place. */
export function flock(at: THREE.Vector3, s: number, count: number, radius: number, seed: string): PigeonPlace[] {
  const random = new Random(seed);
  return Array.from({ length: count }, () => {
    const a = random.range(0, 6.28);
    const r = radius * Math.sqrt(random.next());
    return { s, at: new THREE.Vector3(at.x + Math.cos(a) * r, at.y, at.z + Math.sin(a) * r) };
  });
}
