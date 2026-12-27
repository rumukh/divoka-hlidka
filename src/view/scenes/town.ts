import * as THREE from 'three';

import { smooth } from '../../core/noise';
import type { Flight } from '../../game/flight';
import type { Entity } from '../../game/types';
import { type Glow, glowField } from '../effects';
import { blendMood, type Mood, type SceneryContext } from '../scenery';
import { transform } from '../scatter';
import { dress } from '../surface';
import type { WallStyle } from '../walls';
import type { Room } from './room';
import { NIGHTFALL, type Quarter, StreetScenery, VARIANT } from './street';
import { type Bench, block, BRICK, build, circle, CLOTH, disc, forge, IRON, plate, plumes, sag, STONE, WOOD } from './town-kit';
import { attic, gallery, type Loft, LOFT, loftsOf, type Site } from './town-rooms';
import { signboards, timber, yoke } from './town-things';

/** Flight 9: over the roofs of the little town, through its attics, past the bells and under the bridge. */

const night = (over: Partial<Mood> = {}): Mood => ({
  ambientTop: '#4a4fa8', ambientBottom: '#3a2438', moon: '#b0bcff', moonPower: 1.15, hazeLow: '#4a3f8c', hazeHigh: '#151644', hazeMoon: '#6f74c8',
  haze: 0.0027, mist: 0.008, mistHeight: 0, mistFall: 0.07, exposure: 1.12, ...over,
});
const ATTIC: Mood = { ambientTop: '#7a5a58', ambientBottom: '#5a3626', moon: '#b8c8ff', moonPower: 1.25, hazeLow: '#4a3048', hazeHigh: '#33264a', hazeMoon: '#20203c', haze: 0.0044, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.22 };

const QUARTERS: Readonly<Record<string, Quarter>> = {
  hill: { below: 25, plan: 'open', line: 0, lamps: 0, mood: night({ haze: 0.002 }) },
  roofs: { below: 27, plan: 'roofs', line: 0, lamps: 23, mood: night({ hazeLow: '#54408c', mistHeight: 3, mist: 0.01 }) },
  yards: { below: 15.5, plan: 'yards', line: 17, lamps: 0, mood: night({ ambientBottom: '#46283a', hazeLow: '#4e4490' }) },
  street: { below: 8.4, plan: 'street', line: 12.6, lamps: 19, mood: night({ ambientBottom: '#5a3428', hazeLow: '#5c4484', exposure: 1.18 }) },
  square: { below: 10, plan: 'square', line: 33, lamps: 21, mood: night({ ambientBottom: '#64402c', hazeLow: '#5c4484', exposure: 1.18 }) },
  attic: { below: 17, plan: 'street', line: 25, lamps: 19, mood: night({ ambientBottom: '#54303a', hazeLow: '#54408c' }) },
  belfry: { below: 34, plan: 'roofs', line: 0, lamps: 23, mood: night({ ambientTop: '#565aa8', ambientBottom: '#54382e', hazeLow: '#504890', exposure: 1.2 }) },
  river: { below: 5.4, plan: 'river', line: 40, lamps: 19, mood: night({ hazeLow: '#40489a', mist: 0.014, mistHeight: -1.6, mistFall: 0.12 }) },
  dark: { below: 27, plan: 'roofs', line: 0, lamps: 23, mood: night({ hazeLow: '#4c408c', mistHeight: 3, mist: 0.01 }) },
};
/** The same quarter when every window is dark. */
const BLACKOUT: Mood = night({ ambientTop: '#3a48a8', ambientBottom: '#1c1c44', moon: '#c4d0ff', moonPower: 1.5, hazeLow: '#2c3a80', hazeHigh: '#0c1038', haze: 0.003, mist: 0.012, mistHeight: 3, exposure: 1.16 });

const TILES = new THREE.Color('#b0604c');
const AMBER = new THREE.Color('#ffae4a');
const PANE = new THREE.Color('#1c2850');
const HEMP = new THREE.Color('#d8c49a');

export class TownScenery extends StreetScenery {
  private readonly rooms: Room[] = [];
  private readonly lofts: readonly Loft[];
  private readonly bridges: number[] = [];
  /** Places where a chimney puffs: height of its mouth. */
  private readonly mouths = new Map<string, number>();
  private readonly clappers = new Map<number, { node: THREE.Object3D; e: Entity }>();
  /** Dark = the wave is running or everything is out; back = the lights return. */
  private out: 'lit' | 'dark' | 'back' = 'lit';

  protected quarters(): Readonly<Record<string, Quarter>> {
    return QUARTERS;
  }

