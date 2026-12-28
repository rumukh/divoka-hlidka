import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import { materialName, surface } from '../surface';
import { Copies, takeOff } from './copies';

/** Who lives in the library: books that fly in flocks, their young in the nests, moths, and soldiers who drink ink. */

const COLOURS = ['#a83240', '#2f5f96', '#3f7a52', '#b8803a', '#6a4488', '#2f7a80', '#c8b48c'].map((c) => new THREE.Color(c));
const product = new THREE.Matrix4();
const turned = new THREE.Matrix4();
const helper = new THREE.Object3D();
const ahead = new THREE.Vector3();

/** Copies of one model that are placed anew in every picture. The covers of each have a colour of their own. */
class Herd {
  readonly meshes: { mesh: THREE.InstancedMesh; matrix: THREE.Matrix4 }[] = [];

  constructor(assets: Assets, model: string, most: number, dyes: readonly THREE.Color[] | null, seed: number) {
    for (const part of assets.parts(model)) {
      const kind = materialName(part.material);
      const mesh = new THREE.InstancedMesh(part.geometry, surface(kind), most);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      if (dyes && kind === 'skin') {
        const rng = new Random(`herd${seed}`);
        for (let i = 0; i < most; i++) mesh.setColorAt(i, rng.pick(dyes));
      }
      this.meshes.push({ mesh, matrix: part.matrix });
    }
  }

  put(i: number, place: THREE.Matrix4): void {
    for (const { mesh, matrix } of this.meshes) mesh.setMatrixAt(i, product.multiplyMatrices(place, matrix));
  }

