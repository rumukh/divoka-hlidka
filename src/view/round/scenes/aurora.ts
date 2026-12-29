import * as THREE from 'three';

import { smooth } from '../../../core/noise';
import type { Solid } from '../../../round/land';
import type { Round } from '../../../round/round';
import type { RoundEvent } from '../../../round/types';
import { Sparks } from '../../effects';
import { G } from '../../globals';
import { transform } from '../../scatter';
import { surface } from '../../surface';
import { peak, Range } from '../mountains';
import { group, type PieceMaker } from '../pieces';
import type { RoundContext, RoundMood } from '../scenery';
import { cushion, join, part, tone } from '../shapes';
import { footprints, grooves } from '../snow-marks';
import { FROST, SNOWFIELD, WINTER } from '../winter';
import { Deer } from '../winter-beasts';
import { Splashes } from '../winter-dangers';
import { type Hut, logHut, signpost } from '../winter-houses';
import { SNOWY, SNOWY_BORDER, winterTrees } from '../winter-trees';
import { type CaveSize, caveMouth, caveThings, caveWalls, crevasse } from './aurora-cave';
import { type AuroraCountry, auroraCountry, type AuroraPlaces, CAVE_TALL, CAVE_WIDE, mouths, zonesOf } from './aurora-country';
import { AURORA_PIECES, cluster, floorIce, glowIce, type GlowMaterial, icy, prism, solidIce, WAVE } from './aurora-ice';
import { Curtains, FLARE, POLAR, Ribbons } from './aurora-lights';
import { cairn, emptySack, HomeLetter, observatory } from './aurora-places';
import { AURORA_DANGERS, AURORA_SWITCHES, Halo } from './aurora-things';
import { bare, BLANK, PlacedScenery } from './placed';
import { within, type Zone } from './snow-country';
import { slideBand } from './snow-places';

/** Round 9: a polar night in the high mountains, with northern lights in the sky, in the ice and close enough to be carried by them. */

const NIGHT: RoundMood = {
  ...FROST,
  ambientTop: '#5648b0',
  ambientBottom: '#3a2f80',
  moon: '#9cc8f4',
  moonPower: 0.3,
  hazeLow: '#2a2c84',
  hazeHigh: '#141150',
  hazeMoon: '#1c5f70',
  haze: 0.0022,
  mist: 0.008,
  mistHeight: -3,
  exposure: 0.96,
  sun: [-82, 40],
  sky: null,
  night: POLAR,
  grade: { bloom: 0.62, rays: 0.1, saturation: 1.2, contrast: 1.08, vignette: 0.36 },
};
/** Under the ice there is no sky; the light comes out of the walls. */
const CAVE: RoundMood = { ...NIGHT, ambientTop: '#2c6296', ambientBottom: '#1f4580', moon: '#8affea', moonPower: 0.16, hazeLow: '#0e4a86', hazeHigh: '#0b2f6c', hazeMoon: '#0e5a6a', haze: 0.0042, mist: 0.012, mistHeight: -9, exposure: 1.06, grade: { ...NIGHT.grade, bloom: 0.7 } };
/** Fog fills the valley below the lights. */
const HIGH: RoundMood = { ...NIGHT, haze: 0.0018, mist: 0.02, mistHeight: 5, mistFall: 0.12, hazeLow: '#24368a' };

/** The song of the crystals: how much slower or faster the same tone is played. */
const TUNE = [1, 0.8409, 1.1225, 1, 0.8409, 1, 0.8409, 1.1225, 1] as const;
const TONES = ['#2fe6cf', '#3dffa0', '#8affc0', '#4ad0ff', '#6a9cff', '#8a7cff', '#b06cff', '#e07cff', '#ff9ce0'] as const;

interface Note {
  solid: Solid;
  material: GlowMaterial;
  halo: Halo;
  rung: number;
}

export class AuroraScenery extends PlacedScenery {
  private readonly zones: AuroraPlaces;
  private readonly place: AuroraCountry;
  private readonly ribbons = new Ribbons();
  private readonly curtains: Curtains;
  private readonly notes: Note[];
  private readonly peaks: Range;
  private readonly splashes: Splashes;
  private readonly sparks = new Sparks(900);
  private readonly cracks: { solid: Solid; root: THREE.Object3D }[];
  private readonly huts: Hut[] = [];
  private readonly herd: { deer: Deer; s: number }[] = [];
  private readonly home: HomeLetter;
  /** The night that one sees at the end of the tunnel. */
  private readonly outside = new Halo('#9fffe0', 17);
  private readonly spot = new THREE.Vector3();
  private readonly heart = new THREE.Vector3();
  private on: Solid | null = null;
  private tones = 0;

