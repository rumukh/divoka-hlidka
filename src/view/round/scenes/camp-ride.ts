import * as THREE from 'three';

import { smooth } from '../../../core/noise';
import { Random } from '../../../core/rng';
import type { FolkId } from '../../../round/types';
import { G } from '../../globals';
import { Rig } from '../folk-rig';
import { Folk } from '../folk';
import type { FoeBody, FoePose } from '../foes-kit';
import { Nimrod } from '../nimrod';
import { Powder, type Puffs } from '../powder';
import { Pytlik } from '../pytlik';
import type { RideMaker, RoundContext } from '../scenery';
import { board, bough, cushion, join, part, tone, type Vec } from '../shapes';
import { compact, grain, pole, sign, SNOW } from './camp-gear';

/** All freed animals break out at once: the cow on which she rides, those who run beside her, and two hunters who jump out of the way. */

const { damp, clamp, lerp } = THREE.MathUtils;

// ------------------------------------------------------------------------------------------- the cow

/** How fast the hunters run before her. */
const FLEE = 7;
/** Units of the way for one leap of the cow. */
const LEAP = 5.4;

/** Stračena at full gallop. */
export const cow: RideMaker = (assets) => {
  const rig = new Rig(assets, 'stracena', 18);
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.rotation.y = Math.PI;
  body.add(rig.model);
  root.add(body);
  const turn = (name: string, x = 0, y = 0, z = 0): void => void rig.joint(name).node.rotation.set(x, y, z);
  const spray = [-1, 1].map((side) => {
    const powder = new Powder({ count: 24, box: [0.5, 1.2, 1.5], size: 0.5, mode: 'cloud', speed: 24 });
    powder.mesh.position.set(side * 0.7, -0.1, 1.6);
    root.add(powder.mesh);
    return powder;
  });
  const ahead = new THREE.Vector3();
  let beat = 0;
  let flying = 0;
  let lean = 0;
  return {
    root,
    seat: 2.34,
    leaps: true,
    who: 'stracena',
    update(dt, { speed, steer, air }) {
      beat += (dt * speed) / LEAP;
      flying = damp(flying, air ? 1 : 0, air ? 12 : 9, dt);
      lean = damp(lean, steer, 6, dt);
      const p = beat * Math.PI * 2;
      const run = Math.min(1, speed / 9) * (1 - flying);
      const swing = (phase: number, back: number): number => (0.95 * Math.sin(p + phase) + 0.1) * run + back * flying;
      turn('foot_l', swing(0, -1.05));
      turn('foot_r', swing(0.7, -0.85));
      turn('hind_l', swing(Math.PI * 0.9, 1.0));
      turn('hind_r', swing(Math.PI * 0.9 + 0.7, 0.8));
      const rock = Math.sin(p + 1.1) * run;
      const hips = rig.joint('hips');
      hips.node.position.set(hips.at.x, hips.at.y + 0.2 * Math.abs(Math.sin(p * 0.5 + 0.4)) * run + 0.1 * flying, hips.at.z);
      turn('hips', 0.11 * rock - 0.12 * flying, 0, lean * 0.12);
      turn('chest', -0.13 * rock + 0.1 * flying);
      turn('neck', 0.24 + 0.2 * Math.sin(p + 2.4) * run - 0.3 * flying, lean * -0.25);
      turn('head', -0.16 - 0.14 * Math.sin(p + 2.4) * run, lean * -0.2);
      turn('jaw', 0.22 + 0.16 * Math.sin(p) * run + 0.3 * flying);
      for (const side of [-1, 1]) turn(side > 0 ? 'ear_l' : 'ear_r', -0.3, 0, side * (0.5 * Math.sin(p + 0.6) * run + 0.7 * flying));
      turn('tail', 1.1 + 0.35 * Math.sin(p), 0.4 * Math.sin(p * 0.5));
      turn('tail2', 0.3 + 0.4 * Math.sin(p - 0.9), 0.5 * Math.sin(p * 0.5 - 0.8));
      if (rig.has('bag')) turn('bag', 0.5 * Math.sin(p - 0.5), 0, 0.2 * Math.sin(p * 0.5));
      Rig.light();
      root.updateMatrixWorld(true);
      rig.gaze(root.localToWorld(ahead.set(lean * 3, 1.6, -9)), 1.25);
      for (const powder of spray) powder.power = damp(powder.power, air ? 0 : clamp(speed / 12, 0, 1), air ? 14 : 8, dt);
    },
  };
};

