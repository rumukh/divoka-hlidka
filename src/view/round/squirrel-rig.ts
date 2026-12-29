import * as THREE from 'three';

/**
 * The joints of the postwoman and how her skin follows them. Every joint knows where it was in the resting pose of the
 * model and where it is now. The skin is bent with dual quaternions: elbows and knees keep their thickness however far
 * they fold. The same bending is done here for the few places of her straps, and in the shader for her fur.
 */

type V3 = THREE.Vector3;

export const TAIL_PIECES = 6;
export const JOINTS = [
  'hips', 'belly', 'chest', 'head', 'ear_l', 'ear_r',
  'upper_l', 'lower_l', 'upper_r', 'lower_r', 'thigh_l', 'shin_l', 'thigh_r', 'shin_r',
  'tail_1', 'tail_2', 'tail_3', 'tail_4', 'tail_5', 'tail_6',
] as const;
export type JointName = (typeof JOINTS)[number];
export const SIDES = ['l', 'r'] as const;
export type Side = (typeof SIDES)[number];

/** Middle of the neck in the resting pose; the head turns around it. */
const NECK = new THREE.Vector3(0, 0.72, 0.01);

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const matrix = new THREE.Matrix4();

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** The turn that brings +X to `x` and +Z as near to `z` as possible. */
export function facing(x: V3, z: V3, out: THREE.Quaternion): THREE.Quaternion {
  v1.copy(x).normalize();
  v2.crossVectors(z, v1).normalize();
  v3.crossVectors(v1, v2);
  return out.setFromRotationMatrix(matrix.makeBasis(v1, v2, v3));
}

/** The turn that brings +Z to `forward` and +Y as near to `up` as possible. */
export function looking(forward: V3, up: V3, out: THREE.Quaternion): THREE.Quaternion {
  v3.copy(forward).normalize();
  v1.crossVectors(up, v3).normalize();
  v2.crossVectors(v3, v1);
  return out.setFromRotationMatrix(matrix.makeBasis(v1, v2, v3));
}

export class Spring {
  velocity = 0;
  constructor(public value = 0) {}

  to(target: number, stiffness: number, damping: number, dt: number): number {
    this.velocity += ((target - this.value) * stiffness - this.velocity * damping) * dt;
    this.value += this.velocity * dt;
    return this.value;
  }
}

export class Joint {
  /** Place in the resting pose, and the direction in which it can be stretched. */
  readonly home = new THREE.Vector3();
  readonly axis = new THREE.Vector3(0, 1, 0);
  /** Where it is now, how far it has turned, how much it is stretched. */
  readonly at = new THREE.Vector3();
  readonly turn = new THREE.Quaternion();
  stretch = 1;

  constructor(readonly index: number) {}

  /** Where this joint has taken a place of the resting pose. */
  carry(home: V3, out: V3): V3 {
    out.subVectors(home, this.home);
    out.addScaledVector(this.axis, out.dot(this.axis) * (this.stretch - 1));
    return out.applyQuaternion(this.turn).add(this.at);
  }
}

/** How far shoulders and hips can slide under the fur. */
const GIVE = 0.13;

interface Limb {
  first: Joint;
  second: Joint;
  /** Wrist or ankle in the resting pose. */
  end: V3;
  long: readonly [number, number];
  /** Undo the directions of the resting pose. */
  undo: readonly [THREE.Quaternion, THREE.Quaternion];
}

const along = new THREE.Vector3();
const aside = new THREE.Vector3();
const middle = new THREE.Vector3();
const normal = new THREE.Vector3();
const reach = new THREE.Vector3();

export class Rig {
  readonly joints: Record<JointName, Joint>;
  readonly arms: Record<Side, Limb>;
  readonly legs: Record<Side, Limb>;
  readonly pieceLength: number;
  /** For the shader: turn and dual part of every joint; its home with the stretch, and its axis. */
  readonly turns = JOINTS.flatMap(() => [new THREE.Vector4(0, 0, 0, 1), new THREE.Vector4()]);
  readonly homes = JOINTS.flatMap(() => [new THREE.Vector4(), new THREE.Vector4()]);