  constructor(c: RoundContext) {
    winterTrees(c.assets);
    const zones = zonesOf<keyof AuroraPlaces>(c);
    const place = auroraCountry(c, zones);
    const notes: Note[] = [];
    const note: PieceMaker = (solid, k) => {
      const light = TONES[notes.length % TONES.length] as string;
      const material = glowIce({ light, glow: 0.55, bright: '#7fd8ee' });
      const halo = new Halo(light, 4.4);
      halo.mesh.position.y = -0.4;
      notes.push({ solid, material, halo, rung: 0 });
      const tall = Math.max(3, -k.below + 0.4);
      return group(icy(prism(Math.min(solid.halfX, solid.halfS) * 1.12, tall, k.random.range(0, 9), { flare: 0.3 }), material), icy(cluster(k.random, 4, tall * 0.7, 1.9, [0, -tall, 0]), material), halo.mesh);
    };
    super(c, {
      country: { ...SNOWFIELD, path: 0.5, gorge: true, cliff: '#9ba0c8', water: { deep: '#051636', shallow: '#164f7e', foam: '#bfe0ff', scale: 0.05, waves: 0.2, flow: 0.05 } },
      season: WINTER,
      climate: { snow: true },
      answers: 'winter',
      lantern: 0.62,
      hills: place.hills,
      pieces: { ...AURORA_PIECES, note },
      dangers: AURORA_DANGERS,
      switches: AURORA_SWITCHES,
      moods: { all: NIGHT, glacier: CAVE, sky: HIGH, home: HIGH, observatory: HIGH },
      weather: [['snow', 0.1]],
    });
    this.zones = zones;
    this.place = place;
    this.notes = notes;
    const way = c.round.ways[0] as (typeof c.round.ways)[number];
    this.curtains = new Curtains(way);
    this.splashes = new Splashes(way, c.sound);
    this.home = new HomeLetter(c.assets);
    this.cracks = this.pieces.all.flatMap(({ solid, root }) => (solid.look === 'thinice' ? [{ solid, root: root.getObjectByName('cracks') as THREE.Object3D }] : []));
    this.group.add(this.ribbons.group, this.curtains.group, this.splashes.puffs.mesh, this.sparks.mesh, this.home.root, this.outside.mesh);
    this.forest();
    this.slides();
    this.peaks = this.mountains();
    this.lanterns();
    this.lake();
    this.labyrinth();
    this.glacier();
    this.basin();
    this.traces();
    this.summit();
    this.arrival();
    this.finish();
  }

  // ------------------------------------------------------------------------------------- the country

  /** Is there room for something, on dry ground, not in a hole and not under the ice? */
  private dry(s: number, x: number, radius: number): boolean {
    const { land } = this.c;
    const { lake } = this.place;
    const { mouth, exit } = mouths(this.zones);
    const long = land.path.length;
    const at = Math.min(long, Math.max(0, s));
    const out = Math.abs(x) - radius - land.width(at);
    if (out < 0.4 || (out < 3 && this.c.def.stretches[land.stretch(at)]?.stop)) return false;
    if (s > mouth - 12 && s < exit + 12 && out < 46) return false;
    const { lanterns, camp } = this.zones;
    if ((x > 0 && s > lanterns.from + 16 && s < lanterns.from + 74 && x < 44) || (x < 0 && s > camp.from + 2 && s < camp.from + 60 && x > -34)) return false;
    if (s > lake.from - 8 && s < lake.to + 8) return this.country.height(s, x) > lake.level + 0.6;
    return !land.holes.some((hole) => hole.look === 'deep' && s > hole.from - 3 - radius && s < hole.to + 3 + radius);
  }

