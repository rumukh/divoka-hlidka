import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity } from '../../game/types';
import { lightShaft } from '../air';
import { Builder } from '../build';
import { Sparks } from '../effects';
import { G } from '../globals';
import { blendMood, LevelScenery, type Mood, type SceneryContext } from '../scenery';
import { transform } from '../scatter';
import { materialName, surface } from '../surface';
import type { WallStyle } from '../walls';
import { cascades, type Fall, waterColumn } from './cascade';
import { between, Clouds, cloudscape, CloudSea, type CloudTones, FirstLight, Flashes, type Hour, type Puff, Thunderhead } from './skies';
import { type Circle, Cow, Hens, Storks } from './stracena';

/** Flight 13: meadows, farms and waterfalls that float above a sea of clouds, before sunrise. */

/** At the start it is still night, with one peach-coloured stripe; at the end the sun is about to rise. */
const NIGHT: Hour = {
  mood: {
    ambientTop: '#5c60c8', ambientBottom: '#7a4a80', moon: '#e2e0ff', moonPower: 1.15, hazeLow: '#74589e', hazeHigh: '#3a3a8c', hazeMoon: '#7c6294',
    haze: 0.0021, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.02,
  },
  sky: { zenith: '#090e42', middle: '#312f88', horizon: '#83509c', milky: '#b89cff', auroraA: '#7dffc8', auroraB: '#8a6bff', aurora: 0, stars: 1, clouds: 0.5, moonSize: 0.1 },
  clouds: { light: '#b3a3de', dark: '#282a72', glow: '#6a3060' },
  light: 0.6,
};
const MORNING: Hour = {
  mood: {
    ambientTop: '#7c7cdc', ambientBottom: '#b4686c', moon: '#ffe0d0', moonPower: 1, hazeLow: '#c07c94', hazeHigh: '#5450a4', hazeMoon: '#8c5c66',
    haze: 0.0017, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.02,
  },
  sky: { zenith: '#13226e', middle: '#4a44a8', horizon: '#cc7a94', milky: '#b89cff', auroraA: '#7dffc8', auroraB: '#8a6bff', aurora: 0, stars: 0.7, clouds: 0.5, moonSize: 0.1 },
  clouds: { light: '#f6bcb8', dark: '#3c3688', glow: '#9a4450' },
  light: 1.05,
};/** The barn is dark and warm inside; in the squall the colours leave the sky for a while. */
const BARN: Partial<Mood> = { ambientTop: '#8a6a86', ambientBottom: '#7a4a38', moonPower: 0.9, haze: 0.004, exposure: 1.14 };
const SQUALL: Partial<Mood> = { ambientTop: '#6a68c0', hazeLow: '#8a6496', hazeHigh: '#3c3a86', haze: 0.003, exposure: 0.98 };/** The thundercloud at the end of the way. */
const THUNDER: CloudTones = { light: '#a99ce8', dark: '#1a1650', glow: '#5a2a5c' };

/** Radius of the meadows. */
const ISLES = { isle_farm: 16.5, isle_mill: 12.5, isle_falls: 14.5, isle_grove: 11, isle_lone: 6.6, isle_bit: 3.4 } as const;
type IsleName = keyof typeof ISLES;
const TREES = ['oak_b', 'linden_a', 'birch_a', 'linden_a', 'spruce_b'] as const;
const FAR_TREES: Record<(typeof TREES)[number], string> = { oak_b: 'oak_lod', linden_a: 'linden_lod', birch_a: 'birch_lod', spruce_b: 'spruce_lod' };

/** How much land there is in a part of the way: isles for each 100 units, close by, a little farther, and far away. */
interface Land {
  near: number;
  middle: number;
  far: number;
  picks: readonly IsleName[];
}
const LAND: Record<string, Land> = {
  meadow: { near: 0, middle: 2.4, far: 2.6, picks: ['isle_farm', 'isle_grove', 'isle_falls', 'isle_mill'] },
  dawn: { near: 2, middle: 2, far: 2.6, picks: ['isle_grove', 'isle_farm', 'isle_lone'] },
  bridges: { near: 1.6, middle: 3.4, far: 2.4, picks: ['isle_mill', 'isle_farm', 'isle_mill', 'isle_grove'] },
  barn: { near: 0, middle: 2, far: 2.4, picks: ['isle_grove', 'isle_mill'] },
  falls: { near: 2, middle: 4.4, far: 2.6, picks: ['isle_falls', 'isle_falls', 'isle_falls', 'isle_grove'] },
  tilt: { near: 1.6, middle: 1.8, far: 2.6, picks: ['isle_grove', 'isle_lone', 'isle_mill'] },
  brink: { near: 0.8, middle: 1.4, far: 1.2, picks: ['isle_grove', 'isle_lone'] },
};
const PLENTY: Land = { near: 2.6, middle: 3, far: 2.6, picks: ['isle_grove', 'isle_farm', 'isle_falls', 'isle_mill', 'isle_lone'] };

interface Anchor {
  position: THREE.Vector3;
  turn: number;
  size: number;
}

const UP = new THREE.Vector3(0, 1, 0);
const helper = new THREE.Object3D();
const matrix = new THREE.Matrix4();
const turned = new THREE.Matrix4();
const v = new THREE.Vector3();

export class IslesScenery extends LevelScenery {
  private readonly flashes = new Flashes(3);
  private readonly ocean: CloudSea;
  private readonly clouds: Clouds;
  private readonly thunderhead: Thunderhead;
  private readonly light: FirstLight;
  private readonly sparks = new Sparks(700);
  /** Height of the sea of clouds. */
  private readonly level: number;
  private readonly falls: Fall[] = [];
  private readonly mills: { s: number; place: THREE.Matrix4; speed: number; phase: number }[] = [];
  private readonly sails: { mesh: THREE.InstancedMesh; matrix: THREE.Matrix4 }[] = [];
  private readonly hub = new THREE.Matrix4();
  private readonly storks: Storks;
  private readonly barns: { from: number; to: number; group: THREE.Group; hens: Hens; cow: Cow }[] = [];
  private readonly taken: { x: number; y: number; z: number; r: number }[] = [];
  private readonly landslide: Landslide;

