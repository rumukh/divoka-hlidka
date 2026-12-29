import * as THREE from 'three';

import type { Assets } from '../assets';
import { G } from '../globals';
import { Body, leap, rise, span, wave } from './folk-moves';
import { Rig } from './folk-rig';

/**
 * Křikla, the jay who flies along: beside the heroine and a little ahead, with real wing beats, short glides and a loop now
 * and then. She sits down when nobody runs, shows where something lies, and makes a great noise when hunters are near.
 */

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const PI2 = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

export interface KriklaState {
  task: boolean;
  /** A letter or a danger to point at. */
  point: THREE.Vector3 | null;
  /** 0 to 1: hunters are near. */
  alarm: number;
}

type Plan = 'fly' | 'perch' | 'point' | 'task';
type Trick = 'loop' | 'roll' | 'joy';

/** Seconds that a trick takes. */
const LONG: Record<Trick, number> = { loop: 1.25, roll: 0.75, joy: 1.5 };
/** So far she keeps away from the line between the camera and the heroine. */
const CLEAR = 1.65;
/** Height of her middle above her feet. */
const MIDDLE = 0.5;

export class Krikla {
  /** The place of her middle. */
  readonly root = new THREE.Group();
  /** Turns her around her middle, for loops and rolls. */
  private readonly turner = new THREE.Group();
  /**
   * Finds something to sit on near a place, and says whether there is anything. Without it she sits on the ground, as high as
   * the feet of the heroine.
   */
  perch: ((near: THREE.Vector3, out: THREE.Vector3) => boolean) | null = null;
  private readonly rig: Rig;
  private readonly body: Body;
  private readonly speed = new THREE.Vector3();
  private readonly pushed = new THREE.Vector3();
  private readonly goal = new THREE.Vector3();
  private readonly seat = new THREE.Vector3();
  /** Where she would like to sit now, and where that was when she chose her seat. */
  private readonly wish = new THREE.Vector3();
  private readonly chosen = new THREE.Vector3();
  private readonly last = new THREE.Vector3();
  private readonly heroSpeed = new THREE.Vector3();
  private readonly looks = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private plan: Plan = 'fly';
  private started = false;
  private side: 1 | -1 = 1;
  private still = 0;
  /** 1 = the wings are open, 1 = she sits. */
  private open = 1;
  private seated = 0;
  private hasSeat = false;
  private phase = 0;
  private effort = 1;
  private glide = 0;
  private rest = 1.5;
  private yaw = 0;
  private pitch = 0;
  private bank = 0;
  private trick: Trick | null = null;
  private trickAt = 0;
  private boredom = 5;
  private chat = 1;
  private talking = 0;
  private quirk = 0;
  private quirkAt = 0;
  private pity = 0;
  private hop = 0;

  constructor(assets: Assets, shells = 20) {
    this.rig = new Rig(assets, 'krikla', shells);
    this.root.add(this.turner);
    this.turner.add(this.rig.model);
    this.body = new Body(this.rig, { loose: [['scarf', 70, 0.9], ['crest', 200, 0.6]], breath: [0.7, 0.02], brisk: 2.1, lids: -0.98, neck: 1.6 });
  }

  react(correct: boolean): void {
    if (correct) this.begin('joy');
    else this.pity = 1;
  }

  private begin(trick: Trick): void {
    this.trick = trick;
    this.trickAt = 0;
  }

  /** `hero`: where the heroine stands. `ahead`: unit vector along the way. */
  update(dt: number, hero: THREE.Vector3, ahead: THREE.Vector3, state: KriklaState, camera: THREE.Camera): void {
    Rig.light();
    const step = Math.min(dt, 0.05);
    this.right.crossVectors(ahead, UP).normalize();
    if (!this.started) this.appear(hero, ahead);
    this.follow(step, hero, ahead);
    this.decide(step, state, hero, ahead, camera);
    this.fly(step, hero, ahead, state, camera);
    this.act(step, hero, ahead, state);
  }

  /** At the start, and whenever the heroine has been put somewhere else, she is beside her at once. */
  private appear(hero: THREE.Vector3, ahead: THREE.Vector3): void {
    this.started = true;
    this.last.copy(hero);
    this.root.position.copy(hero).addScaledVector(this.right, this.side * 2.15).addScaledVector(ahead, 1.7).y += 2.15;
    this.yaw = Math.atan2(ahead.x, ahead.z);
    this.speed.set(0, 0, 0);
    this.seated = 0;
    this.hasSeat = false;
  }