  private forest(): void {
    const { random, zones } = this;
    const { land, quality } = this.c;
    const { length } = land.path;
    const wide = (s: number): number => land.width(Math.min(length, Math.max(0, s)));
    // On snowfields and on the peak there are few trees, and in the labyrinth none.
    const bare = (s: number): number => Math.max(0.94 * within(s, zones.tracks, 16), 0.97 * within(s, { from: zones.home.from + 60, to: zones.descent.from + 90 }, 30), 0.9 * within(s, zones.maze, 10));
    const count = Math.round((length + 200) * 0.72 * Math.max(0.45, Math.min(1.1, quality.density)));
    for (let i = 0; i < count; i++) {
      const s = random.range(-40, length + 150);
      const out = 7 + 165 * random.next() ** 1.25;
      const x = random.pick([-1, 1]) * (wide(s) + out);
      const size = random.range(0.7, 1.2);
      if (random.next() < bare(s) * (1 - 0.5 * smooth(40, 90, out)) || !this.dry(s, x, 1.3 * size)) continue;
      this.put(Math.abs(x) > 95 ? SNOWY.spruceFar : random.pick([SNOWY.spruceA, SNOWY.spruceB]), s, x, size, { y: -0.25, far: SNOWY.spruceFar });
    }
    for (let i = 0; i < 230; i++) {
      const s = random.range(-20, length + 60);
      const x = random.pick([-1, 1]) * (wide(s) + random.range(2, 30));
      if (random.next() > bare(s) && this.dry(s, x, 1.4)) this.put(random.pick([SNOWY.firA, SNOWY.firA, SNOWY.firB]), s, x, random.range(0.8, 1.5), { small: true, y: -0.1 });
    }
    const { mouth, exit } = mouths(zones);
    for (const [from, to] of [[-40, zones.lake.from + 34], [zones.rescue.from, zones.maze.from + 20], [zones.maze.from + 112, mouth - 16], [exit + 16, zones.home.from + 40], [zones.descent.from + 60, length + 40]] as const) this.border(from, to, { models: SNOWY_BORDER, every: 3 });
  }

  private slides(): void {
    const { land } = this.c;
    const pieces = land.solids.filter((solid) => solid.look === 'slide').sort((a, b) => a.s - b.s);
    const runs: Solid[][] = [];
    for (const piece of pieces) {
      const run = runs.at(-1);
      const last = run?.at(-1);
      if (run && last && piece.s - piece.halfS < last.s + last.halfS + 0.5) run.push(piece);
      else runs.push([piece]);
    }
    for (const run of runs) {
      const { root, from, to } = slideBand(run, (s) => land.ground(s), (s, x, y, out) => this.point(s, x, y, out));
      root.traverse((node) => {
        if (node instanceof THREE.Mesh && (node.material as THREE.Material).name === 'ice') node.material = floorIce();
      });
      this.still(root, from, to);
      // Snow has gathered where its walls begin and end.
      for (const [s, run_] of [[from, run[0]], [to, run[run.length - 1]]] as const) for (const side of [-1, 1]) {
        const x = (run_ as Solid).x + side * ((run_ as Solid).halfX + 0.7);
        this.set(part(join([cushion(1.5, 2, this.random, tone('#ffffff'), { y: 0, thick: 0.6 }), cushion(1.1, 1.2, this.random, tone('#ffffff'), { y: 0, x: side * 0.9, z: 1, thick: 0.4 })]), 'snow'), s, x);
      }
    }
  }

  private mountains(): Range {
    const { random, place: { valley } } = this;
    const { land } = this.c;
    const { length } = land.path;
    const kinds = [
      { radius: 190, tall: 165, seed: 5, summits: 4, dark: '#5a5f96', light: '#ffffff' },
      { radius: 150, tall: 190, seed: 12, summits: 3, steep: 1.5, dark: '#5a5f96', light: '#ffffff' },
      { radius: 230, tall: 140, seed: 21, summits: 5, steep: 1.1, dark: '#5a5f96', light: '#ffffff' },
      { radius: 130, tall: 130, seed: 34, summits: 2, steep: 1.4, dark: '#5a5f96', light: '#ffffff' },
    ];
    const places = Array.from({ length: Math.ceil((length + 780) / 175) * 2 }, (_, i) => {
      const s = 90 + Math.floor(i / 2) * 175 + random.range(-50, 50);
      const deep = s > this.zones.sky.from && s < this.zones.camp.to;
      return { s, x: (i % 2 ? 1 : -1) * random.range(300, 480), y: (deep ? valley : land.country(Math.min(s, length))) - 14, kind: i, size: random.range(0.8, 1.3), turn: random.range(0, 6.28) };
    });
    const ahead = ([[620, -90, 1, 1.7], [700, 190, 0, 1.6], [760, 30, 2, 2], [560, 330, 3, 1.5], [540, -330, 0, 1.4]] as const).map(([ds, x, kind, size]) => ({ s: length + ds, x, y: valley - 10, kind, size, turn: ds }));
    // Two horns between which the highest place lies.
    const { home, observatory: stop } = this.zones;
    const horns = ([[home.from + 172, -76, 1, 0.34, 0.6], [home.from + 214, 84, 3, 0.52, 2], [stop.from + 34, -92, 3, 0.5, 4], [stop.from + 70, 78, 1, 0.3, 1]] as const).map(([s, x, kind, size, turn]) => {
      // They stand in the valley: from the lights one sees them down to their feet.
      const foot = valley - 12;
      const tall = (kinds[kind] as { tall: number }).tall;
      return { s, x, y: foot, kind, size: size + (land.ground(home.from + 200) - 26 - foot) / tall, turn };
    });
    const range = new Range(land.path, kinds, [...places, ...ahead, ...horns]);
    // Up there nothing is without snow.
    for (const mesh of range.group.children) (mesh as THREE.Mesh).material = surface('snow', 'far');
    this.group.add(range.group);
    return range;
  }

