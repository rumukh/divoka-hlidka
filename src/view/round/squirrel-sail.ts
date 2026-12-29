import * as THREE from 'three';

import type { FurLook } from '../../game/looks';
import { type Coat, coatMaterial, layered } from './squirrel-fur';
import { type Rig, SIDES } from './squirrel-rig';

/**
 * The gliding skin: a furry sail between arm, flank and leg on both sides. It is stretched anew for every picture between
 * the joints, bellied by the air, and creeps back into her flanks when it is folded.
 */

const ACROSS = 10;
const ALONG = 14;
/** Layers of its short hair. */
const MOST = 14;
/** What is smaller has no direction. */
const TINY = 1e-12;

type V3 = THREE.Vector3;
const smooth = THREE.MathUtils.smoothstep;

const row = (n: number): V3[] => Array.from({ length: n + 1 }, () => new THREE.Vector3());
const across = new THREE.Vector3();
const back = new THREE.Vector3();
const face = new THREE.Vector3();
const place = new THREE.Vector3();

/** Point of a bent limb at `t`, a little rounded at the joint. */
function along(from: V3, joint: V3, end: V3, t: number, out: V3): V3 {
  const a = (1 - t) * (1 - t);
  const c = t * t;
  const straight = t < 0.5 ? out.lerpVectors(from, joint, t * 2) : out.lerpVectors(joint, end, t * 2 - 1);
  return straight.multiplyScalar(0.7).addScaledVector(from, a * 0.3).addScaledVector(joint, (1 - a - c) * 0.3).addScaledVector(end, c * 0.3);
}

export class Patagium {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly coat: Coat;
  private readonly places = row((ACROSS + 1) * (ALONG + 1) - 1);
  private readonly position: THREE.BufferAttribute;
  private readonly normal: THREE.BufferAttribute;
  private readonly comb: THREE.BufferAttribute;
  private readonly arm = row(ACROSS);
  private readonly leg = row(ACROSS);
  private readonly flank = row(ALONG);
  private readonly edge = row(ALONG);