  constructor(context: SceneryContext) {
    super(context, 60, 520, 120);
    const { path } = context;
    const rng = new Random('isles');
    let lowest = Infinity;
    for (let s = 0; s <= path.length; s += 20) lowest = Math.min(lowest, path.frame(s, this.frame).py);
    this.level = lowest - 36;

    this.takeSailsOff();
    this.barnsAlong();
    this.landslide = new Landslide(this);
    this.group.add(this.landslide.group, this.sparks.mesh);
    this.settle(rng);
    this.hangSails();
    if (this.falls.length > 0) this.group.add(cascades(this.falls));
    this.storks = this.flock(rng);
    this.group.add(this.storks.group);

    this.ocean = new CloudSea(this.flashes, NIGHT.clouds);
    this.clouds = new Clouds(this.puffs(rng), this.flashes, NIGHT.clouds);
    // The next flight leads right into it.
    this.thunderhead = new Thunderhead(this.beyond(path.length + 1500, 20, 0).setY(this.level - 90), 2700, 1400, THUNDER);
    this.light = new FirstLight('#ffb27e', '#d9779a', this.toward(24), 0.95);
    this.group.add(this.ocean.mesh, this.thunderhead.mesh, this.clouds.mesh, this.light.mesh);
    this.finish();
    context.sky.mesh.visible = true;
    this.moonAt(path.length * 0.5, -20, 23);
    this.tellTime(0);
    blendMood(this.hour.mood, 1, context.post);
  }

  /** Level direction, in degrees to the right of the middle of the flight. */
  private toward(right: number): THREE.Vector3 {
    const heading = this.c.path.heading(this.c.path.length * 0.5) + (right * Math.PI) / 180;
    return new THREE.Vector3(Math.sin(heading), 0, -Math.cos(heading));
  }

  /** Like `at`, but also behind the end of the way. */
  private beyond(s: number, x: number, y: number): THREE.Vector3 {
    const { path } = this.c;
    const p = this.at(Math.min(s, path.length), x, y);
    if (s > path.length) p.addScaledVector(v.set(this.frame.tx, 0, this.frame.tz), s - path.length);
    return p;
  }

  /** The farther, the lighter: sky and clouds at this place of the way. */
  private tellTime(s: number): void {
    this.told = s;
    this.hour = between(NIGHT, MORNING, THREE.MathUtils.smoothstep(s / this.c.path.length, 0.04, 0.92));
    this.c.sky.look(this.hour.sky);
    this.ocean.tint(this.hour.clouds, 1);
    this.clouds.tint(this.hour.clouds, 1);
    this.light.power = this.hour.light;
  }
  private hour = NIGHT;
  private told = 0;

  // ----------------------------------------------------------------------------- clouds
  private puffs(rng: Random): Puff[] {
    const { path, quality } = this.c;
    const amount = Math.max(0.5, Math.min(1.15, quality.density));
    const puffs = cloudscape(path, rng, this.level, amount);
    // A bank to start in.
    for (let i = 0; i < 46 * amount; i++) {
      const s = rng.range(-30, 130);
      puffs.push({ p: this.at(s, rng.range(-46, 46), rng.range(-30, 8) - s * 0.08), size: rng.range(11, 24), lift: rng.range(0.3, 0.8) });
    }
    return puffs;
  }

  // ------------------------------------------------------------------------------- land

  private readonly known = new Map<string, Anchor[]>();

  /** Places marked in a model: trees, grass, the edges over which water falls. */
  private anchors(model: string, kind: string): Anchor[] {
    const key = `${model}_${kind}_`;
    let found = this.known.get(key);
    if (!found) {
      found = [];
      const root = this.c.assets.get(model);
      for (const child of root.children) {
        if (child.name.startsWith(key)) found.push({ position: child.position.clone(), turn: child.rotation.y, size: child.scale.x });
      }
      this.known.set(key, found);
    }
    return found;
  }

  /** Puts an isle with everything that grows on it. Returns false when there is no room. */
  isle(name: IsleName, s: number, p: THREE.Vector3, turn: number, scale: number, rng: Random, force = false): boolean {
    const { path } = this.c;
    const r = ISLES[name] * scale;
    const m = transform(p.x, p.y, p.z, turn, scale);
    if (!force) {
      for (const other of this.taken) if (Math.hypot(p.x - other.x, p.z - other.z) < r + other.r + 2.5 && Math.abs(p.y - other.y) < 26) return false;
      const near = path.nearest(p.x, p.z, 10);
      if (near.distance < r + 60 && (this.inTheWay(name, near.s, m) > 0 || this.inTheWay(name, s, m) > 0)) return false;
      // No underside right above the eyes of the hero, and no roof in his way.
      if (near.distance < r + 6 && p.y > near.y - 14) return false;
    }
    this.taken.push({ x: p.x, y: p.y, z: p.z, r });
    this.scatter.add(name === 'isle_mill' ? 'isle_mill_body' : name, s, m);
    this.grow(name, s, m, scale, rng);
    if (name === 'isle_mill') this.mills.push({ s, place: m.clone().multiply(this.hub), speed: rng.range(0.35, 0.7), phase: rng.range(0, 6.3) });
    for (const fall of this.anchors(name, 'fall')) {
      const at = fall.position.clone().applyMatrix4(m);
      const out = v.set(Math.sin(fall.turn + turn), 0, Math.cos(fall.turn + turn)).clone();
      this.falls.push({ at, out, width: fall.size * scale, height: Math.min(58, Math.max(22, at.y - this.level + 6)) });
    }
    return true;
  }

