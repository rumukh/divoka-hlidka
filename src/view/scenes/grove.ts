import * as THREE from 'three';

import { smooth } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity } from '../../game/types';
import { mistField } from '../air';
import { G } from '../globals';
import { Mesher, type Point, tones } from '../mesher';
import type { Mood, SceneryContext } from '../scenery';
import { transform } from '../scatter';
import { type Lamp, surface } from '../surface';
import { Cavern, mood, type Part, type Room, standing } from './cavern';
import { MICE, settle, SNAILS } from './dwellers';
import { Crowd, daylight, fungus, fungusMaterial, kindle, litAt, measures, type Member, type Mote, motes, puffball, type Species, spread } from './fungi';
import { River } from './river';

/** Flight 2: a forest of giant glowing mushrooms. Its light can go out, and come back in waves. */

interface Grove extends Room {
  /** Colours of the caps. */
  tones: readonly string[];
  /** Mushrooms for every 10 units of the way: large ones and small ones, and the size of the large ones. */
  giants: number;
  small: number;
  size: readonly [number, number];
  /** Caps may close above the way. */
  canopy: boolean;
  ferns: number;
  spores: number;
}

const PINK = '#ff3fc8';
const CYAN = '#23d9ff';
const GREEN = '#39ff8e';
const VIOLET = '#8f5bff';
const AMBER = '#ffb04a';
const ROCK = { rock: '#6a5fa8', rock2: '#3c3f86', moss: '#3f8a86', mossy: 0.85 };
const ROOMS: Record<string, Grove> = {
  rim: { ...ROCK, margin: 42, roof: 30, floor: 24, vein: '#c05bff', tones: [PINK, VIOLET, CYAN, PINK], giants: 11, small: 5, size: [1.2, 2.9], canopy: false, ferns: 1, spores: 1.4, mood: mood('#7a50c8', '#42248c', 0.005, 1.22) },
  glade: { ...ROCK, margin: 25, roof: 26, floor: 6.5, moss: '#2f9a8a', vein: '#35e8d8', tones: [CYAN, GREEN, CYAN, VIOLET, PINK], giants: 5.5, small: 11, size: [0.9, 2.7], canopy: true, ferns: 4, spores: 1.6, mood: mood('#3f80c0', '#1b4f88', 0.0066, 1.24) },
  stalks: { ...ROCK, margin: 20, roof: 26, floor: 5, moss: '#7a4a9a', vein: '#ff5bd8', tones: [PINK, PINK, VIOLET, CYAN], giants: 9, small: 8, size: [1.6, 3], canopy: true, ferns: 3, spores: 1, mood: mood('#9048bc', '#521c7c', 0.0084, 1.22) },
  puffs: { ...ROCK, margin: 22, roof: 22, floor: 5.5, moss: '#4a9a5a', vein: '#7dff6a', tones: [GREEN, GREEN, CYAN, AMBER], giants: 6, small: 13, size: [0.9, 2.5], canopy: true, ferns: 4, spores: 2.4, mood: mood('#3f9a84', '#14584c', 0.0078, 1.24) },
  roots: { ...ROCK, margin: 16, roof: 17, floor: 5.5, rock: '#75629a', rock2: '#46407c', moss: '#5a6a9a', vein: '#ffa04a', tones: [VIOLET, AMBER, CYAN, PINK], giants: 5, small: 11, size: [0.8, 2.1], canopy: true, ferns: 3, spores: 1, mood: mood('#6456b4', '#30296e', 0.0086, 1.22) },
  caps: { ...ROCK, margin: 38, roof: 28, floor: 17, vein: '#8f7bff', tones: [PINK, CYAN, GREEN, VIOLET], giants: 14, small: 4, size: [1.1, 3], canopy: false, ferns: 1, spores: 1.4, mood: mood('#6c5cd4', '#382c94', 0.0052, 1.24) },
  hush: { ...ROCK, margin: 18, roof: 22, floor: 5, rock: '#4a4a80', rock2: '#2c3060', moss: '#2c4a6a', vein: '#0a1030', tones: [VIOLET, CYAN, PINK, GREEN], giants: 8, small: 9, size: [1.4, 2.8], canopy: true, ferns: 3, spores: 3, mood: mood('#161d48', '#070b22', 0.0135, 1.2) },
  bloom: { ...ROCK, margin: 40, roof: 32, floor: 13, vein: '#ff7bf0', tones: [PINK, CYAN, GREEN, VIOLET, AMBER], giants: 13, small: 9, size: [1.1, 3.1], canopy: false, ferns: 2, spores: 2.6, mood: mood('#9a60e4', '#5a2ca4', 0.0044, 1.28) },
  brook: { ...ROCK, margin: 24, roof: 24, floor: 6.5, moss: '#2f8a9a', vein: '#38c8ff', tones: [CYAN, CYAN, VIOLET, GREEN], giants: 6, small: 10, size: [0.9, 2.6], canopy: false, ferns: 4, spores: 1.6, mood: mood('#3f88c8', '#175494', 0.0062, 1.24) },
};

