import * as THREE from 'three';

import { fbm, smooth } from '../../core/noise';
import type { Flight } from '../../game/flight';
import type { Entity } from '../../game/types';
import { blendMood, type Mood, ribbon, type RibbonPart, type SceneryContext } from '../scenery';
import { transform } from '../scatter';
import type { SkyLook } from '../sky';
import { dress, materialName, surface } from '../surface';
import type { WallStyle } from '../walls';
import { archway, armour, banner, banquet, barrier, cannon, flagpole, mast, merlons, moonDial, needle, pennants, pillar, rack, roundTower, rubble, spire, stained, torch, terrace, tribune, trophy, vault } from './castle-kit';
import { bulkhead } from './clock-kit';
import { guest, guestFar, GUESTS, tent } from './market-kit';
import { type Face, faces } from './room';
import { Clouds, CloudSea, type CloudTones, Flashes, type Puff, Thunderhead } from './skies';
import { Heavens, type Quarter } from './street';
import { HallScenery, type Run } from './street-halls';
import { build, forge, WOOD } from './town-kit';

/** Flight 12: a race up to the castle above the clouds, its halls, and the tournament of Sir Kudla. */

/** Royal blue and silver. */
const night = (over: Partial<Mood> = {}): Mood => ({
  ambientTop: '#4c5cc0', ambientBottom: '#34305e', moon: '#cfdaff', moonPower: 1.45, hazeLow: '#5262b8', hazeHigh: '#141c58', hazeMoon: '#8f9ee4',
  haze: 0.0018, mist: 0.03, mistHeight: 0, mistFall: 0.13, exposure: 1.1, ...over,
});
/** Torches in cold halls. */
const hall = (over: Partial<Mood> = {}): Mood => ({
  ambientTop: '#44528e', ambientBottom: '#744830', moon: '#c2ccff', moonPower: 0.85, hazeLow: '#2e3668', hazeHigh: '#161a3c', hazeMoon: '#4a4c74',
  haze: 0.0042, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.22, ...over,
});
const SPACE = { below: 60, plan: 'none', line: 0, lamps: 0 } as const;
const QUARTERS: Readonly<Record<string, Quarter>> = {
  cliff: { ...SPACE, below: 48, plan: 'open', mood: night({ mist: 0.05, mistFall: 0.16 }) },
  walls: { ...SPACE, mood: night() },
  clouds: { ...SPACE, mood: night({ ambientTop: '#5c6cd0', ambientBottom: '#4a4a86', hazeLow: '#6474c8', haze: 0.0024 }) },
  gates: { ...SPACE, mood: hall() },
  hall: { ...SPACE, mood: hall({ ambientTop: '#5a5a98', ambientBottom: '#8a5434', hazeLow: '#443a62', haze: 0.0034, exposure: 1.24 }) },
  armoury: { ...SPACE, mood: hall({ ambientTop: '#3e4c84', ambientBottom: '#6e3a28', hazeLow: '#2c2c54', haze: 0.005 }) },
  ramparts: { ...SPACE, mood: night() },
  lists: { ...SPACE, mood: night({ ambientBottom: '#5a4448', exposure: 1.14 }) },
  tower: { ...SPACE, mood: hall({ ambientTop: '#5460ac', ambientBottom: '#5a3e58', moonPower: 1.05, hazeLow: '#38407c', haze: 0.0038 }) },
  roof: { ...SPACE, mood: night({ ambientTop: '#5868cc', ambientBottom: '#4a3a5e', haze: 0.0015 }) },
  summit: { ...SPACE, mood: night({ ambientTop: '#5868cc', haze: 0.0015 }) },
};
/** Storm at the horizon. */
const OMEN: Mood = night({ ambientTop: '#5a58c0', ambientBottom: '#3a2a5c', hazeLow: '#5a4aa4', hazeHigh: '#1a1650', haze: 0.0014, moonPower: 1.3 });
const INNER: ReadonlySet<string> = new Set(['gates', 'hall', 'armoury', 'tower']);
/** How far the sea of clouds lies below the way. */
const DEPTH: Readonly<Record<string, number>> = { cliff: 26, walls: 30, clouds: 15, ramparts: 40, lists: 46, roof: 38, summit: 34 };

const SKY: SkyLook = { zenith: '#070b30', middle: '#1c2a7c', horizon: '#4a5cb8', milky: '#9cb0ff', auroraA: '#6bc8ff', auroraB: '#a06bff', aurora: 0.22, stars: 1, clouds: 0.3, moonSize: 0.115 };
const DARKER: SkyLook = { ...SKY, zenith: '#090828', middle: '#2a2070', horizon: '#6a4aa0', aurora: 0.1, clouds: 0.5 };
const CLOUD: CloudTones = { light: '#c6cfff', dark: '#28307e', glow: '#3c3a86' };
const GLOOM: CloudTones = { light: '#b0a4ea', dark: '#241c66', glow: '#4a2c70' };

const GATES = { half: 17, floor: -10, spring: 3, top: 14.5 };
const HALL = { half: 23, floor: -10.6, eaves: 14, ridge: 28 };
const ARMOURY = { half: 15.6, floor: -9.4, spring: 2.6, top: 12 };
const STAIRS = { half: 16.5, floor: -10, spring: 4.4, top: 17 };
const WALK = { half: 14.4, floor: -9.8 };
const ROOF = { half: 41, floor: -11.6 };

/** Copies of the materials for everything that stands in the sea of clouds. */
const WASH = 'castle';
/** Height of the sea now, and its colours. */
const TIDE = { uTide: { value: -1e4 }, uSeaLight: { value: new THREE.Color(CLOUD.light) }, uSeaDark: { value: new THREE.Color(CLOUD.dark) }, uSeaGlow: { value: new THREE.Color(CLOUD.glow) } };

const GLSL_TIDE = /* glsl */ `
uniform float uTide; uniform vec3 uSeaLight, uSeaDark, uSeaGlow;
// How far a place lies above the clouds, whose edge is ragged.
float aboveSea(vec3 p) {
  vec2 q = p.xz * 0.021 + p.y * 0.013;
  return p.y - uTide - (textureLod(uNoise, q, 0.0).r - 0.5) * 11.0 - (textureLod(uNoise, q * 3.7, 0.0).g - 0.5) * 3.0;
}
// The colour of the sea at this place, in the same light as the sea itself but without its small waves.
vec3 seaColor(vec3 p) {
  float swell = (textureLod(uNoise, p.xz * 0.0019 + uTime * 0.0005, 0.0).r - 0.5) * 19.5 + (textureLod(uNoise, p.xz * 0.0061 - uTime * 0.0009, 0.0).g - 0.5) * 7.5;
  float crest = smoothstep(-5.2, 6.8, swell);
  float facing = normalize(uMoonDir + vec3(0.0, 0.25, 0.0)).y * 0.5 + 0.5;
  vec3 c = mix(uSeaDark, uSeaLight, smoothstep(0.12, 0.95, facing * 0.62 + crest * 0.5 - 0.08)) + uSeaGlow * (0.2 + 0.16 * crest);
  vec3 dir = normalize(p - cameraPosition);
  float toMoon = max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(uMoonDir.x, 0.0, uMoonDir.z))), 0.0);
  c += uMoonColor * pow(toMoon, 7.0) * (0.066 + 0.275 * crest);
  return mix(c, hazeColor(dir), hazeAmount(cameraPosition, dir, distance(p, cameraPosition)) * 0.85);
}
`;

