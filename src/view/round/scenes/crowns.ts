import * as THREE from 'three';

import { fbm } from '../../../core/noise';
import type { Round } from '../../../round/round';
import { FOREST } from '../country';
import type { Season } from '../pieces';
import { FAR, type RoundContext, RoundScenery } from '../scenery';
import { BUILT } from './crowns-built';
import { type Hanging, hangings } from './crowns-lights';
import { MOODS } from './crowns-moods';
import { NATURE, sideOf, TRUNKS } from './crowns-nature';
import { type Anchor, FAR_TUFT, type Pine, pineModels, type Stem, stemModels, TUFTS } from './crowns-pines';
import { CloudSea, type SeaLook } from './crowns-sea';
import { GRIPS, HIDEOUTS, PERILS, storeDoor } from './crowns-things';

/** Round 3: the crowns of the giant pines, above a sea of clouds, from the last sun into the night. */

export const PINES: Season = { moss: '#7a7a34', leaves: ['#a89a3c', '#8f8a34', '#b8a444', '#7a7c34'], dry: false, bark: '#a5764e', wood: '#c49a6c', rock: '#8f8078' };

/** So far above the country the clouds lie. */
const CLOUDS = 10;

const SEAS: { all: SeaLook } & Readonly<Record<string, SeaLook>> = {
  all: { lit: '#f29a7e', shade: '#7c5aa8', edge: '#ff9a40' },
  ropes: { lit: '#ee7c6c', shade: '#65489a', edge: '#ff7a38' },
  trip: { lit: '#ee7c6c', shade: '#65489a', edge: '#ff7a38' },
  owls: { lit: '#b070a4', shade: '#46387e', edge: '#e0607a' },
  professor: { lit: '#b070a4', shade: '#46387e', edge: '#e0607a' },
  night: { lit: '#8ea2e0', shade: '#2a3474', edge: '#5a74c8' },
};
/** What grows out of a trunk beside the way, or hangs on it. */
const BRANCHES = new Set(['bough', 'spring', 'bignest', 'landing', 'birdhouse']);
const DARK = new Set(['tube', 'inspection', 'marten', 'snapped', 'gorge', 'grandmother', 'home']);

export class CrownsScenery extends RoundScenery {
  private readonly sea: CloudSea;
  private readonly pines: readonly Pine[];
  private readonly stems: readonly Stem[];
  private readonly hung: { lights: Hanging[]; houses: Hanging[]; cones: string };

  constructor(c: RoundContext) {
    super(c, {
      country: { ...FOREST, ground: ['ground', 'moss', 'rock'], way: '#4a4434', beside: '#3e4630', path: 0 },
      season: PINES,
      hills: (s, out, side) => (fbm(s * 0.012, side * 9, out * 0.014, 3) - 0.35) * 8 * Math.min(1, out / 30),
      pieces: { ...NATURE, ...BUILT },
      dangers: PERILS,
      covers: HIDEOUTS,
      switches: GRIPS,
      door: storeDoor,
      moods: MOODS,
      weather: [['pollen', 1.3]],
      detail: 55,
    });
    const { land, assets } = c;
    this.sea = new CloudSea(land, CLOUDS, SEAS.all);
    this.group.add(this.sea.group);
    const register = (name: string, object: THREE.Object3D): void => assets.register(name, object);
    this.pines = pineModels(register, this.random);
    this.stems = stemModels(register);
    this.hung = hangings(register, this.random);
    this.forest();
    this.trunks();
    this.finish();
  }

  /** Giant pines on both sides, smaller ones between them, and spruces that look out of the clouds. */
  private forest(): void {
    const { random, c } = this;
    const { land } = c;
    const end = land.path.length;
    const wide = (s: number): number => land.width(Math.min(end, Math.max(0, s)));
    for (const side of [-1, 1]) {
      for (let s = -50; s < end + 60; s += random.range(46, 90)) this.pine(s, side * (wide(s) + random.range(15, 26)), random.range(0.82, 1.1));
      for (let s = -60; s < end + 200; s += random.range(16, 34)) this.pine(s, side * (wide(s) + 34 + 120 * random.next() ** 1.2), random.range(0.7, 1.12));
      for (let s = -40; s < end + 240; s += random.range(3, 7)) {
        const x = side * (wide(s) + 7 + 150 * random.next() ** 1.4);
        const deep = Math.abs(x) > 95;
        this.put(deep ? 'spruce_far' : Math.abs(x) < 34 ? 'spruce_a' : 'spruce_lod', s, x, random.range(0.75, 1.15), { far: deep ? 'spruce_far' : 'spruce_lod', color: random.pick(['#6a6a5c', '#5a5e58', '#7a6a5a']) });
      }
    }
  }

