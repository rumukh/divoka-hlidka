import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import { RUNAWAY } from '../../game/levels/mine';
import type { Entity, FlightEvent } from '../../game/types';
import { lightShaft, mistField, waterfall } from '../air';
import { type Glow, glowField, Sparks } from '../effects';
import { G } from '../globals';
import { Mesher, type Point, tones } from '../mesher';
import { place } from '../place';
import { blendMood, type Mood, type SceneryContext } from '../scenery';
import { surface } from '../surface';
import { Cavern, growing, mood, type Part, type Room, standing } from './cavern';
import { Valley } from './valley';
import { BAY, bucket, CHAINS, crossing, frameFor, MINE, openMine, prop, timber, tooth, TRACK } from './works';

/** Flight 4: the old mine with its rails and carts, the captain's den, and the way out into the valley. */

interface Works extends Room {
  /** Timber frames that carry the roof. */
  timber: boolean;
  /** Rails along the floor, by their distance from the middle. */
  rails: readonly number[];
  colors: readonly string[];
  lampStep: number;
  crystals: number;
  drips: number;
  rocks: number;
}

const STONE = { rock: '#6c6880', rock2: '#363c62', vein: '#ffab3a', moss: '#5a4a52', mossy: 0.7 };
const AMBER = ['#ffb04a', '#ffa03a', '#ffc46a'] as const;
const dusk = (ambient: string, low: string, haze: number, exposure = 1.24): Mood => mood(ambient, low, haze, exposure, { ambientBottom: '#2a1c2c' });
const ROOMS: Record<string, Works> = {
  gallery: { ...STONE, margin: 3, roof: 2.8, floor: 1, flat: 1, timber: true, rails: [-4.4, 0, 4.4], colors: AMBER, lampStep: 24, crystals: 0.35, drips: 0.15, rocks: 0.3, mood: dusk('#3c4680', '#141a44', 0.0098) },
  yard: { ...STONE, margin: 17, roof: 15, floor: 2.6, flat: 1, timber: false, rails: [-4.4, 4.4], colors: [...AMBER, '#4aa8ff'], lampStep: 21, crystals: 1, drips: 0.7, rocks: 0.8, mood: dusk('#5468ac', '#1f2c62', 0.0074, 1.3) },
  jaws: { ...STONE, margin: 5, roof: 5, floor: 3.4, rock: '#76708c', rock2: '#3c4068', vein: '#ffc04a', timber: false, rails: [], colors: AMBER, lampStep: 19, crystals: 2, drips: 0.6, rocks: 0.7, mood: dusk('#5a60a0', '#222a60', 0.0088, 1.3) },
  bridges: { ...STONE, margin: 42, roof: 34, floor: 46, vein: '#3a8cff', timber: false, rails: [], colors: ['#4aa8ff', '#5a7cff', '#38e0ff', '#ffb04a'], lampStep: 30, crystals: 1.4, drips: 1.2, rocks: 0.5, mood: dusk('#4460b4', '#152260', 0.0052, 1.32) },
  drill: { ...STONE, margin: 7, roof: 6.5, floor: 2.4, flat: 1, rock: '#6a6474', timber: false, rails: [], colors: ['#ffa03a', '#ff8a3a', '#ffc46a'], lampStep: 20, crystals: 0.2, drips: 0.2, rocks: 0.4, mood: dusk('#5c5a90', '#2c244c', 0.009, 1.28) },
  den: { ...STONE, margin: 5, roof: 4.6, floor: 1.4, flat: 1, vein: '#ff8a3a', timber: true, rails: [-7], colors: ['#ffb04a', '#ff9a3a', '#ff7a4a'], lampStep: 18, crystals: 0.3, drips: 0.1, rocks: 0.3, mood: dusk('#54487c', '#2c1a40', 0.0084, 1.26) },
  gate: { ...STONE, margin: 14, roof: 13, floor: 2.4, flat: 1, timber: false, rails: [], colors: ['#ffb04a', '#ffc46a', '#7fb4ff'], lampStep: 18, crystals: 0.9, drips: 0.8, rocks: 0.7, mood: dusk('#4a5a98', '#202c60', 0.0074, 1.26) },
  exit: { margin: 4, roof: 4, rock: '#8c94c8', rock2: '#5a6cb0', vein: '#9fd0ff', timber: false, rails: [], colors: ['#7fb4ff', '#bcd8ff'], lampStep: 30, crystals: 0.7, drips: 0.8, rocks: 0.4, mood: mood('#6a88dc', '#4464b8', 0.0078, 1.2) },
  valley: { margin: 4, roof: 4, rock: '#8c94c8', rock2: '#5a6cb0', vein: '#9fd0ff', timber: false, rails: [], colors: ['#bcd8ff'], lampStep: 999, crystals: 0, drips: 0, rocks: 0, mood: Valley.MOOD },
};

/** The rails of the runaway cart lie so far below the corridor of its hall. */
const RAIL = 0.45;

interface Turning {
  object: THREE.Object3D;
  s: number;
  speed: number;
}