/** What stands in the clouds ends at their surface, and takes their colour just above it. */
function washed(name: string): THREE.ShaderMaterial {
  const material = surface(name, WASH);
  if (material.uniforms.uTide) return material;
  Object.assign(material.uniforms, TIDE);
  const shader = material.fragmentShader;
  const end = shader.lastIndexOf('}');
  material.fragmentShader = `${shader.slice(0, end)}  if (above < 12.0) gl_FragColor.rgb = mix(seaColor(vW), gl_FragColor.rgb, smoothstep(0.0, 12.0, above));\n}`.replace('void main() {', `${GLSL_TIDE}\nvoid main() {\n  float above = aboveSea(vW);\n  if (above < 0.0) discard;`);
  material.needsUpdate = true;
  return material;
}

export class CastleScenery extends HallScenery {
  private readonly flashes = new Flashes(3);
  private readonly sea: CloudSea;
  private readonly clouds: Clouds;
  private readonly storm: Thunderhead;
  private readonly heavens: Heavens;
  private palace: THREE.Object3D | null = null;
  private readonly propellers: THREE.Object3D[] = [];
  private readonly meadows: RibbonPart[] = [];
  /** Height of the sea of clouds now. */
  private tide = -999;
  private wasInside = false;
  /** Colours the clouds are changing to. */
  private tones: CloudTones = CLOUD;

  protected quarters(): Readonly<Record<string, Quarter>> {
    return QUARTERS;
  }

  constructor(context: SceneryContext) {
    super(context, 'castle');
    const { path, assets } = context;
    for (const name of ['stone', 'roof', 'window', 'gold', 'cloth', 'metal', 'wood', 'glow', 'cap', 'rock', 'skin', 'bark', 'leaf']) washed(name);
    this.settle();
    this.findRuns(INNER, null, 6);
    for (const run of this.runs) {
      this.facade(run);
      run.halls.forEach((part, i) => {
        const { zone, from, to } = part;
        if (zone === 'gates') this.gatehouse(from, to);
        else if (zone === 'hall') this.great(from, to);
        else if (zone === 'armoury') this.arsenal(from, to);
        else this.stairs(from, to);
        if (run.halls[i + 1]) this.arch(to);
      });
      this.arch(run.to);
    }
    const puffs: Puff[] = [];
    for (const { zone, from, to } of this.stretches) {
      if (zone === 'cliff') this.cliff(from, to, puffs);
      else if (zone === 'walls') this.curtain(from, to, puffs);
      else if (zone === 'clouds') this.above(from, to, puffs);
      else if (zone === 'ramparts') this.ramparts(from, to, puffs);
      else if (zone === 'lists') this.lists(from, to);
      else if (zone === 'roof') this.roof(from, to, puffs);
      else if (zone === 'summit') this.summit(from, to, puffs);
    }
    this.sea = new CloudSea(this.flashes, CLOUD);
    this.clouds = new Clouds(puffs, this.flashes, CLOUD, 540);
    this.storm = new Thunderhead(this.behind(1180, 90, -170), 2300, 1080, GLOOM, '#8a6ad8');
    this.storm.show = 0;
    this.group.add(this.sea.mesh, this.storm.mesh, this.clouds.mesh);
    if (assets.has('palace')) this.anchorPalace();
    this.finish();
    context.sky.mesh.visible = true;
    this.heavens = new Heavens(context.sky, SKY);
    this.moonAt(Math.min(700, path.length), -24, 27);
    blendMood(this.moodAt(0), 1, context.post);
  }

  /** A place behind the end of the way. */
  private behind(ahead: number, x: number, y: number): THREE.Vector3 {
    const { path } = this.c;
    const f = path.frame(path.length, this.frame);
    const l = Math.hypot(f.tx, f.tz) || 1;
    return new THREE.Vector3(f.px + (f.tx / l) * ahead + f.rx * x, f.py + y, f.pz + (f.tz / l) * ahead + f.rz * x);
  }

  // ------------------------------------------------------------------------------- outside

  protected override get rear(): number {
    return 90;
  }

  /** Only the slope of the castle hill rises out of the clouds, on the right. */
  protected override columns(): readonly number[] {
    return [9, 13, 17, 21, 26, 31, 37, 44, 52, 62, 76, 92, 112, 138, 170, 210, 270, 350, 460];
  }

  protected override soil(): THREE.Material {
    return washed('ground');
  }

  /** What is put outside ends at the clouds. */
  protected override set(model: string, s: number, x: number, y: number, turn = 0, scale: number | [number, number, number] = 1, options: { color?: THREE.Color; far?: string; variant?: string } = {}): void {
    super.set(model, s, x, y, turn, scale, { variant: WASH, ...options });
  }

  protected override relief(s: number, x: number): number {
    if (x < 0) return 0;
    const n = fbm(s * 0.02, 5, x * 0.03, 3);
    return (smooth(11, 66, x + n * 11) * 92 + smooth(60, 190, x) * 26) * (0.86 + 0.2 * fbm(s * 0.007, 1, 2, 2));
  }

  protected override drowned(s: number, x: number): boolean {
    return x < 30 || this.ground(s, x) < this.c.path.frame(s, this.frame).py - 20;
  }

  private puff(list: Puff[], s: number, x: number, y: number, size: number, lift: number): void {
    list.push({ p: this.at(s, x, y), size, lift });
  }

  /** Heaps of cloud beside the way. */
  private heaps(list: Puff[], from: number, to: number, near: number, amount: number, low: number): void {
    const { rng } = this;
    const count = Math.round(((to - from) / 100) * amount * Math.min(1.1, this.c.quality.density));
    for (let i = 0; i < count; i++) {
      const s = rng.range(from, to);
      const x = (rng.chance(0.5) ? 1 : -1) * rng.range(near, near + 90);
      const tall = rng.range(8, 34);
      const n = Math.round(4 + tall / 6);
      for (let k = 0; k < n; k++) {
        const t = k / n;
        const w = 17 * (1 - t * 0.5);
        this.puff(list, s + rng.range(-w, w), x + rng.range(-w, w), low + t * tall + rng.range(-3, 3), rng.range(11, 21) * (1 - t * 0.3), t);
      }
    }
  }

