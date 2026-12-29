import * as THREE from 'three';

import type { Assets } from '../assets';
import { G } from '../globals';
import { clamp, type Coat, damp, Eyes, type FoeBody, type FoePose, halve, lerp, Limb, mixStep, newTread, Pull, Rig, smoothstep, Soft, Spring, stand, Stars, type Step, TAU, tread, v3, wrap } from './foes-kit';
import type { EyeLook } from './foes-looks';

/**
 * What Nimrod and Pytlík have in common: legs that walk without sliding, hands that go to places or close around a pole, a face with
 * brows, lids, moustache and mouth. What they do with it is in nimrod.ts and pytlik.ts. All places are those of the model at rest.
 */

const BODY = [
  'down', 'fore', 'side', 'lean', 'curl', 'tilt', 'turn', 'twist', 'neckX', 'neckZ', 'headX', 'headY', 'headZ',
  'browL', 'browR', 'angry', 'lids', 'wink', 'low', 'jaw', 'open', 'wide', 'grin', 'tash', 'curlL', 'curlR', 'hatX', 'hatY', 'hatZ', 'hatUp', 'hatFore', 'hatSide', 'bounce',
] as const;
export type BodyWish = Record<(typeof BODY)[number], number>;

/** What a hand does. */
export interface HandWish {
  /** Place of the wrist, on the bone `on`: it goes along with it. */
  readonly at: THREE.Vector3;
  on: string;
  /** Where the elbow points. */
  readonly bend: THREE.Vector3;
  /** Where fingers and palm point; `set` = how much that counts, 0 = the hand hangs from the forearm. */
  readonly fingers: THREE.Vector3;
  readonly palm: THREE.Vector3;
  set: number;
  /** 0 = open, 1 = a fist. */
  fist: number;
  /** 1 = it holds the pole, so far above its middle. */
  hold: number;
  along: number;
  /** How quickly it goes there, if not like the other one. */
  rate: number;
}

export interface PoleWish {
  readonly at: THREE.Vector3;
  on: string;
  /** Turns: forwards, around itself, to his right. */
  tilt: number;
  roll: number;
  lean: number;
}

/** What a foot does beside walking: away from its place, heel up, turned out. */
export interface FootWish {
  readonly move: THREE.Vector3;
  heel: number;
  yaw: number;
}

export interface ManLook {
  name: string;
  height: number;
  eyes: EyeLook;
  walk: Step;
  run: Step;
  /** Up to the first speed he walks, from the second on he runs. */
  speeds: readonly [number, number];
  /** Upper lid open and shut, lower lid open and shut. */
  lids: readonly [readonly [number, number], readonly [number, number]];
  /** Middle of the fist from the wrist, for his left hand. */
  palm: readonly [number, number, number];
  /** How far the ball of the foot is in front of the ankle. */
  ball: number;
  /** Radius of the circle of stars and its height over the head. */
  stars: readonly [number, number];
  /** Something fluffy on his clothes. */
  coat?: Coat;
}

const SIDES = [1, -1] as const;
const nameOf = (side: number): 'l' | 'r' => (side > 0 ? 'l' : 'r');
const X = v3(1, 0, 0);
const DOWN = v3(0, -1, 0);
/** Units per second at the end of a jump. */
export const FALLS = 5;

interface Hand {
  limb: Limb;
  wish: HandWish;
  /** As it is now, in the space of the model. */
  at: THREE.Vector3;
  bend: THREE.Vector3;
  turn: THREE.Quaternion;
  set: number;
  fist: number;
  hold: number;
  along: number;
}

export abstract class Man implements FoeBody {
  readonly root: THREE.Group;
  protected readonly rig: Rig;
  protected readonly body = new Soft(BODY);
  protected readonly pull = new Pull();
  protected readonly hands: readonly [HandWish, HandWish];
  protected readonly feet: readonly [FootWish, FootWish];
  protected readonly pole: PoleWish = { at: v3(), on: 'chest', tilt: 0, roll: 0, lean: 0 };
  /** Everything he does begins at another moment than what the others do. */
  protected readonly clock = Math.random() * 9;
  /** How quickly he goes into his next pose. */
  protected rate = 9;
  protected handRate = 11;
  protected dizzy = false;
  /** How high he wants to be in the air, feet and all, and how high he is: whatever he does next, he has to come down first. */
  protected hop = 0;
  private aloft = 0;
  protected phase = Math.random();
  /** 0 = walks, 1 = runs; 0 = stands, 1 = goes. */
  protected run = 0;
  protected going = 0;
  /** Middle of the head at rest and now. */
  protected readonly head = v3();
  protected fall = 0;
  private readonly arms: readonly [Hand, Hand];
  private readonly legs: readonly { limb: Limb; ball: THREE.Vector3; up: THREE.Vector3; now: { move: THREE.Vector3; heel: number; yaw: number } }[];
  private readonly eyes: Eyes;
  private readonly stars: Stars;
  private readonly step: Step;
  private readonly foot = newTread();
  private readonly poleAt = v3();
  private readonly poleTurn = new THREE.Quaternion();
  private readonly restAt = new Map<string, THREE.Vector3>();
  private readonly m = new THREE.Matrix4();
  private readonly n = new THREE.Matrix4();
  private readonly p = v3();
  private readonly o = v3();
  private readonly d = v3();
  private readonly q = new THREE.Quaternion();
  private readonly r = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private stepping = 0;
  private height = 0;
  private fresh = true;