  constructor(look: FurLook, shells: number, length: number, density: number) {
    this.coat = coatMaterial({ look, shells: Math.min(MOST, shells), length, density, sleek: 0.5, rested: true, through: 1 });
    const geometry = new THREE.BufferGeometry();
    const count = (ACROSS + 1) * (ALONG + 1) * 4;
    const colors = new Float32Array(count * 4);
    const rest = new Float32Array(count * 3);
    const index: number[] = [];
    let at = 0;
    for (const side of [0, 1]) {
      for (const under of [0, 1]) {
        for (let j = 0; j <= ALONG; j++) {
          for (let i = 0; i <= ACROSS; i++, at++) {
            const u = i / ACROSS;
            const v = j / ALONG;
            rest.set([(side ? -1 : 1) * (0.1 + u * 0.55), v * 0.85, 3 + under * 2], at * 3);
            colors.set(tone(u, v, under === 1), at * 4);
            if (i === ACROSS || j === ALONG) continue;
            const a = at;
            const b = at + ACROSS + 1;
            // Seen from above the left side runs clockwise.
            if ((side === 0) === (under === 0)) index.push(a, a + 1, b, a + 1, b + 1, b);
            else index.push(a, b, a + 1, a + 1, b, b + 1);
          }
        }
      }
    }
    this.position = new THREE.Float32BufferAttribute(count * 3, 3);
    // Until it opens for the first time all normals point up: one without a length would spoil the whole picture.
    this.normal = new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [0, 1, 0]).flat(), 3);
    this.comb = new THREE.Float32BufferAttribute(count * 4, 4);
    for (const attribute of [this.position, this.normal, this.comb]) attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('normal', this.normal);
    geometry.setAttribute('comb', this.comb);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    geometry.setAttribute('rest', new THREE.BufferAttribute(rest, 3));
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(layered(geometry, Math.min(MOST, shells)), this.coat.material);
    this.mesh.frustumCulled = false;
  }

  setShells(count: number): void {
    this.coat.uniforms.uShells.value = this.mesh.geometry.instanceCount = Math.min(MOST, count);
  }

  /** `spread`: 0 = folded, 1 = open; `belly`: how far the air pushes it up; `time` moves its edge. */
  update(rig: Rig, spread: number, belly: number, time: number): void {
    this.mesh.visible = spread > 0.03;
    if (!this.mesh.visible) return;
    SIDES.forEach((side, k) => {
      this.frame(rig, side, k === 0 ? 1 : -1);
      this.stretch(spread, belly, time + k * 1.7);
      this.write(k * 2 * this.places.length, 1);
      this.write((k * 2 + 1) * this.places.length, -1);
    });
    this.position.needsUpdate = this.normal.needsUpdate = this.comb.needsUpdate = true;
  }

  /** The four edges: arm, leg, flank and the free edge, which is hollow between wrist and ankle. */
  private frame(rig: Rig, side: 'l' | 'r', out: number): void {
    const arm = rig.arms[side];
    const leg = rig.legs[side];
    const wrist = rig.end(arm, across);
    const ankle = rig.end(leg, back);
    for (let i = 0; i <= ACROSS; i++) {
      along(arm.first.at, arm.second.at, wrist, i / ACROSS, this.arm[i] as V3);
      along(leg.first.at, leg.second.at, ankle, i / ACROSS, this.leg[i] as V3);
    }
    const { chest, hips } = rig.joints;
    for (let j = 0; j <= ALONG; j++) {
      const v = j / ALONG;
      const bow = Math.sin(v * Math.PI);
      const inside = this.flank[j] as V3;
      inside.lerpVectors(arm.first.at, leg.first.at, v);
      const free = (this.edge[j] as V3).lerpVectors(wrist, ankle, v);
      place.lerpVectors(chest.at, hips.at, v);
      free.lerp(place, 0.1 * bow ** 1.15);
      // The skin is broadest right behind the wrist.
      free.x += out * 0.035 * Math.sin(Math.min(1, v * 3.2) * Math.PI);
    }
  }

  private stretch(spread: number, belly: number, time: number): void {
    const { arm, leg, flank, edge } = this;
    const [shoulder, wrist, hip, ankle] = [arm[0], arm[ACROSS], leg[0], leg[ACROSS]] as [V3, V3, V3, V3];
    face.subVectors(wrist, hip).cross(across.subVectors(ankle, shoulder));
    if (face.lengthSq() < TINY) face.set(0, 1, 0);
    face.normalize();
    if (face.y < 0) face.negate();
    for (let j = 0; j <= ALONG; j++) {
      const v = j / ALONG;
      for (let i = 0; i <= ACROSS; i++) {
        const u = i / ACROSS;
        const p = this.places[j * (ACROSS + 1) + i] as V3;
        p.set(0, 0, 0)
          .addScaledVector(arm[i] as V3, 1 - v)
          .addScaledVector(leg[i] as V3, v)
          .addScaledVector(flank[j] as V3, 1 - u)
          .addScaledVector(edge[j] as V3, u)
          .addScaledVector(shoulder, -(1 - u) * (1 - v))
          .addScaledVector(wrist, -u * (1 - v))
          .addScaledVector(hip, -(1 - u) * v)
          .addScaledVector(ankle, -u * v);
        const sail = Math.sin(Math.PI * v) ** 0.8 * Math.sin(Math.PI * 0.62 * u);
        const flutter = Math.sin(time * 27 + v * 8) * 0.007 * u * u * Math.sin(Math.PI * v);
        p.addScaledVector(face, sail * belly + flutter);
        p.lerp(flank[j] as V3, 1 - spread);
      }
    }
  }

  private write(start: number, sign: number): void {
    const wide = ACROSS + 1;
    for (let j = 0; j <= ALONG; j++) {
      for (let i = 0; i <= ACROSS; i++) {
        const k = j * wide + i;
        const at = start + k;
        across.subVectors(this.places[i < ACROSS ? k + 1 : k] as V3, this.places[i > 0 ? k - 1 : k] as V3);
        back.subVectors(this.places[j < ALONG ? k + wide : k] as V3, this.places[j > 0 ? k - wide : k] as V3);
        place.crossVectors(back, across);
        // Folded, whole rows of it lie in one place.
        if (place.lengthSq() < TINY) place.copy(face);
        place.normalize();
        if (place.dot(face) < 0) place.negate();
        const p = this.places[k] as V3;
        // A hair's breadth between the two sides.
        this.position.setXYZ(at, p.x + place.x * 0.004 * sign, p.y + place.y * 0.004 * sign, p.z + place.z * 0.004 * sign);
        this.normal.setXYZ(at, place.x * sign, place.y * sign, place.z * sign);
        across.normalize().addScaledVector(back.normalize(), 0.45);
        this.comb.setXYZW(at, across.x, across.y, across.z, 1);
      }
    }
  }
}

/** Grey like her back near the body and the limbs, cream where the light shines through; long hair only at the edges. */
function tone(u: number, v: number, under: boolean): [light: number, dark: number, long: number, shade: number] {
  const inside = smooth(u, 0.16, 0.62) * smooth(v, 0.02, 0.24) * smooth(1 - v, 0.02, 0.26);
  const rim = smooth(u, 0.86, 1);
  const root = 1 - smooth(Math.min(u * 1.3, v, 1 - v), 0.02, 0.16);
  const long = 0.1 + 0.2 * root + 0.16 * rim;
  if (under) return [0.95 - 0.12 * rim, 0, long, 0.72 + 0.28 * smooth(u, 0, 0.35)];
  return [0.64 * inside * (1 - 0.45 * rim), 0.3 * rim + 0.12 * (1 - inside), long, 0.85 + 0.15 * smooth(u, 0, 0.3)];
}