  /** Trees, grass and flowers of an isle. */
  private grow(name: IsleName, s: number, m: THREE.Matrix4, scale: number, rng: Random): void {
    const tint = new THREE.Color();
    const near = Math.abs(this.c.path.nearest(m.elements[12] as number, m.elements[14] as number, 12).distance) < 95;
    for (const tree of this.anchors(name, 'tree')) {
      const model = rng.pick(TREES);
      const size = tree.size * (model === 'birch_a' || model === 'spruce_b' ? 1.12 : 0.92) * rng.range(0.85, 1.12);
      // All of them lean the way the wind has blown for years.
      helper.position.copy(tree.position);
      helper.rotation.set(rng.range(-0.06, 0.1), tree.turn + rng.range(-1, 1), rng.range(0.06, 0.2), 'YXZ');
      helper.scale.setScalar(size);
      helper.updateMatrix();
      const at = m.clone().multiply(helper.matrix);
      if (this.inTheWay(FAR_TREES[model], s, at) > 0) continue;
      tint.setHSL(0.24 + rng.range(-0.06, 0.05), 0.22, 0.93);
      this.scatter.add(model, s, at, { far: FAR_TREES[model], color: tint.clone() });
    }
    if (!near) return;
    for (const tuft of this.anchors(name, 'tuft')) {
      if (!rng.chance(Math.min(1, this.c.quality.density))) continue;
      const model = rng.pick(['grass_a', 'grass_b', 'grass_a', 'fern_a', 'bush_a']);
      const size = tuft.size * (model === 'bush_a' ? 0.4 : model === 'fern_a' ? 0.55 : 0.8) * Math.min(1.2, 0.5 + scale * 0.5);
      helper.position.copy(tuft.position);
      helper.rotation.set(0, tuft.turn, 0);
      helper.scale.setScalar(size / scale);
      helper.updateMatrix();
      tint.setHSL(0.22 + rng.range(-0.04, 0.05), 0.25, 0.95);
      this.scatter.add(model, s, m.clone().multiply(helper.matrix), { color: tint.clone() });
    }
    for (const flower of this.anchors(name, 'flower')) {
      helper.position.copy(flower.position);
      helper.rotation.set(0, flower.turn, 0);
      helper.scale.setScalar(1);
      helper.updateMatrix();
      this.scatter.add('sunflower', s, m.clone().multiply(helper.matrix));
    }
    // A warm light at the doors.
    if (name === 'isle_farm') this.lamp(v.set(-1.7, 3.6, 1.2).applyMatrix4(m).clone(), '#ffb25a', 26 * scale, 1.2, 0.15, 5 * scale);
    if (name === 'isle_mill') this.lamp(v.set(0.8, 6.2, 1.8).applyMatrix4(m).clone(), '#ffb25a', 20 * scale, 0.9, 0.1, 4 * scale);
  }

  /** The mill without its sails, which turn by themselves. */
  private takeSailsOff(): void {
    const { assets } = this.c;
    const hub = assets.get('isle_mill').getObjectByName('isle_mill_sails') as THREE.Object3D;
    this.hub.compose(hub.position, hub.quaternion, hub.scale);
    if (assets.has('isle_mill_body')) return;
    const body = assets.clone('isle_mill');
    const sails = body.getObjectByName('isle_mill_sails') as THREE.Object3D;
    sails.removeFromParent();
    sails.position.set(0, 0, 0);
    sails.rotation.set(0, 0, 0);
    sails.scale.setScalar(1);
    assets.register('isle_mill_body', body);
    assets.register('isle_mill_wings', sails);
  }

  private hangSails(): void {
    if (this.mills.length === 0) return;
    for (const part of this.c.assets.parts('isle_mill_wings')) {
      const mesh = new THREE.InstancedMesh(part.geometry, surface(materialName(part.material)), this.mills.length);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.sails.push({ mesh, matrix: part.matrix });
    }
  }