/** Water lies this deep below the corridor, as a share of the depth of the ground. */
const POOL = 0.72;
/** Obstacles have an edge of warm light. */
const EDGE = '#ffc890';

interface Shine {
  lamp: Lamp;
  base: THREE.Color;
  s: number;
}

export class GroveScenery extends Cavern {
  private readonly spell = daylight();
  private readonly crowds: Crowd[] = [];
  private readonly shines: Shine[] = [];
  private readonly airs: { mesh: THREE.Mesh; from: number; to: number }[] = [];
  private readonly water: River;
  private readonly things = new Map<number, THREE.Object3D>();
  private readonly swaying: { e: Entity; lean: THREE.Vector3 }[] = [];
  private readonly shapes = new Map<string, THREE.BufferGeometry>();
  private readonly paints = new Map<string, THREE.ShaderMaterial>();
  private readonly many: THREE.ShaderMaterial;
  private s = 0;
  private dark = 0;
  private next = 0;

  constructor(context: SceneryContext) {
    super(context, ROOMS, 'stalks', { beyond: 150, step: 3, segments: 84, view: 350 });
    settle(context.assets);
    this.many = fungusMaterial(this.spell);
    const rng = new Random('grove');
    const members = new Map<string, Member[]>();
    this.plant(rng, members);
    for (const part of this.parts('glade', 'stalks', 'puffs', 'caps', 'brook', 'rim')) this.dwell(part, rng, members);
    for (const [key, list] of members) {
      const [species, seed, detail] = key.split('|') as [Species, string, string];
      const crowd = new Crowd(this.shape(key, () => fungus(species, Number(seed), Number(detail))), this.many, list, 350);
      this.crowds.push(crowd);
      this.group.add(crowd.mesh);
    }
    this.undergrowth(rng);
    for (const part of this.parts('roots')) this.rootwork(part, rng);
    this.air(rng);
    this.water = this.pools();
    this.group.add(this.water.group);
    this.finish();
    context.sky.mesh.visible = false;
  }

  private look(s: number): Grove {
    return this.room(Math.min(s, this.c.path.length - 1)) as Grove;
  }

  private shape(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let found = this.shapes.get(key);
    if (!found) this.shapes.set(key, (found = make()));
    return found;
  }

  private asked(s: number): boolean {
    const { path, level } = this.c;
    return level.sections.some((section, i) => section.challenges?.length && s > (path.starts[i] as number) - 14 && s < (path.starts[i] as number) + section.length + 32);
  }

  // ------------------------------------------------------------------------------- planting

