import * as THREE from 'three';

import { fbm, smooth } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity } from '../../game/types';
import { lightShaft, mistField, waterfall } from '../air';
import type { Glow } from '../effects';
import { G } from '../globals';
import { Mesher, type Point, type Tone } from '../mesher';
import type { Mood, SceneryContext } from '../scenery';
import { transform } from '../scatter';
import { surface } from '../surface';
import type { WallStyle } from '../walls';
import { Beacon } from './deep-kit';
import { axle, farm, farMill, farSails, front, haystack, hoist, HOUSE, millstone, PALE, PLASTER, sackPile, stores, timber, TIMBER, track, waterwheel, wheelFrame, windmillTower, woodenCog } from './mill-kit';
import { halo, lantern, PondKit, WOOD } from './pond-kit';
import { Waterside } from './waterside';

/** Flight 7: the old mill. Up the brook between water wheels, through the house, and over the hill with the windmills. */

const mood = (over: Partial<Mood> = {}): Mood => ({
  ambientTop: '#4a64a0', ambientBottom: '#1e2a44', moon: '#d8e4ff', moonPower: 1.4, hazeLow: '#34588c', hazeHigh: '#101c48', hazeMoon: '#8aa4d8', haze: 0.0036, mist: 0.012, mistHeight: 0, mistFall: 0.1, exposure: 1.12, ...over,
});
const inside = (over: Partial<Mood> = {}): Mood =>
  mood({ ambientTop: '#7a5c52', ambientBottom: '#5a3622', moonPower: 1.2, hazeLow: '#5c3c30', hazeHigh: '#4a3236', hazeMoon: '#141420', haze: 0.0052, mist: 0, exposure: 1.12, ...over });
const MOODS: Record<string, Mood> = {
  brook: mood(),
  wheel: mood({ ambientTop: '#5470a8', hazeLow: '#40689c', haze: 0.0044, mist: 0.018 }),
  granary: inside(),
  cogs: inside({ ambientTop: '#7c5a44', hazeLow: '#5e3a26', hazeHigh: '#46302c' }),
  stones: inside({ ambientTop: '#8a7468', ambientBottom: '#644a38', hazeLow: '#8a7462', hazeHigh: '#6c5a54', haze: 0.0082 }),
  sluice: inside({ ambientTop: '#5c6a80', ambientBottom: '#4a3a34', hazeLow: '#4a5668', hazeHigh: '#343c50', haze: 0.006 }),
  yard: mood({ ambientBottom: '#3a3034', haze: 0.0026, mist: 0.006 }),
  hill: mood({ ambientTop: '#5468a8', ambientBottom: '#3a3a34', moonPower: 1.6, hazeLow: '#4a6494', hazeMoon: '#a4b4e0', haze: 0.0019, mist: 0.006, mistFall: 0.05 }),
};

const ZONES = {
  brook: { width: 17, mood: 'brook' },
  wheel: { width: 19, mood: 'wheel' },
  granary: { width: 16, mood: 'granary', over: 11, dry: true },
  cogs: { width: 16, mood: 'cogs', over: 11, dry: true },
  stones: { width: 16, mood: 'stones', over: 11, dry: true },
  sluice: { width: 16, mood: 'sluice', over: 11, dry: true },
  yard: { width: 10, mood: 'yard', over: 13, dry: true, land: true },
  hill: { width: 8, mood: 'hill', air: true, dry: true, land: true },
  sails: { width: 8, mood: 'hill', air: true, dry: true, land: true },
  view: { width: 8, mood: 'hill', air: true, land: true },
} as const;
const ROOMS: ReadonlySet<string> = new Set(['granary', 'cogs', 'stones', 'sluice']);
const LAND: ReadonlySet<string> = new Set(['yard', 'hill', 'sails', 'view']);

const COLUMNS = [-420, -330, -260, -205, -165, -132, -106, -86, -70, -57, -46, -37, -30, -24, -19, -15, -10, -5, 0, 5, 10, 15, 19, 24, 30, 37, 46, 57, 70, 86, 106, 132, 165, 205, 260, 330, 420];

interface Stretch {
  from: number;
  to: number;
}

/** Something that turns by itself. */
interface Spinner {
  node: THREE.Object3D;
  s: number;
  speed: number;
  far: number;
  /** Driven by the water: it runs faster when the sluice is open. */
  driven: boolean;
}

export class MillScenery extends Waterside {
  private readonly kit: PondKit;
  private readonly spinners: Spinner[] = [];
  private readonly rooms: { mesh: THREE.Object3D; from: number; to: number }[] = [];
  private readonly house: Stretch[];
  private readonly falls: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  private readonly hooks: THREE.Object3D[] = [];
  /** How fast everything in the house runs: 1 as always, more after somebody has opened the sluice. */
  private power = 1;
  private racing = false;
  private clatter = 0;
  private beacon: Beacon | null = null;

  constructor(context: SceneryContext) {
    super(context, { zones: ZONES, usual: ZONES.brook, moods: MOODS, water: { deep: '#0a2238', shallow: '#3a6a70', foam: '#eef6ff', scale: 0.05, waves: 0.5, flow: 0.55 }, columns: COLUMNS, sight: [60, 430, 100] });
    this.kit = new PondKit(context.assets);
    stores(context.assets);
    this.house = this.runs((zone) => ROOMS.has(zone));
    const rng = new Random('mill');
    this.brook(rng);
    this.meadows(rng);
    this.machines();
    for (const stretch of this.house) this.build(stretch, rng);
    this.lights(rng);
    this.finish();
    context.sky.mesh.visible = true;
    context.sky.look({ zenith: '#080e2c', middle: '#1c3264', horizon: '#54709c', milky: '#a8b8ff', auroraA: '#8fd8ff', auroraB: '#8f8fff', aurora: 0.06, stars: 1, clouds: 0.7, moonSize: 0.115 });
    this.moonAt(this.zoneStart('sails') + 300, 9, 17);
    this.begin();
  }

