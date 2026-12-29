import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { FoeBody, FoePose } from '../foes-kit';
import { bough, cushion, join, lerp, mottled, part, skin, tone, turned } from '../shapes';

/** A golden eagle. It hunts above the crest instead of the owl, and others of its kind circle far away. Model space: +Z is where it looks. */

const BROWN = tone('#5a3f2c');
const DEEP = tone('#33241c');
const GOLD = tone('#c08a48');

/** One wing: `inner` bends at the shoulder, `outer` at the wrist, with long feathers like fingers at its end. */
function wing(side: -1 | 1): { inner: THREE.Group; outer: THREE.Group } {
  const inner = new THREE.Group();
  const outer = new THREE.Group();
  const sheet = (from: number, to: number, front: number, back: number, thick: number): THREE.BufferGeometry => skin(2, 7, (i, k, out) => {
    const t = k / 7;
    out.set(side * lerp(from, to, t), thick * Math.sin(t * Math.PI) + (i ? -0.02 : 0.03), i ? -back * (0.8 + 0.2 * Math.sin(t * 9) ** 2) : front * (1 - 0.3 * t * t));
  }, (i, k, p, out) => mottled(out, i ? DEEP : BROWN, p, 0.2, 2).lerp(GOLD, i ? 0 : 0.2 * Math.sin(k)), true);
  inner.add(part(sheet(0, 1.5, 0.42, 0.72, 0.1), 'cloth'));
  outer.add(part(sheet(0, 1.25, 0.38, 0.72, 0.05), 'cloth'));
  const fingers = Array.from({ length: 6 }, (_, i) => {
    const a = lerp(-0.25, 1.15, i / 5);
    const long = 1.15 - 0.1 * Math.abs(i - 2);
    return cushion(long / 2, 0.075, new Random(`f${i}`), i % 2 ? DEEP : BROWN, { thick: 0.02, square: 3 }).translate(long / 2, 0, 0).rotateY(side > 0 ? a : Math.PI - a).translate(side * 1.12, 0.01, 0.2 - i * 0.16);
  });
  outer.add(part(join(fingers), 'cloth'));
  outer.position.x = side * 1.48;
  inner.add(outer);
  inner.position.set(side * 0.24, 0.22, 0.14);
  return { inner, outer };
}

export class Eagle implements FoeBody {
  readonly root = new THREE.Group();
  private readonly bird = new THREE.Group();
  private readonly wings = [wing(-1), wing(1)] as const;
  private readonly legs = new THREE.Group();
  private t = Math.random() * 9;
  private beat = 0;

  constructor(size = 1.15) {
    const { root, bird, wings, legs } = this;
    const egg = (outline: readonly (readonly [number, number])[], color: THREE.Color): THREE.BufferGeometry => turned([0, 0, 0], outline, (_i, _a, p, out) => mottled(out, color, p, 0.24, 3), { sides: 14 }).rotateX(Math.PI / 2);
    const feathers = [
      egg([[-1, 0.04], [-0.8, 0.26], [-0.2, 0.4], [0.3, 0.38], [0.66, 0.22], [0.8, 0.12]], BROWN).translate(0, 0.14, 0),
      egg([[-0.26, 0.06], [-0.14, 0.2], [0.08, 0.22], [0.24, 0.14], [0.3, 0.03]], GOLD).translate(0, 0.3, 0.86),
    ];
    bird.add(part(join(feathers), 'skin'));
    const tail = Array.from({ length: 7 }, (_, i) => cushion(0.11, 0.52, new Random(`t${i}`), i % 2 ? DEEP : BROWN, { thick: 0.02, square: 4 }).translate(0, 0, -0.5).rotateY((i - 3) * 0.13).translate(0, 0.12, -0.72));
    bird.add(part(join(tail), 'cloth'));
    bird.add(part(bough([[0, 0.32, 1.1], [0, 0.32, 1.28], [0, 0.2, 1.38]], (t) => 0.075 * (1 - t * 0.85), (t, _a, _p, out) => out.copy(t < 0.35 ? tone('#ffc21a') : DEEP), { sides: 7, rows: 7, rough: 0 }), 'claw'));
    bird.add(part(join([-1, 1].map((side) => turned([side * 0.15, 0.36, 0.98], [[-0.04, 0.01], [0, 0.045], [0.04, 0.01]], (_i, _a, _p, out) => out.copy(tone('#2a1a10')), { sides: 8 }))), 'claw'));
    legs.add(part(join([-1, 1].flatMap((side) => [bough([[side * 0.16, 0, 0], [side * 0.17, -0.3, 0.06], [side * 0.17, -0.5, 0.02]], (t) => 0.1 - 0.06 * t, (t, _a, _p, out) => out.copy(t < 0.5 ? GOLD : tone('#ffc21a')), { sides: 7, rows: 7, rough: 0 }), ...[-0.5, 0, 0.5, 3.1].map((a) => bough([[side * 0.17, -0.5, 0.02], [side * 0.17 + Math.sin(a) * 0.16, -0.54, 0.02 + Math.cos(a) * 0.16], [side * 0.17 + Math.sin(a) * 0.24, -0.66, 0.02 + Math.cos(a) * 0.24]], (t) => 0.035 * (1 - t * 0.7), (t, _a, _p, out) => out.copy(t > 0.6 ? DEEP : tone('#ffc21a')), { sides: 5, rows: 5, rough: 0 }))])), 'claw'));
    legs.position.set(0, -0.06, -0.1);
    bird.add(legs, wings[0].inner, wings[1].inner);
    root.add(bird);
    root.scale.setScalar(size);
  }

  /** It sails, now and then with a few beats of its wings; to strike it stretches its claws forward. */
  update(dt: number, pose: FoePose): void {
    this.t += dt;
    const { bird, wings, legs, t } = this;
    const strike = pose.mode === 'pounce';
    this.beat = THREE.MathUtils.damp(this.beat, strike || Math.sin(t * 0.9) > 0.55 ? 1 : 0, 5, dt);
    const flap = Math.sin(t * (strike ? 13 : 8)) * this.beat;
    wings.forEach(({ inner, outer }, i) => {
      const side = i ? 1 : -1;
      inner.rotation.z = side * (0.12 + 0.5 * flap);
      outer.rotation.z = side * (0.1 + 0.42 * Math.sin(t * (strike ? 13 : 8) - 0.9) * this.beat);
      inner.rotation.y = side * (strike ? 0.25 : 0);
    });
    bird.rotation.x = THREE.MathUtils.damp(bird.rotation.x, strike ? -0.6 : 0.04, 7, dt);
    bird.position.y = -0.14 * flap;
    legs.rotation.x = THREE.MathUtils.damp(legs.rotation.x, strike ? -0.9 : 1.2, 8, dt);
  }

  dispose(): void {
    this.root.traverse((node) => {
      if (node instanceof THREE.Mesh) (node.geometry as THREE.BufferGeometry).dispose();
    });
  }
}
