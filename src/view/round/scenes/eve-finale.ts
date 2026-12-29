import * as THREE from 'three';

import type { Round } from '../../../round/round';
import type { RoundEvent } from '../../../round/types';
import { Sparks } from '../../effects';
import { G } from '../../globals';
import { Burt } from '../burt';
import type { FoePose } from '../foes-kit';
import type { Crowd } from '../market-people';
import type { People } from '../people';
import { Pytlik } from '../pytlik';
import type { RoundContext } from '../scenery';
import { flame } from './eve-kit';
import { Bulbs } from './eve-lights';
import { BRASS, each, IRON, made, mix, OAK, RED, soft } from './lodge-kit';

/**
 * The end of it all. Nimrod reads his letter, and the lamp above him that has been dark all evening begins to shine. Something golden flies
 * over the town. And then everybody comes for a photograph, with the tree behind them.
 */

export interface FinaleSite {
  readonly c: RoundContext;
  readonly group: THREE.Group;
  readonly crowd: Crowd;
  zone(name: string): { from: number; to: number };
  at(s: number, x: number, y?: number, out?: THREE.Vector3): THREE.Vector3;
  towards(s: number, turn?: number): number;
  people(): People | null;
}

/** Where they stand in the picture: the number of the stop, how far behind her, and how far to the side. */
const PLACES: readonly (readonly [stop: number, back: number, x: number])[] = [
  [0, 6.6, 7.2],
  [1, 4.2, 6.2],
  [2, 6.6, -5.4],
  [3, 6.8, 3.6],
  [4, 5.2, -7],
  [5, 3.2, 3.2],
  [6, 8, -9.6],
  [7, 3.6, -1.7],
];
/** Those who bring a lantern. */
const LIGHTS = [0, 1, 3, 4, 5] as const;
const PYTLIK = { back: 3, x: -3.9 } as const;
/** The camera on its three legs stands so far in front of her. */
const TRIPOD = { ahead: 7.6, x: 7 } as const;
/** Seconds from the end of the round to the flash. */
const CLICK = 2.7;

/** An old camera of wood with a bellows; it looks to +Z. The lens is at (0, 3, 0.9). */
const camera = (): THREE.Group =>
  made((bench) => {
    const wood = bench('wood');
    for (const i of each(3)) {
      const a = i * 2.09 + 0.52;
      wood.beam([0, 2.5, 0], [Math.cos(a) * 1.1, 0, Math.sin(a) * 1.1], 0.12, 0.12, OAK[1], 0.03);
    }
    wood.beam([-0.5, 3, -0.35], [0.5, 3, -0.35], 0.9, 0.5, OAK[2], 0.05);
    for (const i of each(5)) bench('cloth').beam([-0.36 + 0.03 * i, 3, -0.05 + i * 0.14], [0.36 - 0.03 * i, 3, -0.05 + i * 0.14], 0.66 - 0.05 * i, 0.1, i % 2 ? RED[2] : IRON[2], 0.02);
    wood.beam([-0.36, 3, 0.66], [0.36, 3, 0.66], 0.66, 0.12, OAK[3], 0.03);
    bench('gold').lathe([0, 3, 0.7], [0, 0, 1], [[0, 0.26], [0.24, 0.26], [0.26, 0.2], [0.2, 0.18]], 16, BRASS[1]);
    bench('glass').ball(0, 3, 0.86, [0.18, 0.18, 0.06], IRON[2], 10, 6);
    // The pan for the flash.
    bench('metal').tube([[0.5, 3.3, -0.3], [0.95, 3.9, -0.2]], 0.05, 5, IRON[3]);
    bench('gold').lathe([0.95, 3.9, -0.2], [0, 0.3, 1], [[-0.1, 0.05], [0, 0.4], [0.12, 0.5], [0.1, 0.44], [0.02, 0.001]], 14, BRASS[3]);
  });

/** A lantern to carry; its flame is at (0, 0.36, 0). */
const lantern = (): THREE.Group =>
  made((bench) => {
    const m = bench('metal');
    m.lathe([0, 0, 0], [0, 1, 0], [[0, 0.24], [0.08, 0.24], [0.1, 0.05]], 8, IRON[3]);
    m.lathe([0, 0.66, 0], [0, 1, 0], [[0, 0.26], [0.16, 0.12], [0.24, 0.001]], 8, IRON[3]);
    bench('glass').lathe([0, 0.08, 0], [0, 1, 0], [[0, 0.16], [0.2, 0.2], [0.5, 0.17], [0.58, 0.16]], 9, BRASS[3]);
    m.tube([[-0.14, 0.78, 0], [0, 1.1, 0], [0.14, 0.78, 0]], 0.03, 5, IRON[3]);
  });