  constructor(context: SceneryContext) {
    super(context, 'town');
    const { path, level } = context;
    level.sections.forEach((section, i) => {
      const start = path.starts[i] as number;
      const spawn = section.spawn ?? [];
      for (const x of spawn) if (x.kind === 'jet' && x.look === 'smoke') this.mouths.set(key(start + x.at, x.x ?? 0), -1.6);
      for (const x of spawn) {
        if (x.kind !== 'post') continue;
        const place = key(start + x.at, x.x);
        if (this.mouths.has(place) && x.top !== undefined) this.mouths.set(place, x.top);
        if (x.look === 'lamp') this.beacon(this.at(start + x.at, x.x, (x.top ?? 1) - 0.8), '#ffb765', 26, 1.3, 0.08, 6);
      }
    });
    this.settle();
    this.lofts = loftsOf(path, level.sections);
    this.lofts.forEach((loft, i) => this.rooms.push(...attic(this.site(true), loft, i)));
    for (const stretch of this.stretches) {
      const { zone, from, to, quarter } = stretch;
      if (zone === 'belfry' && to - from > 120) this.rooms.push(...gallery(this.site(false), from + 36, to - 20, -(quarter.below + 6)));
      if (zone === 'hill') this.gate(to, stretch === this.stretches[0] ? -this.rear : to - 420);
      if (quarter.plan === 'river') this.harbour(from, to);
      if (zone === 'square') this.plaza(from, to);
      if (zone === 'yards') this.gardens(from, to);
      if (quarter.plan === 'roofs') this.rooftops(this.origin(stretch), to);
    }
    this.landmarks();
    this.finish();
    context.sky.mesh.visible = true;
    context.sky.look({ zenith: '#0a0a2c', middle: '#2a2468', horizon: '#6a4a94', milky: '#b48cff', auroraA: '#7a6bff', auroraB: '#ff6bc4', aurora: 0.16, stars: 1, clouds: 0.62, moonSize: 0.11 });
    this.moonAt(Math.min(480, path.length), 12, 19);
    blendMood(this.moodAt(0), 1, context.post);
  }

  /** inner: what is put there is seen only inside. */
  private site(inner: boolean): Site {
    const { path, assets, quality, shadow } = this.c;
    return {
      assets,
      path,
      rng: this.rng,
      group: this.group,
      put: (model, s, x, y, turn = 0, scale = 1, color) => {
        const p = this.at(s, x, y);
        (inner ? this.indoor : this.scatter).add(model, Math.max(0, s), transform(p.x, p.y, p.z, -path.heading(s) + turn, scale), color ? { color } : {});
      },
      lamp: (position, color, radius, power, flicker, halo) => this.lamp(position, color, radius, power, flicker, halo),
      at: (s, x, y) => this.at(s, x, y),
      casts: (mesh) => {
        if (quality.shadows) shadow.casters.add(mesh);
      },
    };
  }

  // ------------------------------------------------------------------------------ places

  /** Under the town gate the land rises, so that the way leads through the middle of its arch. Far away stands the hill of the castle. */
  protected override relief(s: number, x: number): number {
    const away = s - this.c.path.length - CASTLE.s;
    let h = away > -260 ? 74 * Math.exp(-(away ** 2 + (x - CASTLE.x) ** 2) / 14000) : 0;
    for (const { zone, to } of this.stretches) {
      if (zone !== 'hill') continue;
      const gate = to - 12;
      h += 12.6 * smooth(gate - 150, gate - 24, s) * smooth(gate + 40, gate + 8, s) * smooth(230, 90, Math.abs(x));
    }
    return h;
  }

