import * as THREE from 'three';

import { fbm, smooth } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity } from '../../game/types';
import { mistField } from '../air';
import type { Glow } from '../effects';
import { G } from '../globals';
import { Mesher, type Tone, tones } from '../mesher';
import type { Mood, SceneryContext } from '../scenery';
import { NO_MIRROR, transform } from '../scatter';
import { materialName, surface } from '../surface';
import { bright, dinghy, footbridge, huts, lotus, mast, PondKit } from './pond-kit';
import { Catfish, flutter, Waterside } from './waterside';

/** Flight 5: Kuňkal Pond. Low flight over dark water with the moon in it. */

const mood = (over: Partial<Mood> = {}): Mood => ({
  ambientTop: '#34559e', ambientBottom: '#132446', moon: '#b4cbff', moonPower: 1.25, hazeLow: '#1f4a86', hazeHigh: '#0c1a48', hazeMoon: '#5f86c4', haze: 0.0034, mist: 0.011, mistHeight: 0, mistFall: 0.11, exposure: 1.1, ...over,
});
const MOODS: Record<string, Mood> = {
  open: mood(),
  frogs: mood({ ambientTop: '#2f6a96', ambientBottom: '#123038', hazeLow: '#1c5a80', hazeHigh: '#0c2248', hazeMoon: '#58a0b8', exposure: 1.13 }),
  lilies: mood({ ambientTop: '#3f5aa8', ambientBottom: '#2a2450', moon: '#c0ccff', hazeLow: '#2c4a90', hazeHigh: '#14184c', hazeMoon: '#7a88d0', exposure: 1.13 }),
  willow: mood({ ambientTop: '#2f6a86', ambientBottom: '#12302e', moon: '#a8d8f0', moonPower: 1.0, hazeLow: '#1c5a68', hazeHigh: '#0c2a40', hazeMoon: '#4f94a4', haze: 0.0062, mist: 0.016, mistFall: 0.1, exposure: 1.18 }),
  dark: mood({ ambientTop: '#2c4488', ambientBottom: '#0f1a3e', moon: '#a4b8ff', moonPower: 1.1, hazeLow: '#1c3a78', hazeHigh: '#0a1238', hazeMoon: '#5470b8', haze: 0.0046, mist: 0.02, mistFall: 0.09, exposure: 1.12 }),
  piers: mood({ ambientTop: '#3f5290', ambientBottom: '#3a2a34', hazeLow: '#2c4678', hazeHigh: '#121a44', hazeMoon: '#6a80b8', haze: 0.0044, exposure: 1.16 }),
  silver: mood({ ambientTop: '#4062b0', moonPower: 1.5, hazeLow: '#28589c', hazeMoon: '#7fa4e0', haze: 0.0026, mist: 0.007, exposure: 1.12 }),
  choir: mood({ ambientTop: '#3a7a88', ambientBottom: '#2a3a30', moon: '#c4e8e0', moonPower: 1.3, hazeLow: '#236a72', hazeHigh: '#0d2a40', hazeMoon: '#74b8a8', haze: 0.0036, exposure: 1.17 }),
  inlet: mood({ ambientTop: '#4a7068', ambientBottom: '#24382a', moon: '#d8e8c0', moonPower: 1.05, hazeLow: '#4a7a5a', hazeHigh: '#142c3a', hazeMoon: '#90b080', haze: 0.006, mist: 0.018, exposure: 1.15 }),
};

const ZONES = {
  shore: { width: 22, mood: 'open', air: true },
  open: { width: 120, mood: 'open' },
  frogs: { width: 34, mood: 'frogs' },
  lilies: { width: 95, mood: 'lilies' },
  willow: { width: 27, mood: 'willow' },
  bubbles: { width: 110, mood: 'dark' },
  piers: { width: 40, mood: 'piers' },
  moonway: { width: 150, mood: 'silver' },
  choir: { width: 58, mood: 'choir' },
  inlet: { width: 21, mood: 'inlet' },
} as const;

/** The tune of the frogs: steps in half tones for each eighth, null = rest. An old song about a dog who jumps over oats. */
const TUNE: readonly (number | null)[] = [7, 7, 4, null, 7, 7, 4, null, 7, 7, 9, 7, 5, null, null, null, 5, 5, 2, null, 5, 5, 2, null, 5, 5, 7, 5, 4, null, null, null];
const EIGHTH = 0.239;

interface Frog {
  s: number;
  root: THREE.Object3D;
  base: THREE.Vector3;
  phase: number;
  jump: number;
}

/** Frogs in rows on both sides who sing: all of them are drawn together. */
class Choir {
  readonly group = new THREE.Group();
  private readonly parts: { mesh: THREE.InstancedMesh; local: THREE.Matrix4; throat: boolean }[] = [];
  private readonly pivot = new THREE.Vector3();

