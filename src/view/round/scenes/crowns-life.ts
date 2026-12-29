import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../../globals';
import { NO_MIRROR } from '../../scatter';
import { Marten } from '../marten';
import type { ChaserMaker } from '../people';
import { bough, clamp, disc, join, lerp, mottled, part, skin, tone, turned, type Vec } from '../shapes';
import { barkAt } from './crowns-pines';

/** Who else is up here: somebody who watches her from the hollows, geese on their way south, and small bats when it is dark. */

const { damp, smoothstep } = THREE.MathUtils;

/** A hollow in a trunk, and in it two amber eyes. The origin is the middle of the hole; it looks towards +Z. */
function hole(random: Random): { root: THREE.Group; head: THREE.Group; eyes: THREE.Group } {
  const root = new THREE.Group();
  const ring: Vec[] = Array.from({ length: 23 }, (_, i) => {
    const a = (i / 22) * Math.PI * 2;
    return [Math.cos(a) * 1.22 + 0.1 * Math.sin(a * 3), Math.sin(a) * 1.5 + 0.12 * Math.sin(a * 2), 0];
  });
  root.add(
    part(bough(ring, (t) => 0.42 + 0.1 * Math.sin(t * 21), (_t, _a, p, out) => barkAt(0.75, p, out, 2), { sides: 10, rows: 60, rough: 0.14, seed: random.range(0, 9) }), 'bark', 'still'),
    // Dark, and a little farther in even darker.
    part(disc([0, 0, -0.1], [0, 0, 1], 1.42, tone('#0c0608'), tone('#2a1612'), 22), 'mouth'),
  );
  const head = new THREE.Group();
  const fur = tone('#5a3a2a');
  const skull = skin(12, 20, (i, k, out) => {
    const t = i / 11;
    const a = (k / 20) * Math.PI * 2;
    // From the back of the head to the nose, along Z.
    const r = i === 11 ? 0.02 : t < 0.55 ? 0.74 * Math.sqrt(clamp(1 - ((t - 0.42) / 0.47) ** 2, 0.02, 1)) : lerp(0.7, 0.2, clamp((t - 0.55) / 0.4, 0, 1) ** 0.75);
    out.set(Math.cos(a) * r * 1.1, Math.sin(a) * r * 0.86 - 0.14 * Math.max(0, t - 0.5), lerp(-0.7, 0.86, t));
  }, (i, k, p, out) => {
    const below = -Math.sin((k / 20) * Math.PI * 2);
    mottled(out, fur, p, 0.2, 5).lerp(tone('#e8c48c'), clamp((below - 0.25) * 1.6, 0, 1) * clamp((i - 3) / 3, 0, 1));
    if (i > 5 && below < 0.2) out.lerp(tone('#3a241c'), 0.5);
  });
  const ears = [-1, 1].flatMap((x) => [
    bough([[x * 0.5, 0.42, -0.1], [x * 0.62, 0.8, -0.06], [x * 0.6, 0.98, -0.02]], (t) => 0.3 * (1 - 0.72 * t), (_t, _a, p, out) => mottled(out, fur, p, 0.16, 4), { sides: 9, rows: 7, rough: 0.04, flat: 0.5 }),
    bough([[x * 0.52, 0.5, 0.05], [x * 0.61, 0.78, 0.08], [x * 0.59, 0.88, 0.08]], (t) => 0.19 * (1 - 0.75 * t), (_t, _a, _p, out) => out.copy(tone('#d8a88a')), { sides: 8, rows: 5, rough: 0, flat: 0.4 }),
  ]);
  const nose = turned([0, -0.03, 0.88], [[-0.09, 0.001], [-0.05, 0.1], [0.03, 0.12], [0.08, 0.001]], (_i, _a, _p, out) => out.copy(tone('#1c1214')), { sides: 10 });
  head.add(part(join([skull, ...ears]), 'cloth'), part(nose, 'skin'));
  const eyes = new THREE.Group();
  for (const x of [-1, 1]) {
    const dir: Vec = [x * 0.4, 0.16, 1];
    eyes.add(
      part(disc([x * 0.33, 0.2, 0.55], dir, 0.17, tone('#ffcf4a'), tone('#e8801c'), 18), 'window'),
      part(disc([x * 0.342, 0.2, 0.58], dir, 0.085, tone('#120a08'), tone('#120a08'), 14), 'mouth'),
      part(disc([x * 0.342 + 0.045, 0.25, 0.6], dir, 0.03, tone('#ffffff'), tone('#ffffff'), 8), 'window'),
    );
  }
  head.add(eyes);
  root.add(head);
  return { root, head, eyes };
}

/** She is watched from the hollows, long before the marten hunts her. Whoever comes near sees nobody. */
export class Watchers {
  readonly group = new THREE.Group();
  private readonly all: { s: number; root: THREE.Group; head: THREE.Group; eyes: THREE.Group; out: number; seed: number }[] = [];

