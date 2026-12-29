import * as THREE from 'three';

import { smooth } from '../../../core/noise';
import { Random } from '../../../core/rng';
import type { FoeBody, FoePose } from '../foes-kit';
import { Nimrod } from '../nimrod';
import type { ChaserMaker } from '../people';
import { Powder, type Puffs } from '../powder';
import { Pytlik } from '../pytlik';
import type { RideMaker, RoundContext } from '../scenery';
import { board, bough, cushion, join, lerp, mottled, part, tone, turned, type Vec } from '../shapes';
import { snowball } from '../winter-dangers';
import { snowshoes } from '../winter-props';
import { solid } from './snow-places';

/**
 * The ride down the mountain: the sledge that nobody needs until spring, the ball for the greatest snowman in the world that gets away from two
 * hunters, and how all of this ends.
 */

const { clamp } = THREE.MathUtils;

/** A sledge with high horns, as they use it in the mountains to bring down hay and wood. It looks towards -Z. */
export function sledgeModel(): THREE.Group {
  const random = new Random('sledge');
  const root = new THREE.Group();
  const wood = tone('#b07a48');
  const dark = tone('#7a4f30');
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const x = side * 0.52;
    // The runner turns up in front and becomes a horn to hold on to.
    parts.push(bough([[x, 0.12, 1.5], [x, 0.06, 0.6], [x, 0.06, -0.9], [x, 0.3, -1.55], [x, 0.95, -1.68], [x * 0.96, 1.42, -1.36]], (t) => 0.085 - 0.02 * t, (_t, _a, p, out) => mottled(out, wood, p, 0.16, 2), { sides: 8, rows: 26, rough: 0.02 }));
    for (const z of [-0.75, 0.05, 0.85]) parts.push(bough([[x, 0.1, z], [x * 0.98, 0.32, z], [x * 0.94, 0.54, z]], () => 0.06, (_t, _a, p, out) => mottled(out, dark, p), { sides: 7, rows: 4, rough: 0.03 }));
    parts.push(board([x * 0.94, 0.54, 0.05], [0.12, 0.09, 2.1], dark, { bevel: 0.03 }));
  }
  for (const z of [-0.75, 0.05, 0.85]) parts.push(board([0, 0.5, z], [1.08, 0.09, 0.12], dark, { bevel: 0.03 }));
  for (let i = 0; i < 5; i++) parts.push(board([-0.42 + i * 0.21, 0.62, 0.08 + random.range(-0.04, 0.04)], [0.18, 0.07, 2.1], mottled(new THREE.Color(), wood, new THREE.Vector3(i * 4, 1, 0), 0.16), { bevel: 0.025, shift: i * 1.7 }));
  root.add(part(join(parts), 'wood'));
  // Iron below the runners, a folded blanket, and a pennant of the post.
  const iron = [-1, 1].map((side) => bough([[side * 0.52, 0.03, 1.48], [side * 0.52, 0, 0], [side * 0.52, 0.02, -0.95], [side * 0.52, 0.22, -1.6]], () => 0.045, (_t, _a, _p, out) => out.copy(tone('#8a93a6')), { sides: 6, rows: 14, rough: 0 }));
  root.add(part(join(iron), 'metal'));
  const cloth = [cushion(0.42, 0.34, random, tone('#c8372e'), { y: 0.62, z: 0.72, thick: 0.2, square: 4 }), cushion(0.4, 0.3, random, tone('#e8dcc0'), { y: 0.78, z: 0.72, thick: 0.08, square: 4 })];
  root.add(part(join(cloth), 'cloth'));
  root.add(part(bough([[-0.52, 0.6, 1.05], [-0.54, 1.4, 1.1], [-0.55, 2.15, 1.12]], () => 0.03, (_t, _a, _p, out) => out.copy(tone('#fff6e6')), { sides: 5, rows: 6, rough: 0 }), 'skin'));
  return root;
}

/** A little flag that flies behind its pole. */
class Pennant {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry>;
  private t = 0;

