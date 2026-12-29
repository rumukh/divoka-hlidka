import * as THREE from 'three';

import { type Danger, instances, newInstance, placeDanger } from '../../../round/dangers';
import { type Offset, offset, type Solid } from '../../../round/land';
import { type Point, type Tone, tones } from '../../mesher';
import { place } from '../../place';
import { clockFace, SAND } from './station-house';
import { type Bench, BRASS, forged, IRON, lattice, made, NAVY, pillow, PLANK, RED, ring, rod, spoked, WHITE } from './station-kit';
import { type Site, spot } from './station-site';
import { Warning } from './station-track';

/** Large machines that move: the turntable, the barrier that is a bridge, the hands of the clock, and the arm of the water tower. */

const AMBER = tones('#f0b02e', '#23242e');
const o: Offset = { s: 0, x: 0, y: 0 };

/** Which part of its way something has gone that waits for a signal: 0 to 1. */
function progress(solid: Solid, now: number): number {
  const { call, wheel, move } = solid;
  if (!call || wheel || move) return 0;
  offset(solid, now, o);
  const goal = Math.hypot(call.s ?? 0, call.x ?? 0, call.y ?? 0);
  return goal > 0 ? Math.hypot(o.s, o.x, o.y) / goal : 0;
}

function boards(b: Bench, halfX: number, z0: number, z1: number, y: number): void {
  const count = Math.max(1, Math.round((z0 - z1) / 0.8));
  for (let i = 0; i < count; i++) pillow(b.of('wood'), [0, y - 0.1, z0 - ((i + 0.5) * (z0 - z1)) / count], [halfX * 2, 0.2, (z0 - z1) / count - 0.04], 0.04, PLANK[(i * 3) % 4] as Tone, { fine: 1 });
}

/** A bridge that turns in a round pit. */
function turntable(radius: number, wide: number): THREE.Group {
  return made((b) => {
    const m = b.of('metal');
    boards(b, wide / 2, radius, -radius, 0.2);
    for (const side of [-1, 1]) {
      pillow(m, [side * (wide / 2 + 0.08), 0.16, 0], [0.34, 0.32, radius * 2], 0.06, AMBER[0] as Tone, { fine: 1 });
      for (let z = -radius + 1; z < radius; z += 2) pillow(m, [side * (wide / 2 + 0.09), 0.18, z], [0.36, 0.32, 0.9], 0.05, AMBER[1] as Tone, { fine: 1 });
      lattice(m, [side * (wide / 2 - 0.2), -0.1, radius - 0.4], [side * (wide / 2 - 0.2), -0.1, -radius + 0.4], 1.7, NAVY[0] as Tone, 0.24);
      m.quad([[side * 1.5 - 0.1, 0.23, radius], [side * 1.5 + 0.1, 0.23, radius], [side * 1.5 + 0.1, 0.23, -radius], [side * 1.5 - 0.1, 0.23, -radius]], IRON[2] as Tone, 1.4);
      for (const z of [-radius + 1.6, radius - 1.6]) spoked(b, [side * 1.3, -1.72, z], 0.62, 0.3, RED, IRON[2] as Tone, 6);
    }
    // Beside the bridge hangs the little house of the man who turns it.
    const [x, z] = [wide / 2 + 1.7, radius * 0.66];
    pillow(b.of('wood'), [x, 1.2, z], [2.7, 2.6, 2.9], 0.12, tones('#2f6a58')[0] as Tone, { fine: 1 });
    for (const [dx, dz] of [[0, 1.46], [0, -1.46], [1.36, 0], [-1.36, 0]] as const) {
      const wideX = dx === 0 ? 0.9 : 0;
      const wideZ = dz === 0 ? 0.9 : 0;
      const sign = dx + dz > 0 ? 1 : -1;
      const corner = (k: number, y: number): Point => [x + dx + (dz !== 0 ? k * wideX * sign : 0), y, z + dz - (dx !== 0 ? k * wideZ * sign : 0)];
      b.of('window').quad([corner(-1, 1.2), corner(1, 1.2), corner(1, 2.3), corner(-1, 2.3)], new THREE.Color('#ffc468'));
    }
    pillow(b.of('metal'), [x, 2.7, z], [3.3, 0.34, 3.5], 0.14, NAVY[0] as Tone, { fine: 1 });
    b.of('glow').ball(x, 3.3, z, 0.34, new THREE.Color('#ffb03a'), 12, 9);
    b.of('gold').lathe([x, 3.5, z], [0, 1, 0], [[0, 0.4], [0.24, 0.1]], 10, BRASS[1] as Tone);
    pillow(m, [x, -0.3, z], [3, 0.4, 3.2], 0.08, NAVY[1] as Tone, { fine: 1 });
  });
}

