import * as THREE from 'three';
import { clone as cloneSkin } from 'three/addons/utils/SkeletonUtils.js';

import type { Assets, ModelGroup } from '../assets';
import { furMaterial, shellGeometry } from '../fur';
import { materialName } from '../surface';
import { type EyeLook, eyeMaterial, foeMaterial } from './foes-looks';

/**
 * What the hunters and the beasts of world 2 have in common: a skin on bones that all stand upright at rest, so that every bone
 * turns around the axes of the model; legs that reach for places on the ground, so that no foot slides; springs for everything
 * that hangs, flaps and swings; eyes that look and blink. Model space: +Z forward, +Y up, his left hand at +X.
 */

export type FoeMode = 'walk' | 'look' | 'notice' | 'chase' | 'aim' | 'throw' | 'search' | 'dizzy' | 'wait' | 'fetch' | 'sleep' | 'pounce' | 'caught';

export interface FoePose {
  mode: FoeMode;
  /** Seconds in this mode. */
  t: number;
  /** Units per second over the ground. */
  speed: number;
  /** Radians by which he turns his head to look around, positive = to his left. */
  look: number;
  /** A place in model space to look at. */
  gaze?: THREE.Vector3;
  /** Buřt has a cone in his mouth. */
  carry?: boolean;
}

export interface FoeBody {
  readonly root: THREE.Group;
  update(dt: number, pose: FoePose): void;
  dispose(): void;
}

export const { clamp, damp, lerp, smoothstep, degToRad } = THREE.MathUtils;
export const TAU = Math.PI * 2;
/** 0 to 1 and back to 0 while `t` runs from `from` to `to`, with soft edges. */
export const during = (t: number, from: number, to: number, edge = 0.15): number => smoothstep(t, from, from + edge) * (1 - smoothstep(t, to - edge, to));
/** Quickly there, and a little too far at first. */
export const snap = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - (1 - t) ** 3 * Math.cos(t * 5.2));
export const v3 = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);

// -------------------------------------------------------------------------------------------- the skin and its bones

interface Bone {
  node: THREE.Object3D;
  /** Its place at rest, from its parent. */
  at: THREE.Vector3;
}

export interface Coat {
  shells: number;
  /** Length of the longest hair, and hairs for each unit. */
  length: number;
  density: number;
  sleek?: number;
  shine?: number;
  /** Which way the hair lies on the skin of a bone, by the beginning of its name. The rest lies backwards and down. */
  lie: Readonly<Record<string, readonly [number, number, number]>>;
}

interface RigOptions {
  coat?: Coat;
  eyes?: EyeLook;
  /** Everything he can do happens within so many units around the middle of his body. */
  reach: number;
  height: number;
}

const BACKWARDS = [0, -0.35, -0.85] as const;

/** Writes for every place of a furry skin which way its hair lies. */
function combHair(geometry: THREE.BufferGeometry, bones: readonly THREE.Object3D[], prefix: string, lie: Coat['lie']): void {
  if (geometry.hasAttribute('comb')) return;
  const ways = bones.map((bone) => {
    const name = bone.name.slice(prefix.length);
    const key = Object.keys(lie).find((start) => name.startsWith(start));
    return key ? (lie[key] as readonly [number, number, number]) : BACKWARDS;
  });
  const index = geometry.getAttribute('skinIndex');
  const weight = geometry.getAttribute('skinWeight');
  const comb = new Float32Array(index.count * 3);
  for (let i = 0; i < index.count; i++) {
    for (let k = 0; k < 4; k++) {
      const way = ways[index.getComponent(i, k)] ?? BACKWARDS;
      const w = weight.getComponent(i, k);
      for (let axis = 0; axis < 3; axis++) comb[i * 3 + axis] = (comb[i * 3 + axis] as number) + (way[axis] as number) * w;
    }
  }
  geometry.setAttribute('comb', new THREE.BufferAttribute(comb, 3));
}