  // -------------------------------------------------------------------------------- what stands there

  private hut(s: number, x: number, turn: number, size: number, y = 0): Hut {
    const hut = logHut({ seed: this.huts.length + 3 });
    hut.root.scale.setScalar(size);
    this.set(hut.root, s, x, turn, y);
    hut.root.updateMatrixWorld(true);
    for (const at of hut.lamps) this.lamp(at.clone().applyMatrix4(hut.root.matrixWorld), '#ffa53c', 14, 1, 0.12, 1.8);
    this.huts.push(hut);
    return hut;
  }

  /** The path with its lanterns, and the last post office before the mountains. */
  private lanterns(): void {
    const { from } = this.zones.lanterns;
    [[3, -10.8], [14, 10.9], [26, -10.8], [38, 10.8], [51, -10.7], [64, 10.8], [80, -10.8]].forEach(([at, x], i) => this.post(from + (at as number), x as number, i));
    this.railing(from - 8, from + 36, (s) => 11.6 + 0.5 * Math.sin(s * 0.13), 21);
    this.railing(from + 40, from + 84, (s) => -11.6 + 0.4 * Math.sin(s * 0.13), 22);
    this.hut(from + 58, 27, -0.55, 1.05, 0.1);
    [[46, 15.6], [52, 19.6]].forEach(([at, x], i) => this.post(from + (at as number), x as number, 20 + i));
    this.set(signpost([{ turn: 0.35, color: '#f58a1f' }, { turn: 2.8, color: '#1f3a7a' }]), from + 9, -12.4, 0.3);
    for (const [i, [at, x, turn, size]] of ([[104, -19, 0.7, 1], [109, -23, 2.4, 0.86]] as const).entries()) {
      const deer = new Deer(i + 5, size);
      deer.root.position.copy(this.at(from + at, x));
      deer.root.rotation.y = this.towards(from + at, turn);
      this.group.add(deer.root);
      this.herd.push({ deer, s: from + at });
    }
    this.lamp(this.at(from + 103, -18, 4.5, new THREE.Vector3()), '#8affdc', 13, 0.9);
    for (const [at, x] of [[132, 14.5], [150, -14], [168, 14]] as const) this.set(cairn(at), from + at, x);
  }

  /** Icebergs and floes, far and near. */
  private lake(): void {
    const { random, place: { lake } } = this;
    const { berg, floe } = AURORA_PIECES as { berg: PieceMaker; floe: PieceMaker };
    const deep = lake.level;
    for (let s = lake.from + 6; s < lake.to - 4; s += 13) for (const side of [-1, 1]) {
      const x = side * random.range(23, 44);
      const big = random.range(2.4, 5);
      this.water(berg, s + random.range(-4, 4), x, { halfX: big, halfS: big * random.range(0.7, 1.2), top: deep + random.range(2.4, 7.5) });
      for (let i = 0; i < 2; i++) {
        const small = random.range(1.2, 2.8);
        this.water(floe, s + random.range(-6, 6), side * random.range(16 + small, 30), { halfX: small, halfS: small * random.range(0.7, 1), top: deep + 0.35 });
      }
    }
    const { rescue } = this.zones;
    [[4, -12.8], [18, 13], [32, -12.8]].forEach(([at, x], i) => this.post(rescue.from + (at as number), x as number, 40 + i));
    this.hut(rescue.from + 31, 24, 0.5, 0.9);
  }

  private water(maker: PieceMaker, s: number, x: number, { halfX, halfS, top }: { halfX: number; halfS: number; top: number }): void {
    const tall = top - this.place.lake.level + 1.4;
    const root = maker({ ...BLANK, s, x, halfX, halfS, top, bottom: top - tall }, { assets: this.c.assets, random: this.random, below: -tall, season: WINTER, grow: () => undefined });
    this.keep(this.stand(root, s, x, top, this.random.range(-1, 1)), s);
  }