  constructor() {
    const g = new THREE.PlaneGeometry(1, 0.42, 8, 1);
    const p = g.getAttribute('position');
    const color = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const k = p.getX(i) + 0.5;
      p.setY(i, p.getY(i) * (1 - 0.75 * k));
      (k > 0.28 && k < 0.52 ? tone('#ffc21a') : tone('#1f3a7a')).toArray(color, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    this.mesh = part(g, 'cloth') as unknown as THREE.Mesh<THREE.PlaneGeometry>;
    this.mesh.position.set(-0.55, 1.95, 1.12);
    this.mesh.rotation.y = -Math.PI / 2;
    this.mesh.userData.rest = Float32Array.from(p.array);
  }

  update(dt: number, speed: number): void {
    this.t += dt * (3 + speed * 9);
    const p = this.mesh.geometry.getAttribute('position');
    const rest = this.mesh.userData.rest as Float32Array;
    for (let i = 0; i < p.count; i++) {
      const k = (rest[i * 3] as number) + 0.5;
      p.setXYZ(i, k, rest[i * 3 + 1] as number, 0.17 * k * Math.sin(k * 6 - this.t));
    }
    p.needsUpdate = true;
  }
}

export const sledge: RideMaker = () => {
  const root = new THREE.Group();
  root.add(sledgeModel());
  const flag = new Pennant();
  root.add(flag.mesh);
  const spray = [-1, 1].map((side) => {
    const powder = new Powder({ count: 26, box: [0.35, 1.1, 1.7], size: 0.42, mode: 'cloud', speed: 26 });
    powder.mesh.position.set(side * 0.75, -0.1, 1.9);
    root.add(powder.mesh);
    return powder;
  });
  return {
    root,
    seat: 0.66,
    leaps: true,
    update(dt, { speed, steer, air }) {
      flag.update(dt, speed);
      spray.forEach((powder, i) => {
        const outer = (i ? 1 : -1) * steer;
        powder.power = THREE.MathUtils.damp(powder.power, air ? 0 : clamp(speed * 0.5 + 0.7 * Math.max(0, -outer), 0, 1), air ? 14 : 7, dt);
      });
    },
  };
};

/** Radius of the ball so many seconds after it has come loose. */
const grownTo = (t: number): number => 1.9 + 5.4 * smooth(0, 9.5, t);

/** Everything around the giant snowball: what chases her, how it begins and how it ends. */
export class SnowballStory {
  readonly group = new THREE.Group();
  /** So large it is now. */
  radius = 1.9;
  /** Seconds since it came loose, or -1. */
  private rolls = -1;
  /** Seconds since the chase was over, or -1. */
  private over = -1;
  private readonly ball: THREE.Group;
  private readonly dust: Powder;
  private readonly men: { body: FoeBody; pose: FoePose; s: number; x: number }[] = [];
  private readonly start: { s: number; x: number };
  private readonly end: number;
  private from = { s: 0, x: 0, y: 0 };
  private turn = 0;
  private burst = false;
  private readonly wreck: THREE.Group;
  private readonly v = new THREE.Vector3();

  constructor(
    private readonly c: RoundContext,
    private readonly puffs: Puffs,
    o: { start: { s: number; x: number }; end: number; height(s: number, x: number): number },
  ) {
    this.start = o.start;
    this.end = o.end;
    this.height = o.height;
    this.ball = solid(() => snowball(1, 3, 'giant'));
    this.dust = new Powder({ count: 70, box: [1.2, 0.8, 1], size: 0.5, mode: 'cloud', speed: 16 });
    this.group.add(this.ball, this.dust.mesh);
    if (c.quality.shadows) c.shadow.add(this.ball);
    for (const [body, ds, dx] of [[new Nimrod(c.assets), 3.4, 1.4], [new Pytlik(c.assets, 12), -2.6, 1.8]] as const) {
      this.men.push({ body, pose: { mode: 'look', t: 0, speed: 0, look: 0 }, s: this.start.s + ds, x: this.start.x + Math.sign(this.start.x) * dx });
      snowshoes(body.root);
      this.group.add(body.root);
      if (c.quality.shadows) c.shadow.add(body.root);
    }
    this.wreck = this.remains();
    this.wreck.visible = false;
    this.group.add(this.wreck);
  }

  private readonly height: (s: number, x: number) => number;

  /** What is left of it. */
  private remains(): THREE.Group {
    const g = new THREE.Group();
    const white = tone('#ffffff');
    const random = new Random('wreck');
    const heaps: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const far = 1.2 * i ** 0.7;
      const r = random.range(1.6, 2.8) * (1 - i * 0.05);
      heaps.push(turned([Math.cos(a) * far, r * 0.2, Math.sin(a) * far], [[-r * 0.5, r * 0.9], [0, r], [r * 0.4, r * 0.8], [r * 0.7, r * 0.4], [r * 0.8, 0.02]], (_i, _a, p, out) => mottled(out, white, p, 0.05, 1), { sides: 14, wobble: 0.3, seed: i }));
    }
    g.add(part(join(heaps), 'snow'));
    return g;
  }