  constructor(private readonly random: Random) {}

  /** `turn`: angle around Y of the place. */
  add(s: number, at: THREE.Vector3, turn: number): void {
    const { root, head, eyes } = hole(this.random);
    root.position.copy(at);
    root.rotation.y = turn;
    this.group.add(root);
    this.all.push({ s, root, head, eyes, out: 1, seed: this.random.range(0, 20) });
  }

  update(dt: number, s: number, now: number): void {
    for (const each of this.all) {
      const { root, head, eyes, seed } = each;
      const ahead = each.s - s;
      root.visible = ahead > -14 && ahead < 120;
      if (!root.visible) continue;
      // It draws back before she can be sure what it was.
      each.out = damp(each.out, ahead > 19 ? 1 : 0, ahead > 19 ? 3 : 4.5, dt);
      const t = now + seed;
      head.visible = each.out > 0.03;
      head.position.set(0.12 * Math.sin(t * 0.6), -0.2, lerp(-1.25, -0.42, each.out));
      head.rotation.set(0.06 * Math.sin(t * 0.8), 0.34 * Math.sin(t * 0.43), 0.1 * Math.sin(t * 0.37));
      // The eyes shut now and then, and for good when it goes.
      const blink = t % 3.7 < 0.13 || t % 9.1 < 0.12 ? 0.06 : 1;
      eyes.scale.set(1, Math.max(0.05, blink * Math.min(1, each.out * 1.5)), 1);
      eyes.position.y = 0.2 * (1 - eyes.scale.y);
    }
  }
}

/** The end of the last branch. `over`: she has leapt, and the marten has not. */
export interface Brink {
  over: boolean;
  at: THREE.Vector3;
  /** Angle around Y of somebody who looks along the way. */
  turn: number;
}

/** Kuna is on her heels, and leaps when she is near. At the last branch she thinks better of it, and washes her face as if nothing had been. */
export const kuna = (brink: Brink): ChaserMaker => (assets, shells) => {
  const body = new Marten(assets, shells);
  const root = new THREE.Group();
  root.add(body.root);
  const [from, at, gaze] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const turn = new THREE.Quaternion();
  let near = 0;
  let stays = 0;
  return {
    root,
    climbs: true,
    update(dt, { far, speed, hero }) {
      near = !brink.over && far < 4.2 ? near + dt : 0;
      if (brink.over) {
        // The place that is set from outside goes on through the air.
        stays += dt;
        at.copy(from).lerp(brink.at, smoothstep(stays, 0, 0.8));
        root.updateMatrixWorld(true);
        body.root.position.copy(root.worldToLocal(at));
        body.root.quaternion.copy(root.quaternion).invert().multiply(turn.setFromAxisAngle(UP, brink.turn));
      } else {
        stays = 0;
        body.root.position.set(0, 0, 0);
        body.root.quaternion.identity();
        root.getWorldPosition(from);
      }
      root.updateMatrixWorld(true);
      const mode = near > 0 ? 'pounce' : stays < 0.75 ? 'chase' : stays < 1.7 ? 'aim' : stays < 2.6 ? 'look' : 'wait';
      body.update(dt, { mode, t: near > 0 ? near % 0.9 : stays, speed: stays > 0.75 ? 0 : speed, look: Math.sin(stays * 3), gaze: body.root.worldToLocal(gaze.copy(hero).setY(hero.y + 0.6)) });
    },
    dispose: () => body.dispose(),
  };
};

export interface Flyer {
  /** Middle of its circle, how large that is, where on it it is, units per second, and its size. */
  middle: THREE.Vector3;
  radius: number;
  phase: number;
  speed: number;
  size: number;
  /** Beats per second of its wings, and how far it goes up and down. */
  beat: number;
  bob: number;
}

/** Birds or bats as dark outlines. They live entirely in the vertex shader. */
export class Flock {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private began = -1;