  /** `start`: where the road to it begins. */
  private gate(end: number, start: number): void {
    const { path, assets } = this.c;
    const s = end - 12;
    this.road(start, end + 6);
    const p = this.at(s, 0, -12.6);
    this.scatter.add('gatehouse', s, transform(p.x, p.y, p.z, -path.heading(s), 1.5), { variant: VARIANT });
    for (const x of [-15, 15]) this.beacon(this.at(s - 9, x, -3), '#ffb765', 34, 1.3, 0.1, 7);
    // The town wall to both sides.
    const wall = forge(assets, 'town_wall', (bench) => {
      const stone = bench('stone');
      block(stone, 0, -14, 0, 12.2, 26, 3.4, STONE[1] as THREE.Color, 0.1);
      block(stone, 0, 12, 0, 12.2, 0.8, 4.2, STONE[2] as THREE.Color, 0.12);
      for (let i = 0; i < 4; i++) block(stone, -4.6 + i * 3.06, 12.8, 1.4, 1.8, 1.7, 1.2, STONE[0] as THREE.Color, 0.12);
      for (const x of [-3, 3]) plate(bench('window'), [[x - 0.35, 6], [x + 0.35, 6], [x + 0.35, 8.2], [x - 0.35, 8.2]], 1.72, 0.05, PANE);
    });
    const tower = forge(assets, 'town_tower', (bench) => {
      bench('stone').lathe([0, -14, 0], [0, 1, 0], [[0, 5], [30, 4.4], [30.4, 5], [32, 5], [32, 4.4]], 16, STONE[0] as THREE.Color);
      bench('roof').lathe([0, 17.6, 0], [0, 1, 0], [[0, 5.8], [3.2, 3.6], [11, 0.05]], 16, TILES);
      for (let i = 0; i < 4; i++) plate(bench('window'), disc((i - 1.5) * 1.9, 12 + (i % 2), 0.55, 10), 4.6, 0.05, AMBER);
    });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        const x = side * (28 + i * 12);
        const q = this.at(s, x, 0);
        this.scatter.add(i % 4 === 3 ? tower : wall, s, transform(q.x, this.ground(s, x), q.z, -path.heading(s), 1), { variant: VARIANT });
      }
    }
  }

  /** The road from the hills to the gate, with fences, lanterns and flowers beside it. */
  private road(from: number, to: number): void {
    const { rng } = this;
    this.pave(from, to, [-3.6, -1.8, 0, 1.8, 3.6], (x) => 0.14 - 0.012 * x * x);
    const { assets } = this.c;
    let k = 0;
    for (let s = Math.max(from, -190) + 16; s < to - 40; s += 9) {
      const side = k++ % 2 ? 1 : -1;
      if (k % 5 === 0) {
        const p = this.beside('lamp_post', s, side * 5.4, { variant: VARIANT });
        this.beacon(new THREE.Vector3(p.x, p.y + 5.2, p.z), '#ffb765', 30, 1.4, 0.08, 7);
      } else if (assets.has('fence') && k % 7 < 5) for (const x of [-6.6, 6.6]) this.beside('fence', s, x, { scale: 1.36 });
      for (let i = 0; i < 5; i++) this.beside(rng.pick(['grass_b', 'grass_b', 'fern_a', 'bush_a', 'bush_b']), s + rng.range(-5, 5), (rng.chance(0.5) ? 1 : -1) * (8 + rng.next() ** 1.6 * 44), { scale: rng.range(0.9, 1.5), turn: rng.range(0, 6) });
    }
    if (assets.has('signpost')) this.beside('signpost', Math.max(from, 0) + 96, 5.6, { scale: 1.7, turn: -Math.PI / 2 });
  }

  /** Smoke over the chimneys, in stretches so that it is culled. */
  private rooftops(from: number, to: number): void {
    const { rng } = this;
    const count = Math.round((to - from) / 11);
    const smoke = Array.from({ length: count }, (_, i) => {
      const s = from + ((i + rng.next()) / count) * (to - from);
      const p = this.at(s, (rng.chance(0.5) ? 1 : -1) * rng.range(15, 90), 0);
      return p.setY(this.floor(s) + rng.range(17.5, 20));
    });
    for (let i = 0; i < smoke.length; i += 16) this.piece(plumes(smoke.slice(i, i + 16)));
  }

  /** Cats and weathercocks on the ridges. */
  protected override onHouse(house: string, s: number, x: number, at: THREE.Vector3, turn: number): void {
    const { rng } = this;
    if (Math.abs(x) > 44 || !['house_a', 'house_b', 'house_c'].includes(house) || !rng.chance(0.13)) return;
    const f = this.c.path.frame(s, this.frame);
    const facing = Math.atan2(-Math.sign(x) * f.rx, -Math.sign(x) * f.rz) + turn;
    const back = rng.range(-2.4, 2);
    const cat = rng.chance(0.6);
    this.scatter.add(cat ? 'cat' : 'weathercock', s, transform(at.x + Math.sin(facing) * back, at.y + (house === 'house_c' ? 16.7 : 16.4), at.z + Math.cos(facing) * back, facing + rng.range(-0.7, 0.7), cat ? 1.1 : 0.9));
  }

  /** The backs of the houses: trees, sheds, wells, and more washing. */
  private gardens(from: number, to: number): void {
    const { rng } = this;
    const { assets, path } = this.c;
    const shed = forge(assets, 'garden_shed', (bench) => {
      const wood = bench('wood');
      for (let i = 0; i < 6; i++) block(wood, -1.9 + i * 0.76, 0, 1.6, 0.72, 2.8, 0.14, WOOD[i % 4] as THREE.Color, 0.04, i);
      for (const x of [-2.3, 2.3]) block(wood, x, 0, 0, 0.16, 2.9, 3.2, WOOD[2] as THREE.Color, 0.04);
      wood.quad([[-2.7, 2.7, 2.1], [2.7, 2.7, 2.1], [2.7, 3.8, -1.9], [-2.7, 3.8, -1.9]], WOOD[0] as THREE.Color, 1);
      block(wood, 0, 0, 1.75, 1.2, 2.1, 0.12, WOOD[3] as THREE.Color, 0.05);
    });
    const bed = forge(assets, 'garden_bed', (bench) => {
      for (const z of [-1.1, 1.1]) block(bench('wood'), 0, 0, z, 6, 0.5, 0.16, WOOD[1] as THREE.Color, 0.04);
      block(bench('stone'), 0, 0, 0, 5.9, 0.42, 2.1, new THREE.Color('#5a4438'), 0.02);
      for (let i = 0; i < 7; i++) for (const z of [-0.55, 0.55]) bench('petal').ball(-2.6 + i * 0.86, 0.62, z, [0.38, 0.3, 0.38], i % 3 === 1 ? SALAD : KALE, 7, 5);
    });
    let k = 0;
    for (let s = from + 6; s < to - 4; s += 9) {
      const side = k++ % 2 ? 1 : -1;
      const x = side * rng.range(12.6, 14.8);
      const thing = rng.pick(['tree', 'tree', 'shed', 'bed', 'bed', 'well', 'washing', 'washing']);
      const turn = rng.range(-0.3, 0.3);
      if (thing === 'tree') this.beside(rng.pick(['linden_a', 'birch_a']), s, x, { scale: rng.range(0.42, 0.56), turn: rng.range(0, 6), far: 'linden_lod' });
      else if (thing === 'shed') this.beside(shed, s, x, { turn, scale: 1.1 });
      else if (thing === 'bed') this.beside(bed, s, side * rng.range(3, 12), { turn: Math.PI / 2 + turn });
      else if (thing === 'well') this.beside('well', s, x, { scale: 1.15 });
      else {
        const p = this.at(s, -9.5, 0);
        this.scatter.add(rng.pick(['laundry_a', 'laundry_b']), s, transform(p.x, this.ground(s, x) + rng.range(4.6, 6.4), p.z, -path.heading(s), [1.36, 0.9, 0.9]));
      }
      if (rng.chance(0.3)) this.beside('cat', s + 3, side * rng.range(4, 9), { turn: rng.range(-2, 2) });
    }
    for (const x of [-16.4, 16.4]) for (let s = from + 14; s < to; s += 27) this.halo(this.at(s, x, this.under(s, x) + 4), 7, '#ff9d4a', 0.2);
  }

  /** Stalls that are closed for tonight, fountains and flowers around the square. */
  private plaza(from: number, to: number): void {
    const { rng } = this;
    let k = 0;
    for (let s = from + 14; s < to - 8; s += 17) {
      const side = k++ % 2 ? 1 : -1;
      const x = side * rng.range(18, 25);
      const what = ['stall', 'fountain', 'stall', 'well', 'flowers', 'tree'][k % 6] as string;
      if (what === 'stall') {
        const p = this.beside('stall', s, x, { scale: 1.35, turn: rng.range(-0.2, 0.2) });
        this.beacon(new THREE.Vector3(p.x, p.y + 4, p.z), '#ffb055', 22, 0.9, 0.2, 4);
      } else if (what === 'fountain') this.beside('fountain', s, side * 20, { scale: 1.5 });
      else if (what === 'well') this.beside('well', s, x, { scale: 1.3 });
      else if (what === 'tree') this.beside('linden_a', s, x, { scale: 0.7, turn: k, far: 'linden_lod' });
      else for (const dz of [-6, 0, 6]) this.beside('flowerbox', s + dz, x, { scale: 1.3, turn: 0 });
    }
  }

  /** The bridge, boats and lanterns on the river. */
  private harbour(from: number, to: number): void {
    const { path, level, assets } = this.c;
    const { rng } = this;
    const water = this.level(from + 20);
    // The bridge stands where the way is narrow.
    level.sections.forEach((section, i) => {
      const end = (path.starts[i] as number) + section.length;
      if (section.challenges?.length || (section.width ?? 9) > 7 || end <= from + 60 || end > to) return;
      const s = end - 16;
      const p = this.at(s, 0, 0);
      this.scatter.add('bridge', s, transform(p.x, p.y - 6.4, p.z, -path.heading(s), [1.15, 1, 1]), { variant: VARIANT });
      for (const x of [-25, 0, 25]) this.beacon(this.at(s, x, 13), '#ffc27a', 32, 1.3, 0.06, 7);
      this.bridges.push(s);
    });
    if (!assets.has('boat')) return;
    for (let s = from + 26; s < to - 16; s += rng.range(24, 38)) {
      if (this.bridges.some((b) => Math.abs(b - s) < 16)) continue;
      const side = rng.chance(0.5) ? 1 : -1;
      const p = this.at(s, side * rng.range(17, 21.5), 0);
      this.scatter.add('boat', s, transform(p.x, water - 0.1, p.z, -path.heading(s) + rng.range(-0.25, 0.25) + (side > 0 ? Math.PI : 0), 1.2));
      this.beacon(new THREE.Vector3(p.x, water + 3.6, p.z), '#ffc06a', 24, 1.1, 0.25, 4.5);
    }
  }

  /** What rises above the roofs: the church, the tower with the clock, the castle on its hill. */
  private landmarks(): void {
    const { path } = this.c;
    const { rng } = this;
    for (const { zone, from } of this.stretches) {
      if (zone === 'street') this.beside('church', from + 150, -86, { turn: 0.5, scale: 1.1, variant: VARIANT });
      if (zone === 'yards') this.beside('church', from + 260, 98, { turn: -0.7, scale: 1.05, variant: VARIANT });
    }
    // Behind the last part lie the market and the tower.
    const end = path.length;
    const beyond = (ahead: number, x: number, up: number): THREE.Vector3 => {
      const f = path.frame(end, this.frame);
      const l = Math.hypot(f.tx, f.tz) || 1;
      return new THREE.Vector3(f.px + (f.tx / l) * ahead + f.rx * x, this.floor(end) + up, f.pz + (f.tz / l) * ahead + f.rz * x);
    };
    const place = (model: string, p: THREE.Vector3, turn: number, scale: number): void => this.scatter.add(model, end - 1, transform(p.x, p.y, p.z, -path.heading(end) + turn, scale), { variant: VARIANT });
    const tower = beyond(190, 62, -4);
    place('clocktower', tower, -0.3, 1);
    // Its dial can be seen from far away: midnight.
    const facing = -path.heading(end) - 0.3;
    const dial = new THREE.Vector3(tower.x + Math.sin(facing) * 17, tower.y + 81.6, tower.z + Math.cos(facing) * 17);
    place('clock_face', dial, -0.3, 1.2);
    this.halo(dial, 30, '#ffd08a', 1);
    for (let i = 0; i < 46; i++) {
      const a = rng.range(0, 6.3);
      const r = rng.range(52, 130);
      const x = CASTLE.x + Math.cos(a) * r;
      const s = end + CASTLE.s + Math.sin(a) * r;
      this.beside(rng.pick(['spruce_far', 'spruce_far', 'round_far']), s, x, { scale: rng.range(0.7, 1.1), turn: a });
    }
    const castle = beyond(CASTLE.s, CASTLE.x, 68);
    place('castle', castle, 0.3, 1.5);
    for (let i = 0; i < 14; i++) this.halo(new THREE.Vector3(castle.x + rng.range(-50, 50), castle.y + rng.range(24, 70), castle.z + rng.range(-40, 40)), rng.range(6, 11), '#ffb25a', 0.3);
    const glow: Glow[] = Array.from({ length: 46 }, () => ({ position: beyond(rng.range(60, 240), rng.range(-70, 60), rng.range(3, 14)), size: rng.range(4, 11), color: new THREE.Color(rng.pick(['#ff6a3a', '#ffb04a', '#ff5a8a', '#ffd070', '#6ab8ff'])).multiplyScalar(0.4) }));
    this.group.add(glowField(glow));
  }

  // --------------------------------------------------------------------------- obstacles

  /** Walls inside an attic end at its boards. */
  wallStyle(e: Entity): Partial<WallStyle> {
    const loft = this.lofts.find((l) => e.s > l.from + 1 && e.s < l.to + 1);
    if (loft) return { cave: true, reach: { side: LOFT.side, up: e.look === 'planks' ? LOFT.up : 3.4, down: 1.4 }, ...(e.look === 'planks' ? { tones: ['#c08a62', '#94623f'] as const } : {}) };
    return e.look === 'facade' ? { reach: { side: 4.5, up: 3.2, down: 30 } } : {};
  }

  /** The smoke comes out of the chimneys, the fountains out of the square. */
  floorAt(s: number, x: number): number | null {
    return this.mouths.get(key(s, x)) ?? this.under(s, x) + 0.3;
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    const { width } = this.c.path.frame(e.s, this.frame);
    const holder = new THREE.Group();
    const made = (make: (bench: Bench) => void, variant = ''): THREE.Object3D => holder.add(dress(build(make), variant));
    switch (e.look) {
      case 'laundry': {
        const o = this.model(e.id % 2 ? 'laundry_a' : 'laundry_b');
        const long = width * 2 + 12;
        o.scale.set(long / 14, e.radius * 0.66, 1.2);
        // The clothes hang down from the line; their middle is where the bat gets caught.
        o.position.set(-long / 2, e.radius * 1.3, 0);
        return holder.add(o);
      }
      case 'bunting':
        return made((bench) => bunting(bench, width + 15, e.radius));
      case 'arch':
        return made((bench) => passage(bench, e, width), VARIANT);
      case 'sign':
        return made((bench) => signboards(bench, e, width));
      case 'timber':
        return made((bench) => timber(bench, width + LOFT.side + 0.4, e.radius * 0.92, e.id));
      case 'stack':
        return made((bench) => stack(bench, e.radius * 1.86));
      case 'bell':
        return this.bell(e, holder);
      case 'mast': {
        const water = this.level(e.s) - this.c.path.frame(e.s, this.frame).py;
        // A patrol may come without the models of the pond.
        const boat = this.c.assets.has('boat') ? this.model('boat') : dress(build(hull));
        boat.scale.setScalar(1.15);
        boat.position.y = water - 0.05;
        boat.rotation.y = 0.12;
        holder.add(boat);
        return made((bench) => sail(bench, water, e.high, e.radius, e.id));
      }
      case 'lamp': {
        const o = this.model('lamp_post', VARIANT);
        const foot = this.under(e.s, e.x);
        o.scale.set(1.35, (e.high - foot) / 6.1, 1.35);
        o.position.y = foot;
        return holder.add(o);
      }
      case 'chimney': {
        const foot = this.under(e.s, e.x);
        // One that puffs brings its own head along.
        const puffs = this.mouths.has(key(e.s, e.baseX));
        const model = this.model((['chimney_a', 'chimney_b', 'chimney_c'] as const)[e.id % 3] as string);
        const box = new THREE.Box3().setFromObject(model);
        const wide = (e.radius * 2) / Math.max(1, box.max.x - box.min.x);
        const top = puffs ? e.high - 7.5 : e.high - (box.max.y - box.min.y) * wide;
        if (!puffs) {
          model.scale.setScalar(wide);
          model.position.y = top;
          holder.add(model);
        }
        return made((bench) => {
          const stone = bench('stone');
          const w = e.radius * 1.8;
          block(stone, 0, foot, 0, w, top - foot + 0.1, w, BRICK[e.id % 4] as THREE.Color, 0.12, e.id);
          for (let y = top - 0.6; y > top - 14 && y > foot; y -= 4.4) block(stone, 0, y, 0, w + 0.4, 0.5, w + 0.4, STONE[1] as THREE.Color, 0.1, y);
        });
      }
      default:
        return null;
    }
  }

  /** A bell under its yoke. It swings from the beam high above. */
  private bell(e: Entity, holder: THREE.Group): THREE.Object3D {
    const scale = e.radius / 3;
    const hang = new THREE.Group();
    hang.position.y = e.low + 3.2 * scale;
    const bell = this.model('bell');
    bell.scale.setScalar(scale);
    bell.position.y = 2.9 * scale;
    const long = 10.5;
    hang.add(bell, dress(build((bench) => yoke(bench, e.radius, scale, long))));
    this.swing(e, hang, long);
    const clapper = bell.getObjectByName('bell_clapper');
    if (clapper) this.clappers.set(e.id, { node: clapper, e });
    return holder.add(hang);
  }

  // ------------------------------------------------------------------------------ update

  override cue(name: string, flight: Flight): void {
    const { uOut, uDark } = NIGHTFALL;
    if (name === 'dark') {
      const p = this.at(flight.s - 20, 0, 0);
      uOut.value.set(p.x, p.y, p.z, 0);
      uDark.value = 1;
      this.out = 'dark';
    } else if (name === 'lights' && this.out === 'dark') {
      this.out = 'back';
      this.c.sound('light', { gain: 0.9 });
    }
  }

  protected override moodAt(s: number): Mood {
    if (this.lofts?.some((l) => s > l.from + 8 && s < l.to + 12)) return ATTIC;
    return this.out === 'dark' ? BLACKOUT : super.moodAt(s);
  }

  protected override inside(s: number): boolean {
    return this.lofts.some((l) => s > l.from + 9 && s < l.to - 52);
  }

  protected override haste(s: number): number {
    return this.lofts.some((l) => s > l.from - 1 && s < l.to + 40) ? 3.4 : this.out === 'lit' ? 0.9 : 1.6;
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    const { uOut, uDark } = NIGHTFALL;
    if (this.out === 'dark') uOut.value.w = Math.min(4000, uOut.value.w + dt * (120 + uOut.value.w * 0.5));
    if (this.out === 'back') {
      uDark.value = Math.max(0, uDark.value - dt / 1.4);
      if (uDark.value === 0) {
        uOut.value.w = -1;
        this.out = 'lit';
      }
    }
    super.update(dt, flight, camera);
    for (const room of this.rooms) room.update(flight.s);
    for (const [id, { node, e }] of this.clappers) {
      if (e.s < flight.s - 30) this.clappers.delete(id);
      else if (e.move) node.rotation.z = -Math.cos((flight.now / e.move.period + (e.move.phase ?? 0)) * Math.PI * 2 - 0.6) * 0.42;
    }
  }
}