  private turnSails(t: number, s: number): void {
    let n = 0;
    for (const mill of this.mills) {
      if (mill.s < s - 50 || mill.s > s + 430) continue;
      helper.position.set(0, 0, 0);
      helper.rotation.set(0, 0, mill.phase + t * mill.speed);
      helper.scale.setScalar(1);
      helper.updateMatrix();
      matrix.multiplyMatrices(mill.place, helper.matrix);
      for (const sail of this.sails) sail.mesh.setMatrixAt(n, turned.multiplyMatrices(matrix, sail.matrix));
      n++;
    }
    for (const { mesh } of this.sails) {
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  private settle(rng: Random): void {
    const { path } = this.c;
    const end = path.length + 330;
    // The way that is hidden behind water has a great fall in front of it.
    this.c.level.sections.forEach((section, i) => {
      for (const spawn of section.spawn ?? []) {
        if (spawn.kind !== 'door') continue;
        const s = (path.starts[i] as number) + spawn.at + 6;
        const side = Math.sign(spawn.x) || 1;
        const high = path.frame(s, this.frame).height;
        const turn = -path.heading(s) + side * 1.15;
        // As low as possible, but never in the way.
        let lift = 5;
        const p = this.at(s + 9, spawn.x + side * 15, high + lift);
        while (lift < 26 && this.inTheWay('isle_falls', s + 9, transform(p.x, p.y, p.z, turn, 1.25)) > 0) this.at(s + 9, spawn.x + side * 15, high + (lift += 2), p);
        this.isle('isle_falls', s, p, turn, 1.25, rng, true);
        this.falls.push({ at: this.at(s, spawn.x + side * 1.5, high + lift + 1), out: v.set(-this.frame.tx, 0, -this.frame.tz).normalize().clone(), width: 5.5, height: 41 + lift });
      }
    });
    const spread = (kind: 'near' | 'middle' | 'far', from: number, to: number, low: number, high: number, sizes: readonly [number, number]): void => {
      let carry = 0;
      for (let s = -40; s < end; s += 10) {
        const land = LAND[this.zone(Math.min(Math.max(s, 0), path.length - 1))] ?? PLENTY;
        carry += land[kind] / 10;
        while (carry >= 1) {
          carry--;
          for (let attempt = 0; attempt < 7; attempt++) {
            const at = s + rng.range(-5, 5);
            const x = (rng.chance(0.5) ? 1 : -1) * rng.range(from, to);
            // More often below the eyes, where the meadows can be seen, than above.
            const y = rng.chance(0.68) ? rng.range(low, -5) : rng.range(6, high);
            const name = kind === 'near' ? rng.pick(['isle_lone', 'isle_bit', 'isle_bit', 'isle_grove'] as const) : rng.pick(land.picks);
            const p = this.beyond(at, x, y);
            if (p.y < this.level + 14) continue;
            if (this.isle(name, Math.max(0, at), p, rng.range(0, 6.3), rng.range(...sizes), rng)) break;
          }
        }
      }
    };
    spread('middle', 34, 86, -24, 24, [0.95, 1.3]);
    spread('near', 17, 34, -17, 17, [0.7, 1.15]);
    spread('far', 95, 250, -36, 56, [1.2, 2.3]);
  }

  // ------------------------------------------------------------------------------ storks

  private flock(rng: Random): Storks {
    const circles: Circle[] = [];
    this.c.level.sections.forEach((section, i) => {
      if (section.zone !== 'updraft') return;
      const start = this.c.path.starts[i] as number;
      for (let k = 0; k < 13; k++) {
        const side = k % 2 ? 1 : -1;
        const far = rng.range(9, 17);
        circles.push({ s: start + 60 + k * 44 + rng.range(-12, 12), x: side * (rng.range(20, 34) + far), y: rng.range(-9, 13), far, phase: rng.range(0, 6.3) });
      }
    });
    return new Storks(this.c.assets, this.c.path, circles);
  }
  // ------------------------------------------------------------------------------- barn

  private barnsAlong(): void {
    this.c.level.sections.forEach((section, i) => {
      if (section.zone === 'barn') this.barn((this.c.path.starts[i] as number) + 32, (this.c.path.starts[i] as number) + 178);
    });
  }

  /** A long barn on an isle of its own. The way leads in through one gate and out through the other. */
  private barn(from: number, to: number): void {
    const { path, shadow } = this.c;
    const rng = new Random('barn');
    const f = { ...path.frame((from + to) / 2, this.frame) };
    const half = 13.2;
    const floor = f.py - 8.4;
    const eaves = f.py + 7.4;
    const ridge = f.py + 16.5;
    const turn = -path.heading((from + to) / 2);
    const spot = (s: number, x: number, y: number): THREE.Vector3 => {
      const g = path.frame(s, this.frame);
      return new THREE.Vector3(g.px + g.rx * x, y, g.pz + g.rz * x);
    };
    const wood = new Builder();
    const straw = new Builder();
    const group = new THREE.Group();
    const beam = (a: THREE.Vector3, b: THREE.Vector3, thick: number, tone = rng.int(38, 48)): void => {
      const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), new THREE.Vector3(1, 1, 1));
      wood.box(thick, a.distanceTo(b), thick, m, `hsl(${rng.int(22, 32)}, 36%, ${tone}%)`, 0.12);
    };
    const bay = 12.1;
    for (let s = from; s < to - 1; s += bay) {
      const e = Math.min(to, s + bay);
      const n = e - s;
      for (let i = 0; i < 12; i++) {
        const p = spot(s + n / 2, (i - 5.5) * 2.23, floor + rng.range(-0.06, 0.06));
        wood.box(2.19, 0.5, n + 0.05, transform(p.x, p.y, p.z, turn, 1), `hsl(${rng.int(28, 38)}, ${rng.int(22, 34)}%, ${rng.int(50, 66)}%)`, 0.05);
      }
      for (const side of [-1, 1]) {
        const x = side * half;
        // Upright boards with gaps, here and there one is missing.
        const count = 8;
        for (let i = 0; i < count; i++) {
          if (rng.chance(0.09)) continue;
          const s0 = s + (n * (i + 0.05)) / count;
          const s1 = s + (n * (i + 0.95)) / count;
          const top = eaves + rng.range(-0.2, 0.3);
          const tone = `hsl(${rng.int(20, 32)}, ${rng.int(28, 40)}%, ${rng.int(36, 52)}%)`;
          const [a, b] = side > 0 ? [s0, s1] : [s1, s0];
          wood.quad([spot(b, x, floor), spot(a, x, floor), spot(a, x, top), spot(b, x, top)], tone, [s1 - s0, top - floor], [0.6, 0.6, 1, 1], [rng.range(0, 5), 0]);
          wood.quad([spot(a, x + side * 0.12, floor), spot(b, x + side * 0.12, floor), spot(b, x + side * 0.12, top), spot(a, x + side * 0.12, top)], tone, [s1 - s0, top - floor], [0.7, 0.7, 1.1, 1.1], [rng.range(0, 5), 0]);
        }
        const [a, b] = side > 0 ? [s, e] : [e, s];
        straw.quad([spot(a, x * 1.04, eaves), spot(b, x * 1.04, eaves), spot(b, 0, ridge), spot(a, 0, ridge)], '#8a6a4a', [n, 16], [0.7, 0.7, 0.45, 0.45], [s, 0]);
        straw.quad([spot(b, x * 1.16, eaves - 1.2), spot(a, x * 1.16, eaves - 1.2), spot(a, 0, ridge + 1), spot(b, 0, ridge + 1)], '#e0b878', [n, 17], [0.85, 0.85, 1.1, 1.1], [s, 0]);
      }
      // Timbers.
      for (const side of [-1, 1]) {
        beam(spot(s, side * (half - 0.7), floor), spot(s, side * (half - 0.7), eaves), 1.0);
        beam(spot(s, side * (half - 0.4), eaves), spot(s, 0, ridge - 0.7), 0.75);
        beam(spot(s, side * (half - 0.7), eaves - 5), spot(s, side * (half - 5.4), eaves + 0.2), 0.6);
      }
      beam(spot(s, -half + 0.6, eaves + 0.3), spot(s, half - 0.6, eaves + 0.3), 0.85);
      beam(spot(s, 0, eaves + 0.6), spot(s, 0, ridge - 0.9), 0.6);
    }
    // Gables: boards above both gates, a sun in the front one.
    for (const [s, out] of [[from, -1], [to, 1]] as const) {
      for (let i = -9; i <= 9; i++) {
        const x = i * 1.42;
        const top = ridge - (Math.abs(x) / half) * (ridge - eaves) - 0.4;
        if (top < eaves + 0.4) continue;
        const tone = `hsl(${rng.int(20, 30)}, 38%, ${rng.int(40, 50)}%)`;
        for (const z of [0, 0.12]) {
          const at = s + out * z;
          const [a, b] = out * (z > 0 ? 1 : -1) < 0 ? [x - 0.68, x + 0.68] : [x + 0.68, x - 0.68];
          wood.quad([spot(at, a, eaves), spot(at, b, eaves), spot(at, b, top), spot(at, a, top)], tone, [1.36, top - eaves], [0.9, 0.9, 1, 1], [i, 0]);
        }
      }
      for (const side of [-1, 1]) beam(spot(s + out * 0.4, side * half, floor), spot(s + out * 0.4, side * half, eaves + 0.4), 1.3, 52);
      beam(spot(s + out * 0.4, -half - 0.5, eaves + 0.3), spot(s + out * 0.4, half + 0.5, eaves + 0.3), 1.1, 52);
    }
    for (const mesh of [wood.mesh(surface('wood')), straw.mesh(surface('wood', 'straw'))]) {
      group.add(mesh);
      shadow.casters.add(mesh);
    }
    // Light falls in through the gaps on the side of the sunrise.
    for (let s = from + 16; s < to - 10; s += 26) {
      const shaft = lightShaft('#ffc2a4', 1.3, 2.6, 26, 0.6);
      shaft.position.copy(spot(s, half + 3, eaves + 1));
      shaft.quaternion.setFromUnitVectors(v.set(0, -1, 0), spot(s - 5, -5, floor).sub(shaft.position).normalize());
      group.add(shaft);
    }
    // Lanterns, hay, churns; the inhabitants are in the way of nobody.
    let k = 0;
    for (let s = from + bay; s < to - 4; s += bay * 2) {
      const p = spot(s, (k++ % 2 ? 1 : -1) * 4.6, eaves + 0.1);
      const lantern = transform(p.x, p.y, p.z, turn, 1.5);
      if (this.inTheWay('lantern_a', s, lantern) > 0) continue;
      this.scatter.add('lantern_a', s, lantern);
      this.lamp(p.clone().setY(p.y - 1.4), '#ffb560', 30, 1.5, 0.14, 5);
    }
    for (let s = from + 7; s < to - 6; s += rng.range(6, 10)) {
      const side = rng.chance(0.5) ? 1 : -1;
      // Room for the cow and for the hens.
      if (side > 0 ? Math.abs(s - from - 108) < 11 || Math.abs(s - from - 60) < 6 : Math.abs(s - from - 46) < 4) continue;
      const p = spot(s, side * (half - 2.1), floor + 1.75);
      if (this.inTheWay('haybale', s, transform(p.x, p.y + 2.8, p.z, turn, 1.7)) > 0) continue;
      this.scatter.add('haybale', s, transform(p.x, p.y, p.z, turn + (rng.chance(0.4) ? Math.PI / 2 : rng.range(-0.3, 0.3)), 1.5));
      if (rng.chance(0.4)) this.scatter.add('haybale', s, transform(p.x + rng.range(-0.3, 0.3), p.y + 2.8, p.z, turn + rng.range(-0.4, 0.4), 1.35));
      if (rng.chance(0.45)) {
        const q = spot(s + rng.range(2.4, 3.4), side * (half - 3.6), floor + 0.25);
        this.scatter.add('churn', s, transform(q.x, q.y, q.z, rng.range(0, 6), rng.range(0.95, 1.15)));
      }
    }
    // Straw lies about everywhere, most of it along the walls.
    const straws = new THREE.Color();
    for (let i = 0; i < (to - from) * 1.5 * Math.min(1, this.c.quality.density); i++) {
      const s = rng.range(from + 1, to - 1);
      const x = (half - 0.9) * (rng.chance(0.7) ? 1 - rng.next() ** 2 * 0.6 : rng.next()) * (rng.chance(0.5) ? 1 : -1);
      const p = spot(s, x, floor + 0.2);
      straws.setRGB(2.1, 1.12, 0.62).multiplyScalar(rng.range(0.75, 1.1));
      this.scatter.add(rng.chance(0.6) ? 'grass_b' : 'grass_a', s, transform(p.x, p.y - 0.25, p.z, rng.range(0, 6.3), rng.range(0.5, 0.95), rng.range(-1, 1), rng.range(-1, 1)), { color: straws.clone() });
    }
    // The isle below.
    for (const at of [from + 34, to - 32]) {
      const p = spot(at, 0, floor - 1.1);
      this.scatter.add('isle_base', at, transform(p.x, p.y, p.z, turn, 1));
      this.taken.push({ x: p.x, y: p.y, z: p.z, r: 34 });
    }
    for (const [at, x, size] of [[from - 4, -20, 0.55], [from + 40, 18.5, 0.6], [from + 74, -18.8, 0.62], [to - 20, 18.8, 0.52], [to + 4, -19.5, 0.6]] as const) {
      const p = spot(at, x, floor - 0.9);
      this.scatter.add('linden_a', at, transform(p.x, p.y, p.z, at, size, 0, 0.12), { far: 'linden_lod', color: new THREE.Color('#e8f0c8') });
    }
    // The hens sleep on bales of their own.
    for (const [at, side] of [[46, -1], [58, 1], [61.5, 1]] as const) {
      const p = spot(from + at, side * (half - 2.1), floor + 1.75);
      this.scatter.add('haybale', from + at, transform(p.x, p.y, p.z, turn + 0.1 * side, 1.5));
    }
    const cow = new Cow(this.c.assets, 1.2);
    const stall = spot(from + 108, half - 1.75, floor + 0.25);
    cow.root.position.copy(stall);
    cow.root.rotation.y = turn - 0.05;
    const hens = new Hens(this.c.assets, [
      { p: spot(from + 46, -half + 2.1, floor + 3.2), turn: turn + 0.5 },
      { p: spot(from + 58, half - 2.1, floor + 3.2), turn: turn - 0.7 },
      { p: spot(from + 61.5, half - 2.1, floor + 3.2), turn: turn + 0.2 },
      { p: spot(from + 84.7, -6, eaves + 0.75), turn },
      { p: spot(from + 84.7, -4.6, eaves + 0.75), turn: turn + 0.4 },
      { p: spot(from + 100, -half + 3.6, floor + 0.25), turn: turn + 0.9 },
      { p: spot(from + 104, -half + 5, floor + 0.25), turn: turn - 0.4 },
    ]);
    shadow.add(cow.root);
    group.add(cow.root, hens.group);
    this.group.add(group);
    this.barns.push({ from, to, group, hens, cow });
  }