  /** The castle hill: rocks, spruces, and the clouds that wash around its foot. */
  private cliff(from: number, to: number, list: Puff[]): void {
    const { rng } = this;
    const end = to + 260;
    const castle = this.model('castle');
    const at = this.holder(Math.min(end, this.c.path.length - 1), 118, 34);
    castle.scale.setScalar(1.7);
    castle.rotation.y = -0.5;
    at.add(castle);
    this.stand(at, from + 200, 420, 700);
    for (let i = 0; i < 16; i++) this.halo(at.position.clone().add(new THREE.Vector3(rng.range(-60, 60), rng.range(20, 95), rng.range(-40, 40))), rng.range(6, 12), '#ffb25a', 0.32);
    for (let s = from - 40; s < to + 30; s += 4) {
      const x = rng.range(13, 34);
      this.puff(list, s, x, -27 + (x - 13) * 0.42 + rng.range(-3, 4), rng.range(9, 17), rng.next() * 0.5);
    }
    // Crags look out of the slope, spruces hold on to it.
    const crags = ['stalagmite_b', 'stalagmite_c', 'rock_d', 'rock_c', 'stalagmite_a'].filter((name) => this.c.assets.has(name));
    for (let s = from - 20; s < to + 40; s += 4.6) {
      const x = rng.range(24, 70);
      if (crags.length > 0) this.beside(rng.pick(crags), s, x, { scale: rng.range(1.5, 3.2), turn: rng.range(0, 6), variant: WASH });
      const y = rng.range(33, 125);
      this.beside(rng.pick(['spruce_lod', 'spruce_lod', 'birch_lod']), s + 2, y, { scale: rng.range(0.6, 1.15), turn: rng.range(0, 6), variant: WASH });
    }
    this.heaps(list, from, to, 50, 4, -30);
    // On ledges of the slope stand little watch-towers with a light.
    for (let s = from + 70; s < to - 20; s += 150) {
      this.set(roundTower(this.c.assets, 1, 4.6, 34), s, 40, this.ground(s, 40) - this.c.path.frame(s, this.frame).py + 13);
      this.lamp(this.at(s, 33, 4), '#ffb15a', 34, 1.2, 0.2, 9);
    }
  }

  /** Over the outer walls. The bridges between their towers cross the way. */
  private curtain(from: number, to: number, list: Puff[]): void {
    const { rng } = this;
    const { assets, level, path } = this.c;
    const top = -12.5;
    const side = 5.6;
    const wall = (x: number, w: number, y: number, deep: number): Face[] => [
      { a: [x + w, y], b: [x - w, y], stuff: 'stone', tone: '#aaa4c4', piece: (n) => 0.88 + ((n * 5) % 4) * 0.05 },
      { a: [x - w, y], b: [x - w, y - deep], stuff: 'stone', tone: '#a8a2c4', shade: [1, 0.55] },
      { a: [x + w, y - deep], b: [x + w, y], stuff: 'stone', tone: '#a8a2c4', shade: [0.55, 1] },
    ];
    this.room([...wall(0, side, top, 30), ...wall(-40, 5, top - 5, 26), ...wall(41, 5, top - 2, 28)], from - 6, to, 7, WASH);
    const teeth = merlons(assets);
    for (let s = from - 2; s < to; s += 9) {
      for (const x of [-side + 0.6, side - 0.6]) this.set(teeth, s, x, top, Math.PI / 2);
      this.set(teeth, s, -35.6, top - 5, Math.PI / 2);
      this.set(teeth, s, 36.6, top - 2, Math.PI / 2);
    }
    // The walls begin at round bastions.
    for (const [x, y, r] of [[0, top - 0.6, 9], [-40, 3, 8], [41, 6, 8]] as const) this.set(roundTower(assets, x ? 1 : 2, r, 60), from - 5, x, y);
    const bridges: number[] = [];
    level.sections.forEach((section, i) => {
      for (const x of section.spawn ?? []) if (x.kind === 'beam' && x.look === 'arch' && section.zone === 'walls') bridges.push((path.starts[i] as number) + x.at);
    });
    const { width } = path.frame(from + 10, this.frame);
    for (const s of bridges.filter((b) => b > from && b < to)) for (const x of [-1, 1]) this.set(roundTower(assets, x > 0 ? 0 : 1, 6.2, 60), s, x * (width + 14), 9 + (x > 0 ? 2 : 0));
    let k = 0;
    for (let s = from + 170; s < to - 6; s += 46) {
      for (const x of [-40, 41]) this.set(roundTower(assets, k % 3, 6.6, 60), s + (x > 0 ? 20 : 0), x, rng.range(0, 6));
      // The flags blow away from the way.
      this.set(flagpole(assets, k % 4), s + 12, k % 2 ? 41 : -40, k % 2 ? top - 2 : top - 5, k % 2 ? 0 : Math.PI);
      this.lamp(this.at(s, k % 2 ? 6 : -6, -9), '#ffb15a', 30, 1.3, 0.25, 7);
      this.set(torch(assets), s, k % 2 ? 4.6 : -4.6, -10.4);
      k++;
    }
    this.heaps(list, from, to, 62, 5, -33);
    for (let s = from; s < to; s += 9) for (const x of [-24, 24]) if (rng.chance(0.8)) this.puff(list, s + rng.range(-4, 4), x + rng.range(-6, 6), -30 + rng.range(-3, 4), rng.range(10, 17), 0.2);
  }

  /** In the clouds: only the tips of the highest towers look out. */
  private above(from: number, to: number, list: Puff[]): void {
    const { rng } = this;
    const { assets } = this.c;
    let k = 0;
    for (let s = from + 30; s < to; s += 38) {
      const side = k++ % 2 ? 1 : -1;
      this.set(spire(assets, k % 3, 70), s, side * rng.range(30, 74), rng.range(-9, 2), rng.range(-0.6, 0.6));
      if (rng.chance(0.6)) this.set(roundTower(assets, k % 2, 5.4, 60), s + 16, -side * rng.range(34, 88), rng.range(-10, -2));
    }
    this.heaps(list, from - 20, to, 27, 11, -20);
    for (let s = from; s < to; s += 6) this.puff(list, s, rng.range(-46, 46), -17 + rng.range(-4, 2), rng.range(13, 22), rng.next() * 0.4);
  }