/** The castle on its hill behind the end of the way. */
const CASTLE = { s: 400, x: -130 };
const SALAD = new THREE.Color('#a8c878');
const KALE = new THREE.Color('#7fae74');
const key = (s: number, x: number): string => `${Math.round(s)}|${x.toFixed(1)}`;

/** Little flags on two ropes, one above the other. */
function bunting(bench: Bench, long: number, r: number): void {
  const cloth = bench('cloth');
  for (const [y, sink] of [[r * 0.95, 0.2], [r * 0.25, 0.3]] as const) {
    const line = sag([-long, y, 0], [long, y, 0], sink, 40);
    cloth.tube(line, 0.07, 5, HEMP);
    for (let i = 0; i < 40; i++) {
      const [x, h] = line[i] as readonly [number, number, number];
      plate(cloth, [[x + 0.1, h], [x + 0.62, h - r * 1.15], [x + 1.12, h]], 0.06 * (i % 3), 0.04, CLOTH[(i * 3 + (y > r * 0.5 ? 1 : 0)) % 8] as THREE.Color, 1.05);
    }
  }
}

/** A room over the street, from one house to the other. */
function passage(bench: Bench, e: Entity, width: number): void {
  const plaster = bench('plaster');
  const wood = bench('wood');
  const roof = bench('roof');
  const stone = bench('stone');
  const r = e.radius;
  const long = width + 9;
  const tone = new THREE.Color(['#e0b088', '#c8b8d0', '#d8c098'][e.id % 3]);
  const deep = 3.4;
  const n = Math.round((long * 2) / 3);
  for (let i = 0; i < n; i++) {
    const [x0, x1] = [-long + (2 * long * i) / n, -long + (2 * long * (i + 1)) / n];
    const x = (x0 + x1) / 2;
    plaster.board(x0, x1, [-r + 0.3, -r + 0.3], [r * 0.5, r * 0.5], deep / 2, deep, tone, 0.01, i * 3);
    wood.beam([x0, -r + 0.3, deep / 2 + 0.06], [x0, r * 0.5, deep / 2 + 0.06], 0.26, 0.2, WOOD[2] as THREE.Color, 0.03);
    plate(bench('window'), [[x - 0.42, -r * 0.42], [x + 0.42, -r * 0.42], [x + 0.42, r * 0.28], [x - 0.42, r * 0.28]], deep / 2 + 0.07, 0.05, (i * 7 + e.id) % 3 ? AMBER : PANE);
  }
  for (const y of [-r + 0.16, r * 0.5]) wood.beam([-long, y, deep / 2 + 0.04], [long, y, deep / 2 + 0.04], 0.34, 0.4, WOOD[0] as THREE.Color, 0.05);
  stone.quad([[-long, -r, -deep / 2], [long, -r, -deep / 2], [long, -r, deep / 2 + 0.2], [-long, -r, deep / 2 + 0.2]], STONE[1] as THREE.Color, 0.7);
  roof.quad([[-long, r * 0.42, deep / 2 + 0.5], [long, r * 0.42, deep / 2 + 0.5], [long, r, 0], [-long, r, 0]], TILES, [0.9, 0.9, 1.05, 1.05]);
  roof.quad([[long, r * 0.42, -deep / 2 - 0.5], [-long, r * 0.42, -deep / 2 - 0.5], [-long, r, 0], [long, r, 0]], TILES, 0.9);
  // Quarters of an arch at both ends, beside the way.
  for (const side of [-1, 1]) {
    const at = (t: number): readonly [number, number, number] => [side * (width + 1 + Math.sin(t) * 3.6), -r - 3.4 + Math.cos(t) * 3.4, 0];
    for (let i = 0; i < 6; i++) stone.beam(at((i / 6) * (Math.PI / 2)), at(((i + 1) / 6) * (Math.PI / 2)), 0.9, deep * 0.94, STONE[i % 2 ? 0 : 2] as THREE.Color, 0.08, i);
  }
}