  /** The labyrinth stands in a circle of large crystals. After it comes the archive of the owl. */
  private labyrinth(): void {
    const { random, zones: { maze, archive } } = this;
    const { icewall } = AURORA_PIECES as { icewall: PieceMaker };
    const purple = glowIce({ light: '#9a70ff', bright: '#b0b0ff', deep: '#4444b8', glow: 2.6 });
    const clear = glowIce({ light: '#4af0dc', bright: '#8feaf0', deep: '#1f78b0', glow: 2.2 });
    for (const side of [-1, 1]) {
      for (let s = maze.from + 29; s < maze.from + 106; s += 9.2) {
        const x = side * 13.2;
        const ground = this.c.land.ground(s);
        const top = ground + random.range(5.4, 7.4);
        const root = icewall({ ...BLANK, s, x, halfX: 0.75, halfS: 4.7, top, bottom: ground - 0.3 }, { assets: this.c.assets, random, below: ground - top, season: WINTER, grow: () => undefined });
        this.keep(this.stand(root, s, x, top), s);
      }
      for (let s = maze.from + 20; s < maze.from + 116; s += 10) {
        const violet = random.next() < 0.4;
        this.set(icy(cluster(random, 7, random.range(6, 11), 2.6), violet ? purple : clear), s + random.range(-2, 2), side * random.range(17.5, 23));
      }
      for (const [at, x, turn] of [[6, 14.6, 0.5], [16, 16.8, 0.8], [26, 17.6, 1.1]] as const) this.extra(icewall, archive.from + at, side * x, { halfX: 3.7, halfS: 0.7, top: 5.6, tall: 5.9, turn: -side * turn });
    }
    [[2, -12.6], [3, 12.6], [20, -12.4], [21, 12.4]].forEach(([at, x], i) => this.post(maze.from + (at as number), x as number, 50 + i));
  }

  /** Under the glacier. */
  private glacier(): void {
    const { random } = this;
    const { land } = this.c;
    const { mouth, exit } = mouths(this.zones);
    const base = this.zones.glacier.from;
    const broken = land.holes.find((hole) => hole.look === 'deep' && hole.from > mouth && hole.to < exit) as { from: number; to: number; y: number };
    const size: CaveSize = {
      from: mouth,
      to: exit,
      floor: (s) => land.ground(s),
      wide: CAVE_WIDE,
      tall: CAVE_TALL,
      foot: (s) => (s > broken.from + 0.5 && s < broken.to - 0.5 ? land.ground(s) - broken.y + 2 : 1.6),
    };
    const at = (s: number, x: number, y: number, out?: THREE.Vector3): THREE.Vector3 => this.point(s, x, y, out);
    for (const { root, from, to } of caveWalls(size, at, 3.1)) this.still(root, from, to);
    for (const { root, from, to } of caveThings(size, at, random, 3.1, (s) => s < broken.from - 3 || s > broken.to + 3)) this.still(root, from, to);
    for (const ahead of [1, -1] as const) {
      const { root, level } = caveMouth(size, at, ahead, random);
      const s = ahead > 0 ? mouth : exit;
      this.still(root, s - 40, s + 30);
      for (const spot of level) if (random.next() < 0.09) this.trees.add(random.pick([SNOWY.spruceA, SNOWY.spruceB]), s, transform(spot.x, spot.y - 0.6, spot.z, random.range(0, 6.28), random.range(0.5, 0.95)), { far: SNOWY.spruceFar });
    }
    // Crystals shine at the walls, and at the end one sees the night again.
    for (const [ds, x, color] of [[34, -14, '#2fe6cf'], [58, 15, '#5a8cff'], [82, -15, '#3dffa0'], [104, 14, '#8a5cff'], [128, -13, '#2fe6cf'], [168, 13, '#2fe6cf'], [186, 15, '#3dffa0'], [214, -15, '#8a5cff'], [246, 15, '#2fe6cf'], [276, -12, '#3dffa0']] as const) this.lamp(this.at(base + ds, x, 2.6, new THREE.Vector3()), color, 17, 0.75, 0.05);
    this.point(exit + 4, 0, land.ground(exit) + 7.5, this.outside.mesh.position);
    for (const x of [-12.6, 12.6]) this.post(mouth - 6, x, 60 + x);
    // Everywhere else the ground is broken as well.
    for (const hole of land.holes) if (hole.look === 'deep') this.still(crevasse(hole, (s, x) => Math.min(land.ground(s), this.country.height(s, x)), at, hole === broken ? { reach: 40, light: '#5a8cff' } : {}), hole.from - 4, hole.to + 4);
  }

