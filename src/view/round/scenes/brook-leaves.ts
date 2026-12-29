import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import type { Land } from '../../../round/land';
import { place } from '../../place';
import { surface } from '../../surface';
import { group } from '../pieces';
import { mottled, part, skin, tone } from '../shapes';
import type { Course } from './brook-course';

/** Golden leaves: they lie on the moss, and they float on the water. */

export const BEECH = ['#f0a62c', '#e8842a', '#f4c040', '#d8622a', '#c8482a', '#e8b84a'] as const;

/** A beech leaf, bent a little along its middle; about one unit long, along Z. */
function blade(bent: number): THREE.BufferGeometry {
  const light = tone('#ffffff');
  const g = skin(
    3,
    9,
    (i, k, out) => {
      const a = (k / 9) * Math.PI * 2;
      const share = [0.001, 0.62, 1][i] as number;
      const [x, z] = [Math.sin(a) * 0.3 * share * (1 - 0.18 * Math.cos(a)), Math.cos(a) * 0.5 * share];
      out.set(x, Math.abs(x) * bent + 0.16 * z * z, z);
    },
    (i, _k, p, out) => mottled(out, light, p, 0.2, 5).multiplyScalar(i === 0 ? 1.06 : 0.94),
  );
  return g;
}

/** Leaves on the ground as models that can be scattered. */
export function leafModels(register: (name: string, object: THREE.Object3D) => void): string[] {
  return [0.7, 0.25].map((bent, i) => {
    const name = `brook leaf ${i}`;
    register(name, group(part(blade(bent), 'petal')));
    return name;
  });
}

export interface Litterer {
  random: Random;
  land: Land;
  course: Course;
  models: readonly string[];
  put(model: string, s: number, x: number, scale: number, o: { y: number; tilt: number; lean: number; color: string; small: boolean }): void;
}

/** Strews leaves over the way and beside it. `much(s)`: how many, 1 = as many as usual. */
export function litter(p: Litterer, from: number, to: number, much: (s: number) => number): void {
  const { random, land, course } = p;
  for (let s = from; s < to; s += random.range(0.1, 0.62)) {
    if (random.next() > much(s)) continue;
    const at = Math.min(land.path.length, Math.max(0, s));
    // They lie in drifts: some places have many, others hardly any.
    const x = random.range(-1, 1) * (land.width(at) + 6);
    const drift = 0.5 + 0.5 * Math.sin(s * 0.21 + Math.sin(x * 0.4) * 2) * Math.cos(x * 0.33 + s * 0.07);
    if (random.next() > 0.35 + drift) continue;
    if (course.wet(at, x, 0.2)) continue;
    p.put(random.pick(p.models), s, x, random.range(0.34, 0.68), { y: 0.05, tilt: random.range(-0.3, 0.3), lean: random.range(-0.3, 0.3), color: random.pick(BEECH), small: true });
  }
}

interface Afloat {
  from: number;
  long: number;
  /** Where on the way across, and the height there. */
  x: number;
  level(s: number): number;
  speed: number;
  phase: number;
  size: number;
  rough: number;
}

const SEEN = 90;

/** Leaves on the water. They are carried along and turn slowly. */
export class Floaters {
  readonly mesh: THREE.InstancedMesh;
  private readonly all: Afloat[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly colors: THREE.Color[] = [];

  constructor(
    private readonly land: Land,
    course: Course,
    random: Random,
  ) {
    const strew = (from: number, to: number, left: number, right: number, level: (s: number) => number, speed: number, rough: number, each: number): void => {
      const count = Math.min(40, Math.round(((to - from) * (right - left)) / each));
      for (let i = 0; i < count; i++) this.all.push({ from: from + 1, long: to - from - 2, x: random.range(left + 1, right - 1), level, speed: speed * random.range(0.7, 1.2), phase: random.next(), size: random.range(0.5, 0.85), rough });
    };
    for (const { from, to, left, right, level, speed, rough } of course.reaches) strew(from, to, Math.max(left, -22), Math.min(right, 22), level, speed, rough, 26);
    // The lakes are calm.
    for (const hole of land.holes) if (hole.look === 'water' && hole.right > 40) strew(hole.from, hole.to, -26, 26, () => hole.y, 0.25, 0.05, 60);
    this.all.sort((a, b) => a.from - b.from);
    this.mesh = new THREE.InstancedMesh(blade(0.3), surface('petal', 'still'), Math.max(1, this.all.length));
    this.mesh.frustumCulled = false;
    this.mesh.userData.own = true;
    for (let i = 0; i < this.all.length; i++) this.colors.push(tone(random.pick(BEECH)).clone());
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.all.length * 3), 3);
  }

  update(s: number, now: number): void {
    const { mesh, dummy, land } = this;
    let n = 0;
    this.all.forEach((leaf, i) => {
      if (leaf.from > s + SEEN || leaf.from + leaf.long < s - 20) return;
      const t = (((leaf.phase * leaf.long + leaf.speed * now) % leaf.long) + leaf.long) % leaf.long;
      const at = leaf.from + t;
      if (at > s + SEEN || at < s - 20 || at < 0) return;
      const x = leaf.x + (0.5 + leaf.rough) * Math.sin(now * 0.6 + i);
      place(dummy, land.path, at, x, leaf.level(at) + 0.06 + 0.1 * leaf.rough * Math.sin(now * 3 + i * 1.7));
      dummy.rotateY(i * 2.4 + now * (0.2 + leaf.rough) * (i % 2 ? 1 : -1));
      // Where they appear and vanish they are small.
      dummy.scale.setScalar(leaf.size * Math.min(1, t * 0.7, (leaf.long - t) * 0.7) + 0.001);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      mesh.setColorAt(n, this.colors[i] as THREE.Color);
      n++;
    });
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}