  /** The broad way on top of the walls, with cannons. */
  private ramparts(from: number, to: number, list: Puff[]): void {
    const { rng } = this;
    const { assets, level, path } = this.c;
    const { half, floor } = WALK;
    const slabs = 8;
    this.room(
      [
        ...Array.from({ length: slabs }, (_, i): Face => ({ a: [half - (2 * half * i) / slabs, floor], b: [half - (2 * half * (i + 1)) / slabs, floor], stuff: 'stone', tone: '#a8a2c0', piece: (n) => 0.84 + (((n * 5 + i * 3) % 4) + (n + i) % 2) * 0.05 })),
        { a: [-half, floor], b: [-half, floor - 44], stuff: 'stone', tone: '#a29cc0', shade: [1, 0.5] },
        { a: [half, floor - 44], b: [half, floor], stuff: 'stone', tone: '#a29cc0', shade: [0.5, 1] },
      ],
      from,
      to,
      6,
      WASH,
    );
    const teeth = merlons(assets);
    for (let s = from + 3; s < to; s += 9) for (const x of [-half + 0.8, half - 0.8]) this.set(teeth, s, x, floor, Math.PI / 2);
    const crossings: number[] = [];
    level.sections.forEach((section, i) => {
      for (const x of section.spawn ?? []) if (x.kind === 'ball' && x.look === 'cannonball' && x.cross) crossings.push((path.starts[i] as number) + x.at);
    });
    let k = 0;
    for (let s = from + 18; s < to - 6; s += 29) {
      const side = k % 2 ? 1 : -1;
      const turn = (side * Math.PI) / 2;
      this.set(cannon(assets), s, side * (half - 3.6), floor, turn + rng.range(-0.2, 0.2), 1.15);
      if (k % 2 === 0) this.set(roundTower(assets, (k / 2) % 3, 6.8, 60), s + 13, -side * (half + 6), rng.range(-1, 5));
      if (k % 3 === 1) this.set(flagpole(assets, k % 4), s + 9, side * (half - 0.8), floor, side > 0 ? 0 : Math.PI);
      this.set(torch(assets), s + 7, -side * (half - 1.8), floor + 3.4);
      this.lamp(this.at(s + 7, -side * (half - 3), floor + 4), '#ffa94f', 30, 1.5, 0.25, 7);
      k++;
    }
    // Those that shoot across the way stand on bastions outside of the walls.
    for (const s of crossings.filter((c) => c > from && c < to)) for (const x of [-1, 1]) {
      this.set(roundTower(assets, 2, 5.4, 60), s, x * (half + 7.4), -7.4);
      this.set(cannon(assets), s, x * (half + 8), -7.4, (-x * Math.PI) / 2, 1.15);
    }
    for (let s = from + 40; s < to; s += 74) this.set(spire(assets, k++ % 3, 80), s, (k % 2 ? 1 : -1) * rng.range(52, 96), rng.range(-14, 8), rng.range(-0.5, 0.5));
    this.heaps(list, from, to, 60, 5, -46);
  }

  /** The tournament ground: barrier, tribunes, tents and many spectators. */
  private lists(from: number, to: number): void {
    const { rng } = this;
    const { path, assets } = this.c;
    const floor = -10.6;
    const parts = ribbon(path, {
      from,
      to,
      step: 7,
      columns: [-62, -48, -36, -26, -18, -10, -8, 0, 8, 10, 18, 26, 36, 48, 62],
      height: (s, x) => path.frame(s, this.frame).py + floor + 0.4 * fbm(s * 0.03, 2, x * 0.05, 2) * smooth(8, 20, Math.abs(x)),
      tint: (x, _y, z, _slope, _s, across) => {
        const n = fbm(x * 0.05, 0, z * 0.05, 2) * 0.5 + 0.5;
        return ground.set('#4f8a58').lerp(other.set('#7a9a5a'), n).lerp(other.set('#c0a480'), smooth(13, 8, Math.abs(across)));
      },
      chunk: 12,
    });
    for (const part of parts) {
      this.group.add(part.mesh);
      this.meadows.push(part);
    }
    // The walls of the courtyard.
    const wall = (x: number): Face[] => {
      const inside: Face = x > 0 ? { a: [x, 9], b: [x, floor - 1], stuff: 'stone', tone: '#a29cc0', shade: [1, 0.75] } : { a: [x, floor - 1], b: [x, 9], stuff: 'stone', tone: '#a29cc0', shade: [0.75, 1] };
      return [inside, x > 0 ? { a: [x + 5, 9], b: [x, 9], stuff: 'stone', tone: '#b4aecc' } : { a: [x, 9], b: [x - 5, 9], stuff: 'stone', tone: '#b4aecc' }];
    };
    this.room([...wall(58), ...wall(-58)], from, to, 8);
    // In front it stands on a wall of its own above the clouds, and behind it closes beside the gate.
    this.set(terrace(assets, 14, 63, 0.6, 60), from + 0.8, 0, floor);
    this.set(terrace(assets, 40, 60, 19.6, 1), to - 1.5, 0, floor);
    for (const x of [-62, 62]) this.set(roundTower(assets, x > 0 ? 1 : 0, 7, 60), from + 1, x, 15);
    const teeth = merlons(assets);
    for (let s = from + 4; s < to; s += 9) for (const x of [-58.6, 58.6]) this.set(teeth, s, x, 9, Math.PI / 2);
    const fence = barrier(assets);
    for (let s = from + 26; s < to - 16; s += 10) this.set(fence, s, 0, floor);
    let k = 0;
    for (let s = from + 24; s < to - 10; s += 23) {
      for (const side of [-1, 1]) {
        k++;
        const turn = (-side * Math.PI) / 2;
        if (k % 3 !== 0) {
          const kind = k % 3;
          this.set(tribune(assets, kind), s, side * 24, floor, turn, 1.15);
          for (let i = 0; i < 9; i++) {
            const row = i % 3;
            const who = rng.int(0, GUESTS - 1);
            this.set(guest(assets, who), s + rng.range(-7, 7), side * (24 + 1.15 * (-1.6 + row * 2.2)), floor + 1.15 * (1.2 + row * 1.5), turn + rng.range(-0.3, 0.3), rng.range(0.92, 1.08), { far: guestFar(assets, who), variant: WASH });
          }
        } else {
          this.set(tent(assets, k % 2 ? 0 : 1), s, side * 38, floor, turn + rng.range(-0.3, 0.3), 1.05);
          for (let i = 0; i < 3; i++) {
            const who = rng.int(0, GUESTS - 1);
            this.set(guest(assets, who), s + rng.range(-8, 8), side * rng.range(19, 27), floor, turn + rng.range(-0.8, 0.8), rng.pick([1, 1, 0.68]), { far: guestFar(assets, who), variant: WASH });
          }
        }
        if (k % 2) this.set(roundTower(assets, k % 3, 6.4, 40), s + 8, side * 62, 14);
        this.set(flagpole(assets, k % 4), s + 11.5, side * 15.5, floor, side > 0 ? 0 : Math.PI);
      }
      const side = k % 4 ? 1 : -1;
      this.lamp(this.at(s + 11, side * 15, floor + 6), '#ffb055', 36, 1.5, 0.2, 7);
    }
    const line = pennants(assets, 25);
    for (let s = from + 20; s < to - 10; s += 46) this.set(line, s, 0, 13.4, rng.range(-0.1, 0.1));
  }

