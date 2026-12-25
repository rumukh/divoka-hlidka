import * as THREE from 'three';

import { fbm, smooth } from '../../core/noise';
import { Random } from '../../core/rng';
import { type Flight, PENDULUM } from '../../game/flight';
import type { Entity } from '../../game/types';
import { lightShaft, mistField } from '../air';
import { Builder } from '../build';
import { type Glow, glowField } from '../effects';
import { G } from '../globals';
import { blendMood, LevelScenery, type Mood, ribbon, type RibbonPart, type SceneryContext } from '../scenery';
import { transform } from '../scatter';
import { surface } from '../surface';
import { Water } from '../water';

/** Level 3: the little town. Roofs, streets, the river, the clockwork and the castle. */

const outside = (over: Partial<Mood> = {}): Mood => ({
  ambientTop: '#4a4fa8', ambientBottom: '#3a2438', moon: '#b0bcff', moonPower: 1.15, hazeLow: '#4a3f8c', hazeHigh: '#151644', hazeMoon: '#6f74c8',
  haze: 0.0027, mist: 0.008, mistHeight: 0, mistFall: 0.07, exposure: 1.12, ...over,
});

const MOODS: Record<string, Mood> = {
  hill: outside({ haze: 0.002 }),
  roofs: outside(),
  street: outside({ ambientBottom: '#5a3428', hazeLow: '#5c4484', exposure: 1.18 }),
  square: outside({ ambientBottom: '#64402c', hazeLow: '#5c4484', exposure: 1.18 }),
  river: outside({ hazeLow: '#40489a', mist: 0.014, mistHeight: -3, mistFall: 0.12 }),
  clock: { ambientTop: '#6a5a6e', ambientBottom: '#4a2e24', moon: '#b8c8ff', moonPower: 1.3, hazeLow: '#4a3048', hazeHigh: '#4a3048', hazeMoon: '#141420', haze: 0.0062, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.2 },
  castle: outside({ hazeLow: '#4a4a9c', haze: 0.0022 }),
  sky: outside({ hazeLow: '#4a4a9c', haze: 0.0018 }),
};

/** Half width of the river bed. */
const RIVER = 25;
const COLUMNS = [-460, -340, -250, -190, -145, -112, -88, -68, -52, -40, -31, -RIVER - 0.4, -RIVER, -17, -8, 0, 8, 17, RIVER, RIVER + 0.4, 31, 40, 52, 68, 88, 112, 145, 190, 250, 340, 460];
const HOUSES = ['house_a', 'house_b', 'house_c', 'house_d', 'house_e', 'house_f', 'house_g', 'house_h'] as const;
/** Width of the walls without the eaves: the houses of a row stand wall to wall. */
const WIDTHS: Record<(typeof HOUSES)[number], number> = { house_a: 11.2, house_b: 12.2, house_c: 10.6, house_d: 9.3, house_e: 13.4, house_f: 12.4, house_g: 11.6, house_h: 12.3 };

export class TownScenery extends LevelScenery {
  private readonly land: RibbonPart[];
  private readonly streets: RibbonPart[];
  private readonly water: Water;
  private readonly river: { from: number; to: number };
  /** `inside`: wheels and bells, hidden while the tower is far away. */
  private readonly hall: { from: number; to: number; group: THREE.Group; inside: THREE.Group };
  private readonly gears: { node: THREE.Object3D; speed: number }[] = [];
  private readonly pendulums: { node: THREE.Object3D; e: Entity }[] = [];
  private readonly bells: THREE.Object3D[] = [];
  private readonly hands: { hour: THREE.Object3D; minute: THREE.Object3D }[] = [];
  private readonly lampions: { node: THREE.InstancedMesh[]; base: THREE.Vector3[]; matrices: THREE.Matrix4[] } | null = null;
  private ringing = 0;

