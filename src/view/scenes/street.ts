import * as THREE from 'three';

import { fbm, smooth } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import { placeAt, type Spot } from '../../game/obstacles';
import type { Entity, Section } from '../../game/types';
import { mistField } from '../air';
import { Builder } from '../build';
import { type Glow, glowField } from '../effects';
import { blendMood, LevelScenery, type Mood, ribbon, type RibbonPart, type SceneryContext } from '../scenery';
import { NO_MIRROR, Scatter, transform } from '../scatter';
import type { Sky, SkyLook } from '../sky';
import type { Lamp } from '../surface';
import { surface } from '../surface';
import { Water } from '../water';
import { farHouse, type House, HOUSES, WIDE } from './town-kit';

/**
 * A town along the line of flight: streets, squares, roofs and a river. Every part of a level is a quarter
 * of the town. The ground follows the path at the height the quarter asks for, so that the parts can come
 * in any order. The rooftops and the night market are built on it.
 */
export interface Quarter {
  /** From the line of flight down to the ground, or to the water. */
  below: number;
  /** none: no town at all, because the way leads through halls here. */
  plan: 'street' | 'roofs' | 'square' | 'river' | 'yards' | 'open' | 'none';
  /** Distance of the first row of houses from the middle. */
  line: number;
  /** Space between two lamps; 0 = none. */
  lamps: number;
  mood: Mood;
  /** The ground stays where it was before, however high the way climbs. */
  still?: boolean;
}

/** Parts of the level that follow one another in the same quarter. */
export interface Stretch {
  zone: string;
  quarter: Quarter;
  from: number;
  to: number;
  sections: readonly Section[];
}

/** Half width of the river. */
export const RIVER = 25;
const COLUMNS = [-460, -340, -250, -190, -145, -112, -88, -68, -52, -40, -31, -RIVER - 0.4, -RIVER, -17, -8, 0, 8, 17, RIVER, RIVER + 0.4, 31, 40, 52, 68, 88, 112, 145, 190, 250, 340, 460];
const PAVING = [-66, -50, -36, -24, -14, -7, 0, 7, 14, 24, 36, 50, 66];
/** Step of the table of heights, and how far it goes on before and behind the path. */
const STEP = 4;
const MARGIN = 160;
/** Houses are drawn in full up to this distance from the path. */
const NEAR = 62;
/** Copies of the materials for the town, whose windows can go out. */
export const VARIANT = 'town';

const cobble = new THREE.Color('#a295aa');
const earth = new THREE.Color();
const other = new THREE.Color();

/** Where the lights are out: middle of the wave, and how far it has come. Below 0: all windows are lit. */
export const NIGHTFALL = { uOut: { value: new THREE.Vector4(0, 0, 0, -1) }, uDark: { value: 1 } };

const GLSL_LIT = /* glsl */ `
uniform vec4 uOut; uniform float uDark;
float lit(vec3 p) {
  if (uOut.w < 0.0) return 1.0;
  float d = uOut.w - distance(p.xz, uOut.xz);
  float seed = fract(sin(dot(floor(p.xz * 0.25), vec2(12.99, 78.23))) * 43758.5);
  d -= seed * 26.0;
  float flicker = step(0.5, fract(d * 0.35 + seed * 3.0));
  return mix(1.0, mix(flicker, 0.0, smoothstep(0.0, 9.0, d)), smoothstep(-0.1, 0.1, d) * uDark);
}
`;

/** Windows and lamps of the town that go out one after another. */
function dimmable(material: THREE.ShaderMaterial): void {
  if (material.uniforms.uOut) return;
  Object.assign(material.uniforms, NIGHTFALL);
  material.fragmentShader = material.fragmentShader.replace('void main() {', `${GLSL_LIT}\nvoid main() {`).replace(/f\.glow \*= uLitPart;/, 'f.glow *= uLitPart * lit(vW); color *= mix(0.25, 1.0, lit(vW));').replace(/(\s)vec3 lit = lightSurface/, (all, space: string) => (material.name === 'glow' ? `${space}f.glow *= lit(vW);${all}` : all));
  material.needsUpdate = true;
}

/** Halos that go out with the windows. */
function dimmableGlow(mesh: THREE.Mesh): THREE.Mesh {
  const material = mesh.material as THREE.ShaderMaterial;
  Object.assign(material.uniforms, NIGHTFALL);
  material.vertexShader = material.vertexShader.replace('void main() {', `${GLSL_LIT}\nvoid main() {`).replace('vC *= smoothstep(1.2, 5.0, d);', 'vC *= smoothstep(1.2, 5.0, d) * lit(aPlace.xyz);');
  return mesh;
}