export class MineScenery extends Cavern {
  private readonly sparks = new Sparks(1300);
  private readonly turning: Turning[] = [];
  private readonly sheets: { object: THREE.Object3D; from: number; to: number }[] = [];
  private readonly swinging: { e: Entity; object: THREE.Object3D; chain: number }[] = [];
  private readonly shapes = new Map<string, THREE.Object3D>();
  private readonly far: { mesh: THREE.Mesh; part: Part; x: number; y: number; speed: number; at: number }[] = [];
  /** The runaway cart: its part of the way, how far it is, and what became of it. */
  private readonly runaway: { root: THREE.Object3D; halo: THREE.Object3D; part: Part | null; at: number; state: 'off' | 'runs' | 'flies' | 'gone'; t: number; v: THREE.Vector3; spill: number };
  /** The way out: where the rock ends and the valley begins. */
  private readonly mouth: number;
  private readonly valley: Valley | null = null;
  private readonly fall: ReturnType<typeof waterfall> | null = null;
  private opened = 0;
  private quake = 0;
  private readonly w = new THREE.Vector3();

  constructor(context: SceneryContext) {
    const { sections } = context.level;
    const last = sections.length - 1;
    const open = sections[last]?.zone === 'valley' ? (context.path.starts[last] as number) : -1;
    super(context, ROOMS, 'gallery', open >= 0 ? { mouth: open } : { beyond: 130 });
    this.mouth = open >= 0 ? open : Infinity;
    openMine(context.assets);
    const rng = new Random('mine');
    this.decorate(rng);
    for (const part of this.parts('gallery', 'den')) this.tunnel(part, rng);
    for (const part of this.parts('yard', 'gate')) this.yard(part, rng);
    for (const part of this.parts('den')) this.loot(part, rng);
    for (const part of this.parts('drill')) this.engine(part, rng);
    const halls = this.parts('bridges');
    for (const part of halls) this.hall(part, rng);
    this.air(rng);
    this.runaway = this.cart(halls[0] ?? null);
    this.group.add(this.sparks.mesh);
    if (open >= 0) {
      this.fall = waterfall(46, 46);
      this.at(open, 0, 22, this.fall.position);
      this.fall.rotation.y = -context.path.heading(open);
      this.group.add(this.fall);
      this.valley = new Valley(context, open);
      this.group.add(this.valley.group);
      this.moonAt(open + 60, 15, 17);
    }
    this.finish();
    context.sky.mesh.visible = false;
  }

  private look(s: number): Works {
    return this.room(Math.min(s, this.c.path.length - 1)) as Works;
  }

  /** Matrix of something that lies along the way at a place; `turn`: around its own height. */
  private along(s: number, x: number, y: number, turn = 0, scale = 1): THREE.Matrix4 {
    place(helper, this.c.path, s, x, y);
    if (turn) helper.rotateY(turn);
    helper.scale.setScalar(scale);
    helper.updateMatrix();
    return helper.matrix.clone();
  }

  // ------------------------------------------------------------------------------- building

  private decorate(rng: Random): void {
    const end = this.mouth < Infinity ? this.mouth - 12 : this.c.path.length + 60;
    const tone = new THREE.Color();
    let lampAt = 12;
    let side = 1;
    for (let s = 6; s < end; s += 3) {
      const look = this.look(s);
      const { width } = this.c.path.frame(s, this.frame);
      const large = look.margin > 30;
      if (rng.chance(0.34 * look.drips)) {
        const { p } = this.onWall(s, Math.PI / 2 + rng.range(-1.05, 1.05), 0.8);
        this.put(rng.pick(['stalactite_a', 'stalactite_b', 'stalactite_c']), s, large ? rng.range(1.2, 2.4) : rng.range(0.35, 0.85), standing(p, rng.range(0, 6.3)));
      }
      if (rng.chance(0.3 * look.rocks)) {
        const p = this.onFloor(s, (rng.chance(0.5) ? 1 : -1) * rng.range(width + 0.6, width + look.margin * 0.8), 0.3);
        this.put(rng.pick(['rock_a', 'rock_b', 'rock_c', 'rock_d']), s, large ? rng.range(1, 3) : rng.range(0.45, 1.1), standing(p, rng.range(0, 6.3)));
      }
      if (rng.chance(0.22 * look.crystals)) {
        const { p, out } = this.onWall(s, rng.chance(0.65) ? -Math.PI / 2 + (rng.chance(0.5) ? 1 : -1) * rng.range(0.8, 1.8) : rng.range(0, Math.PI), 0.45);
        tone.set(rng.pick(look.colors));
        this.put(rng.pick(['crystal_a', 'crystal_b', 'crystal_c', 'crystal_d', 'crystal_d']), s, large ? rng.range(1.4, 3.4) : rng.range(0.4, 0.95), growing(p, out, rng.range(0, 6.3)), tone);
      }
      // Where no timber carries lamps, crystals and ore light the way.
      if (s > lampAt && !look.timber) {
        lampAt = s + look.lampStep * rng.range(0.8, 1.2);
        side = -side;
        const { p, out } = this.onWall(s, -Math.PI / 2 + side * rng.range(0.95, 1.6), 0.2);
        const color = rng.pick(look.colors);
        tone.set(color);
        const scale = this.put(rng.pick(['crystal_b', 'crystal_c']), s, large ? rng.range(2, 3.6) : rng.range(0.7, 1.1), growing(p, out, rng.range(0, 6.3)), tone) || 0.4;
        this.lamp(p.clone().addScaledVector(out, 3.2 * scale), color, large ? 54 : 26, 1.3, 0.1, 8 * scale);
      }
    }
  }