  /** She travels with the heroine; only the rest is smoothed. Otherwise a fast run would leave her behind. */
  private follow(dt: number, hero: THREE.Vector3, ahead: THREE.Vector3): void {
    v.subVectors(hero, this.last);
    this.last.copy(hero);
    if (v.lengthSq() > 36) {
      this.appear(hero, ahead);
      return;
    }
    if (dt > 0) this.heroSpeed.lerp(w.copy(v).divideScalar(dt), 1 - Math.exp(-dt * 8));
    this.still = this.heroSpeed.length() < 0.5 ? this.still + dt : 0;
    if (this.plan === 'fly') this.root.position.add(v);
  }

  private decide(dt: number, state: KriklaState, hero: THREE.Vector3, ahead: THREE.Vector3, camera: THREE.Camera): void {
    const { alarm } = state;
    const plan: Plan = state.task ? 'task' : alarm > 0.3 ? 'fly' : state.point ? 'point' : this.still > 1.1 ? 'perch' : 'fly';
    if (plan !== this.plan) {
      this.hasSeat = false;
      this.plan = plan;
    }
    if (plan === 'task' || plan === 'perch') {
      this.wishSeat(hero, ahead, camera);
      if (!this.hasSeat || !this.sitsWell(hero, camera)) this.choose(hero);
      return;
    }
    this.boredom -= dt;
    if (this.boredom < 0 && !this.trick && plan === 'fly' && alarm < 0.1 && this.open > 0.9) {
      this.boredom = 5 + Math.random() * 7;
      this.begin(Math.random() < 0.55 ? 'loop' : 'roll');
      // After a trick she sometimes goes on at the other side.
      if (Math.random() < 0.5) this.side = this.side === 1 ? -1 : 1;
    }
  }

  /** Where she would like to sit: during a task at the edge of the picture, otherwise beside the heroine. */
  private wishSeat(hero: THREE.Vector3, ahead: THREE.Vector3, camera: THREE.Camera): void {
    const wish = this.wish.copy(hero);
    if (this.plan !== 'task') {
      wish.addScaledVector(this.right, this.side * 1.7).addScaledVector(ahead, 1.3);
      return;
    }
    v.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
    const deep = w.subVectors(hero, camera.position).dot(u.setFromMatrixColumn(camera.matrixWorld, 2).negate());
    const wide = camera instanceof THREE.PerspectiveCamera ? Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect * deep : 4;
    // On the left: whoever gets the letter stands on the right.
    wish.addScaledVector(v, -clamp(wide * 0.84, 1.3, 4.6)).addScaledVector(ahead, 0.3);
  }

  /**
   * In the air her seat moves with the camera, which still turns when a task begins. Once she sits she stays, unless the heroine has gone on
   * or the camera has turned so far that she is out of the picture or in the middle of it.
   */
  private sitsWell(hero: THREE.Vector3, camera: THREE.Camera): boolean {
    if (this.seated < 0.5) return this.chosen.distanceTo(this.wish) < 0.3;
    if (this.seat.distanceTo(hero) > 6.5) return false;
    v.copy(this.seat).project(camera);
    return this.plan !== 'task' || (Math.abs(v.x) > 0.4 && v.z < 1);
  }

  private choose(hero: THREE.Vector3): void {
    this.chosen.copy(this.wish);
    if (!this.perch?.(this.wish, this.seat)) this.seat.copy(this.wish).setY(hero.y);
    this.hasSeat = true;
  }

  // ----------------------------------------------------------------------------------- where she is