const TINTS = ['zenith', 'middle', 'horizon', 'milky', 'auroraA', 'auroraB'] as const;
const AMOUNTS = ['aurora', 'stars', 'clouds', 'moonSize'] as const;

/** A sky that changes slowly from one look to the next. */
export class Heavens {
  private readonly now: SkyLook & Record<(typeof TINTS)[number], THREE.Color>;
  private last: SkyLook | null = null;
  private rest = 0;

  constructor(
    private readonly sky: Sky,
    look: SkyLook,
  ) {
    this.now = { ...look, zenith: new THREE.Color(look.zenith), middle: new THREE.Color(look.middle), horizon: new THREE.Color(look.horizon), milky: new THREE.Color(look.milky), auroraA: new THREE.Color(look.auroraA), auroraB: new THREE.Color(look.auroraB) };
    sky.look(this.now);
  }

  /** `k`: how much of the way is made now. */
  towards(look: SkyLook, k: number): void {
    if (look !== this.last) {
      this.last = look;
      this.rest = 1;
    }
    if (this.rest < 0.002) return;
    this.rest *= 1 - k;
    for (const name of TINTS) this.now[name].lerp(other.set(look[name]), k);
    for (const name of AMOUNTS) this.now[name] += (look[name] - this.now[name]) * k;
    this.sky.look(this.now);
  }
}

export abstract class StreetScenery extends LevelScenery {
  protected readonly stretches: Stretch[] = [];
  private readonly floors: Float32Array;
  protected readonly land: RibbonPart[];
  private readonly streets: RibbonPart[] = [];
  protected readonly waters: { water: Water; from: number; to: number; level: number }[] = [];
  private readonly shining: { lamp: Lamp; color: THREE.Color }[] = [];
  /** Halos of windows and lamps that can go out, apart from the ordinary ones. */
  private readonly halos: Glow[] = [];
  /** Halos and smoke in pieces, so that those far away are left out. */
  private readonly fields: { mesh: THREE.Mesh; at: THREE.Vector3; radius: number }[] = [];
  /** Things in rooms: seen only from near by. */
  protected readonly indoor: Scatter;
  /** Houses and trees behind the first row: always light models, without shadows and mirror images. */
  private readonly back: Scatter;
  /** Things that swing from a place high above: the group turns around the middle of what is seen. */
  private readonly swinging = new Map<number, { node: THREE.Object3D; e: Entity; long: number }>();
  private readonly spot: Spot = { x: 0, y: 0 };
  protected readonly rng: Random;
  private readonly mood: Mood;

  /** What the zones of the level are. Unknown ones take the first. */
  protected abstract quarters(): Readonly<Record<string, Quarter>>;

  constructor(context: SceneryContext, seed: string) {
    super(context, 60, 520, 125);
    const { path, level, assets } = context;
    this.indoor = new Scatter(assets, 30, 210, 210);
    this.back = new Scatter(assets, 60, 520, 520);
    this.group.add(this.indoor.group, this.back.group);
    this.rng = new Random(seed);
    const table = this.quarters();
    const fallback = Object.values(table)[0] as Quarter;
    level.sections.forEach((section, i) => {
      const start = path.starts[i] as number;
      const last = this.stretches.at(-1);
      const quarter = table[section.zone] ?? fallback;
      if (last?.zone === section.zone) {
        last.to = start + section.length;
        (last.sections as Section[]).push(section);
      } else this.stretches.push({ zone: section.zone, quarter, from: start, to: start + section.length, sections: [section] });
    });
    this.floors = this.levels();
    this.mood = { ...(this.stretches[0] as Stretch).quarter.mood };
    dimmable(surface('window', VARIANT));
    dimmable(surface('glow', VARIANT));
    NIGHTFALL.uOut.value.set(0, 0, 0, -1);
    for (const house of HOUSES) farHouse(assets, house);
    const soil = this.soil();
    this.land = ribbon(path, { from: -this.rear, to: path.length + 640, step: 10, columns: this.columns(), height: (s, x) => this.ground(s, x), tint: this.tint, ...(soil ? { material: soil } : {}) });
    for (const { mesh } of this.land) {
      mesh.layers.set(NO_MIRROR);
      this.group.add(mesh);
    }
  }

  // ------------------------------------------------------------------------------ ground