  /** Places where carts cross the way: no timber may stand there. */
  private crossings(part: Part): { s: number; y: number; wide: number; radius: number; high: number }[] {
    return (part.section.spawn ?? []).flatMap((spawn) => (spawn.kind === 'ball' && spawn.cross && spawn.look === 'minecart' ? [{ s: part.from + spawn.at, y: spawn.y - spawn.radius, wide: Math.abs(spawn.x), radius: spawn.radius, high: spawn.cross.high ?? 0 }] : []));
  }

  private track(from: number, to: number, x: number): void {
    for (let s = from + TRACK / 2, k = 0; s <= to; s += TRACK, k++) {
      const { height } = this.c.path.frame(s, this.frame);
      this.scatter.add(MINE.tracks[(k * 7) % 5 > 2 ? 1 : 0] as string, s, this.along(s, x, -height - 0.04, (k * 3) % 4 > 1 ? Math.PI : 0));
    }
  }

  /** A tunnel with timber, planks, rails and lamps. */
  private tunnel(part: Part, rng: Random): void {
    const { path, assets } = this.c;
    const cuts = this.crossings(part);
    const { floor = 1, rails } = this.look(part.from + 1);
    for (const x of rails) this.track(part.from, part.to, x);
    let k = 0;
    for (let s = part.from + 5; s < part.to; s += BAY, k++) {
      if (cuts.some((c) => Math.abs(c.s - s) < 4.4)) continue;
      const { width, height } = path.frame(s, this.frame);
      const w = width + 1.3;
      const h = height + 0.7;
      const stand = this.along(s, 0, 0);
      for (let more = 0; more <= 3; more += 0.5) {
        const model = frameFor(assets, w + more, h + more, height + floor + 1);
        if (this.inTheWay(model, s, stand) > 0.3) continue;
        this.scatter.add(model, s, stand);
        break;
      }
      for (const side of [-1, 1]) {
        const middle = s + BAY / 2;
        // The loot of the captain lies where planks are missing.
        if (part.zone === 'den' && k % 2 === 0 && side === (k % 4 ? 1 : -1)) continue;
        if (middle > part.to - 3 || cuts.some((c) => Math.abs(c.s - middle) < 9)) continue;
        this.scatter.add(rng.pick(MINE.lagging), middle, this.along(middle, side * (path.frame(middle, this.frame).width + 2.1), -this.frame.height - floor, side > 0 ? 0 : Math.PI));
      }
      // Lamps left and right in turn, beside the way.
      const side = k % 2 ? 1 : -1;
      const kind = k % 3 === 0 ? 1 : 0;
      this.hang(s + 0.8, side * (width + 0.5), h + 0.5, kind);
    }
    for (const c of cuts) this.gangway(c);
  }

  private hang(s: number, x: number, y: number, kind: 0 | 1, power = 1.5): void {
    this.scatter.add(MINE.lamps[kind], s, this.along(s, x, y));
    this.lamp(this.at(s, x * 0.98, y - CHAINS[kind] - 0.7), AMBER[Math.abs(Math.round(s)) % 3] as string, 25, power, 0.12, 4.6);
  }

  /** Rails across the way, from one dark opening to the other; for carts that jump only a ramp at each side. */
  private gangway(c: { s: number; y: number; wide: number; high: number }): void {
    const { width } = this.c.path.frame(c.s, this.frame);
    const lay = (x: number, y: number, tilt: number): void => {
      place(helper, this.c.path, c.s, x, y);
      helper.rotateZ(tilt);
      helper.rotateY(Math.PI / 2);
      helper.scale.setScalar(1);
      helper.updateMatrix();
      this.scatter.add(MINE.tracks[0], c.s, helper.matrix);
    };
    if (c.high > 0) {
      // As steep as the path of the wheels.
      const height = (t: number): number => c.y + Math.sin(t * Math.PI) * c.high;
      for (const side of [-1, 1]) {
        for (const x of [c.wide - 1.2, c.wide - 4.6].filter((at) => at - 2 > width)) {
          const t0 = (c.wide - x - 1.9) / (2 * c.wide);
          const t1 = (c.wide - x + 1.9) / (2 * c.wide);
          const [y0, y1] = [height(Math.max(0, t0)), height(t1)];
          lay(side * x, (y0 + y1) / 2 - 0.05, -side * Math.atan2(y1 - y0, 3.8));
        }
      }
    } else for (let x = -c.wide + 2; x < c.wide; x += TRACK) lay(x, c.y - 0.03, 0);
    for (const side of [-1, 1]) {
      const matrix = this.along(c.s, side * (width + 2), c.y, -side * (Math.PI / 2));
      this.scatter.add(MINE.portal, c.s, matrix);
      this.lamp(this.at(c.s, side * (width + 1), c.y + 6.4), '#ff7a3a', 20, 1.3, 0.35, 5);
    }
  }