  /** What comes from behind. It is as large as the story has made it. */
  readonly chaser: ChaserMaker = () => {
    const root = new THREE.Group();
    const ball = solid(() => snowball(1, 3, 'giant'));
    const dust = new Powder({ count: 90, box: [1, 1, 1], size: 1, mode: 'cloud', speed: 20 });
    const crumbs = new Powder({ count: 60, box: [1, 1, 1], size: 0.3, mode: 'fall', speed: 8 });
    root.add(ball, dust.mesh, crumbs.mesh);
    let turn = 0;
    return {
      root,
      climbs: false,
      update: (dt, { far, speed }) => {
        const r = this.radius;
        // It never swallows the camera: when it is near, one sees its shadow and its dust.
        const back = Math.max(0, 14.5 - far);
        turn += (Math.max(speed, 6) * dt) / r;
        ball.visible = this.over < 0;
        dust.power = crumbs.power = this.over < 0 ? 0.9 : 0;
        ball.scale.setScalar(r);
        ball.position.set(0, r * 0.94, -r - back);
        ball.rotation.x = turn;
        dust.resize(r * 1.25, r * 0.5, r * 0.8, r * 0.5);
        dust.mesh.position.set(0, -0.2, -r * 0.6 - back);
        crumbs.resize(r * 0.9, r * 1.3, r * 0.5, 0.12 + r * 0.05);
        crumbs.mesh.position.set(0, 0, -r * 0.4 - back);
      },
      dispose: () => {
        dust.dispose();
        crumbs.dispose();
      },
    };
  };

  /** The hunters let go. */
  loosen(): void {
    this.rolls = 0;
    this.over = -1;
    this.burst = this.wreck.visible = false;
  }

  /** The chase is over: it thunders past and breaks. */
  finish(s: number): void {
    if (this.over >= 0) return;
    this.over = 0;
    this.burst = false;
    this.from = { s: s - 13, x: 1.5, y: this.height(s - 13, 0) };
  }

  /** Strength of the trembling of the ground, 0 to 1. */
  update(dt: number, s: number): number {
    const { ball, dust, c } = this;
    const { path } = c.land;
    const near = s > this.start.s - 130 && s < this.end + 160;
    this.group.visible = near;
    if (!near) return 0;
    if (this.rolls >= 0) this.rolls += dt;
    this.radius = grownTo(Math.max(0, this.rolls - 1.2));
    this.guard(dt);
    let shake = 0;
    if (this.over >= 0) {
      shake = this.crash(dt);
    } else if (this.rolls < 0) {
      this.place(ball, this.start.s, this.start.x, 1.9);
      dust.power = 0;
    } else {
      // From the edge of the track onto the track. There the one that chases her takes over.
      const t = this.rolls;
      const k = smooth(0, 1.5, t);
      const at = this.start.s + 11 * t ** 1.5;
      ball.visible = t < 1.7;
      this.turn += (dt * 11) / this.radius;
      this.place(ball, at, lerp(this.start.x, 0, k), this.radius);
      ball.rotation.set(this.turn, -path.heading(at) + Math.PI, 0, 'YXZ');
      dust.power = ball.visible ? k : 0;
      dust.mesh.position.copy(ball.position).setY(ball.position.y - this.radius);
      dust.resize(this.radius, 1.2, this.radius, 0.8);
    }
    return shake;
  }

  private place(what: THREE.Object3D, s: number, x: number, r: number, hop = 0): void {
    this.c.land.path.point(s, x, 0, what.position);
    what.position.y = this.height(s, x) + r * 0.94 + hop;
    what.scale.setScalar(r);
  }

