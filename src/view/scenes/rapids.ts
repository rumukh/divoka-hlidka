import * as THREE from 'three';

import { smooth } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity } from '../../game/types';
import { lightShaft, mistField } from '../air';
import { type Glow, glowField, Sparks } from '../effects';
import { G } from '../globals';
import { Mesher, tones } from '../mesher';
import { place } from '../place';
import type { SceneryContext } from '../scenery';
import { transform } from '../scatter';
import { surface } from '../surface';
import { Cavern, growing, mood, type Part, type Room, standing } from './cavern';
import { type Cascade, cascades, River } from './river';

/** Flight 3: the underground river, from a quiet stream to the great falls. Halfway a dam bursts. */

interface RiverRoom extends Room {
  colors: readonly string[];
  /** Distance between two lamps. */
  lampStep: number;
  crystals: number;
  drips: number;
  /** Boulders in the water along the banks. */
  boulders: number;
  /** How wild the water is, and the distance between two waterfalls at the sides (0 = none). */
  rough: number;
  falls: number;
  /** Height of the falls. */
  tall: readonly [number, number];
}

const BLUE = '#5f7cb4';
const NAVY = '#34487e';
const ROOMS: Record<string, RiverRoom> = {
  stream: { margin: 6, roof: 7, floor: 4, rock: BLUE, rock2: NAVY, moss: '#3f8f8a', mossy: 0.5, vein: '#23c8e8', colors: ['#2fd8f0', '#4a8cff', '#6affd8'], lampStep: 26, crystals: 0.9, drips: 1.1, boulders: 1, rough: 0.5, falls: 74, tall: [5, 10], mood: mood('#3a68b8', '#163a80', 0.0098, 1.22) },
  grotto: { margin: 14, roof: 15, floor: 5, rock: '#6488bc', rock2: '#365088', moss: '#3f9a8a', mossy: 0.5, vein: '#46f0d8', colors: ['#38f0d0', '#4ab8ff', '#8a9cff'], lampStep: 22, crystals: 1.5, drips: 1.3, boulders: 0.7, rough: 0.08, falls: 88, tall: [10, 17], mood: mood('#3f80c4', '#17508c', 0.0072, 1.24) },
  geysers: { margin: 10, roof: 12, floor: 4.5, rock: '#8a7a94', rock2: '#4a5488', moss: '#d08a5a', mossy: 0.6, vein: '#ff9a4a', colors: ['#ffab5a', '#ff8a5a', '#4ad8f0'], lampStep: 19, crystals: 0.5, drips: 0.8, boulders: 0.8, rough: 0.3, falls: 0, tall: [6, 10], mood: mood('#6a6cb0', '#3f3f80', 0.0098, 1.22, { ambientBottom: '#4a2a3a' }) },
  sluice: { margin: 3.4, roof: 4, floor: 4, rock: '#7486a8', rock2: '#445684', moss: '#4a8a78', mossy: 0.4, vein: '#2a9ac0', colors: ['#ffbe6a', '#ffab5a', '#5ac8f0'], lampStep: 23, crystals: 0.1, drips: 0.6, boulders: 0.2, rough: 0.6, falls: 46, tall: [4, 7], mood: mood('#4a68a4', '#223a74', 0.0102, 1.22, { ambientBottom: '#2c2440' }) },
  dark: { margin: 4, roof: 4.5, floor: 4, rock: '#4c5c88', rock2: '#2c3a66', moss: '#2c5a68', mossy: 0.4, vein: '#0c3a55', colors: ['#1f5a88'], lampStep: 70, crystals: 0.1, drips: 1.6, boulders: 0.8, rough: 0.25, falls: 0, tall: [5, 8], mood: mood('#142a58', '#071430', 0.0165, 1.2, { ambientBottom: '#0c1230' }) },
  flood: { margin: 8, roof: 9, floor: 4.4, rock: '#6c88bc', rock2: '#3a5088', moss: '#4a8a98', mossy: 0.5, vein: '#5ae8ff', colors: ['#8af0ff', '#4aa8ff', '#ffb06a'], lampStep: 24, crystals: 0.6, drips: 0.8, boulders: 0.9, rough: 0.75, falls: 30, tall: [7, 13], mood: mood('#4c7cc8', '#24549c', 0.0088, 1.24) },
  falls: { margin: 30, roof: 40, floor: 6, rock: '#6c8cc4', rock2: '#3c5694', moss: '#3f9a8a', mossy: 0.6, vein: '#5af0ff', colors: ['#5af0ff', '#6ab0ff', '#8affd8'], lampStep: 26, crystals: 1.6, drips: 1.2, boulders: 1.4, rough: 0.55, falls: 23, tall: [26, 44], mood: mood('#4a80cc', '#1f5a9c', 0.0052, 1.26) },
  gate: { margin: 12, roof: 14, floor: 5, rock: '#7888b4', rock2: '#44548c', moss: '#4a9a88', mossy: 0.5, vein: '#ffc06a', colors: ['#ffc46a', '#ffab5a', '#5ad8f0'], lampStep: 18, crystals: 0.8, drips: 0.8, boulders: 0.5, rough: 0.1, falls: 60, tall: [9, 15], mood: mood('#5a78b8', '#2c4488', 0.0078, 1.24) },
};