// ------------------------------------------------------------------------------------- the others

interface Runner {
  body: Folk;
  /** Its place beside her: ahead of her, and to the right. */
  ds: number;
  x: number;
  /** How high it hops, and how often in a second. */
  hop: number;
  beat: number;
  /** Where it stands in the end, from the start of the last stop. */
  home: readonly [ds: number, x: number];
}

const CREW: readonly (readonly [who: FolkId, ds: number, x: number, hop: number, beat: number, home: readonly [number, number]])[] = [
  ['zajic', 7, 8.6, 1.9, 2.6, [28, 7.4]],
  ['rys', 3, -9.4, 1.1, 2.2, [31, -8.6]],
  ['jezek', -1.6, 7.4, 0.8, 3.4, [27.4, 10.2]],
  ['bobr', -2.4, -7.6, 0.7, 2.9, [27, -10.4]],
  ['vydra', 9.6, -7.2, 1.0, 2.5, [27.6, -6.2]],
];

/** Where the cow waits at the end, in the middle of her friends. */
const COW_HOME = [32, 5.4] as const;

/** One place at which the hunters see the cow coming. */
export interface Flight {
  /** Where they stand first. */
  from: number;
  /** They do not run away, but want to stop her. */
  brave?: boolean;
}

interface Man {
  body: FoeBody;
  pose: FoePose;
  side: 1 | -1;
  s: number;
  x: number;
  /** Seconds since he has thrown himself into the snow, or -1. */
  down: number;
}

export interface StampedeOptions {
  from: number;
  to: number;
  gate: number;
  flights: readonly Flight[];
  /** Low fences that everybody has to jump. */
  fences: readonly number[];
  height(s: number, x: number): number;
}

export class Stampede {
  readonly group = new THREE.Group();
  private readonly crew: Runner[];
  private readonly men: Man[];
  private readonly cow: Folk;
  /** Which of the flights it is, and where they have been overtaken: -1 = not yet. */
  private flight = -1;
  private leapt = -1;
  /** Somebody has just landed in the snow. */
  thud = false;
  private readonly letters: THREE.InstancedMesh;
  private readonly seeds: { a: number; r: number; y: number; w: number; ds: number }[] = [];
  /** Seconds since everything began, or -1; and since it was over. */
  private t = -1;
  private over = -1;
  private readonly v = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly one = new THREE.Vector3(1, 1, 1);

  constructor(
    private readonly c: RoundContext,
    private readonly puffs: Puffs,
    private readonly o: StampedeOptions,
  ) {
    const add = <T extends { readonly root: THREE.Object3D }>(body: T): T => {
      body.root.visible = false;
      this.group.add(body.root);
      // Nobody sees the shadow of an eye.
      if (c.quality.shadows) body.root.traverse((node) => {
        if (node instanceof THREE.Mesh && (node.geometry as THREE.BufferGeometry).getAttribute('position').count > 260) c.shadow.add(node);
      });
      return body;
    };
    this.cow = add(new Folk(c.assets, 'stracena', 18));
    this.crew = CREW.map(([who, ds, x, hop, beat, home]) => ({ body: add(new Folk(c.assets, who, 14)), ds, x, hop, beat, home }));
    this.men = ([[new Nimrod(c.assets), 1], [new Pytlik(c.assets, 10), -1]] as const).map(([body, side]) => ({ body: add(body), side, pose: { mode: 'look', t: 0, speed: 0, look: 0 }, s: 0, x: 0, down: -1 }));
    const random = new Random('letters');
    const paper = tone('#fff6e0');
    const letter = join([board([0, 0, 0], [0.62, 0.42, 0.03], paper, { bevel: 0.01 }), board([0, 0.06, 0.02], [0.3, 0.3, 0.02], tone('#e8d8b4'), { roll: 0.78, bevel: 0.005 }), board([0, -0.02, 0.035], [0.1, 0.1, 0.02], tone('#c8372e'), { roll: 0.78, bevel: 0.005 })]);
    this.letters = new THREE.InstancedMesh(letter, part(letter, 'cloth').material, 34);
    this.letters.frustumCulled = false;
    this.letters.userData.own = true;
    this.letters.visible = false;
    for (let i = 0; i < 34; i++) this.seeds.push({ a: random.range(0, 6.28), r: random.range(3.5, 12), y: random.range(1, 7), w: random.range(0.7, 1.7) * random.pick([-1, 1]), ds: random.range(-3, 12) });
    this.group.add(this.letters);
  }

