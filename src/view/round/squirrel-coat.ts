import * as THREE from 'three';

import { type JointName, noShares, type Rig, type Shares, smooth, type Side } from './squirrel-rig';

/** Joins all furry parts of an animal into one skin that knows its joints, and combs it. A coarse copy of it throws her shadow. */

type V3 = THREE.Vector3;

/** Parts that move by themselves and have no long hair. */
const APART = /^(lid|under|brow)_/;
const NOSE = new THREE.Vector3(0, 0.9, 0.36);

export interface Skin {
  geometry: THREE.BufferGeometry;
  /** To which part of the model every place belongs. */
  parts: string[];
}

const p = new THREE.Vector3();
const n = new THREE.Vector3();
const lie = new THREE.Vector3();

export const partOf = (name: string, who: string): string => name.slice(who.length + 1);
export const kindOf = (mesh: THREE.Mesh): string => (mesh.material as THREE.Material).name.replace(/\.\d+$/, '');

/** Which way the hair lies at a place of the resting pose. */
function comb(rig: Rig, part: string, at: V3, normal: V3, out: V3): V3 {
  if (part === 'head') {
    // From the nose to all sides, on the cheeks also down.
    out.subVectors(at, NOSE);
    out.z -= 0.12;
    return out.normalize().setY(out.y - 0.35 * smooth(0.12, 0.26, Math.abs(at.x)) * smooth(0.98, 0.84, at.y));
  }
  if (part.startsWith('ear_')) {
    const { home } = rig.joints[part as JointName];
    // The fringe in front hangs inwards over the edge of the bare skin.
    return normal.z > 0.15 ? out.subVectors(home, at).setZ(0.12).normalize() : out.subVectors(at, home).setY(out.y + 0.2).normalize();
  }
  if (part.startsWith('tail_')) {
    // Close to the body it lies along the tail, farther out it spreads to both sides.
    const wide = Math.min(1, Math.abs(at.x) / 0.16) * smooth(0.12, 0.34, rig.joints.tail_1.home.z - at.z);
    return out.set(Math.sign(at.x) * (0.25 + 0.85 * wide), 0, -1).normalize();
  }
  const side: Side = at.x > 0 ? 'l' : 'r';
  const limb = part.startsWith('upper') || part.startsWith('lower') ? rig.arms[side] : part.startsWith('thigh') || part.startsWith('shin') ? rig.legs[side] : null;
  if (limb) return out.copy((part.startsWith('upper') || part.startsWith('thigh') ? limb.first : limb.second).axis).multiplyScalar(1.1);
  return out.set(at.x * 0.7, -1, -0.12 + at.z * 0.5).normalize();
}

/** `rig` must have its joints at home. */
export function makeSkin(model: THREE.Object3D, who: string, rig: Rig): Skin {
  const parts: string[] = [];
  const position: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  const combs: number[] = [];
  const joints: number[] = [];
  const weights: number[] = [];
  const index: number[] = [];
  const shares = noShares();
  for (const source of model.children) {
    if (!source.name.startsWith(`${who}_`)) continue;
    const part = partOf(source.name, who);
    if (APART.test(part)) continue;
    source.updateMatrixWorld(true);
    source.traverse((mesh) => {
      if (!(mesh instanceof THREE.Mesh) || kindOf(mesh) !== 'fur') return;
      const g = mesh.geometry as THREE.BufferGeometry;
      const start = parts.length;
      const places = g.getAttribute('position');
      const normals = g.getAttribute('normal');
      const colors = g.getAttribute('color');
      for (let i = 0; i < places.count; i++) {
        p.fromBufferAttribute(places, i).applyMatrix4(mesh.matrixWorld);
        n.fromBufferAttribute(normals, i);
        parts.push(part);
        position.push(p.x, p.y, p.z);
        normal.push(n.x, n.y, n.z);
        color.push(colors.getX(i), colors.getY(i), colors.getZ(i), colors.getW(i));
        comb(rig, part, p, n, lie);
        combs.push(lie.x, lie.y, lie.z, 1);
        rig.bind(part, p, shares);
        joints.push(...shares.joints);
        weights.push(...shares.weights);
      }
      const order = g.index as THREE.BufferAttribute;
      for (let i = 0; i < order.count; i++) index.push(start + order.getX(i));
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
  geometry.setAttribute('comb', new THREE.Float32BufferAttribute(combs, 4));
  geometry.setAttribute('joints', new THREE.Uint8BufferAttribute(joints, 4));
  geometry.setAttribute('weights', new THREE.Float32BufferAttribute(weights, 4));
  geometry.setIndex(index);
  return { geometry, parts };
}

/** Meshes with this name throw a shadow. */
export const CASTER = 'shadow';
/** Size of the pieces of the coarse copy, and how far the hair stands out. */
const GRAIN = 0.075;
const FLUFF = 0.025;

/**
 * A coarse copy of the skin that throws her shadow. The map of the sun knows nothing of joints, so this one is bent here. In
 * the picture itself it draws nothing.
 */
export class Silhouette {
  readonly mesh: THREE.Mesh;
  private readonly homes: V3[] = [];
  private readonly shares: Shares[] = [];

  constructor(skin: Skin) {
    const { position, normal, joints, weights } = skin.geometry.attributes as Record<'position' | 'normal' | 'joints' | 'weights', THREE.BufferAttribute>;
    // All places in one cell of a grid become one.
    const cells = new Map<string, number>();
    const cellOf = skin.parts.map((_, i) => {
      p.fromBufferAttribute(position, i).addScaledVector(n.fromBufferAttribute(normal, i), FLUFF);
      const key = `${Math.round(p.x / GRAIN)} ${Math.round(p.y / GRAIN)} ${Math.round(p.z / GRAIN)}`;
      let cell = cells.get(key);
      if (cell === undefined) {
        cells.set(key, (cell = this.homes.length));
        this.homes.push(p.clone());
        this.shares.push({ joints: new Uint8Array([joints.getX(i), joints.getY(i), joints.getZ(i), joints.getW(i)]), weights: new Float32Array([weights.getX(i), weights.getY(i), weights.getZ(i), weights.getW(i)]) });
      }
      return cell;
    });
    const index: number[] = [];
    const order = skin.geometry.index as THREE.BufferAttribute;
    for (let i = 0; i < order.count; i += 3) {
      const [a, b, c] = [cellOf[order.getX(i)], cellOf[order.getX(i + 1)], cellOf[order.getX(i + 2)]] as [number, number, number];
      if (a !== b && b !== c && c !== a) index.push(a, b, c);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.homes.flatMap((home) => home.toArray()), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    this.mesh.name = CASTER;
    this.mesh.frustumCulled = false;
  }

  /** After the joints have found their places. */
  update(rig: Rig): void {
    const places = this.mesh.geometry.getAttribute('position');
    this.homes.forEach((home, i) => {
      rig.follow(p.copy(home), n.set(0, 1, 0), this.shares[i] as Shares);
      places.setXYZ(i, p.x, p.y, p.z);
    });
    places.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