  private fly(dt: number, hero: THREE.Vector3, ahead: THREE.Vector3, state: KriklaState, camera: THREE.Camera): void {
    const t = G.uTime.value;
    const { goal, root, speed, plan } = this;
    const { alarm } = state;
    let stiff = 22;
    let slow = 7.5;
    const sits = plan === 'perch' || plan === 'task';
    if (sits) {
      goal.copy(this.seat).y += MIDDLE;
      const far = Math.hypot(root.position.x - goal.x, root.position.z - goal.z);
      goal.y += clamp((far - 0.15) * 0.7, 0, plan === 'task' ? 0.3 : 1.3);
      stiff = 30;
      slow = 10;
      if (plan === 'task') {
        // First down, then across behind the heroine: high up she would pass in front of the answers.
        goal.addScaledVector(ahead, 2 * smoothstep(far, 0.8, 2.4));
        const high = smoothstep(root.position.y - this.seat.y, 1, 1.6);
        goal.x = lerp(goal.x, root.position.x, high);
        goal.z = lerp(goal.z, root.position.z, high);
        if (high > 0) stiff = 60;
      }
      const off = root.position.distanceTo(goal);
      // When the seat is another one now she gets up and flies over.
      if (off > 0.7) this.seated = Math.max(0, this.seated - dt * 9);
      else if (this.seated > 0.5 || (off < 0.09 && speed.length() < 1.2)) this.seated = Math.min(1, this.seated + dt * 6);
    } else if (plan === 'point' && state.point) {
      const a = t * 2.5;
      goal.copy(state.point).add(v.set(Math.cos(a) * 1.25, 1.25 + 0.2 * Math.sin(t * 3.7), Math.sin(a) * 1.25));
      stiff = root.position.distanceTo(state.point) > 4 ? 9 : 26;
      slow = 6;
    } else {
      goal.copy(hero)
        .addScaledVector(this.right, this.side * (2.15 + 0.4 * Math.sin(t * 0.9) - 0.25 * alarm))
        .addScaledVector(ahead, 1.7 + 0.7 * Math.sin(t * 0.63 + 1));
      goal.y += 2.15 + 0.35 * Math.sin(t * 1.27) + 0.35 * alarm;
      if (alarm > 0) goal.add(v.set(Math.sin(t * 9.1), Math.sin(t * 11.3 + 1), Math.sin(t * 8.3 + 2)).multiplyScalar(0.32 * alarm));
    }
    if (!sits) this.seated = Math.max(0, this.seated - dt * 9);

    this.pushed.copy(speed);
    if (this.seated > 0.99) {
      speed.multiplyScalar(Math.exp(-dt * 20));
      root.position.lerp(goal, 1 - Math.exp(-dt * 16));
    } else {
      speed.addScaledVector(v.subVectors(goal, root.position).multiplyScalar(stiff).clampLength(0, 60), dt).multiplyScalar(Math.exp(-dt * slow));
      root.position.addScaledVector(speed, dt);
    }
    this.pushed.subVectors(speed, this.pushed).divideScalar(Math.max(dt, 1e-3));
    if (this.seated < 0.5) this.keepClear(hero, camera);
    this.open = damp(this.open, this.seated > 0.4 ? 0 : 1, 16, dt);
  }

  /** She never flies between the camera and the heroine. */
  private keepClear(hero: THREE.Vector3, camera: THREE.Camera): void {
    v.copy(hero).add(UP).sub(camera.position);
    const long = v.length();
    v.divideScalar(long);
    w.subVectors(this.root.position, camera.position);
    const along = w.dot(v);
    if (along > long + 0.6 || along < 0) return;
    w.addScaledVector(v, -along);
    const off = w.length();
    if (off >= CLEAR) return;
    if (off < 0.05) w.copy(this.right).multiplyScalar(this.side);
    this.root.position.addScaledVector(w.normalize(), (CLEAR - off) * 0.35);
  }

  // ------------------------------------------------------------------------------- how she looks