  constructor(
    context: SceneryContext,
    private readonly seats: readonly { s: number; place: THREE.Vector3; turn: number; size: number; row: number }[],
  ) {
    const source = context.assets.get('frog');
    source.updateMatrixWorld(true);
    const inverse = source.matrixWorld.clone().invert();
    const sack = source.getObjectByName('frog_throat');
    if (sack) this.pivot.copy(sack.position);
    source.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      let throat = false;
      for (let up: THREE.Object3D | null = node; up && up !== source; up = up.parent) if (up === sack) throat = true;
      const mesh = new THREE.InstancedMesh(node.geometry as THREE.BufferGeometry, surface(materialName(node.material as THREE.Material)), SEATS);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.parts.push({ mesh, local: inverse.clone().multiply(node.matrixWorld), throat });
      this.group.add(mesh);
    });
  }

  /** `beat`: the number of the note they sing, with its fraction; `loud`: 0 to 1. */
  update(s: number, t: number, beat: number, loud: number): void {
    let n = 0;
    for (const seat of this.seats) {
      if (seat.s < s - 25) continue;
      if (seat.s > s + 190 || n >= SEATS) break;
      const wave = beat - Math.floor(beat);
      const note = TUNE[Math.floor(beat) % TUNE.length] ?? null;
      const sing = (note === null ? 0 : Math.exp(-wave * 2.6)) * loud * (0.7 + 0.3 * Math.sin(seat.s));
      const calm = Math.max(0, Math.sin(t * 1.7 + seat.s)) ** 6 * 0.5;
      const swell = Math.max(sing, calm);
      const hop = sing * (0.35 + 0.25 * (seat.row % 2));
      turned.setFromAxisAngle(UP, seat.turn + Math.sin(t * 2.2 + seat.s) * 0.12 * loud);
      whole.compose(spot.set(seat.place.x, seat.place.y + hop, seat.place.z), turned, size.set(1 + swell * 0.06, 1 - swell * 0.05 + hop * 0.12, 1).multiplyScalar(seat.size));
      puff.makeTranslation(this.pivot.x, this.pivot.y, this.pivot.z).multiply(grown.makeScale(1 + swell, 1 + swell, 1 + swell)).multiply(back.makeTranslation(-this.pivot.x, -this.pivot.y, -this.pivot.z));
      for (const { mesh, local, throat } of this.parts) {
        made.copy(whole);
        if (throat) made.multiply(puff);
        mesh.setMatrixAt(n, made.multiply(local));
      }
      n++;
    }
    for (const { mesh } of this.parts) {
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const { mesh } of this.parts) mesh.dispose();
  }
}
const SEATS = 56;
/** How large the catfish of the pond is, and how deep he lies in the water. */
const BACK = 2.1;
const DRAUGHT = -7;

export class PondScenery extends Waterside {
  private readonly kit: PondKit;
  private readonly frogs: Frog[] = [];
  private readonly flies: { root: THREE.Object3D; base: THREE.Vector3; phase: number }[] = [];
  private readonly choir: Choir | null;
  private readonly fish: Catfish;
  /** An island that is none: the old catfish sleeps, and grass has grown on his back. */
  private readonly island = { state: 'gone' as 'gone' | 'asleep' | 'awake' | 'diving', s: 0, x: 0, speed: 0, t: 0 };
  private guest: THREE.Object3D | null = null;
  private readonly leap = { t: -1, from: new THREE.Vector3(), to: new THREE.Vector3() };
  private song = -1;
  private sung = -1;

  constructor(context: SceneryContext) {
    super(context, { zones: ZONES, usual: ZONES.open, moods: MOODS, water: { deep: '#05202e', shallow: '#1d6a55', foam: '#d8f0ff', scale: 0.03, waves: 0.42, flow: 0.08 } });
    this.kit = new PondKit(context.assets);
    const rng = new Random('pond');
    this.plant(rng);
    this.float(rng);
    this.village(rng);
    this.lights(rng);
    this.choir = this.seats(rng);
    this.fish = new Catfish(context);
    this.group.add(this.fish.root);
    this.overgrow();
    this.finish();
    context.sky.mesh.visible = true;
    context.sky.look({ zenith: '#060b2a', middle: '#123064', horizon: '#2f6a9c', milky: '#7fb0ff', auroraA: '#35ffb8', auroraB: '#4d8dff', aurora: 0.28, stars: 1, clouds: 0.5, moonSize: 0.12 });
    this.moonAt(this.zoneStart('open') + 200, 7, 15);
    this.begin();
  }

  // ------------------------------------------------------------------------------- the banks