/** The surface of the river lies this far below the corridor. */
const BELOW = 0.95;

interface Fall extends Cascade {
  s: number;
  /** Where it hits the river. */
  foot: THREE.Vector3;
  x: number;
}

interface Fish {
  root: THREE.Object3D;
  /** Part of the leap, or -1 while it is under water. */
  t: number;
  from: THREE.Vector3;
  way: THREE.Vector3;
  wait: number;
}

export class RapidsScenery extends Cavern {
  private readonly river: River;
  private readonly drops = new Sparks(1400);
  private readonly falls: Fall[] = [];
  private readonly sheets: { mesh: THREE.Mesh; from: number; to: number }[] = [];
  private readonly fish: Fish[] = [];
  private readonly wreck: { mesh: THREE.InstancedMesh; seeds: { x: number; s: number; turn: number; size: number }[] };
  private readonly floods: Part[];
  /** Foam behind things that stand in the water, by stretches of the way. */
  private readonly white = new Map<number, { s: number; x: number; r: number }[]>();
  private readonly banks = new Map<number, number>();
  private bole: THREE.BufferGeometry | null = null;
  private s = 0;
  /** The flood: how far it has come, and its strength. */
  private front = -1000;
  private power = 0;
  private shake = 0;
  private wet = 0;
  private spray = 0;
  private readonly w = new THREE.Vector3();

  constructor(context: SceneryContext) {
    super(context, ROOMS, 'stream', { beyond: 170, stone: 'cave-wet' });
    // Wet rock shines.
    (this.rock.uniforms.uFinishA as THREE.IUniform<THREE.Vector4>).value.set(60, 1.25, 0.12, 0);
    const { path, quality } = context;
    const rng = new Random('rapids');
    this.floods = this.parts('flood');
    this.pour(rng);
    this.decorate(rng);
    this.wakes();
    for (const part of this.parts('sluice')) this.carpentry(part, rng);
    this.air(rng);
    this.river = new River(path, {
      stretches: [{ from: -10, to: path.length + 120 }],
      below: (s) => path.frame(s, this.frame).height + BELOW,
      bank: (s, side) => this.bank(s, side),
      current: (s) => this.current(s),
      rough: (s) => this.wild(s),
      foam: (s, x) => this.foam(s, x),
      look: { deep: '#03233f', shallow: '#0f93a6', foam: '#e2fbff', glow: '#0fa8b8' },
      resolution: quality.mirror,
    });
    this.group.add(this.river.group, this.drops.mesh);
    this.shoal(rng);
    this.wreck = this.flotsam(rng);
    this.finish();
    context.sky.mesh.visible = false;
  }

  private look(s: number): RiverRoom {
    return this.room(Math.min(s, this.c.path.length - 1)) as RiverRoom;
  }

  /** How wild the water is, gliding over from one room to the next. */
  private wild(s: number): number {
    let sum = 0;
    for (let k = -2; k <= 2; k++) sum += this.look(Math.max(0, s + k * 9)).rough;
    return sum / 5;
  }

  /** Water runs downhill: where the way climbs, it comes towards the hero. */
  private current(s: number): number {
    const { path } = this.c;
    const drop = path.frame(Math.max(0, s - 30), this.frame).py - path.frame(s + 30, this.frame).py;
    return THREE.MathUtils.clamp(drop * 3.2, -11, 11) + (drop >= 0 ? 3 : -3);
  }

  /** Half width of the river at a place. */
  private bank(s: number, side: -1 | 1): number {
    const key = Math.round(s / 3) * 2 + (side > 0 ? 1 : 0);
    const known = this.banks.get(key);
    if (known !== undefined) return known;
    const { width, height } = this.c.path.frame(Math.max(0, s), this.frame);
    const deep = -(height + BELOW);
    let x = width + 6;
    for (let i = 0; i < 5; i++) {
      const angle = Math.atan2(deep, side * x);
      x = x * 0.4 + Math.abs(Math.cos(angle) * this.wall(Math.max(0, s), angle)) * 0.6;
    }
    this.banks.set(key, x + 0.6);
    return x + 0.6;
  }