  /** Height of the streets every few units along the way. */
  private levels(): Float32Array {
    const { path } = this.c;
    const count = Math.ceil((path.length + 2 * MARGIN) / STEP) + 2;
    const wanted = new Float32Array(count);
    const f = this.frame;
    /** The ground lies this much higher than the water of a river. */
    const quay = 1.6;
    const water = this.stretches.map((stretch) => {
      if (stretch.quarter.plan !== 'river') return 0;
      let low = Infinity;
      for (let s = stretch.from; s <= stretch.to; s += 20) low = Math.min(low, path.frame(s, f).py);
      return low - stretch.quarter.below;
    });
    const held: number[] = [];
    this.stretches.forEach(({ quarter, from }, k) => {
      const before = this.stretches[k - 1];
      if (!quarter.still || !before) held.push(path.frame(from, f).py - quarter.below);
      else held.push(before.quarter.still ? (held[k - 1] as number) : before.quarter.plan === 'river' ? (water[k - 1] as number) + quay : path.frame(before.to, f).py - before.quarter.below);
    });
    for (let i = 0; i < count; i++) {
      const s = Math.min(Math.max(i * STEP - MARGIN, 0), path.length - 1);
      const k = this.index(s);
      const { quarter } = this.stretches[k] as Stretch;
      wanted[i] = quarter.still ? (held[k] as number) : quarter.plan === 'river' ? (water[k] as number) + quay : path.frame(s, f).py - quarter.below;
    }
    let table = wanted;
    for (let pass = 0; pass < 3; pass++) {
      const next = new Float32Array(count);
      const reach = 6;
      for (let i = 0; i < count; i++) {
        let sum = 0;
        for (let k = -reach; k <= reach; k++) sum += table[Math.min(count - 1, Math.max(0, i + k))] as number;
        next[i] = sum / (2 * reach + 1);
      }
      // The quays stay level.
      for (let i = 0; i < count; i++) {
        const s = i * STEP - MARGIN;
        const k = this.index(s);
        const stretch = this.stretches[k] as Stretch;
        if (stretch.quarter.plan === 'river' && s > stretch.from - 8 && s < stretch.to + 8) next[i] = (water[k] as number) + quay;
      }
      table = next;
    }
    return table;
  }

  private index(s: number): number {
    const i = this.stretches.findIndex((stretch) => s < stretch.to);
    return i < 0 ? this.stretches.length - 1 : i;
  }

  protected stretch(s: number): Stretch {
    return this.stretches[this.index(s)] as Stretch;
  }

  /** Height of the street at a place of the way. */
  protected floor(s: number): number {
    const i = Math.min(this.floors.length - 1.001, Math.max(0, (s + MARGIN) / STEP));
    const k = Math.floor(i);
    return (this.floors[k] as number) + ((this.floors[k + 1] as number) - (this.floors[k] as number)) * (i - k);
  }

  /** 1 in the middle of a stretch with this plan, falling to 0 around it. */
  private share(place: number, plan: Quarter['plan'], edge = 24): number {
    const s = Math.max(0, place);
    let most = 0;
    for (const stretch of this.stretches) {
      if (stretch.quarter.plan !== plan || s < stretch.from - edge || s > stretch.to + edge) continue;
      most = Math.max(most, smooth(stretch.from - edge, stretch.from + 4, s) * smooth(stretch.to + edge, stretch.to - 4, s));
    }
    return most;
  }

  protected ground(s: number, x: number): number {
    const { path } = this.c;
    const f = path.frame(Math.min(Math.max(s, 0), path.length), this.frame);
    const u = f.px * 0.013 + x * 0.013;
    const v = f.pz * 0.013;
    const a = Math.abs(x);
    let h = this.floor(s) + this.relief(s, x);
    const open = this.share(s, 'open', 70);
    h += open * (9 + 11 * fbm(u, 0, v, 3)) * smooth(10, 90, a);
    h += smooth(150, 420, a) * (52 + 40 * fbm(u * 0.5, 2, v * 0.5, 3));
    h += smooth(90, 200, a) * 3 * fbm(u * 2, 1, v * 2, 2);
    if (s < -140) h += smooth(-140, -420, s) * (42 + 38 * fbm(s * 0.011, 4, x * 0.012, 3));
    for (const { from, to, level } of this.beds) {
      if (s < from || s > to) continue;
      h += (level - 6 - h) * smooth(RIVER + 0.35, RIVER, a);
    }
    return h;
  }

  /** Distances from the way at which the land has its corners. Called before the own fields of a level exist. */
  protected columns(): readonly number[] {
    return COLUMNS;
  }

  /** Another material for the land. Called before the own fields of a level exist. */
  protected soil(): THREE.Material | null {
    return null;
  }