  // -------------------------------------------------------------------------- obstacles

  /** Walls between the gates of the barn fill the barn. */
  wallStyle(e: Entity): Partial<WallStyle> {
    if (e.look === 'planks') return { cave: false, reach: { side: 4, up: 2.2, down: 3 }, light: '#ffd08a', tones: ['#b8624a', '#e8d0a0'] };
    return { cave: false, reach: { side: 10, up: 8, down: 15 }, light: '#ffc8a8' };
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    const f = this.c.path.frame(e.s, this.frame);
    const holder = new THREE.Group();
    const add = (name: string, scale: number | readonly [number, number, number], x = 0, y = 0, z = 0): THREE.Object3D => {
      const o = this.model(name);
      if (typeof scale === 'number') o.scale.setScalar(scale);
      else o.scale.set(...scale);
      o.position.set(x, y, z);
      holder.add(o);
      return o;
    };
    switch (e.look) {
      case 'islet':
        // The lantern, the toadstools or the hive look at the player.
        add(`islet_m${1 + (e.id % 3)}`, e.radius * 1.14, 0, e.radius * 0.1).rotation.y = (e.phase - Math.PI) * 0.22;
        return holder;
      case 'waterfall': {
        const top = f.height + 6;
        holder.add(waterColumn(e.radius, top, -f.height - 17));
        add('isle_bit', (e.radius + 1.5) / 3.4, 0, top + 0.7, -e.radius - 0.7).rotation.y = e.phase;
        return holder;
      }
      case 'chain': {
        // Chains hang from isles that the Countess has tied down.
        const top = f.height + 9;
        const long = top - Math.max(e.low, -f.height - 8);
        add('chain', [(e.radius * 1.12) / 1.2, long / 12, (e.radius * 1.12) / 1.2], 0, top, 0);
        add('isle_bit', 1.05, 0, top + 4.4, 0).rotation.y = e.phase;
        return holder;
      }
      case 'bridge': {
        const wide = f.width + 6;
        add('ropebridge', [(wide / 9.2) * 1.02, 0.54, 0.9], 0, 0.36, 0);
        for (const side of [-1, 1]) add('isle_lone', 1, side * (wide + 5), -1.9, 0).rotation.y = e.phase + side;
        return holder;
      }
      case 'rope': {
        const wide = f.width + 3;
        add('bunting', [wide / 12, 1, 1], 0, 0.1, 0);
        for (const side of [-1, 1]) add('isle_bit', 1.1, side * (wide + 2.6), -1.6, 0).rotation.y = e.phase + side;
        return holder;
      }
      case 'stone': {
        add(e.id % 2 ? 'rock_c' : 'rock_d', e.radius * 1.14).traverse((node) => {
          if (node instanceof THREE.Mesh) node.geometry = this.boulder(node.geometry as THREE.BufferGeometry);
        });
        holder.rotation.set(e.phase, e.phase * 2, 0);
        const turning = new THREE.Group();
        turning.add(holder);
        turning.onBeforeRender = () => undefined;
        this.turning.push({ node: holder, x: 0.5 + (e.id % 3) * 0.25, y: 0.4 });
        return turning;
      }
      default:
        return null;
    }
  }
  private readonly turning: { node: THREE.Object3D; x: number; y: number }[] = [];

