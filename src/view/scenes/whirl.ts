import * as THREE from 'three';

import type { Random } from '../../core/rng';
import type { SceneryContext } from '../scenery';
import { surface } from '../surface';
import type { CloudTunnel } from './billows';
import { Copies } from './copies';
import { Cow } from './stracena';

/** What a hurricane has taken with it circles around the way, always outside of the reach of the hero. */

interface Rider {
  s: number;
  turn: number;
  share: number;
  speed: number;
  spin: THREE.Vector3;
  size: number;
}

/** A model, how many of it there are in 100 units, and its size. */
export type Loot = readonly [model: string, often: number, size: number];

const helper = new THREE.Object3D();

/** Things in the whirl are lit by the lightning all around them. */
function bright(name: string): THREE.ShaderMaterial {
  const material = surface(name, 'whirl');
  (material.uniforms.uTint as THREE.IUniform<THREE.Color>).value.setScalar(1.75);
  return material;
}

export class Whirl {
  readonly group = new THREE.Group();
  private readonly kinds: { riders: Rider[]; copies: Copies }[] = [];
  private readonly cow: Cow | null = null;
  private cowAt = -1;

  constructor(
    private readonly c: SceneryContext,
    private readonly cloud: CloudTunnel,
    private readonly ranges: readonly { from: number; to: number }[],
    loot: readonly Loot[],
    rng: Random,
    cow = false,
  ) {
    if (ranges.length === 0) return;
    if (cow) {
      this.cow = new Cow(c.assets, 1.5);
      this.cow.root.visible = false;
      this.group.add(this.cow.root);
    }
    const total = ranges.reduce((sum, r) => sum + r.to - r.from, 0);
    for (const [model, often, size] of loot) {
      if (!c.assets.has(model)) continue;
      const riders = Array.from({ length: Math.max(1, Math.round((total / 100) * often)) }, (): Rider => {
        const range = rng.pick(ranges);
        return {
          s: rng.range(range.from, range.to), turn: rng.next(), share: rng.range(0.6, 0.84), speed: rng.range(0.09, 0.15),
          spin: new THREE.Vector3(rng.range(-1.6, 1.6), rng.range(-1.6, 1.6), rng.range(-1.6, 1.6)), size: size * rng.range(0.8, 1.25),
        };
      });
      // Around its middle: many models stand on their origin and would swing far out.
      const middle = new THREE.Box3().setFromObject(c.assets.get(model)).getCenter(new THREE.Vector3()).sub(c.assets.get(model).position);
      const centred = new THREE.Matrix4().makeTranslation(-middle.x, -middle.y, -middle.z);
      const parts = c.assets.parts(model).map((part) => ({ ...part, matrix: centred.clone().multiply(part.matrix) }));
      const copies = new Copies(parts, riders.length, bright);
      this.group.add(copies.group);
      this.kinds.push({ riders, copies });
    }
  }

  /** The cow drifts by. */
  release(): void {
    if (this.cow) this.cowAt = 0;
  }

  update(dt: number, t: number, s: number, camera: THREE.Camera): void {
    this.group.visible = this.ranges.some((r) => s > r.from - 240 && s < r.to + 30);
    if (!this.group.visible) return;
    const { cloud } = this;
    for (const { riders, copies } of this.kinds) {
      copies.begin();
      for (const rider of riders) {
        if (rider.s < s - 24 || rider.s > s + 230) continue;
        cloud.at(rider.s, rider.turn + t * rider.speed, rider.share, helper.position);
        helper.rotation.set(t * rider.spin.x, t * rider.spin.y, t * rider.spin.z);
        helper.scale.setScalar(rider.size);
        helper.updateMatrix();
        copies.add(helper.matrix);
      }
      copies.end();
    }
    if (!this.cow || this.cowAt < 0) return;
    this.cowAt += dt;
    const k = this.cowAt / 9.5;
    this.cow.root.visible = k < 1;
    if (k >= 1) {
      this.cowAt = -1;
      return;
    }
    // Once around him, from below on one side over his head, and never out of step with her chewing.
    const { path } = this.c;
    const ahead = 46 - 16 * Math.sin(k * Math.PI);
    cloud.at(s + ahead, 0.9 + k * 1.25, 0.7, this.cow.root.position);
    this.cow.root.rotation.set(0.3 * Math.sin(t * 0.6), -path.heading(s + ahead) - 0.7 + k * 1.4, (0.15 + k * 1.25) * Math.PI, 'YXZ');
    this.cow.update(t, dt, camera.position);
  }

  dispose(): void {
    for (const { copies } of this.kinds) copies.dispose();
  }
}