  private foamAt(s: number, x: number, r: number): void {
    for (let k = Math.floor((s - r * 3) / 24); k <= Math.floor((s + r * 3) / 24); k++) {
      const list = this.white.get(k) ?? [];
      list.push({ s, x, r });
      this.white.set(k, list);
    }
  }

  private foam(s: number, x: number): number {
    const list = this.white.get(Math.floor(s / 24));
    if (!list) return 0;
    let most = 0;
    const down = this.current(s) >= 0 ? 1 : -1;
    for (const w of list) {
      // With a long tail downstream.
      const along = (s - w.s) * down;
      most = Math.max(most, 1.05 * smooth(1.7, 0.5, Math.hypot(along > 0 ? along * 0.35 : along * 1.2, x - w.x) / w.r));
    }
    return most;
  }

  /** The surface of the river at a place, in the world. */
  private surfaceAt(s: number, x: number): THREE.Vector3 {
    return this.at(s, x, -(this.c.path.frame(s, this.frame).height + BELOW));
  }

  // ------------------------------------------------------------------------------- building

  /** Waterfalls at the sides. */
  private pour(rng: Random): void {
    const { path, quality } = this.c;
    let next = 30;
    let side: 1 | -1 = 1;
    for (let s = 20; s < path.length + 90; s += 3) {
      const look = this.look(s);
      if (!look.falls || s < next) continue;
      next = s + (look.falls * rng.range(0.75, 1.25)) / Math.max(0.6, Math.min(1, quality.density));
      side = side > 0 ? -1 : 1;
      const { width, height } = path.frame(s, this.frame);
      const large = look.margin > 20;
      const tall = rng.range(look.tall[0], look.tall[1]);
      const y = tall - height - BELOW;
      // The place in the rock at that height.
      let x = width + look.margin;
      for (let i = 0; i < 6; i++) {
        const angle = Math.atan2(y, side * x);
        x = x * 0.4 + Math.abs(Math.cos(angle) * this.wall(s, angle)) * 0.6;
      }
      const end = x - 1.4 - tall * 0.13;
      if (end < width + 0.8) continue;
      const from = this.at(s, side * (x + 0.5), y);
      const out = this.at(s, 0, y).sub(from).setY(0).normalize();
      const wide = large ? rng.range(7, 15) : rng.range(2.6, 6);
      const foot = this.surfaceAt(s, side * end);
      this.falls.push({ s, x: side * end, from, out, wide, fall: from.y - foot.y + 0.4, foot });
      this.foamAt(s, side * end, wide * 0.62);
      if (rng.chance(large ? 0.5 : 0.7)) this.lamp(foot.clone().add(new THREE.Vector3(0, 2.2, 0)).addScaledVector(out, -1.6), rng.pick(look.colors), large ? 46 : 24, 1.2, 0.1);
      this.glows.push({ position: foot.clone().add(new THREE.Vector3(0, 1.2, 0)), size: wide * 1.5, color: new THREE.Color('#8fe8ff').multiplyScalar(0.16) });
    }
    // In stretches, so that only those in sight are drawn.
    for (let from = 0; from < path.length + 120; from += 180) {
      const list = this.falls.filter((c) => c.s >= from && c.s < from + 180);
      if (!list.length) continue;
      const mesh = cascades(list, '#cfeeff');
      this.group.add(mesh);
      this.sheets.push({ mesh, from, to: from + 180 });
    }
  }