/** The chimney of the house on its way through the attic. */
function stack(bench: Bench, w: number): void {
  const stone = bench('stone');
  const metal = bench('metal');
  const low = LOFT.floor - 0.2;
  for (let i = 0, y = low; y < LOFT.ridge; i++, y += 0.62) {
    const course = i % 2 ? [[-0.25, 0.5], [0.25, 0.5]] : [[-0.36, 0.28], [0, 0.44], [0.36, 0.28]];
    for (const [x, wide] of course as [number, number][]) block(stone, x * w, y, 0, wide * w - 0.04, 0.58, w, BRICK[(i * 7 + Math.round(x * 5) + 40) % 4] as THREE.Color, 0.05, i * 1.7 + x);
  }
  block(stone, 0, low, 0, w + 0.7, 1.1, w + 0.7, STONE[1] as THREE.Color, 0.14);
  block(metal, 0, low + 2, w / 2, 1.3, 1.3, 0.16, IRON[0] as THREE.Color, 0.06);
  plate(bench('glow'), [[-0.42, low + 2.3], [0.42, low + 2.3], [0.42, low + 2.95], [-0.42, low + 2.95]], w / 2 + 0.12, 0.05, EMBER);
}
const EMBER = new THREE.Color('#ff7a2a');

/** A plain rowing boat, 7 units long. */
function hull(bench: Bench): void {
  const wood = bench('wood');
  const n = 10;
  const half = (i: number): number => 1.35 * Math.sin(Math.min(1, 0.16 + (i / n) * 1.5) * Math.PI * 0.5) * (i === n ? 0.05 : 1 - (i / n) ** 4 * 0.7);
  for (let i = 0; i < n; i++) {
    const [z0, z1] = [3.5 - (i / n) * 7, 3.5 - ((i + 1) / n) * 7];
    const [a, b] = [half(i), half(i + 1)];
    for (const side of [-1, 1]) {
      wood.quad(side > 0 ? [[a * 0.6, -0.4, z0], [b * 0.6, -0.4, z1], [b, 0.8, z1], [a, 0.8, z0]] : [[-b * 0.6, -0.4, z1], [-a * 0.6, -0.4, z0], [-a, 0.8, z0], [-b, 0.8, z1]], WOOD[i % 2] as THREE.Color, 1);
    }
    wood.quad([[-a * 0.6, -0.1, z0], [a * 0.6, -0.1, z0], [b * 0.6, -0.1, z1], [-b * 0.6, -0.1, z1]], WOOD[2] as THREE.Color, 0.8);
  }
  for (const z of [1.4, -1]) block(wood, 0, 0.36, z, 2.3, 0.14, 0.6, WOOD[3] as THREE.Color, 0.03);
}

