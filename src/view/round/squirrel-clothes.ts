import * as THREE from 'three';

import type { PostLook } from '../../round/looks';
import { gearMaterial } from '../gear';
import type { Build } from './squirrel-builds';
import { kindOf, type Skin } from './squirrel-coat';
import { GEAR, woolMesh } from './squirrel-fur';
import { looking, noShares, type Rig, type Shares, smooth, Spring } from './squirrel-rig';
import type { Motion, Stance } from './squirrel-stances';

/**
 * What she wears. Hats sit on the head and press the hair below them; the strap of the bag is bent together with her skin;
 * the bag hangs at her side while she stands and lies on her back while she runs, climbs and glides.
 */

type V3 = THREE.Vector3;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

/** Straps and their colours. A rucksack has two of them. */
const STRAPS: Record<string, { part: 'strap' | 'harness'; colour: string }> = {
  post: { part: 'strap', colour: '#8a4f2b' },
  satchel: { part: 'strap', colour: '#6f3f22' },
  basket: { part: 'strap', colour: '#b5522f' },
  rucksack: { part: 'harness', colour: '#7d4a28' },
  cross: { part: 'strap', colour: '#f2e8dc' },
  gold: { part: 'strap', colour: '#e8c168' },
};

/** How far apart the ears stand below each hat, in degrees, and how far back they lie: a brim needs room. */
const EARS: Record<string, readonly [apart: number, back: number]> = {
  post: [47, 0.12], beret: [50, 0.1], straw: [72, 0.2], leaves: [44, 0.1], acorn: [46, 0.1], red: [42, 0.1], winter: [44, 0.12], ranger: [70, 0.2], pilot: [46, 0], crown: [40, 0.05],
};

/** Height over its rim from which a hat presses the hair, at an angle around the head (0 = in front). */
const rimOf = (hat: string, angle: number): number => {
  // Below a brim nothing may stand up.
  if (hat === 'straw' || hat === 'ranger') return -0.05;
  if (hat === 'post' || hat === 'red') return -0.035 * smooth(1.25, 0.95, Math.abs(angle));
  if (hat !== 'pilot') return 0;
  const a = Math.abs(angle);
  return -0.105 + 0.115 * smooth(1.35, 0.7, a) + 0.1 * Math.exp(-(((a - 1.62) / 0.42) ** 2));
};

/** Place around which things for the neck and hats grow and shrink. */
const THROAT = new THREE.Vector3(0, 0.668, 0.012);
const CROWN = new THREE.Vector3(0, 1.133, 0.013);

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const v4 = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);

/** A copy of a ready-made thing with the materials of the game. */
export function gearOf(model: THREE.Object3D, name: string): THREE.Group {
  const node = new THREE.Group();
  const source = model.getObjectByName(name);
  if (!source) throw new Error(`Nobody has modelled ${name}`);
  node.name = name;
  node.position.copy(source.position);
  node.quaternion.copy(source.quaternion);
  source.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const geometry = part.geometry as THREE.BufferGeometry;
    const mesh = kindOf(part) === 'fur' ? woolMesh(geometry) : new THREE.Mesh(geometry, gearMaterial(kindOf(part), GEAR));
    mesh.frustumCulled = false;
    node.add(mesh);
  });
  return node;
}

/** A place on the body that moves with the skin. */
interface Anchor {
  place: V3;
  normal: V3;
  shares: Shares;
}

/** The joints of the trunk below a place. Arms and legs do not count: they would pull a strap along with them. */
function below(skin: Skin, place: V3, out: Shares): Shares {
  const { position, joints, weights } = skin.geometry.attributes as Record<'position' | 'joints' | 'weights', THREE.BufferAttribute>;
  const sums = [1e-6, 0, 0];
  skin.parts.forEach((part, i) => {
    if (part === 'head' || part.startsWith('ear') || part.startsWith('tail')) return;
    const d = (position.getX(i) - place.x) ** 2 + (position.getY(i) - place.y) ** 2 + (position.getZ(i) - place.z) ** 2;
    if (d > REACH * REACH) return;
    for (let k = 0; k < 4; k++) {
      const joint = joints.getComponent(i, k);
      if (joint < sums.length) sums[joint] = (sums[joint] as number) + Math.exp(-d / (0.3 * REACH) ** 2) * weights.getComponent(i, k);
    }
  });
  const all = sums.reduce((sum, w) => sum + w, 0);
  sums.forEach((w, joint) => {
    out.joints[joint] = joint;
    out.weights[joint] = w / all;
  });
  return out;
}
/** How far around a place its skin is looked for. */
const REACH = 0.075;