  private decorate(rng: Random): void {
    const { path } = this.c;
    const tone = new THREE.Color();
    let lampAt = 10;
    let side = 1;
    for (let s = 6; s < path.length + 80; s += 3) {
      const look = this.look(s);
      const { width, height } = path.frame(s, this.frame);
      const large = look.margin > 20;
      if (rng.chance(0.34 * look.drips)) {
        const { p } = this.onWall(s, Math.PI / 2 + rng.range(-1.05, 1.05), 0.8);
        this.put(rng.pick(['stalactite_a', 'stalactite_b', 'stalactite_c']), s, large ? rng.range(1.2, 2.2) : rng.range(0.35, 0.85), standing(p, rng.range(0, 6.3)));
      }
      // Boulders along the banks, with foam behind them.
      if (rng.chance(0.5 * look.boulders)) {
        const to = rng.chance(0.5) ? 1 : -1;
        const x = to * rng.range(width + 0.6, Math.max(width + 1, this.bank(s, to) - 0.4));
        const p = this.surfaceAt(s, x);
        const size = large ? rng.range(0.8, 2.4) : rng.range(0.5, 1.15);
        const put = this.put(rng.pick(['rock_b', 'rock_c', 'rock_d', 'rock_d']), s, size, standing(p.setY(p.y - 0.5 * size), rng.range(0, 6.3)));
        if (put > 0.45) this.foamAt(s, x, put * 1.9);
      }
      if (rng.chance(0.2 * look.boulders)) {
        const { p } = this.onWall(s, -Math.PI / 2 + (rng.chance(0.5) ? 1 : -1) * rng.range(0.75, 1.25), 0.4);
        this.put(rng.pick(['stalagmite_a', 'stalagmite_b', 'stalagmite_c']), s, large ? rng.range(0.9, 2) : rng.range(0.35, 0.7), standing(p, rng.range(0, 6.3)));
      }
      if (rng.chance(0.22 * look.crystals)) {
        const { p, out } = this.onWall(s, rng.chance(0.6) ? -Math.PI / 2 + (rng.chance(0.5) ? 1 : -1) * rng.range(0.8, 1.7) : rng.range(0, Math.PI), 0.45);
        tone.set(rng.pick(look.colors));
        this.put(rng.pick(['crystal_a', 'crystal_b', 'crystal_c', 'crystal_d', 'crystal_d']), s, large ? rng.range(1, 2.4) : rng.range(0.45, 0.95), growing(p, out, rng.range(0, 6.3)), tone);
      }
      if (s > lampAt) {
        lampAt = s + look.lampStep * rng.range(0.8, 1.2);
        side = -side;
        const { p, out } = this.onWall(s, -Math.PI / 2 + side * rng.range(0.95, 1.6), 0.2);
        const color = rng.pick(look.colors);
        tone.set(color);
        const warm = tone.r > tone.b;
        let scale = large ? rng.range(1.6, 2.8) : rng.range(0.7, 1.05);
        if (!warm && look.crystals > 0.2) scale = this.put(rng.pick(['crystal_b', 'crystal_c']), s, scale, growing(p, out, rng.range(0, 6.3)), tone) || 0.4;
        this.lamp(p.clone().addScaledVector(out, 3.2 * scale), color, large ? 48 : 25, look === ROOMS.dark ? 0.5 : 1.25, warm ? 0.22 : 0.1, 8 * scale);
        // And one under the water, so that the river glows from below.
        if (!warm && rng.chance(0.5)) this.lamp(this.at(s + 5, -side * (width + 1), -height - BELOW + 0.8), color, 20, 0.7, 0.2);
      }
    }
    for (const part of this.parts('gate')) this.lanterns(part);
    for (const part of this.parts('falls')) this.greatHall(part);
    for (const part of this.parts('grotto')) {
      const beam = lightShaft('#bfe6ff', 2.6, 6.5, 44, 0.8);
      this.at(part.from + (part.to - part.from) * 0.55, -13, 24, beam.position);
      beam.rotation.set(0.1, 0, -0.12);
      this.group.add(beam);
    }
  }

  private lanterns(part: Part): void {
    for (let s = part.from + 12, k = 0; s < part.to + 10; s += 22, k++) {
      const { width, height } = this.c.path.frame(s, this.frame);
      const q = this.at(s, (k % 2 ? 1 : -1) * (width + 2.4), height + 3.6);
      this.scatter.add(k % 3 ? 'lantern_a' : 'lantern_b', s, transform(q.x, q.y, q.z, k, 1.6));
      this.lamp(q.clone().add(new THREE.Vector3(0, -1.4, 0)), '#ffc46a', 26, 1.15, 0.2, 5);
    }
  }

  private greatHall(part: Part): void {
    const { path } = this.c;
    for (let s = part.from + 50, k = 0; s < part.to - 20; s += 92, k++) {
      const x = [-12, 15, -17, 10][k % 4] as number;
      const beam = lightShaft('#c4e8ff', 3.6, 11, 90, 0.95);
      this.at(s, x, 50, beam.position);
      beam.rotation.set(0.14, 0, x > 0 ? 0.14 : -0.14);
      this.group.add(beam);
      this.lamp(this.at(s, x, -path.frame(s, this.frame).height + 1), '#bfe4ff', 40, 0.9);
    }
    for (let s = part.from + 90, k = 0; s < part.to - 60; s += 150, k++) {
      const x = k % 2 ? 26 : -26;
      const foot = this.surfaceAt(s, x);
      this.scatter.add(k % 2 ? 'pillar_b' : 'pillar_a', s, transform(foot.x, foot.y - 2, foot.z, s, [1.9, 2.4, 1.9]));
      this.foamAt(s, x, 7);
      const q = this.at(s + 60, 0, 15 + (k % 2) * 4);
      this.scatter.add('ropebridge', s + 60, transform(q.x, q.y, q.z, -path.heading(s + 60), [4.4, 2, 2]));
    }
  }