  /** The broad roof of the highest tower, with a dial for the moonlight in its floor. */
  private roof(from: number, to: number, list: Puff[]): void {
    const { assets, path } = this.c;
    const { half, floor } = ROOF;
    const end = to - 6;
    const slabs = 18;
    this.room(
      [
        ...Array.from({ length: slabs }, (_, i): Face => ({ a: [half - (2 * half * i) / slabs, floor], b: [half - (2 * half * (i + 1)) / slabs, floor], stuff: 'stone', tone: '#a8a2c0', piece: (n) => 0.84 + (((n * 5 + i * 3) % 4) + (n + i) % 2) * 0.05 })),
        { a: [-half, floor], b: [-half, floor - 44], stuff: 'stone', tone: '#a29cc0', shade: [1, 0.5] },
        { a: [half, floor - 44], b: [half, floor], stuff: 'stone', tone: '#a29cc0', shade: [0.5, 1] },
      ],
      from - 6,
      end,
      5,
      WASH,
    );
    const teeth = merlons(assets);
    for (let s = from - 1; s < end - 3; s += 9) for (const x of [-half + 0.8, half - 0.8]) this.set(teeth, s, x, floor, Math.PI / 2);
    for (let x = -36; x <= 36; x += 9) this.set(teeth, end - 0.8, x, floor);
    for (const [s, x, kind, high] of [[from + 16, -1, 1, 9], [from + 16, 1, 0, 12], [end - 1, -1, 0, 11], [end - 1, 1, 1, 7]] as const) this.set(roundTower(assets, kind, 6.8, 60), s, x * (half + 1), high);
    const middle = from + 92;
    const p = this.at(middle, 0, floor);
    this.scatter.add(moonDial(assets), middle, transform(p.x, p.y, p.z, -path.heading(middle), 1, -Math.PI / 2), { variant: WASH });
    let k = 0;
    for (let s = from + 34; s < end - 12; s += 27) {
      const side = k % 2 ? 1 : -1;
      this.set(cannon(assets), s, side * (half - 4.6), floor, (side * Math.PI) / 2 + 0.12, 1.15);
      this.set(flagpole(assets, k % 4), s + 9, side * (half - 0.8), floor, side > 0 ? 0 : Math.PI);
      this.set(torch(assets), s, -side * (half - 2), floor + 3.6, (side * Math.PI) / 2, 1.4);
      this.lamp(this.at(s, -side * (half - 6), floor + 4.4), '#ffa94f', 38, 1.7, 0.25, 8);
      k++;
    }
    this.heaps(list, from, to, 60, 5, -42);
  }

  /** High above everything: the tips of the castle, and then nothing but clouds. */
  private summit(from: number, to: number, list: Puff[]): void {
    const { rng } = this;
    const { assets } = this.c;
    const last = to >= this.c.path.length - 1;
    const stop = last ? Math.max(from, to - 330) : to;
    let k = 0;
    for (let s = from + 6; s < stop; s += 27) {
      const side = k % 2 ? 1 : -1;
      this.set(spire(assets, k % 3, 80), s, side * rng.range(23, 40), rng.range(-13, 3), rng.range(-0.5, 0.5));
      if (k % 2 === 0) this.set(roundTower(assets, (k / 2) % 2, 6, 70), s + 12, -side * rng.range(26, 60), rng.range(-16, -3));
      if (k % 3 === 0) this.lamp(this.at(s, side * 18, -6), '#ffb765', 34, 1.2, 0.1, 6);
      k++;
    }
    this.heaps(list, from, to + (last ? 330 : 0), 34, 8, -38);
    for (let s = from; s < to + (last ? 300 : 0); s += 12) this.puff(list, s, rng.range(-80, 80), -35 + rng.range(-3, 5), rng.range(14, 26), rng.next() * 0.5);
  }

  /** The palace of the storm, far away. It is the next goal. */
  private anchorPalace(): void {
    const palace = this.model('palace');
    palace.traverse((node) => {
      node.frustumCulled = false;
    });
    for (const name of ['palace_prop_a', 'palace_prop_b']) {
      const p = palace.getObjectByName(name);
      if (p) this.propellers.push(p);
    }
    const group = new THREE.Group();
    group.position.copy(this.behind(610, 60, 14));
    group.rotation.y = -this.c.path.heading(this.c.path.length) - 0.3;
    group.scale.setScalar(1.7);
    group.add(palace);
    group.visible = false;
    this.group.add(group);
    this.palace = group;
  }

  // --------------------------------------------------------------------- walls and openings

  /** The front of a hall seen from outside: towers, battlements and an arch over the way. */
  private facade(run: Run): void {
    const { assets } = this.c;
    const s = run.from;
    const { width, height } = this.c.path.frame(s, this.frame);
    const group = this.holder(s);
    group.add(
      dress(
        build((bench) => {
          bulkhead(bench, width + 3, height + 3.4, { side: 34, up: 27, down: 48 }, false, true);
          const stone = bench('stone');
          for (let i = 0; i < 11; i++) if (i % 2 === 0) stone.beam([-30 + i * 6, 26, 0], [-30 + i * 6, 30.4, 0], 3.6, 3, LIGHT, 0.2, i);
          stone.beam([-35, 26.4, 0], [35, 26.4, 0], 1.6, 3.6, LIGHT, 0.2);
        }),
      ),
    );
    group.traverse((node) => {
      if (node instanceof THREE.Mesh) node.material = washed(materialName(node.material as THREE.Material));
    });
    this.stand(group, s, 4, 560);
    for (const x of [-1, 1]) {
      this.set(roundTower(assets, x > 0 ? 0 : 1, 9, 76), s - 1, x * 34, 32);
      this.set(roundTower(assets, 2, 5.4, 60), s - 2.5, x * (width + 8.5), 15);
      this.set(banner(assets, x > 0 ? 0 : 1), s - 3.4, x * 23.5, 19, 0, 1.5);
      this.set(torch(assets), s - 3.6, x * (width + 5.8), 1, 0, 1.7);
      this.lamp(this.at(s - 7, x * (width + 4), 2), '#ffab4f', 40, 1.9, 0.25, 11);
    }
    // The way in is dark behind the arch until one is there.
    for (let i = 0; i < 5; i++) this.halo(this.at(s - 1, (i - 2) * 11, 21), 8, '#ff9d4a', 0.25);
  }

  /** An arch between two halls, or out of the last one. */
  private arch(s: number): void {
    const { width, height } = this.c.path.frame(s, this.frame);
    const group = this.holder(s);
    group.add(dress(build((bench) => bulkhead(bench, width + 3, height + 3, { side: 27, up: 32, down: 15 }, false, true))));
    this.stand(group, s, 4);
  }