  private act(dt: number, hero: THREE.Vector3, ahead: THREE.Vector3, state: KriklaState): void {
    const t = G.uTime.value;
    const { body, root, speed } = this;
    const { alarm } = state;
    const g = body.clear();
    const sits = smoothstep(this.seated, 0, 1);
    this.pity = Math.max(0, this.pity - dt / 1.8);

    // Which way she looks and leans.
    const flown = v.copy(speed);
    if (this.plan === 'fly') flown.add(this.heroSpeed);
    const pace = Math.hypot(flown.x, flown.z);
    let want = Math.atan2(ahead.x, ahead.z);
    if (this.plan === 'point' && state.point && root.position.distanceTo(state.point) < 3) want = Math.atan2(state.point.x - root.position.x, state.point.z - root.position.z);
    else if (sits > 0.3) want = Math.atan2(hero.x - root.position.x + ahead.x * 1.5, hero.z - root.position.z + ahead.z * 1.5);
    else if (pace > 1.2) want = Math.atan2(flown.x, flown.z);
    const turn = wrap(want - this.yaw);
    this.yaw += turn * (1 - Math.exp(-dt * (sits > 0.3 ? 9 : 6)));
    this.bank = damp(this.bank, clamp(-turn * 1.1 - this.pushed.dot(w.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw))) * 0.02, -0.75, 0.75) * (1 - sits), 7, dt);
    // Upright on the ground and in the hover, flat when she is fast.
    const flat = (1 - sits) * lerp(0.35, 0.95, smoothstep(pace, 0.5, 6)) - clamp(speed.y * 0.07, -0.35, 0.35) * (1 - sits);
    this.pitch = damp(this.pitch, flat, 8, dt);

    this.beat(dt, pace, sits, alarm);
    this.speak(dt, sits, alarm, state.point !== null);

    // Where the eyes are: at the heroine, ahead, at what she has found.
    this.looks.copy(hero).y += 0.9;
    if (this.plan === 'point' && state.point && wave(t, 1.7) > -0.3) this.looks.copy(state.point);
    else if (this.plan === 'fly' && wave(t, 0.8) > 0.1 && alarm < 0.2) this.looks.copy(root.position).addScaledVector(ahead, 6);

    const loud = this.talking;
    g.jaw = Math.max(loud * (0.45 + 0.55 * Math.abs(wave(t, 17))), 0.8 * alarm * Math.abs(wave(t, 11)));
    g.wide = Math.max(alarm, this.trick === 'joy' ? 1 : 0);
    g.smile = this.trick === 'joy' ? 0.85 * span(this.trickAt, 0.2, 0.4, 1.1, 1.4) : 0;
    g.sad = 0.8 * rise(this.pity, 0, 0.3);
    g.nod = -0.72 * this.pitch;
    if (this.pity > 0) g.shake += 0.35 * wave(t, 13) * span(1 - this.pity, 0, 0.1, 0.55, 0.75);
    if (sits > 0.5) this.idle(dt, t);

    this.play(dt);
    body.move(dt, this.toModel(this.looks));
    this.dressUp(t, sits, alarm);
  }

  private toModel(place: THREE.Vector3): THREE.Vector3 {
    this.turner.updateWorldMatrix(true, false);
    v.copy(place);
    this.root.parent?.localToWorld(v);
    return this.turner.worldToLocal(v);
  }

  /** Turns the whole bird. Loops and rolls come on top of the flight. */
  private play(dt: number): void {
    let over = 0;
    let round = 0;
    let up = 0;
    let along = 0;
    if (this.trick) {
      this.trickAt += dt;
      const k = this.trickAt / LONG[this.trick];
      const a = PI2 * smoothstep(k, 0, 1);
      if (this.trick === 'roll') round = a * this.side;
      else {
        over = -a;
        up = (1 - Math.cos(a)) * 0.75;
        along = Math.sin(a) * 0.75;
      }
      if (k >= 1) this.trick = null;
    }
    this.root.rotation.set(0, this.yaw, 0);
    this.body.gesture.hop = this.hop - MIDDLE;
    this.turner.position.set(0, up, along);
    this.turner.rotation.set(over + this.pitch, 0, this.bank + round, 'YXZ');
  }

  /** Wing beats: quick and deep when she climbs, short glides in between. */
  private beat(dt: number, pace: number, sits: number, alarm: number): void {
    const climbs = clamp(this.speed.y * 0.25 + this.pushed.y * 0.02, -1, 1);
    this.rest -= dt;
    if (this.rest < 0) {
      const glides = this.glide < 0.5 && pace > 2 && alarm < 0.1 && climbs < 0.2 && !this.trick;
      this.glide = glides ? 1 : 0;
      this.rest = glides ? 0.45 + Math.random() * 0.5 : 0.7 + Math.random() * 1.1;
    }
    const lands = this.plan !== 'fly' && this.plan !== 'point' && sits < 0.5 ? 1 : 0;
    const want = this.glide > 0.5 && !lands ? 0.07 : clamp(0.72 + 0.4 * climbs + 0.35 * alarm + 0.25 * lands, 0.4, 1.15);
    this.effort = damp(this.effort, want, 9, dt);
    this.phase += dt * PI2 * (3.1 + 1.6 * Math.max(0, climbs) + 2.2 * alarm + 0.8 * lands);
  }

  /** She chatters all the time, in short bursts. */
  private speak(dt: number, sits: number, alarm: number, found: boolean): void {
    this.chat -= dt * (1 + 2 * alarm + (found ? 1.5 : 0));
    if (this.chat < 0) {
      const talks = this.talking < 0.5;
      this.talking = talks ? 1 : 0;
      this.chat = talks ? 0.35 + Math.random() * 0.7 : (this.plan === 'task' ? 3.5 : 0.9) + Math.random() * 1.8 + sits;
    }
  }

  /** Small quick movements of a sitting bird. */
  private idle(dt: number, t: number): void {
    const { gesture: g } = this.body;
    this.quirkAt += dt;
    if (this.quirkAt > 2.1) {
      this.quirkAt = 0;
      this.quirk = Math.floor(Math.random() * 5);
    }
    const q = this.quirkAt;
    this.hop = 0;
    if (this.quirk === 0) g.tip = 0.42 * span(q, 0.1, 0.18, 1.2, 1.3);
    else if (this.quirk === 1) g.tip = -0.38 * span(q, 0.1, 0.18, 1, 1.1);
    else if (this.quirk === 2 && this.plan !== 'task') {
      // Two hops on the spot.
      this.hop = 0.11 * (leap(q, 0.2, 0.24) + leap(q, 0.5, 0.24));
      g.squash = 0.12 * (span(q, 0.08, 0.18, 0.2, 0.24) + span(q, 0.42, 0.48, 0.5, 0.54));
    } else if (this.quirk === 3) {
      // A feather is not where it should be.
      const k = span(q, 0.15, 0.4, 1.5, 1.8);
      g.shake = -1.15 * k * this.side;
      g.nod = (0.5 + 0.1 * wave(t, 24)) * k;
      g.lids = 0.7 * k;
      g.attention = 1 - k;
      this.talking *= 1 - k;
    }
    g.bow = 0.12 * this.talking * Math.abs(wave(t, 8.5));
  }

  /** Wings, tail, crest and legs. */
  private dressUp(t: number, sits: number, alarm: number): void {
    const { body, rig, open } = this;
    const beat = Math.sin(this.phase);
    const e = this.effort;
    const upward = Math.max(0, Math.cos(this.phase)) * e;
    const joy = this.trick === 'joy' ? 1 : 0;
    // Open and folded wings are two models. They change places while the open ones are nearly closed.
    const spread = smoothstep(open, 0.12, 0.8);
    const shut = open < 0.3;
    for (const [name, s] of [['l', 1], ['r', -1]] as const) {
      const wing = rig.joint(`wing_${name}`).node;
      const wrist = rig.joint(`wrist_${name}`).node;
      const tip = rig.joint(`tip_${name}`).node;
      const lifted = lerp(-0.75, 0.16 + 0.82 * beat * e + 0.25 * joy, spread);
      wing.rotation.set(-0.95 * this.pitch - 0.2 * spread - 0.12 * Math.cos(this.phase) * e, s * lerp(1.15, 0.12 * upward, spread), s * lifted, 'XZY');
      wrist.rotation.set(0, s * lerp(1.2, 0.42 * upward - 0.04, spread), s * (0.5 * Math.sin(this.phase - 1.0) * e + 0.04), 'XZY');
      tip.rotation.set(0, s * lerp(0.6, 0.3 * upward, spread), s * (0.42 * Math.sin(this.phase - 1.7) * e + 0.05), 'XZY');
      wing.scale.setScalar(shut ? 0.001 : 1);
      // Folded wings are never quite still, and shrug when something was wrong.
      const lift = 0.05 * wave(t, 2.1) + 0.3 * rise(this.pity, 0, 0.3) * Math.abs(wave(t, 6)) + 0.16 * this.talking * Math.abs(wave(t, 8.5));
      const fold = rig.joint(`fold_${name}`).node;
      fold.rotation.set(0, -s * 0.5 * lift, s * lift);
      fold.scale.setScalar(shut ? 1 : 0.001);
      // Legs: under her when she sits, tucked away in the air, stretched out before she lands.
      const lands = this.plan !== 'fly' && this.plan !== 'point' ? 1 - sits : 0;
      body.set(`foot_${name}`, lerp(lerp(0.8, -0.35, lands), -body.value('bow') * 0.5, sits), 0, 0);
    }
    body.set('tail', lerp(-0.7 * this.pitch + 0.08 * beat * e, 0.1 * wave(t, 1.3) - 0.35 * this.talking * Math.abs(wave(t, 8.5)), sits), 0, 0.08 * wave(t, 1.9));
    const crest = rig.joint('crest').node;
    crest.rotation.x = lerp(-0.55, 0.12, Math.max(alarm, this.talking * 0.8, joy, 0.35 + 0.35 * wave(t, 0.9))) + 0.05 * wave(t, 15) * alarm;
  }

  dispose(): void {
    this.rig.dispose();
    this.root.removeFromParent();
  }
}

/** An angle between -PI and PI. */
const wrap = (a: number): number => a - PI2 * Math.round(a / PI2);

const v = new THREE.Vector3();
const w = new THREE.Vector3();
const u = new THREE.Vector3();