  /** Largest size up to `size` at which a mushroom leaves the way free, or 0. */
  private fit(species: Species, s: number, x: number, floor: number, size: number, canopy: boolean): number {
    const { wide, rim, stem } = measures(species);
    const { width, height } = this.c.path.frame(s, this.frame);
    const low = -height - 0.9;
    const high = height + 1.4 + (this.asked(s) ? 3 : 0);
    const away = Math.abs(x);
    for (let k = size; k > 0.22; k *= 0.84) {
      if (floor + 10.6 * k < low) return k;
      if (away - stem * k * 1.4 < width + 0.5) continue;
      if (away - wide * k > width + 0.5 || (canopy && floor + (rim - 1) * k > high)) return k;
    }
    return 0;
  }

  private add(members: Map<string, Member[]>, species: Species, s: number, p: THREE.Vector3, size: number, turn: number, tone: THREE.Color, seed: number): THREE.Matrix4 {
    const key = `${species}|${seed < 0.5 ? 1 : 2}|${size > 0.85 ? 1 : 0.5}`;
    const list = members.get(key) ?? [];
    const matrix = transform(p.x, p.y, p.z, turn, size);
    list.push({ s, matrix, tone, seed });
    members.set(key, list);
    return matrix;
  }

  private plant(rng: Random, members: Map<string, Member[]>): void {
    const { path, quality } = this.c;
    const dense = Math.max(0.45, Math.min(1.15, quality.density));
    const halos: { s: number; mote: Mote }[] = [];
    let lampAt = 6;
    let lampSide = 1;
    for (let s = -8; s < path.length + 112; s += 5) {
      const look = this.look(Math.max(0, s));
      const { width } = path.frame(Math.max(0, s), this.frame);
      const reach = width + look.margin * 0.9;
      for (const [large, count] of [[true, look.giants], [false, look.small]] as const) {
        const n = (count * dense) / 2;
        for (let k = 0; k < Math.floor(n) + (rng.chance(n % 1) ? 1 : 0); k++) {
          const at = s + rng.range(0, 5);
          // Many near the way, some far away.
          const x = (rng.chance(0.5) ? 1 : -1) * (large ? rng.range(0, 1) ** 0.85 * reach : Math.min(reach, 2 + rng.next() ** 1.5 * reach));
          const floor = this.ground(at, x);
          const species = large ? rng.pick(['parasol', 'parasol', 'parasol', 'bell', 'funnel', 'bolete'] as const) : rng.pick(['bell', 'bell', 'parasol', 'bolete'] as const);
          const wanted = large ? rng.range(look.size[0], look.size[1]) * (0.75 + 0.35 * smooth(width, reach, Math.abs(x))) : rng.range(0.16, 0.5);
          const size = this.fit(species, at, x, floor, wanted, look.canopy);
          if (size === 0) continue;
          const tone = new THREE.Color(rng.pick(look.tones));
          const p = this.at(at, x, floor - 0.12 * size);
          this.add(members, species, Math.max(0, at), p, size, rng.range(0, 6.3), tone, rng.next());
          const { rim } = measures(species);
          if (size > 1 && halos.length < 1400) halos.push({ s: at, mote: { position: this.at(at, x, floor + (rim + 0.6) * size), size: 7.5 * size, color: tone.clone().multiplyScalar(0.2) } });
          // Lights: the nearest caps, left and right in turn.
          if (size > 0.8 && at > lampAt && x * lampSide > 0 && Math.abs(x) < width + 17) {
            lampAt = at + 15 / Math.max(0.6, dense);
            lampSide = -lampSide;
            const y = Math.min(floor + (rim - 1.4) * size, 9);
            this.shine(this.at(at, x * 0.96, y), tone, 25 + 7 * size, 1.45, at);
          }
        }
      }
    }
    halos.sort((a, b) => a.s - b.s);
    for (let from = -20; from < path.length + 120; from += 160) {
      const list = halos.filter((h) => h.s >= from && h.s < from + 160).map((h) => h.mote);
      if (list.length) this.fly(motes(list, this.spell, 0, 0), from, from + 160);
    }
  }

  private fly(mesh: THREE.Mesh, from: number, to: number): void {
    this.group.add(mesh);
    this.airs.push({ mesh, from, to });
  }