  /** Foam behind the obstacles that stand in the river. */
  private wakes(): void {
    const { path, level } = this.c;
    level.sections.forEach((section, i) => {
      for (const spawn of section.spawn ?? []) {
        const s = (path.starts[i] as number) + spawn.at;
        if (spawn.kind === 'post' && spawn.bottom === undefined) this.foamAt(s, spawn.x, spawn.radius * 1.5);
        else if (spawn.kind === 'jet' && (spawn.from ?? 'floor') === 'floor') this.foamAt(s, spawn.x ?? 0, spawn.radius * 1.7);
        else if (spawn.kind === 'wall') for (let x = -12; x <= 12; x += 3) this.foamAt(s, x, 2.2);
      }
    });
  }

  /** The sluice is made of wood: posts, beams across, planks along the banks, lanterns. */
  private carpentry(part: Part, rng: Random): void {
    const { path } = this.c;
    const shades = tones('#9a6e4a', '#86603f', '#a87c54', '#755338');
    const step = 23;
    let mesher = new Mesher();
    let start = part.from + 6;
    const flush = (end: number): void => {
      if (mesher.empty) return;
      const mesh = new THREE.Mesh(mesher.geometry(), surface('wood'));
      mesh.userData.own = true;
      this.group.add(mesh);
      this.sheets.push({ mesh, from: start, to: end });
      mesher = new Mesher();
      start = end;
    };
    const tone = (): THREE.Color => rng.pick(shades);
    const q = (s: number, x: number, y: number): [number, number, number] => {
      const p = this.at(s, x, y);
      return [p.x, p.y, p.z];
    };
    for (let s = part.from + 6, k = 0; s < part.to - 6; s += step, k++) {
      const here = path.frame(s, this.frame);
      const w = here.width + 1.5;
      const h = here.height;
      const high = h + 2.2;
      const next = Math.min(s + step, part.to - 4);
      const there = path.frame(next, this.frame);
      const w2 = there.width + 1.9;
      const h2 = there.height;
      for (const side of [-1, 1]) {
        mesher.beam(q(s, side * w, -h - 2.4), q(s, side * w, high + 0.7), 1.05, 1.05, tone(), 0.1, k);
        mesher.beam(q(s, side * w, h - 0.8), q(s, side * (w - 3.4), high), 0.55, 0.55, tone(), 0.06, k);
        // Planks along the banks, with a gap here and there.
        for (let row = 0; row < 3; row++) {
          if (rng.chance(0.16)) continue;
          const y = 0.4 + row * 1.5;
          mesher.beam(q(s - 0.3, side * (w + 0.5), y - h), q(next + 0.3, side * w2, y - h2 + rng.range(-0.12, 0.12)), 0.34, 1.32, tone(), 0.06, k + row * 0.7);
        }
      }
      mesher.beam(q(s, -w - 1, high), q(s, w + 1, high), 1.05, 0.95, tone(), 0.1, k * 1.7);
      if (k % 2 === 0) {
        const l = this.at(s + 0.9, (k % 4 ? 1 : -1) * (w - 0.9), high - 0.5);
        this.scatter.add('lantern_a', s, transform(l.x, l.y, l.z, k, 1.5));
        this.lamp(l.clone().add(new THREE.Vector3(0, -1.3, 0)), '#ffbe6a', 25, 1.35, 0.18, 5);
      }
      if (s - start > 150) flush(s + step);
    }
    flush(part.to);
  }