  start(): void {
    if (this.t < 0) this.t = 0;
  }

  private place(root: THREE.Object3D, s: number, x: number, up: number, turn: number): void {
    const { path } = this.c.land;
    path.point(s, x, 0, root.position);
    root.position.y = this.o.height(s, x) + up;
    root.rotation.set(0, -path.heading(s) + turn, 0);
  }

  update(dt: number, s: number, x: number, riding: boolean): void {
    const { o } = this;
    const near = s > o.from - 90 && s < o.gate + 90;
    this.group.visible = near;
    if (!near) return;
    if (riding) this.start();
    if (this.t >= 0) this.t += dt;
    if (this.t >= 0 && s > o.to - 2 && this.over < 0) this.over = 0;
    if (this.over >= 0) this.over += dt;
    this.run(dt, s, x);
    this.flee(dt, s);
    this.flutter(s);
    this.rest(dt, s);
  }

  /** Animals on both sides. In the end they stand around the gate and laugh. */
  private run(dt: number, s: number, x: number): void {
    const { o, t, over } = this;
    const now = G.uTime.value;
    this.crew.forEach((each, i) => {
      const { body, ds, home, hop, beat } = each;
      body.root.visible = t >= 0;
      if (t < 0) return;
      if (over >= 0) {
        const k = smooth(0, 1.6, over - i * 0.12);
        const at = lerp(s < o.to + 30 ? Math.max(o.to - 6, s + ds) : o.gate + home[0], o.gate + home[0], k);
        const joy = Math.abs(Math.sin(now * beat * 2.1 + i));
        this.place(body.root, at, lerp(each.x, home[1], k), (k < 1 ? hop : 0.35) * joy, lerp(Math.PI, home[1] < 0 ? 0.9 : -0.9, k));
        body.update(dt, { mood: 'happy', t: (over + i * 0.4) % 2.6 });
        return;
      }
      // They come out of their cages from both sides.
      const come = smooth(0, 1.8, t - i * 0.16);
      const side = Math.sign(each.x);
      const lane = side * Math.max(Math.abs(each.x), side * x + 3.4) + 0.5 * Math.sin(now * 1.3 + i * 2);
      const at = s + ds + 1.6 * Math.sin(now * 0.9 + i * 1.7) - (1 - come) * 4;
      const up = hop * Math.abs(Math.sin(now * beat * Math.PI * 0.5 + i)) + this.over_(at);
      this.place(body.root, at, lerp(side * 21, lane, come), up, Math.PI + side * 0.8 * (1 - come));
      body.root.rotation.x = 0.22 * Math.cos(now * beat * Math.PI * 0.5 + i);
      body.update(dt, { mood: 'happy', t: (t + i * 0.7) % 2.6 });
    });
  }

  /** Everybody jumps over the fences. */
  private over_(s: number): number {
    let high = 0;
    for (const at of this.o.fences) {
      const k = 1 - Math.abs(s - at) / 3.4;
      if (k > 0) high = Math.max(high, 2 * (1 - (1 - k) ** 2));
    }
    return high;
  }

  /** She has carried her rider far enough, and laughs with the others. */
  private rest(dt: number, s: number): void {
    const { cow, over, o } = this;
    const [ds, x] = COW_HOME;
    cow.root.visible = over >= 0;
    if (over < 0) return;
    const k = smooth(0, 2.4, over);
    const from = Math.min(s, o.gate) + 1;
    const gone = lerp(from, o.gate + ds, k);
    this.place(cow.root, gone, x * k, k < 1 ? 0.3 * Math.abs(Math.sin(gone * 0.9)) : 0, lerp(Math.PI, -0.7, smooth(0.7, 1, k)));
    cow.update(dt, { mood: 'happy', t: over % 3 });
  }