  /** A wide place between the tunnels: parked carts, crates, a hoist, and washing that hangs out to dry. */
  private yard(part: Part, rng: Random): void {
    const { path } = this.c;
    const { rails, floor = 2 } = this.look(part.from + 1);
    for (const x of rails) this.track(part.from, part.to, x);
    const tone = new THREE.Color();
    for (let s = part.from + 14, k = 0; s < part.to + 8; s += 27, k++) {
      const side = k % 2 ? 1 : -1;
      const { width, height } = path.frame(s, this.frame);
      const low = -height - floor;
      const x = side * (width + rng.range(4, 6));
      // A parked cart, and next to it what was unloaded.
      this.scatter.add('minecart', s, this.along(s, x, low, Math.PI / 2 + rng.range(-0.3, 0.3), 1.35));
      this.lamp(this.at(s, x, low + 4.6), '#8fb8ff', 17, 0.8, 0.05, 5);
      for (let i = 0; i < 4; i++) {
        const q = [x + side * (3.4 + (i % 2) * 1.8), i === 3 ? low + 1.64 : low, s + 1.5 + (i >> 1) * 1.9] as const;
        this.scatter.add(MINE.crate, q[2], this.along(q[2], q[0], q[1], rng.range(-0.2, 0.2), 1));
      }
      if (rng.chance(0.6)) this.heap(s + 9, side * (width + rng.range(4, 9)), low, rng.int(3, 6), rng);
      if (k === 1) this.scatter.add(MINE.sign, s - 8, this.along(s - 8, side * (width + 3.4), low, -side * 0.4, 1.15));
      // Posts with lamps on the other side.
      const y = height + 5;
      this.scatter.add(MINE.lamps[1], s + 12, this.along(s + 12, -side * (width + 2.4), y + 3, 0, 1.3));
      this.lamp(this.at(s + 12, -side * (width + 2.4), y + 3 - 1.3 * CHAINS[1] - 0.9), '#ffb04a', 32, 1.5, 0.08, 7);
      tone.set('#4aa8ff');
    }
    // The hoist, high at the side; its wheel turns slowly.
    const at = part.from + (part.to - part.from) * 0.72;
    const side = Math.round(part.from) % 2 ? 1 : -1;
    const { width, height } = path.frame(at, this.frame);
    const wheel = this.model(MINE.wheel);
    const holder = new THREE.Group();
    holder.add(wheel);
    place(holder, path, at, side * (width + 13), height + 2.5);
    this.group.add(holder);
    this.turning.push({ object: wheel, s: at, speed: 0.22 * side });
    if (this.c.assets.has('laundry_a')) {
      const line = part.from + (part.to - part.from) * 0.9;
      const f = path.frame(line, this.frame);
      const size = 0.95;
      this.scatter.add(Math.round(part.from) % 3 ? 'laundry_a' : 'laundry_b', line, this.along(line, -7 * size - side * (f.width + 4), f.height + 7.2, 0.12, size));
    }
  }

  /** Stolen lanterns, heaped up. */
  private heap(s: number, x: number, low: number, count: number, rng: Random, wide = 1): void {
    for (let i = 0; i < count; i++) {
      const row = i < Math.ceil(count * 0.65) ? 0 : 1;
      const size = rng.range(1.5, 2.1);
      this.scatter.add(rng.pick(['lantern_a', 'lantern_b']), s, this.along(s + rng.range(-1.5, 1.5) * (row ? 0.4 : 1), x + rng.range(-1.7, 1.7) * wide * (row ? 0.4 : 1), low + size * 1.2 + row * 1.7, rng.range(0, 6.3), size));
    }
    this.lamp(this.at(s, x, low + 2.4), '#ffc864', 20, 1.15, 0.12, 5.5);
  }

  /** The den of the captain is full of stolen light. */
  private loot(part: Part, rng: Random): void {
    const { floor = 1.4 } = this.look(part.from + 1);
    for (let s = part.from + 11, k = 0; s < part.to - 6; s += 24, k++) {
      const side = k % 2 ? 1 : -1;
      const { width, height } = this.c.path.frame(s, this.frame);
      const low = -height - floor;
      if (k % 3 === 2) {
        for (let i = 0; i < 3; i++) this.scatter.add(MINE.crate, s + i * 1.7, this.along(s + i * 1.7, side * (width + 0.9), low + (i === 1 ? 0 : 0), rng.range(-0.15, 0.15), 1));
        this.scatter.add('lantern_a', s + 1.7, this.along(s + 1.7, side * (width + 0.9), low + 1.64 + 2, 0, 1.6));
      } else this.heap(s, side * (width + 2.3), low, rng.int(4, 7), rng, 0.55);
      if (k % 5 === 1) this.scatter.add(MINE.sign, s + 7, this.along(s + 7, -side * (width + 2.1), low, side * 0.5, 1));
    }
  }