  /** Mist over the water, steam in the warm rooms, little lights. */
  private air(rng: Random): void {
    const { path } = this.c;
    type Card = { position: THREE.Vector3; size: number };
    const cold: Card[] = [];
    const warm: Card[] = [];
    for (let s = 10; s < path.length + 80; s += 7) {
      const zone = this.zone(Math.min(s, path.length - 1));
      if (zone === 'dark') continue;
      const look = this.look(s);
      const p = this.surfaceAt(s, rng.range(-1, 1) * (path.frame(s, this.frame).width + look.margin * 0.7));
      if (zone === 'geysers') warm.push({ position: p.setY(p.y + rng.range(1, 5)), size: rng.range(8, 18) });
      else if (rng.chance(0.7)) cold.push({ position: p.setY(p.y + rng.range(0.6, 2.4)), size: rng.range(9, 20) * (look.margin > 20 ? 1.8 : 1) });
    }
    for (const fall of this.falls) {
      cold.push({ position: fall.foot.clone().add(new THREE.Vector3(0, 1.6, 0)), size: fall.wide * 1.5 + 3 });
      if (fall.fall > 20) cold.push({ position: fall.foot.clone().add(new THREE.Vector3(0, 5, 0)), size: fall.wide * 2.2 + 6 });
    }
    const spread = (list: readonly Card[], color: string, power: number): void => {
      for (let i = 0; i < list.length; i += 60) this.group.add(mistField(list.slice(i, i + 60), color, power));
    };
    spread(cold, '#7fc4ee', 0.34);
    spread(warm, '#ffb48a', 0.4);
    for (const part of this.parts('geysers')) {
      // Warm light from below, through the steam.
      for (let s = part.from + 30, k = 0; s < part.to; s += 46, k++) {
        const side = k % 2 ? 1 : -1;
        const { width, height } = path.frame(s, this.frame);
        const x = side * (width + 3.5);
        const beam = lightShaft('#ff9a5a', 0.7, 4.2, 20, 0.6);
        this.at(s, x, -height - 0.4, beam.position);
        beam.rotation.set(Math.PI, 0, side * 0.12);
        this.group.add(beam);
        this.lamp(this.at(s, x, -height + 1.2), '#ff8f4a', 24, 1.25, 0.25, 6);
      }
    }
    const flies: Glow[] = [];
    for (const part of this.parts('grotto', 'gate')) {
      for (let i = 0; i < 26; i++) {
        const s = rng.range(part.from, part.to);
        const w = path.frame(s, this.frame).width;
        flies.push({ position: this.at(s, (rng.chance(0.5) ? 1 : -1) * rng.range(w, w + 9), rng.range(-4, 9)), size: rng.range(0.5, 1), color: new THREE.Color(rng.chance(0.7) ? '#7dfff0' : '#ffd86a'), roam: 2, blink: 0.9 });
      }
    }
    if (flies.length) this.group.add(glowField(flies, 1));
  }

  /** Little fish that leap out of the water beside the way. */
  private shoal(rng: Random): void {
    const mesher = new Mesher();
    const [back, belly, fin] = tones('#7fd8ff', '#f0fbff', '#ff9ad0') as [THREE.Color, THREE.Color, THREE.Color];
    mesher.lathe([0, 0, 1.1], [0, 0, -1], [[0, 0.02], [0.15, 0.16], [0.5, 0.3], [0.95, 0.32], [1.5, 0.2], [1.95, 0.07]], 9, (t) => (t > 0.5 ? back : belly), (_t, a) => (Math.abs(Math.sin(a)) > 0.7 ? 1.25 : 0.72));
    mesher.crystal([0, 0, -0.75], [0, 0.75, -0.8], 0.75, 0.16, 4, fin, fin);
    mesher.crystal([0, 0, -0.75], [0, -0.6, -0.8], 0.6, 0.14, 4, fin, fin);
    mesher.crystal([0, 0.22, 0.3], [0, 1, -0.5], 0.42, 0.13, 4, fin, fin);
    const geometry = mesher.geometry();
    for (let i = 0; i < 5; i++) {
      const root = new THREE.Mesh(geometry, surface('skin'));
      root.userData.own = true;
      root.visible = false;
      root.scale.setScalar(rng.range(0.8, 1.25));
      this.group.add(root);
      this.fish.push({ root, t: -1, from: new THREE.Vector3(), way: new THREE.Vector3(), wait: rng.range(0.5, 4) });
    }
  }

  /** Planks of the broken dam, carried along by the flood. */
  private flotsam(rng: Random): RapidsScenery['wreck'] {
    const mesher = new Mesher();
    mesher.beam([-1.9, 0, 0], [1.9, 0.1, 0], 0.62, 0.24, new THREE.Color('#a87c54'), 0.05);
    const seeds = Array.from({ length: 26 }, () => ({ x: rng.range(0, 1), s: rng.range(-14, 90), turn: rng.range(0, 6.3), size: rng.range(0.7, 1.5) }));
    const mesh = new THREE.InstancedMesh(mesher.geometry(), surface('wood'), seeds.length);
    mesh.userData.own = true;
    mesh.frustumCulled = false;
    mesh.visible = false;
    this.group.add(mesh);
    return { mesh, seeds };
  }

  // ------------------------------------------------------------------------------ obstacles

