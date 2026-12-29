import * as THREE from 'three';

import type { FurLook } from '../../game/looks';
import { POST_FURS, type PostLook } from '../../round/looks';
import { gearMaterial } from '../gear';
import { type Build, BUILDS } from './squirrel-builds';
import { Clothes, gearOf } from './squirrel-clothes';
import { CASTER, kindOf, makeSkin, partOf, Silhouette, type Skin } from './squirrel-coat';
import { earMaterial, eyeMaterial, type Eyes, Mouth } from './squirrel-face';
import { type Coat, coatMaterial, GEAR, layered, tuneLight } from './squirrel-fur';
import { type JointName, looking, Rig, SIDES, smooth, Spring, TAIL_PIECES } from './squirrel-rig';
import { Patagium } from './squirrel-sail';
import * as ways from './squirrel-stances';
import { ease, type Gesture, GESTURES, type Motion, Stance } from './squirrel-stances';
import { Umbrella } from './squirrel-umbrella';

/**
 * The postwoman of world 2 and her colleagues. Model space: +Z is forward, +Y up, the origin lies on the ground between
 * her feet. Nothing here is recorded: every picture is worked out from what she does and how fast.
 */

export type SquirrelMode = 'stand' | 'run' | 'air' | 'glide' | 'climb' | 'ride' | 'caught';

export interface SquirrelPose {
  mode: SquirrelMode;
  /** Share of her ordinary running speed, 0 to 1.7. */
  speed: number;
  /** Vertical speed as a share of a jump, about -2 to 1. */
  rise: number;
  /** -1 to 1, positive = towards the player's right. */
  steer: number;
  /** On a trunk: moving around it and up, -1 to 1. */
  climbX: number;
  climbY: number;
  /** 1 right after landing, falling to 0. */
  land: number;
  /** 1 right after throwing a cone, falling to 0. */
  toss: number;
  /** 0 to 1: fast as the wind. */
  express: number;
  joy: number;
  hurt: number;
  /** 0 to 1: crouches and holds her breath. */
  hide: number;
  /** 0 to 1: stands in front of the answers of a task, small movements. */
  calm: number;
  /** Where she looks, in model space. */
  gaze?: THREE.Vector3;
}

export const STANDING: SquirrelPose = { mode: 'stand', speed: 0, rise: 0, steer: 0, climbX: 0, climbY: 0, land: 0, toss: 0, express: 0, joy: 0, hurt: 0, hide: 0, calm: 0 };

export type ColleagueId = 'vlocka' | 'assapan' | 'vakoveverka' | 'poletucha' | 'zrzka';

export interface SquirrelOptions {
  look: PostLook;
  who?: ColleagueId;
  /** Layers of fur. */
  shells?: number;
  /** Hairs for each unit. */
  density?: number;
}

/** The longest hair, at the edges of her tail. */
const HAIR = 0.115;
/** Layers of the brows. */
const TUFT = 9;
/** Both eyes look a little towards the nose: at the one in front of her, with the white on the outer sides. */
const INWARDS = 0.1;
/** Speed of a jump and of a run in units per second. */
const JUMP = 15.6;

const WAYS = ['stand', 'walk', 'run', 'air', 'glide', 'climb', 'ride', 'caught'] as const;
type Way = (typeof WAYS)[number];
/** How quickly she changes into each of them. */
const HASTE: Record<Way, number> = { stand: 10, walk: 12, run: 17, air: 19, glide: 13, climb: 18, ride: 11, caught: 14 };