  /** Over her head, into the slope beside the way, and there it breaks. */
  private crash(dt: number): number {
    const { ball, dust, v, puffs, c, from } = this;
    this.over += dt;
    const t = this.over;
    const long = 1.75;
    const r = this.radius;
    const k = Math.min(1, t / long);
    const at = from.s + 47 * k;
    const x = from.x - 21 * k ** 1.8;
    if (!this.burst) {
      ball.visible = true;
      this.turn += (dt * 24) / r;
      this.place(ball, at, x, r, 9.5 * Math.sin(Math.PI * Math.min(1, k * 1.25)) * (k < 0.8 ? 1 : 0));
      ball.rotation.set(this.turn, -c.land.path.heading(at) + Math.PI + 0.4, 0, 'YXZ');
      dust.power = 0.8;
      dust.resize(r, r * 0.8, r, r * 0.4);
      dust.mesh.position.copy(ball.position).setY(ball.position.y - r);
      if (k < 1) return 0.35 + 0.4 * k;
      this.burst = true;
      ball.visible = false;
      v.copy(ball.position).setY(ball.position.y - r * 0.6);
      for (const [count, size, spread, up, gravity] of [[90, 4.2, 15, 9, 5], [80, 2.4, 22, 16, 11], [60, 1.2, 26, 22, 16]] as const) puffs.burst({ position: v, count, size, radius: r * 0.7, spread, up, life: 2.6, gravity });
      this.wreck.visible = true;
      this.wreck.position.copy(ball.position).setY(ball.position.y - r);
      c.sound('snowball_crash');
      return 1;
    }
    dust.power = Math.max(0, 0.8 - (t - long) * 0.6);
    const settle = smooth(long, long + 0.5, t);
    this.wreck.scale.set(0.6 + 0.4 * settle, 0.3 + 0.7 * settle, 0.6 + 0.4 * settle);
    return Math.max(0, 0.8 - (t - long) * 1.2);
  }

  /** Two hunters: first they are proud, then they run after it, and in the end they sit in the snow. */
  private guard(dt: number): void {
    const { path } = this.c.land;
    this.men.forEach((man, i) => {
      const { body, pose } = man;
      const t = this.rolls;
      pose.t += dt;
      let { s, x } = man;
      let turn = 0;
      if (this.over >= 0 && this.burst) {
        // They have come down with the ball.
        const side = i ? 1 : -1;
        const { x: wx, z: wz, y } = this.wreck.position;
        body.root.position.set(wx + side * 2.6, y + 0.9, wz + 2.4);
        body.root.rotation.y = -path.heading(this.end) + side * 0.4;
        this.mood(pose, 'dizzy');
        body.root.visible = true;
        body.update(dt, pose);
        return;
      }
      body.root.visible = this.over < 0 && t < 5;
      if (!body.root.visible) return;
      if (t < 0) {
        // Both hands on the greatest ball in the world.
        this.mood(pose, i ? 'wait' : 'look');
        pose.look = 0.3 * Math.sin(pose.t * 1.3);
        turn = (i ? 1 : -1) * 0.5 * Math.PI;
      } else {
        this.mood(pose, t < 0.7 ? 'notice' : 'chase');
        const gone = Math.max(0, t - 0.8 - i * 0.35) * 8.6;
        s += gone;
        x = lerp(x, (i ? 1 : -1) * 1.5, Math.min(1, gone / 12));
        pose.speed = gone > 0 ? 8.6 : 0;
        turn = gone > 0 ? Math.PI : (i ? 0.7 : -0.7) * Math.PI;
      }
      path.point(s, x, 0, body.root.position);
      body.root.position.y = this.height(s, x);
      body.root.rotation.y = -path.heading(s) + turn;
      body.update(dt, pose);
    });
  }

  private mood(pose: FoePose, mode: FoePose['mode']): void {
    if (pose.mode === mode) return;
    pose.mode = mode;
    pose.t = 0;
    pose.speed = 0;
  }

  dispose(): void {
    this.dust.dispose();
    for (const { body } of this.men) body.dispose();
  }
}

/** The cap of the postwoman, as it looks out of a snowdrift. */
export function lostCap(): THREE.Group {
  const root = new THREE.Group();
  const navy = tone('#1f3a7a');
  const outline: [number, number][] = [[0, 0.52], [0.12, 0.54], [0.2, 0.62], [0.32, 0.68], [0.42, 0.6], [0.48, 0.3], [0.49, 0.02]];
  root.add(part(join([turned([0, 0, 0], outline, (i, _a, p, out) => mottled(out, navy, p, 0.06, 3).multiplyScalar(i < 2 ? 0.8 : 1), { sides: 24 }), bough([[-0.44, 0.06, 0.34], [0, 0, 0.72], [0.44, 0.06, 0.34]] satisfies Vec[], () => 0.09, (_t, _a, _p, out) => out.copy(tone('#101a38')), { sides: 7, rows: 12, rough: 0, flat: 0.5 })]), 'cloth'));
  root.add(part(join([turned([0, 0.24, 0.62], [[-0.12, 0.01], [0, 0.12], [0.12, 0.01]], (_i, _a, _p, out) => out.copy(tone('#ffc21a')), { sides: 10 }), turned([0, 0.1, 0], [[-0.035, 0.55], [0, 0.565], [0.035, 0.55]], (_i, _a, _p, out) => out.copy(tone('#ffc21a')), { sides: 24 })]), 'gold'));
  return root;
}