  /** Both run before the cow until she is too near, and then into the snow, head first. */
  private flee(dt: number, s: number): void {
    const { o, men, puffs, v } = this;
    if (this.flight < 0 || s > (this.leapt < 0 ? Infinity : this.leapt + 26)) {
      // A new beginning: they stand there and have an idea.
      const next = o.flights.findIndex(({ from }) => from > s + 12);
      if (next !== this.flight) {
        this.flight = next;
        this.leapt = -1;
        men.forEach((man, i) => {
          Object.assign(man, { s: (o.flights[next]?.from ?? 0) + i * 2.4, x: man.side * 2.6, down: -1 });
          this.mood(man.pose, 'look');
        });
      }
    }
    const { brave = false } = o.flights[this.flight] ?? {};
    men.forEach((man, i) => {
      const { body, pose, side } = man;
      body.root.visible = this.t >= 0 && this.flight >= 0 && this.over < 0;
      if (!body.root.visible) return;
      pose.t += dt;
      if (man.down < 0) {
        const gap = (this.leapt < 0 ? man.s : this.leapt) - s;
        if (gap < 60) this.mood(pose, 'notice');
        if (gap < 34 && !brave) {
          this.mood(pose, 'chase');
          pose.speed = FLEE;
          man.s += dt * FLEE;
          man.x = damp(man.x, side * 5.6, 0.7, dt);
        }
        this.place(body.root, man.s, man.x, this.over_(man.s), pose.mode === 'chase' ? Math.PI : 0.2 * side);
        if (gap < 10.5 + i * 2) {
          man.down = 0;
          if (this.leapt < 0) this.leapt = man.s;
        }
      } else {
        man.down += dt;
        const k = Math.min(1, man.down / 0.62);
        this.place(body.root, man.s + 4 * k, lerp(man.x, side * 11.4, k), 2.6 * Math.sin(Math.PI * k) - 0.75 * smooth(0.8, 1, k), Math.PI - side * 1.2 * k);
        if (k < 1) body.root.rotation.x = 1.3 * Math.sin((Math.PI / 2) * k);
        else if (pose.mode !== 'dizzy') {
          this.mood(pose, 'dizzy');
          this.thud = true;
          puffs.burst({ position: v.copy(body.root.position).setY(body.root.position.y + 0.8), count: 46, size: 1.1, radius: 1.3, spread: 7, up: 6, life: 1.5, gravity: 7, color: '#dfe6ff' });
          this.c.sound('snow_thud', { gain: 0.8, pan: side * 0.6 });
        }
      }
      body.update(dt, pose);
    });
  }

  private mood(pose: FoePose, mode: FoePose['mode']): void {
    if (pose.mode === mode) return;
    pose.mode = mode;
    pose.t = 0;
    pose.speed = 0;
  }

  /** The letters of the hunters' desk whirl around her. */
  private flutter(s: number): void {
    const { letters, seeds, c, v, m, q, e, one } = this;
    letters.visible = this.t > 0.4 && (this.over < 0 || this.over < 2.4);
    if (!letters.visible) return;
    const now = G.uTime.value;
    const { path } = c.land;
    seeds.forEach(({ a, r, y, w, ds }, i) => {
      const angle = a + now * w;
      const at = s + ds + r * 0.8 * Math.sin(angle);
      path.point(at, r * Math.cos(angle), 0, v);
      v.y = this.o.height(at, 0) + y + 0.8 * Math.sin(now * 2.1 + a);
      q.setFromEuler(e.set(Math.sin(now * 3 + a) * 1.2, angle * 2, Math.cos(now * 2.3 + a)));
      letters.setMatrixAt(i, m.compose(v, q, one));
    });
    letters.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const { body } of this.crew) body.dispose();
    for (const { body } of this.men) body.dispose();
    this.cow.dispose();
    this.letters.dispose();
  }
}

// -------------------------------------------------------------------------------------- the gate

/** The gate of the camp. It is shut, until a cow comes. */
export class Gate {
  readonly root = new THREE.Group();
  private readonly wings: THREE.Group[] = [];
  private readonly chips: { mesh: THREE.Mesh; v: THREE.Vector3; w: THREE.Vector3; from: THREE.Vector3 }[] = [];
  private t = -1;