  /** `places`: the pivots of the parts, and of the paws. */
  constructor(places: (name: string) => V3) {
    this.joints = Object.fromEntries(JOINTS.map((name, i) => [name, new Joint(i)])) as Record<JointName, Joint>;
    const j = this.joints;
    for (const name of JOINTS) if (name !== 'belly') j[name].home.copy(places(name));
    j.belly.home.lerpVectors(j.hips.home, j.chest.home, 0.5);
    this.pieceLength = j.tail_1.home.distanceTo(j.tail_2.home);
    for (let k = 1; k <= TAIL_PIECES; k++) this.tail(k).axis.set(0, 0, -1);
    this.arms = { l: this.limb('upper_l', 'lower_l', places('hand_l')), r: this.limb('upper_r', 'lower_r', places('hand_r')) };
    this.legs = { l: this.limb('thigh_l', 'shin_l', places('foot_l')), r: this.limb('thigh_r', 'shin_r', places('foot_r')) };
  }

  tail(k: number): Joint {
    return this.joints[`tail_${k}` as JointName];
  }

  private limb(one: JointName, two: JointName, end: V3): Limb {
    const first = this.joints[one];
    const second = this.joints[two];
    first.axis.subVectors(second.home, first.home).normalize();
    second.axis.subVectors(end, second.home).normalize();
    normal.crossVectors(first.axis, second.axis).normalize();
    return {
      first,
      second,
      end: end.clone(),
      long: [first.home.distanceTo(second.home), second.home.distanceTo(end)],
      undo: [facing(first.axis, normal, new THREE.Quaternion()).invert(), facing(second.axis, normal, new THREE.Quaternion()).invert()],
    };
  }

  /** Hips, belly, chest and head from the places and turns of the pose. `long` stretches the back. */
  trunk(hips: V3, hipsTurn: THREE.Quaternion, chestTurn: THREE.Quaternion, headTurn: THREE.Quaternion, long: number): void {
    const { hips: a, belly: b, chest: c, head } = this.joints;
    a.stretch = b.stretch = c.stretch = long;
    a.at.copy(hips);
    a.turn.copy(hipsTurn);
    b.turn.slerpQuaternions(hipsTurn, chestTurn, 0.5);
    c.turn.copy(chestTurn);
    a.carry(b.home, b.at);
    b.carry(c.home, c.at);
    head.turn.copy(headTurn);
    // The neck bends half as far as the head.
    c.carry(NECK, head.at);
    head.at.add(reach.subVectors(head.home, NECK).applyQuaternion(q1.slerpQuaternions(chestTurn, headTurn, 0.5)));
  }

  /**
   * Bends an arm or a leg so that it ends at `goal`; its middle joint points to `pole`. It gets longer when it has to reach
   * far, and shorter when it is folded: elbows and knees never stick out of the fur.
   */
  bend(limb: Limb, root: V3, goal: V3, pole: V3, least = 0.66, most = 1.6): void {
    const { first, second, long, undo } = limb;
    first.at.copy(root);
    along.subVectors(goal, root);
    let far = Math.max(along.length(), 1e-4);
    along.divideScalar(far);
    const straight = (long[0] + long[1]) * 0.992;
    // Shoulder and hip slide towards the goal before the limb itself gets longer.
    const give = Math.min(GIVE, Math.max(0, far - straight * 1.08));
    first.at.addScaledVector(along, give);
    far -= give;
    const share = far / straight;
    const stretch = share > 1 ? Math.min(most, share) : least + (1 - least) * smooth(0.45, 0.95, share);
    far = Math.min(far, straight * stretch);
    const a = long[0] * stretch;
    const b = long[1] * stretch;
    const x = (a * a - b * b + far * far) / (2 * far);
    const y = Math.sqrt(Math.max(0, a * a - x * x));
    aside.copy(pole).addScaledVector(along, -pole.dot(along)).normalize();
    middle.copy(first.at).addScaledVector(along, x).addScaledVector(aside, y);
    normal.crossVectors(aside, along).normalize();
    second.at.copy(middle);
    first.stretch = second.stretch = stretch;
    facing(reach.subVectors(middle, first.at), normal, first.turn).multiply(undo[0]);
    reach.copy(first.at).addScaledVector(along, far).sub(middle);
    facing(reach, normal, second.turn).multiply(undo[1]);
  }