  protected constructor(
    assets: Assets,
    private readonly look: ManLook,
  ) {
    this.rig = new Rig(assets, 'hunters', look.name, { reach: look.height, height: look.height, eyes: look.eyes, coat: look.coat });
    const { rig } = this;
    this.root = rig.root;
    this.step = { ...look.walk };
    const hand = (side: number): Hand => {
      const n = nameOf(side);
      const wish: HandWish = { at: this.placeOf(`hand_${n}`).clone(), on: 'chest', bend: v3(side * 0.4, 0, -1), fingers: v3(0, -1, 0), palm: v3(-side, 0, 0), set: 0, fist: 0.25, hold: 0, along: 0, rate: 0 };
      return { limb: new Limb(rig, `arm_${n}`, `fore_${n}`, `hand_${n}`, v3(0, 0, -1)), wish, at: wish.at.clone(), bend: wish.bend.clone(), turn: new THREE.Quaternion(), set: 0, fist: 0.25, hold: 0, along: 0 };
    };
    this.arms = [hand(1), hand(-1)];
    this.hands = [this.arms[0].wish, this.arms[1].wish];
    this.feet = [{ move: v3(), heel: 0, yaw: 0 }, { move: v3(), heel: 0, yaw: 0 }];
    this.legs = SIDES.map((side) => {
      const n = nameOf(side);
      const ankle = this.placeOf(`foot_${n}`);
      const ball = v3(ankle.x, 0, ankle.z + look.ball);
      return { limb: new Limb(rig, `thigh_${n}`, `shin_${n}`, `foot_${n}`, v3(0, 0, 1)), ball, up: ankle.clone().sub(ball), now: { move: v3(), heel: 0, yaw: 0 } };
    });
    this.eyes = new Eyes(rig, look.lids[0], look.lids[1]);
    this.stars = new Stars(look.stars[0], 6);
    this.root.add(this.stars.group);
    this.head.copy(this.placeOf('head'));
    this.height = this.head.y;
  }

  /** The pose he wants to be in: `body`, `hands`, `feet` and `pole`. */
  protected abstract wish(pose: FoePose, w: BodyWish, t: number): void;
  /** Whatever hangs on him. */
  protected abstract loose(dt: number, pose: FoePose, t: number): void;

  /** Place of a bone at rest, in the space of the model. */
  protected placeOf(bone: string): THREE.Vector3 {
    let found = this.restAt.get(bone);
    if (!found) {
      found = v3();
      for (let node: THREE.Object3D | null = this.rig.node(bone); node instanceof THREE.Bone; node = node.parent) found.add(this.rig.rest(node.name.slice(this.look.name.length + 1)));
      this.restAt.set(bone, found);
    }
    return found;
  }

  /** How a bone has moved everything that was around it at rest. */
  protected moved(bone: string, out: THREE.Matrix4): THREE.Matrix4 {
    const { x, y, z } = this.placeOf(bone);
    return this.rig.frame(bone, out).multiply(this.n.makeTranslation(-x, -y, -z));
  }