  /** Jets from the floor have their source at the water. */
  floorAt(s: number): number {
    return -(this.c.path.frame(s, this.frame).height + BELOW);
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    if (e.look !== 'trunk') return super.obstacle(e);
    const holder = new THREE.Group();
    if (this.c.assets.has('trunk')) {
      const o = this.model('trunk');
      const size = new THREE.Box3().setFromObject(o).getSize(this.w);
      o.scale.setScalar((e.radius * 2) / Math.min(size.x, size.y, size.z));
      if (size.x > size.z) o.rotation.y = Math.PI / 2;
      holder.add(o);
    } else holder.add(this.log(e.radius));
    return holder;
  }

  /** A thick log, seen from its end. */
  private log(radius: number): THREE.Object3D {
    if (!this.bole) {
      const mesher = new Mesher();
      const [bark, dark, wood, core] = tones('#8a6248', '#5f4436', '#d8ab74', '#b07c4c') as [THREE.Color, THREE.Color, THREE.Color, THREE.Color];
      mesher.lathe([0, 0, 4.6], [0, 0, -1], [[0, 0.02], [0, 0.45], [0, 0.86], [0.12, 0.98], [1.5, 1], [4.5, 0.98], [7.6, 1], [9.1, 0.9], [9.2, 0.02]], 18, (_t, i) => (i < 1 ? core : i < 3 ? wood : i % 2 ? bark : dark), (t, a) => (t > 0.2 ? 1 + 0.045 * Math.sin(a * 5) : 1));
      mesher.tube([[0.7, 0.5, 1.5], [1.35, 0.95, 1.9], [1.6, 1.5, 1.8]], (t) => 0.26 - 0.12 * t, 7, bark);
      this.bole = mesher.geometry();
    }
    const mesh = new THREE.Mesh(this.bole, surface('bark'));
    mesh.scale.set(radius, radius, radius * 0.8);
    return mesh;
  }

  // --------------------------------------------------------------------------------- moving

  override cue(name: string, flight: Flight): void {
    if (name !== 'dam') return;
    this.front = flight.s - 16;
    this.power = 1;
    this.shake = this.c.gentle ? 0.4 : 1;
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const t = G.uTime.value;
    this.s = s;
    this.river.update(s, 430);
    for (const { mesh, from, to } of this.sheets) mesh.visible = to > s - 30 && from < s + 380;
    this.touch(dt, flight, t);
    this.surge(dt, flight, camera, t);
    // Spray where falls hit the water.
    this.spray -= dt;
    if (this.spray < 0) {
      this.spray = 0.07;
      for (const fall of this.falls) {
        if (fall.s < s - 6 || fall.s > s + 120 || Math.random() > 0.55) continue;
        this.drops.burst({ position: fall.foot, count: 2, velocity: this.w.set(0, 3.2, 0), colors: ['#ffffff', '#bfeaff', '#8fd8ff'], spread: 3.4, size: fall.wide > 7 ? 0.5 : 0.24, life: 0.9, gravity: 7, radius: fall.wide * 0.5, power: 0.6 }, t);
      }
    }
    this.leap(dt, s, t);
  }

  /** Where the bat comes near the water, it answers. */
  private touch(dt: number, flight: Flight, t: number): void {
    this.wet = Math.max(0, this.wet - dt);
    if (this.river.above(flight.s, flight.y) > 2.3 || Math.random() > dt * 9) return;
    const p = this.surfaceAt(flight.s, flight.x);
    this.river.ripple(p.x, p.z, 0.9, t);
    this.drops.burst({ position: p, count: 5, velocity: this.w.set(0, 3.6, 0), colors: ['#ffffff', '#bfeaff'], spread: 2.6, size: 0.2, life: 0.6, gravity: 11, power: 0.9 }, t);
    if (this.wet > 0) return;
    this.wet = 0.7;
    this.c.sound('splash_s', { gain: 0.2, rate: 0.9 + Math.random() * 0.3 });
  }