  /** Neighbouring parts of the flight whose zones belong together. */
  private runs(belongs: (zone: string) => boolean): Stretch[] {
    const { level, path } = this.c;
    const out: Stretch[] = [];
    level.sections.forEach((section, i) => {
      if (!belongs(section.zone)) return;
      const from = path.starts[i] as number;
      const last = out.at(-1);
      if (last && Math.abs(last.to - from) < 1) last.to = from + section.length;
      else out.push({ from, to: from + section.length });
    });
    return out;
  }

  protected override ground(s: number, x: number): number {
    const wet = super.ground(s, x);
    const land = this.landAt(s);
    if (land <= 0) return wet;
    const f = this.c.path.frame(s, this.frame);
    const [u, v] = [f.px * 0.012 + x * 0.012, f.pz * 0.012];
    const a = Math.abs(x);
    // A ridge: the way runs along its back, on both sides one looks down into the valley.
    const back = f.py - 7.9 + 1.1 * fbm(u * 3, 2, v * 3, 2) * smooth(5, 26, a);
    const side = 34 * smooth(34, 190, a) - 58 * smooth(230, 400, a) * fbm(u * 0.7, 5, v * 0.7, 2) * 0.6;
    let h = back - side + 6 * fbm(u, 0, v, 3) * smooth(20, 90, a);
    // The last hill falls away below the way: there lies the deep, and wooded hills beyond it.
    const end = this.c.path.length;
    const down = smooth(end - 215, end - 5, s) * (1 - 0.45 * smooth(170, 360, a));
    const lake = this.level(end) - 9 + smooth(end + 225, end + 315, s) * (24 + 16 * fbm(u, 7, v, 3));
    h += (lake - h) * down;
    return wet + (Math.max(h, this.level(s) - 9) - wet) * land;
  }

  private indoors(s: number, more = 0): boolean {
    return this.house.some(({ from, to }) => s > from - more && s < to + more);
  }

  // ------------------------------------------------------------------------------- outside