  /** Where no tree can stand. */
  protected drowned(_s: number, _x: number): boolean {
    return false;
  }

  /** The opening shot looks back: so far the land reaches behind the start, and so far the town. */
  protected get rear(): number {
    return 440;
  }
  protected get lead(): number {
    return 170;
  }

  /** Where a stretch begins for the eye: the first one goes on behind the start. */
  protected origin(stretch: Stretch): number {
    return stretch === this.stretches[0] ? stretch.from - this.lead : stretch.from;
  }

  /** Houses still stand this far behind the end of the way. */
  protected readonly beyond: number = 230;

  /** Rises and hollows that belong to a certain level. Called before its own fields exist. */
  protected relief(_s: number, _x: number): number {
    return 0;
  }

  /** Height of the water in the river at this place. */
  protected level(s: number): number {
    return (this.waters.find((w) => s >= w.from && s <= w.to)?.level ?? this.floor(s) - 1.6);
  }

  /** The beds of the rivers, known before the ground is built. */
  private get beds(): readonly { from: number; to: number; level: number }[] {
    this.rivers ??= this.stretches.filter((stretch) => stretch.quarter.plan === 'river').map((stretch) => ({ from: this.origin(stretch) + 2, to: stretch.to - 2, level: this.floor((stretch.from + stretch.to) / 2) - 1.6 }));
    return this.rivers;
  }
  private rivers: { from: number; to: number; level: number }[] | null = null;

  private readonly tint = (x: number, _y: number, z: number, slope: number, s: number, across: number): THREE.Color => {
    const n = fbm(x * 0.03, 0, z * 0.03, 3) * 0.5 + 0.5;
    earth.set('#5c8a52').lerp(other.set('#8a9a58'), n);
    const { plan } = this.stretch(s).quarter;
    const town = (plan === 'open' ? 0 : plan === 'yards' ? 0.45 : 0.85) * smooth(130, 80, Math.abs(across));
    earth.lerp(other.set('#8a7a68'), town);
    earth.lerp(other.set('#77708c'), smooth(0.2, 0.45, slope));
    return earth;
  };

  // ------------------------------------------------------------------------- the streets

  /** Builds streets, houses, lamps and trees. Call it once from the constructor. */
  protected settle(): void {
    for (const stretch of this.stretches) {
      const { quarter, to } = stretch;
      if (quarter.plan === 'river') this.river(stretch);
      if (quarter.plan === 'street' || quarter.plan === 'square' || quarter.plan === 'roofs') {
        this.pave(this.origin(stretch) - 8, to + 8, PAVING, (x) => 0.12 - 0.01 * (x / 7) ** 2 * (Math.abs(x) < 15 ? 1 : 0.2));
      }
      this.houses(stretch);
      this.lights(stretch);
    }
    // A church closes the street behind the start.
    if (['street', 'square', 'yards'].includes((this.stretches[0] as Stretch).quarter.plan)) {
      const s = -this.lead - 18;
      const p = this.at(s, -11, 0);
      this.scatter.add('church', 0, transform(p.x, this.ground(s, -11) - 0.2, p.z, -this.c.path.heading(0), 1.15), { variant: VARIANT });
    }
    this.woods();
    this.air();
  }

  protected pave(from: number, to: number, columns: readonly number[], lift: (x: number) => number): void {
    const parts = ribbon(this.c.path, { from, to, step: 6, columns, height: (s, x) => this.ground(s, x) + lift(x), tint: (x, _y, z) => pavement.copy(cobble).multiplyScalar(0.86 + 0.24 * (fbm(x * 0.06, 3, z * 0.06, 2) * 0.5 + 0.5)), material: surface('cobble'), uv: true, chunk: 20 });
    for (const { mesh } of parts) {
      mesh.layers.set(NO_MIRROR);
      this.group.add(mesh);
    }
    this.streets.push(...parts);
  }

  /** Height for the foot of a building on a slope: no corner hangs in the air. */
  protected footing(s: number, x: number, half: number): number {
    return Math.min(this.ground(s - half, x), this.ground(s, x), this.ground(s + half, x)) - 0.1;
  }

  private spotFor(s: number, x: number, y: number, turn: number): THREE.Matrix4 {
    const f = this.c.path.frame(s, this.frame);
    const l = Math.hypot(f.rx, f.rz) || 1;
    return transform(f.px + (f.rx / l) * x, y, f.pz + (f.rz / l) * x, Math.atan2(-Math.sign(x) * f.rx, -Math.sign(x) * f.rz) + turn, 1);
  }