export class Finale {
  /** Seconds since he has the letter, since they have been called, since the round is over; -1 = not yet. */
  private read = -1;
  private called = -1;
  private over = -1;
  /** Seconds since the golden light has set out. */
  private light = -1;
  private flashed = false;
  private flash = 0;
  private readonly helper: Pytlik;
  private readonly dog: Burt;
  private readonly box = camera();
  private readonly sparks = new Sparks(900);
  private readonly pose: FoePose = { mode: 'wait', t: 0, speed: 0, look: 0 };
  private readonly dogPose: FoePose = { mode: 'wait', t: 0, speed: 0, look: 0 };
  private readonly him = { s: 0, x: 0 };
  /** The lamp above his bench. */
  private readonly lantern: Bulbs;
  private readonly carried: THREE.Group[] = [];
  /** The light of all lanterns together. */
  private readonly warmth = { position: new THREE.Vector3(0, -9999, 0), color: new THREE.Color(), radius: 24 };
  private readonly glow: { position: THREE.Vector3; color: THREE.Color; radius: number };
  private readonly lampAt = new THREE.Vector3();
  private readonly white: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly end: number;
  private readonly letter: number;
  /** When Pytlík leaves the camera, counted like `called`. */
  private leaves = 9.4;
  private readonly v = new THREE.Vector3();
  private readonly w = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly m = new THREE.Matrix4();