  /** Frozen water comes down on all sides. */
  private basin(): void {
    const { icefall, horns, burrow } = this.zones;
    const { icefall: maker, pinnacle } = AURORA_PIECES as { icefall: PieceMaker; pinnacle: PieceMaker };
    const high = this.c.land.ground(icefall.from + 60) - this.c.land.ground(icefall.from + 30);
    for (const [at, x, halfX, turn, share] of [[28, -22, 6, 0.95, 0.72], [26, 22.5, 6, -0.95, 0.8], [9, -23, 5, 1.35, 0.62], [4, 23.5, 5.5, -1.35, 0.7]] as const) {
      const ground = this.c.land.ground(icefall.from + 30);
      const tall = high * share;
      const root = maker({ ...BLANK, look: 'icefall', rough: true, s: 0, x: 0, halfX, halfS: 2.4, top: ground + tall, bottom: ground - 0.4 }, { assets: this.c.assets, random: this.random, below: -tall, season: WINTER, grow: () => undefined });
      this.keep(this.stand(root, icefall.from + at, x, ground + tall, turn), icefall.from + at);
    }
    for (const [at, x] of [[128, -30], [150, 31], [172, -34], [140, 44]] as const) {
      const hole = this.c.land.ground(icefall.from + 121) - 28;
      const top = this.random.range(18, 27);
      const root = pinnacle({ ...BLANK, s: 0, x: 0, halfX: 5, halfS: 5, top: hole + top, bottom: hole }, { assets: this.c.assets, random: this.random, below: -top, season: WINTER, grow: () => undefined });
      this.keep(this.stand(root, icefall.from + at, x, hole + top), icefall.from + at);
    }
    for (const [at, x, color] of [[33, -12, '#3fe8d0'], [33, 12, '#3fe8d0'], [22, -21, '#5a9cff'], [22, 21, '#5a9cff'], [34, 0, '#6affe0']] as const) this.lamp(this.at(icefall.from + at, x, 4, new THREE.Vector3()), color, 19, 0.5);
    this.railing(burrow.from + 3, burrow.from + 30, () => 13.4, 31);
    [[6, -13], [28, 13.6]].forEach(([at, x], i) => this.post(burrow.from + (at as number), x as number, 70 + i));
    [[5, 13], [30, -13]].forEach(([at, x], i) => this.post(horns.from + (at as number), x as number, 72 + i));
  }

  /** Footprints and runners in the snow. */
  private traces(): void {
    const { zones } = this;
    const ground = (s: number, x: number, out: THREE.Vector3): THREE.Vector3 => this.at(s, x, 0, out);
    const from = ({ from: start }: Zone, line: readonly (readonly [number, number])[]): (readonly [number, number])[] => line.map(([at, x]) => [start + at, x] as const);
    this.group.add(
      footprints([
        { kind: 'hare', line: from(zones.lanterns, [[2, 6], [18, 4], [30, 7], [44, 9]]) },
        { kind: 'deer', line: from(zones.lanterns, [[84, 8], [98, 2], [106, -8], [110, -16]]) },
        { kind: 'fox', line: from(zones.rescue, [[2, -4], [16, -6], [30, -9]]) },
      ], ground),
      footprints([
        { kind: 'boot', line: from(zones.tracks, [[2, 9], [20, 4], [40, -1], [60, -3], [80, 2], [98, 1], [122, -2]]), size: 0.55, step: 1.35 },
        { kind: 'boot', line: from(zones.tracks, [[2, 11], [24, 7], [46, 3], [66, 6], [86, 4], [104, -3], [122, 2]]), size: 0.44, step: 1.1 },
        { kind: 'paw', line: from(zones.tracks, [[4, 7], [18, 10], [36, 5], [52, -6], [74, -1], [90, 8], [108, 3], [121, 6]]) },
        { kind: 'boot', line: from(zones.tracks, [[140, 5], [160, -4], [184, -2], [206, 1]]), size: 0.55, step: 1.35 },
        { kind: 'boot', line: from(zones.tracks, [[221, 2], [240, 5], [260, 4]]), size: 0.55, step: 1.35 },
        { kind: 'boot', line: from(zones.tracks, [[221, -1], [238, 2], [260, 6]]), size: 0.44, step: 1.1 },
      ], ground),
      grooves(from(zones.tracks, [[2, 8], [30, 4.4], [60, 0], [96, 3], [123, 0]]), 1.1, ground),
      footprints([
        { kind: 'boot', line: from(zones.sack, [[84, 9], [76, 6.4], [68, 5.6], [60, 4.6], [55, 1], [58, -3.6], [66, -4], [72, -1], [74, 4], [80, 10]]), size: 0.55, step: 1.35 },
        { kind: 'boot', line: from(zones.sack, [[86, 11], [78, 8.4], [70, 7], [62, 7], [57, 3.6], [59, -1], [68, -2], [73, 2], [82, 12]]), size: 0.44, step: 1.1 },
        { kind: 'paw', line: from(zones.sack, [[84, 7], [74, 8], [66, 3], [62, 1.4], [61, 4], [66, 6], [78, 12]]) },
      ], ground),
      grooves(from(zones.sack, [[100, 16], [88, 11], [74, 8], [60, 8.4], [40, 12]]), 1.1, ground),
    );
  }