  /** Cogs on the walls, pipes along the roof: the engine that turns the bars. */
  private engine(part: Part, rng: Random): void {
    const { path, assets } = this.c;
    if (assets.has('gear_a')) {
      for (let s = part.from + 10, k = 0; s < part.to; s += 19, k++) {
        const side = k % 2 ? 1 : -1;
        for (const [model, dx, y, scale, speed] of [['gear_a', 3.2, rng.range(-2, 1), 0.8, 0.45], ['gear_b', 2.4, rng.range(4, 6), 0.85, -0.7], ['gear_c', 1.8, rng.range(-5, -3), 1.1, 1.2]] as const) {
          const at = s + (model === 'gear_a' ? 0 : model === 'gear_b' ? 7.6 : -6.4);
          const { width } = path.frame(at, this.frame);
          const spin = this.model(model);
          const holder = new THREE.Group();
          holder.add(spin);
          place(holder, path, at, side * (width + dx), y);
          holder.rotateY(Math.PI / 2);
          holder.scale.setScalar(scale);
          this.group.add(holder);
          this.turning.push({ object: spin, s: at, speed: speed * side });
        }
      }
    }
    const shades = tones('#a86a4a', '#7a86a0', '#c08a5c');
    for (let from = part.from - 4; from < part.to; from += 90) {
      const mesher = new Mesher();
      const origin = this.at(from + 45, 0, 0);
      for (const [k, side] of [-1, 1, -1, 1].entries()) {
        const points: Point[] = [];
        for (let i = 0; i <= 14; i++) {
          const { width, height } = path.frame(from + (92 * i) / 14, this.frame);
          const q = this.at(from + (92 * i) / 14, side * (width + 0.9 + (k >> 1) * 1.1), height + 1.3 - (k >> 1) * 0.9 + (i % 5 === 4 ? 0.4 : 0));
          points.push([q.x - origin.x, q.y - origin.y, q.z - origin.z]);
        }
        mesher.tube(points, 0.36, 9, shades[k % 3] as THREE.Color, { caps: false, bump: (t) => (Math.abs(((t * 14) % 2) - 1) < 0.12 ? 1.35 : 1) });
      }
      const mesh = new THREE.Mesh(mesher.geometry(), surface('metal'));
      mesh.position.copy(origin);
      mesh.userData.own = true;
      this.group.add(mesh);
      this.sheets.push({ object: mesh, from, to: from + 92 });
    }
    for (let s = part.from + 8, k = 0; s < part.to; s += 26, k++) {
      const { width, height } = path.frame(s, this.frame);
      this.hang(s, (k % 2 ? 1 : -1) * (width + 0.6), height + 3.4, 1, 1.6);
    }
  }

  // ------------------------------------------------------------------------------ the great hall

  /** Place of the rails across the hall, as soft as the stardust above them. */
  private railX(at: number): number {
    let i = 0;
    while (i < RUNAWAY.length - 2 && (RUNAWAY[i + 1] as readonly [number, number])[0] < at) i++;
    const [a, x] = RUNAWAY[i] as readonly [number, number];
    const [b, toX] = RUNAWAY[i + 1] as readonly [number, number];
    const t = THREE.MathUtils.clamp((at - a) / (b - a), 0, 1);
    return x + (toX - x) * t * t * (3 - 2 * t);
  }

  private get railEnd(): number {
    return (RUNAWAY.at(-1) as readonly [number, number])[0];
  }

  /** A bridge on wooden towers; `x` and `y` give its rails. */
  private bridge(part: Part, from: number, to: number, x: (at: number) => number, y: (at: number) => number): void {
    const turn = (at: number): number => Math.atan2(-(x(at + 1) - x(at - 1)), 2);
    for (let at = from + TRACK / 2, k = 0; at <= to; at += TRACK, k++) {
      const s = part.from + at;
      this.scatter.add(MINE.tracks[k % 3 ? 0 : 1] as string, s, this.along(s, x(at), y(at), turn(at)));
    }
    for (let at = from; at <= to + 1; at += BAY) {
      const s = part.from + at;
      this.scatter.add(MINE.trestle, s, this.along(s, x(at), y(at), turn(at)));
      if (at + BAY <= to + 1) this.scatter.add(MINE.girder, s + BAY / 2, this.along(s + BAY / 2, x(at + BAY / 2), y(at + BAY / 2), turn(at + BAY / 2)));
    }
  }