  /** A lamp that obeys the spell. */
  private shine(p: THREE.Vector3, tone: THREE.Color, radius: number, power: number, s: number): void {
    const lamp = this.light(p, tone, radius, power, 0.04);
    this.shines.push({ lamp, base: lamp.color.clone(), s });
  }

  /** Snails with lanterns and sleeping mice, each on a cap at the height of the bat. */
  private dwell(part: Part, rng: Random, members: Map<string, Member[]>): void {
    const { path } = this.c;
    const asks = !!part.section.challenges?.length;
    const top = new THREE.Vector3();
    for (let s = part.from + 24, k = Math.round(part.from); s < part.to - 10; s += asks ? 34 : rng.range(58, 92), k++) {
      const side = k % 2 ? 1 : -1;
      const { width, height } = path.frame(s, this.frame);
      const species = k % 5 === 0 ? 'bolete' : 'parasol';
      const { wide } = measures(species);
      const goal = rng.range(-height * 0.75, asks ? -height * 0.35 : height * 0.25);
      let x = width + 6;
      let size = 1;
      // Where a cap of that height leaves the way free.
      for (let i = 0; i < 3; i++) {
        size = (goal - this.ground(s, side * x)) / 10;
        x = width + 0.8 + wide * Math.min(size, 2.6);
      }
      const floor = this.ground(s, side * x);
      if (size < 0.35 || size > 2.6 || x - wide * size < width + 0.3) continue;
      const tone = new THREE.Color(rng.pick(this.look(s).tones));
      const seed = 0.3;
      const matrix = this.add(members, species, s, this.at(s, side * x, floor), size, rng.range(0, 6.3), tone, seed);
      const shape = this.shape(`${species}|1|${size > 0.85 ? 1 : 0.5}`, () => fungus(species, 1, size > 0.85 ? 1 : 0.5));
      this.crown(shape, top).applyMatrix4(matrix);
      const down = this.at(s, 0, 0).sub(top).setY(0).normalize();
      const back = new THREE.Vector3(-this.frame.tx, 0, -this.frame.tz).multiplyScalar(0.9).add(down);
      const turn = Math.atan2(back.x, back.z);
      const sleeper = k % 3 === 1;
      top.y -= species === 'bolete' ? 0.05 : 0.24 * size;
      const host = sleeper ? rng.pick(MICE) : rng.pick(SNAILS);
      const scale = sleeper ? 1.25 : 1.05;
      this.scatter.add(host, s, transform(top.x, top.y, top.z, turn + rng.range(-0.3, 0.3), Math.min(scale, 0.7 * wide * size)));
      if (!sleeper) this.lamp(top.clone().add(new THREE.Vector3(0, 2.4, 0)), '#ffc860', 13, 0.8, 0.15, 3.4);
      this.shine(this.at(s, side * x * 0.9, goal + 2.6), tone, 18, 0.8, s);
    }
  }

  private readonly crowns = new Map<THREE.BufferGeometry, THREE.Vector3>();
  /** The highest point of a cap. */
  private crown(geometry: THREE.BufferGeometry, out: THREE.Vector3): THREE.Vector3 {
    let found = this.crowns.get(geometry);
    if (!found) {
      const position = geometry.getAttribute('position');
      let best = 0;
      for (let i = 0; i < position.count; i++) if (position.getY(i) > position.getY(best)) best = i;
      found = new THREE.Vector3().fromBufferAttribute(position, best);
      this.crowns.set(geometry, found);
    }
    return out.copy(found);
  }