  constructor(context: SceneryContext) {
    super(context, 60, 520, 140);
    const { path, quality } = context;
    const riverStart = this.zoneStart('river');
    const clock = this.zoneStart('clock');
    this.river = { from: riverStart - 10, to: clock - 46 };
    this.hall = { from: clock - 8, to: this.zoneStart('castle') - 4, group: new THREE.Group(), inside: new THREE.Group() };
    this.hall.group.add(this.hall.inside);

    const height = (s: number, x: number): number => this.ground(s, x);
    this.land = ribbon(path, { from: -80, to: path.length + 420, step: 10, columns: COLUMNS, height, tint: this.tint });
    for (const part of this.land) this.group.add(part.mesh);
    // Cobbled streets lie a little above the earth.
    const roofs = this.zoneStart('roofs');
    this.streets = [
      ...ribbon(path, { from: roofs - 30, to: this.river.from + 4, step: 6, columns: [-21, -14, -7, 0, 7, 14, 21], height: (s, x) => this.ground(s, x) + 0.12 - 0.012 * (x / 7) ** 2, tint: () => cobble, material: surface('cobble'), uv: true, chunk: 24 }),
      ...ribbon(path, { from: this.river.from + 4, to: this.river.to, step: 6, columns: [-37, -31, -RIVER - 0.45], height: (s, x) => this.ground(s, x) + 0.12, tint: () => cobble, material: surface('cobble'), uv: true, chunk: 24 }),
      ...ribbon(path, { from: this.river.from + 4, to: this.river.to, step: 6, columns: [RIVER + 0.45, 31, 37], height: (s, x) => this.ground(s, x) + 0.12, tint: () => cobble, material: surface('cobble'), uv: true, chunk: 24 }),
    ];
    for (const part of this.streets) this.group.add(part.mesh);

    const surfaceParts = ribbon(path, { from: this.river.from - 40, to: this.river.to + 60, step: 12, columns: [-RIVER, -18, -9, 0, 9, 18, RIVER], height: () => -3, chunk: 1e6 });
    this.water = new Water((surfaceParts[0] as RibbonPart).mesh.geometry, -3, { deep: '#0a1230', shallow: '#2a3c6a', foam: '#d8dcff', scale: 0.045, waves: 0.4, flow: 0.5 }, quality.mirror);
    this.group.add(this.water.mesh);
    this.quays();

    const rng = new Random('town');
    this.build(rng);
    this.landmarks(rng);
    this.clockwork(rng);
    this.lampions = this.skyLanterns(rng);
    this.group.add(this.hall.group);
    this.finish();
    context.sky.mesh.visible = true;
    context.sky.look({ zenith: '#0a0a2c', middle: '#2a2468', horizon: '#6a4a94', milky: '#b48cff', auroraA: '#7a6bff', auroraB: '#ff6bc4', aurora: 0.16, stars: 1, clouds: 0.62, moonSize: 0.11 });
    this.moonAt(this.zoneStart('roofs') + 120, 14, 19);
    blendMood(MOODS.hill as Mood, 1, context.post);
  }

  private inRiver(s: number): number {
    return smooth(this.river.from - 26, this.river.from + 4, s) * smooth(this.river.to + 34, this.river.to + 8, s);
  }

  private ground(s: number, x: number): number {
    const { path } = this.c;
    const roofs = this.zoneStart('roofs');
    const f = path.frame(Math.min(Math.max(s, 0), path.length), this.frame);
    const u = f.px * 0.013 + x * 0.013;
    const v = f.pz * 0.013;
    const a = Math.abs(x);
    let h = 0;
    // Hills before, beside and behind the town.
    const before = smooth(roofs - 30, roofs - 230, s);
    h += before * (14 + 10 * fbm(u, 0, v, 3)) * smooth(8, 60, a + 30);
    // The town gate stands on a rise, so that the path leads through the middle of its arch.
    h += 9.5 * smooth(roofs - 130, roofs - 30, s) * smooth(roofs + 110, roofs + 20, s) * smooth(170, 60, a);
    h += smooth(150, 420, a) * (52 + 40 * fbm(u * 0.5, 2, v * 0.5, 3));
    h += smooth(90, 200, a) * 3 * fbm(u * 2, 1, v * 2, 2);
    const river = this.inRiver(s);
    if (river > 0) h += (-9 - h) * river * smooth(RIVER + 0.35, RIVER, a);
    // Under the castle the land rises.
    const hill = this.zoneStart('castle') + 60;
    h += smooth(hill, hill + 260, s) * (6 + 14 * fbm(u, 5, v, 3)) * smooth(10, 70, a + 20);
    return h;
  }

  private readonly tint = (x: number, y: number, z: number, slope: number, s: number, across: number): THREE.Color => {
    const n = fbm(x * 0.03, 0, z * 0.03, 3) * 0.5 + 0.5;
    earth.set('#5c8a52').lerp(other.set('#8a9a58'), n);
    const town = smooth(this.zoneStart('roofs') - 60, this.zoneStart('roofs'), s) * smooth(this.zoneStart('castle') + 150, this.zoneStart('castle') + 40, s) * smooth(120, 80, Math.abs(across));
    earth.lerp(other.set('#8a7a68'), town * 0.75);
    earth.lerp(other.set('#77708c'), smooth(0.2, 0.45, slope));
    void y;
    return earth;
  };