/** Middle of the left and of the right eyeball. */
function eyeballs(geometry: THREE.BufferGeometry): [THREE.Vector3, THREE.Vector3] {
  const boxes = [new THREE.Box3(), new THREE.Box3()] as const;
  const at = geometry.getAttribute('position');
  const p = v3();
  for (let i = 0; i < at.count; i++) boxes[p.fromBufferAttribute(at, i).x > 0 ? 0 : 1].expandByPoint(p);
  return [boxes[0].getCenter(v3()), boxes[1].getCenter(v3())];
}

/** Shadows are drawn with a material that knows nothing of bones; this one does. `thin`: a net lets most of the light through. */
const shadeOf = (thin: boolean): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    #include <skinning_pars_vertex>
    void main() {
      mat4 bones = bindMatrixInverse * (getBoneMatrix(skinIndex.x) * skinWeight.x + getBoneMatrix(skinIndex.y) * skinWeight.y + getBoneMatrix(skinIndex.z) * skinWeight.z + getBoneMatrix(skinIndex.w) * skinWeight.w) * bindMatrix;
      gl_Position = projectionMatrix * (viewMatrix * (modelMatrix * (bones * vec4(position, 1.0))));
    }`,
  fragmentShader: `void main() { ${thin ? 'if (mod(gl_FragCoord.x + 2.0 * floor(gl_FragCoord.y), 4.0) > 1.0) discard; ' : ''}gl_FragColor = vec4(1.0); }`,
});
const SOLID = shadeOf(false);
const THIN = shadeOf(true);

/**
 * `MoonShadow` puts its own material on whatever throws a shadow. A skin takes one that knows its bones instead, or its shadow would stand
 * still, and one layer of its fur is enough then.
 */
function keepMaterial(mesh: THREE.SkinnedMesh, own: THREE.Material): void {
  const shell = mesh.geometry instanceof THREE.InstancedBufferGeometry ? mesh.geometry : null;
  const layers = shell?.instanceCount ?? 1;
  const shade = own.name === 'net' ? THIN : SOLID;
  let now = own;
  Object.defineProperty(mesh, 'material', {
    get: () => now,
    set: (wanted: THREE.Material) => {
      now = wanted === own ? own : shade;
      if (shell) shell.instanceCount = now === own ? layers : 1;
    },
  });
}

export class Rig {
  readonly root = new THREE.Group();
  readonly eyes: ReturnType<typeof eyeMaterial> | null = null;
  /** Wind in the hair, in world space. */
  readonly wind = v3();
  private readonly bones = new Map<string, Bone>();
  private readonly own: { dispose(): void }[] = [];

  constructor(assets: Assets, group: ModelGroup, name: string, { coat, eyes, reach, height }: RigOptions) {
    const source = assets.scene(group).getObjectByName(name);
    if (!source) throw new Error(`No figure ${name} in ${group}`);
    const model = cloneSkin(source);
    const prefix = `${name}_`;
    const skins: THREE.SkinnedMesh[] = [];
    model.traverse((node) => {
      if (node instanceof THREE.SkinnedMesh) skins.push(node);
      else if (node instanceof THREE.Bone) this.bones.set(node.name.slice(prefix.length), { node, at: node.position.clone() });
    });
    if (eyes) {
      this.eyes = eyeMaterial(eyes);
      this.own.push(this.eyes.material);
    }
    const { skeleton } = skins[0] as THREE.SkinnedMesh;
    const around = new THREE.Sphere(v3(0, height / 2, 0), reach);
    for (const skin of skins) {
      const kind = materialName(skin.material);
      const mesh = kind === 'fur' && coat ? this.fur(skin, coat, prefix) : new THREE.SkinnedMesh(skin.geometry as THREE.BufferGeometry, this.material(kind, skin.geometry as THREE.BufferGeometry));
      keepMaterial(mesh, mesh.material as THREE.Material);
      mesh.bind(skeleton, skin.bindMatrix);
      mesh.boundingSphere = around;
      model.add(mesh);
    }
    for (const skin of skins) skin.removeFromParent();
    this.root.add(model);
    this.root.name = name;
  }

  private material(kind: string, geometry: THREE.BufferGeometry): THREE.Material {
    if (kind !== 'eye' || !this.eyes) return foeMaterial(kind);
    this.eyes.uniforms.uEyes.value = eyeballs(geometry);
    return this.eyes.material;
  }

  private fur(skin: THREE.SkinnedMesh, coat: Coat, prefix: string): THREE.SkinnedMesh {
    const geometry = skin.geometry as THREE.BufferGeometry;
    combHair(geometry, skin.skeleton.bones, prefix, coat.lie);
    const { shells, length, density, sleek, shine } = coat;
    const { material, uniforms } = furMaterial({ look: BARE, shells, length, density, sleek, shine, painted: true, comb: 'each', shaded: true });
    uniforms.uBend.value = this.wind;
    // The light that helps by night comes from the looks of the clothes, not from here.
    uniforms.uTint.value.setScalar(0.4);
    const shell = shellGeometry(geometry, shells);
    this.own.push(material, shell);
    return new THREE.SkinnedMesh(shell, material);
  }

  private bone(name: string): Bone {
    const bone = this.bones.get(name);
    if (!bone) throw new Error(`${this.root.name} has no bone ${name}`);
    return bone;
  }

  node(name: string): THREE.Object3D {
    return this.bone(name).node;
  }

  /** Place of a bone at rest, from its parent. */
  rest(name: string): THREE.Vector3 {
    return this.bone(name).at;
  }

  /** Turns a bone away from its rest: first around Z, then X, then Y. */
  turn(name: string, x = 0, y = 0, z = 0): void {
    this.node(name).rotation.set(x, y, z, 'YXZ');
  }

  /** Moves a bone away from its place. */
  shift(name: string, x = 0, y = 0, z = 0): void {
    const { node, at } = this.bone(name);
    node.position.set(at.x + x, at.y + y, at.z + z);
  }

  size(name: string, x: number, y = x, z = x): void {
    // A bone of no size at all cannot be turned back into its own space.
    const some = (value: number): number => (Math.abs(value) < 1e-4 ? 1e-4 : value);
    this.node(name).scale.set(some(x), some(y), some(z));
  }

  /** Where a bone is just now, in the space of the model. */
  frame(name: string, out: THREE.Matrix4): THREE.Matrix4 {
    out.identity();
    for (let node: THREE.Object3D | null = this.node(name); node && node !== this.root; node = node.parent) {
      node.updateMatrix();
      out.premultiply(node.matrix);
    }
    return out;
  }

  /** Moves a bone so that another one below it comes to a place, given in the space of the model. */
  hold(mover: string, held: string, goal: THREE.Vector3, share = 1): void {
    this.frame(held, m4);
    a1.setFromMatrixPosition(m4).sub(goal).multiplyScalar(-share);
    this.node(mover).position.add(a1);
  }

  /** The hair streams back with the speed. */
  blow(speed: number, power = 0.05): void {
    this.root.getWorldDirection(this.wind).multiplyScalar(-speed * power);
    this.wind.y -= 0.25;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const thing of this.own) thing.dispose();
  }
}

/** Painted furs bring their own colours. */
const BARE = { base: '#808080', belly: '#808080', dark: '#202020', ear: '#808080', iris: '#808080' };

// ---------------------------------------------------------------------------------------------- arms and legs

const m4 = new THREE.Matrix4();
const m5 = new THREE.Matrix4();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();
const a1 = v3();
const a2 = v3();
const a3 = v3();
const a4 = v3();

/** The turn that takes the X axis to `along` and the Y axis as near as possible to `aside`. */
function basis(along: THREE.Vector3, aside: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  a1.copy(along).normalize();
  a2.crossVectors(a1, aside).normalize();
  a3.crossVectors(a2, a1);
  return out.setFromRotationMatrix(m5.makeBasis(a1, a3, a2));
}

/** Two bones that reach for a place, like an arm or a leg. */
export class Limb {
  private readonly long: readonly [number, number];
  private readonly rest: readonly [THREE.Quaternion, THREE.Quaternion];
  private readonly s = v3();
  private readonly d = v3();
  private readonly side = v3();
  private readonly mid = v3();
  private readonly turned = new THREE.Quaternion();

  /** `bend`: where the joint in the middle points at rest. */
  constructor(
    private readonly rig: Rig,
    private readonly upper: string,
    private readonly lower: string,
    private readonly end: string,
    bend: THREE.Vector3,
  ) {
    const a = rig.rest(lower);
    const b = rig.rest(end);
    this.long = [a.length(), b.length()];
    const inverse = (along: THREE.Vector3): THREE.Quaternion => basis(along, bend, new THREE.Quaternion()).invert();
    this.rest = [inverse(a), inverse(b)];
  }

  get length(): number {
    return this.long[0] + this.long[1];
  }

  /**
   * Brings the end to `goal`, the joint in the middle pointing to `bend`; both in the space of the model. `share` = how much of it, the
   * rest stays as it was turned before. Whatever is a little too far away is reached by stretching.
   */
  reach(goal: THREE.Vector3, bend: THREE.Vector3, share = 1): void {
    if (share <= 0.001) return;
    const { rig, s, d, side, mid, long, rest } = this;
    const [la, lb] = long;
    const upper = rig.node(this.upper);
    const lower = rig.node(this.lower);
    const end = rig.node(this.end);
    upperFrame(rig, upper, m4);
    m4.decompose(a4, q1, s);
    s.copy(upper.position).applyMatrix4(m4);
    d.subVectors(goal, s);
    const far = clamp(d.length(), Math.abs(la - lb) + 0.01, (la + lb) * 1.3);
    const stretch = Math.max(1, far / ((la + lb) * 0.998));
    const a = la * stretch;
    const b = lb * stretch;
    d.normalize();
    side.copy(bend).addScaledVector(d, -bend.dot(d)).normalize();
    const along = (a * a - b * b + far * far) / (2 * far);
    const aside = Math.sqrt(Math.max(a * a - along * along, 0));
    mid.copy(s).addScaledVector(d, along).addScaledVector(side, aside);
    // The bones turn from their rest to their new directions, in the space of the model first.
    a4.subVectors(mid, s);
    basis(a4, side, q2).multiply(rest[0]);
    this.turned.copy(q2);
    upper.quaternion.slerp(q3.copy(q1).invert().multiply(q2), share);
    a4.copy(s).addScaledVector(d, far).sub(mid);
    basis(a4, side, q2).multiply(rest[1]);
    lower.quaternion.slerp(q3.copy(this.turned).invert().multiply(q2), share);
    const grown = lerp(1, stretch, share);
    lower.position.copy(rig.rest(this.lower)).multiplyScalar(grown);
    end.position.copy(rig.rest(this.end)).multiplyScalar(grown);
  }
}

/** Frame of the parent of a node, in the space of the model. */
function upperFrame(rig: Rig, node: THREE.Object3D, out: THREE.Matrix4): THREE.Matrix4 {
  out.identity();
  for (let up = node.parent; up && up !== rig.root; up = up.parent) {
    up.updateMatrix();
    out.premultiply(up.matrix);
  }
  return out;
}

/** Turns a bone so that it stands like `wanted` in the space of the model, whatever its parents do. */
export function stand(rig: Rig, name: string, wanted: THREE.Quaternion, share = 1): void {
  const node = rig.node(name);
  upperFrame(rig, node, m4).decompose(a4, q1, a1);
  node.quaternion.slerp(q1.invert().multiply(wanted), share);
}

/** Moves a bone to a place in the space of the model. */
export function put(rig: Rig, name: string, at: THREE.Vector3): void {
  const node = rig.node(name);
  node.position.copy(at).applyMatrix4(upperFrame(rig, node, m4).invert());
}

/** A sleeve or a trouser leg bends in the middle of the joint: this bone turns half as far as the one below it. */
export function halve(rig: Rig, name: string, of: string): void {
  rig.node(name).quaternion.identity().slerp(rig.node(of).quaternion, 0.5);
}

// ------------------------------------------------------------------------------------------------------- feet

/** Where a foot is while it walks: before or behind the hip, above the ground, and how far its heel is up (below 0: its toes). */
export interface Tread {
  z: number;
  y: number;
  heel: number;
  /** 1 = it stands on the ground. */
  down: number;
}

export interface Step {
  /** Way of the body from one landing of a foot to its next. */
  stride: number;
  /** Share of the time in which it stands on the ground. */
  duty: number;
  lift: number;
  /** How far the heel comes up behind, and the toes in front. */
  heel: number;
  toe: number;
  /** When the foot is highest on its way through the air. */
  peak: number;
}

/**
 * One foot at `p` (0 to 1) of its step: it lands at 0 and leaves at `duty`. On the ground it goes back exactly as fast as the body goes
 * forward, and it lands with the same speed.
 */
export function tread(p: number, { stride, duty, lift, heel, toe, peak }: Step, out: Tread): Tread {
  const far = (duty * stride) / 2;
  if (p < duty) {
    const s = p / duty;
    out.z = far * (1 - 2 * s);
    out.y = 0;
    out.heel = heel * smoothstep(s, 0.6, 1) ** 1.3 - toe * (1 - smoothstep(s, 0, 0.16));
    out.down = 1;
    return out;
  }
  const s = (p - duty) / (1 - duty);
  const speed = -stride * (1 - duty);
  const s2 = s * s;
  const s3 = s2 * s;
  // Hermite: no jump of the speed when it leaves and when it lands.
  out.z = far * (6 * s2 - 4 * s3 - 1) + speed * (s3 - 2 * s2 + s + (s3 - s2));
  const bent = s < peak ? (0.5 * s) / peak : 0.5 + (0.5 * (s - peak)) / (1 - peak);
  out.y = lift * Math.sin(Math.PI * bent) ** 1.4;
  out.heel = lerp(heel * (1 + 0.5 * Math.sin(Math.PI * Math.min(1, s * 2))), -toe, smoothstep(s, 0.25, 0.95));
  out.down = 0;
  return out;
}

export const newTread = (): Tread => ({ z: 0, y: 0, heel: 0, down: 1 });

/** Steps for a speed between two others. */
export function mixStep(a: Step, b: Step, k: number, out: Step): Step {
  for (const key of ['stride', 'duty', 'lift', 'heel', 'toe', 'peak'] as const) out[key] = lerp(a[key], b[key], k);
  return out;
}

export const wrap = (p: number): number => p - Math.floor(p);

export interface Paw {
  /** Upper bone, lower bone, the one with the paw, and the toes of a hind leg. */
  bones: readonly [string, string, string, string?];
  /** Where the joint in the middle points. */
  bend: THREE.Vector3;
  /** When it lands: in a walk and in a gallop. */
  walk: number;
  run: number;
  /** How far in front of its last bone the ball of a front paw is. */
  ball?: number;
}

/** What one paw does beside walking. */
export interface PawWish {
  /** Away from its place on the ground. */
  readonly move: THREE.Vector3;
  heel: number;
  /** 0 = it hangs as its bones are turned. */
  share: number;
}

/** Four legs. First the body takes its pose, then the paws go to their places on the ground. */
export class Paws {
  phase = Math.random();
  /** 0 = walks, 1 = gallops. */
  run = 0;
  readonly wishes: readonly PawWish[];
  private readonly legs: readonly { paw: Paw; limb: Limb; ball: THREE.Vector3; up: THREE.Vector3 }[];
  private readonly step: Step;
  private readonly foot = newTread();
  private readonly goal = v3();
  private readonly tilt = new THREE.Quaternion();
  private going = 0;

  /** `speeds`: up to the first he walks, from the second on he gallops. */
  constructor(
    private readonly rig: Rig,
    paws: readonly Paw[],
    private readonly walk: Step,
    private readonly gallop: Step,
    private readonly speeds: readonly [number, number],
  ) {
    this.step = { ...walk };
    this.wishes = paws.map(() => ({ move: v3(), heel: 0, share: 1 }));
    this.legs = paws.map((paw) => {
      const [upper, lower, end, toes] = paw.bones;
      const place = v3().setFromMatrixPosition(rig.frame(end, m4));
      // A hind foot turns around the joint of its toes, a front paw around its ball on the ground.
      const ball = toes ? v3().setFromMatrixPosition(rig.frame(toes, m4)) : place.clone().setY(0);
      if (!toes) ball.z += paw.ball ?? 0;
      return { paw, limb: new Limb(rig, upper, lower, end, paw.bend), ball, up: place.sub(ball) };
    });
  }

  /** Goes on by one moment. Whoever turns on the spot has to step, too. */
  advance(dt: number, speed: number, turn = 0): void {
    this.run = damp(this.run, smoothstep(speed, this.speeds[0], this.speeds[1]), 9, dt);
    mixStep(this.walk, this.gallop, this.run, this.step);
    const { step } = this;
    // Slow steps are short ones.
    step.stride *= clamp(0.45 + (0.55 * speed) / lerp(this.speeds[0], this.speeds[1], this.run), 0.45, 1.25);
    this.going = damp(this.going, speed > 0.15 ? 1 : 0, 11, dt);
    this.phase = wrap(this.phase + (speed * dt) / step.stride + (speed > 0.15 ? 0 : Math.min(Math.abs(turn), 3) * dt * 0.5));
    this.stepping = Math.max(this.going, clamp(Math.abs(turn) * 0.5, 0, 1));
  }
  private stepping = 0;

  /** Puts all paws where they belong. */
  place(): void {
    this.legs.forEach(({ paw, limb, ball, up }, i) => {
      const wish = this.wishes[i] as PawWish;
      const { foot, goal, tilt, going, rig } = this;
      tread(wrap(this.phase + lerp(paw.walk, paw.run, this.run)), this.step, foot);
      const heel = foot.heel * going + wish.heel;
      goal.copy(up).applyQuaternion(tilt.setFromAxisAngle(ACROSS, heel)).add(ball).add(wish.move);
      goal.y += foot.y * this.stepping;
      goal.z += foot.z * going;
      limb.reach(goal, paw.bend, wish.share);
      const [, , end, toes] = paw.bones;
      stand(rig, end, tilt, wish.share);
      if (!toes) return;
      const free = clamp(foot.y / (0.35 * this.step.lift), 0, 1);
      stand(rig, toes, tilt.setFromAxisAngle(ACROSS, heel * 0.6 * free + 0.4 * foot.y), wish.share);
    });
  }

  /** Forgets what the paws were told. */
  rest(): void {
    for (const wish of this.wishes) {
      wish.move.set(0, 0, 0);
      wish.heel = 0;
      wish.share = 1;
    }
  }
}
const ACROSS = v3(1, 0, 0);

// ------------------------------------------------------------------------------------------ springs and softness

/** Follows its goal like something that hangs on a spring. */
export class Spring {
  value = 0;
  speed = 0;

  constructor(
    private readonly stiff = 90,
    private readonly brake = 9,
  ) {}

  to(goal: number, dt: number): number {
    const steps = Math.max(1, Math.ceil(dt * 120));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.speed += ((goal - this.value) * this.stiff - this.speed * this.brake) * h;
      this.value += this.speed * h;
    }
    return this.value;
  }

  push(by: number): void {
    this.speed += by;
  }
}

/** What a body feels of its own movement: how it gets faster, how it turns. Everything loose on it answers to this. */
export class Pull {
  forward = 0;
  turn = 0;
  private speed = 0;
  private yaw = 0;
  private known = false;

  update(root: THREE.Object3D, speed: number, dt: number): void {
    root.updateWorldMatrix(true, false);
    const e = root.matrixWorld.elements;
    const yaw = Math.atan2(e[8] as number, e[10] as number);
    if (dt > 0 && this.known) {
      this.forward = damp(this.forward, clamp((speed - this.speed) / dt, -60, 60), 14, dt);
      this.turn = damp(this.turn, clamp(Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) / dt, -8, 8), 10, dt);
    }
    this.speed = speed;
    this.yaw = yaw;
    this.known = true;
  }
}

/** Numbers that go softly from one pose to the next. */
export class Soft<K extends string> {
  readonly now: Record<K, number>;
  readonly want: Record<K, number>;

  constructor(private readonly names: readonly K[]) {
    const blank = (): Record<K, number> => Object.fromEntries(names.map((n) => [n, 0])) as Record<K, number>;
    this.now = blank();
    this.want = blank();
  }

  clear(): Record<K, number> {
    for (const name of this.names) this.want[name] = 0;
    return this.want;
  }

  settle(rate: number, dt: number): Record<K, number> {
    for (const name of this.names) this.now[name] = damp(this.now[name], this.want[name], rate, dt);
    return this.now;
  }
}

// -------------------------------------------------------------------------------------------------------- eyes

const gazing = v3();

/** Angles by which a head has to turn to look at a place: to his left, and down. */
export function towards(from: THREE.Vector3, place: THREE.Vector3): { yaw: number; pitch: number } {
  gazing.subVectors(place, from);
  return { yaw: Math.atan2(gazing.x, gazing.z), pitch: -Math.atan2(gazing.y, Math.hypot(gazing.x, gazing.z)) };
}

interface Look {
  /** How far the upper lids are closed (0 = wide open, 1 = shut), the right one if it is not like the left one, and how far the lower ones come up. */
  lids: number;
  right?: number;
  low?: number;
  /** Size of the pupils, 1 = as usual. */
  pupil?: number;
  /** Where to look: a place in the space of the model, or angles from the direction of the head. */
  place?: THREE.Vector3;
  yaw?: number;
  pitch?: number;
}

/** Lids that blink and pupils that never rest for long. The bones `lid_l`, `lid_r`, `low_l`, `low_r` turn around the eyeballs. */
export class Eyes {
  private blink = 1 + Math.random() * 2;
  private shut = 0;
  private dart = 0;
  private readonly wander = new THREE.Vector2();
  private readonly at = new THREE.Vector2();
  private readonly pupil: number;
  private readonly inverse = new THREE.Matrix4();
  private readonly target = v3();
  /** Place of the head at rest. */
  private readonly head = v3();

  /** Turns of the upper lid when it is open and when it is shut; of the lower one likewise. */
  constructor(
    private readonly rig: Rig,
    private readonly upper: readonly [open: number, shut: number],
    private readonly lower: readonly [open: number, shut: number],
  ) {
    this.pupil = rig.eyes?.uniforms.uPupil.value ?? 0;
    this.head.setFromMatrixPosition(rig.frame('head', this.inverse));
  }

  update(dt: number, look: Look): void {
    const { rig, wander, at } = this;
    this.blink -= dt;
    if (this.blink < 0) {
      this.blink = Math.random() < 0.2 ? 0.25 : 1.6 + Math.random() * 3.6;
      this.shut = 1;
    }
    this.shut = Math.max(0, this.shut - dt * 6);
    this.dart -= dt;
    if (this.dart < 0) {
      this.dart = 0.5 + Math.random() * 1.9;
      wander.set((Math.random() - 0.5) * 0.24, (Math.random() - 0.5) * 0.14);
    }
    const blinks = Math.sin(Math.min(1, this.shut) * Math.PI);
    for (const side of ['l', 'r'] as const) {
      const closed = Math.max(side === 'r' ? (look.right ?? look.lids) : look.lids, blinks);
      const low = Math.max(look.low ?? 0, 0.75 * closed ** 3);
      rig.turn(`lid_${side}`, lerp(this.upper[0], this.upper[1], closed));
      rig.turn(`low_${side}`, lerp(this.lower[0], this.lower[1], low));
    }
    if (!rig.eyes) return;
    const { uGaze, uPupil, uEyes } = rig.eyes.uniforms;
    uPupil.value = damp(uPupil.value, this.pupil * (look.pupil ?? 1), 9, dt);
    const [left, right] = uGaze.value as [THREE.Vector3, THREE.Vector3];
    if (look.place) {
      // Into the space of the head, where the eyeballs are as they were at rest.
      this.target.copy(look.place).applyMatrix4(rig.frame('head', this.inverse).invert()).add(this.head);
      (uEyes.value as THREE.Vector3[]).forEach((eye, i) => {
        const gaze = i === 0 ? left : right;
        gaze.lerp(limited(gazing.subVectors(this.target, eye)), 1 - Math.exp(-dt * 16)).normalize();
      });
      return;
    }
    at.lerp(wander, 1 - Math.exp(-dt * 24));
    const yaw = (look.yaw ?? 0) + at.x;
    const pitch = (look.pitch ?? 0) + at.y;
    gazing.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    left.lerp(gazing, 1 - Math.exp(-dt * 18)).normalize();
    right.lerp(gazing, 1 - Math.exp(-dt * 18)).normalize();
  }
}

/** Nobody can turn the eyes to the back of his head. */
function limited(way: THREE.Vector3): THREE.Vector3 {
  way.normalize();
  const flat = Math.hypot(way.x, way.y);
  const most = 0.56;
  if (way.z > 0 && flat <= most) return way;
  const k = most / Math.max(flat, 1e-4);
  return way.set(way.x * k, way.y * k, Math.sqrt(1 - most * most));
}

// ------------------------------------------------------------------------------------------------------- stars

let star: THREE.BufferGeometry | null = null;

/** A star like a little cushion. */
function starShape(): THREE.BufferGeometry {
  if (star) return star;
  const at: number[] = [0, 0, 0.09, 0, 0, -0.09];
  const index: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const r = i % 2 ? 0.1 : 0.2;
    at.push(Math.sin(a) * r, Math.cos(a) * r, 0);
    const b = 2 + ((i + 1) % 10);
    index.push(0, b, 2 + i, 1, 2 + i, b);
  }
  star = new THREE.BufferGeometry();
  star.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  star.setAttribute('color', new THREE.Float32BufferAttribute(at.flatMap((_, i) => (i % 3 ? [] : i < 6 ? [1, 0.86, 0.35] : [1, 0.6, 0.12])), 3));
  star.setIndex(index);
  star = star.toNonIndexed();
  star.computeVertexNormals();
  star.userData.shared = true;
  return star;
}

/** Little stars circle around whoever is dizzy. */
export class Stars {
  readonly group = new THREE.Group();
  private power = 0;

  constructor(
    private readonly wide: number,
    count = 5,
    size = 1,
  ) {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(starShape(), foeMaterial('star'));
      mesh.userData.size = size * (0.8 + 0.4 * ((i * 0.618) % 1));
      this.group.add(mesh);
    }
    this.group.visible = false;
  }

  /** `at`: the middle of the circle, in the space of the model. */
  update(dt: number, time: number, on: boolean, at: THREE.Vector3): void {
    this.power = damp(this.power, on ? 1 : 0, on ? 7 : 5, dt);
    this.group.visible = this.power > 0.02;
    if (!this.group.visible) return;
    this.group.position.copy(at);
    this.group.children.forEach((mesh, i) => {
      const a = time * 4.4 + (i / this.group.children.length) * TAU;
      mesh.position.set(Math.cos(a) * this.wide, Math.sin(a * 2 + i) * 0.07 * this.wide, Math.sin(a) * this.wide);
      mesh.rotation.set(0, -a, time * 3 + i);
      mesh.scale.setScalar((mesh.userData.size as number) * this.power);
    });
  }
}