  /** Where the wrist or the ankle is. */
  end(limb: Limb, out: V3): V3 {
    return limb.second.carry(limb.end, out);
  }

  /** Writes everything for the shader. */
  upload(): void {
    for (const name of JOINTS) {
      const { index, home, axis, at, turn, stretch } = this.joints[name];
      const q = this.turns[index * 2] as THREE.Vector4;
      const d = this.turns[index * 2 + 1] as THREE.Vector4;
      q.set(turn.x, turn.y, turn.z, turn.w);
      v1.copy(home).applyQuaternion(turn).negate().add(at);
      d.set(
        0.5 * (v1.x * q.w + v1.y * q.z - v1.z * q.y),
        0.5 * (v1.y * q.w + v1.z * q.x - v1.x * q.z),
        0.5 * (v1.z * q.w + v1.x * q.y - v1.y * q.x),
        -0.5 * (v1.x * q.x + v1.y * q.y + v1.z * q.z),
      );
      (this.homes[index * 2] as THREE.Vector4).set(home.x, home.y, home.z, stretch - 1);
      (this.homes[index * 2 + 1] as THREE.Vector4).set(axis.x, axis.y, axis.z, 0);
    }
  }

  /** The same bending as in the shader, for one place and its normal. Works after `upload`. */
  follow(place: V3, direction: V3, shares: Shares): void {
    const r = blendR.set(0, 0, 0, 0);
    const d = blendD.set(0, 0, 0, 0);
    v2.copy(place);
    let main: THREE.Vector4 | null = null;
    for (let k = 0; k < 4; k++) {
      const w = shares.weights[k] as number;
      if (w === 0) continue;
      const i = (shares.joints[k] as number) * 2;
      const home = this.homes[i] as THREE.Vector4;
      const axis = this.homes[i + 1] as THREE.Vector4;
      const q = this.turns[i] as THREE.Vector4;
      const s = ((place.x - home.x) * axis.x + (place.y - home.y) * axis.y + (place.z - home.z) * axis.z) * home.w * w;
      v2.x += axis.x * s;
      v2.y += axis.y * s;
      v2.z += axis.z * s;
      main ??= q;
      const signed = main.dot(q) < 0 ? -w : w;
      r.addScaledVector(q, signed);
      d.addScaledVector(this.turns[i + 1] as THREE.Vector4, signed);
    }
    const n = 1 / r.length();
    r.multiplyScalar(n);
    d.multiplyScalar(n);
    q1.set(r.x, r.y, r.z, r.w);
    place.copy(v2).applyQuaternion(q1);
    place.x += 2 * (r.w * d.x - d.w * r.x + r.y * d.z - r.z * d.y);
    place.y += 2 * (r.w * d.y - d.w * r.y + r.z * d.x - r.x * d.z);
    place.z += 2 * (r.w * d.z - d.w * r.z + r.x * d.y - r.y * d.x);
    direction.applyQuaternion(q1);
  }

  // ------------------------------------------------------------------------------ the skin