  /** A rock made rounder, about the size of a ball of radius 1: what tumbles hits with every side. */
  private boulder(rock: THREE.BufferGeometry): THREE.BufferGeometry {
    const known = this.boulders.get(rock);
    if (known) return known;
    const round = rock.clone();
    round.computeBoundingBox();
    const box = round.boundingBox as THREE.Box3;
    const middle = box.getCenter(new THREE.Vector3());
    const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    const at = round.attributes.position as THREE.BufferAttribute;
    const p = new THREE.Vector3();
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i).sub(middle).divide(half);
      const far = p.length();
      if (far > 0) p.multiplyScalar(THREE.MathUtils.lerp(1, 1 / far, 0.65));
      at.setXYZ(i, p.x, p.y, p.z);
    }
    round.computeVertexNormals();
    round.computeBoundingSphere();
    this.boulders.set(rock, round);
    return round;
  }
  private readonly boulders = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();

  // ---------------------------------------------------------------------------- moments

  override cue(name: string, flight: Flight): void {
    if (name === 'tilt') this.landslide.start(flight);
    if (name === 'cow') this.landslide.release(flight);
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const { gentle, post, path } = this.c;
    const t = G.uTime.value;
    const inside = this.barns.find((b) => s > b.from + 2 && s < b.to - 6);
    if (Math.abs(s - this.told) > 25) this.tellTime(s);
    const { mood } = this.hour;
    blendMood(inside ? { ...mood, ...BARN } : this.zone(s + 14) === 'squall' ? { ...mood, ...SQUALL } : mood, 1 - Math.exp(-dt * (inside ? 2.4 : 0.9)), post);
    this.flashes.update(dt);
    this.ocean.update(camera, this.level);
    this.clouds.update(dt, camera);
    // Out of the haze at the end of the way it rises, and rumbles.
    this.thunderhead.show = THREE.MathUtils.smoothstep(s, path.length - 1500, path.length - 700);
    const flash = this.thunderhead.update(dt, camera, gentle);
    if (flash > 0 && s > path.length - 800 && !flight.challenge) this.c.sound('thunder_a', { gain: 0.3 * flash, delay: 1.2, rate: 0.8 });    this.turnSails(t, s);
    for (let i = this.turning.length - 1; i >= 0; i--) {
      const stone = this.turning[i] as { node: THREE.Object3D; x: number; y: number };
      if (!stone.node.parent?.parent) this.turning.splice(i, 1);
      else {
        stone.node.rotation.x += dt * stone.x;
        stone.node.rotation.y += dt * stone.y;
      }
    }
    for (const barn of this.barns) {
      const near = s > barn.from - 460 && s < barn.to + 50;
      barn.group.visible = near;
      if (near && s > barn.from - 140) {
        barn.hens.update(t, dt);
        barn.cow.update(t, dt, camera.position);
      }
    }
    this.storks.update(t, s);
    this.landslide.update(dt, t, flight, camera);
  }

  // For the landslide.
  keepFree(p: THREE.Vector3, r: number): void {
    this.taken.push({ x: p.x, y: p.y, z: p.z, r });
  }

  get context(): SceneryContext {
    return this.c;
  }

  dressed(name: string): THREE.Object3D {
    return this.model(name);
  }

  sparkle(at: THREE.Vector3, count: number, colors: readonly string[], spread: number): void {
    this.sparks.burst({ position: at, count, colors, spread, size: 0.5, life: 1.2, gravity: 6, power: 0.8 }, G.uTime.value);
  }

  treeSpots(name: IsleName): readonly Anchor[] {
    return this.anchors(name, 'tree');
  }

  override dispose(): void {
    super.dispose();
    this.storks.dispose();
    for (const round of this.boulders.values()) round.dispose();
    for (const { mesh } of this.sails) mesh.dispose();
    this.landslide.dispose();
  }
}