  /** Nothing solid may stand where the hero flies. */
  private blocks(model: string, s: number, x: number, place: THREE.Matrix4): boolean {
    return Math.abs(x) < 26 && this.inTheWay(model, s, place) > 0.25;
  }

  /** Puts a model beside the path, its front turned to the path. What would stand in the way is left out. */
  protected beside(model: string, s: number, x: number, options: { scale?: number | [number, number, number]; turn?: number; y?: number; color?: THREE.Color; far?: string; variant?: string; back?: boolean } = {}): THREE.Vector3 {
    // The ground is asked first: it uses the same frame.
    const y = options.y ?? this.ground(s, x) - 0.1;
    const f = this.c.path.frame(s, this.frame);
    const l = Math.hypot(f.rx, f.rz) || 1;
    const at = new THREE.Vector3(f.px + (f.rx / l) * x, y, f.pz + (f.rz / l) * x);
    const facing = Math.atan2(-Math.sign(x) * f.rx, -Math.sign(x) * f.rz);
    const place = transform(at.x, at.y, at.z, facing + (options.turn ?? 0), options.scale ?? 1);
    if (this.blocks(model, s, x, place)) return at;
    (options.back ? this.back : this.scatter).add(model, Math.max(0, s), place, { ...(options.color ? { color: options.color } : {}), ...(options.far ? { far: options.far } : {}), ...(options.variant ? { variant: options.variant } : {}) });
    return at;
  }

  private readonly shade = new THREE.Color();
  /** A house. Far from the path its light model is enough. */
  protected house(house: House, s: number, x: number, turn = 0, sink = 0): void {
    const { rng } = this;
    const y = this.footing(s, x, WIDE[house] / 2) - sink;
    if (Math.abs(x) < 24 && this.inTheWay(house, s, this.spotFor(s, x, y, turn)) > 0) return;
    this.shade.setHSL(rng.next(), 0.1, 0.94 + rng.range(-0.06, 0.05));
    const light = `${house}_far`;
    const close = Math.abs(x) < NEAR && s > -90;
    const at = this.beside(close ? house : light, s, x, { turn, y, color: this.shade.clone(), variant: VARIANT, ...(close ? { far: light } : { back: true }) });
    if (rng.chance(close ? 0.5 : 0.35)) this.halo(new THREE.Vector3(at.x, at.y + rng.range(4, 12), at.z), rng.range(5, 8), '#ff9d4a', 0.14);
    if (close) this.onHouse(house, s, x, at, turn);
  }

  /** Something on the roof of a house near the way. */
  protected onHouse(_house: House, _s: number, _x: number, _at: THREE.Vector3, _turn: number): void {}

  /** Light around a window or a lamp that can go out. */
  protected halo(position: THREE.Vector3, size: number, color: THREE.ColorRepresentation, power: number): void {
    this.halos.push({ position, size, color: new THREE.Color(color).multiplyScalar(power) });
  }

  /** A lamp of the town: it goes out with the windows. */
  protected beacon(position: THREE.Vector3, color: THREE.ColorRepresentation, radius: number, power = 1, flicker = 0, halo = 0): void {
    const tone = new THREE.Color(color);
    const lamp = this.c.lamps.add({ position: position.clone(), color: tone.clone().multiplyScalar(power), radius, flicker });
    this.shining.push({ lamp, color: lamp.color.clone() });
    if (halo > 0) this.halo(position.clone(), halo, color, 0.8);
  }

  /** Neighbouring quarters share some kinds of houses; all kinds at once would be too much to draw. */
  protected kinds(stretch: Stretch): readonly House[] {
    const first = this.stretches.indexOf(stretch) * 2;
    return Array.from({ length: 5 }, (_, i) => MIXED[(first + i) % MIXED.length] as House);
  }

  /** Space between the corridor and the walls, at least. */
  protected readonly verge: number = 3.2;

  /**
   * Distance of the houses from the way at this place. After a wide part the corridor becomes narrow only
   * slowly, and the houses keep to what it really is.
   */
  protected edge(s: number, quarter: Quarter): number {
    return Math.max(quarter.line, this.c.path.frame(s, this.frame).width + this.verge);
  }

  /** A row of houses wall to wall. `back`: they turn their backs to the path. */
  protected row(from: number, to: number, side: number, quarter: Quarter, back = false, gaps = 0.1, kinds: readonly House[] = HOUSES): void {
    const { rng } = this;
    let last: string = '';
    let s = from + rng.range(0, 3);
    while (s < to - 8) {
      const house = rng.pick(kinds.filter((h) => h !== last && (h !== 'house_f' || quarter.line > 24)));
      last = house;
      const w = WIDE[house];
      if (s + w > to + 2) break;
      this.house(house, s + w / 2, side * (this.edge(s + w / 2, quarter) + 6.6), back ? Math.PI : 0);
      s += w + (rng.chance(gaps) ? rng.range(4, 8) : 0);
    }
  }