/** The arm of the barrier: striped, with boards on it. It turns around the origin and points along the way. */
function barrier(long: number, wide: number): THREE.Group {
  return made((b) => {
    boards(b, wide / 2, 0.6, -long, 0);
    const m = b.of('wood');
    const count = Math.round(long / 2.1);
    for (const side of [-1, 1]) {
      for (let i = 0; i < count; i++) pillow(m, [side * (wide / 2 + 0.06), -0.2, -((i + 0.5) * long) / count], [0.3, 0.56, long / count], 0.05, i % 2 ? WHITE : RED, { fine: 1 });
      for (let i = 1; i < count; i += 3) b.of('glow').ball(side * (wide / 2 + 0.06), 0.24, -(i * long) / count, 0.2, new THREE.Color('#ff4030'), 10, 7);
    }
    pillow(m, [0, -0.34, -long / 2], [wide * 0.5, 0.3, long], 0.06, WHITE, { fine: 1 });
    // The weight at its short end.
    for (const side of [-1, 1]) b.of('metal').beam([side * wide * 0.36, -0.1, 0.4], [side * wide * 0.36, -0.1, 3.4], 0.34, 0.4, IRON[0] as Tone);
    pillow(b.of('metal'), [0, -0.1, 3.4], [wide * 1.1, 1.3, 1.5], 0.2, IRON[1] as Tone);
    b.of('gold').lathe([-wide / 2 - 0.6, -0.1, 0], [1, 0, 0], [[0, 0.01], [0, 0.44], [wide + 1.2, 0.44], [wide + 1.2, 0.01]], 14, BRASS[0] as Tone);
  });
}

/** Both hands of the great clock. They point up and down and turn around the origin. */
function clockHands(reach: number, wide: number): THREE.Group {
  return made((b) => {
    const w = wide / 2;
    for (const dir of [1, -1]) {
      const m = b.of('metal');
      // Their broad side looks at whoever comes, and is above when they lie.
      pillow(m, [0, dir * reach * 0.5, -0.3], [wide, reach, 0.56], 0.1, NAVY[0] as Tone, { fine: 1 });
      for (const side of [-1, 1]) pillow(b.of('gold'), [side * (w - 0.1), dir * reach * 0.5, -0.26], [0.26, reach, 0.6], 0.06, BRASS[1] as Tone, { fine: 1 });
      for (let i = 1; i < 6; i++) pillow(b.of('gold'), [0, (dir * reach * i) / 6, 0], [wide - 0.5, 0.16, 0.06], 0.03, BRASS[0] as Tone, { fine: 1 });
      // The point.
      const first = m.size;
      for (const [x, y] of [[-w * 1.5, reach], [w * 1.5, reach], [0, reach + 3.4]] as const) m.vertex(x, dir * y, 0, 0, 0, 1, x, y, NAVY[2] as Tone);
      for (const [x, y] of [[-w * 1.5, reach], [w * 1.5, reach], [0, reach + 3.4]] as const) m.vertex(x, dir * y, -0.56, 0, 0, -1, x, y, NAVY[2] as Tone);
      const [i, j, k] = dir > 0 ? [0, 1, 2] : [0, 2, 1];
      m.triangle(first + i, first + j, first + k);
      m.triangle(first + 3 + i, first + 3 + k, first + 3 + j);
      b.of('gold').tube([[-w * 1.5, dir * reach, -0.28], [w * 1.5, dir * reach, -0.28], [0, dir * (reach + 3.4), -0.28]], 0.16, 7, BRASS[1] as Tone, { closed: true });
    }
    b.of('gold').lathe([0, 0, 0.1], [0, 0, -1], [[0, 0.01], [0, 1.5], [0.7, 1.6], [0.72, 0.01]], 24, BRASS[0] as Tone);
  });
}