  /** The dam has burst: white water overtakes the hero on both sides and calms down where the flood ends. */
  private surge(dt: number, flight: Flight, camera: THREE.PerspectiveCamera, t: number): void {
    const { s } = flight;
    const here = this.floods.find((part) => s > part.from - 1 && s < part.to + 6);
    // Whoever begins in the middle of it finds everything flooded.
    if (here && this.power === 0 && s > here.from + 30) {
      this.front = here.to + 60;
      this.power = 1;
    }
    if (this.power > 0) {
      this.front += dt * 62;
      if (!here) this.power = Math.max(0, this.power - dt * 0.55);
      if (this.power === 0) this.front = -1000;
    }
    this.river.flood(this.front, this.power);
    this.shake = Math.max(this.power * 0.16, this.shake - dt * 0.8);
    if (this.power > 0) {
      const k = 0.3 * this.shake * this.shake * (this.c.gentle ? 0.3 : 1);
      camera.position.x += (Math.random() - 0.5) * k;
      camera.position.y += (Math.random() - 0.5) * k;
    }
    const { mesh, seeds } = this.wreck;
    mesh.visible = this.power > 0.02;
    if (!mesh.visible) return;
    const { path } = this.c;
    seeds.forEach((seed, i) => {
      // They swim a little slower than the bat, and come again from the front.
      const at = s + ((((seed.s - s * 0.35) % 110) + 110) % 110) - 12;
      const { width, height } = path.frame(at, this.frame);
      place(helper, path, at, (i % 2 ? 1 : -1) * (width + 0.8 + seed.x * 3), -height - BELOW + 0.55 * this.power + Math.sin(t * 3.4 + seed.turn) * 0.4);
      helper.rotateY(seed.turn + t * 0.6);
      helper.rotateZ(Math.sin(t * 2.7 + seed.turn) * 0.35);
      helper.scale.setScalar(at < this.front ? seed.size * this.power : 0.0001);
      helper.updateMatrix();
      mesh.setMatrixAt(i, helper.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    // Spray on both sides, and in front where the wave runs.
    if (Math.random() < dt * 40) {
      const at = s + 8 + Math.random() * 46;
      const side = Math.random() < 0.5 ? -1 : 1;
      const p = this.surfaceAt(at, side * (path.frame(at, this.frame).width * 0.6 + Math.random() * 5));
      this.drops.burst({ position: p, count: 7, velocity: this.w.set(this.frame.tx * 9, 6.5, this.frame.tz * 9), colors: ['#ffffff', '#d8f6ff', '#9fe0ff'], spread: 4.6, size: 0.42, life: 0.9, gravity: 12, radius: 1.4, power: 0.7 }, t);
    }
    if (this.front > s && this.front < s + 150) {
      const p = this.surfaceAt(this.front, (Math.random() - 0.5) * 22);
      this.drops.burst({ position: p, count: 9, velocity: this.w.set(0, 7.5, 0), colors: ['#ffffff', '#d8f6ff'], spread: 5, size: 0.6, life: 0.9, gravity: 12, radius: 2, power: 0.8 }, t);
    }
  }

  private leap(dt: number, s: number, t: number): void {
    const zone = this.zone(s);
    const quiet = this.power > 0 || zone === 'dark' || zone === 'geysers';
    for (const fish of this.fish) {
      if (fish.t < 0) {
        fish.wait -= dt;
        if (fish.wait > 0 || quiet) continue;
        const at = s + 20 + Math.random() * 34;
        const side = Math.random() < 0.5 ? -1 : 1;
        const { width, tx, tz } = this.c.path.frame(at, this.frame);
        const x = side * (width + 0.7 + Math.random() * 2.4);
        if (Math.abs(x) > this.bank(at, side) - 1) continue;
        fish.way.set(tx, 0, tz).multiplyScalar(Math.random() < 0.5 ? 3.4 : -3.4);
        fish.from.copy(this.surfaceAt(at, x));
        fish.t = 0;
        this.river.ripple(fish.from.x, fish.from.z, 0.8, t);
        continue;
      }
      fish.t += dt / 0.95;
      const k = fish.t;
      fish.root.visible = k < 1;
      if (k >= 1) {
        fish.t = -1;
        fish.wait = 1 + Math.random() * 3.6;
        this.w.copy(fish.from).add(fish.way);
        this.river.ripple(this.w.x, this.w.z, 1, t);
        this.drops.burst({ position: this.w, count: 9, velocity: this.v.set(0, 3.4, 0), colors: ['#ffffff', '#bfeaff'], spread: 2.4, size: 0.22, life: 0.6, gravity: 11, power: 0.9 }, t);
        continue;
      }
      fish.root.position.copy(fish.from).addScaledVector(fish.way, k);
      fish.root.position.y += Math.sin(k * Math.PI) * 2.6 - 0.3;
      this.w.copy(fish.way).normalize().multiplyScalar(3.4);
      this.w.y = Math.cos(k * Math.PI) * 7.5;
      fish.root.quaternion.setFromUnitVectors(FORWARD, this.w.normalize());
      fish.root.rotateY(Math.sin(t * 24) * 0.3);
    }
  }

  before(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    if (this.group.visible) this.reflect(() => this.river.mirror(renderer, scene, camera, this.s));
  }

  override dispose(): void {
    super.dispose();
    this.river.dispose();
    this.bole?.dispose();
    this.wreck.mesh.dispose();
  }
}
const helper = new THREE.Object3D();
const FORWARD = new THREE.Vector3(0, 0, 1);