  show(count: number): void {
    for (const { mesh } of this.meshes) {
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

/** Many of one kind that beat their wings: books or moths. */
export class Winged {
  readonly group = new THREE.Group();
  private readonly body: Herd;
  private readonly wings: { herd: Herd; root: THREE.Matrix4; side: number }[];
  private count = 0;

  constructor(
    assets: Assets,
    model: 'flyer' | 'moth',
    private readonly most: number,
    colours: readonly THREE.Color[] = COLOURS,
  ) {
    const roots = takeOff(assets, model, { [`${model}_left`]: `${model}_wing_left`, [`${model}_right`]: `${model}_wing_right` });
    const dyes = model === 'flyer' ? colours : null;
    this.body = new Herd(assets, `${model}_body`, most, dyes, 1);
    this.wings = (['left', 'right'] as const).map((side) => ({ herd: new Herd(assets, `${model}_wing_${side}`, most, dyes, 1), root: roots[`${model}_${side}`] as THREE.Matrix4, side: side === 'left' ? -1 : 1 }));
    for (const herd of [this.body, ...this.wings.map(({ herd }) => herd)]) for (const { mesh } of herd.meshes) this.group.add(mesh);
  }

  begin(): void {
    this.count = 0;
  }

  /** `along`: where it flies; `beat`: the angle of its wings, positive = up; `lean`: how far it leans into a curve. */
  add(at: THREE.Vector3, along: THREE.Vector3, size: number, beat: number, lean = 0): void {
    if (this.count >= this.most) return;
    helper.position.copy(at);
    helper.scale.setScalar(size);
    helper.up.set(0, 1, 0);
    // Models look to +Z.
    helper.lookAt(ahead.copy(at).add(along));
    helper.rotateZ(lean);
    helper.updateMatrix();
    this.body.put(this.count, helper.matrix);
    for (const { herd, root, side } of this.wings) herd.put(this.count, turned.makeRotationZ(side * beat).premultiply(root).premultiply(helper.matrix));
    this.count++;
  }

  end(): void {
    this.body.show(this.count);
    for (const { herd } of this.wings) herd.show(this.count);
  }

  dispose(): void {
    for (const herd of [this.body, ...this.wings.map((w) => w.herd)]) for (const { mesh } of herd.meshes) mesh.dispose();
  }
}

/** Where number `i` of a flock is now, and where it flies to. Gives its size; 0 = it is not there. */
export type Course = (i: number, t: number, s: number, at: THREE.Vector3, along: THREE.Vector3) => number;

/** Flocks of books or moths, each with its own course. They are drawn while the hero is between two places. */
export class Flocks {
  readonly winged: Winged;
  private readonly flocks: { from: number; to: number; count: number; course: Course; beat: number }[] = [];
  private readonly at = new THREE.Vector3();
  private readonly along = new THREE.Vector3();

  /** `colours`: those of their covers. */
  constructor(assets: Assets, model: 'flyer' | 'moth', most: number, colours?: readonly THREE.Color[]) {
    this.winged = new Winged(assets, model, most, colours);
  }

  /** `beat`: how fast they beat their wings. */
  add(from: number, to: number, count: number, course: Course, beat = 7): void {
    this.flocks.push({ from, to, count, course, beat });
  }

  update(t: number, s: number): void {
    const { winged, at, along } = this;
    winged.begin();
    for (const { from, to, count, course, beat } of this.flocks) {
      if (s < from || s > to) continue;
      for (let i = 0; i < count; i++) {
        const size = course(i, t, s, at, along);
        if (size <= 0.01) continue;
        // Some strokes, then they glide for a moment.
        const glide = THREE.MathUtils.smoothstep(Math.sin(t * 0.9 + i * 2.7), 0.3, 0.7);
        winged.add(at, along, size, 0.24 + 0.64 * Math.sin(t * beat + i * 2.1) * (1 - 0.8 * glide), Math.sin(t * 0.7 + i * 1.3) * 0.16);
      }
    }
    winged.end();
  }

  dispose(): void {
    this.winged.dispose();
  }
}

/** Young books in their nests. They stretch and gape as soon as somebody flies past. */
export class Nestlings {
  readonly group = new THREE.Group();
  private readonly herd: Herd;
  private readonly places: { s: number; place: THREE.Matrix4; phase: number }[] = [];

  constructor(
    assets: Assets,
    private readonly most: number,
  ) {
    this.herd = new Herd(assets, 'chick', most, COLOURS, 2);
    for (const { mesh } of this.herd.meshes) this.group.add(mesh);
  }

  /** Three in the nest that stands at `place`. */
  settle(s: number, place: THREE.Matrix4, seed: number): void {
    const rng = new Random(`nest${seed}`);
    for (const x of [-1.9, 0.1, 2]) {
      helper.position.set(x + rng.range(-0.2, 0.2), 0.9, rng.range(-0.3, 0.5) + (x === 0.1 ? 0.7 : 0));
      helper.rotation.set(0, rng.range(-0.4, 0.4), 0);
      helper.scale.setScalar(rng.range(0.92, 1.2));
      helper.updateMatrix();
      this.places.push({ s, place: helper.matrix.clone().premultiply(place), phase: rng.range(0, 6) });
    }
    this.places.sort((a, b) => a.s - b.s);
  }

  update(t: number, s: number): void {
    let n = 0;
    for (const { s: at, place, phase } of this.places) {
      if (at < s - 20) continue;
      if (at > s + 190 || n >= this.most) break;
      const near = THREE.MathUtils.smoothstep(150 - (at - s), 0, 60);
      const hop = Math.abs(Math.sin(t * 4.6 + phase)) * (0.12 + 0.34 * near);
      turned.makeRotationZ(Math.sin(t * 2.7 + phase) * 0.12 * (0.4 + near));
      turned.setPosition(0, hop, 0);
      this.herd.put(n++, turned.premultiply(place));
    }
    this.herd.show(n);
  }

  dispose(): void {
    for (const { mesh } of this.herd.meshes) mesh.dispose();
  }
}

/** Mosquito soldiers who sit on open books and drink the ink out of them. */
export class Drinkers {
  readonly group: THREE.Group;
  private readonly copies: Copies;
  private readonly places: { s: number; place: THREE.Matrix4; phase: number }[] = [];

  constructor(assets: Assets, most: number) {
    this.copies = Copies.actors(assets, 'mosquito', most);
    this.group = this.copies.group;
  }

  sit(s: number, place: THREE.Matrix4, phase: number): void {
    this.places.push({ s, place: place.clone(), phase });
    this.places.sort((a, b) => a.s - b.s);
  }

  update(t: number, s: number): void {
    this.copies.begin();
    for (const { s: at, place, phase } of this.places) {
      if (at < s - 20) continue;
      if (at > s + 170 || this.copies.full) break;
      // A sip, and then the head up to swallow.
      const sip = Math.sin(t * 1.9 + phase);
      turned.makeRotationX(0.42 - 0.3 * Math.max(0, sip) ** 3);
      turned.setPosition(0, 0.1 * Math.sin(t * 5 + phase), 0);
      this.copies.add(turned.premultiply(place));
    }
    this.copies.end();
  }

  dispose(): void {
    this.copies.dispose();
  }
}