  private houses(stretch: Stretch): void {
    const { rng } = this;
    const { quarter } = stretch;
    const from = this.origin(stretch);
    // The town goes on behind the last part, and around the halls.
    const next = this.stretches[this.stretches.indexOf(stretch) + 1];
    const to = stretch.to + (!next || next.quarter.plan === 'none' ? this.beyond : 0);
    const { density } = this.c.quality;
    const kinds = this.kinds(stretch);
    if (quarter.plan === 'open' || quarter.plan === 'none') return;
    if (quarter.plan === 'roofs') {
      // Blocks of two rows back to back, with lanes between them.
      for (let k = -4; k <= 4; k++) {
        for (const half of [-1, 1]) {
          let s = from - 6 + rng.range(0, 6);
          let last = '';
          while (s < to + 6) {
            const x = k * 35 + half * 6.8 + 9 * Math.sin(s * 0.011 + 1);
            const under = Math.abs(x) < 19;
            const house = rng.pick(kinds.filter((h) => h !== last && !(under && (h === 'house_f' || h === 'house_d'))));
            last = house;
            const w = WIDE[house];
            if (Math.abs(x) < 130 && !(Math.abs(x) > NEAR && !rng.chance(0.55 + density * 0.45))) this.house(house, s + w / 2, x, Math.sign(x) * half > 0 ? Math.PI : 0, under ? TALL[house] : rng.range(-0.6, 1.2));
            s += w + (rng.chance(0.08) ? rng.range(5, 9) : 0.1);
          }
        }
      }
      return;
    }
    for (const side of [-1, 1]) {
      this.row(from + 3, to - 3, side, quarter, quarter.plan === 'yards', quarter.plan === 'yards' ? 0.25 : 0.1, kinds);
      // More houses behind the first row.
      for (const [row, share] of [[1, 0.85], [2, 0.7], [3, 0.5]] as const) {
        for (let q = from - 4; q < to; q += 14.5) {
          if (!rng.chance(share * Math.min(1, density + 0.2))) continue;
          const x = side * (quarter.line + 7 + row * 23 + rng.range(-4, 4));
          this.house(rng.pick(kinds), q + rng.range(-3, 3), x, rng.pick([0, 0, Math.PI / 2, Math.PI, -Math.PI / 2]) + rng.range(-0.12, 0.12));
        }
      }
    }
  }

  private lights(stretch: Stretch): void {
    const { rng } = this;
    const { quarter, to } = stretch;
    if (quarter.lamps <= 0) return;
    let k = 0;
    for (let s = this.origin(stretch) + 8; s < to - 4; s += quarter.lamps) {
      const side = k++ % 2 ? 1 : -1;
      const { width } = this.c.path.frame(s, this.frame);
      const x = quarter.plan === 'roofs' ? 17.5 + 9 * Math.sin(s * 0.011 + 1) - (side > 0 ? 0 : 35) : side * (quarter.plan === 'river' ? RIVER + 3.2 : Math.max(this.edge(s, quarter) - 2.6, width + 1.4));
      const p = this.beside('lamp_post', s, x, { variant: VARIANT });
      this.beacon(new THREE.Vector3(p.x, p.y + 5.2, p.z), '#ffb765', 27, 1.3, 0.08, 7);
      if (quarter.plan !== 'roofs' && quarter.line > 15 && rng.chance(0.5)) this.beside('linden_a', s + quarter.lamps / 2, x + side * 1.2, { scale: rng.range(0.55, 0.75), turn: rng.range(0, 6), far: 'linden_lod' });
    }
  }

  /** Trees and gardens around the town, woods on the hills. */
  private woods(): void {
    const { rng } = this;
    const { path, quality } = this.c;
    const count = Math.round(((path.length + 300) / 5) * quality.density);
    for (let i = 0; i < count; i++) {
      const s = rng.range(-this.rear + 50, path.length + 380);
      const { plan } = this.stretch(Math.min(s, path.length)).quarter;
      if (plan === 'none') continue;
      const open = plan === 'open' || s < -this.lead;
      const x = (rng.chance(0.5) ? 1 : -1) * (open ? 25 + rng.next() ** 1.2 * 380 : 134 + rng.next() ** 1.3 * 280);
      if (this.drowned(s, x)) continue;
      const spruce = rng.chance(0.45);
      const far = Math.abs(x) > 150;
      this.beside(far ? (spruce ? 'spruce_far' : 'round_far') : spruce ? 'spruce_lod' : rng.pick(['oak_lod', 'linden_lod', 'birch_lod']), s, x, { turn: rng.range(0, 6.3), scale: rng.range(0.8, 1.35), back: Math.abs(x) > 130 });
    }
  }