/** The mast of a boat at anchor, with its sail rolled around it. */
function sail(bench: Bench, water: number, top: number, r: number, seed: number): void {
  const cloth = bench('cloth');
  bench('wood').lathe([0, water, 0], [0, 1, 0], [[0, 0.34], [top - water - 0.4, 0.26], [top - water, 0.3], [top - water + 0.1, 0.001]], 10, WOOD[1] as THREE.Color);
  const [a, b] = seed % 2 ? [CLOTH[0], CLOTH[1]] : [CLOTH[2], CLOTH[1]];
  const [from, to] = [water + 1.7, top - 1];
  cloth.lathe([0, from, 0], [0, 1, 0], Array.from({ length: 25 }, (_, i): [number, number] => [((to - from) * i) / 24, r * (i === 0 || i === 24 ? 0.4 : 0.9 + 0.08 * Math.sin(i * 1.9))]), 14, (_t, i) => (Math.floor(i / 3) % 2 ? a : b) as THREE.Color, (t, k) => 1 + 0.07 * Math.sin(k * 5 + t * 16));
  for (let i = 0; i < 7; i++) cloth.tube(circle(0, 0, r * 0.98, 14).map(([x, z]) => [x, from + 0.6 + ((to - from - 1.2) * i) / 6, z] as const), 0.09, 5, HEMP, { closed: true });
  plate(cloth, [[0.1, top - 0.3], [2.4, top - 0.9], [0.1, top - 1.5]].reverse() as [number, number][], 0, 0.04, CLOTH[3] as THREE.Color);
}