  update(dt: number, pose: FoePose): void {
    const t = G.uTime.value + this.clock;
    this.pull.update(this.root, pose.speed, dt);
    this.advance(dt, pose.speed);
    const w = this.body.clear();
    for (const wish of this.feet) {
      wish.move.set(0, 0, 0);
      wish.heel = wish.yaw = 0;
    }
    for (const wish of this.hands) {
      wish.on = 'chest';
      wish.fist = 0.25;
      wish.hold = wish.set = wish.rate = 0;
    }
    this.pole.roll = this.pole.lean = 0;
    this.rate = 9;
    this.handRate = 11;
    this.dizzy = false;
    this.hop = 0;
    this.wish(pose, w, t);
    this.aloft = Math.max(this.hop, this.aloft - FALLS * dt);
    const now = this.fresh ? this.body.settle(1e3, 1) : this.body.settle(this.rate, dt);
    this.trunk(now, t);
    this.walk(dt);
    this.carry(dt);
    this.face(dt, now, pose);
    this.rig.frame('head', this.m);
    this.head.setFromMatrixPosition(this.m);
    this.fall = damp(this.fall, dt > 0 ? clamp((this.head.y - this.height) / dt, -5, 5) : 0, 20, dt);
    this.height = this.head.y;
    this.loose(dt, pose, t);
    this.p.set(0, this.look.stars[1], 0).applyMatrix4(this.m);
    this.stars.update(dt, t, this.dizzy, this.p);
    this.fresh = false;
  }

  private advance(dt: number, speed: number): void {
    const { look, step } = this;
    this.run = damp(this.run, smoothstep(speed, look.speeds[0], look.speeds[1]), 8, dt);
    mixStep(look.walk, look.run, this.run, step);
    step.stride *= clamp(0.45 + (0.55 * speed) / lerp(look.speeds[0], look.speeds[1], this.run), 0.45, 1.2);
    this.going = damp(this.going, speed > 0.15 ? 1 : 0, 10, dt);
    const { turn } = this.pull;
    this.phase = wrap(this.phase + (speed * dt) / step.stride + (speed > 0.15 ? 0 : Math.min(Math.abs(turn), 3) * dt * 0.42));
    this.stepping = Math.max(this.going, clamp(Math.abs(turn) * 0.5, 0, 1) * 0.6);
  }

  /** Hips, back, neck and head. */
  private trunk(w: BodyWish, t: number): void {
    const { rig } = this;
    const breath = Math.sin(t * 1.9);
    rig.shift('hips', w.side, -w.down + w.bounce + this.aloft, w.fore);
    rig.turn('hips', w.lean * 0.45, w.turn, w.tilt * 0.35);
    rig.turn('spine', w.lean * 0.3 + w.curl * 0.45, w.twist * 0.45, w.tilt * 0.35);
    rig.turn('chest', w.lean * 0.25 + w.curl * 0.55 + 0.012 * breath, w.twist * 0.55, w.tilt * 0.3);
    rig.turn('neck', w.neckX, w.headY * 0.25, w.neckZ);
    rig.turn('head', w.headX, w.headY * 0.75, w.headZ);
  }