  private hall(part: Part, rng: Random): void {
    const { path, assets } = this.c;
    const length = part.to - part.from;
    const rail = (at: number): number => -path.frame(part.from + at, this.frame).height - RAIL + 0.4 * THREE.MathUtils.smoothstep(at, this.railEnd - 26, this.railEnd);
    this.bridge(part, 6, Math.min(length, this.railEnd), (at) => this.railX(at), rail);
    // Others lead through the dark on both sides, with little carts on them.
    const merged = assets.merged('minecart').geometry;
    for (const [x, y] of [[-33, -13], [35, 7]] as const) {
      this.bridge(part, 10, length - 14, () => x, () => y);
      for (let at = 40, k = 0; at < length; at += 62, k++) {
        const s = part.from + at;
        this.lamp(this.at(s, x + (k % 2 ? 2.2 : -2.2), y + 2.6), k % 3 ? '#ffb04a' : '#ffd08a', 30, 1.2, 0.1, 6.5);
      }
      for (let i = 0; i < 2; i++) {
        const mesh = new THREE.Mesh(merged, surface('merged'));
        mesh.scale.setScalar(1.3);
        this.group.add(mesh);
        this.far.push({ mesh, part, x, y, speed: (i ? -1 : 1) * rng.range(7, 12), at: rng.range(0, length) });
      }
    }
    // Lights in the depth: nobody knows what they are.
    const depth: Glow[] = Array.from({ length: 90 }, () => {
      const s = rng.range(part.from - 10, part.to + 10);
      return { position: this.at(s, rng.range(-44, 44), rng.range(-46, -24)), size: rng.range(0.8, 2.6), color: new THREE.Color(rng.pick(['#4aa8ff', '#38e0ff', '#7a8cff', '#ffb04a'])).multiplyScalar(0.7), roam: 1.2, blink: 0.6 };
    });
    this.group.add(glowField(depth, 1));
    for (let s = part.from + 70, k = 0; s < part.to - 40; s += 170, k++) {
      const beam = lightShaft('#8fb4ff', 3.4, 10, 90, 0.7);
      this.at(s, k % 2 ? 19 : -20, 40, beam.position);
      beam.rotation.set(0.12, 0, k % 2 ? 0.12 : -0.12);
      this.group.add(beam);
    }
    // Lamps along the rails of the runaway.
    for (let at = 24, k = 0; at < this.railEnd; at += 26, k++) {
      const s = part.from + at;
      const x = this.railX(at) + (k % 2 ? 2.9 : -2.9);
      const y = rail(at);
      const matrix = this.along(s, x, y + 2.6, 0, 1);
      if (this.inTheWay(MINE.lamps[0], s, matrix) > 0.9) continue;
      this.lamp(this.at(s, x, y - 1.4), '#ffb04a', 20, 1, 0.12, 3.4);
    }
  }

  private cart(part: Part | null): MineScenery['runaway'] {
    const root = new THREE.Group();
    root.visible = false;
    const inner = this.wagon(1.45, 1.35, 1.6);
    root.add(inner);
    const rng = new Random('lanterns');
    for (let i = 0; i < 11; i++) {
      const lantern = this.model(i % 2 ? 'lantern_a' : 'lantern_b');
      const row = i < 6 ? 0 : i < 10 ? 1 : 2;
      const size = rng.range(1.5, 1.9);
      lantern.scale.setScalar(size);
      lantern.position.set(rng.range(-0.8, 0.8) * (1 - row * 0.3), 4.1 + row * 1.15 + size * 0.5, rng.range(-1.6, 1.6) * (1 - row * 0.3));
      lantern.rotation.set(rng.range(-0.4, 0.4), rng.range(0, 6), rng.range(-0.4, 0.4));
      root.add(lantern);
    }
    const halo = glowField([{ position: new THREE.Vector3(0, 5, 0), size: 9, color: new THREE.Color('#ffc864').multiplyScalar(1.1) }]);
    halo.frustumCulled = false;
    halo.visible = false;
    this.group.add(root, halo);
    return { root, halo, part, at: 0, state: 'off', t: 0, v: new THREE.Vector3(), spill: 0 };
  }

  /** Mist in the depth, dust in the light of the lamps. */
  private air(rng: Random): void {
    const { path } = this.c;
    const end = Math.min(this.mouth, path.length);
    const low: { position: THREE.Vector3; size: number }[] = [];
    const dust: { position: THREE.Vector3; size: number }[] = [];
    for (let s = 10; s < end; s += 8) {
      const look = this.look(s);
      const { width, height } = path.frame(s, this.frame);
      if (look === ROOMS.bridges) for (let k = 0; k < 2; k++) low.push({ position: this.at(s, rng.range(-42, 42), rng.range(-40, -20)), size: rng.range(24, 44) });
      else if (rng.chance(0.5)) dust.push({ position: this.at(s, rng.range(-1, 1) * (width + look.margin * 0.6), rng.range(-height, height * 0.4)), size: rng.range(9, 18) });
    }
    for (let i = 0; i < low.length; i += 60) this.group.add(mistField(low.slice(i, i + 60), '#4a7cd8', 0.42));
    for (let i = 0; i < dust.length; i += 60) this.group.add(mistField(dust.slice(i, i + 60), '#c89a78', 0.2));
    if (this.mouth === Infinity) return;
    // Cold light comes in through the water.
    for (const part of this.parts('exit')) {
      for (let s = part.from + 40, k = 0; s < part.to; s += 66, k++) {
        const beam = lightShaft('#a9c6ff', 1.6, 6, 80, 0.7);
        this.at(part.to + 4 - k * 12, (k % 2 ? 1 : -1) * 3.4, 3, beam.position);
        path.frame(s, this.frame);
        beam.quaternion.setFromUnitVectors(DOWN, new THREE.Vector3(-this.frame.tx, -this.frame.ty - 0.03, -this.frame.tz).normalize());
        this.group.add(beam);
      }
    }
  }

  // ------------------------------------------------------------------------------ obstacles

  /** A cart that drives along Z. */
  private wagon(wide: number, tall: number, long: number): THREE.Object3D {
    const o = this.model('minecart');
    const holder = new THREE.Group();
    o.rotation.y = -Math.PI / 2;
    // Its length lies along X in the model.
    o.scale.set(long, tall, wide);
    o.position.set(-0.05 * wide, 0, -0.25 * long);
    holder.add(o);
    return holder;
  }