interface Loose {
  /** Place on the meadow, and when it starts to slide. */
  x: number;
  z: number;
  wait: number;
  speed: number;
  turn: number;
  size: number;
}

/** A farm tips over beside the way, and all it carried comes down: apples, hay, churns, hens, and at last the cow. */
class Landslide {
  readonly group = new THREE.Group();
  private readonly isle = new THREE.Group();
  private readonly cow: Cow;
  private readonly hens: Hens;
  private readonly loose: { meshes: THREE.InstancedMesh[]; matrices: THREE.Matrix4[]; items: Loose[] }[] = [];
  private readonly s: number;
  private readonly side = 1;
  private t = -1;
  private cowAt = -1;
  private readonly frame = { rx: 1, rz: 0, tx: 0, tz: -1 };
  private readonly middle = new THREE.Vector3();

  constructor(private readonly home: IslesScenery) {
    const { path, level, assets, shadow } = home.context;
    const i = level.sections.findIndex((section) => section.cues?.some((c) => c.cue === 'tilt'));
    this.s = i < 0 ? -1 : (path.starts[i] as number) + 236;
    this.cow = new Cow(assets, 1.7);
    this.hens = new Hens(assets, Array.from({ length: 4 }, (_, k) => ({ p: new THREE.Vector3(), turn: k })), true);
    this.cow.root.visible = this.hens.group.visible = this.isle.visible = false;
    this.group.add(this.isle, this.cow.root, this.hens.group);
    if (i < 0) return;
    const rng = new Random('landslide');
    const farm = home.dressed('isle_farm');
    this.isle.add(farm);
    home.treeSpots('isle_farm').forEach((spot, k) => {
      const tree = home.dressed(['linden_a', 'birch_a', 'linden_a'][k % 3] as string);
      tree.position.copy(spot.position);
      tree.rotation.set(0, spot.turn, 0.1);
      tree.scale.setScalar(spot.size * 0.95);
      this.isle.add(tree);
    });
    const f = path.frame(this.s);
    Object.assign(this.frame, { rx: f.rx, rz: f.rz, tx: f.tx, tz: f.tz });
    path.point(this.s, this.side * 36, -9, this.middle);
    home.keepFree(this.middle, 26);
    this.isle.position.copy(this.middle);
    this.isle.scale.setScalar(1.3);
    this.isle.visible = true;
    shadow.add(farm);
    for (const [model, count, size] of [['apple', 90, 0.85], ['haybale', 7, 1.15], ['churn', 6, 1.05], ['rock_b', 16, 1.2], ['isle_bit', 5, 0.7]] as const) {
      const parts = assets.parts(model);
      const items = Array.from({ length: count }, (): Loose => {
        const a = rng.range(0, 6.3);
        const r = Math.sqrt(rng.next()) * 17;
        return { x: Math.cos(a) * r, z: Math.sin(a) * r * 0.84, wait: rng.range(0, 3.4), speed: rng.range(0.75, 1.3), turn: rng.range(-3, 3), size: size * rng.range(0.7, 1.25) };
      });
      const meshes = parts.map((part) => {
        const mesh = new THREE.InstancedMesh(part.geometry, surface(materialName(part.material)), count);
        mesh.frustumCulled = false;
        mesh.visible = false;
        this.group.add(mesh);
        return mesh;
      });
      this.loose.push({ meshes, matrices: parts.map((p) => p.matrix), items });
    }
  }