  constructor() {
    const random = new Random('gate');
    const half = 5.4;
    const fixed: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      fixed.push(pole([side * (half + 0.4), 0, 0], 7.4, 0.42, 0, tone('#7a583c')));
      for (let i = 0; i < 11; i++) fixed.push(bough([[side * (half + 1.3 + i * 0.86), -0.4, 0], [side * (half + 1.3 + i * 0.86), 2.2, 0], [side * (half + 1.3 + i * 0.86) + random.range(-0.06, 0.06), 4.6 + random.range(-0.2, 0.2), 0]], (t) => 0.44 * (t > 0.88 ? 1 - (t - 0.88) * 6 : 1), grain(tone('#8a6240').multiplyScalar(random.range(0.86, 1.14)), 0.24), { sides: 9, rows: 12, rough: 0.09, seed: i + side * 20 }));
    }
    const arch: Vec[] = Array.from({ length: 9 }, (_, i): Vec => [(i / 8 - 0.5) * (half * 2 + 2.4), 7.1 + 0.7 * Math.sin((i / 8) * Math.PI), 0]);
    fixed.push(bough(arch, () => 0.36, grain(tone('#7a583c')), { sides: 9, rows: 30, rough: 0.08 }));
    const frame = new THREE.Group();
    const board_ = sign('danger', 3);
    board_.position.set(0, 5.1, 0.3);
    board_.scale.setScalar(1.25);
    frame.add(part(join(fixed), 'bark', 'still'), board_, part(join(arch.map(([x, y]) => cushion(0.9, 0.4, random, SNOW, { x, y: y + 0.3, thick: 0.24 }))), 'snow'));
    this.root.add(compact(frame));
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(side * half, 0, 0);
      const boards: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 6; i++) boards.push(board([-side * (0.5 + i * 0.86), 2.05, 0], [0.8, 3.9 + random.range(-0.2, 0.25), 0.16], tone('#a5764c').multiplyScalar(random.range(0.86, 1.12)), { bevel: 0.04, shift: i * 1.9 }));
      for (const y of [0.9, 3.1]) boards.push(board([(-side * half) / 2, y, 0.14], [half - 0.2, 0.34, 0.14], tone('#74502f'), { bevel: 0.03 }));
      boards.push(board([(-side * half) / 2, 2, 0.14], [Math.hypot(half, 2.2) - 0.6, 0.28, 0.12], tone('#74502f'), { roll: side * 0.42, bevel: 0.03 }));
      wing.add(part(join(boards), 'wood'));
      this.wings.push(wing);
      this.root.add(wing);
    }
    for (let i = 0; i < 14; i++) {
      const mesh = part(board([0, 0, 0], [random.range(0.2, 0.4), random.range(0.9, 2.2), 0.12], tone('#a5764c').multiplyScalar(random.range(0.8, 1.2)), { bevel: 0.03 }), 'wood');
      mesh.visible = false;
      this.chips.push({ mesh, from: new THREE.Vector3(random.range(-3, 3), random.range(0.8, 3.6), 0), v: new THREE.Vector3(random.range(-9, 9), random.range(5, 12), -random.range(8, 20)), w: new THREE.Vector3(random.range(-9, 9), random.range(-6, 6), random.range(-9, 9)) });
      this.root.add(mesh);
    }
  }

  crash(): boolean {
    if (this.t >= 0) return false;
    this.t = 0;
    return true;
  }

  update(dt: number): void {
    if (this.t < 0) return;
    this.t += dt;
    const { t } = this;
    const open = 2 * (1 - Math.exp(-t * 7) * Math.cos(t * 9));
    this.wings.forEach((wing, i) => {
      wing.rotation.y = (i ? 1 : -1) * open;
      wing.rotation.z = (i ? -1 : 1) * 0.16 * smooth(0.1, 0.7, t);
    });
    for (const { mesh, from, v, w } of this.chips) {
      mesh.visible = t < 4;
      const y = from.y + v.y * t - 13 * t * t;
      const lies = y < 0.1;
      if (!lies || mesh.position.y > 0.12) {
        mesh.position.set(from.x + v.x * t, Math.max(0.1, y), from.z + v.z * t);
        mesh.rotation.set(w.x * t, w.y * t, w.z * t);
      }
    }
  }
}