  private shape(key: string, make: () => THREE.Object3D): THREE.Object3D {
    let found = this.shapes.get(key);
    if (!found) this.shapes.set(key, (found = make()));
    return found;
  }

  /** A copy of a built model with the materials of the game. */
  private built(key: string, make: () => THREE.Object3D): THREE.Object3D {
    const copy = this.shape(key, make).clone(true);
    copy.traverse((n) => {
      if (n instanceof THREE.Mesh) n.material = surface((n.material as THREE.Material).name);
    });
    return copy;
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    const { width, height } = this.c.path.frame(e.s, this.frame);
    const floor = this.look(e.s).floor ?? 2;
    const holder = new THREE.Group();
    switch (e.look) {
      case 'minecart': {
        const r = e.radius;
        const cart = this.wagon(r * 1.03, r * 0.72, r * 0.82);
        cart.position.y = -r;
        // A lamp at the front.
        const lamp = this.model('lantern_a');
        lamp.scale.setScalar(1.15);
        lamp.position.set(0, r * 0.35, r * 1.5);
        holder.add(cart, lamp);
        return holder;
      }
      case 'timber':
        holder.add(this.built(`timber|${e.radius}|${Math.ceil(width)}`, () => timber(Math.ceil(width) + 3.5, e.radius)));
        return holder;
      case 'bridge':
        holder.add(this.built(`bridge|${e.radius}`, () => crossing(38, e.radius)));
        return holder;
      case 'prop':
        holder.add(this.built(`prop|${e.radius}`, () => prop(e.radius, -height - floor - 1, height + 7)));
        holder.children[0]?.rotateY((e.phase - Math.PI) * 0.12);
        return holder;
      case 'bucket': {
        const chain = 30;
        const o = this.built(`bucket|${e.radius}`, () => bucket(e.radius, chain));
        holder.add(o);
        if (e.move) this.swinging.push({ e, object: o, chain });
        return holder;
      }
      case 'tooth_rock':
      case 'tooth_iron': {
        const up = e.low < -50;
        const long = height + floor + 6 - Math.abs(up ? e.high : e.low) + 2;
        const kind = e.look === 'tooth_iron' ? 'iron' : 'rock';
        const seed = e.id % 3;
        holder.add(this.built(`${kind}|${e.radius}|${up ? e.high : e.low}|${Math.round(long)}|${seed}`, () => tooth(kind, e.radius, up ? e.high : e.low, long, up, seed)));
        return holder;
      }
      default:
        return super.obstacle(e);
    }
  }

  // --------------------------------------------------------------------------------- moving

  protected override moodAt(s: number): Mood {
    return s > this.mouth + 11 ? Valley.MOOD : super.moodAt(s);
  }

  override cue(name: string): void {
    if (name === 'quake') this.quake = 1;
    if (name === 'runaway' && this.runaway.part) {
      this.runaway.state = 'runs';
      this.runaway.at = 0;
      this.c.sound('ring', { gain: 0.6, rate: 0.6 });
    }
  }

  override event(event: FlightEvent): void {
    if (event.type === 'foe' && event.phase === 'down') this.quake = Math.max(this.quake, 0.7);
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const t = G.uTime.value;
    for (const { object, s: at, speed } of this.turning) {
      const parent = object.parent as THREE.Object3D;
      parent.visible = at > s - 26 && at < s + 260;
      if (parent.visible) object.rotation.z += dt * speed;
    }
    for (const { object, from, to } of this.sheets) object.visible = to > s - 30 && from < s + 340;
    for (const { e, object, chain } of this.swinging) object.rotation.z = Math.atan2(e.x - e.baseX, chain) * 0.9;
    for (const cart of this.far) {
      const { mesh, part, x, y, speed } = cart;
      const length = part.to - part.from;
      cart.at = (((cart.at + dt * speed) % length) + length) % length;
      const at = part.from + cart.at;
      mesh.visible = at > s - 30 && at < s + 330;
      if (!mesh.visible) continue;
      place(mesh, this.c.path, at, x, y);
      mesh.rotateY(speed > 0 ? Math.PI / 2 : -Math.PI / 2);
    }
    this.chase(dt, s, t);
    if (this.valley && this.fall) this.leave(dt, flight, camera);
    this.quake = Math.max(0, this.quake - dt * 0.13);
    if (this.quake <= 0) return;
    const k = 0.2 * this.quake * (this.c.gentle ? 0.4 : 1);
    camera.position.x += (Math.random() - 0.5) * k;
    camera.position.y += (Math.random() - 0.5) * k;
    if (Math.random() < dt * 16 * this.quake) {
      // Dust trickles from the roof.
      const at = s + 14 + Math.random() * 50;
      const { width, height } = this.c.path.frame(at, this.frame);
      this.at(at, (Math.random() - 0.5) * 2 * width, height + 1.5, this.w);
      this.sparks.burst({ position: this.w, count: 7, colors: ['#e8c8a0', '#b89878'], spread: 1.6, size: 0.3, life: 1.3, gravity: 9, radius: 0.8, power: 0.5 }, t);
    }
  }