  /** The highest place of all: the house of the astronomer, and the letter that hangs in the light before it. */
  private summit(): void {
    const { observatory: stop, home, listener } = this.zones;
    const { root, tube, lamps } = observatory();
    tube.rotation.set(0.72, 0, 0);
    this.set(root, stop.from + 45, -19.5, 0.32);
    root.updateMatrixWorld(true);
    for (const at of lamps) this.lamp(at.clone().applyMatrix4(root.matrixWorld), '#ffa53c', 17, 1.5, 0.12, 1.8);
    this.railing(stop.from - 14, stop.to + 6, () => 13.4, 41);
    [[-24, -12.6], [-8, 12.8], [4, -12.6], [33, 13.2]].forEach(([at, x], i) => this.post(stop.from + (at as number), x as number, 80 + i));
    for (const [at, x] of [[-34, 8.6], [-16, -11.8]] as const) this.set(cairn(at), stop.from + at, x);
    this.point(home.from + 189.5, 0, this.c.land.ground(home.from) + 87.6, this.home.root.position);
    this.home.root.rotation.y = this.towards(home.from + 189);
    this.heart.copy(this.home.root.position);
    [[4, -13], [30, 13.4]].forEach(([at, x], i) => this.post(listener.from + (at as number), x as number, 90 + i));
    this.set(icy(cluster(this.random, 8, 6, 3), solidIce()), listener.from + 40, -16);
    // Crags in the wall up which the lights lead, and on its edge.
    const shapes = [7, 19, 28].map((seed) => peak({ radius: 9, tall: 13, seed, summits: 3, steep: 0.9, fine: 20, dark: '#7f86b0', light: '#c9cdea' }));
    for (let i = 0; i < 26; i++) {
      const s = home.from + 84 + (i / 26) * 62;
      const x = (i % 2 ? 1 : -1) * this.random.range(13, 33);
      if (i % 6 === 2) this.set(icy(cluster(this.random, 7, this.random.range(6, 10), 2.4), solidIce()), s, x);
      else {
        const crag = new THREE.Mesh(shapes[i % shapes.length] as THREE.BufferGeometry, surface('rock'));
        const size = this.random.range(0.5, 1.05);
        crag.scale.set(size, size * this.random.range(0.8, 1.5), size);
        this.set(crag, s, x, this.random.range(0, 6.28), -1.5);
      }
    }
  }

  /** The hut of the post at the foot of the mountain, and what lies in the snow behind it. */
  private arrival(): void {
    const { camp, sack } = this.zones;
    this.hut(camp.from + 47, -20, 0.36, 1.12);
    this.railing(camp.from - 16, camp.to + 30, (s) => 12.6 + 0.5 * Math.sin(s * 0.13), 51);
    [[-10, -11.8], [2, 13.2], [14, -13.2], [35, 13.2]].forEach(([at, x], i) => this.post(camp.from + (at as number), x as number, 100 + i));
    [[12, -12.8], [34, 13], [58, -12.6], [76, 13]].forEach(([at, x], i) => this.post(sack.from + (at as number), x as number, 110 + i));
    this.set(bare(emptySack), sack.from + 66, 2.4, 0.5);
    this.set(part(join([cushion(1.2, 0.9, this.random, tone('#ffffff'), { y: 0, thick: 0.2 }), cushion(0.8, 1, this.random, tone('#ffffff'), { y: 0, x: 3, z: 1, thick: 0.16 })]), 'snow'), sack.from + 68, -2);
    this.lamp(this.at(sack.from + 65, 2, 2.4, new THREE.Vector3()), '#ffb45a', 9, 0.5);
  }

  // -------------------------------------------------------------------------------- while it runs