  // --------------------------------------------------------------------------- the river

  private river(stretch: Stretch): void {
    const { path, quality } = this.c;
    const { to } = stretch;
    const from = this.origin(stretch);
    const level = this.floor((stretch.from + to) / 2) - 1.6;
    const parts = ribbon(path, { from: from + 1, to: to - 1, step: 12, columns: [-RIVER, -18, -9, 0, 9, 18, RIVER], height: () => level, chunk: 1e6 });
    const water = new Water((parts[0] as RibbonPart).mesh.geometry, level, { deep: '#0a1230', shallow: '#2a3c6a', foam: '#d8dcff', scale: 0.045, waves: 0.4, flow: 0.5 }, quality.mirror);
    this.group.add(water.mesh);
    this.waters.push({ water, from, to, level });
    const lift = (): number => 0.12;
    this.pave(from - 2, to + 2, [-39, -31, -RIVER - 0.45], lift);
    this.pave(from - 2, to + 2, [RIVER + 0.45, 31, 39], lift);
    // Walls with a stone edge along both sides, and across at both ends.
    const wall = new Builder();
    const step = 6;
    const at = (s: number, x: number, y: number): THREE.Vector3 => {
      const f = path.frame(s, this.frame);
      const l = Math.hypot(f.rx, f.rz) || 1;
      return new THREE.Vector3(f.px + (f.rx / l) * x, y, f.pz + (f.rz / l) * x);
    };
    const top = level + 1.75;
    for (let s = from + 2; s < to - 2; s += step) {
      const e = Math.min(to - 2, s + step);
      for (const side of [-1, 1]) {
        const [a, b] = side > 0 ? [e, s] : [s, e];
        wall.quad([at(a, side * RIVER, level - 5), at(b, side * RIVER, level - 5), at(b, side * RIVER, top), at(a, side * RIVER, top)], '#8f86a8', [e - s, 6.8], [0.45, 0.45, 1, 1], [s, 0]);
        const mid = at((s + e) / 2, side * (RIVER + 0.5), top + 0.3);
        wall.box(1.5, 0.75, e - s + 0.05, transform(mid.x, mid.y, mid.z, -path.heading((s + e) / 2), 1), '#b0a6c4', 0.12);
      }
    }
    for (const [s, turn] of [[from + 2, 1], [to - 2, -1]] as const) {
      const [a, b] = [-RIVER * turn, RIVER * turn];
      wall.quad([at(s, b, level - 5), at(s, a, level - 5), at(s, a, top), at(s, b, top)], '#8f86a8', [RIVER * 2, 6.8], [0.45, 0.45, 1, 1]);
      const mid = at(s - turn * 0.4, 0, top + 0.3);
      wall.box(RIVER * 2 + 1.5, 0.75, 1.5, transform(mid.x, mid.y, mid.z, -path.heading(s), 1), '#b0a6c4', 0.12);
    }
    this.group.add(wall.mesh(surface('stone')));
    const mist = Array.from({ length: Math.round((to - from) / 18) }, () => ({ position: at(this.rng.range(from, to), this.rng.range(-24, 24), level + this.rng.range(1, 3.4)), size: this.rng.range(12, 24) }));
    if (mist.length > 0) this.group.add(mistField(mist, '#9a9ae0', 0.22));
  }

  /** Fireflies in the gardens, and far windows. */
  private air(): void {
    const { rng } = this;
    const { path } = this.c;
    const flies: Glow[] = Array.from({ length: Math.round(path.length / 60) }, () => ({ position: this.at(rng.range(0, path.length), rng.range(-30, 30), rng.range(-5, 8)), size: rng.range(0.5, 0.9), color: new THREE.Color('#ffd86a'), roam: 2.5, blink: 0.95 }));
    this.group.add(glowField(flies, 1));
  }

  /** Draws something soft only while it is near, and never in mirrors. */
  protected piece(mesh: THREE.Mesh): void {
    const ball = (mesh.geometry as THREE.BufferGeometry).boundingSphere as THREE.Sphere;
    mesh.layers.set(NO_MIRROR);
    mesh.userData.own = true;
    this.fields.push({ mesh, at: ball.center, radius: ball.radius });
    this.group.add(mesh);
  }