  // --------------------------------------------------------------------------------- halls

  /** Line of a vault from the left wall over the ridge to the right one. */
  private ceiling(half: number, spring: number, top: number): [number, number][] {
    const n = 5;
    const side = (sign: number): [number, number][] =>
      Array.from({ length: n + 1 }, (_, i): [number, number] => {
        const a = (i / n) * 1.12;
        return [sign * half * (1 - (1 - Math.cos(a)) / (1 - Math.cos(1.12))), spring + ((top - spring) * Math.sin(a)) / Math.sin(1.12)];
      });
    return [...side(-1), ...side(1).reverse().slice(1)];
  }

  private flame(s: number, x: number, y: number, power = 1.6, color = '#ffa648'): void {
    this.hang(torch(this.c.assets), s, x, y, 1.35);
    this.lamp(this.at(s, x - Math.sign(x) * 1.2, y + 0.8), color, 29, power, 0.3, 6);
  }

  /** The passage with the portcullises: guards of iron on both sides. */
  private gatehouse(from: number, to: number): void {
    const { assets } = this.c;
    const { rng } = this;
    const { half, floor, spring, top } = GATES;
    const stones = (n: number): number => 0.86 + ((n * 5) % 4) * 0.06;
    const across = 8;
    this.room(
      [
        ...faces(this.ceiling(half, spring, top), { stuff: 'stone', tone: '#8d88ac', shade: [0.88, 0.88], piece: stones }),
        { a: [half, spring], b: [half, floor], stuff: 'stone', tone: '#a19cbc', shade: [1, 0.72], piece: stones },
        ...Array.from({ length: across }, (_, i): Face => ({ a: [half - (2 * half * i) / across, floor], b: [half - (2 * half * (i + 1)) / across, floor], stuff: 'stone', tone: '#8c88a8', piece: (n) => ((n + i) % 2 ? 0.76 : 1) })),
        { a: [-half, floor], b: [-half, spring], stuff: 'stone', tone: '#a19cbc', shade: [0.72, 1], piece: stones },
      ],
      from,
      to,
      4.4,
    );
    const ribs = vault(assets, half, floor, spring, top);
    for (let s = from + 6; s < to - 3; s += 16) this.put(ribs, s, 0, 0);
    let k = 0;
    for (let s = from + 14; s < to - 5; s += 16) {
      for (const side of [-1, 1]) this.hang(armour(assets, (k + (side > 0 ? 1 : 0)) % 6), s, side * (half - 2.7), floor, 1.16);
      const side = k % 2 ? 1 : -1;
      this.flame(s + 8, side * (half - 2.4), 0.6);
      if (k % 2 === 0) this.put(banner(assets, k % 3), s, -side * (half - 4.6), 9.4, rng.range(-0.05, 0.05), 0.86);
      this.hang(trophy(assets, k % 4), s, side * (half - 0.4), 1.8, 1.1);
      k++;
    }
    this.carpet(from, to, floor, 3.4, 2);
  }

  private carpet(from: number, to: number, floor: number, half: number, kind: number): void {
    const [main, edge] = [['#b0283c', '#e0b050'], ['#5a3aa8', '#d8c07a'], ['#2c4aa8', '#e0b050']][kind] as [string, string];
    this.room(
      [
        { a: [half, floor + 0.07], b: [half - 0.5, floor + 0.07], stuff: 'cloth', tone: edge },
        { a: [half - 0.5, floor + 0.07], b: [-half + 0.5, floor + 0.07], stuff: 'cloth', tone: main, piece: (n) => 0.94 + (n % 2) * 0.06 },
        { a: [-half + 0.5, floor + 0.07], b: [-half, floor + 0.07], stuff: 'cloth', tone: edge },
      ],
      from + 1,
      to - 1,
      3.2,
    );
  }

  /** The great hall: coloured windows, long tables, banners under a roof of beams. */
  private great(from: number, to: number): void {
    const { assets } = this.c;
    const { half, floor, eaves, ridge } = HALL;
    const across = 10;
    const planks = (n: number): number => 0.8 + ((n * 7) % 5) * 0.06;
    this.room(
      [
        ...faces([[-half, eaves], [-half * 0.5, (eaves + ridge) / 2], [0, ridge]], { stuff: 'wood', tone: '#7a5140', shade: [1, 0.7], piece: planks }),
        ...faces([[0, ridge], [half * 0.5, (eaves + ridge) / 2], [half, eaves]], { stuff: 'wood', tone: '#7a5140', shade: [0.7, 1], piece: planks }),
        { a: [half, eaves], b: [half, -3], stuff: 'stone', tone: '#b2a8be', shade: [0.9, 1] },
        { a: [half, -3], b: [half, floor], stuff: 'wood', tone: '#7c5442', shade: [1, 0.72], piece: planks },
        ...Array.from({ length: across }, (_, i): Face => ({ a: [half - (2 * half * i) / across, floor], b: [half - (2 * half * (i + 1)) / across, floor], stuff: 'stone', tone: '#b4acc4', piece: (n) => ((n + i) % 2 ? 0.46 : 1) })),
        { a: [-half, floor], b: [-half, -3], stuff: 'wood', tone: '#7c5442', shade: [0.72, 1], piece: planks },
        { a: [-half, -3], b: [-half, eaves], stuff: 'stone', tone: '#b2a8be', shade: [1, 0.9] },
      ],
      from,
      to,
      4.6,
    );
    const frame = forge(assets, 'castle_hall_frame', (bench) => {
      const wood = bench('wood');
      const stone = bench('stone');
      const gold = bench('gold');
      for (const side of [-1, 1]) {
        stone.beam([side * (half - 0.8), floor, 0], [side * (half - 0.8), eaves - 6, 0], 1.7, 2.2, LIGHT, 0.16);
        stone.beam([side * (half - 0.8), eaves - 6.4, 0], [side * (half - 0.8), eaves - 5, 0], 2.4, 3, PALE, 0.2);
        wood.beam([side * (half - 0.9), eaves - 5.2, 0], [side * (half - 0.9), eaves, 0], 1.1, 1.3, WOOD[2] as THREE.Color, 0.1);
        // Beams that reach out over the hall, with braces above and below them.
        wood.beam([side * half, eaves - 0.4, 0], [side * (half - 8.6), eaves - 0.4, 0], 1.2, 1.3, WOOD[0] as THREE.Color, 0.12);
        wood.beam([side * (half - 1), eaves - 5, 0], [side * (half - 7.4), eaves - 1, 0], 0.8, 0.9, WOOD[1] as THREE.Color, 0.1);
        wood.beam([side * (half - 8.4), eaves - 0.6, 0], [side * (half - 8.4), eaves + 6.4, 0], 0.9, 1, WOOD[0] as THREE.Color, 0.1);
        wood.beam([side * (half - 8.4), eaves + 1, 0], [side * 1.4, eaves + 7, 0], 0.7, 0.8, WOOD[1] as THREE.Color, 0.08);
        wood.beam([side * half, eaves, 0], [0, ridge - 0.4, 0], 1.1, 1.2, WOOD[2] as THREE.Color, 0.1);
        gold.ball(side * (half - 8.4), eaves - 1.5, 0, 0.7, new THREE.Color('#e3b654'), 12, 8);
      }
      wood.beam([-half + 8.4, eaves + 6.4, 0], [half - 8.4, eaves + 6.4, 0], 1, 1.1, WOOD[0] as THREE.Color, 0.1);
      wood.beam([0, eaves + 6.4, 0], [0, ridge - 0.6, 0], 0.8, 0.9, WOOD[1] as THREE.Color, 0.08);
    });
    let k = 0;
    const colours = ['#ff9a6a', '#8ab8ff', '#ffd08a'];
    for (let s = from + 7; s < to - 3; s += 18) {
      this.put(frame, s, 0, 0);
      const m = s + 9;
      if (m > to - 5) break;
      for (const side of [-1, 1]) {
        this.hang(stained(assets, (k + (side > 0 ? 1 : 0)) % 3), m, side * (half - 0.2), -1, 1.02);
        this.put(banner(assets, (k + (side > 0 ? 2 : 0)) % 3), s + 0.9, side * (half - 5.4), eaves - 1.4, 0, 0.95);
        if (k % 2 === (side > 0 ? 0 : 1)) this.put(banquet(assets), m, side * 15.6, floor, Math.PI / 2, 1.1);
        else this.hang(armour(assets, (k + 3) % 6), m, side * (half - 2.6), floor, 1.2);
      }
      const side = k % 2 ? 1 : -1;
      this.flame(s, side * (half - 1.9), 1.4, 1.5);
      // The moon comes in through the coloured glass.
      this.beam(m, -(half - 1), 6.6, [3 + (k % 3), floor], colours[k % 3] as string, 0.8, 1.7);
      k++;
    }
    this.carpet(from, to, floor, 4.6, 0);
  }