  /** Walls of the river with a stone edge. */
  private quays(): void {
    const { path } = this.c;
    const wall = new Builder();
    const step = 6;
    for (let s = this.river.from; s < this.river.to; s += step) {
      for (const side of [-1, 1]) {
        const p = (at: number, y: number, x: number): THREE.Vector3 => {
          const f = path.frame(at, this.frame);
          return new THREE.Vector3(f.px + f.rx * x, y, f.pz + f.rz * x);
        };
        const x = side * RIVER;
        const [a, b] = side > 0 ? [s + step, s] : [s, s + step];
        wall.quad([p(a, -8, x), p(b, -8, x), p(b, 0.1, x), p(a, 0.1, x)], '#8f86a8', [step, 8.1], [0.45, 0.45, 1, 1], [s, 0]);
        const mid = p(s + step / 2, 0.35, side * (RIVER + 0.5));
        wall.box(1.5, 0.75, step + 0.05, transform(mid.x, mid.y, mid.z, -path.heading(s + step / 2), 1), '#b0a6c4', 0.12);
      }
    }
    this.group.add(wall.mesh(surface('stone')));
  }

  /** Height for the foot of a building on a slope: no corner hangs in the air. */
  private footing(s: number, x: number, half: number): number {
    return Math.min(this.ground(s - half, x), this.ground(s, x), this.ground(s + half, x)) - 0.1;
  }

  /** Puts a model beside the path, its front turned to the path. */
  private beside(model: string, s: number, x: number, options: { scale?: number; turn?: number; y?: number; color?: THREE.Color } = {}): THREE.Vector3 {
    const f = this.c.path.frame(s, this.frame);
    const l = Math.hypot(f.rx, f.rz) || 1;
    const p = new THREE.Vector3(f.px + (f.rx / l) * x, options.y ?? this.ground(s, x) - 0.1, f.pz + (f.rz / l) * x);
    const facing = Math.atan2(-Math.sign(x) * f.rx, -Math.sign(x) * f.rz);
    this.scatter.add(model, Math.max(0, s), transform(p.x, p.y, p.z, facing + (options.turn ?? 0), options.scale ?? 1), options.color ? { color: options.color } : {});
    return p;
  }