  /** The brook: trees, reeds and stones, and the buildings of the mill. */
  private brook(rng: Random): void {
    const { path, quality, assets } = this.c;
    const tone = new THREE.Color();
    const end = path.length;
    for (let s = -20; s < end; s += 8) {
      if (this.indoors(s, 26) || this.landAt(s) > 0.2) continue;
      const w = this.halfWidth(s);
      for (const side of [-1, 1]) {
        if (!rng.chance(0.62 * Math.min(1.1, quality.density + 0.2))) continue;
        const x = side * (w + rng.range(6, 30));
        const kind = rng.pick(['willow', 'oak', 'birch', 'linden', 'spruce']);
        const model = { willow: 'willow_a', oak: 'oak_b', birch: 'birch_a', linden: 'linden_a', spruce: 'spruce_b' }[kind] as string;
        const p = this.spot(s + rng.range(-4, 4), x, 0.5);
        tone.setHSL(0.27 + rng.range(-0.04, 0.05), 0.12, 0.92);
        this.scatter.add(model, Math.max(0, s), transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.8, 1.1)), { far: `${kind}_lod`, color: tone.clone() });
      }
    }
    const low = Math.round((end / 9) * 10 * quality.density);
    for (let i = 0; i < low; i++) {
      const s = rng.range(0, end);
      if (this.indoors(s, 8) || this.landAt(s) > 0.2) continue;
      const w = this.halfWidth(s);
      const x = (rng.chance(0.5) ? 1 : -1) * (w + rng.range(-3.5, 18));
      if (Math.abs(x) < 13.5) continue;
      const p = this.spot(s, x, 0.1);
      const wet = p.y < this.level(s) + 0.1;
      const model = wet ? rng.pick(['reeds_a', 'reeds_b', 'stone_a', 'reeds_c']) : rng.pick(['grass_a', 'grass_b', 'fern_a', 'bush_a', 'bush_b', 'grass_b']);
      const place = transform(p.x, wet ? Math.max(this.level(s) - 0.9, p.y) : p.y, p.z, rng.range(0, 6.3), rng.range(0.8, 1.4));
      if (this.inTheWay(model, s, place) > 0.2) continue;
      this.scatter.add(model, s, place);
    }
    // The wood behind.
    const wood = Math.round((end / 9) * 3.4 * quality.density);
    for (let i = 0; i < wood; i++) {
      const s = rng.range(-20, end + 160);
      if (this.landAt(s) > 0.3) continue;
      const x = (rng.chance(0.5) ? 1 : -1) * (this.halfWidth(s) + 30 + rng.next() ** 1.4 * 200);
      const p = this.spot(s, x, 0.7);
      this.scatter.add(Math.abs(x) > 120 ? rng.pick(['spruce_far', 'round_far']) : rng.pick(['spruce_lod', 'oak_lod', 'birch_lod']), Math.max(0, s), transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.8, 1.35)));
    }
    // Houses along the brook, one of them with a wheel of its own.
    const [barn] = farm(assets);
    for (const { from, to } of this.runs((zone) => zone === 'brook' || zone === 'wheel')) {
      let k = 0;
      for (let s = from + 70; s < to - 60; s += 128) {
        const side = k % 2 ? 1 : -1;
        const x = side * (this.halfWidth(s) + 13);
        const p = this.spot(s, x, 0.3);
        this.scatter.add(barn as string, s, transform(p.x, p.y, p.z, -path.heading(s) - (side * Math.PI) / 2 + rng.range(-0.25, 0.25), rng.range(0.95, 1.15)));
        this.lamp(new THREE.Vector3(p.x, p.y + 5, p.z).lerp(this.afloat(s, 0, 5), 0.42), '#ffb25a', 34, 1.3, 0.12, 6);
        if (k === 1 && assets.has('mill')) {
          const q = this.spot(s + 62, -side * (this.halfWidth(s) + 18), 0);
          const mill = this.model('mill');
          mill.position.set(q.x, Math.max(q.y, this.level(s) + 0.5), q.z);
          mill.rotation.y = -path.heading(s) - (side < 0 ? Math.PI / 2 : -Math.PI / 2);
          mill.scale.setScalar(1.2);
          this.group.add(mill);
          const wheel = mill.getObjectByName('mill_wheel');
          this.rooms.push({ mesh: mill, from: s - 330, to: s + 100 });
          if (wheel) this.spinners.push({ node: wheel, s: s + 62, speed: -0.7, far: 330, driven: false });
          this.lamp(new THREE.Vector3(q.x, q.y + 10, q.z), '#ffb25a', 42, 1.2, 0.12, 8);
        }
        k++;
      }
      for (let s = from + 30; s < to - 10; s += 9.4) {
        const side = Math.floor((s - from) / 150) % 2 ? 1 : -1;
        const bank = this.halfWidth(s) + 5;
        const p = this.spot(s, side * bank, 0.1);
        if (Math.floor((s - from) / 47) % 2) this.scatter.add('fence', s, transform(p.x, p.y, p.z, -path.heading(s) + Math.PI / 2, 1.2));
      }
    }
  }

  private tree(model: string, s: number, place: THREE.Matrix4): void {
    if (this.inTheWay(model, s, place) < 0.3) this.scatter.add(model, s, place, { far: 'oak_lod' });
  }

  /** What one sees from the last hill: the deep, its lighthouse, and woods on the other side. */
  private lake(rng: Random): void {
    const { path, level } = this.c;
    if (level.sections.at(-1)?.zone !== 'view') return;
    const end = path.length;
    this.beacon = new Beacon(this.kit, end - 10);
    const { node } = this.beacon;
    this.afloat(end + 150, -34, 0.6, node.position);
    node.scale.setScalar(1.7);
    this.group.add(node);
    for (const [dx, ds, tall] of [[4, -6, 7], [-8, 4, 6], [7, 8, 5]] as const) {
      const p = this.afloat(end + 150 + ds, -34 + dx, -2);
      this.scatter.add('rock_d', end, transform(p.x, p.y, p.z, ds + dx, [tall, tall * 0.8, tall]));
    }
    for (let i = 0; i < 150; i++) {
      const s = end + rng.range(200, 318);
      const p = this.spot(s, rng.range(-300, 300), 0.7);
      if (p.y > this.level(s) + 1) this.scatter.add(rng.pick(['spruce_far', 'spruce_far', 'round_far']), end, transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.9, 1.5)));
    }
    // Boats with a lamp.
    for (const [ds, x] of [[95, 26], [190, 62], [215, -78]] as const) this.glows.push({ position: this.afloat(end + ds, x, 2), size: 7, color: new THREE.Color('#ffb45a').multiplyScalar(0.7) });
  }

  /** The hill: corn, haystacks, barns, and windmills as far as one can see. */
  private meadows(rng: Random): void {
    const { path, quality, assets } = this.c;
    const [barn] = farm(assets);
    const tower = farMill(assets);
    this.lake(rng);
    const tone = new THREE.Color();
    for (const { from, to } of this.runs((zone) => LAND.has(zone))) {
      const last = to >= path.length - 1 ? 150 : 0;
      const corn = Math.round((to - from) * 1.5 * quality.density);
      for (let i = 0; i < corn; i++) {
        const s = from + rng.range(26, to - from + last * 0.6);
        const x = (rng.chance(0.5) ? 1 : -1) * rng.range(4, 62);
        // Fields and meadows take turns.
        if (fbm(s * 0.012, Math.floor(x / 26), 0, 2) < -0.05) continue;
        const p = this.spot(s, x, 0);
        tone.setHSL(0.12 + rng.range(-0.02, 0.02), 0.5, 0.9 + rng.range(-0.1, 0.08));
        if (p.y < this.level(s) + 1) continue;
        const place = transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.9, 1.25));
        if (Math.abs(x) < 13 && this.inTheWay('mill_corn', s, place) > 0) continue;
        this.scatter.add('mill_corn', Math.max(0, s), place, { color: tone.clone() });
      }
      const grass = Math.round((to - from) * 0.8 * quality.density);
      for (let i = 0; i < grass; i++) {
        const s = from + rng.range(20, to - from + last * 0.6);
        const x = (rng.chance(0.5) ? 1 : -1) * rng.range(3, 70);
        const p = this.spot(s, x, 0.05);
        if (p.y < this.level(s) + 1) continue;
        // Short grass below the way, bushes beside it.
        const near = Math.abs(x) < 17;
        const model = near ? rng.pick(['grass_a', 'grass_b']) : rng.pick(['grass_a', 'grass_b', 'grass_b', 'bush_a']);
        const place = transform(p.x, p.y, p.z, rng.range(0, 6.3), near ? rng.range(0.4, 0.65) : rng.range(0.6, 1.1));
        if (near && this.inTheWay(model, s, place) > 0.3) continue;
        this.scatter.add(model, Math.max(0, s), place);
      }
      for (let i = 0; i < (to - from) / 24; i++) {
        const s = from + rng.range(30, to - from);
        const x = (rng.chance(0.5) ? 1 : -1) * rng.range(17, 60);
        const p = this.spot(s, x, 0.1);
        const kind = rng.next();
        if (kind < 0.55) this.scatter.add('mill_hay', s, transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(1, 1.5)));
        else if (kind < 0.86 && s < path.length - 130) this.tree(rng.pick(['linden_a', 'oak_a', 'birch_a']), s, transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.6, 0.9)));
        else if (s < path.length - 230) {
          this.scatter.add(barn as string, s, transform(p.x, p.y, p.z, -path.heading(s) - (Math.sign(x) * Math.PI) / 2, 1.1));
          this.lamp(p.clone().setY(p.y + 5), '#ffb25a', 40, 1.2, 0.1, 7);
        }
      }
      // Woods in the valley.
      for (let i = 0; i < (to - from) * 0.7 * quality.density; i++) {
        const s = from + rng.range(0, to - from + last);
        const x = (rng.chance(0.5) ? 1 : -1) * (80 + rng.next() * 280);
        const p = this.spot(s, x, 0.7);
        if (p.y < this.level(s) + 1) continue;
        this.scatter.add(Math.abs(x) < 190 ? rng.pick(['spruce_lod', 'oak_lod', 'linden_lod']) : rng.pick(['spruce_far', 'round_far', 'round_far']), Math.max(0, s), transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.9, 1.5)));
      }
      // Windmills on both sides, farther and farther away.
      let k = 0;
      for (let s = from + 60; s < to + last * 0.4; s += 62) {
        const side = k++ % 2 ? 1 : -1;
        const x = side * rng.range(34, 105);
        const p = this.spot(s, x, 0.4);
        if (p.y < this.level(s) + 6) continue;
        const size = rng.range(1.1, 1.6);
        const turn = -path.heading(Math.min(s, path.length)) + side * rng.range(0.1, 0.5);
        this.scatter.add(tower, Math.max(0, s), transform(p.x, p.y, p.z, turn, size));
        const sails = new THREE.Group();
        sails.add(farSails(this.kit));
        sails.position.set(p.x + Math.sin(turn) * 5.4 * size, p.y + 12 * size, p.z + Math.cos(turn) * 5.4 * size);
        sails.rotation.set(0, turn, rng.range(0, 6), 'YXZ');
        sails.scale.setScalar(size * 1.05);
        this.group.add(sails);
        this.spinners.push({ node: sails, s, speed: side * rng.range(0.35, 0.7), far: 430, driven: false });
        this.glows.push({ position: new THREE.Vector3(p.x, p.y + 6 * size, p.z), size: 6, color: new THREE.Color('#ffb25a').multiplyScalar(0.3) });
      }
    }
  }

  // ------------------------------------------------------------------------------ machines

  /** What does not move although it belongs to something that does. */
  private machines(): void {
    const { path } = this.c;
    for (const { s, spawn } of this.scripted('paddle')) {
      if (spawn.kind !== 'rotor') continue;
      const low = this.indoors(s) ? HOUSE.floor : this.surfaceAt(s);
      const object = spawn.x === 0 ? wheelFrame(this.kit, spawn.long, low - spawn.y) : axle(this.kit, low - spawn.y);
      this.at(s, spawn.x, spawn.y, object.position);
      object.rotation.y = -path.heading(s);
      this.group.add(object);
      this.rooms.push({ mesh: object, from: s - 260, to: s + 24 });
      if (this.indoors(s)) this.slot(s);
      // Water runs over it.
      this.glows.push({ position: this.at(s, spawn.x, low + 1.2), size: 7, color: new THREE.Color('#9fd0ff').multiplyScalar(0.18) });
    }
    for (const { s, spawn } of this.scripted('millstone')) {
      if (spawn.kind !== 'ball' || !spawn.cross) continue;
      const object = track(this.kit, spawn.y - spawn.radius, spawn.radius);
      this.at(s, 0, 0, object.position);
      object.rotation.y = -path.heading(s);
      this.group.add(object);
      this.rooms.push({ mesh: object, from: s - 230, to: s + 24 });
    }
  }

  /** The channel in the floor in which a wheel turns. */
  private slot(s: number): void {
    const m = new Mesher();
    const { half, floor } = HOUSE;
    const p = (ds: number, x: number, y: number): Point => {
      const q = this.at(s + ds, x, y);
      return [q.x, q.y, q.z];
    };
    m.quad([p(-1.9, -half, floor + 0.07), p(-1.9, half, floor + 0.07), p(1.9, half, floor + 0.07), p(1.9, -half, floor + 0.07)], PIT);
    const wood = new Mesher();
    for (const ds of [-2.1, 2.1]) wood.beam(p(ds, -half, floor + 0.15), p(ds, half, floor + 0.15), 0.5, 0.5, PALE[1] as Tone, 0.08);
    for (const [mesher, material] of [[m, surface('mouth')], [wood, surface('wood')]] as const) {
      const mesh = new THREE.Mesh(mesher.geometry(), material);
      mesh.userData.own = true;
      this.group.add(mesh);
      this.rooms.push({ mesh, from: s - 170, to: s + 20 });
    }
  }

  // ------------------------------------------------------------------------------ the house

  private build(stretch: Stretch, rng: Random): void {
    const { path, shadow, quality } = this.c;
    const { from, to } = stretch;
    const { half, floor, eaves } = HOUSE;
    const busy = [...this.scripted('millstone'), ...this.scripted('paddle')].map((q) => q.s);
    for (const [s, open] of [[from, true], [to, false]] as const) {
      if (s < 20 || s > path.length - 20) continue;
      const object = front(this.kit, open);
      this.at(s, 0, 0, object.position);
      object.rotation.y = -path.heading(s) + (open ? 0 : Math.PI);
      this.group.add(object);
      this.rooms.push({ mesh: object, from: s - 420, to: s + 30 });
      const hook = object.getObjectByName('hook');
      if (hook) this.hooks.push(hook);
      if (open) for (const x of [-10, 10]) this.lamp(this.at(s - 4, x, 4), '#ffb25a', 40, 1.5, 0.12, 0);
    }
    const bay = 8;
    const count = Math.round((to - from) / bay);
    const size = (to - from) / count;
    const chunk = 7;
    for (let start = 0; start < count; start += chunk) {
      const wood = new Mesher();
      const wall = new Mesher();
      const roof = new Mesher();
      const light = new Mesher();
      for (let i = start; i < Math.min(count, start + chunk); i++) this.bay(from + i * size, size, i, wood, wall, roof, light, rng);
      const end = Math.min(count, start + chunk);
      for (const [mesher, name, cast] of [[wood, 'wood', false], [wall, 'plaster', true], [roof, 'wood', true], [light, 'window', false]] as const) {
        if (mesher.empty) continue;
        const mesh = new THREE.Mesh(mesher.geometry(), surface(name));
        mesh.userData.own = true;
        this.group.add(mesh);
        if (cast && quality.shadows) shadow.casters.add(mesh);
        this.rooms.push({ mesh, from: from + start * size - 330, to: from + end * size + 24 });
      }
    }
    // Machinery along the walls and under the roof: everything is driven by the wheel outside.
    for (let s = from + 26; s < to - 22; s += 21) {
      const zone = this.zone(s);
      const many = zone === 'cogs' || zone === 'sluice';
      const side = Math.round((s - from) / 21) % 2 ? 1 : -1;
      const list: readonly (readonly [x: number, y: number, r: number, speed: number])[] = many
        ? [[side * (half - 1.1), 1.4, 3.2, 0.5], [side * (half - 1.2), -3.4, 1.7, -0.94], [-side * (half - 1.1), 4.2, 2.3, -0.7]]
        : [[side * (half - 1.1), 3.4, 2.4, 0.5]];
      for (const [x, y, r, speed] of list) {
        const spin = new THREE.Group();
        spin.add(woodenCog(this.kit, r, Math.round(r * 5), r > 2 ? 5 : 4));
        const holder = new THREE.Group();
        this.at(s + rng.range(-2, 2), x, y, holder.position);
        // Their axles point across the room.
        holder.rotation.y = -path.heading(s) - Math.sign(x) * (Math.PI / 2 - 0.35);
        holder.add(spin);
        this.group.add(holder);
        this.spinners.push({ node: spin, s, speed: speed * side, far: 190, driven: true });
        this.rooms.push({ mesh: holder, from: s - 190, to: s + 20 });
      }
      if (many || zone === 'stones') {
        const great = new THREE.Group();
        great.add(woodenCog(this.kit, 4.4, 20, 6));
        const holder = new THREE.Group();
        this.at(s + 10, side * 5, 10.4, holder.position);
        holder.rotation.y = -path.heading(s);
        holder.add(great);
        this.group.add(holder);
        this.spinners.push({ node: great, s: s + 10, speed: 0.4, far: 200, driven: true });
        this.rooms.push({ mesh: holder, from: s - 190, to: s + 30 });
      }
    }
    // What people have put down along the walls.
    for (let s = from + 8; s < to - 8; s += 6.2) {
      for (const side of [-1, 1]) {
        if (!rng.chance(0.72 * Math.min(1, quality.density + 0.25))) continue;
        if (busy.some((q) => Math.abs(q - s) < 5.5)) continue;
        const zone = this.zone(s);
        const model = zone === 'cogs' ? rng.pick(['mill_barrels', 'mill_sacks_b', 'mill_barrels']) : zone === 'stones' ? rng.pick(['mill_sacks_a', 'mill_sacks_b', 'mill_sacks_b']) : rng.pick(['mill_sacks_a', 'mill_sacks_a', 'mill_sacks_b', 'mill_barrels']);
        const x = side * rng.range(half - 2.2, half - 1.5);
        const p = this.at(s, x, floor + 0.1);
        const place = transform(p.x, p.y, p.z, -path.heading(s) - (side * Math.PI) / 2 + rng.range(-0.4, 0.4), rng.range(0.85, 1.05));
        if (this.inTheWay(model, s, place) > 0.05) continue;
        this.scatter.add(model, s, place);
      }
    }
    // Mice watch from the beams.
    for (let s = from + 28; s < to - 20; s += 47) {
      const beam = s - ((s - from) % size);
      const p = this.at(beam, rng.range(-7, 7), eaves + 0.42);
      const place = transform(p.x, p.y, p.z, -path.heading(s), 1.5);
      // Not where they would hide an answer.
      if (this.inTheWay('mill_mice', beam, place) < 0.3) this.scatter.add('mill_mice', s, place);
    }
    // Where the water breaks in.
    for (const run of this.runs((zone) => zone === 'sluice')) {
      if (run.from < from || run.to > to + 1) continue;
      for (let s = run.from + 34; s < run.to - 30; s += 58) {
        const side = Math.round(s / 58) % 2 ? 1 : -1;
        const sheet = waterfall(7, eaves - floor);
        this.at(s, side * (half - 0.5), eaves - 0.2, sheet.position);
        sheet.rotation.y = -path.heading(s) - (side * Math.PI) / 2;
        sheet.visible = false;
        this.falls.push(sheet);
        sheet.userData.s = s;
        this.group.add(sheet);
        this.lamp(this.at(s, side * (half - 3), -2), '#9fd4ff', 24, 0.9, 0.3, 0);
      }
    }
    const dusty = this.runs((zone) => zone === 'stones' || zone === 'granary').flatMap((run) => Array.from({ length: Math.round((run.to - run.from) / 15) }, () => ({ position: this.at(rng.range(run.from + 8, run.to - 8), rng.range(-12, 12), rng.range(-5, 6)), size: rng.range(8, 17) })));
    if (dusty.length > 0) this.group.add(mistField(dusty, '#f4e2c8', 0.2));
  }

  /** One bay of the house: floor, walls, roof, and the frame at its beginning. */
  private bay(s: number, long: number, i: number, wood: Mesher, wall: Mesher, roof: Mesher, light: Mesher, rng: Random): void {
    const { half, floor, eaves, ridge } = HOUSE;
    const p = (ds: number, x: number, y: number): Point => {
      const q = this.at(s + ds, x, y);
      return [q.x, q.y, q.z];
    };
    const face = (m: Mesher, a: Point, b: Point, c: Point, d: Point, tone: Tone, light_: readonly [number, number, number, number] | number, shift: readonly [number, number]): void => m.quad([a, b, c, d], tone, light_, shift);
    // The floor: boards along the way.
    const boards = 14;
    const wide = (half * 2) / boards;
    for (let k = 0; k < boards; k++) {
      const x = -half + k * wide;
      const tone = shade.copy(WOOD[(k + i * 3) % 4] as Tone).multiplyScalar(0.72 + rng.range(0, 0.22)).clone();
      const y = floor + rng.range(-0.04, 0.04);
      const cut = ((k * 5 + i * 3) % 7) / 7;
      for (const [a, b] of [[0, cut * long], [cut * long + 0.05, long]] as const) if (b - a > 0.3) face(wood, p(a, x + 0.03, y), p(a, x + wide - 0.03, y), p(b, x + wide - 0.03, y), p(b, x + 0.03, y), tone, 1, [k * 1.7, i * 2.3 + a]);
    }
    const window = i % 3 === 1;
    for (const side of [-1, 1]) {
      const x = side * half;
      // Seen from inside; outside nobody comes by.
      const strip = (d0: number, d1: number, y0: number, y1: number): void => {
        const [a, b] = side > 0 ? [d0, d1] : [d1, d0];
        const k = (y: number): number => 0.62 + (0.34 * (y - floor)) / (eaves - floor);
        face(wall, p(a, x, y0), p(b, x, y0), p(b, x, y1), p(a, x, y1), PLASTER[(i + (side > 0 ? 1 : 0)) % 3] as Tone, [k(y0), k(y0), k(y1), k(y1)], [s + d0, -y0]);
        face(wall, p(b, x * 1.02, y0), p(a, x * 1.02, y0), p(a, x * 1.02, y1), p(b, x * 1.02, y1), PLASTER[0] as Tone, 0.8, [s, y0]);
      };
      if (window) {
        const [m0, m1, y0, y1] = [long * 0.28, long * 0.72, 0.4, 5];
        strip(0, m0, floor - 0.3, eaves);
        strip(m1, long, floor - 0.3, eaves);
        strip(m0, m1, floor - 0.3, y0);
        strip(m0, m1, y1, eaves);
        for (const y of [y0 - 0.1, y1 + 0.1]) wood.beam(p(m0 - 0.5, x * 0.985, y), p(m1 + 0.5, x * 0.985, y), 0.36, 0.6, PALE[2] as Tone, 0.06, s);
        for (const d of [m0, m1]) wood.beam(p(d, x * 0.985, y0), p(d, x * 0.985, y1), 0.34, 0.5, PALE[1] as Tone, 0.06, s);
        wood.beam(p(long / 2, x, y0), p(long / 2, x, y1), 0.16, 0.2, TIMBER[0] as Tone, 0.03);
        wood.beam(p(m0, x, (y0 + y1) / 2), p(m1, x, (y0 + y1) / 2), 0.16, 0.2, TIMBER[0] as Tone, 0.03);
        const lit = side * G.uMoonDir.value.dot(this.v.set(this.frame.rx, 0, this.frame.rz)) > 0;
        if (lit || i % 2) {
          const shaft = lightShaft('#c8d8ff', 1.7, 3.2, 21, lit ? 0.6 : 0.24);
          this.at(s + long / 2, x * 0.98, 3.6, shaft.position);
          const goal = this.at(s + long / 2 + 3, -side * 4, floor);
          shaft.quaternion.setFromUnitVectors(DOWN, goal.sub(shaft.position).normalize());
          this.group.add(shaft);
          this.rooms.push({ mesh: shaft, from: s - 150, to: s + 16 });
        }
      } else strip(0, long, floor - 0.3, eaves);
      wood.beam(p(0, x * 0.988, floor + 0.16), p(long, x * 0.988, floor + 0.16), 0.36, 0.3, TIMBER[(i + 2) % 3] as Tone, 0.05, s);
      // Roof: boards on rafters, and a dark layer behind them.
      const rows = 6;
      {
        const [a, b] = side > 0 ? [0, long] : [long, 0];
        face(roof, p(a, x * 1.06, eaves - 0.3), p(b, x * 1.06, eaves - 0.3), p(b, 0, ridge + 0.4), p(a, 0, ridge + 0.4), TIMBER[1] as Tone, 0.3, [0, s]);
      }
      for (let k = 0; k < rows; k++) {
        const [t0, t1] = [k / rows, (k + 1) / rows];
        const [x0, x1] = [x * (1 - t0) * 1.02, x * (1 - t1) * 1.02];
        const [y0, y1] = [eaves + (ridge - eaves) * t0, eaves + (ridge - eaves) * t1 - 0.03];
        const [a, b] = side > 0 ? [0, long] : [long, 0];
        const tone = shade.copy(TIMBER[(k + i) % 3] as Tone).multiplyScalar(0.8 + rng.range(0, 0.25)).clone();
        face(roof, p(a, x0, y0), p(b, x0, y0), p(b, x1, y1), p(a, x1, y1), tone, 0.75, [k * 2.1 + i, s]);
      }
      const rafter = (d: number, thick: number): void => wood.beam(p(d, x * 1.0, eaves - 0.2), p(d, 0, ridge - 0.35), thick, thick, TIMBER[i % 3] as Tone, 0.08, s + d);
      rafter(0.4, 0.7);
      rafter(long / 2, 0.36);
      // The frame.
      wood.beam(p(0.4, x * 0.975, floor), p(0.4, x * 0.975, eaves), 0.95, 0.8, PALE[(i + 1) % 4] as Tone, 0.12, s);
      wood.beam(p(0.4, x * 0.96, eaves - 4.6), p(0.4, x * 0.96 - side * 4.4, eaves + 0.2), 0.5, 0.5, TIMBER[(i + 1) % 3] as Tone, 0.08, s);
      if (!window) wood.beam(p(0.8, x * 0.99, floor + 0.3), p(long - 0.2, x * 0.99, eaves - 0.4), 0.42, 0.42, TIMBER[2] as Tone, 0.06, s);
      wood.beam(p(0, x * 0.985, eaves), p(long, x * 0.985, eaves), 0.6, 0.6, PALE[3] as Tone, 0.1, s);
      if (i % 2 === (side > 0 ? 0 : 1)) {
        const q = p(1.1, x * 0.93, 3.4);
        lantern(wood, light, q[0], q[1], q[2], 2);
        const at = this.at(s + 1.1, x * 0.9, 2.2);
        this.lamp(at, '#ffa648', 27, 0.92, 0.14, 4.6);
      }
    }
    wood.beam(p(0.4, -half, eaves + 0.05), p(0.4, half, eaves + 0.05), 0.75, 0.75, PALE[i % 4] as Tone, 0.12, s);
    wood.beam(p(0.4, -half * 0.5, eaves + (ridge - eaves) * 0.5), p(0.4, half * 0.5, eaves + (ridge - eaves) * 0.5), 0.5, 0.5, TIMBER[0] as Tone, 0.08, s);
    wood.beam(p(0, 0, ridge - 0.5), p(long, 0, ridge - 0.5), 0.6, 0.6, TIMBER[1] as Tone, 0.08, s);
  }

  // ------------------------------------------------------------------------------- lights

  private lights(rng: Random): void {
    const { path } = this.c;
    const end = path.length + 120;
    const flies: { s: number; glow: Glow }[] = [];
    for (let i = 0; i < path.length * 0.2; i++) {
      const s = rng.range(0, end);
      if (this.indoors(s, 6)) continue;
      const x = (rng.chance(0.5) ? 1 : -1) * rng.range(8, 46);
      const p = this.spot(s, x);
      flies.push({ s, glow: { position: p.setY(Math.max(p.y, this.level(s)) + rng.range(1, 8)), size: rng.range(0.55, 1.05), color: new THREE.Color(rng.chance(0.75) ? '#d8ff6a' : '#ffd86a'), roam: 2.4, blink: 0.95 } });
    }
    // Flour in the light of the lanterns.
    for (const { from, to } of this.house) {
      for (let i = 0; i < (to - from) * 0.42; i++) {
        const s = rng.range(from + 4, to - 4);
        flies.push({ s, glow: { position: this.at(s, rng.range(-13, 13), rng.range(-6, 9)), size: rng.range(0.22, 0.5), color: new THREE.Color('#fff0d0').multiplyScalar(0.55), roam: 1.6, blink: 0.5 } });
      }
    }
    this.sparkle(flies, 1);
    const mist = this.runs((zone) => zone === 'brook' || zone === 'wheel').flatMap(({ from, to }) =>
      Array.from({ length: Math.round((to - from) / 13) }, () => {
        const s = rng.range(from, to);
        return { position: this.afloat(s, rng.range(-1, 1) * (this.halfWidth(s) + 6), rng.range(0.8, 4)), size: rng.range(10, 24) };
      }),
    );
    if (mist.length > 0) this.group.add(mistField(mist, '#b8ccf0', 0.28));
    for (let s = 40; s < path.length; s += 84) {
      if (this.indoors(s, 10) || this.landAt(s) > 0.5) continue;
      const side = Math.round(s / 84) % 2 ? 1 : -1;
      const p = this.spot(s, side * (this.halfWidth(s) + 2), 0);
      this.scatter.add('mushroom_b', s, transform(p.x, p.y, p.z, s, 0.8), { color: new THREE.Color('#a8d8ff') });
      this.lamp(p.clone().setY(p.y + 2), '#9fc8ff', 22, 0.8, 0.1, 6);
    }
  }

  // ----------------------------------------------------------------------------- obstacles

  /** Water wheels are larger than any arm from the shelf. */
  hazard(e: Entity): THREE.Object3D | null {
    if (e.kind !== 'rotor' || e.look !== 'paddle') return null;
    return waterwheel(this.kit, e.arms, e.long, e.radius, e.baseX === 0 && e.long > 8.8);
  }

  wallStyle(e: Entity): Partial<WallStyle> {
    if (!this.indoors(e.s, 2)) return {};
    const f = this.c.path.frame(e.s, this.frame);
    return { cave: true, reach: { side: HOUSE.half - f.width, up: HOUSE.eaves - f.height + 0.4, down: -HOUSE.floor - f.height } };
  }

  override floorAt(s: number): number {
    return this.indoors(s) ? HOUSE.floor : super.floorAt(s);
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    const f = this.c.path.frame(e.s, this.frame);
    const { width, py } = f;
    const holder = new THREE.Group();
    const within = this.indoors(e.s, 1);
    const low = within ? HOUSE.floor : this.landAt(e.s) > 0.5 ? this.ground(e.s, e.baseX) - py : this.surfaceAt(e.s);
    switch (e.look) {
      case 'stone': {
        const o = this.model('stone_b');
        const tall = e.high - low + 0.8;
        o.scale.set(e.radius / 1.6, tall / 1.7, e.radius / 1.6);
        o.position.y = low - 0.8;
        o.rotation.y = e.phase;
        holder.add(o);
        return holder;
      }
      case 'kite': {
        const o = this.kit.prop('kite', e.radius);
        holder.add(o, halo('#ffb060', e.radius * 1.9));
        const tail = o.getObjectByName('kite_tail');
        if (tail) this.move(e, tail, (_e, node) => (node.rotation.z = Math.sin(G.uTime.value * 3.1 + e.phase) * 0.45));
        return holder;
      }
      case 'barrel':
        holder.add(this.kit.prop('barrel', e.radius));
        return holder;
      case 'sack':
        holder.add(sackPile(this.kit, e.radius, low, e.high));
        return holder;
      case 'timber':
        holder.add(timber(this.kit, e.radius, within ? HOUSE.half : Math.round(width) + 6));
        return holder;
      case 'hoist':
        holder.add(e.low + e.high < 0 ? hoist(this.kit, 0.9 - HOUSE.half, e.high, e.radius) : hoist(this.kit, e.low, HOUSE.half - 0.9, e.radius));
        return holder;
      case 'gear': {
        const o = woodenCog(this.kit, e.radius, 15, 5);
        const back = new THREE.Group();
        back.add(o);
        holder.add(back);
        const way = Math.sign(e.baseX || 1);
        this.move(e, back, (_e, node, _flight, dt) => {
          node.rotation.z += dt * 0.9 * way * this.power;
        });
        return holder;
      }
      case 'millstone':
        holder.add(millstone(this.kit, e.radius));
        return holder;
      case 'haystack':
        holder.add(haystack(this.kit, e.radius, low - 0.3, e.high));
        return holder;
      case 'windmill':
        holder.add(windmillTower(this.kit, e.radius, Math.round(low) - 0.5, 1.6));
        return holder;
      default:
        return null;
    }
  }

  // ------------------------------------------------------------------------------- moments

  override cue(name: string): void {
    if (name !== 'sluice') return;
    this.racing = true;
    this.c.sound('gate_open', { gain: 0.8, rate: 0.8 });
    this.c.sound('splash_l', { gain: 0.9, delay: 0.35, rate: 0.75 });
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const t = G.uTime.value;
    const zone = this.zone(s);
    if (zone !== 'sluice') this.racing = false;
    this.power = THREE.MathUtils.damp(this.power, this.racing ? 5.5 : 1, this.racing ? 0.16 : 1.4, dt);
    for (const { mesh, from, to } of this.rooms) mesh.visible = s > from && s < to;
    this.beacon?.update(s, t, camera);
    for (const spinner of this.spinners) {
      const ahead = spinner.s - s;
      const near = ahead > -30 && ahead < spinner.far;
      if (spinner.far > 400) spinner.node.visible = near;
      if (near) spinner.node[spinner.speed === -0.7 ? 'rotateX' : 'rotateZ'](dt * spinner.speed * (spinner.driven ? this.power : 1));
    }
    for (const hook of this.hooks) hook.rotation.z = Math.sin(t * 1.1) * 0.12;
    const wet = this.racing ? 1 : 0;
    for (const sheet of this.falls) {
      const ahead = (sheet.userData.s as number) - s;
      sheet.visible = wet > 0 && ahead < 170 && ahead > -20;
      if (sheet.visible && Math.random() < dt * 16) {
        this.drops.burst({ position: this.v.copy(sheet.position).setY(sheet.position.y - 13.6), count: 4, velocity: SPRAY, colors: ['#ffffff', '#bfe0ff'], spread: 5, size: 0.4, life: 0.8, gravity: 12, radius: 2.5, power: 0.7 }, t);
      }
    }
    this.spray(dt, flight, t);
    this.clatter -= dt * this.power;
    if (this.indoors(s) && this.clatter < 0 && !flight.challenge) {
      this.clatter = 0.62;
      this.c.sound('gear', { gain: 0.2, rate: 0.62 + Math.random() * 0.08, pan: Math.random() - 0.5 });
    }
  }

  /** Water drips and splashes from the paddles, flour trickles from the roof. */
  private spray(dt: number, flight: Flight, t: number): void {
    const { entities, first } = flight;
    for (let i = first; i < entities.length; i++) {
      const e = entities[i] as Entity;
      const ahead = e.s - flight.s;
      if (ahead > 120) break;
      if (e.look !== 'paddle' || ahead < 0 || Math.random() > dt * 24) continue;
      const a = Math.random() * Math.PI * 2;
      const r = e.long * (0.86 + Math.random() * 0.2);
      this.at(e.s, e.baseX + Math.cos(a) * r, e.baseY + Math.sin(a) * r, this.v);
      this.drops.burst({ position: this.v, count: 2, colors: ['#ffffff', '#a8d4ff'], spread: 1.6, size: 0.26, life: 0.9, gravity: 14, power: 0.8 }, t);
      if (Math.random() < 0.5) {
        this.at(e.s - 1, e.baseX + (Math.random() - 0.5) * 7, this.floorAt(e.s) + 0.3, this.v);
        this.drops.burst({ position: this.v, count: 5, velocity: SPRAY, colors: ['#ffffff', '#c8e4ff'], spread: 4, size: 0.36, life: 0.8, gravity: 13, radius: 1.5, power: 0.7 }, t);
      }
    }
  }

  override dispose(): void {
    super.dispose();
    this.kit.dispose();
  }
}

const shade = new THREE.Color();
const PIT = new THREE.Color('#0c1018');
const DOWN = new THREE.Vector3(0, -1, 0);
const SPRAY = new THREE.Vector3(0, 6, 0);