  private walk(dt: number): void {
    const { rig, step, foot, p, q, e } = this;
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * this.rate * 1.3);
    this.legs.forEach(({ limb, ball, up, now }, i) => {
      const side = SIDES[i] as number;
      const n = nameOf(side);
      const wish = this.feet[i] as FootWish;
      now.move.lerp(wish.move, k);
      now.heel += (wish.heel - now.heel) * k;
      now.yaw += (wish.yaw - now.yaw) * k;
      tread(wrap(this.phase + (i ? 0.5 : 0)), step, foot);
      const heel = foot.heel * this.going + now.heel;
      q.setFromEuler(e.set(heel, now.yaw, 0, 'YXZ'));
      p.copy(up).applyQuaternion(q).add(ball).add(now.move);
      p.y += foot.y * this.stepping + this.aloft;
      p.z += foot.z * this.going;
      limb.reach(p, this.o.set(side * 0.16 + now.yaw * 0.5, 0, 1));
      stand(rig, `foot_${n}`, q);
      // On its toes the front of the boot stays flat, until the foot has left the ground.
      const free = clamp((foot.y * this.stepping) / (0.3 * step.lift), 0, 1);
      rig.turn(`toe_${n}`, -Math.max(0, heel) * 0.8 * (1 - free));
      halve(rig, `knee_${n}`, `shin_${n}`);
      rig.node(`knee_${n}`).position.copy(rig.node(`shin_${n}`).position);
    });
  }

  /** The pole first, then the hands that hold it or do something else. */
  private carry(dt: number): void {
    const { rig, pole, poleAt, poleTurn, p, q, e, m } = this;
    const quick = (rate: number): number => (this.fresh ? 1 : 1 - Math.exp(-dt * rate));
    if (this.placePole) {
      const k = quick(this.handRate);
      this.moved(pole.on, m);
      p.copy(pole.at).applyMatrix4(m);
      q.setFromRotationMatrix(m).multiply(this.r.setFromEuler(e.set(pole.tilt, pole.roll, pole.lean, 'XZY')));
      poleAt.lerp(p, k);
      poleTurn.slerp(q, k);
      this.placePole(poleAt, poleTurn);
    }
    this.arms.forEach((hand, i) => {
      const side = SIDES[i] as number;
      const n = nameOf(side);
      const { wish, limb } = hand;
      const k = quick(wish.rate || this.handRate);
      this.moved(wish.on, m);
      p.copy(wish.at).applyMatrix4(m);
      hand.at.lerp(p, k);
      p.copy(wish.bend).transformDirection(m);
      hand.bend.lerp(p, k);
      if (wish.set > 0) {
        // The palm of the left hand looks to his right at rest, that of the right one to his left.
        const up = this.q0.copy(wish.fingers).negate().transformDirection(m);
        const across = this.q1.copy(wish.palm).multiplyScalar(-side).transformDirection(m);
        across.addScaledVector(up, -across.dot(up)).normalize();
        hand.turn.slerp(q.setFromRotationMatrix(this.n.makeBasis(across, up, this.d.crossVectors(across, up))), hand.set < 0.05 ? 1 : k);
      }
      hand.set += (wish.set - hand.set) * k;
      hand.fist += (wish.fist - hand.fist) * k;
      hand.hold += (wish.hold - hand.hold) * k;
      hand.along += (wish.along - hand.along) * k;
      // A fist around the pole: the thumb towards its upper end, the forearm across.
      const goal = this.o.copy(hand.at);
      const grip = hand.hold > 0.01;
      if (grip) {
        const up = this.d.set(0, 1, 0).applyQuaternion(poleTurn);
        const place = p.copy(up).multiplyScalar(hand.along).add(poleAt);
        this.shoulder(n, this.q0).addScaledVector(hand.bend, 0.5).sub(place);
        const arm = this.q0.addScaledVector(up, -this.q0.dot(up)).normalize();
        const across = this.q1.crossVectors(arm, up);
        q.setFromRotationMatrix(m.makeBasis(across, arm, up));
        const [a, b, c] = this.look.palm;
        place.sub(this.q1.set(side * a, b, c).applyQuaternion(q));
        goal.lerp(place, hand.hold);
      }
      limb.reach(goal, hand.bend);
      rig.turn(`hand_${n}`);
      if (hand.set > 0.01) stand(rig, `hand_${n}`, hand.turn, hand.set);
      if (grip) stand(rig, `hand_${n}`, q, hand.hold);
      const fist = lerp(hand.fist, 1, hand.hold);
      rig.turn(`grip_${n}`, 0, 0, -side * 1.55 * fist);
      rig.turn(`tips_${n}`, 0, 0, -side * 1.5 * fist);
      rig.turn(`thumb_${n}`, 0.5 * fist, 0, -side * 0.75 * fist);
      halve(rig, `elbow_${n}`, `fore_${n}`);
      rig.node(`elbow_${n}`).position.copy(rig.node(`fore_${n}`).position);
    });
  }
  private readonly q0 = v3();
  private readonly q1 = v3();

  private shoulder(n: string, out: THREE.Vector3): THREE.Vector3 {
    return out.setFromMatrixPosition(this.rig.frame(`arm_${n}`, this.n));
  }

  /** Who carries a pole puts it there. */
  protected placePole?(at: THREE.Vector3, turn: THREE.Quaternion): void;

  private face(dt: number, w: BodyWish, pose: FoePose): void {
    const { rig } = this;
    for (const side of SIDES) {
      const n = nameOf(side);
      const up = side > 0 ? w.browL : w.browR;
      rig.shift(`brow_${n}`, -side * 0.012 * w.angry, 0.035 * up - 0.012 * Math.max(0, w.angry), 0.006 * up);
      rig.turn(`brow_${n}`, 0, 0, side * (0.42 * w.angry + 0.12 * up));
    }
    rig.turn('jaw', w.jaw * 0.35);
    // A closed mouth is only a line, up or down at its corners.
    const talks = w.open > 0.08;
    rig.size('smile', talks ? 0 : 1 + 0.12 * w.grin, talks ? 0 : clamp(w.grin, -1, 1.3), talks ? 0 : 1);
    rig.size('mouth', talks ? 1 + 0.35 * w.wide + 0.2 * w.grin - 0.4 * clamp(w.open - 0.5, 0, 1) * (1 - w.wide) : 0, talks ? 0.16 + 0.9 * w.open : 0, talks ? 1 : 0);
    this.eyes.update(dt, { lids: w.lids + 0.04, right: w.lids + 0.04 + w.wink, low: w.low, place: pose.mode === 'dizzy' || pose.mode === 'sleep' ? undefined : pose.gaze, yaw: this.glance.x, pitch: this.glance.y });
  }
  /** Where he looks when there is nothing to look at: to his left, and down. */
  protected readonly glance = new THREE.Vector2();

  /** How far a thigh is lifted forwards. */
  protected lifted(side: number): number {
    this.p.copy(DOWN).applyQuaternion(this.rig.node(`thigh_${nameOf(side)}`).quaternion);
    return Math.atan2(this.p.z, -this.p.y);
  }

  dispose(): void {
    this.stars.group.removeFromParent();
    this.rig.dispose();
  }

  /** Up and down, to and fro and from side to side with every step. */
  protected gait(w: BodyWish, how: { bob: number; hop: number; sway: number; swing: number; lean: number; dash: number }): void {
    const { going, run, phase } = this;
    const p = phase * TAU;
    const walking = going * (1 - run);
    const running = going * run;
    w.bounce += -how.bob * walking * Math.cos(2 * p - 0.5) - how.hop * running * Math.cos(2 * p - TAU * this.step.duty * 1.1);
    w.side += how.sway * walking * Math.sin(p - 0.2) + 0.3 * how.sway * running * Math.sin(p);
    w.tilt += -how.sway * 1.1 * walking * Math.sin(p - 0.2);
    w.turn += -how.swing * going * Math.cos(p);
    w.twist += how.swing * 2.1 * going * Math.cos(p);
    w.headY += -how.swing * 1.1 * going * Math.cos(p);
    w.lean += how.lean * walking + how.dash * running;
  }

  /** 0 = his left foot lands, half a turn later the right one. */
  protected get beat(): number {
    return this.phase * TAU;
  }
}