  private build(rng: Random): void {
    const { quality } = this.c;
    const tone = new THREE.Color();
    const from = this.zoneStart('roofs') + 6;
    const to = this.hall.from - 40;
    const lit = (p: THREE.Vector3, height: number): void => {
      this.glows.push({ position: new THREE.Vector3(p.x, p.y + height, p.z), size: 7, color: new THREE.Color('#ff9d4a').multiplyScalar(0.13) });
    };
    for (const side of [-1, 1]) {
      let last = '';
      let s = from + (side > 0 ? 4 : 0);
      while (s < to) {
        const zone = this.zone(s);
        const model = rng.pick(HOUSES.filter((h) => h !== last && h !== 'house_f'));
        last = model;
        const w = WIDTHS[model];
        const at = s + w / 2;
        const line = zone === 'square' ? 35 : zone === 'river' ? 44 : zone === 'roofs' ? 24.5 : 20.5;
        tone.setHSL(rng.next(), 0.1, 0.94 + rng.range(-0.05, 0.05));
        const p = this.beside(model, at, side * line, { color: tone.clone(), y: this.footing(at, side * line, w / 2) });
        if (rng.chance(0.55)) lit(p, rng.range(5, 11));
        s += w + (rng.chance(0.12) ? rng.range(4, 7) : 0);
      }
      // More houses behind the first row.
      for (const [row, share] of [[1, 0.8], [2, 0.62], [3, 0.42]] as const) {
        for (let q = from - 20; q < to + 30; q += 15) {
          if (!rng.chance(share * Math.min(1, quality.density + 0.15))) continue;
          const model = rng.pick(HOUSES);
          const x = side * (34 + row * 23 + rng.range(-5, 5) + (this.zone(Math.min(q, to)) === 'river' ? 14 : this.zone(Math.min(q, to)) === 'square' ? 8 : 0));
          tone.setHSL(rng.next(), 0.1, 0.92 + rng.range(-0.06, 0.06));
          const at = q + rng.range(-3, 3);
          const p = this.beside(model, at, x, { y: this.footing(at, x, 8), turn: rng.pick([0, 0, Math.PI / 2, Math.PI, -Math.PI / 2]) + rng.range(-0.15, 0.15), scale: rng.range(0.9, 1.08), color: tone.clone() });
          if (rng.chance(0.4)) lit(p, rng.range(5, 12));
        }
      }
    }
    // Lamps, trees and small things along the streets.
    let k = 0;
    for (let s = from + 10; s < to; s += 19) {
      const zone = this.zone(s);
      const side = k++ % 2 ? 1 : -1;
      const x = side * (zone === 'river' ? RIVER + 3.4 : zone === 'square' ? 24 : zone === 'roofs' ? 17 : 13.4);
      const p = this.beside('lamp_post', s, x);
      this.lamp(new THREE.Vector3(p.x, p.y + 5.6, p.z), '#ffb765', 26, 1.25, 0.08, 6.5);
      if (rng.chance(0.4)) {
        const q = this.beside('linden_a', s + 9, x + side * 1.5, { scale: rng.range(0.6, 0.8), turn: rng.range(0, 6) });
        void q;
      }
    }
    // Trees and gardens around the town, woods on the hills.
    const trees = Math.round(900 * quality.density);
    for (let i = 0; i < trees; i++) {
      const s = rng.range(-60, this.c.path.length + 380);
      const town = s > from - 20 && s < to + 60;
      const x = (rng.chance(0.5) ? 1 : -1) * (town ? 112 + rng.next() ** 1.3 * 300 : 24 + rng.next() ** 1.2 * 400);
      const f = this.c.path.frame(Math.min(s, this.c.path.length), this.frame);
      void f;
      const spruce = rng.chance(0.45);
      const far = Math.abs(x) > 150;
      this.beside(far ? (spruce ? 'spruce_far' : 'round_far') : spruce ? 'spruce_lod' : rng.pick(['oak_lod', 'linden_lod', 'birch_lod']), Math.min(s, this.c.path.length + 400), x, { turn: rng.range(0, 6.3), scale: rng.range(0.8, 1.35) });
    }
  }

  private landmarks(rng: Random): void {
    const { path } = this.c;
    // Cats watch from the roofs, a weathercock turns.
    for (let i = 0; i < 9; i++) {
      const s = this.zoneStart('roofs') + 40 + i * 62;
      const side = i % 2 ? 1 : -1;
      this.beside('cat', s, side * 16.4, { y: this.ground(s, 16) + 0.1, turn: rng.range(-0.6, 0.6), scale: 1.05 });
    }
    // The square: fountain, stalls, a well.
    const square = this.zoneStart('square');
    for (const [model, at, x, scale] of [['fountain', 96, -17, 1.5], ['stall', 60, 21, 1.35], ['stall', 78, 22, 1.35], ['stall', 130, -23, 1.35], ['well', 150, 18, 1.3], ['stall', 170, 23, 1.35]] as const) {
      const p = this.beside(model, square + at, x, { scale });
      this.lamp(new THREE.Vector3(p.x, p.y + 4, p.z), '#ffb055', 22, 0.9, 0.2, 4);
    }
    // The bridge over the river; the path leads through one of its arches.
    const river = this.zoneStart('river');
    const bridge = river + 170;
    const p = this.at(bridge, 0, 0);
    this.scatter.add('bridge', bridge, transform(p.x, -4, p.z, -path.heading(bridge), [1.15, 1, 1]));
    for (const x of [-25, 0, 25]) this.lamp(new THREE.Vector3(...this.at(bridge, x, 0).setY(15.5).toArray()), '#ffc27a', 30, 1.2, 0.06, 7);
    // Church and castle rise above the roofs.
    this.beside('church', this.zoneStart('street') + 60, -92, { turn: 0.5, scale: 1.05 });
    const castle = this.zoneStart('castle') + 330;
    const c = this.beside('castle', castle, 128, { turn: 0.35, scale: 1.35, y: this.ground(castle, 128) + 6 });
    for (let i = 0; i < 14; i++) this.glows.push({ position: new THREE.Vector3(c.x + rng.range(-45, 45), c.y + rng.range(22, 62), c.z + rng.range(-45, 45)), size: rng.range(5, 10), color: new THREE.Color('#ffb25a').multiplyScalar(0.3) });
    this.beside('gatehouse', this.zoneStart('roofs') - 4, 0.001, { turn: Math.PI / 2, scale: 1.55, y: this.ground(this.zoneStart('roofs') - 4, 0) - 0.5 });

    const windows: Glow[] = [];
    for (let i = 0; i < 180; i++) {
      const s = rng.range(this.zoneStart('roofs'), this.hall.from);
      const x = (rng.chance(0.5) ? 1 : -1) * rng.range(50, 125);
      const q = this.at(s, x, 0);
      windows.push({ position: new THREE.Vector3(q.x, rng.range(4, 14), q.z), size: rng.range(1.5, 3.5), color: new THREE.Color(rng.pick(['#ffb25a', '#ffcf7a', '#ff934a'])).multiplyScalar(0.35) });
    }
    this.group.add(glowField(windows));
    const mist = Array.from({ length: 26 }, () => {
      const s = rng.range(this.river.from, this.river.to);
      return { position: this.at(s, rng.range(-24, 24), 0).setY(rng.range(-2, 0.5)), size: rng.range(12, 24) };
    });
    this.group.add(mistField(mist, '#9a9ae0', 0.24));
    const flies: Glow[] = Array.from({ length: 80 }, () => {
      const s = rng.range(0, path.length);
      return { position: this.at(s, rng.range(-30, 30), rng.range(-5, 8)), size: rng.range(0.5, 0.9), color: new THREE.Color('#ffd86a'), roam: 2.5, blink: 0.95 };
    });
    this.group.add(glowField(flies, 1));
  }