/** The arm of the water tower: a pipe as thick as a barrel with a path of boards on it. It points to +Z. */
function spout(long: number): THREE.Group {
  return made((b) => {
    boards(b, 1.6, long, 0.6, 0);
    const m = b.of('metal');
    for (const side of [-1, 1]) pillow(b.of('gold'), [side * 1.62, -0.08, long / 2 + 0.3], [0.16, 0.3, long - 0.6], 0.05, BRASS[0] as Tone, { fine: 1 });
    m.tube([[0, -1.7, 0], [0, -1.5, 3], [0, -1.35, long * 0.6], [0, -1.35, long - 0.9], [0, -1.8, long], [0, -2.8, long + 0.3]], 1.05, 18, NAVY[0] as Tone);
    for (const z of [2.4, long * 0.4, long * 0.7, long - 1.4]) b.of('gold').lathe([0, -1.4, z], [0, 0, 1], [[-0.24, 1.08], [-0.2, 1.24], [0.2, 1.24], [0.24, 1.08]], 20, BRASS[1] as Tone);
    b.of('claw').lathe([0, -2.6, long + 0.28], [0, -1, 0.06], [[0, 0.96], [0.5, 1.06], [1, 0.9], [1.5, 1.02], [2, 0.84], [2.6, 0.92], [3.2, 0.74]], 16, tones('#6a3f28')[0] as Tone);
    for (let z = 1.4; z < long; z += 2.6) m.beam([-1.5, -0.24, z], [1.5, -0.24, z], 0.2, 0.24, NAVY[1] as Tone, 0.03);
    // It turns on a pillar.
    m.lathe([0, -18, 0], [0, 1, 0], [[0, 1.7], [1, 1.7], [1.3, 1.05], [15.2, 0.9], [15.4, 1.5], [16, 1.5], [16.2, 1.1], [17.7, 1.2]], 18, NAVY[0] as Tone);
    b.of('gold').lathe([0, -1.7, 0], [0, 1, 0], [[-0.6, 1.24], [-0.4, 1.4], [0.6, 1.4], [0.8, 1.24]], 20, BRASS[2] as Tone);
    const wheel = ring(16, (a) => [Math.cos(a) * 0.9 - 1.7, -8 + Math.sin(a) * 0.9, 1.2]);
    m.tube(wheel, 0.1, 6, RED, { closed: true });
    for (const a of [0, 1.05, 2.1]) rod(m, [-1.7 + Math.cos(a) * 0.9, -8 + Math.sin(a) * 0.9, 1.2], [-1.7 - Math.cos(a) * 0.9, -8 - Math.sin(a) * 0.9, 1.2], 0.07, RED, 5);
  });
}

export class Machines {
  readonly group = new THREE.Group();
  private readonly table: { root: THREE.Group; solid: Solid } | null = null;
  private readonly arms: { root: THREE.Group; solid: Solid; pose(k: number, heading: number, now: number): void }[] = [];

  constructor(private readonly site: Site) {
    const { land, shadow } = site;
    const add = (root: THREE.Group): THREE.Group => {
      shadow?.add(root);
      this.group.add(root);
      return root;
    };
    const wheel = land.solids.find((solid) => solid.wheel?.flat);
    if (wheel) {
      const root = add(turntable(20.7, wheel.halfX * 2));
      place(root, land.path, wheel.s, wheel.x, wheel.top - 0.2);
      this.table = { root, solid: wheel };
    }
    /** Whatever turns when a signal is given: `at`: place of its joint. */
    const arm = (signal: string, root: THREE.Group, at: (first: Solid) => readonly [s: number, x: number, y: number], pose: (root: THREE.Group, k: number, heading: number, now: number) => void): void => {
      const solid = land.solids.find((each) => each.call?.signal === signal);
      if (!solid) return;
      add(root);
      const [s, x, y] = at(solid);
      spot(land, s, x, y, root.position);
      const heading = land.path.heading(s);
      this.arms.push({ root, solid, pose: (k, _heading, now) => pose(root, k, heading, now) });
    };
    arm('barrier', barrier(18.2, 3), (each) => [each.s - 2.4, each.x, each.top + (each.call?.y ?? 0)], (root, k, heading) => root.rotation.set((1 - k) * 1.5, -heading, 0, 'YXZ'));
    arm('clock', clockHands(13.7, 3.2), (each) => [each.s, each.x, each.top - Math.abs(each.call?.y ?? 0)], (root, k, heading) => root.rotation.set((-k * Math.PI) / 2, -heading, 0, 'YXZ'));
    arm('spout', spout(17.6), (each) => [each.s, 0, each.top], (root, k, heading, now) => root.rotation.set(0, -heading + (Math.PI / 2) * (1 - k) + (1 - k) * 0.03 * Math.sin(now * 0.9), 0));
  }