  start(flight: Flight): void {
    if (this.s < 0 || Math.abs(flight.s - this.s) > 400) return;
    this.t = 0;
    this.home.context.sound('thunder_a', { gain: 0.5, rate: 0.6, pan: 0.5 });
    for (const { meshes } of this.loose) for (const mesh of meshes) mesh.visible = true;
  }

  /** The cow comes last. She is in no hurry. */
  release(flight: Flight): void {
    if (this.s < 0) return;
    this.cowAt = 0;
    this.cow.root.visible = true;
    this.home.context.sound('moo', { gain: 0.9 });
    void flight;
  }

  update(dt: number, t: number, flight: Flight, camera: THREE.Camera): void {
    if (this.s < 0) return;
    const near = Math.abs(flight.s - this.s) < 520;
    this.group.visible = near || this.cowAt >= 0;
    if (!this.group.visible) return;
    if (this.t < 0) {
      // It sways a little, as if it already knew.
      this.isle.rotation.set(0, 0.6, Math.sin(t * 0.7) * 0.025, 'ZYX');
      this.orient(Math.sin(t * 0.7) * 0.025);
    } else {
      this.t += dt;
      const q = this.t;
      const tip = 0.05 * Math.sin(q * 5) * Math.exp(-q * 0.9) + 1.35 * THREE.MathUtils.smootherstep(q, 1.1, 8.5);
      this.orient(tip);
      this.isle.position.y = this.middle.y - 5 * THREE.MathUtils.smoothstep(q, 4, 12) * (q - 4) * 0.35;
      this.slide(q, tip);
    }
    if (this.cowAt >= 0) {
      this.cowAt += dt;
      const k = this.cowAt / 8.2;
      if (k >= 1) {
        this.cowAt = -1;
        this.cow.root.visible = this.hens.group.visible = false;
        return;
      }
      // Across the picture, above the way, turning like a leaf.
      const { path } = this.home.context;
      const ahead = 33 + 26 * k * k;
      path.point(flight.s + ahead, 25 - 50 * k, 10.5 + 1.6 * Math.sin(k * 5) + 6 * k * k, this.cow.root.position);
      const f = path.frame(flight.s + ahead);
      const heading = Math.atan2(-f.tx, -f.tz);
      this.cow.root.rotation.set(0.35 * Math.sin(t * 0.5), heading - 0.9 + k * 1.6, -0.5 + k * 2.6, 'YXZ');
      this.cow.update(t, dt, camera.position);
      this.hens.group.visible = true;
      this.hens.birds.forEach((hen, i) => {
        const a = i * 1.9 + t * 0.7;
        path.point(flight.s + ahead - 2 + i * 3, 25 - 50 * k + 7 + Math.cos(a) * 5 + i * 2.2, 9.5 + Math.sin(a * 1.3) * 2.4 + 6 * k * k, hen.root.position);
        hen.root.rotation.set(0, heading + a, Math.sin(t * 6 + i) * 0.3);
      });
      this.hens.update(t, dt);
    }
  }

  /** Turns the isle around the direction of flight: the edge towards the way sinks. */
  private orient(tip: number): void {
    quaternion.setFromAxisAngle(v.set(-this.frame.tx, 0, -this.frame.tz), tip * this.side);
    this.isle.quaternion.copy(quaternion).multiply(spin.setFromAxisAngle(UP, 0.7));
  }

  private slide(q: number, tip: number): void {
    const { rx, rz, tx, tz } = this.frame;
    const slope = Math.sin(tip);
    for (const { meshes, matrices, items } of this.loose) {
      items.forEach((item, i) => {
        const go = Math.max(0, q - 1.8 - item.wait);
        // First down the meadow, then through the air, slower than in real life.
        const far = go * go * 2.1 * item.speed;
        const edge = 19 + item.x * this.side;
        const on = Math.min(far, edge);
        const off = Math.max(0, far - edge);
        const x = item.x * this.side - on;
        const drop = off * 0.75;
        const across = x * Math.cos(tip) - off * 0.42;
        const height = x * slope + 1.1 - drop;
        // Never through the way of the hero: it all goes by below him.
        helper.position.set(this.middle.x + rx * across + tx * item.z, this.isle.position.y + height, this.middle.z + rz * across + tz * item.z);
        helper.rotation.set(go * item.turn, go * item.turn * 0.6, on > 0 && off === 0 ? -on * 0.6 : go * item.turn);
        helper.scale.setScalar(item.size * (off > 70 ? 0.001 : 1));
        helper.updateMatrix();
        meshes.forEach((mesh, k) => mesh.setMatrixAt(i, matrix.multiplyMatrices(helper.matrix, matrices[k] as THREE.Matrix4)));
      });
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const { meshes } of this.loose) for (const mesh of meshes) mesh.dispose();
  }
}
const quaternion = new THREE.Quaternion();
const spin = new THREE.Quaternion();