  /** The attic above the clock tower: a long hall full of wheels. */
  private clockwork(rng: Random): void {
    const { path, assets, shadow } = this.c;
    const { from, to, group, inside } = this.hall;
    const half = 15.5;
    const f = path.frame(from, this.frame);
    const floor = f.py - 11;
    const eaves = f.py + 8.5;
    const ridge = f.py + 21;
    const wood = new Builder();
    const stone = new Builder();
    const roof = new Builder();
    const heading = path.heading(from);
    const turn = -heading;
    const place = (s: number, x: number, y: number): THREE.Vector3 => {
      const g = path.frame(s, this.frame);
      return new THREE.Vector3(g.px + g.rx * x, y, g.pz + g.rz * x);
    };
    const step = 12;
    for (let s = from; s < to - 1; s += step) {
      const e = Math.min(to, s + step);
      const n = e - s;
      // Floor of planks.
      for (let i = 0; i < 9; i++) {
        const x = (i - 4) * 3.44;
        const m = place(s + n / 2, x, floor + rng.range(-0.08, 0.08));
        wood.box(3.34, 0.5, n - 0.08, transform(m.x, m.y, m.z, turn, 1), `hsl(${rng.int(20, 32)}, 32%, ${rng.int(42, 56)}%)`, 0.06);
      }
      for (const side of [-1, 1]) {
        const x = side * half;
        const [a, b] = side > 0 ? [s, e] : [e, s];
        const window = Math.round((s - from) / step) % 3 === 1;
        // Two faces: the wall is seen from the hall and from the river.
        const strip = (y0: number, y1: number, s0: number, s1: number, k0 = 0.8, k1 = 1): void => {
          for (const [p, q] of [[s0, s1], [s1, s0]] as const) {
            stone.quad([place(p, x, y0), place(q, x, y0), place(q, x, y1), place(p, x, y1)], '#a89aa8', [Math.abs(s1 - s0), y1 - y0], [k0, k0, k1, k1], [s0, y0]);
          }
        };
        if (window) {
          const m0 = s + n * 0.26;
          const m1 = s + n * 0.74;
          const y0 = f.py - 1;
          const y1 = f.py + 6.5;
          strip(floor, eaves, s, m0);
          strip(floor, eaves, m1, e);
          strip(floor, y0, m0, m1);
          strip(y1, eaves, m0, m1);
          for (const y of [y0 - 0.2, y1 + 0.2]) {
            const c = place((m0 + m1) / 2, x, y);
            stone.box(1.6, 0.6, m1 - m0 + 1.4, transform(c.x, c.y, c.z, turn, 1), '#cbbccb', 0.1);
          }
          const bar = place((m0 + m1) / 2, x, (y0 + y1) / 2);
          wood.box(0.3, y1 - y0, 0.35, transform(bar.x, bar.y, bar.z, turn, 1), '#7a5a40', 0.05);
          wood.box(0.3, 0.35, m1 - m0, transform(bar.x, bar.y, bar.z, turn, 1), '#7a5a40', 0.05);
          if (side * G.uMoonDir.value.dot(new THREE.Vector3(this.frame.rx, 0, this.frame.rz)) > -2) {
            const shaft = lightShaft('#a8c0ff', 2.6, 4.2, 24, side > 0 ? 0.75 : 0.28);
            shaft.position.copy(place((m0 + m1) / 2, x + side * 1.5, f.py + 4.5));
            shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), place((m0 + m1) / 2, -side * 4, floor).sub(shaft.position).normalize());
            inside.add(shaft);
          }
        } else strip(floor, eaves, s, e);
        // The roof from inside and outside.
        const inner = 0.4;
        roof.quad([place(a, x * 1.06, eaves), place(b, x * 1.06, eaves), place(b, 0, ridge), place(a, 0, ridge)], '#8f6248', [n, 22], [0.75, 0.75, 0.5, 0.5], [s, 0]);
        roof.quad([place(b, x * 1.12, eaves - inner), place(a, x * 1.12, eaves - inner), place(a, 0, ridge + 0.7), place(b, 0, ridge + 0.7)], '#c06a4c', [n, 22], [0.9, 0.9, 1, 1], [s, 0]);
      }
      // Trusses.
      const at = s + 0.5;
      const beam = (a: THREE.Vector3, b: THREE.Vector3, thick: number): void => {
        const mid = a.clone().add(b).multiplyScalar(0.5);
        const long = a.distanceTo(b);
        const m = new THREE.Matrix4().compose(mid, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()), new THREE.Vector3(1, 1, 1));
        wood.box(thick, long, thick, m, `hsl(${rng.int(20, 30)}, 34%, ${rng.int(38, 48)}%)`, 0.12);
      };
      beam(place(at, -half, floor), place(at, -half + 0.4, eaves), 1.1);
      beam(place(at, half, floor), place(at, half - 0.4, eaves), 1.1);
      beam(place(at, -half, eaves), place(at, 0, ridge - 0.6), 0.9);
      beam(place(at, half, eaves), place(at, 0, ridge - 0.6), 0.9);
      beam(place(at, -half * 0.62, eaves + (ridge - eaves) * 0.38), place(at, half * 0.62, eaves + (ridge - eaves) * 0.38), 0.8);
      beam(place(at, -half + 0.4, eaves - 5), place(at, -half + 5, eaves + 3.6), 0.6);
      beam(place(at, half - 0.4, eaves - 5), place(at, half - 5, eaves + 3.6), 0.6);
      // Lanterns on the posts.
      if (Math.round((s - from) / step) % 2 === 0) {
        const side = Math.round((s - from) / step) % 4 === 0 ? 1 : -1;
        const l = place(at + 1, side * (half - 1.6), f.py + 1);
        if (assets.has('lamp_wall')) this.scatter.add('lamp_wall', at, transform(l.x + 0, l.y, l.z, turn - (side * Math.PI) / 2, 1.3));
        this.lamp(l, '#ffa648', 30, 1.35, 0.12, 5.5);
      }
    }
    // Wheels along the walls, some of them half sunk in the floor.
    for (let s = from + 26; s < to - 20; s += 17) {
      const side = Math.round((s - from) / 17) % 2 ? 1 : -1;
      for (const [model, x, y, scale, speed] of [
        ['gear_a', side * (half - 1.4), f.py + rng.range(-3, 2), rng.range(0.85, 1.15), 0.5],
        ['gear_b', side * (half - 2.6), f.py + rng.range(4, 8), rng.range(0.8, 1.1), -0.8],
        ['gear_c', -side * (half - 1.8), f.py + rng.range(-7, 5), rng.range(1, 1.5), 1.4],
      ] as const) {
        const node = this.model(model);
        const spin = new THREE.Group();
        spin.add(node);
        const holder = new THREE.Group();
        holder.position.copy(place(s + rng.range(-3, 3), x, y));
        // The axes point across the hall.
        holder.rotation.y = turn + Math.PI / 2;
        holder.scale.setScalar(scale);
        holder.add(spin);
        inside.add(holder);
        this.gears.push({ node: spin, speed: speed * side });
      }
    }
    // Great wheels overhead.
    for (let s = from + 40; s < to - 30; s += 46) {
      const node = this.model('gear_a');
      const spin = new THREE.Group();
      spin.add(node);
      const holder = new THREE.Group();
      holder.position.copy(place(s, 0, f.py + 13.5));
      holder.rotation.y = turn;
      holder.scale.setScalar(1.05);
      holder.add(spin);
      inside.add(holder);
      this.gears.push({ node: spin, speed: 0.35 });
    }
    const meshes = [wood.mesh(surface('wood')), stone.mesh(surface('stone')), roof.mesh(surface('roof'))];
    for (const m of meshes) {
      group.add(m);
      shadow.casters.add(m);
    }

    // The tower in front of the hall, with its dial.
    const tower = this.model('clocktower');
    const base = f.py - 32;
    const t0 = place(from - 8, 0, base);
    tower.position.copy(t0);
    tower.rotation.y = turn + Math.PI;
    tower.rotation.y = Math.atan2(-this.frame.tx, -this.frame.tz);
    group.add(tower);
    shadow.add(tower);
    const dial = this.model('clock_face');
    dial.position.copy(place(from - 8 - 15.6, 0, f.py + 14.5));
    dial.rotation.y = tower.rotation.y;
    dial.scale.setScalar(1.05);
    group.add(dial);
    this.wind(dial);
    // The dials of the tower itself, high up under the roof, are seen from far away.
    for (const [x, y, z, angle] of [[0.57, 78.37, 15.45, 0], [15.72, 78.43, 0.07, Math.PI / 2], [-14.97, 78.35, 0.57, -Math.PI / 2]] as const) {
      const high = this.model('clock_face');
      high.position.set(x, y, z);
      high.rotation.y = angle;
      tower.add(high);
      this.wind(high);
    }
    this.lamp(dial.position.clone().add(new THREE.Vector3(0, 0, 0)), '#ffd58a', 46, 1.2, 0, 15);

    // The gable at the far end, open to the sky, with the bells.
    for (const x of [-9.5, 0, 9.5]) {
      const bell = this.model('bell');
      bell.position.copy(place(to - 14, x, f.py + (x === 0 ? 12.5 : 11)));
      bell.rotation.y = turn;
      bell.scale.setScalar(x === 0 ? 1.05 : 0.8);
      inside.add(bell);
      this.bells.push(bell);
    }
  }

  /** Lets the hands of a dial run. */
  private wind(dial: THREE.Object3D): void {
    const hour = dial.getObjectByName('clock_hour');
    const minute = dial.getObjectByName('clock_minute');
    if (hour && minute) this.hands.push({ hour, minute });
  }

  private skyLanterns(rng: Random): { node: THREE.InstancedMesh[]; base: THREE.Vector3[]; matrices: THREE.Matrix4[] } | null {
    const { assets, path, quality } = this.c;
    if (!assets.has('lampion')) return null;
    const count = Math.round(150 * Math.max(0.5, quality.density));
    const from = this.zoneStart('castle') + 40;
    const base = Array.from({ length: count }, () => {
      const s = rng.range(from, path.length + 260);
      const x = (rng.chance(0.5) ? 1 : -1) * (13 + rng.next() ** 1.5 * 110);
      return this.at(Math.min(s, path.length), x, rng.range(-26, 34)).addScaledVector(new THREE.Vector3(this.frame.tx, 0, this.frame.tz), Math.max(0, s - path.length));
    });
    const parts = assets.parts('lampion');
    const node = parts.map((part) => {
      const mesh = new THREE.InstancedMesh(part.geometry, surface(part.material.name.replace(/\.\d+$/, '')), count);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    });
    const halo: Glow[] = base.map((b) => ({ position: b, size: 5.5, color: new THREE.Color('#ff9a3d').multiplyScalar(0.35), roam: 0 }));
    this.group.add(glowField(halo));
    return { node, base, matrices: parts.map((p) => p.matrix) };
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    const f = this.c.path.frame(e.s, this.frame);
    const holder = new THREE.Group();
    if (e.look === 'laundry') {
      const o = this.model(e.id % 2 ? 'laundry_a' : 'laundry_b');
      const long = f.width * 2 + 12;
      o.scale.set(long / 14, 1.25, 1.25);
      // The clothes hang down from the line; their middle is where the bat gets caught.
      o.position.set(-long / 2, 2.75, 0);
      holder.add(o);
      return holder;
    }
    if (e.look === 'pendulum') {
      const o = this.model('pendulum');
      const pivot = new THREE.Group();
      pivot.position.y = PENDULUM.pivot;
      o.scale.setScalar(1.05);
      pivot.add(o);
      holder.add(pivot);
      this.pendulums.push({ node: pivot, e });
      return holder;
    }
    if (e.look === 'gear') {
      const o = this.model('gear_b');
      const spin = new THREE.Group();
      spin.add(o);
      spin.scale.setScalar(e.radius / 4.3);
      holder.add(spin);
      this.gears.push({ node: spin, speed: e.id % 2 ? 1.1 : -1.1 });
      return holder;
    }
    if (e.look === 'beam') {
      const wood = new Builder();
      wood.box(f.width * 2 + 14, e.radius * 1.7, e.radius * 1.7, new THREE.Matrix4(), '#8a6242', 0.15);
      holder.add(wood.mesh(surface('wood')));
      return holder;
    }
    // Chimneys and lamps stand on the ground.
    const model = e.look === 'lamp' ? 'lamp_post' : (['chimney_a', 'chimney_b', 'chimney_c'] as const)[e.id % 3];
    const o = this.model(model as string);
    const box = new THREE.Box3().setFromObject(o);
    const own = box.max.y - box.min.y;
    const floor = this.ground(e.s, e.x) - f.py;
    if (e.look === 'lamp') {
      o.scale.set(1.3, (e.high - floor) / own, 1.3);
      o.position.y = floor;
    } else {
      // A tall stack: wall below, the model on top.
      const wide = (e.radius * 2) / Math.max(1, box.max.x - box.min.x);
      o.scale.setScalar(wide);
      o.position.y = e.high - own * wide;
      const stack = new Builder();
      const tall = e.high - own * wide - floor;
      stack.box(e.radius * 1.75, tall, e.radius * 1.75, new THREE.Matrix4().makeTranslation(0, floor + tall / 2, 0), '#b88a74', 0.12);
      holder.add(stack.mesh(surface('plaster')));
    }
    holder.add(o);
    return holder;
  }

  override cue(name: string): void {
    if (name === 'bells') this.ringing = 1;
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const inside = s > this.hall.from - 6 && s < this.hall.to;
    const mood = inside ? MOODS.clock : MOODS[this.zone(s + 12)] === MOODS.clock ? MOODS.river : MOODS[this.zone(s + 12)];
    blendMood(mood ?? (MOODS.roofs as Mood), 1 - Math.exp(-dt * (inside || s > this.hall.to ? 2.6 : 0.9)), this.c.post);
    for (const part of [...this.land, ...this.streets]) part.mesh.visible = part.end > s - 60 && part.start < s + 700;
    this.water.mesh.visible = s > this.river.from - 260 && s < this.river.to + 40;
    this.hall.group.visible = s > this.hall.from - 620 && s < this.hall.to + 60;
    this.hall.inside.visible = s > this.hall.from - 190;
    const t = G.uTime.value;
    for (const g of this.gears) g.node.rotation.z += dt * g.speed;
    for (const p of this.pendulums) p.node.rotation.z = flight.swingOf(p.e);
    for (const h of this.hands) {
      h.minute.rotation.z = -t * 0.35;
      h.hour.rotation.z = -t * 0.35 / 12;
    }
    this.ringing = Math.max(0, this.ringing - dt * 0.12);
    this.bells.forEach((bell, i) => {
      const a = Math.sin(t * 3.4 + i * 0.9) * 0.6 * this.ringing;
      bell.rotation.x = a;
      const clapper = bell.getObjectByName('bell_clapper');
      if (clapper) clapper.rotation.x = -a * 1.5;
    });
    if (this.lampions) {
      const near = s > this.zoneStart('castle') - 420;
      for (const mesh of this.lampions.node) mesh.visible = near;
      if (near) {
        this.lampions.base.forEach((b, i) => {
          m.makeRotationY(t * 0.2 + i).setPosition(b.x + Math.sin(t * 0.4 + i) * 0.8, b.y + Math.sin(t * 0.5 + i * 2) * 0.7, b.z);
          m.scale(sized.setScalar(1.5 + (i % 4) * 0.25));
          this.lampions?.node.forEach((mesh, k) => mesh.setMatrixAt(i, out.multiplyMatrices(m, (this.lampions as { matrices: THREE.Matrix4[] }).matrices[k] as THREE.Matrix4)));
        });
        for (const mesh of this.lampions.node) mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  before(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    if (this.water.mesh.visible) this.reflect(() => this.water.mirror(renderer, scene, camera));
  }

  override dispose(): void {
    super.dispose();
    this.water.dispose();
  }
}
const cobble = new THREE.Color('#9c90a4');
const earth = new THREE.Color();
const other = new THREE.Color();
const m = new THREE.Matrix4();
const out = new THREE.Matrix4();
const sized = new THREE.Vector3();