  update(s: number, now: number): void {
    if (this.table) {
      const { root, solid } = this.table;
      const { wheel } = solid;
      root.visible = Math.abs(solid.s - s) < 170;
      if (wheel) root.rotation.y = -this.site.land.path.heading(solid.s) - (now / wheel.period + (wheel.phase ?? 0)) * Math.PI * 2 * (wheel.flat ?? 1);
    }
    for (const { root, solid, pose } of this.arms) {
      root.visible = Math.abs(solid.s - s) < 190;
      if (root.visible) pose(progress(solid, now), 0, now);
    }
  }
}

/** The round pit around the turntable, and the pavement with a round hole in it. */
export function pit(site: Site, s: number, radius: number, deep: number, plate: (rows: readonly (readonly THREE.Vector3[])[]) => void): void {
  const { land } = site;
  const y = land.ground(s) + deep;
  const n = 72;
  const at = (a: number, r: number, high: number): THREE.Vector3 => spot(land, s + Math.cos(a) * r, Math.sin(a) * r, high);
  // Out to a rectangle as long as the pit and much wider.
  const rows = Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const [c, q] = [Math.cos(a), Math.sin(a)];
    const far = Math.min((radius + 0.5) / Math.max(Math.abs(c), 1e-4), 92 / Math.max(Math.abs(q), 1e-4));
    return [radius, radius + (far - radius) * 0.35, far].map((r) => at(a, Math.max(r, radius), y + 0.015));
  });
  plate(rows);
  const b = made((p) => {
    const wall = p.of('stone');
    for (let i = 0; i < n; i++) {
      const [a, c] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      const v = (angle: number, r: number, high: number): Point => at(angle, r, y + high).toArray() as unknown as Point;
      wall.quad([v(a, radius + 0.05, -deep - 0.2), v(c, radius + 0.05, -deep - 0.2), v(c, radius + 0.05, -0.1), v(a, radius + 0.05, -0.1)], SAND[1] as Tone, [0.6, 0.6, 0.95, 0.95], [i * 1.83, 0]);
      wall.quad([v(a, radius - 0.1, 0.06), v(c, radius - 0.1, 0.06), v(c, radius + 0.7, 0.05), v(a, radius + 0.7, 0.05)], SAND[2] as Tone, 1);
      wall.quad([v(a, radius - 0.1, -0.3), v(c, radius - 0.1, -0.3), v(c, radius - 0.1, 0.06), v(a, radius - 0.1, 0.06)], SAND[2] as Tone, 0.9);
      // A round rail on the ground of the pit.
      p.of('metal').beam(v(a, radius - 1.7, -deep + 0.2), v(c, radius - 1.7, -deep + 0.2), 0.3, 0.3, IRON[2] as Tone, 0.04);
      if (i % 2 === 0) p.of('wood').beam(v(a, radius - 2.7, -deep + 0.03), v(a, radius - 0.7, -deep + 0.03), 0.6, 0.24, tones('#5b4638')[0] as Tone, 0.04);
    }
    p.of('gold').lathe([...(spot(land, s, 0, y - deep).toArray() as [number, number, number])], [0, 1, 0], [[0, 2.2], [0.3, 2.1], [0.6, 1.2], [deep - 1.9, 1.1]], 20, BRASS[2] as Tone);
  });
  site.still(b, s - radius, s + radius);
}

/** The dial beside the hands of the great clock. It looks to the right side of the way. */
export function dial(site: Site, s: number, x: number, y: number, r: number): void {
  const { assets, land } = site;
  const model = forged(assets, 'st_dial', (b) => {
    clockFace(b, [0, 0, 0], r, 6);
    const m = b.of('metal');
    // Its frame stands on two columns, and a stone below carries it.
    for (const side of [-1, 1]) {
      m.beam([side * r * 0.86, -y, -0.6], [side * r * 0.86, r * 0.2, -0.6], 0.9, 0.9, NAVY[0] as Tone, 0.1);
      m.tube([[side * r * 0.86, -r * 0.7, -0.6], [side * r * 0.5, -r * 1.02, -0.6], [0, -r * 1.12, -0.6]], 0.34, 8, BRASS[2] as Tone);
    }
    m.lathe([0, 0, -0.7], [0, 0, 1], [[0, 0.01], [0, r * 1.17], [0.7, r * 1.17]], 40, NAVY[1] as Tone);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      b.of('glow').ball(Math.sin(a) * r * 1.09, Math.cos(a) * r * 1.09, 0.5, 0.26, new THREE.Color('#ffc46a'), 8, 6);
    }
  });
  site.put(model, s, x, land.ground(s) + y, -land.path.heading(s) + Math.PI / 2);
  // The axle that carries the hands.
  const axle = made((b) => {
    b.of('gold').lathe([0, 0, 0], [1, 0, 0], [[0, 0.5], [2 - x, 0.5]], 16, BRASS[0] as Tone);
  });
  place(axle, land.path, s, x, land.ground(s) + y);
  site.still(axle, s - 2, s + 2);
}