  protected override finish(): void {
    const { shadows } = this.c.quality;
    for (const [glows, dim] of [[this.halos, true], [this.glows.splice(0), false]] as const) {
      const cells = new Map<string, Glow[]>();
      for (const glow of glows) {
        const key = `${Math.round(glow.position.x / 230)}|${Math.round(glow.position.z / 230)}`;
        const list = cells.get(key) ?? [];
        list.push(glow);
        cells.set(key, list);
      }
      for (const list of cells.values()) this.piece(dim ? dimmableGlow(glowField(list)) : glowField(list));
    }
    super.finish();
    this.indoor.build(shadows ? this.c.shadow : undefined, false);
    this.back.build(undefined, false);
  }

  /** Deep inside a room nothing of the town is drawn. */
  protected inside(_s: number): boolean {
    return false;
  }

  // ---------------------------------------------------------------------------- obstacles

  /** Lets a hanging thing swing from a place `long` above its middle. Its holder already moves from side to side. */
  protected swing(e: Entity, node: THREE.Object3D, long: number): void {
    this.swinging.set(e.id, { node, e, long });
  }

  /** From the line of flight down to the ground at a place. */
  protected under(s: number, x: number): number {
    return this.ground(s, x) - this.c.path.frame(s, this.frame).py;
  }

  // ------------------------------------------------------------------------------- update

  /** Height from which the mist of the moods is measured. */
  protected mistLevel(s: number): number {
    return this.floor(s);
  }

  /** The light in this part of the level. */
  protected moodAt(s: number): Mood {
    return this.stretch(s).quarter.mood;
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const wanted = this.moodAt(s + 12);
    Object.assign(this.mood, wanted);
    this.mood.mistHeight = wanted.mistHeight + this.mistLevel(s + 40);
    blendMood(this.mood, 1 - Math.exp(-dt * this.haste(s)), this.c.post);
    const open = !this.inside(s);
    this.indoor.update(s);
    this.back.update(s);
    this.scatter.group.visible = this.back.group.visible = open;
    const back = this.rearView(s, 60, 520);
    for (const { mesh, start, end } of this.land) mesh.visible = open && end > s - back && start < s + 700;
    for (const { mesh, start, end } of this.streets) mesh.visible = open && end > s - back && start < s + 520;
    for (const { mesh, at, radius } of this.fields) mesh.visible = open && camera.position.distanceTo(at) < radius + 430;
    for (const { water, from, to } of this.waters) water.mesh.visible = open && s > from - 260 && s < to + 40;
    for (const [id, { node, e, long }] of this.swinging) {
      if (e.s < s - 30) {
        this.swinging.delete(id);
        continue;
      }
      placeAt(e, flight.now, this.spot);
      node.rotation.z = Math.atan2(this.spot.x - e.baseX, long);
    }
    const out = NIGHTFALL.uOut.value;
    if (out.w >= 0 || this.dimmed) {
      this.dimmed = out.w >= 0;
      for (const { lamp, color } of this.shining) {
        const d = out.w < 0 ? 0 : THREE.MathUtils.clamp((out.w - Math.hypot(lamp.position.x - out.x, lamp.position.z - out.z)) / 12, 0, 1) * NIGHTFALL.uDark.value;
        lamp.color.copy(color).multiplyScalar(1 - d);
      }
    }
  }
  private dimmed = false;

  /** Things so far behind the hero are still drawn. The opening shot looks back, and sees more. */
  protected rearView(s: number, near: number, first = 230): number {
    return s < 80 ? first : near;
  }

  /** How quickly the light follows. */
  protected haste(_s: number): number {
    return 0.9;
  }

  before(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    for (const { water } of this.waters) if (water.mesh.visible) this.reflect(() => water.mirror(renderer, scene, camera));
  }

  override dispose(): void {
    super.dispose();
    this.indoor.dispose();
    this.back.dispose();
    for (const { water } of this.waters) water.dispose();
    NIGHTFALL.uOut.value.w = -1;
  }
}
const pavement = new THREE.Color();
/** Kinds of houses in an order in which neighbours look different. */
const MIXED: readonly House[] = ['house_a', 'house_g', 'house_d', 'house_h', 'house_c', 'house_e', 'house_b', 'house_f'];
/** How far tall houses are sunk into the ground where the hero flies over them. */
const TALL: Readonly<Record<House, number>> = { house_a: 1.6, house_b: 1.8, house_c: 1.6, house_d: 2.9, house_e: 0, house_f: 3.5, house_g: 0, house_h: 1 };