  constructor(private readonly site: FinaleSite) {
    const { c, group } = site;
    const shells = c.quality.shadows ? 18 : 10;
    this.helper = new Pytlik(c.assets, shells);
    this.dog = new Burt(c.assets, shells);
    // A round is over a little before the end of the way.
    this.end = site.zone('photo').to - 8;
    this.letter = site.zone('letter').from;
    // The lamp belongs to the bench at the edge of the square.
    const s = this.letter + 19;
    this.lampAt.set(3.4, 7.3, -1.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), site.towards(s, -0.35)).add(site.at(s, 8.4, 0, this.v));
    const { color, size } = flame(0, 0, 0, 5.4, '#ffbe5c');
    this.lantern = new Bulbs([{ at: this.lampAt.clone(), color, ...(size ? { size } : {}) }]);
    this.glow = { position: new THREE.Vector3(0, -9999, 0), color: new THREE.Color('#ffb050').multiplyScalar(1.1), radius: 22 };
    c.lamps.add(this.glow);
    c.lamps.add(this.warmth);
    for (const one of LIGHTS.map(lantern)) {
      one.add(new Bulbs([{ at: new THREE.Vector3(0, 0.36, 0), color: '#ffb347', size: 2.4 }]).mesh);
      one.visible = false;
      this.carried.push(one);
      group.add(one);
    }
    this.white = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff6e4').multiplyScalar(4), transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }));
    this.white.renderOrder = 60;
    this.white.frustumCulled = false;
    for (const each_ of [this.helper.root, this.dog.root, this.box]) {
      each_.visible = false;
      c.shadow.add(each_);
    }
    this.lantern.mesh.visible = this.white.visible = false;
    group.add(this.helper.root, this.dog.root, this.box, this.lantern.mesh, this.sparks.mesh, this.white);
  }

  event(event: RoundEvent): void {
    if (event.type === 'stop' && event.phase === 'leave' && event.index === PLACES.length - 1) this.read = 0;
  }

  cue(name: string): void {
    if (name === 'bell' && this.light < 0) {
      this.light = 0;
      for (const i of each(4)) this.site.c.sound('bell_small', { gain: 0.6, delay: i * 0.34, rate: i % 2 ? 1.5 : 1.2 });
      this.site.c.sound('star', { gain: 0.5, delay: 0.2 });
    } else if (name === 'gather' && this.called < 0) {
      this.called = 0;
      this.site.c.sound('dog_happy', { gain: 0.7, delay: 1.6 });
      this.site.crowd.cheer(20);
    }
  }

  update(dt: number, round: Round, view: THREE.PerspectiveCamera): void {
    const { site } = this;
    const { c } = site;
    if (this.read >= 0) this.read += dt;
    if (this.called >= 0) this.called += dt;
    // She has begun in the middle of the round.
    if (round.finished && this.over < 0) {
      this.over = 0;
      if (this.called < 0) this.called = 8;
      this.leaves = Math.min(this.leaves, this.called);
    }
    if (this.over >= 0) this.over += dt;
    this.comet(dt);

    const lit = soft(4.6, 5.6, this.read) * (this.read < 5.4 && Math.sin(this.read * 40) > 0.2 ? 0.3 : 1);
    this.lantern.mesh.visible = lit > 0.02;
    if (this.read > 4.6 && this.read - dt <= 4.6) c.sound('light', { gain: 0.6 });
    if (lit > 0.02) this.glow.position.copy(this.lampAt);

    if (this.called >= 0) this.gather(dt, round);
    if (this.over >= 0) this.click(dt);
    this.film(round, view);
  }

  /** Something golden flies from the tree over the roofs, too fast for whoever blinks. */
  private comet(dt: number): void {
    if (this.light < 0 || this.light > 2.2) return;
    this.light += dt;
    const t = this.light / 2;
    const { site, v } = this;
    const s = this.letter + 60;
    for (const i of each(5)) {
      const k = t - i * 0.004;
      site.at(s + 26 + 46 * k, mix(27, -28, k), 7 + 8 * Math.sin(k * 2.4) + 1.5 * Math.sin(k * 9), v);
      this.sparks.burst({ position: v, count: 2, spread: 0.8, life: 1.5, size: i === 0 ? 1.5 : 0.7, colors: ['#ffd36a', '#fff0b8', '#ffb347'], shape: 1, gravity: 1.2, radius: 0.7, power: 2.4 }, G.uTime.value);
    }
  }

  /** They come from both sides and stand together; Pytlík puts up his camera. */
  private gather(dt: number, round: Round): void {
    const { site, end, called } = this;
    const people = site.people();
    for (const [stop, back, x] of PLACES) {
      const side = x < 0 ? -1 : 1;
      const from = side * (25 + 1.6 * (stop % 3));
      const t = soft(0, 1, (called - 0.18 * (stop % 4)) / 3.6);
      const s = end - back - (1 - t) * (4 + (stop % 3) * 3);
      const at = mix(from, x, t);
      // They hurry: with little hops.
      const hop = t > 0 && t < 1 ? Math.abs(Math.sin(called * 9 + stop)) * 0.5 : 0;
      people?.move(stop, s, at, site.at(s, at, hop, this.v).y);
      const own = this.carried[LIGHTS.indexOf(stop as (typeof LIGHTS)[number])];
      if (!own) continue;
      own.visible = true;
      // Whoever has arrived puts it down in the snow.
      site.at(s + 1.1, at + 0.9, 1.1 * (1 - soft(0.94, 1, t)) + hop, own.position);
    }
    const arrived = soft(1.2, 3.4, called);
    site.at(end - 1, 0, 3.4, this.warmth.position);
    this.warmth.color.set('#ffb060').multiplyScalar(0.46 * arrived);

    // Pytlík: with the camera from the right, a while behind it, and then to his place.
    const { him, helper, pose, box } = this;
    const [last, lastX] = [him.s, him.x];
    const [cs, cx] = [end + TRIPOD.ahead + 1.6, TRIPOD.x + 0.5];
    const go = this.leaves;
    if (called < 3) {
      const t = called / 3;
      [him.s, him.x] = [mix(cs - 6, cs, t), mix(27, cx, t)];
    } else if (called < go) [him.s, him.x] = [cs, cx];
    else {
      const t = Math.min(1, (called - go) / 2.1);
      [him.s, him.x] = [mix(cs, end - PYTLIK.back, t), mix(cx, PYTLIK.x, t) - 5 * Math.sin(t * Math.PI) * (1 - t)];
    }
    const [ds, dx] = [him.s - last, him.x - lastX];
    const speed = Math.min(12, Math.hypot(ds, dx) / Math.max(dt, 1e-3));
    helper.root.visible = true;
    site.at(him.s, him.x, 0, helper.root.position);
    const wanted = speed > 0.6 ? site.towards(him.s, Math.PI - Math.atan2(dx, ds)) : called < go ? site.towards(him.s, 0) : site.towards(him.s, Math.PI);
    const by = Math.atan2(Math.sin(wanted - helper.root.rotation.y), Math.cos(wanted - helper.root.rotation.y));
    helper.root.rotation.y += by * (1 - Math.exp(-dt * 12));
    const mode: FoePose['mode'] = speed > 0.6 ? 'chase' : called < go ? 'search' : 'wait';
    pose.t = pose.mode === mode ? pose.t + dt : 0;
    pose.mode = mode;
    pose.speed = speed;
    helper.update(dt, pose);

    // The camera comes with him and stays where he puts it.
    box.visible = true;
    if (called < 3) {
      site.at(him.s - 1.4, him.x - 0.4, 0.4, box.position);
      box.rotation.set(0.12, site.towards(him.s, 0.4), 0.16);
    } else {
      site.at(end + TRIPOD.ahead, TRIPOD.x, 0, box.position);
      box.rotation.set(0, site.towards(end, 0.08), 0);
    }

    // Buřt runs ahead of everybody and sits down in front.
    const { dog, dogPose } = this;
    const t = Math.min(1, called / 2.2);
    const [s, x] = [mix(end - 16, end - 0.6, t), mix(24, 3.4, t)];
    dog.root.visible = true;
    site.at(s, x, 0, dog.root.position);
    dog.root.rotation.y = t < 1 ? site.towards(s, Math.PI - Math.atan2(3.4 - 24, 15.4)) : site.towards(s, Math.PI - 0.3);
    const doing: FoePose['mode'] = t < 1 ? 'chase' : 'wait';
    dogPose.t = dogPose.mode === doing ? dogPose.t + dt : 0;
    dogPose.mode = doing;
    dogPose.speed = t < 1 ? 11 : 0;
    dog.root.updateMatrixWorld(true);
    round.path.point(round.body.s, round.body.x, round.body.y + 0.8, this.w);
    dogPose.gaze = dog.root.worldToLocal(this.w);
    dog.update(dt, dogPose);
  }

  /** The flash. */
  private click(dt: number): void {
    const { site, white } = this;
    if (!this.flashed && this.over > CLICK) {
      this.flashed = true;
      this.flash = 1;
      site.c.sound('camera_click', { gain: 1 });
      site.at(this.end + TRIPOD.ahead - 0.2, TRIPOD.x - 0.95, 4.2, this.v);
      this.sparks.burst({ position: this.v, count: 40, spread: 7, life: 0.8, size: 0.6, colors: ['#ffffff', '#ffe9b0'], shape: 0, gravity: 3, power: 3 }, G.uTime.value);
    }
    this.flash = Math.max(0, this.flash - dt * 1.5);
    white.material.opacity = site.c.gentle ? 0 : this.flash ** 2 * 0.94;
    white.visible = white.material.opacity > 0.01;
  }

  /** Two pictures of its own: him with his letter, and all of them in front of the tree. */
  private film(round: Round, view: THREE.PerspectiveCamera): void {
    const { site, letter, end, eye, aim } = this;
    const { body } = round;
    const calm = soft(0.2, 1.6, this.read) * (1 - soft(letter + 33, letter + 42, body.s));
    if (calm > 0.001 && this.over < 0) this.frame(view, site.at(letter + 7, 1.4, 3.3, eye), site.at(letter + 22, 3.7, 2, aim), 46, calm);
    if (this.over >= 0) {
      // Seen from far away through a long lens: that makes the tree behind them large.
      const near = mix(27, 24, soft(0, 4, this.over));
      this.frame(view, site.at(end + near, -0.6, 2.9, eye), site.at(end - 3, -0.9, 5.7, aim), 26, 1);
    }
    if (this.white.visible) {
      this.white.position.copy(view.position).addScaledVector(view.getWorldDirection(this.v), 0.6);
      this.white.quaternion.copy(view.quaternion);
    }
  }

  private frame(view: THREE.PerspectiveCamera, eye: THREE.Vector3, aim: THREE.Vector3, fov: number, k: number): void {
    this.q.setFromRotationMatrix(this.m.lookAt(eye, aim, this.w.set(0, 1, 0)));
    view.position.lerp(eye, k);
    view.quaternion.slerp(this.q, k);
    view.fov = mix(view.fov, fov, k);
    view.updateProjectionMatrix();
    view.updateMatrixWorld();
  }

  dispose(): void {
    this.helper.dispose();
    this.dog.dispose();
    this.white.geometry.dispose();
    this.white.material.dispose();
  }
}