const trial = newInstance();

/** Trains that cross the way: lamps, a bell and a trembling ground, before one can see them. */
export class Crossings {
  readonly group = new THREE.Group();
  /** How much the ground trembles where she is. */
  shake = 0;
  private readonly all: { d: Danger; signs: Warning[]; ringing: boolean; light: THREE.Vector3 | null }[] = [];

  constructor(
    private readonly site: Site,
    dangers: readonly Danger[],
    private readonly sound: (id: string, options?: { gain?: number }) => void,
  ) {
    const { land } = site;
    for (const d of dangers) {
      if (!['shunter', 'goods', 'express'].includes(d.look)) continue;
      const w = land.width(d.s);
      const signs = [-1, 1].map((side) => new Warning(site, d.s - d.size[0] - 2.2, side * (w - 1.2), -land.path.heading(d.s), `${d.id}${side}`));
      for (const { root } of signs) this.group.add(root);
      this.all.push({ d, signs, ringing: false, light: null });
    }
  }

  /** In how many seconds a train is in the middle of the way; 99 = not soon. */
  private wait(d: Danger, now: number): number {
    const reach = d.size[1] + this.site.land.width(d.s);
    for (let t = 0; t < 2.8; t += 0.35) for (let i = 0; i < instances(d); i++) if (placeDanger(d, i, now + t, this.site.land, trial) && Math.abs(trial.x) < reach) return t;
    return 99;
  }

  update(s: number, now: number): void {
    this.shake = 0;
    for (const each of this.all) {
      const { d, signs } = each;
      const near = Math.abs(d.s - s) < 90;
      const wait = near ? this.wait(d, now) : 99;
      const on = wait < 2.8;
      for (const sign of signs) {
        sign.root.visible = d.s > s - 40 && d.s < s + 150;
        sign.update(on, now);
      }
      if (!near) continue;
      if (on && !each.ringing && Math.abs(d.s - s) < 60) this.sound(d.look === 'express' ? 'train_pass' : 'train_horn', { gain: Math.max(0.15, 1 - Math.abs(d.s - s) / 60) * 0.7 });
      each.ringing = on;
      if (on) this.shake = Math.max(this.shake, (1 - wait / 2.8) * Math.max(0, 1 - Math.abs(d.s - s) / 44) * (d.look === 'express' ? 0.55 : 0.32));
    }
  }
}

/** Seconds between two whistles, and how far ahead something is when the engine warns of it. */
const PAUSE = 4.5;
const WARN = [36, 74] as const;

/** The engine of the mail train whistles before a low bridge, and before branches when she is not in the middle of the roof. It puffs as fast as it goes. */
export class Whistle {
  private readonly all: readonly Danger[];
  private quiet = 0;
  private puff = 0;

  constructor(
    private readonly site: Site,
    dangers: readonly Danger[],
    private readonly sound: (id: string, options?: { gain?: number; rate?: number }) => void,
  ) {
    this.all = dangers.filter((d) => d.look === 'signalbar' || d.look === 'branch');
  }

  /** `share`: how much of its speed the train has. */
  update(dt: number, s: number, x: number, now: number, share: number): void {
    this.quiet = Math.max(0, this.quiet - dt);
    this.puff += dt * (1 + 3 * share);
    if (this.puff > 1) {
      this.puff %= 1;
      this.sound('steam_puff', { gain: 0.1 + 0.08 * share, rate: 0.9 + 0.25 * share });
    }
    if (this.quiet > 0) return;
    for (const d of this.all) {
      if (d.look === 'branch' && Math.sign(d.x) * x < 0.9) continue;
      for (let i = 0; i < instances(d); i++) {
        if (!placeDanger(d, i, now, this.site.land, trial)) continue;
        const ahead = trial.s - s;
        if (ahead < WARN[0] || ahead > WARN[1]) continue;
        this.quiet = PAUSE;
        this.sound('train_horn', { gain: 0.5, rate: 1.25 });
        return;
      }
    }
  }
}