  /** Where the weapons sleep. */
  private arsenal(from: number, to: number): void {
    const { assets } = this.c;
    const { rng } = this;
    const { half, floor, spring, top } = ARMOURY;
    const stones = (n: number): number => 0.82 + ((n * 5) % 4) * 0.07;
    this.room(
      [
        ...faces(this.ceiling(half, spring, top), { stuff: 'stone', tone: '#7c7698', shade: [0.86, 0.86], piece: stones }),
        { a: [half, spring], b: [half, floor], stuff: 'stone', tone: '#8f89a8', shade: [1, 0.7], piece: stones },
        ...Array.from({ length: 6 }, (_, i): Face => ({ a: [half - (2 * half * i) / 6, floor], b: [half - (2 * half * (i + 1)) / 6, floor], stuff: 'stone', tone: '#7c7690', piece: (n) => 0.78 + (((n + i * 2) % 3) * 0.1) })),
        { a: [-half, floor], b: [-half, spring], stuff: 'stone', tone: '#8f89a8', shade: [0.7, 1], piece: stones },
      ],
      from,
      to,
      5,
    );
    const ribs = vault(assets, half, floor, spring, top);
    for (let s = from + 5; s < to - 3; s += 15) this.put(ribs, s, 0, 0);
    let k = 0;
    for (let s = from + 12.5; s < to - 4; s += 15) {
      const side = k % 2 ? 1 : -1;
      this.hang(rack(assets), s, side * (half - 1.4), floor, 1.1);
      this.hang(trophy(assets, k % 6), s, side * (half - 0.4), 0.6, 1.15);
      this.hang(trophy(assets, (k + 3) % 6), s, -side * (half - 0.4), 0.2, 1.3);
      if (k % 3 === 0) this.hang(armour(assets, k % 6), s, -side * (half - 2.5), floor, 1.15);
      else if (k % 3 === 1) {
        for (const [name, dz, dx, lift] of [['barrel', 0, 0, 1], ['crate', 2.5, 0.3, 0.9], ['barrel', -2.4, 0.2, 1]] as const) if (assets.has(name)) this.put(name, s + dz, -side * (half - 2.6 - dx), floor + 1.1 * lift, rng.range(0, 6), 1.1);
      } else {
        // Balls for the cannons, heaped up.
        for (let i = 0; i < 6 && assets.has('cannonball'); i++) this.put('cannonball', s - 1.6 + (i % 3) * 1.5, -side * (half - 2.6), floor + 0.72 + (i > 2 ? 1.2 : 0), rng.range(0, 6), 0.72);
      }
      this.flame(s + 7.5, side * (half - 2.3), 0.4, 1.7, '#ff9440');
      k++;
    }
  }

  /** The great stairs up into the highest tower. */
  private stairs(from: number, to: number): void {
    const { assets } = this.c;
    const { half, floor, spring, top } = STAIRS;
    const stones = (n: number): number => 0.86 + ((n * 5) % 4) * 0.06;
    this.room(
      [
        ...faces(this.ceiling(half, spring, top), { stuff: 'stone', tone: '#8a88b4', shade: [0.9, 0.9], piece: stones }),
        { a: [half, spring], b: [half, floor], stuff: 'stone', tone: '#a6a2c6', shade: [1, 0.74], piece: stones },
        { a: [half, floor], b: [-half, floor], stuff: 'stone', tone: '#8a86a8' },
        { a: [-half, floor], b: [-half, spring], stuff: 'stone', tone: '#a6a2c6', shade: [0.74, 1], piece: stones },
      ],
      from,
      to,
      5,
    );
    const step = forge(assets, 'castle_step', (bench) => {
      const stone = bench('stone');
      const cloth = bench('cloth');
      stone.board(-half, half, [0, 0], [0.42, 0.42], 0.9, 2.6, PALE, 0.07);
      cloth.board(-4.2, 4.2, [0.02, 0.02], [0.48, 0.48], 0.95, 2.7, new THREE.Color('#5a3aa8'), 0.02);
      for (const x of [-4.4, 4.4]) cloth.board(x - 0.22, x + 0.22, [0.02, 0.02], [0.49, 0.49], 0.97, 2.7, new THREE.Color('#d8c07a'), 0.02);
    });
    for (let s = from + 2; s < to - 1; s += 3.1) this.put(step, s, 0, floor - 0.12);
    const ribs = vault(assets, half, floor, spring, top);
    let k = 0;
    for (let s = from + 6; s < to - 3; s += 18) {
      this.put(ribs, s, 0, 0);
      const m = s + 9;
      if (m > to - 5) break;
      const side = k % 2 ? 1 : -1;
      this.hang(stained(assets, 1 + (k % 2)), m, -(half - 0.2), -4.4, 0.72);
      this.hang(stained(assets, 1 + ((k + 1) % 2)), m, half - 0.2, -4.4, 0.72);
      this.beam(m, -(half - 0.8), 3, [5, floor], '#b0c4ff', 1.05, 1.4, 26);
      this.put(banner(assets, 1 + (k % 2)), s + 1, side * (half - 3.1), 9.8, 0, 0.84);
      this.hang(armour(assets, (k * 2 + 1) % 6), s + 4.5, side * (half - 2.5), floor + 0.3, 1.14);
      this.flame(s + 1.4, -side * (half - 2.7), 0.6, 1.4, '#ffb060');
      k++;
    }
  }