/** A cloth or a feather that hangs on him: it follows with a delay. */
export class Trail {
  private readonly springs: readonly Spring[];

  constructor(count: number, stiff = 70, brake = 6) {
    this.springs = Array.from({ length: count }, (_, i) => new Spring(stiff * (1 - 0.18 * i), brake));
  }

  /** Angles, from the root to the tip. */
  update(dt: number, goal: number): readonly number[] {
    let before = goal;
    return this.springs.map((spring) => (before = spring.to(before, dt)));
  }
}

/** Something that hangs from a place that moves. */
export class Pendulum {
  /** Where it hangs, in the space of the model. */
  private readonly way = v3(0, -1, 0);
  private readonly speed = v3();
  private readonly last = v3();
  private readonly pull = v3();
  private known = false;

  constructor(
    private readonly stiff: number,
    private readonly brake: number,
    /** How much it stays behind when its place moves. */
    private readonly lag: number,
  ) {}

  /** `wind`: speed of the air that comes from the front. */
  update(dt: number, at: THREE.Vector3, wind: number): THREE.Vector3 {
    const { way, speed, last, pull } = this;
    pull.subVectors(at, last).multiplyScalar(dt > 0 && this.known ? -this.lag / dt : 0);
    last.copy(at);
    this.known = true;
    pull.clampLength(0, 3).add(FALL).setZ(pull.z - wind * 0.09).normalize();
    speed.addScaledVector(pull.sub(way), this.stiff * dt).multiplyScalar(Math.exp(-dt * this.brake));
    return way.addScaledVector(speed, dt).normalize();
  }
}
const FALL = v3(0, -1, 0);

const local = new THREE.Quaternion();
const hangs = v3();
const axis = v3();
const BAG = v3(0, 0, -1);

/** The bag of a net hangs down from its hoop, however that is held, and swings behind it. */
export class Bag {
  private readonly pendulum = new Pendulum(90, 7, 0.16);

  constructor(private readonly rig: Rig) {}

  /** `turn` and `at`: how the hoop is held. `full`: how much air is in the bag, 0 to 1. */
  update(dt: number, turn: THREE.Quaternion, at: THREE.Vector3, wind: number, full = 0): void {
    hangs.copy(this.pendulum.update(dt, at, wind)).applyQuaternion(local.copy(turn).invert());
    const angle = BAG.angleTo(hangs);
    axis.crossVectors(BAG, hangs);
    if (axis.lengthSq() < 1e-6) axis.copy(X);
    axis.normalize();
    // It cannot fold through the hoop.
    const most = Math.min(angle, 1.75) * (1 - full);
    for (const [i, share] of [0.42, 0.33, 0.2].entries()) this.rig.node(`bag${i + 1}`).quaternion.setFromAxisAngle(axis, most * share);
  }
}