  /** One pine: its bark, and every tuft of needles on it. */
  private pine(s: number, x: number, size: number): void {
    const { random } = this;
    const pine = random.pick(this.pines);
    const p = this.at(s, x, -2, new THREE.Vector3());
    const turn = random.range(0, 6.28);
    const whole = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(UP, turn), new THREE.Vector3(size, size, size));
    this.grow(pine, s, whole);
  }

  private grow(pine: { name: string; far: string; anchors: readonly Anchor[] }, s: number, whole: THREE.Matrix4): void {
    const { random } = this;
    this.trees.add(pine.name, s, whole, { far: pine.far, variant: 'still' });
    const tone = new THREE.Color(random.pick(['#ffffff', '#e8e0c8', '#d8e8d0', '#fff0d0']));
    const q = new THREE.Quaternion();
    const m = new THREE.Matrix4();
    for (const { at, way, size } of pine.anchors) {
      // Its own turn around the twig, so that no tuft is like the next one.
      q.setFromUnitVectors(AHEAD, way).multiply(spin.setFromAxisAngle(AHEAD, random.range(-0.5, 0.5)));
      m.compose(at, q, new THREE.Vector3(size, size, size)).premultiply(whole);
      this.trees.add(random.pick(TUFTS), s, m, { far: FAR_TUFT, color: tone });
    }
  }

  /** Every branch on which she lands comes from a trunk beside the way. High above, its boughs reach over the way, and lanterns hang there. */
  private trunks(): void {
    const { c } = this;
    const placed: { s: number; side: number }[] = [];
    for (const { solid } of this.pieces.all) {
      if (!BRANCHES.has(solid.look)) continue;
      const side = sideOf(solid);
      if (placed.some((each) => each.side === side && Math.abs(each.s - solid.s) < 7)) continue;
      placed.push({ s: solid.s, side });
      this.stem(solid.s, side * TRUNKS, solid.top, c.def.stretches[c.land.stretch(solid.s)]?.zone !== 'winds');
    }
  }

  /** One of those trunks. `y`: real height at which its branch is. */
  private stem(s: number, x: number, y: number, hung = true): void {
    const { random } = this;
    const stem = random.pick(this.stems);
    const whole = new THREE.Matrix4().makeRotationY(this.towards(s, x < 0 ? Math.PI : 0)).setPosition(this.point(s, x, y));
    this.grow(stem, s, whole);
    if (!hung) return;
    for (const arm of stem.arms) {
      if (random.next() < 0.25) continue;
      const p = arm.clone().applyMatrix4(whole);
      const what = random.next() < 0.6 ? random.pick(this.hung.lights) : random.pick(this.hung.houses);
      this.trees.add(what.name, s, new THREE.Matrix4().makeRotationY(this.towards(s, random.range(-0.4, 0.4))).setPosition(p));
      this.lamp(p.setY(p.y - what.light), '#ffb04a', 9 * what.glow, 0.8 * what.glow, 0.4, 1.7 * what.glow);
    }
  }

  override update(dt: number, round: Round, camera: THREE.PerspectiveCamera): void {
    super.update(dt, round, camera);
    const { s } = round.body;
    const zone = round.def.stretches[round.land.stretch(Math.min(round.land.path.length - 1, s))]?.zone ?? 'all';
    if (round.way === 0) this.sea.look((DARK.has(zone) ? SEAS.night : SEAS[zone]) ?? SEAS.all, 1 - Math.exp(-dt * 0.9));
    this.sea.update(s, FAR);
  }

  override relight(s: number): void {
    super.relight(s);
    const { def, land } = this.c;
    const zone = def.stretches[land.stretch(s)]?.zone ?? 'all';
    this.sea.look((DARK.has(zone) ? SEAS.night : SEAS[zone]) ?? SEAS.all, 1);
  }

  override dispose(): void {
    super.dispose();
    this.sea.dispose();
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const AHEAD = new THREE.Vector3(0, 0, 1);
const spin = new THREE.Quaternion();