  private undergrowth(rng: Random): void {
    const { path, quality } = this.c;
    const tone = new THREE.Color();
    for (let s = 0; s < path.length + 90; s += 10) {
      const look = this.look(s);
      const { width } = path.frame(s, this.frame);
      const n = look.ferns * quality.density;
      for (let k = 0; k < Math.floor(n) + (rng.chance(n % 1) ? 1 : 0); k++) {
        const x = (rng.chance(0.5) ? 1 : -1) * rng.range(width * 0.3, width + 15);
        const at = s + rng.range(0, 10);
        const p = this.onFloor(at, x, 0.1);
        tone.set(rng.pick(look.tones)).lerp(new THREE.Color('#5fd0c8'), 0.6).multiplyScalar(0.75);
        this.put(rng.pick(['fern_a', 'fern_a', 'grass_a', 'grass_b']), at, rng.range(0.8, 1.7), standing(p, rng.range(0, 6.3)), tone);
      }
      if (rng.chance(0.5)) {
        const p = this.onFloor(s, (rng.chance(0.5) ? 1 : -1) * rng.range(width, width + look.margin * 0.7), 0.3);
        this.put(rng.pick(['rock_b', 'rock_c', 'rock_d']), s, rng.range(0.7, 1.8), standing(p, rng.range(0, 6.3)));
      }
      if (rng.chance(0.55)) {
        const { p } = this.onWall(s, Math.PI / 2 + rng.range(-0.9, 0.9), 0.8);
        this.put(rng.pick(['stalactite_a', 'stalactite_b', 'stalactite_c']), s, rng.range(0.8, 1.8), standing(p, rng.range(0, 6.3)));
      }
    }
  }

  /** Thick roots that wind along the walls and across the roof. */
  private rootwork(part: Part, rng: Random): void {
    const { path } = this.c;
    const shades = tones('#8a6274', '#6e4c66', '#a27a80', '#5c4460');
    const long = 78;
    for (let from = part.from - 6; from < part.to; from += long) {
      const mesher = new Mesher();
      const middle = this.at(from + long / 2, 0, 0);
      // The mesh hangs from its highest point: bark in the wind moves with its height.
      const origin = new THREE.Vector3(middle.x, middle.y + 40, middle.z);
      for (let k = 0; k < 9; k++) {
        const side = k % 2 ? 1 : -1;
        const over = k > 6;
        const points: Point[] = [];
        const lift = rng.range(-0.9, 0.9);
        const drift = rng.range(-0.02, 0.02);
        const wave = rng.range(0, 6);
        for (let i = 0; i <= 9; i++) {
          const s = from - 4 + ((long + 8) * i) / 9;
          const { width, height } = path.frame(s, this.frame);
          const q = over
            ? this.at(from + long * (0.2 + 0.5 * (k - 7)) + Math.sin(i * 0.8 + wave) * 4, (i / 4.5 - 1) * (width + 12), height + 3.6 + 2.6 * (1 - (i / 4.5 - 1) ** 2) * (1 + 0.3 * lift) + Math.sin(i * 1.7 + wave) * 0.6 - 7 * Math.abs(i / 4.5 - 1) ** 3)
            : this.at(s, side * (width + 2.6 + (k >> 1) * 1.5 + 1.1 * Math.sin(i * 0.9 + wave)), (lift + drift * (i - 5) * 8) * height * 0.95 + 1.4 * Math.sin(i * 1.3 + wave));
          points.push([q.x - origin.x, q.y - origin.y, q.z - origin.z]);
        }
        const thick = rng.range(0.5, 1.15);
        mesher.tube(points, (t) => thick * (0.65 + 0.5 * Math.sin(t * Math.PI)), 9, rng.pick(shades), { caps: false, bump: (t, a) => 1 + 0.16 * Math.sin(a * 3 + t * 26) + 0.07 * Math.sin(a * 5 - t * 40) });
      }
      const mesh = new THREE.Mesh(mesher.geometry(), surface('bark'));
      mesh.position.copy(origin);
      mesh.userData.own = true;
      this.fly(mesh, from - 6, from + long + 6);
    }
  }