  private plant(rng: Random): void {
    const { path, quality } = this.c;
    const tone = new THREE.Color();
    const end = path.length + 260;
    const within = (s: number): string => this.zone(Math.min(Math.max(s, 0), path.length - 1));
    // Heroes along the banks: willows, oaks, birches.
    for (let s = -20; s < end; s += 9) {
      const zone = within(s);
      const w = this.halfWidth(s);
      for (const side of [-1, 1]) {
        if (!rng.chance((zone === 'willow' ? 0.95 : zone === 'piers' ? 0.35 : 0.5) * Math.min(1.1, quality.density + 0.2))) continue;
        const x = side * (w + rng.range(zone === 'willow' ? -3 : 4, zone === 'willow' ? 9 : 34));
        const kind = zone === 'willow' ? (rng.chance(0.86) ? 'willow' : 'birch') : zone === 'piers' ? rng.pick(['willow', 'oak']) : rng.pick(Math.floor((s + 80) / 180) % 2 === 0 ? ['oak', 'oak', 'willow'] : ['oak', 'birch', 'spruce']);
        // Few kinds in every stretch, and one variety of each: fewer things to draw.
        const odd = Math.floor((s + 80) / 180) % 2 === 0 ? 'a' : 'b';
        const model = { willow: `willow_${odd}`, oak: `oak_${odd}`, birch: 'birch_a', spruce: `spruce_${odd}` }[kind] as string;
        const p = this.spot(s + rng.range(-4, 4), x, 0.5);
        tone.setHSL(0.27 + rng.range(-0.04, 0.05), 0.12, 0.92);
        this.scatter.add(model, Math.max(0, s), transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.85, 1.2)), { far: `${kind}_lod`, color: tone.clone() });
      }
    }
    // The wood behind.
    const wood = Math.round((end / 9) * 5 * quality.density);
    for (let i = 0; i < wood; i++) {
      const s = rng.range(-20, end);
      const w = this.halfWidth(s);
      const x = (rng.chance(0.5) ? 1 : -1) * (w + 26 + rng.next() ** 1.4 * 210);
      if (Math.abs(x) > 400) continue;
      const p = this.spot(s, x, 0.7);
      const far = Math.abs(x) - w > 90;
      const spruce = rng.chance(0.6);
      const model = far ? (spruce ? 'spruce_far' : 'round_far') : spruce ? 'spruce_lod' : rng.pick(['oak_lod', 'birch_lod', 'linden_lod']);
      this.scatter.add(model, Math.max(0, s), transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.8, 1.4)));
    }
    // Undergrowth near the water.
    const low = Math.round((end / 9) * 11 * quality.density);
    for (let i = 0; i < low; i++) {
      const s = rng.range(0, end);
      const x = (rng.chance(0.5) ? 1 : -1) * (this.halfWidth(s) + rng.range(-3, 26));
      if (Math.abs(x) > 75) continue;
      const p = this.spot(s, x, 0.1);
      if (p.y < this.level(s) + 0.15) continue;
      this.scatter.add(rng.pick(['grass_a', 'grass_b', 'grass_b', 'fern_a', 'bush_a', 'bush_b']), s, transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.9, 1.7)));
    }
    // Reeds stand in shallow water, and close together where the maze of reeds begins.
    const reeds = Math.round((end / 9) * 8 * quality.density);
    for (let i = 0; i < reeds; i++) {
      const s = rng.range(0, end);
      const w = this.halfWidth(s);
      const x = (rng.chance(0.5) ? 1 : -1) * (w + rng.range(-13, 3));
      if (Math.abs(x) < 15 || Math.abs(x) > 130) continue;
      if (fbm(s * 0.03, x > 0 ? 2 : 7, 0, 2) < -0.2) continue;
      this.reed(rng, s, x);
    }
    for (const { from, to } of this.stretches('inlet', 200)) {
      const count = Math.round((to - from) * 0.9 * Math.max(0.5, quality.density));
      for (let i = 0; i < count; i++) {
        const s = from + (to - from) * Math.sqrt(rng.next());
        this.reed(rng, s, (rng.chance(0.5) ? 1 : -1) * rng.range(13.5, 26), 1.25);
      }
    }
    for (let i = 0; i < end / 26; i++) {
      const s = rng.range(0, end);
      const x = (rng.chance(0.5) ? 1 : -1) * (this.halfWidth(s) + rng.range(-7, 7));
      if (Math.abs(x) < 14) continue;
      const p = this.spot(s, x, 0.25);
      this.scatter.add(rng.pick(['stone_a', 'stone_b', 'stone_a', 'stump', 'log']), s, transform(p.x, Math.max(this.level(s) - 0.6, p.y), p.z, rng.range(0, 6.3), rng.range(0.7, 1.3)));
    }
  }

  private reed(rng: Random, s: number, x: number, tall = 1): void {
    const p = this.spot(s, x, 0);
    const level = this.level(s);
    if (p.y > level + 0.4 || p.y < level - 4) return;
    const model = rng.pick(['reeds_a', 'reeds_b', 'reeds_c']);
    const place = transform(p.x, Math.max(level - 1.4, p.y), p.z, rng.range(0, 6.3), tall * rng.range(0.9, 1.45));
    if (Math.abs(x) > 20 || this.inTheWay(model, s, place) < 0.3) this.scatter.add(model, s, place);
  }

  /** Where a zone begins and ends, for each time it comes; `more` beyond the end of the flight. */
  private stretches(zone: string, more = 0): { from: number; to: number }[] {
    const { level, path } = this.c;
    return level.sections.flatMap((section, i) => {
      if (section.zone !== zone) return [];
      const from = path.starts[i] as number;
      return [{ from, to: from + section.length + (i === level.sections.length - 1 ? more : 0) }];
    });
  }

  // ------------------------------------------------------------------------------- the water

  /** Lily pads, flowers, boats and frogs on the water. */
  private float(rng: Random): void {
    const { path, quality, assets } = this.c;
    const patches = Math.round((path.length / 46) * Math.max(0.6, quality.density));
    const tone = new THREE.Color();
    for (let i = 0; i < patches; i++) {
      const s = rng.range(20, path.length);
      const zone = this.zone(s);
      if (zone === 'bubbles' && rng.chance(0.7)) continue;
      const w = this.halfWidth(s);
      const centre = (rng.chance(0.5) ? 1 : -1) * rng.range(6, Math.min(w - 8, 48));
      const n = zone === 'lilies' || zone === 'frogs' ? rng.int(8, 16) : rng.int(3, 8);
      for (let k = 0; k < n; k++) {
        const at = s + rng.range(-9, 9);
        const x = centre + rng.range(-9, 9);
        if (this.spot(at, x).y > this.level(at) - 0.7) continue;
        const p = this.afloat(at, x, 0.05);
        tone.setHSL(0.3 + rng.range(-0.05, 0.04), 0.2, 0.86 + rng.range(-0.1, 0.1));
        this.lay(rng.pick(['lilypad_a', 'lilypad_a', 'lilypad_b', 'lilypad_c']), at, transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.8, 1.35)), tone);
        if (rng.chance(0.3)) {
          this.lay(rng.pick(['lotus_a', 'lotus_a', 'lotus_b']), at, transform(p.x + rng.range(-2, 2), p.y + 0.07, p.z + rng.range(-2, 2), rng.range(0, 6.3), rng.range(1, 1.6)));
          this.glows.push({ position: new THREE.Vector3(p.x, p.y + 0.85, p.z), size: 2.6, color: new THREE.Color('#ff9fd0').multiplyScalar(0.22) });
        }
        if (this.frogs.length < 16 && rng.chance(0.16) && Math.abs(x) < 34) this.sit(at, p, rng.range(-0.8, 0.8), rng.range(0.95, 1.35), rng);
      }
    }
    // The pads from which the frogs of the script leap, and those on which they land.
    for (const { s, spawn } of this.scripted('frog')) {
      if (spawn.kind !== 'ball' || !spawn.cross) continue;
      for (const x of [spawn.x, spawn.cross.x]) {
        const p = this.afloat(s, x, 0.06);
        tone.setHSL(0.27, 0.35, 1);
        this.scatter.add('lilypad_a', s, transform(p.x, p.y - 0.06, p.z, s + x, [1.7, 0.6, 1.7]), { color: tone.clone() });
        this.glows.push({ position: p.clone().setY(p.y + 0.9), size: 4.6, color: new THREE.Color('#a8ff8a').multiplyScalar(0.3) });
      }
    }
    const boat = dinghy(assets);
    for (const [zone, at, x, turn] of [['open', 120, -26, 0.5], ['open', 60, 34, -0.8], ['moonway', 210, -30, 0.3], ['moonway', 420, 36, -0.6], ['choir', 60, -30, 0.9]] as const) {
      for (const { from } of this.stretches(zone).slice(0, 2)) this.moor(boat, from + at, x, turn);
    }
    if (assets.has('pier')) {
      for (const { from } of this.stretches('shore')) this.pier(from + 210, 1);
      for (const { from, to } of this.stretches('piers')) for (let s = from + 90; s < to - 40; s += 150) this.pier(s, Math.round(s / 150) % 2 ? 1 : -1, 20);
    }
    for (let i = 0; i < 14; i++) {
      const s = rng.range(80, path.length - 100);
      const root = this.model('dragonfly');
      // On both sides of the way: they fly around their place, and nothing may cross in front of an answer.
      const side = rng.range(-1, 1);
      const base = this.at(s, side * 7 + Math.sign(side) * 17, rng.range(-2, 4));
      root.scale.setScalar(1.1);
      root.traverse((node) => node.layers.set(NO_MIRROR));
      root.userData.s = s;
      this.group.add(root);
      this.flies.push({ root, base, phase: rng.range(0, 6) });
    }
  }

  /** A frog. Only its body is mirrored in the water: nobody sees more of it in the waves. */
  private frog(): THREE.Object3D {
    const root = this.model('frog');
    const meshes: THREE.Mesh[] = [];
    root.traverse((node) => {
      if (node instanceof THREE.Mesh) meshes.push(node);
    });
    const size = (mesh: THREE.Mesh): number => (mesh.geometry as THREE.BufferGeometry).getAttribute('position').count;
    for (const mesh of meshes.sort((a, b) => size(b) - size(a)).slice(1)) mesh.layers.set(NO_MIRROR);
    return root;
  }

  private sit(s: number, at: THREE.Vector3, turn: number, scale: number, rng: Random): void {
    const root = this.frog();
    root.position.set(at.x, at.y + 0.2, at.z);
    root.rotation.y = -this.c.path.heading(s) + turn;
    root.scale.setScalar(scale);
    this.group.add(root);
    this.frogs.push({ s, root, base: root.position.clone(), phase: rng.range(0, 6), jump: -1 });
  }

  /** Puts something on the water, unless the hero would fly through it. */
  private lay(model: string, s: number, place: THREE.Matrix4, color?: THREE.Color): void {
    if (this.inTheWay(model, s, place) < 0.5) this.scatter.add(model, s, place, color ? { color: color.clone() } : {});
  }

  private moor(boat: string, s: number, x: number, turn: number): void {
    if (Math.abs(x) > this.halfWidth(s) - 3) return;
    const p = this.afloat(s, x);
    this.scatter.add(boat, s, transform(p.x, p.y, p.z, turn, 1.15));
    this.lamp(new THREE.Vector3(p.x - Math.sin(turn) * 4.4, p.y + 2.4, p.z - Math.cos(turn) * 4.4), '#ffc06a', 26, 1.2, 0.25, 5);
  }

  private pier(s: number, side: number, inward = 0): void {
    const x = side * (inward || this.halfWidth(s) - 2);
    const p = this.afloat(s, x, 0.4);
    this.scatter.add('pier', s, transform(p.x, p.y, p.z, -this.c.path.heading(s) - side * 1.57, 1.2));
    this.lamp(new THREE.Vector3(p.x, p.y + 4, p.z), '#ffc06a', 26, 1.1, 0.25, 5);
  }

  /** Where the fishermen live: houses on piles on both sides, lights on strings between them. */
  private village(rng: Random): void {
    const { assets } = this.c;
    const houses = huts(assets);
    const boat = dinghy(assets);
    const bulbs: { s: number; glow: Glow }[] = [];
    for (const { from, to } of this.stretches('piers')) {
      let k = 0;
      for (let s = from + 20; s < to - 10; s += rng.range(27, 38)) {
        const side = k % 2 ? 1 : -1;
        let x = side * rng.range(19, 27);
        const turn = -this.c.path.heading(s) - side * (Math.PI / 2) + rng.range(-0.35, 0.35);
        const house = houses[k % houses.length] as string;
        const size = rng.range(1.0, 1.25);
        const stand = (): THREE.Matrix4 => {
          const p = this.afloat(s, x);
          return transform(p.x, p.y, p.z, turn, size);
        };
        for (let tries = 0; tries < 5 && this.inTheWay(house, s, stand()) > 0.3; tries++) x += side * 2;
        this.scatter.add(house, s, stand());
        this.lamp(this.afloat(s, x - side * 4.5, 4.6), '#ffb25a', 30, 1.3, 0.12, 6);
        if (rng.chance(0.6)) this.moor(boat, s + 11, x - side * 3, rng.range(-1, 1) + (side > 0 ? 0 : 3));
        // A string of little lights to the house on the other side.
        if (k % 3 === 0) {
          const a = this.afloat(s, x - side * 3, 8.6);
          const b = this.afloat(s + 20, -side * 21, 9.2);
          for (let i = 0; i <= 26; i++) {
            const t = i / 26;
            const q = a.clone().lerp(b, t);
            q.y += 3.6 - Math.sin(t * Math.PI) * 2.6;
            bulbs.push({ s, glow: { position: q, size: 0.95, color: new THREE.Color(['#ffd27a', '#ff9a6a', '#8fe8c8'][i % 3]) } });
          }
        }
        k++;
      }
    }
    this.sparkle(bulbs, 0.75);
  }

  /** Rows of big leaves on both sides, with a frog on each. */
  private seats(rng: Random): Choir | null {
    const { assets, path, quality } = this.c;
    if (!assets.has('frog')) return null;
    const list: ConstructorParameters<typeof Choir>[1][number][] = [];
    const tone = new THREE.Color();
    const gap = 9.5 / Math.min(1, Math.max(0.5, quality.density));
    for (const { from, to } of this.stretches('choir')) {
      for (let s = from + 14; s < to - 6; s += gap) {
        for (const side of [-1, 1]) {
          for (const row of [0, 1, 2]) {
            const at = s + row * 3.1 + rng.range(-1, 1);
            const x = side * (16.5 + row * 5.6 + rng.range(-0.8, 0.8));
            const p = this.afloat(at, x, 0.06 + row * 0.05);
            tone.setHSL(0.29 + rng.range(-0.03, 0.03), 0.3, 0.95);
            this.scatter.add(row === 1 ? 'lilypad_b' : 'lilypad_a', at, transform(p.x, p.y, p.z, rng.range(0, 6.3), 1.35 + row * 0.12), { color: tone.clone() });
            list.push({ s: at, place: p.setY(p.y + 0.1), turn: -path.heading(at) - side * 1.05, size: 1.1 + row * 0.22 + rng.range(-0.08, 0.12), row });
          }
        }
        this.glows.push({ position: this.afloat(s, -17, 1.6), size: 6, color: new THREE.Color('#b8ff7a').multiplyScalar(0.2) }, { position: this.afloat(s, 17, 1.6), size: 6, color: new THREE.Color('#b8ff7a').multiplyScalar(0.2) });
      }
    }
    if (list.length === 0) return null;
    list.sort((a, b) => a.s - b.s);
    const choir = new Choir(this.c, list);
    this.group.add(choir.group);
    return choir;
  }

  private lights(rng: Random): void {
    const { path } = this.c;
    const end = path.length + 200;
    const count = Math.round(path.length * 0.22);
    const flies: { s: number; glow: Glow }[] = [];
    for (let i = 0; i < count; i++) {
      const s = rng.range(0, end);
      const x = (rng.chance(0.5) ? 1 : -1) * rng.range(7, Math.min(90, this.halfWidth(s) + 40));
      const p = this.spot(s, x);
      const y = Math.max(this.level(s), p.y) + rng.range(1.5, 11);
      flies.push({ s, glow: { position: p.setY(y), size: rng.range(0.55, 1.1), color: new THREE.Color(rng.chance(0.8) ? '#d8ff6a' : '#ffd86a'), roam: 2.4, blink: 0.95 } });
    }
    this.sparkle(flies, 1);
    const mist = Array.from({ length: Math.round(path.length / 26) }, () => {
      const s = rng.range(0, end);
      const x = rng.range(-1, 1) * Math.min(110, this.halfWidth(s) + 12);
      return { position: this.afloat(s, x, rng.range(1, 4)), size: rng.range(14, 34) };
    });
    this.group.add(mistField(mist, '#86b4dc', 0.24));
    // A few lights on the banks give the eye something to hold on to.
    for (let s = 60; s < path.length; s += 110) {
      const x = (Math.round(s / 110) % 2 ? 1 : -1) * (this.halfWidth(s) + 3);
      if (Math.abs(x) > 62) continue;
      const p = this.spot(s, x, 0);
      if (this.c.assets.has('mushroom_b')) this.scatter.add('mushroom_b', s, transform(p.x, p.y, p.z, s, 0.8), { color: new THREE.Color('#8fffd8') });
      this.lamp(p.clone().setY(p.y + 2), '#7dffc8', 22, 0.8, 0.1, 6);
    }
  }

  // ------------------------------------------------------------------------------- obstacles

  /**
   * A log for places close to the camera: without the patches of moss, whose edges are hard, and with
   * mushrooms that glow only faintly, because they would be white spots.
   */
  private deadwood(): THREE.Object3D {
    const o = this.kit.prop('log', 1);
    o.traverse((n) => {
      if (!(n instanceof THREE.Mesh)) return;
      const { name } = n.material as THREE.ShaderMaterial;
      if (name === 'bark') n.geometry = withoutMoss(n.geometry as THREE.BufferGeometry);
      if (name !== 'glow' && name !== 'cap') return;
      const soft = surface(name, 'faint');
      (soft.uniforms.uTint as THREE.IUniform<THREE.Color>).value.set(name === 'glow' ? '#4a6a58' : '#8a9a86');
      n.material = soft;
    });
    return o;
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    const f = this.c.path.frame(e.s, this.frame);
    const { width } = f;
    const holder = new THREE.Group();
    const water = this.surfaceAt(e.s);
    switch (e.look) {
      case 'log': {
        const o = this.deadwood();
        o.scale.set((width * 2 + 10) / 16, e.radius / 0.9, e.radius / 0.9);
        // Turned so that the moss faces the player and the broken branch does not bar the way above.
        o.rotation.x = Math.PI / 2;
        o.position.z = (-1.1 * e.radius) / 0.9;
        holder.add(o);
        return holder;
      }
      case 'bridge':
        holder.add(footbridge(this.kit, e.radius, Math.round(width), water - e.baseY));
        return holder;
      case 'mast':
        holder.add(mast(this.kit, e.radius, e.high, water));
        return holder;
      case 'lotus':
        holder.add(lotus(this.kit, e.radius, e.high, water));
        return holder;
      case 'frog': {
        const o = this.frog();
        o.scale.setScalar(e.radius * 1.03);
        o.position.y = -e.radius;
        holder.add(o);
        this.leaper(e, o, 1.2);
        return holder;
      }
      case 'dragonfly':
        holder.add(this.darter(e));
        return holder;
      case 'stone': {
        const o = this.model('stone_b');
        const tall = e.high - water + 0.8;
        o.scale.set(e.radius / 1.6, tall / 1.7, e.radius / 1.6);
        o.position.y = water - 0.8;
        o.rotation.y = e.phase;
        holder.add(o);
        return holder;
      }
      default:
        break;
    }
    // A trunk: it drifts along the way, or it stands in the water, dead.
    const o = this.kit.prop('trunk', e.radius);
    if (e.kind !== 'ball') {
      const low = water - 2;
      o.scale.z = (e.high - low) / 6;
      o.position.y = (e.high + low) / 2;
      o.rotation.set(-Math.PI / 2, 0, e.phase);
    }
    holder.add(o);
    return holder;
  }

  // ------------------------------------------------------------------------------- moments

  override cue(name: string): void {
    if (name === 'back' && this.island.state === 'asleep') Object.assign(this.island, { state: 'awake', t: 0, speed: 0 });
    if (name === 'choir') this.song = 0;
  }

  override event(event: Parameters<Waterside['event']>[0], flight: Flight): void {
    // Who flies past makes them jump.
    if (event.type === 'echo' || event.type === 'formation') {
      for (const frog of this.frogs) {
        const ahead = frog.s - flight.s;
        if (ahead > 0 && ahead < 120 && frog.jump === -1) frog.jump = -ahead * 0.01;
      }
    }
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const t = G.uTime.value;
    for (const frog of this.frogs) this.croak(frog, s, t, dt);
    for (const fly of this.flies) {
      const near = Math.abs((fly.root.userData.s as number) - s) < 125;
      fly.root.visible = near;
      if (!near) continue;
      const q = t * 0.9 + fly.phase;
      fly.root.position.set(fly.base.x + Math.sin(q) * 5 + Math.sin(q * 3.1) * 1.2, fly.base.y + Math.sin(q * 1.7) * 1.3, fly.base.z + Math.cos(q * 0.8) * 5);
      fly.root.rotation.y = q + Math.PI / 2;
      flutter(fly.root, t, fly.phase);
    }
    this.sing(dt, s, t);
    this.wander(dt, flight, t);
  }

  private croak(frog: Frog, s: number, t: number, dt: number): void {
    const { root, phase } = frog;
    root.visible = frog.s > s - 20 && frog.s < s + 145;
    if (!root.visible) return;
    const swell = Math.max(0, Math.sin(t * 1.7 + phase)) ** 6;
    root.getObjectByName('frog_throat')?.scale.setScalar(1 + swell * 0.55);
    const blink = (t * 0.27 + phase) % 1;
    const lids = root.getObjectByName('frog_lids');
    if (lids) lids.rotation.x = blink < 0.06 ? Math.sin((blink / 0.06) * Math.PI) * 2.6 : 0;
    root.position.y = frog.base.y + Math.sin(t * 1.3 + phase) * 0.05;
    if (frog.jump === -1 || frog.jump < -5) return;
    frog.jump += dt * 1.25;
    if (frog.jump > 0 && frog.jump < 1) {
      root.position.y += Math.sin(frog.jump * Math.PI) * 5.5;
      root.rotation.x = -Math.cos(frog.jump * Math.PI) * 0.55;
    } else if (frog.jump >= 1) {
      frog.jump = -1;
      root.rotation.x = 0;
      this.water.ripple(frog.base.x, frog.base.z, 1, t);
      this.c.sound('splash_s', { gain: 0.5, rate: 0.85 + Math.random() * 0.3 });
    }
  }

  private sing(dt: number, s: number, t: number): void {
    if (!this.choir) return;
    const loud = this.song < 0 ? 0 : smooth(0, 1.2, this.song);
    if (this.song >= 0) {
      this.song += dt;
      const beat = Math.floor(this.song / EIGHTH);
      if (beat !== this.sung) {
        this.sung = beat;
        const note = TUNE[beat % TUNE.length];
        if (note !== null && note !== undefined && this.zone(s) === 'choir') {
          const rate = 0.72 * 2 ** (note / 12);
          this.c.sound(beat % 2 ? 'frog_a' : 'frog_b', { gain: 0.42 * loud, rate, pan: Math.sin(beat * 1.9) * 0.7 });
          this.c.sound('frog_b', { gain: 0.2 * loud, rate: rate * 0.5, delay: 0.02 });
        }
      }
      if (this.zone(s) !== 'choir') this.song = -1;
    }
    this.choir.update(s, t, Math.max(0, this.song) / EIGHTH, loud);
  }

  /** Moss, grass and a frog on the back of the old catfish. He lies where the cue `back` says. */
  private overgrow(): void {
    const { level, path, assets } = this.c;
    const { root, ready } = this.fish;
    const i = level.sections.findIndex((section) => section.cues?.some(({ cue }) => cue === 'back'));
    if (i < 0 || !ready || !assets.has('frog')) return;
    const at = level.sections[i]?.cues?.find(({ cue }) => cue === 'back')?.at ?? 0;
    const side = -Math.sign(level.sections[i]?.turn || 1);
    Object.assign(this.island, { state: 'asleep', s: (path.starts[i] as number) + at + 104, x: side * 23 });
    root.scale.setScalar(BACK);
    root.add(
      this.kit.thing('moss', (rng) => {
        const m = new Mesher();
        const green = tones('#5f8f4a', '#4c7c42', '#74a052');
        const hill: [number, number][] = [[0, 0.02], [0.3, 0.9], [1.2, 1.5], [2.6, 1.8], [4.4, 2.05], [6.2, 2.2], [8, 2.3], [9.6, 2.3], [11, 2.15], [12, 1.7], [12.6, 1], [12.8, 0.02]];
        m.lathe([0, 2.95, -6.6], [0, 0, 1], hill, 26, (_t, i) => green[i % 3] as Tone, (t, a) => 1 + 0.035 * Math.sin(a * 5 + t * 14) + 0.03 * Math.sin(a * 9 - t * 23));
        for (let k = 0; k < 16; k++) {
          const z = rng.range(-5, 5);
          const x = rng.range(-1.4, 1.4);
          m.ball(x, 4.75 + 0.035 * z - 0.22 * x * x, z, [rng.range(0.3, 0.7), 0.22, rng.range(0.3, 0.7)], green[k % 3] as Tone, 9, 6);
        }
        return [[m, bright('leaf')]];
      }),
    );
    const plants: readonly (readonly [string, number, number, number, number, number])[] = [
      ['birch_a', -0.5, 4.9, -0.6, 0.3, 1], ['grass_b', 1.1, 4.9, 3.4, 1.5, 0], ['grass_b', -1.2, 4.9, 2.2, 1.5, 2], ['grass_a', 0.9, 4.9, 0.6, 1.8, 1], ['grass_b', -0.9, 4.7, -3, 1.6, 4], ['grass_b', 0.8, 4.7, -2.2, 1.7, 5], ['grass_a', 0.2, 4.6, -4.6, 1.8, 3],
      ['fern_a', 1.2, 4.8, -0.6, 0.6, 1], ['reeds_a', -0.7, 4.7, -4.2, 0.95, 0.6], ['reeds_b', 0.6, 4.7, -3.4, 0.8, 2.2], ['mushroom_b', 1, 4.9, 1.8, 0.65, 0.4],
    ];
    for (const [model, x, y, z, size, turn] of plants) {
      if (!assets.has(model)) continue;
      const o = this.model(model);
      o.position.set(x, y, z);
      o.scale.setScalar(size / BACK);
      o.rotation.y = turn;
      root.add(o);
    }
    this.guest = this.model('frog');
    this.guest.position.set(0, 5.05, 4.2);
    this.guest.rotation.y = Math.PI;
    this.guest.scale.setScalar(2.1 / BACK);
    root.add(this.guest);
  }
  /** The island wakes up when the hero comes near, swims beside him for a while and dives. */
  private wander(dt: number, flight: Flight, t: number): void {
    const { island, fish, guest } = this;
    const { root } = fish;
    this.hop(dt, t);
    if (island.state === 'gone') return;
    const ahead = island.s - flight.s;
    root.visible = ahead < 380;
    if (!root.visible) return;
    const before = island.t;
    const swims = island.state !== 'asleep';
    if (swims) island.t += dt;
    if (island.state === 'awake') {
      if (ahead < 66 || island.speed > 0) island.speed = THREE.MathUtils.damp(island.speed, flight.speed + (34 - ahead) * 0.45, 1.5, dt);
      island.s += Math.max(0, island.speed) * dt;
      if ((island.speed > 0 && ahead < 40 && island.t > 6.5) || island.t > 11) Object.assign(island, { state: 'diving', t: 0 });
    } else if (island.state === 'diving') island.s += island.speed * dt * (1 - 0.7 * smooth(0, 2.4, island.t));
    const dive = island.state === 'diving' ? island.t : 0;
    const speed = Math.min(1, island.speed / 24);
    const breath = Math.sin(t * (swims ? 1.7 : 0.9)) * 0.22;
    const f = this.c.path.frame(island.s, this.frame);
    const heading = Math.atan2(f.tx, f.tz);
    this.afloat(island.s, island.x, DRAUGHT + breath - 15 * smooth(0.7, 2.6, dive), root.position);
    // First his nose goes down, and his tail stands high above the water.
    root.rotation.set(-0.06 + 0.05 * speed + 0.62 * smooth(0, 1.5, dive), heading, Math.sin(t * 1.1) * 0.03, 'YXZ');
    fish.swim(t, 1.5 + 3.5 * speed, 0.22 + 0.35 * speed + smooth(0.4, 1.4, dive), 0.06 + 0.1 * speed, -0.15);
    if (guest) {
      const swell = Math.max(0, Math.sin(t * 1.9)) ** 6;
      guest.getObjectByName('frog_throat')?.scale.setScalar(1 + swell * 0.6);
      if (swims && this.leap.t < 0 && dive > 0.35) {
        // The frog did not know it either.
        guest.getWorldPosition(this.leap.from);
        guest.removeFromParent();
        guest.scale.setScalar(2.1);
        guest.rotation.set(0, heading + Math.sign(island.x) * 0.9, 0, 'YXZ');
        this.group.add(guest);
        this.afloat(island.s + 16, island.x * 0.72, 0, this.leap.to);
        this.leap.t = 0;
        this.c.sound('frog_a', { gain: 0.7, rate: 1.15, pan: Math.sign(island.x) * 0.5 });
      }
    }
    // Water runs along his sides, and more of it when he goes down.
    if (Math.random() < dt * (26 * speed + (dive > 0 && dive < 2.2 ? 40 : 0))) {
      const at = this.afloat(island.s + (Math.random() - 0.35) * 26, island.x + (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 3), 0.2);
      this.drops.burst({ position: at, count: 5, velocity: this.v.set(0, 3 + dive * 3, 0), colors: ['#ffffff', '#bfe0ff'], spread: 3 + dive * 2, size: 0.32, life: 0.9, gravity: 11, radius: 1.5, power: 0.75 }, t);
      if (Math.random() < 0.4) this.water.ripple(at.x, at.z, 1.2, t);
    }
    if (swims && before < 0.1 && island.t >= 0.1 && island.state === 'awake') this.c.sound('splash_l', { gain: 0.35, rate: 0.6, pan: Math.sign(island.x) * 0.6 });
    for (const [at, back, power] of [[0.9, 6, 1.4], [2.1, -16, 1.8]] as const) {
      if (dive < at || before >= at) continue;
      this.splash(this.afloat(island.s + back, island.x, 0), power);
      this.c.sound('splash_l', { gain: 0.65, rate: 0.75, pan: Math.sign(island.x) * 0.6 });
    }
    if (dive > 3.2 || ahead < -40) {
      island.state = 'gone';
      root.visible = false;
    }
  }

  /** The frog leaps from the back into the water. */
  private hop(dt: number, t: number): void {
    const { leap, guest } = this;
    if (!guest || leap.t < 0 || leap.t >= 1) return;
    leap.t += dt / 1.15;
    const k = Math.min(1, leap.t);
    guest.position.lerpVectors(leap.from, leap.to, k);
    guest.position.y += Math.sin(k * Math.PI) * 8;
    guest.rotation.x = -Math.cos(k * Math.PI) * 0.7;
    if (k < 1) return;
    guest.visible = false;
    this.splash(guest.position, 0.7);
    this.c.sound('splash_s', { gain: 0.5, pan: Math.sign(this.island.x) * 0.5 });
    this.water.ripple(guest.position.x, guest.position.z, 1.4, t);
  }
  override dispose(): void {
    super.dispose();
    this.kit.dispose();
    this.choir?.dispose();
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const spot = new THREE.Vector3();
const size = new THREE.Vector3();
const turned = new THREE.Quaternion();
const whole = new THREE.Matrix4();
const made = new THREE.Matrix4();
const puff = new THREE.Matrix4();
const grown = new THREE.Matrix4();
const back = new THREE.Matrix4();

const bare = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** The same shape without its moss, a shell of green faces around the bark. */
function withoutMoss(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const found = bare.get(geometry);
  if (found) return found;
  const color = geometry.getAttribute('color');
  const index = geometry.index as THREE.BufferAttribute;
  const green = (i: number): boolean => color.getY(i) > 1.25 * Math.max(color.getX(i), color.getZ(i));
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const face = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (!face.every(green)) kept.push(...face);
  }
  const made = geometry.clone();
  made.setIndex(kept);
  bare.set(geometry, made);
  return made;
}