/** Cross-section of a strap: across and out, and the direction in which each of its six places looks. */
const SECTION = [[-1, -0.4, -1, 0], [-0.92, 0.6, -0.7, 0.7], [-0.7, 1, -0.2, 1], [0.7, 1, 0.2, 1], [0.92, 0.6, 0.7, 0.7], [1, -0.4, 1, 0]] as const;
const WIDE = 0.0178;
const THICK = 0.007;

/** One step along the middle of a strap. */
interface Link {
  rest: V3;
  restNormal: V3;
  at: V3;
  normal: V3;
  shares: Shares;
  before: number;
  after: number;
}

/** A strap. Its middle follows the trunk; around it the band is laid anew for every picture, so that it stays equally wide. */
class Strap {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  readonly rest: THREE.BufferAttribute;
  private readonly restNormal: THREE.BufferAttribute;
  private readonly links: Link[] = [];
  /** For every place of the band: its link and its place in the cross-section. */
  private readonly places: (readonly [link: number, section: number])[] = [];

  constructor(source: THREE.Mesh, skin: Skin, colour: string) {
    const from = source.geometry as THREE.BufferGeometry;
    this.rest = from.getAttribute('position') as THREE.BufferAttribute;
    this.restNormal = from.getAttribute('normal') as THREE.BufferAttribute;
    const notes = from.getAttribute('color');
    const tone = new THREE.Color(colour);
    const colors: number[] = [];
    const found = new Map<number, number>();
    for (let i = 0; i < this.rest.count; i++) {
      const step = Math.round(notes.getY(i) * 128);
      const section = Math.round(notes.getZ(i) * 8);
      colors.push(notes.getX(i) * tone.r, notes.getX(i) * tone.g, notes.getX(i) * tone.b);
      let link = found.get(step);
      if (link === undefined) {
        found.set(step, (link = this.links.length));
        this.links.push({ rest: new THREE.Vector3(), restNormal: new THREE.Vector3(), at: new THREE.Vector3(), normal: new THREE.Vector3(), shares: noShares(), before: 0, after: 0 });
      }
      this.places.push([link, section]);
      // The two outer places in the middle of the band say where it lies.
      if (section !== 2 && section !== 3) continue;
      const { rest, restNormal } = this.links[link] as Link;
      rest.addScaledVector(v1.fromBufferAttribute(this.rest, i), 0.5);
      restNormal.add(v1.fromBufferAttribute(this.restNormal, i));
    }
    // A rucksack has two loops; the steps of the second one begin at 64.
    for (const [step, link] of found) {
      const one = this.links[link] as Link;
      const loop = step & 64;
      let long = 0;
      while (found.has(loop + long)) long++;
      one.before = found.get(loop + ((step - loop + long - 1) % long)) as number;
      one.after = found.get(loop + ((step - loop + 1) % long)) as number;
      one.rest.addScaledVector(one.restNormal.normalize(), -THICK);
      below(skin, one.rest, one.shares);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.rest.clone().setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('normal', this.restNormal.clone().setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(from.index);
    this.mesh = new THREE.Mesh(geometry, gearMaterial('skin', GEAR));
    this.mesh.frustumCulled = false;
  }

  follow(rig: Rig): void {
    for (const { rest, restNormal, at, normal, shares } of this.links) rig.follow(at.copy(rest), normal.copy(restNormal), shares);
    const place = this.mesh.geometry.getAttribute('position');
    const looks = this.mesh.geometry.getAttribute('normal');
    this.places.forEach(([link, section], i) => {
      const { at, normal, before, after } = this.links[link] as Link;
      const [x, y, nx, ny] = SECTION[section] as (typeof SECTION)[number];
      v1.subVectors((this.links[after] as Link).at, (this.links[before] as Link).at).cross(normal).normalize();
      v2.copy(at).addScaledVector(v1, x * WIDE).addScaledVector(normal, y * THICK);
      place.setXYZ(i, v2.x, v2.y, v2.z);
      v2.set(0, 0, 0).addScaledVector(v1, nx).addScaledVector(normal, ny).normalize();
      looks.setXYZ(i, v2.x, v2.y, v2.z);
    });
    place.needsUpdate = looks.needsUpdate = true;
  }

  /** The middle of what lies near an angle of the loop: 0 = at her left hip, 90 = in front, -90 = on her back. */
  anchor(angle: number, skin: Skin): Anchor {
    const place = new THREE.Vector3();
    const normal = new THREE.Vector3();
    let sum = 0;
    for (let i = 0; i < this.rest.count; i++) {
      v1.fromBufferAttribute(this.rest, i);
      const down = (v1.x - 0.047) * 0.673 - (v1.y - 0.54) * 0.74;
      const off = Math.atan2(v1.z, down) - THREE.MathUtils.degToRad(angle);
      const w = Math.exp(-((Math.atan2(Math.sin(off), Math.cos(off)) / 0.16) ** 2));
      place.addScaledVector(v1, w);
      normal.addScaledVector(v2.fromBufferAttribute(this.restNormal, i), w);
      sum += w;
    }
    place.divideScalar(sum);
    return { place, normal: normal.normalize(), shares: below(skin, place, noShares()) };
  }
}

interface Loose {
  node: THREE.Object3D;
  /** Where it is fixed, seen from the middle of the neck. */
  root: V3;
  back: Spring;
  side: Spring;
}

export class Clothes {
  /** To be added to the body, and to the head. */
  readonly group = new THREE.Group();
  readonly hat: THREE.Group | null;
  /** How much farther apart and back the ears are because of the hat. */
  readonly ears = new THREE.Vector2();
  private readonly strap: Strap | null;
  private readonly bag: THREE.Group | null;
  private readonly anchors: Anchor[];
  private readonly neck: THREE.Group | null;
  private readonly ends: Loose[] = [];
  private readonly lift = new Spring();
  private readonly swing = new Spring();
  private readonly wind = new Spring();
  private lastHeight = 0;
  /** A bag at her side, on a strap. */
  readonly slung: boolean;

  constructor(
    private readonly model: THREE.Object3D,
    private readonly who: string,
    private readonly look: PostLook,
    private readonly build: Build,
    private readonly rig: Rig,
    skin: Skin,
  ) {
    this.hat = look.hat ? this.fitted(`post_hat_${look.hat}`, build.hat, CROWN, rig.joints.head.home) : null;
    const [apart, back] = EARS[look.hat ?? ''] ?? [0, 0];
    this.ears.set(THREE.MathUtils.degToRad(Math.max(0, apart - build.apart)), back);
    const strap = look.bag ? (STRAPS[look.bag] ?? null) : null;
    this.strap = strap ? this.fasten(strap, skin) : null;
    this.bag = look.bag ? gearOf(model, `post_bag_${look.bag}`) : null;
    if (this.bag) this.group.add(this.bag);
    this.anchors = this.strap && strap?.part === 'strap' ? [42, -20, -46].map((angle) => (this.strap as Strap).anchor(angle, skin)) : [];
    this.slung = this.anchors.length > 0;
    this.neck = look.neck ? this.fitted(`post_neck_${look.neck}`, build.neck, THROAT, THROAT) : null;
    if (this.neck) this.group.add(this.neck);
    for (const k of [1, 2]) this.addEnd(`post_neck_${look.neck}_end_${k}`);
  }

  private fitted(name: string, [up, forward, size]: Build['hat'], fixed: V3, from: V3): THREE.Group {
    const node = gearOf(this.model, name);
    node.position.sub(fixed).multiplyScalar(size).add(fixed).add(v1.set(0, up, forward)).sub(from);
    node.scale.setScalar(size);
    return node;
  }

  private fasten({ part, colour }: { part: string; colour: string }, skin: Skin): Strap | null {
    const source = this.model.getObjectByName(`${this.who}_${part}`);
    if (!(source instanceof THREE.Mesh)) return null;
    const strap = new Strap(source, skin, colour);
    this.group.add(strap.mesh);
    return strap;
  }

  private addEnd(name: string): void {
    if (!this.model.getObjectByName(name)) return;
    const [up, forward, size] = this.build.neck;
    const node = gearOf(this.model, name);
    const root = node.position.clone().sub(THROAT).multiplyScalar(size).add(v1.set(0, up, forward));
    node.scale.setScalar(size);
    this.group.add(node);
    this.ends.push({ node, root, back: new Spring(), side: new Spring() });
  }

  /** The way the hair lies, and how much of its length the clothes leave. */
  press(skin: Skin): THREE.BufferAttribute {
    const comb = (skin.geometry.getAttribute('comb') as THREE.BufferAttribute).clone();
    const places = skin.geometry.getAttribute('position');
    const { hat, strap } = this;
    const inverse = hat ? new THREE.Matrix4().compose(v1.copy(hat.position).add(this.rig.joints.head.home), hat.quaternion, hat.scale).invert() : null;
    skin.parts.forEach((part, i) => {
      v1.fromBufferAttribute(places as THREE.BufferAttribute, i);
      let left = 1;
      if (part === 'head') {
        if (inverse && this.look.hat) left *= this.underHat(v2.copy(v1).applyMatrix4(inverse), this.look.hat);
      } else if (!part.startsWith('ear') && !part.startsWith('tail')) {
        if (strap) left *= underStrap(v1, strap.rest);
        if (this.look.neck) left *= 1 - 0.75 * smooth(0.075, 0.03, Math.abs(v1.y - 0.65)) * smooth(0.24, 0.17, Math.hypot(v1.x, v1.z));
      }
      comb.setW(i, left);
    });
    return comb;
  }

  private underHat(p: V3, hat: string): number {
    const over = p.y - rimOf(hat, Math.atan2(p.x, p.z));
    return hat === 'leaves' ? 1 - smooth(-0.03, 0, over) * smooth(0.07, 0.035, over) : 1 - smooth(-0.016, 0.004, over);
  }

  /** After the joints have found their places. */
  update(dt: number, s: Stance, m: Motion, first: boolean): void {
    this.strap?.follow(this.rig);
    const height = this.rig.joints.chest.at.y;
    const jolt = first ? 0 : clamp((height - this.lastHeight) / Math.max(dt, 1e-3), -4, 4);
    this.lastHeight = height;
    if (this.bag) this.hang(this.bag, dt, s, m, jolt);
    if (this.neck) this.wrap(this.neck, dt, m);
  }

  private hang(bag: THREE.Group, dt: number, s: Stance, m: Motion, jolt: number): void {
    const { chest } = this.rig.joints;
    const up = v3.set(0, 1, 0).applyQuaternion(chest.turn);
    const lies = clamp(s.more.z, 0, 1);
    const out = v4;
    if (this.anchors.length === 0) {
      // A rucksack is always on her back; on all fours it lies farther back and higher, over the arch of her spine.
      const flat = smooth(0.35, 0.95, 1 - up.y);
      chest.carry(v1.set(0, 0.655 - 0.03 * flat, -0.142 - 0.07 * flat), bag.position);
      out.set(0, 0, -1).applyQuaternion(chest.turn);
    } else {
      const at = clamp(s.more.y, 0, 1) * (this.anchors.length - 1);
      const k = Math.min(this.anchors.length - 2, Math.floor(at));
      const one = this.anchors[k] as Anchor;
      const two = this.anchors[k + 1] as Anchor;
      this.rig.follow(v1.copy(one.place), out.copy(one.normal), one.shares);
      bag.position.copy(v1);
      this.rig.follow(v1.copy(two.place), v2.copy(two.normal), two.shares);
      bag.position.lerp(v1, at - k);
      out.lerp(v2, at - k);
      // Hanging, it follows its weight; lying on her back, the back.
      out.y *= lies;
      out.normalize().lerp(v2.set(0.25, 0, -1).applyQuaternion(chest.turn), 0.72 * lies).normalize();
      up.lerp(v1.set(0, 1, 0), 1 - lies);
    }
    // On all fours it stands up a little on her back: from behind one sees the flap and the letters.
    const rears = 0.5 * lies * smooth(0.35, 0.95, 1 - up.y);
    // Over the open gliding skin it lies higher and keeps still, or its corners would come through.
    const sail = clamp(s.more.x, 0, 1);
    bag.position.addScaledVector(out, 0.02 + 0.1 * Math.sin(rears) + 0.05 * sail);
    out.multiplyScalar(Math.cos(rears)).addScaledVector(up, -Math.sin(rears)).normalize();
    looking(out, up.addScaledVector(out, -up.dot(out)), bag.quaternion);
    bag.rotateX(clamp(this.lift.to(-0.075 * jolt * (0.4 + 0.6 * lies), 170, 9, dt), -0.55, 0.1));
    if (this.anchors.length > 0) bag.rotateOnAxis(Z, clamp(this.swing.to(-0.3 * m.steer * lies * (1 - 0.8 * sail) + 0.16 - 0.4 * lies * (1 - 0.6 * sail), 90, 7, dt), -0.9, 0.7));
  }
  private wrap(neck: THREE.Group, dt: number, m: Motion): void {
    const { chest, head } = this.rig.joints;
    const wind = Math.min(1, this.wind.to(clamp(m.speed * 1.3, 0, 1), 60, 12, dt));
    neck.quaternion.slerpQuaternions(chest.turn, head.turn, 0.22);
    chest.carry(THROAT, v3);
    neck.position.copy(v1.set(0, this.build.neck[0], this.build.neck[1]).applyQuaternion(neck.quaternion)).add(v3);
    // The wind turns a scarf around her neck until its ends stream over her back.
    if (this.ends.length > 0) neck.rotateY(2.1 * wind);
    this.ends.forEach(({ node, root, back, side }, k) => {
      const flutter = Math.sin(m.time * (17 + 4 * k) + k * 2) * wind;
      const a = clamp(back.to(0.35 * clamp(-m.rise, 0, 1.4), 70, 7, dt) + 0.14 * flutter, -0.5, 1.2);
      const b = clamp(side.to(0.3 * m.steer + 0.06 * Math.sin(m.time * 1.7 + k), 60, 7, dt), -0.8, 0.8) + 0.16 * flutter;
      node.position.copy(root).applyQuaternion(neck.quaternion).add(v3);
      // Over the fur of her back, not through it.
      node.position.y += 0.05 * wind;
      // Down over her chest when she stands, straight back when she runs.
      v1.set(b + 0.1 + (0.12 + 0.16 * k) * wind, lerp(-1, 0.5 + 0.22 * k, wind) + a, lerp(0.16, -1, wind)).normalize();
      v2.set(0.35, 0.1, 1).applyQuaternion(chest.turn).lerp(v4.set(0.2, 1, 0), wind);
      v2.addScaledVector(v1, -v2.dot(v1)).normalize();
      looking(v2, v1.negate(), node.quaternion);
    });
  }
  dispose(): void {
    this.strap?.mesh.geometry.dispose();
  }
}

/** A strap presses the hair below it flat. */
function underStrap(p: V3, strap: THREE.BufferAttribute): number {
  let near = 1;
  for (let i = 0; i < strap.count; i++) {
    const d = (p.x - strap.getX(i)) ** 2 + (p.y - strap.getY(i)) ** 2 + (p.z - strap.getZ(i)) ** 2;
    if (d < near) near = d;
  }
  return smooth(0.012, 0.03, Math.sqrt(near));
}