  /** Spores that drift like stars, and mist between the stems. */
  private air(rng: Random): void {
    const { path, quality } = this.c;
    for (let from = 0; from < path.length + 90; from += 120) {
      const list: Mote[] = [];
      const cards: { position: THREE.Vector3; size: number }[] = [];
      for (let s = from; s < from + 120; s += 4) {
        const look = this.look(s);
        const { width, height } = path.frame(s, this.frame);
        const n = look.spores * Math.max(0.5, quality.density) * 1.7;
        for (let k = 0; k < Math.floor(n) + (rng.chance(n % 1) ? 1 : 0); k++) {
          const near = rng.chance(0.4);
          const x = near ? rng.range(-width, width) : (rng.chance(0.5) ? 1 : -1) * rng.range(width, width + look.margin * 0.7);
          const y = rng.range(-height - 3, height + 5);
          list.push({ position: this.at(s, x, y), size: near ? rng.range(0.22, 0.42) : rng.range(0.4, 1), color: new THREE.Color(rng.pick(look.tones)).lerp(new THREE.Color('#ffffff'), 0.45).multiplyScalar(0.9), roam: rng.range(0.6, 2.2) });
        }
        if (rng.chance(0.55)) {
          const x = rng.range(-1, 1) * (width + look.margin * 0.7);
          cards.push({ position: this.at(s, x, this.ground(s, x) + rng.range(1, 4)), size: rng.range(12, 26) });
        }
      }
      if (list.length) this.fly(motes(list, this.spell, 1, 1), from, from + 120);
      if (cards.length) this.fly(mistField(cards, '#8f9cf0', 0.24), from, from + 120);
    }
  }

  /** Still pools in the glades, and the brook at the end: the light of the caps lies on them. */
  private pools(): River {
    const { path, quality } = this.c;
    const wet = this.parts('glade', 'brook').map((part) => ({ zone: part.zone, from: part.from + 8, to: part.zone === 'brook' ? part.to + 90 : part.to - 8 }));
    const below = (s: number): number => {
      const { height } = path.frame(s, this.frame);
      return height + this.depth(s) * POOL;
    };
    const ends = (s: number): number => {
      const part = wet.find(({ from, to }) => s >= from - 1 && s <= to + 1);
      return part ? smooth(part.from - 2, part.from + 26, s) * smooth(part.to + 2, part.to - 26, s) : 0;
    };
    const running = (s: number): boolean => this.zone(Math.min(s, path.length - 1)) === 'brook';
    return new River(path, {
      stretches: wet,
      below,
      bank: (s, side) => {
        const deep = -below(s);
        let x = 12;
        for (let i = 0; i < 6; i++) {
          const angle = Math.atan2(deep, side * x);
          x = x * 0.4 + Math.abs(Math.cos(angle) * this.wall(s, angle)) * 0.6;
        }
        return Math.max(0.1, Math.min(x, running(s) ? 11 + 4 * Math.sin(s * 0.05) : 40) * ends(s) + 0.4);
      },
      current: (s) => (running(s) ? 7 : 0.6),
      rough: (s) => (running(s) ? 0.3 : 0.03),
      foam: () => 0,
      look: { deep: '#04142e', shallow: '#136a7c', foam: '#d0f4ff', glow: '#0b5a78' },
      resolution: quality.mirror,
    });
  }

  // ------------------------------------------------------------------------------ obstacles

  /** Jets from the floor have their source on the ground. */
  floorAt(s: number, x: number): number {
    return this.ground(s, x);
  }

  private paint(tone: string, seed: number, own = false): THREE.ShaderMaterial {
    const make = (): THREE.ShaderMaterial => fungusMaterial(this.spell, { single: { tone, seed }, edge: EDGE, glow: 1.15 });
    if (own) return make();
    const key = `${tone}|${seed}`;
    let found = this.paints.get(key);
    if (!found) this.paints.set(key, (found = make()));
    return found;
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    const known = this.things.get(e.id);
    if (known) return known;
    const made = this.make(e);
    if (made) this.things.set(e.id, made);
    return made ?? super.obstacle(e);
  }