  constructor(flyers: readonly Flyer[], private readonly from: number, private readonly to: number, color: string, long: number) {
    const g = new THREE.InstancedBufferGeometry();
    // Body and neck along Z, and wings of two parts: X tells how far out a point is.
    const n = long;
    const position = [0, 0.02, -0.5 - n, 0.09, 0, -0.1, 0, -0.07, 0.1, -0.09, 0, -0.1, 0, 0.02, 0.62, 0.5, 0, -0.16, 0.42, 0, 0.16, 1.15, 0, 0.12, -0.5, 0, -0.16, -0.42, 0, 0.16, -1.15, 0, 0.12];
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 3, 2, 4, 0, 3, 1, 1, 3, 4, 1, 5, 6, 1, 6, 4, 5, 7, 6, 3, 9, 8, 3, 4, 9, 8, 9, 10]);
    g.setAttribute('aMiddle', new THREE.InstancedBufferAttribute(new Float32Array(flyers.flatMap(({ middle, radius }) => [middle.x, middle.y, middle.z, radius])), 4));
    g.setAttribute('aWay', new THREE.InstancedBufferAttribute(new Float32Array(flyers.flatMap(({ phase, speed, size }) => [phase, speed, size])), 3));
    g.setAttribute('aBeat', new THREE.InstancedBufferAttribute(new Float32Array(flyers.flatMap(({ beat, bob }) => [beat, bob])), 2));
    g.instanceCount = flyers.length;
    const material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { ...shared(), uColor: { value: new THREE.Color(color) }, uSince: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec4 aMiddle; attribute vec3 aWay; attribute vec2 aBeat;
        varying vec3 vW; uniform float uSince;
        ${GLSL_SHARED}
        void main() {
          float a = aWay.x + uSince * aWay.y / aMiddle.w, beat = uSince * aBeat.x * 6.2831853 + aWay.x * 40.0;
          vec3 ahead = vec3(-sin(a), 0.0, cos(a)) * sign(aWay.y), right = vec3(-ahead.z, 0.0, ahead.x);
          vec3 p = position * aWay.z;
          float out_ = abs(position.x);
          p.y += aWay.z * (sin(beat) * 0.55 * out_ + 0.22 * sin(beat - 0.9) * max(out_ - 0.45, 0.0));
          vec3 at = aMiddle.xyz + vec3(cos(a), 0.0, sin(a)) * aMiddle.w;
          at.y += aBeat.y * (sin(uSince * 1.7 + aWay.x * 13.0) + 0.6 * sin(uSince * 2.9 + aWay.x * 7.0)) - aWay.z * 0.06 * sin(beat);
          vec4 w = vec4(at + right * p.x + vec3(0.0, p.y, 0.0) - ahead * p.z, 1.0);
          vW = w.xyz;
          gl_Position = projectionMatrix * (viewMatrix * w);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW; uniform vec3 uColor;
        ${GLSL_SHARED}
        ${GLSL_ATMOSPHERE}
        void main() { gl_FragColor = vec4(atmosphere(uColor * (uAmbientTop + uMoonColor * 0.25), vW, vec3(0.0, 1.0, 0.0)), 1.0); }`,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(NO_MIRROR);
  }

  /** They set out when she comes: then everybody sees them. */
  update(s: number, now: number): void {
    this.mesh.visible = s > this.from && s < this.to;
    if (!this.mesh.visible) return;
    if (this.began < 0) this.began = now;
    (this.mesh.material.uniforms.uSince as THREE.IUniform<number>).value = now - this.began;
  }
}

/** Far out: a circle so large that it looks like a straight way. */
const WIDE = 460;

/** Geese in the shape of a wedge. They cross the sky at the place `at`, from the left (1) or from the right (-1); `heading`: where one looks to. */
export function wedge(at: THREE.Vector3, heading: number, side: -1 | 1, speed: number, count: number, size: number): Flyer[] {
  const middle = new THREE.Vector3(at.x + Math.sin(heading) * WIDE, at.y, at.z - Math.cos(heading) * WIDE);
  const across = Math.atan2(Math.cos(heading), -Math.sin(heading));
  // Seen from the one who comes a growing angle leads to the left.
  const phase = across + side * 0.36;
  return Array.from({ length: count }, (_, i) => {
    const row = Math.ceil(i / 2);
    return { middle, radius: WIDE + (i % 2 ? 1 : -1) * row * size * 1.7, phase: phase + (side * row * size * 2.4) / WIDE, speed: -side * speed, size, beat: 1.05 + (i % 3) * 0.03, bob: 0.3 };
  });
}

/** Moths that turn round and round in warm air. */
export function moths(random: Random, middle: THREE.Vector3, count: number): Flyer[] {
  return Array.from({ length: count }, () => ({ middle: middle.clone().setY(middle.y + random.range(-3.5, 3.5)), radius: random.range(1.4, 4.2), phase: random.range(0, 6.28), speed: random.pick([-1, 1]) * random.range(2.4, 4.4), size: random.range(0.24, 0.36), beat: random.range(6, 8), bob: random.range(0.3, 0.7) }));
}

/** Bats that hunt moths around a place. */
export function bats(random: Random, middle: THREE.Vector3, count: number): Flyer[] {
  return Array.from({ length: count }, () => ({
    middle: middle.clone().add(new THREE.Vector3(random.range(-6, 6), random.range(-3, 4), random.range(-6, 6))),
    radius: random.range(4, 12),
    phase: random.range(0, 6.28),
    speed: random.pick([-1, 1]) * random.range(7, 12),
    size: random.range(0.5, 0.8),
    beat: random.range(3.6, 5),
    bob: random.range(0.6, 1.4),
  }));
}

const UP = new THREE.Vector3(0, 1, 0);