  /** Which joints move a place of the skin, at most four, and by how much. `part`: the part of the model it belongs to. */
  bind(part: string, p: V3, out: Shares): void {
    out.weights.fill(0);
    out.joints.fill(0);
    if (part === 'head' || part.startsWith('ear_')) {
      out.weights[0] = 1;
      out.joints[0] = this.joints[part as JointName].index;
      return;
    }
    if (part.startsWith('tail_')) {
      const t = (this.joints.tail_1.home.z - p.z) / this.pieceLength - 0.5;
      const k = Math.min(TAIL_PIECES - 2, Math.max(0, Math.floor(t)));
      const w = clamp01(t - k);
      out.joints.set([this.tail(k + 1).index, this.tail(k + 2).index]);
      out.weights.set([1 - w, w]);
      return;
    }
    const side: Side = p.x > 0 ? 'l' : 'r';
    const arm = this.share(this.arms[side], p, 0.075, -0.1, 0.55);
    const leg = this.share(this.legs[side], p, 0.115, -0.05, 0.75);
    const [limb, own] = arm[0] > leg[0] ? [this.arms[side], arm] : [this.legs[side], leg];
    const chest = smooth(0.44, 0.6, p.y);
    const hips = 1 - smooth(0.3, 0.46, p.y);
    const neck = 0.65 * smooth(0.69, 0.8, p.y);
    const j = this.joints;
    const all: [Joint, number][] = [
      [j.hips, hips * (1 - own[0])],
      [j.belly, (1 - hips - chest) * (1 - own[0])],
      [j.chest, chest * (1 - neck) * (1 - own[0])],
      [j.head, chest * neck * (1 - own[0])],
      [limb.first, own[0] * (1 - own[1])],
      [limb.second, own[0] * own[1]],
    ];
    all.sort((a, b) => b[1] - a[1]);
    const sum = all.slice(0, 4).reduce((n, [, w]) => n + w, 0);
    all.slice(0, 4).forEach(([joint, w], k) => {
      out.joints[k] = joint.index;
      out.weights[k] = w / sum;
    });
  }

  /** How much a place belongs to a limb, and to the outer half of it. */
  private share(limb: Limb, p: V3, thick: number, from: number, to: number): [number, number] {
    const { first, second, long } = limb;
    v1.subVectors(p, first.home);
    const t = v1.dot(first.axis) / long[0];
    const off = v1.addScaledVector(first.axis, -t * long[0]).length();
    v2.subVectors(p, second.home);
    const u = v2.dot(second.axis) / long[1];
    const away = v2.addScaledVector(second.axis, -clamp01(u) * long[1]).length();
    const near = Math.min(t < 1.1 ? off : 9, u > -0.1 ? away : 9);
    const own = smooth(from, to, u > 0.05 ? 1 : t) * (1 - smooth(1.35, 2.1, near / thick));
    v3.addVectors(first.axis, second.axis).normalize();
    const bend = v1.subVectors(p, second.home).dot(v3) / long[1];
    return [own, smooth(-0.3, 0.3, bend)];
  }
}

const blendR = new THREE.Vector4();
const blendD = new THREE.Vector4();

export interface Shares {
  joints: Uint8Array;
  weights: Float32Array;
}
export const noShares = (): Shares => ({ joints: new Uint8Array(4), weights: new Float32Array(4) });

/** The bending of the skin in the shader. Needs the attributes `joints` and `weights`. */
export const GLSL_BEND = /* glsl */ `
attribute vec4 joints, weights;
uniform vec4 uTurns[${JOINTS.length * 2}];
uniform vec4 uHomes[${JOINTS.length * 2}];
vec3 turned(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void bend(inout vec3 p, inout vec3 n) {
  vec4 r = vec4(0.0), d = vec4(0.0), main = uTurns[int(joints.x) * 2];
  vec3 q = p;
  for (int k = 0; k < 4; k++) {
    float w = weights[k];
    int i = int(joints[k]) * 2;
    vec4 home = uHomes[i];
    vec3 axis = uHomes[i + 1].xyz;
    q += axis * dot(p - home.xyz, axis) * home.w * w;
    vec4 t = uTurns[i];
    if (dot(t, main) < 0.0) w = -w;
    r += t * w;
    d += uTurns[i + 1] * w;
  }
  float s = 1.0 / length(r);
  r *= s;
  d *= s;
  p = turned(r, q) + 2.0 * (r.w * d.xyz - d.w * r.xyz + cross(r.xyz, d.xyz));
  n = turned(r, n);
}
`;