  private make(e: Entity): THREE.Object3D | null {
    const { width, height } = this.c.path.frame(e.s, this.frame);
    const holder = new THREE.Group();
    const look = this.look(e.s);
    const tone = look.tones[e.id % look.tones.length] as string;
    const seed = (e.id % 7) / 7;
    const foot = Math.ceil((2.4 - this.ground(e.s, e.x) + (e.move?.y ?? 0)) / 2) * 2;
    switch (e.look) {
      case 'mushroom': {
        const r = e.radius;
        const tall = r * 1.5;
        const variant = e.id % 2;
        const geometry = this.shape(`mushroom|${r}|${e.high}|${foot}|${variant}`, () => fungus('bolete', 5 + variant, 1.15, { wide: r * 1.14, tall, rim: e.high - tall * 0.95, stem: [r * 1.1, r * 0.95, r * 0.88], foot }));
        const mesh = new THREE.Mesh(geometry, this.paint(tone, seed));
        mesh.rotation.y = e.phase;
        holder.add(mesh);
        return holder;
      }
      case 'stalk': {
        const r = e.radius;
        const variant = e.id % 3;
        const rim = height + 7 + variant;
        const geometry = this.shape(`stalk|${r}|${Math.round(rim)}|${foot}|${variant}`, () => fungus(variant === 2 ? 'funnel' : 'parasol', 11 + variant, 1.2, { wide: 7.5 + variant, tall: variant === 2 ? -4.4 : 3.2, rim, stem: [r * 1.35, r * 1.02, r * 0.98], bend: 0, foot }));
        const material = this.paint(tone, seed, e.move !== null);
        const mesh = new THREE.Mesh(geometry, material);
        if (e.move) {
          const lean = (material.uniforms.uLean as THREE.IUniform<THREE.Vector3>).value;
          lean.set(0, -foot, Math.max(2, foot - height - 1));
          this.swaying.push({ e, lean });
        }
        holder.add(mesh);
        return holder;
      }
      case 'branch': {
        const long = width + 11;
        const geometry = this.shape(`branch|${e.radius}|${Math.round(long)}|${e.id % 2}`, () => {
          const mesher = new Mesher();
          const points: Point[] = Array.from({ length: 13 }, (_, i) => [(i / 6 - 1) * long, 0.22 * Math.sin(i * 1.9 + (e.id % 2)), 0.3 * Math.cos(i * 1.4)]);
          mesher.tube(points, (t) => e.radius * (0.94 + 0.5 * Math.abs(t * 2 - 1) ** 3), 12, new THREE.Color('#b98a92'), { caps: false, bump: (t, a) => 1 + 0.07 * Math.sin(a * 3 + t * 44) + 0.04 * Math.sin(a * 7 - t * 60) });
          return mesher.geometry();
        });
        holder.add(new THREE.Mesh(geometry, surface('bark')), this.fringe(e, long));
        return holder;
      }
      case 'puffball': {
        const mesh = new THREE.Mesh(this.shape(`puffball|${e.id % 3}`, () => puffball(e.id % 3)), this.paint('#d8ff7a', seed));
        mesh.scale.setScalar(e.radius);
        holder.add(mesh);
        return holder;
      }
      default:
        return null;
    }
  }