  // ----------------------------------------------------------------------------- obstacles

  wallStyle(e: Entity): Partial<WallStyle> {
    const run = this.runAt(e.s);
    if (!run) return {};
    const f = this.c.path.frame(e.s, this.frame);
    const zone = this.zone(e.s);
    const [half, floor, top] = zone === 'hall' ? [HALL.half, HALL.floor, HALL.eaves] : zone === 'armoury' ? [ARMOURY.half, ARMOURY.floor, ARMOURY.top] : zone === 'tower' ? [STAIRS.half, STAIRS.floor, STAIRS.top] : [GATES.half, GATES.floor, GATES.top];
    return { cave: true, reach: { side: half - f.width, up: top - f.height, down: -floor - f.height } };
  }

  /** Height of the floor in this zone, for what stands on it. */
  private bottom(e: Entity): number {
    switch (this.zone(e.s)) {
      case 'gates':
        return GATES.floor;
      case 'hall':
        return HALL.floor;
      case 'armoury':
        return ARMOURY.floor;
      case 'tower':
        return STAIRS.floor;
      case 'ramparts':
        return WALK.floor;
      case 'lists':
        return -10.6;
      default:
        return -44;
    }
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    const { assets } = this.c;
    const { width } = this.c.path.frame(e.s, this.frame);
    const floor = this.bottom(e);
    const holder = new THREE.Group();
    const made = (make: Parameters<typeof build>[0], variant = ''): THREE.Object3D => holder.add(dress(build(make), variant));
    switch (e.look) {
      case 'stone':
        return e.kind === 'fall' ? made((bench) => rubble(bench, e.radius, floor, e.high, e.id)) : made((bench) => needle(bench, e, floor), WASH);
      case 'mast':
        return made((bench) => mast(bench, e, this.zone(e.s) === 'walls' ? -12.5 : floor));
      case 'pillar':
        return made((bench) => pillar(bench, e.radius, floor, this.zone(e.s) === 'hall' ? 21 : 12));
      case 'arch':
        return made((bench) => archway(bench, e, width));
      case 'pendulum': {
        if (!assets.has('pendulum_axe')) return null;
        const axe = this.model('pendulum_axe');
        const k = e.radius / 1.5;
        axe.scale.setScalar(k);
        // Its lowest point is where it stops hurting.
        axe.position.y = e.low + 1.54 * k;
        return holder.add(axe);
      }
      default:
        return null;
    }
  }

  // ------------------------------------------------------------------------------- update

  override cue(name: string, _flight: Flight): void {
    if (name === 'free') {
      this.c.sound('light', { gain: 0.9 });
      this.c.sound('gate_open', { gain: 0.5, rate: 0.8, delay: 0.2 });
    }
  }

  protected override inside(s: number): boolean {
    const run = this.runAt(s, -10, 0);
    return run !== undefined && s < run.to - 56;
  }

  /** 0 = clear night, 1 = the storm has shown itself. */
  private omen(s: number): number {
    const end = this.c.path.length;
    return this.zone(Math.min(s, end)) === 'summit' && this.stretch(s) === this.stretches.at(-1) ? smooth(end - 360, end - 210, s) : 0;
  }

  protected override moodAt(s: number): Mood {
    const run = this.runAt(s, -5, 4);
    if (run) return this.hallAt(run, s).mood;
    return this.omen(s) > 0.5 ? OMEN : super.moodAt(s);
  }

  protected override haste(s: number): number {
    return this.runs.some((r) => Math.abs(s - r.from) < 50 || (s > r.to - 6 && s < r.to + 60)) ? 3 : 1.1;
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const { path, gentle } = this.c;
    this.showHalls(s);
    const open = !this.inside(s);
    for (const { mesh, start, end } of this.land) mesh.visible &&= this.stretches.some((q) => q.zone === 'cliff' && start < q.to + 50 && end > q.from - 90);
    for (const { mesh, start, end } of this.meadows) mesh.visible = open && end > s - 50 && start < s + 480;

    // The clouds rise with the way, slowly enough that nobody notices.
    const ahead = Math.min(path.length, s + 40);
    const depth = DEPTH[this.zone(ahead)] ?? 40;
    const wanted = path.frame(ahead, this.frame).py - depth;
    const first = this.tide < -900 || (this.wasInside && open);
    this.tide = first ? wanted : this.tide + (wanted - this.tide) * (1 - Math.exp(-dt * 0.7));
    this.wasInside = !open;
    this.sea.mesh.visible = this.clouds.mesh.visible = open;
    this.sea.update(camera, this.tide);
    TIDE.uTide.value = this.tide;
    if (open) this.clouds.update(dt, camera);
    this.flashes.update(dt);
    const omen = this.omen(s);
    this.storm.show = open ? omen : 0;
    if (this.palace) {
      this.palace.visible = open && omen > 0.02;
      for (const [i, p] of this.propellers.entries()) p.rotation.z += dt * (i ? -5 : 5);
    }
    this.tones = omen > 0.5 ? GLOOM : CLOUD;
    const k = first ? 1 : 1 - Math.exp(-dt * 0.8);
    this.sea.tint(this.tones, k);
    const { uLight, uDark, uGlow } = this.sea.mesh.material.uniforms;
    TIDE.uSeaLight.value.copy(uLight?.value as THREE.Color);
    TIDE.uSeaDark.value.copy(uDark?.value as THREE.Color);
    TIDE.uSeaGlow.value.copy(uGlow?.value as THREE.Color);
    this.clouds.tint(this.tones, k);
    this.heavens.towards(omen > 0.5 ? DARKER : SKY, k);
    const flash = this.storm.update(dt, camera, gentle);
    if (flash > 0 && omen > 0.3) this.c.sound('thunder_b', { gain: 0.32 * flash, rate: 0.8, delay: 1.1 });
  }

  /** The mist lies on the sea of clouds, not on the ground below it. */
  protected override mistLevel(): number {
    return this.tide + 2;
  }
}

const LIGHT = new THREE.Color('#b6b0cc');
const PALE = new THREE.Color('#cfc8de');
const ground = new THREE.Color();
const other = new THREE.Color();