  override update(dt: number, round: Round, camera: THREE.PerspectiveCamera): void {
    super.update(dt, round, camera);
    const { body, clock } = round;
    const { s } = body;
    this.curtains.update(dt, clock, s, body.x);
    // The fog lies in the valley, however high she is.
    if (s > this.zones.sky.from + 14 && s < this.zones.descent.from + 90) G.uHaze.value.z += (this.place.valley + 5 - G.uHaze.value.z) * Math.min(1, dt * 5);
    this.splashes.update(round);
    this.peaks.update(s);
    for (const { solid, root } of this.cracks) root.visible = solid.worn >= 0;
    if (WAVE.value.w >= 0) WAVE.value.w = WAVE.value.w > 72 ? -1 : WAVE.value.w + dt * 24;
    this.sing(dt, body.mode === 'ground' ? body.on : null);
    for (const { deer, s: at } of this.herd) {
      deer.root.visible = Math.abs(at - s) < 130;
      if (!deer.root.visible) continue;
      deer.mode = at - s < 26 && at - s > -8 ? 'look' : 'eat';
      deer.update(dt);
    }
    const { mouth, exit } = mouths(this.zones);
    this.outside.power = s > mouth && s < exit ? 0.75 * smooth(190, 90, exit - s) * smooth(4, 40, exit - s) : 0;
    this.home.root.visible = round.way === 0 && Math.abs(s - this.zones.home.from - 190) < 330;
    if (this.home.root.visible) this.home.update(dt, clock, this.point(s, body.x, body.y, this.spot).distanceTo(this.heart));
  }

  /** Every crystal on which she lands plays the next tone. */
  private sing(dt: number, on: Solid | null): void {
    if (on !== this.on) {
      this.on = on;
      const note = this.notes.find((each) => each.solid === on);
      if (note) {
        const k = this.notes.indexOf(note);
        note.rung = 1;
        this.tones++;
        this.c.sound('ice_note', { rate: TUNE[k % TUNE.length] as number, gain: 0.9 });
        this.sparks.burst({ position: this.point(note.solid.s, note.solid.x, note.solid.top + 0.6), count: 16, colors: [TONES[k % TONES.length] as string, '#ffffff'], spread: 4, size: 0.5, life: 1.5, shape: 5, radius: 1, power: 1.3, velocity: this.spot.set(0, 3, 0) }, G.uTime.value);
      }
    }
    for (const note of this.notes) {
      note.rung = Math.max(0, note.rung - dt * 0.55);
      const bright = note.rung * note.rung;
      note.material.uniforms.uWake.value = 2.2 * bright;
      note.halo.power = 0.16 + 1.3 * bright;
    }
  }

  override event(event: RoundEvent, round: Round): void {
    super.event(event, round);
    const { c, sparks, spot } = this;
    const { s, x, y } = round.body;
    switch (event.type) {
      case 'signal': {
        const found = round.ways[0]?.switches.find((each) => each.id === event.id);
        if (!found || round.way !== 0) break;
        this.point(found.s, found.x, found.y, spot);
        WAVE.value.set(spot.x, spot.y, spot.z, 0);
        sparks.burst({ position: spot, count: 60, colors: ['#5affc4', '#c8ffe8', '#b59cff'], spread: 9, size: 0.34, life: 1.8, radius: 1, power: 1.4 }, G.uTime.value);
        c.sound('ice_wake', { gain: 0.9 });
        break;
      }
      case 'letter':
        if (round.way !== 0 || Math.abs(s - this.zones.home.from - 189.5) > 6 || y < this.c.land.ground(s) + 6) break;
        this.home.take();
        FLARE.value = 1;
        WAVE.value.set(this.heart.x, this.heart.y, this.heart.z, 0);
        sparks.burst({ position: this.heart, count: 130, colors: ['#ffe9a8', '#ffffff', '#6affc8', '#b59cff'], spread: 10, size: 0.42, life: 3, radius: 1.4, shape: 1, power: 1.3 }, G.uTime.value);
        c.sound('home_letter', { gain: 1 });
        break;
      case 'crack':
        c.sound('ice_crack', { gain: 0.7 });
        break;
      case 'land':
        if (event.speed > 14) this.splashes.puffs.burst({ position: this.point(s, x, y, spot), count: 12, size: 0.6, radius: 0.7, spread: 4, up: 2.4, life: 0.9, gravity: 5, color: '#c3d2ff' });
        break;
      default:
        break;
    }
  }

  override dispose(): void {
    super.dispose();
    this.ribbons.dispose();
    this.curtains.dispose();
    this.peaks.dispose();
    this.splashes.dispose();
    WAVE.value.w = -1;
    FLARE.value = 0;
  }
}