const skins = new WeakMap<THREE.Object3D, Map<string, Skin>>();
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const between = (a: number, b: number): number => a + Math.random() * (b - a);
const near = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const wanted = new THREE.Vector3();
const eye = new THREE.Vector3();
const seenFrom = new THREE.Vector3();
const euler = new THREE.Euler();
/** Turns are applied in this order: forward, then to the side, then the lean of the whole body. */
const turnOf = (v: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion => out.setFromEuler(euler.set(v.x, v.y, v.z, 'ZYX'));

/** How much of the turn every piece of the tail takes part in: less at its root. */
const ROLL = [0.5, 0.76, 0.93, 1, 1, 1] as const;

/** Direction and upper side of a piece of the tail that rises by `a` and swings to her left by `b`. */
function lying(a: number, b: number, along: THREE.Vector3, up: THREE.Vector3): void {
  along.set(Math.sin(b) * Math.cos(a), Math.sin(a), -Math.cos(b) * Math.cos(a));
  up.set(-Math.sin(b) * Math.sin(a), Math.cos(a), Math.cos(b) * Math.sin(a));
}

/**
 * The turn around `axis` that shows the flat side `up` to somebody, the one nearest to `now`: both sides are alike. Leaves in
 * `to` only what points away from the axis.
 */
function broadside(axis: THREE.Vector3, up: THREE.Vector3, to: THREE.Vector3, now: number): number {
  to.addScaledVector(axis, -to.dot(axis));
  const angle = Math.atan2(across.crossVectors(up, to).dot(axis), up.dot(to));
  const near = angle + Math.PI * Math.round((now - angle) / Math.PI);
  return Math.abs(near) > 1.9 ? near - Math.PI * Math.sign(near) : near;
}
const across = new THREE.Vector3();

export class Squirrel {
  readonly root = new THREE.Group();
  /** From where she is seen, in world space; kept by itself while she is drawn. */
  readonly viewer = new THREE.Vector3(0, 4, -9);
  /** Turns and squashes as a whole. */
  private readonly body = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly rig: Rig;
  private readonly coat: Coat;
  private readonly plain: Coat;
  private readonly tuft: Coat;
  private readonly layers: THREE.BufferGeometry[] = [];
  private readonly own: THREE.Material[] = [];
  private readonly eyes: Eyes;
  private readonly mouth = new Mouth();
  private readonly sail: Patagium | null;
  private readonly silhouette: Silhouette;
  private readonly clothes: Clothes;
  private readonly umbrella: Umbrella | null;
  private readonly build: Build;
  private readonly parts = new Map<string, THREE.Object3D>();

  /** Bends the tips of her hair, in world space. */
  private readonly wind = new THREE.Vector3();
  private readonly motion: Motion = { time: Math.random() * 9, stride: 0, grip: 0, speed: 0, rise: 0, steer: 0, climbX: 0, climbY: 0, express: 0, calm: 0, brake: 0 };
  private readonly stance = new Stance();
  private readonly other = new Stance();
  private readonly shares: Record<Way, number> = { stand: 1, walk: 0, run: 0, air: 0, glide: 0, climb: 0, ride: 0, caught: 0 };
  private readonly tail = Array.from({ length: TAIL_PIECES }, () => ({ up: new Spring(), side: new Spring() }));
  /** How far the tail as a whole is turned to show its broad side. */
  private readonly broad = new Spring();
  private readonly ears = [0, 1].map(() => ({ back: new Spring(), apart: new Spring() }));
  private readonly surge = new Spring();
  private readonly bounce = new Spring();
  private readonly lean = new Spring();
  private readonly yaw = new Spring();
  private readonly nod = new Spring();
  private readonly spread = new Spring();
  private lastRise = 0;
  private lastSpeed = 0;
  private lastYaw: number | null = null;
  private settled = false;

  private blink = 1.5;
  private closed = 0;
  private glance = 0.6;
  private readonly glanceAt = new THREE.Vector2();
  private twitch = 1.8;
  private pause = 3;
  private gesture: { what: Gesture; t: number; long: number } | null = null;
  private cheering = -1;
  private open = 0;
  /** She stands with one paw on her umbrella. */
  private leans = false;
  /** Seconds until her mouth closes to a smile, or opens again. */
  private mood = 6;
  private smiling = false;
  private readonly gazing = new THREE.Vector3(0, 0, 1);

  constructor(
    model: THREE.Object3D,
    options: SquirrelOptions,
  ) {
    const who = options.who ?? 'vlocka';
    const fur = POST_FURS[options.look.fur] as FurLook;
    const shells = options.shells ?? 30;
    const density = options.density ?? 230;
    this.build = BUILDS[who];
    this.body.scale.setScalar(this.build.size);
    this.rig = new Rig((name) => (model.getObjectByName(`${who}_${name}`) as THREE.Object3D).position);
    this.root.name = who;
    this.root.add(this.body);
    this.body.add(this.head);

    let known = skins.get(model);
    if (!known) skins.set(model, (known = new Map()));
    let skin = known.get(who);
    if (!skin) known.set(who, (skin = makeSkin(model, who, this.rig)));
    const { hair, sleek } = this.build;
    this.coat = coatMaterial({ look: fur, shells, length: HAIR * hair, density, sleek, rig: this.rig, feather: this.build.feather });
    this.plain = coatMaterial({ look: fur, shells: 1, length: 0, density, sleek: 0.35 });
    this.tuft = coatMaterial({ look: fur, shells: TUFT, length: HAIR, density, sleek: 0.35 });
    this.eyes = eyeMaterial(fur);
    const ear = earMaterial(fur);
    this.own.push(this.coat.material, this.plain.material, this.tuft.material, this.eyes.material, ear);
    this.clothes = new Clothes(model, who, options.look, this.build, this.rig, skin);
    this.body.add(this.clothes.group);
    if (this.clothes.hat) this.head.add(this.clothes.hat);
    const layers = layered(skin.geometry, shells);
    layers.setAttribute('comb', this.clothes.press(skin));
    this.layers.push(layers);
    const fell = this.still(new THREE.Mesh(layers, this.coat.material));
    fell.onBeforeRender = (_renderer, _scene, camera) => this.viewer.setFromMatrixPosition(camera.matrixWorld);
    this.body.add(fell);
    this.sail = this.build.umbrella ? null : new Patagium(fur, shells, HAIR, density);
    this.umbrella = this.build.umbrella ? new Umbrella(model) : null;
    if (this.umbrella) this.body.add(this.umbrella.group);
    this.silhouette = new Silhouette(skin);
    this.body.add(this.silhouette.mesh);
    for (const thing of [this.clothes.hat, this.umbrella?.group, this.sail?.mesh]) {
      thing?.traverse((node) => {
        if (node instanceof THREE.Mesh) node.name = CASTER;
      });
    }
    if (this.sail) {
      this.body.add(this.sail.mesh);
      this.own.push(this.sail.coat.material);
      this.layers.push(this.sail.mesh.geometry);
    }
    for (const coat of [this.coat, this.tuft, this.sail?.coat]) if (coat) coat.uniforms.uBend.value = this.wind;
    this.assemble(model, who, ear);
    const lips = (model.getObjectByName(`${who}_mouth_open`) as THREE.Object3D).position;
    this.coat.uniforms.uLips.value.set(lips.y, 0, 0, lips.z - 0.14);
  }

  /** Everything on the head, and the paws. */
  private assemble(model: THREE.Object3D, who: string, ear: THREE.Material): void {
    const middle = this.rig.joints.head.home;
    for (const source of model.children) {
      if (!source.name.startsWith(`${who}_`)) continue;
      const name = partOf(source.name, who);
      if (name === 'strap' || name === 'harness' || name === 'mouth_ajar') continue;
      const node = new THREE.Group();
      node.name = name;
      const from = name.startsWith('eye_') ? (model.getObjectByName('post_eye') as THREE.Object3D) : source;
      from.traverse((mesh) => {
        if (mesh instanceof THREE.Mesh) this.dressPart(node, name, mesh, ear);
      });
      if (name === 'mouth_open') this.openable(node, model.getObjectByName(`${who}_mouth_ajar`) as THREE.Object3D);
      if (name.startsWith('eye_')) node.rotation.y = name.endsWith('l') ? -INWARDS : INWARDS;
      if (node.children.length === 0) continue;
      node.position.copy(source.position).sub(middle);
      node.scale.copy(source.scale);
      this.parts.set(name, node);
      this.head.add(node);
    }
    for (const side of SIDES) {
      for (const name of ['hand', 'palm', 'foot']) {
        const node = gearOf(model, `post_${name}_${side}`);
        this.parts.set(`${name}_${side}`, node);
        this.body.add(node);
      }
    }
  }

  private dressPart(node: THREE.Group, name: string, mesh: THREE.Mesh, ear: THREE.Material): void {
    const kind = kindOf(mesh);
    const geometry = mesh.geometry as THREE.BufferGeometry;
    if (kind === 'fur') {
      const brow = name.startsWith('brow_');
      if (!brow && !/^(lid|under)_/.test(name)) return;
      node.add(this.still(new THREE.Mesh(this.apart(geometry, brow ? TUFT : 1, name.endsWith('l') ? 1 : -1), brow ? this.tuft.material : this.plain.material)));
      return;
    }
    node.add(this.still(new THREE.Mesh(geometry, kind === 'ear' ? ear : kind === 'eye' ? this.eyes.material : gearMaterial(kind, GEAR))));
  }

  /** The pieces of the mouth get shapes of their own, which change while it opens. */
  private openable(node: THREE.Object3D, ajar: THREE.Object3D): void {
    const pieces: THREE.BufferGeometry[] = [];
    ajar.traverse((piece) => {
      if (piece instanceof THREE.Mesh) pieces.push(piece.geometry as THREE.BufferGeometry);
    });
    node.children.forEach((piece, i) => {
      const mesh = piece as THREE.Mesh;
      mesh.geometry = this.mouth.piece(pieces[i] as THREE.BufferGeometry, mesh.geometry);
      this.layers.push(mesh.geometry);
    });
  }

  private still(mesh: THREE.Mesh): THREE.Mesh {
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Lids and brows move by themselves. The hair of the brows lies outwards. */
  private apart(geometry: THREE.BufferGeometry, layerCount: number, side: number): THREE.BufferGeometry {
    const layers = layered(geometry, layerCount);
    const combs = Array.from({ length: geometry.getAttribute('position').count }, () => [side, 0.5, -0.3, 1]).flat();
    layers.setAttribute('comb', new THREE.Float32BufferAttribute(combs, 4));
    this.layers.push(layers);
    return layers;
  }

  private part(name: string): THREE.Object3D {
    return this.parts.get(name) as THREE.Object3D;
  }

  /** Fewer layers of fur take less time to draw. */
  setShells(count: number): void {
    this.coat.uniforms.uShells.value = count;
    (this.layers[0] as THREE.InstancedBufferGeometry).instanceCount = count;
    this.sail?.setShells(count);
  }

  /** A little thing that she does while she stands: washes, salutes and so on. */
  play(what: Gesture): void {
    const [, long] = GESTURES.find(([name]) => name === what) as (typeof GESTURES)[number];
    this.gesture = { what, t: 0, long };
  }

  update(dt: number, pose: SquirrelPose): void {
    const step = Math.min(dt, 0.05);
    tuneLight();
    this.sense(step, pose);
    this.mingle(step, pose);
    this.balance(step, pose);
    this.act(step, pose);
    this.look(step, pose);
    this.settle(step);
    this.silhouette.update(this.rig);
    this.clothes.update(step, this.stance, this.motion, !this.settled);
    this.express(step, pose);
    this.umbrella?.update(step, this.rig, this.part('hand_r'), this.part('hand_l'), this.leans, pose.mode === 'glide', !this.settled);
    const open = clamp(this.spread.to(this.stance.more.x, 210, 21, step), 0, 1.1);
    this.sail?.update(this.rig, open, 0.09 + 0.06 * this.motion.brake + 0.05 * clamp(this.motion.rise, 0, 1), this.motion.time);
    this.blow();
    this.settled = true;
  }

  /** Follows the pose smoothly and notices what has suddenly changed: that is what makes tail, ears and back swing. */
  private sense(dt: number, pose: SquirrelPose): void {
    const m = this.motion;
    m.time += dt;
    const first = !this.settled;
    const soft = (rate: number): number => (first ? 1 : near(rate, dt));
    const pace = pose.speed / this.build.size;
    m.speed = lerp(m.speed, pace, soft(18));
    m.rise = lerp(m.rise, pose.rise, soft(24));
    m.steer = lerp(m.steer, pose.steer, soft(9));
    m.climbX = lerp(m.climbX, pose.climbX, soft(16));
    m.climbY = lerp(m.climbY, pose.climbY, soft(16));
    m.express = lerp(m.express, pose.express, soft(8));
    m.calm = lerp(m.calm, pose.calm, soft(5));
    const jolt = clamp((pose.rise - this.lastRise) / Math.max(dt, 1e-3), 0, 6) / 6;
    const flare = pose.mode === 'glide' ? Math.max(0.9 * ease(-0.2, -0.04, pose.rise) * ease(0.3, 0.12, pose.rise), jolt) : 0;
    m.brake = lerp(m.brake, first ? 0 : flare, near(flare > m.brake ? 16 : 6, dt));
    // Large animals take longer steps.
    m.stride = (m.stride + ways.strides(Math.max(0.01, pace)) * dt) % 1;
    m.grip = (m.grip + (ways.grips(m.climbX, m.climbY) / this.build.size) * dt) % 1;

    const leap = first ? 0 : clamp((pose.rise - this.lastRise) * JUMP, -30, 30);
    const push = first ? 0 : pose.speed - this.lastSpeed;
    this.lastRise = pose.rise;
    this.lastSpeed = pose.speed;
    this.root.getWorldDirection(v1);
    const heading = Math.atan2(v1.x, v1.z);
    const turned = this.lastYaw === null ? 0 : Math.atan2(Math.sin(heading - this.lastYaw), Math.cos(heading - this.lastYaw));
    this.lastYaw = heading;
    this.tail.forEach(({ up, side }, k) => {
      up.velocity -= leap * (0.12 + 0.06 * k);
      side.value = clamp(side.value + clamp(turned, -0.5, 0.5) * (0.25 + 0.12 * k), -1.6, 1.6);
    });
    for (const { back } of this.ears) back.velocity += leap * 0.35 + push * 3;
    this.surge.velocity -= push * 3.2;
  }

  /** Her fur streams against the movement, and up while she falls. */
  private blow(): void {
    const m = this.motion;
    const on = this.shares.climb + this.shares.caught;
    this.root.getWorldDirection(this.wind).multiplyScalar(-(0.62 * Math.min(m.speed, 1.3) + 0.45 * m.express) * (1 - on));
    this.wind.y -= 0.22 + 0.5 * clamp(m.rise, -1.4, 1) * (1 - on) + 0.4 * m.climbY * this.shares.climb;
  }

  // ------------------------------------------------------------------------------ the stance

  private way(pose: SquirrelPose): Way {
    if (pose.mode !== 'run') return pose.mode;
    const pace = pose.speed / this.build.size;
    return pace > 0.34 ? 'run' : pace > 0.04 ? 'walk' : 'stand';
  }

  /** What is seen is a mixture of the ways to move that fade in and out. */
  private mingle(dt: number, pose: SquirrelPose): void {
    const now = this.way(pose);
    this.leans = this.umbrella !== null && now === 'stand' && !this.gesture && this.cheering < 0 && Math.max(pose.toss, pose.hurt, pose.hide, pose.joy) < 0.05;
    const k = this.settled ? near(HASTE[now], dt) : 1;
    let sum = 0;
    for (const way of WAYS) {
      this.shares[way] += ((way === now ? 1 : 0) - this.shares[way]) * k;
      const share = this.shares[way];
      if (share < 0.004) continue;
      sum += share;
      if (way === 'glide' && this.umbrella) ways.dangle(this.other, this.motion);
      else ways[way](this.other, this.motion);
      if (way === 'stand' && this.leans) ways.lean(this.other, this.motion);
      else if (way === 'stand' && this.clothes.slung) ways.mind(this.other, this.motion);
      if (sum === share) this.stance.copy(this.other);
      else this.stance.lerp(this.other, share / sum);
    }
  }

  /** Leans into curves with the paws on the ground, goes down after a landing, and swings after a start or a stop. */
  private balance(dt: number, pose: SquirrelPose): void {
    const { stance: s, motion: m, shares } = this;
    const ground = shares.run + shares.walk;
    const roll = this.lean.to(m.steer * (0.3 * ground + 0.55 * shares.glide + 0.2 * shares.air), 90, 13, dt);
    this.body.rotation.set(0, 0, roll * (1 - ground));
    // The bark stays where it is, however large she is.
    this.body.position.set(0.42 * Math.sin(this.body.rotation.z), 0.42 * (1 - Math.cos(this.body.rotation.z)), 0.35 * (1 - this.build.size) * shares.climb);
    const low = roll * ground;
    s.hips.x -= Math.sin(low) * s.hips.y * 0.55;
    s.hipsTurn.z += low;
    s.chestTurn.z += low * 1.2;
    s.hipsTurn.y += 0.1 * m.steer * ground;
    s.chestTurn.y -= 0.24 * m.steer * (ground + 0.5 * shares.glide);
    for (const hand of s.hands) hand.x -= 0.09 * m.steer * shares.run;

    const surge = clamp(this.surge.to(0, 130, 13, dt), -0.5, 0.5);
    s.hipsTurn.x += surge * 0.35;
    s.chestTurn.x += surge * 0.8;
    s.hips.z += surge * 0.1;

    const land = pose.land * (1 - shares.glide);
    const soft = this.bounce.to(land, 420, 21, dt);
    s.hips.y -= clamp(0.1 * soft, -0.05, 0.12);
    s.chestTurn.x += 0.35 * soft * (1 - shares.run);
    s.headTurn.x += 0.16 * soft;
    for (const [i, hand] of s.hands.entries()) {
      hand.x += (i === 0 ? 0.08 : -0.08) * soft * (1 - shares.run);
      hand.y -= 0.16 * soft * (1 - shares.run) * (1 - shares.climb);
    }
    const flat = clamp(1 - 0.13 * soft + 0.05 * ease(0.5, 1, m.rise) * shares.air, 0.8, 1.1);
    this.body.scale.set(1 / Math.sqrt(flat), flat, 1 / Math.sqrt(flat)).multiplyScalar(this.build.size);
  }

  /** Throwing, joy, dizziness, hiding and the little things she does while she waits. */
  private act(dt: number, pose: SquirrelPose): void {
    const { stance: s, motion: m, shares } = this;
    const idle = shares.stand;
    this.dawdle(dt, pose);
    if (this.gesture) ways.fidget(s, m, this.gesture.what, this.gesture.t);

    if (this.cheering < 0 && pose.joy > 0.55 && idle > 0.6) this.cheering = 0;
    if (this.cheering >= 0) {
      this.cheering += dt / 0.86;
      if (this.cheering >= 1) this.cheering = -1;
      else {
        ways.cheer(this.other, m, this.cheering);
        s.lerp(this.other, idle * ease(0, 0.08, this.cheering));
        this.body.rotation.y = Math.PI * 2 * ease(0.16, 0.8, this.cheering) * idle;
      }
    }
    if (pose.hurt > 0.01) {
      ways.dizzy(this.other, m);
      s.lerp(this.other, ease(0, 0.35, pose.hurt) * (idle + 0.3 * shares.run));
      s.headTurn.z += 0.25 * pose.hurt * Math.sin(m.time * 9) * (1 - idle);
    }
    if (pose.hide > 0.01) {
      ways.crouch(this.other, m);
      s.lerp(this.other, pose.hide * (idle + 0.75 * shares.walk + 0.45 * shares.run));
    }
    if (pose.toss > 0.01) ways.hurl(s, 1 - pose.toss, ease(0, 0.35, pose.toss) * (1 - 0.5 * shares.climb));
  }

  private dawdle(dt: number, pose: SquirrelPose): void {
    const busy = this.shares.stand < 0.9 || pose.joy > 0.1 || pose.hurt > 0.05 || pose.hide > 0.05 || pose.toss > 0.05 || pose.land > 0.4;
    if (this.gesture) {
      this.gesture.t += (dt / this.gesture.long) * (busy ? 5 : 1);
      if (this.gesture.t >= 1) this.gesture = null;
      return;
    }
    this.pause = busy ? Math.max(this.pause, 1.6) : this.pause - dt * (1 - 0.8 * this.motion.calm);
    if (this.pause > 0) return;
    this.pause = between(3.5, 8);
    this.play((GESTURES[Math.floor(Math.random() * GESTURES.length)] as (typeof GESTURES)[number])[0]);
  }

  /** The eyes go first, the head follows. Without anything to look at she looks where she goes, or around. */
  private look(dt: number, pose: SquirrelPose): void {
    const { stance: s, motion: m, shares } = this;
    let yaw = -0.5 * m.steer * (1 - shares.climb);
    let pitch = 0;
    this.glance -= dt;
    if (this.glance < 0) {
      this.glance = between(0.9, 3.2);
      const wide = Math.random() < 0.3 ? 0 : 1;
      this.glanceAt.set(between(-0.75, 0.75) * wide, between(-0.22, 0.2) * wide);
    }
    const around = shares.stand * (1 - 0.7 * m.calm) * (1 - pose.hurt) * (this.cheering >= 0 ? 0 : 1);
    if (pose.gaze) {
      this.rig.joints.head.carry(this.rig.joints.head.home, v1);
      v2.copy(pose.gaze).divideScalar(this.build.size).sub(v1);
      yaw = clamp(Math.atan2(v2.x, v2.z), -1.5, 1.5);
      pitch = clamp(-Math.atan2(v2.y, Math.hypot(v2.x, v2.z)), -0.8, 0.8);
    } else {
      yaw += this.glanceAt.x * around;
      pitch += this.glanceAt.y * around;
    }
    const follow = pose.gaze ? 0.62 : 0.8;
    const headYaw = this.yaw.to(yaw * follow, 95, 15, dt);
    const headPitch = this.nod.to(pitch * follow, 95, 15, dt);
    s.headTurn.y += headYaw;
    s.headTurn.x += headPitch;
    s.headTurn.z -= headYaw * 0.12 * shares.stand;
    // What is left for the eyes, as seen from the head.
    v1.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    v1.applyQuaternion(turnOf(s.headTurn, q1).invert());
    if (pose.hurt > 0.15) v1.set(0.5 * Math.sin(m.time * 7), 0.4 * Math.cos(m.time * 7), 1);
    // Not too far: with much white she looks frightened.
    v1.x = clamp(v1.x, -0.22, 0.22);
    v1.y = clamp(v1.y, -0.28, 0.28);
    v1.z = Math.max(v1.z, 0.6);
    this.gazing.lerp(v1.normalize(), this.settled ? near(26, dt) : 1);
    this.eyes.uniforms.uGaze.value.copy(this.gazing).normalize();
  }

  // -------------------------------------------------------------------------------- the body

  /** Brings the skin and everything on it into the stance. */
  private settle(dt: number): void {
    const { rig, stance: s } = this;
    const { joints } = rig;
    rig.trunk(s.hips, turnOf(s.hipsTurn, q1), turnOf(s.chestTurn, q2), turnOf(s.headTurn, q3), s.ears.z);
    SIDES.forEach((side, i) => {
      const arm = rig.arms[side];
      rig.bend(arm, joints.chest.carry(arm.first.home, v1), s.hands[i] as THREE.Vector3, s.elbows[i] as THREE.Vector3);
      const leg = rig.legs[side];
      rig.bend(leg, joints.hips.carry(leg.first.home, v1), s.feet[i] as THREE.Vector3, s.knees[i] as THREE.Vector3);
      const flat = (this.shares.glide > 0.5 && !this.umbrella) || this.shares.climb > 0.5 || this.cheering >= 0;
      this.part(`hand_${side}`).visible = !flat;
      this.part(`palm_${side}`).visible = flat;
      for (const [name, limb, forward, down] of [['hand', arm, s.fingers, s.palms], ['palm', arm, s.fingers, s.palms], ['foot', leg, s.toes, s.soles]] as const) {
        const node = this.part(`${name}_${side}`);
        rig.end(limb, node.position);
        looking(forward[i] as THREE.Vector3, v2.copy(down[i] as THREE.Vector3).negate(), node.quaternion);
      }
    });
    this.swingEars(dt);
    this.swingTail(dt);
    rig.upload();
    this.head.position.copy(joints.head.at);
    this.head.quaternion.copy(joints.head.turn);
    for (const side of SIDES) {
      const ear = joints[`ear_${side}` as JointName];
      this.part(`ear_${side}`).quaternion.copy(joints.head.turn).invert().multiply(ear.turn);
    }
  }

  private swingEars(dt: number): void {
    const { joints } = this.rig;
    this.twitch -= dt;
    if (this.twitch < 0) {
      this.twitch = between(1.2, 4.5);
      const { back, apart } = this.ears[Math.random() < 0.5 ? 0 : 1] as (typeof this.ears)[number];
      back.velocity += 7;
      apart.velocity -= 5;
    }
    SIDES.forEach((side, i) => {
      const { back, apart } = this.ears[i] as (typeof this.ears)[number];
      if (!this.settled) [back.value, apart.value] = [this.stance.ears.x, this.stance.ears.y];
      const a = clamp(back.to(this.stance.ears.x, 230, 15, dt), -0.6, 1.4) * this.build.ears;
      const b = clamp(apart.to(this.stance.ears.y, 230, 15, dt), -0.4, 0.6) + this.clothes.ears.x;
      const ear = joints[`ear_${side}` as JointName];
      joints.head.carry(ear.home, ear.at);
      ear.turn.copy(joints.head.turn).multiply(q1.setFromEuler(euler.set(-a - this.clothes.ears.y, 0, i === 0 ? -b : b, 'XYZ')));
    });
  }

  /** Every piece follows the one before a little later. */
  private swingTail(dt: number): void {
    const { rig, stance: s } = this;
    rig.joints.hips.carry(rig.joints.tail_1.home, v1);
    const viewer = this.body.worldToLocal(seenFrom.copy(this.viewer));
    // As in every drawing of her the broad side of the tail is turned to the one who looks. It turns as a whole: pieces that
    // look for the best angle one by one would crumple it.
    const shown = (1 - 0.6 * this.shares.glide - 0.3 * this.shares.air) * this.present(viewer, dt);
    // In the air and on a trunk all of them carry it the same way.
    const calm = 1 - Math.max(this.shares.glide, this.shares.climb, 0.6 * this.shares.air, 0.62 * this.shares.run);
    this.tail.forEach(({ up, side }, k) => {
      const want = wanted.copy(s.tail[k] as THREE.Vector3);
      const own = this.build.tail;
      want.x += THREE.MathUtils.degToRad(own.up + own.bend * k + own.curl * k * k) * calm;
      want.y -= own.out * calm * (this.shares.stand + 0.75 * this.shares.walk);
      if (!this.settled) [up.value, side.value] = [want.x, want.y];
      const stiff = 330 - 42 * k;
      const damping = 25 - 2.4 * k;
      const a = clamp(up.to(want.x, stiff, damping, dt), -1.9, 2.6);
      const b = side.to(want.y, stiff * 0.8, damping, dt);
      const joint = rig.tail(k + 1);
      lying(a, b, v2, v3);
      joint.at.copy(v1);
      v1.addScaledVector(v2, rig.pieceLength);
      looking(v2.negate(), v3.applyAxisAngle(v2, lerp(want.z, this.broad.value * (ROLL[k] as number), shown)), joint.turn);
    });
  }

  /** Turns the tail towards somebody. Returns how much that means: nothing for one who looks along it. */
  private present(viewer: THREE.Vector3, dt: number): number {
    const { up, side } = this.tail[3] as (typeof this.tail)[number];
    lying(up.value, side.value, v2, v3);
    eye.subVectors(viewer, this.rig.tail(4).at).normalize();
    const angle = broadside(v2.negate(), v3, eye, this.broad.value);
    const clear = smooth(0.12, 0.45, eye.length());
    if (!this.settled) this.broad.value = angle;
    this.broad.to(lerp(this.broad.value, angle, clear), 60, 15, dt);
    return clear;
  }

  // -------------------------------------------------------------------------------- the face

  private express(dt: number, pose: SquirrelPose): void {
    const { stance: s } = this;
    this.blink -= dt;
    if (this.blink < 0) {
      this.blink = Math.random() < 0.18 ? 0.22 : between(1.5, 4.6);
      this.closed = 1;
    }
    this.closed = Math.max(0, this.closed - dt * 6.2);
    const blinking = Math.sin(Math.min(1, this.closed) * Math.PI);
    const shut = clamp(Math.max(s.face.x, blinking), -0.15, 1);
    const smile = clamp(0.35 * s.face.y + 0.45 * pose.joy, 0, 1) * (1 - shut);
    for (const side of SIDES) {
      const lid = this.part(`lid_${side}`);
      // Open, only the line with the lashes shows, lower at the outer corner: that looks friendly.
      lid.rotation.set(lerp(-1.12 + this.build.lids, 0.16, shut), 0, (side === 'l' ? -0.24 : 0.24) * (1 - shut));
      this.part(`under_${side}`).rotation.x = lerp(1.16, 0.5, shut) - 0.2 * smile;
      const brow = this.part(`brow_${side}`);
      brow.position.y = 0.016 * s.face.z - 0.02 * Math.max(0, shut);
      brow.rotation.z = (side === 'l' ? -0.06 : 0.06) * Math.min(0, s.face.z);
    }
    this.mood -= dt;
    if (this.mood < 0) {
      this.smiling = !this.smiling;
      this.mood = this.smiling ? between(1.5, 3.5) : between(4, 9);
    }
    const quiet = this.smiling ? 0.75 * this.shares.stand * (1 - pose.joy) : 0;
    this.open = lerp(this.open, clamp(s.face.y + 0.5 * pose.joy - quiet, 0, 1.15), near(14, dt));
    const laughs = this.open > 0.3;
    this.part('mouth_open').visible = laughs;
    this.part('mouth_smile').visible = !laughs;
    this.part('teeth').scale.y = laughs ? 1 : 0.7;
    this.mouth.open(clamp((this.open - 0.3) / 0.6, 0, 1.15));
    const lips = this.coat.uniforms.uLips.value;
    [lips.y, lips.z] = laughs ? this.mouth.size.toArray() : [0, 0];
    this.eyes.uniforms.uSize.value.y = 0.605 + 0.03 * Math.sin(this.motion.time * 0.8) + 0.05 * pose.joy + 0.05 * pose.hide - 0.08 * pose.hurt - 0.03 * pose.express;
  }

  /** World position of a front paw (0 = left, 1 = right), for trails and throws. */
  paw(index: 0 | 1, out: THREE.Vector3): THREE.Vector3 {
    return this.part(index === 0 ? 'hand_l' : 'hand_r').getWorldPosition(out);
  }

  tailTip(out: THREE.Vector3): THREE.Vector3 {
    const last = this.rig.tail(TAIL_PIECES);
    v1.copy(last.home).addScaledVector(last.axis, this.rig.pieceLength);
    return this.body.localToWorld(last.carry(v1, out));
  }

  /** Frees what was made for her; the models stay. */
  dispose(): void {
    this.root.removeFromParent();
    this.clothes.dispose();
    this.silhouette.dispose();
    for (const layers of this.layers) layers.dispose();
    for (const material of this.own) material.dispose();
  }
}