  /** The cart full of lanterns runs in front of the hero, until its rails end. */
  private chase(dt: number, s: number, t: number): void {
    const cart = this.runaway;
    const { root, halo, part } = cart;
    if (cart.state === 'off' || cart.state === 'gone' || !part) {
      root.visible = halo.visible = false;
      return;
    }
    root.visible = halo.visible = true;
    if (cart.state === 'runs') {
      const wish = s - part.from + 27 + 3 * Math.sin(t * 0.7);
      cart.at = Math.max(cart.at, THREE.MathUtils.damp(cart.at, wish, 5, dt));
      const { at } = cart;
      const rail = (q: number): number => -this.c.path.frame(part.from + q, this.frame).height - RAIL + 0.4 * THREE.MathUtils.smoothstep(q, this.railEnd - 26, this.railEnd);
      place(root, this.c.path, part.from + at, this.railX(at), rail(at) + Math.abs(Math.sin(t * 15)) * 0.09);
      root.rotateY(Math.atan2(-(this.railX(at + 1) - this.railX(at - 1)), 2));
      root.rotateX(-Math.atan2(rail(at + 1) - rail(at - 1), 2));
      root.rotateZ(Math.sin(t * 11) * 0.03 + (this.railX(at + 6) - this.railX(at - 6)) * 0.02);
      cart.spill -= dt;
      if (cart.spill < 0) {
        cart.spill = 0.045;
        this.w.set((Math.random() - 0.5) * 2, 4.6, (Math.random() - 0.5) * 3).applyMatrix4(root.matrixWorld);
        this.sparks.burst({ position: this.w, count: 2, colors: ['#ffe08a', '#fff4c8', '#ffb84a'], spread: 3.2, size: 0.42, life: 1.1, gravity: 7, shape: Math.random() < 0.4 ? 1 : 0, power: 1.1 }, t);
        if (Math.random() < 0.5) {
          this.w.set(Math.random() < 0.5 ? -1.6 : 1.6, 0.2, -1.6).applyMatrix4(root.matrixWorld);
          this.sparks.burst({ position: this.w, count: 2, colors: ['#ffcf7a', '#ff9a4a'], spread: 4.4, size: 0.2, life: 0.4, gravity: 12, shape: 6, power: 1.3 }, t);
        }
      }
      if (at >= this.railEnd - 1) {
        cart.state = 'flies';
        cart.t = 0;
        const { tx, tz } = this.c.path.frame(part.from + at, this.frame);
        cart.v.set(tx * 38, 13, tz * 38);
        this.c.sound('ring', { gain: 0.8, rate: 0.7 });
      }
    } else {
      cart.t += dt;
      cart.v.y -= 17 * dt;
      root.position.addScaledVector(cart.v, dt);
      root.rotateX(-dt * 1.1);
      root.rotateZ(dt * 0.7);
      this.w.copy(root.position);
      if (Math.random() < dt * 60) this.sparks.burst({ position: this.w, count: 4, colors: ['#ffe08a', '#fff4c8', '#ffb84a'], spread: 6, size: 0.7, life: 1.4, gravity: 3, shape: 1, power: 1.2 }, t);
      if (cart.t > 1.9) {
        // It bursts, and all the light flies up.
        cart.state = 'gone';
        for (const [count, spread, size, life, shape] of [[150, 26, 0.9, 2, 1], [120, 34, 1.4, 1.5, 0], [60, 14, 2.4, 1.1, 0]] as const) this.sparks.burst({ position: this.w, count, colors: ['#ffe08a', '#ffffff', '#ffb84a', '#fff4c8'], velocity: this.v.set(0, 12, 0), spread, size, life, gravity: -2, radius: 3, shape, power: 1.2 }, t);
        this.c.sound('star', { gain: 1 });
        this.c.sound('light', { gain: 0.9, delay: 0.1 });
      }
    }
    halo.position.copy(root.position);
    halo.updateMatrix();
  }

  /** Through the waterfall into the valley. */
  private leave(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    const { s } = flight;
    const { valley, fall, mouth } = this;
    if (!valley || !fall) return;
    const near = s > mouth - 330;
    if (s > mouth - 1) {
      blendMood(Valley.MOOD, 1 - Math.exp(-dt * 4), this.c.post);
      // The mist lies on the pond, far below.
      G.uHaze.value.z = valley.level;
    }
    this.c.sky.mesh.visible = near;
    valley.group.visible = near;
    if (near) valley.update(dt, flight, camera);
    // The curtain opens for the bat.
    if (s > mouth - 26) this.opened = Math.min(1, this.opened + dt * 1.8);
    const u = fall.material.uniforms as Record<string, THREE.IUniform>;
    (u.uOpen as THREE.IUniform).value = this.opened;
    (u.uHole as THREE.IUniform<THREE.Vector2>).value.set(flight.x, flight.y - 22);
    fall.visible = near && s < mouth + 30;
  }

  before(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    if (this.valley?.group.visible) this.valley.before(renderer, scene, camera);
  }

  override dispose(): void {
    super.dispose();
    this.valley?.dispose();
    for (const shape of this.shapes.values()) shape.traverse((n) => n instanceof THREE.Mesh && (n.geometry as THREE.BufferGeometry).dispose());
  }
}
const helper = new THREE.Object3D();
const DOWN = new THREE.Vector3(0, -1, 0);