  /** A row of little lights on a branch, so that it is seen in time. */
  private fringe(e: Entity, long: number): THREE.Object3D {
    const rng = new Random(e.id);
    const list: Member[] = Array.from({ length: 16 }, (_, i) => {
      const a = rng.range(-0.9, 0.9) + (i % 3 === 0 ? Math.PI : 0);
      const x = (i / 7.5 - 1) * long * 0.92 + rng.range(-0.4, 0.4);
      const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x, Math.cos(a) * e.radius * 0.9, Math.sin(a) * e.radius * 0.5 + e.radius * 0.55), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0, -a * 0.6)), new THREE.Vector3().setScalar(rng.range(0.05, 0.095)));
      return { s: 0, matrix, tone: new THREE.Color(i % 2 ? CYAN : '#ffd27a'), seed: rng.next() };
    });
    const crowd = new Crowd(this.shape('bell|1|0.5', () => fungus('bell', 1, 0.5)), this.many, list);
    crowd.update(0);
    this.crowds.push(crowd);
    return crowd.mesh;
  }

  // --------------------------------------------------------------------------------- moving

  protected override moodAt(s: number): Mood {
    // In the first moments of the light everything is still as dark as before.
    if (this.dark > 0.5 && this.spell.uWave.value.w < 60) return (ROOMS.hush as Grove).mood;
    return super.moodAt(s);
  }

  override cue(name: string): void {
    if (name === 'dark') {
      this.c.sound('turbo_off', { gain: 0.9, rate: 0.7 });
      this.c.sound('slowmo_in', { gain: 0.7, rate: 0.8 });
    }
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    this.s = s;
    this.enchant(dt, s);
    for (const crowd of this.crowds) crowd.update(s);
    for (const { mesh, from, to } of this.airs) mesh.visible = to > s - 30 && from < s + 330;
    this.water.update(s, 380);
    for (const { e, lean } of this.swaying) lean.x = e.x - e.baseX;
    for (const { lamp, base, s: at } of this.shines) if (at > s - 60 && at < s + 180) lamp.color.copy(base).multiplyScalar(litAt(this.spell, lamp.position));
    const f = this.c.path.frame(s, this.frame);
    if (this.water.above(s, flight.y) < 2.6 && Math.random() < dt * 8) this.water.ripple(f.px + f.rx * flight.x, f.pz + f.rz * flight.x, 0.8, G.uTime.value);
  }

  /** The lights go out where the script says so, and come back as soon as that part is over. */
  private enchant(dt: number, s: number): void {
    const { uNight, uWave, uPulse } = this.spell;
    const zone = this.zone(s + 6);
    if (zone === 'hush') {
      this.dark = Math.min(1, this.dark + dt / 1.3);
      uWave.value.w = 0;
      uPulse.value.w = 0;
      // They flicker before they are out.
      const flicker = this.c.gentle ? 0 : 0.35 * Math.sin(this.dark * 34) * (1 - this.dark);
      uNight.value = THREE.MathUtils.clamp(smooth(0, 1, this.dark) + flicker, 0, 1);
      this.next = 1.6;
      return;
    }
    if (this.dark > 0) {
      if (uWave.value.w <= 0) {
        kindle(this.spell, this.at(s + 16, 0, -this.c.path.frame(s, this.frame).height));
        this.c.sound('light', { gain: 1 });
        this.c.sound('star', { gain: 0.8, delay: 0.25 });
      }
      if (!spread(this.spell, dt, 88)) this.dark = 0;
    }
    // Wave after wave.
    if (zone === 'bloom' || uPulse.value.w > 0) {
      if (uPulse.value.w > 0) {
        uPulse.value.w += dt * 130;
        if (uPulse.value.w > 420) uPulse.value.w = 0;
      } else {
        this.next -= dt;
        if (this.next < 0) {
          this.next = 0.25;
          const { height } = this.c.path.frame(s, this.frame);
          const p = this.at(s + 6, 0, -height);
          uPulse.value.set(p.x, p.y, p.z, 1);
        }
      }
    }
  }

  before(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    if (this.group.visible) this.reflect(() => this.water.mirror(renderer, scene, camera, this.s));
  }

  override dispose(): void {
    super.dispose();
    this.water.dispose();
    for (const crowd of this.crowds) crowd.dispose();
    for (const geometry of this.shapes.values()) geometry.dispose();
    for (const { mesh } of this.airs) (mesh.material as THREE.Material).name !== 'bark' && (mesh.material as THREE.Material).dispose();
    this.many.dispose();
    for (const paint of this.paints.values()) paint.dispose();
    for (const thing of this.things.values()) thing.traverse((n) => n instanceof THREE.Mesh && (n.material as THREE.Material).name === 'fungus' && (n.material as THREE.Material).dispose());
  }
}
