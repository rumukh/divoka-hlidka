import * as THREE from 'three';

import { smooth } from '../../../core/noise';
import type { Solid } from '../../../round/land';
import type { Round } from '../../../round/round';
import type { RoundEvent } from '../../../round/types';
import { ICE, Lake } from '../ice';
import { Range } from '../mountains';
import { group } from '../pieces';
import type { Powder } from '../powder';
import { type RoundContext, type RoundMood, RoundScenery } from '../scenery';
import { lerp } from '../shapes';
import { footprints, grooves, OwnTracks } from '../snow-marks';
import { StillParts } from '../still-parts';
import { FROST, SNOWFIELD, WINTER } from '../winter';
import { Splashes, WINTER_DANGERS, WINTER_SWITCHES } from '../winter-dangers';
import { feeder, fence, type Hut, logHut, signpost } from '../winter-houses';
import { WINTER_PIECES } from '../winter-pieces';
import { type Burrow, burrow, digging, leafBed, patient, rocks, snowshoes, teaStall } from '../winter-props';
import { SNOWY, SNOWY_BORDER, winterTrees } from '../winter-trees';
import { type SnowCountry, snowCountry, type SnowPlaces, snowPlaces, within, type Zone } from './snow-country';
import { SnowLife } from './snow-life';
import { bigdrift, DRIFT, fallenTree, garland, holeMarks, slideBand } from './snow-places';
import { lostCap, sledge, sledgeModel, SnowballStory } from './snow-ride';

/**
 * Round 7: a sunny morning after the first snow. Spruces under white loads, a gorge with a frozen waterfall, a wide lake with ice as clear as
 * glass, and a mountain from which one sees everything, down to the hut on the shore where the way ends.
 */

/** Nothing hides the lake down in the valley. */
const DOWNHILL: RoundMood = { ...FROST, sun: [70, 26], haze: 0.0011, mist: 0 };
/** The sun in the back, so that the shadow of the ball falls on the track in front of her. */
const CHASED: RoundMood = { ...DOWNHILL, sun: [152, 27], ambientTop: '#6484cc', exposure: 1.22, grade: { ...FROST.grade, bloom: 0.26 } };

export class SnowScenery extends RoundScenery {
  private readonly stillParts = new StillParts();
  /** Houses with smoke: where they are, and from how far one sees them. */
  private readonly homes: { root: THREE.Object3D; s: number; ahead: number }[] = [];
  private readonly zones: SnowPlaces;
  private readonly land: SnowCountry;
  private readonly lakes: readonly [Lake, Lake];
  private readonly peaks: Range;
  private readonly splashes: Splashes;
  private readonly life = new SnowLife({
    at: (s, x, y, out) => this.at(s, x, y, out),
    towards: (s, turn) => this.towards(s, turn),
    add: (what) => {
      this.group.add(what);
      if (this.c.quality.shadows) this.c.shadow.add(what);
    },
  });
  private readonly story: SnowballStory;
  private readonly hut: Hut = logHut();
  private readonly neighbour: Hut = logHut({ seed: 4, post: false });
  private readonly den: Burrow = burrow();
  private readonly cracks: { solid: Solid; root: THREE.Object3D }[];
  /** Snow on springy boughs, and how long ago it was shaken off. */
  private readonly piles = new Map<Solid, { mesh: THREE.Object3D; t: number }>();
  private readonly cap = lostCap();
  /** The sledge of the marmot, and the one that goes on without her at the end. */
  private readonly lent = sledgeModel();
  private back = { t: 9, long: 0 };
  /** So far she still has to go in the drift until the snow flies again. */
  private stir = 0;
  private readonly thrown = { root: sledgeModel(), t: -1, s: 0, x: 0, y: 0 };
  private readonly steam: Powder[] = [];
  private readonly hunters: THREE.Object3D[] = [];
  private readonly tracks = new OwnTracks((s, x, out) => this.at(s, x, 0, out));
  private readonly spot = new THREE.Vector3();

  constructor(c: RoundContext) {
    winterTrees(c.assets);
    const zones = snowPlaces(c);
    const land = snowCountry(c, zones);
    super(c, {
      country: { ...SNOWFIELD, path: 0.62 },
      season: WINTER,
      climate: { snow: true },
      answers: 'winter',
      hills: land.hills,
      pieces: { ...WINTER_PIECES, slide: () => group() },
      dangers: WINTER_DANGERS,
      switches: WINTER_SWITCHES,
      covers: { bigdrift },
      rides: { sledge },
      wear: (who, root) => {
        if (who !== 'burt') snowshoes(root);
        this.hunters.push(root);
      },
      chasers: { snowball: (assets, shells) => this.story.chaser(assets, shells) },
      moods: { all: FROST, sledge: DOWNHILL, snowball: CHASED, landing: { ...FROST, sun: [48, 25], mist: 0.003 }, rink: { ...FROST, sun: [74, 25] } },
      weather: [['snow', 0.28]],
    });
    this.zones = zones;
    this.land = land;
    this.splashes = new Splashes(c.round.ways[0] as (typeof c.round.ways)[number], c.sound);
    this.cracks = this.pieces.all.flatMap(({ solid, root }) => (solid.look === 'thinice' ? [{ solid, root: root.getObjectByName('cracks') as THREE.Object3D }] : []));
    for (const { solid, root } of this.pieces.all) if (solid.look === 'bough') this.piles.set(solid, { mesh: root.getObjectByName('load') as THREE.Object3D, t: -1 });
    this.forest();
    this.branches();
    this.slides();
    this.peaks = this.mountains();
    this.lakes = this.water();
    this.meadow();
    this.doors();
    this.traces();
    this.rink();
    this.summit();
    this.home();
    this.story = new SnowballStory(c, this.splashes.puffs, { start: { s: zones.sledge.to - 16, x: -11.5 }, end: zones.snowball.to, height: (s, x) => this.country.height(s, x) });
    this.cap.visible = this.thrown.root.visible = false;
    this.group.add(this.tracks.mesh, this.splashes.puffs.mesh, this.story.group, this.cap, this.thrown.root);
    for (const { root, from, to } of this.stillParts.build()) {
      if (c.quality.shadows) c.shadow.add(root);
      super.still(root, from, to);
    }
    this.finish();
  }

  // ------------------------------------------------------------------------------------- the country

  /** Height of the ice at a way position, or -Infinity where there is no lake. */
  private ice(s: number): number {
    const { lake, shore } = this.land;
    return s > lake.from - 30 && s < lake.to + 40 ? lake.level : s > shore.from ? shore.level : -Infinity;
  }

  /** Is there dry ground, and room for something? */
  private dry(s: number, x: number, radius: number): boolean {
    return this.free(s, x, radius) && this.country.height(s, x) > this.ice(s) + 0.45;
  }

  private forest(): void {
    const { random, zones, land: { lake } } = this;
    const { land: { path, width }, quality } = this.c;
    const wide = (s: number): number => width.call(this.c.land, Math.min(path.length, Math.max(0, s)));
    // On the slopes one shall see far.
    const open = (s: number): number => Math.max(0.82 * within(s, zones.tracks, 24), 0.55 * within(s, { from: zones.ridge.from + 60, to: zones.ridge.to }), 0.45 * within(s, { from: zones.sledge.from, to: zones.snowball.to }));
    const count = Math.round((path.length + 200) * 0.98 * Math.max(0.45, Math.min(1.1, quality.density)));
    for (let i = 0; i < count; i++) {
      const s = random.range(-40, path.length + 150);
      const out = 4 + 168 * random.next() ** 1.35;
      const x = random.pick([-1, 1]) * (wide(s) + out);
      const size = random.range(0.68, 1.15);
      if (random.next() < open(s) * (1 - smooth(26, 70, out)) || !this.dry(s, x, 1.3 * size)) continue;
      // Nothing hides the hut at the end.
      if (s > path.length - 20 && Math.abs(x) < 30) continue;
      this.put(Math.abs(x) > 95 ? SNOWY.spruceFar : random.pick([SNOWY.spruceA, SNOWY.spruceB]), s, x, size, { y: -0.25, far: SNOWY.spruceFar });
    }
    // Small firs, buried to their tips.
    for (let i = 0; i < 260; i++) {
      const s = random.range(-20, path.length + 60);
      const x = random.pick([-1, 1]) * (wide(s) + random.range(2, 34));
      if (this.dry(s, x, 1.4)) this.put(random.pick([SNOWY.firA, SNOWY.firA, SNOWY.firB]), s, x, random.range(0.8, 1.5), { small: true, y: -0.1 });
    }
    for (const [from, to] of [[-40, lake.from - 4], [lake.to + 6, path.length + 40]] as const) this.border(from, to, { models: SNOWY_BORDER, every: 2.6 });
  }

  /** Branches over the way from which the snow comes, and the trees to which they belong. */
  private branches(): void {
    const { random } = this;
    const { land, round } = this.c;
    for (const d of round.ways[0]?.dangers ?? []) {
      const wide = land.width(d.s);
      const side = d.x < 0 ? -1 : 1;
      const inwards = (by: number): number => this.towards(d.s, -side * (Math.PI / 2) + random.range(-by, by));
      if (d.look === 'load') {
        const y = land.ground(d.s) + d.size[0] + d.drop - land.country(d.s);
        const from = side * (wide + 2.2);
        const long = Math.abs(from - d.x) / 5.4;
        for (const [ds, up, k] of [[0, 0.3, 1.18], [-1.6, 1.3, 0.95], [1.7, 0.9, 1]] as const) this.put(SNOWY.bough, d.s + ds, from, [long * 0.8 * k, long * 0.7 * k, long * k], { y: y + up + long, turn: inwards(0.12), small: true });
        this.put(SNOWY.spruceA, d.s + 0.5, side * (wide + 3.6), random.range(1.02, 1.2), { y: -0.3, far: SNOWY.spruceFar });
      } else if (d.look === 'shower') {
        const top = d.y - d.size[2] - land.country(d.s);
        if (Math.abs(d.x) > 3) {
          for (let i = 0; i < 4; i++) this.put(SNOWY.bough, d.s - 1.6 + i * 1.1, side * (wide + 2.4 - (i % 2) * 0.8), [2.1, 1.8, 2.2], { y: top + 10 + (i % 2) * 0.7, turn: inwards(0.16), small: true });
          this.put(SNOWY.spruceA, d.s + 0.4, side * (wide + 4), 1.2, { y: -0.3, far: SNOWY.spruceFar });
        } else {
          this.set(fallenTree(wide + 5, d.id), d.s, 0, 0.06, top + 9.2);
          for (let i = 0; i < 12; i++) this.put(SNOWY.bough, d.s, lerp(-wide - 5, wide + 5, (i + 0.5) / 12), [0.8, 0.8, 0.62], { y: top + 9, turn: this.towards(d.s, i % 2 ? 0.3 : Math.PI - 0.3), small: true });
        }
      }
    }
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
      this.still(root, from, to);
    }
  }

  private mountains(): Range {
    const { random, land: { shore } } = this;
    const { land } = this.c;
    const kinds = [
      { radius: 190, tall: 150, seed: 3, summits: 4 },
      { radius: 150, tall: 172, seed: 11, summits: 3, steep: 1.5 },
      { radius: 230, tall: 128, seed: 23, summits: 5, steep: 1.1 },
      { radius: 130, tall: 118, seed: 31, summits: 2, steep: 1.4 },
    ];
    const { length } = land.path;
    const beside = Array.from({ length: Math.ceil((length + 780) / 185) * 2 }, (_, i) => {
      const s = 120 + Math.floor(i / 2) * 185 + random.range(-50, 50);
      return { s, x: (i % 2 ? 1 : -1) * random.range(330, 520), y: Math.min(land.country(Math.min(s, length)), shore.level + 30) - 14, kind: i, size: random.range(0.8, 1.35), turn: random.range(0, 6.28) };
    });
    // The end of the valley.
    const ahead = ([[620, -90, 1, 1.7], [700, 190, 0, 1.6], [760, 30, 2, 2], [560, 330, 3, 1.5], [540, -330, 0, 1.4]] as const).map(([ds, x, kind, size]) => ({ s: length + ds, x, y: shore.level - 16, kind, size, turn: ds }));
    const range = new Range(land.path, kinds, [...beside, ...ahead]);
    this.group.add(range.group);
    return range;
  }

  private water(): [Lake, Lake] {
    const { land, quality: { mirror } } = this.c;
    const { lake, shore } = this.land;
    const height = (s: number, x: number): number => this.country.height(s, x);
    const holes = land.holes.filter((hole) => hole.from > lake.from && hole.to < lake.to);
    const wide = holes.filter((hole) => hole.right > 900);
    const round_ = holes.filter((hole) => hole.right < 900);
    const both: [Lake, Lake] = [
      new Lake(land, { from: lake.from - 24, to: lake.to + 40, level: lake.level + 0.015, channels: wide, holes: round_, height, mirror }),
      new Lake(land, { from: shore.from, to: shore.to, level: shore.level, channels: [], holes: [], height, mirror, look: { ...ICE, dust: 0.38 } }),
    ];
    for (const each of both) this.group.add(each.group);
    // The open water mirrors only the sky: one mirror image is enough.
    for (const { water } of this.country.waters) (water.mesh.material.uniforms.uMirror as THREE.IUniform).value = 0;
    round_.forEach((hole, i) => this.still(this.placed(holeMarks(i), (hole.from + hole.to) / 2, (hole.left + hole.right) / 2, lake.level), hole.from, hole.to));
    return both;
  }

  // -------------------------------------------------------------------------------- what stands there

  /** Neighbours that never move are drawn as one. */
  protected override still(root: THREE.Object3D, from: number, to: number): void {
    if (!this.stillParts.take(root, from, to)) super.still(root, from, to);
  }

  /** Puts something at a real height. `turn` 0 looks back along the way. */
  private placed(what: THREE.Object3D, s: number, x: number, y: number, turn = 0): THREE.Object3D {
    this.point(s, x, y, what.position);
    what.rotation.y = this.towards(s, turn);
    if (this.c.quality.shadows) this.c.shadow.add(what);
    return what;
  }

  /** Puts something on the ground for good. */
  private set(what: THREE.Object3D, s: number, x: number, turn = 0, y = 0): void {
    this.still(this.placed(what, s, x, this.country.height(s, x) + y, turn), s - 12, s + 12);
  }

  private railing(from: number, to: number, x: (s: number) => number, seed: number): void {
    const origin = this.at(from, x(from)).clone();
    const points = Array.from({ length: Math.round((to - from) / 2.7) + 1 }, (_, i) => this.at(from + i * 2.7, x(from + i * 2.7), 0, new THREE.Vector3()).sub(origin).toArray() as [number, number, number]);
    const g = fence(points, seed);
    g.position.copy(origin);
    if (this.c.quality.shadows) this.c.shadow.add(g);
    this.still(g, from, to);
  }

  /** The feeder with the deer. */
  private meadow(): void {
    const { edge, feeder: stop } = this.zones;
    const s = stop.from + 27;
    this.set(feeder(), s, -11.5, 0.7);
    for (const [ds, x, turn, size] of [[-3.6, -13.7, -1.2, 1], [2.4, -14.5, 2.2, 0.92], [4.6, -11.9, 2.6, 0.72]] as const) this.life.deer(s + ds, x, turn, size);
    this.railing(edge.from + 3, edge.from + 58, (at) => 12.4 + Math.sin(at * 0.1) * 0.8, 1);
    this.railing(edge.from + 140, edge.to + 14, (at) => -12.6 + Math.sin(at * 0.1) * 0.8, 2);
    this.set(signpost([{ turn: 0.4, color: '#f58a1f' }, { turn: 2.6, color: '#1f3a7a' }]), edge.from + 21, -11.8, 0.4);
    for (const [ds, x, y] of [[-0.6, -10.6, 4.9], [0.9, -12.2, 4.95], [0.1, -10.2, 4.75]] as const) this.life.bird(s + ds, x, y, ds * 2);
    this.life.bird(edge.from + 21, -11.8, 3.35, 0.4);
    for (const [at, x] of [[11.1, 12.9], [27.3, 12.65], [30, 12.55]] as const) this.life.bird(edge.from + at, x, 1.72, at);
  }

  /** What belongs to the doors of the people. */
  private doors(): void {
    const { zones, den } = this;
    const at = (zone: Zone, ds: number): number => zone.from + ds;
    this.set(digging(), at(zones.cache, 26), -11.2, 0.3);
    this.set(patient(), at(zones.surgery, 25), -10.6, 0.5);
    this.set(rocks(2, 4.6), at(zones.lynx, 27), 12.4, -0.4);
    this.set(rocks(5, 3.4), at(zones.lynx, 21), -12.6, 0.8);
    const { root, steam } = teaStall();
    this.group.add(this.placed(root, at(zones.rink, 30), -12.2, this.land.lake.level, 0.62));
    this.steam.push(steam);
    this.set(leafBed(), at(zones.bedroom, 26), 10.2, -0.55);
    const s = at(zones.marmot, 28);
    // The ground falls away behind it: the door stands on the higher side.
    this.group.add(this.placed(den.root, s, 11.4, this.country.height(s - 2, 9.6) + 0.02, -0.6));
    den.root.updateMatrixWorld(true);
    this.homes.push({ root: den.root, s, ahead: 330 });
    this.lamp(den.lamp.clone().applyMatrix4(den.root.matrixWorld), '#ffb04a', 9, 0.6, 0.12, 1);
    // Hares and birds on the way.
    this.life.hare(zones.tracks, [[222, 13], [226, 6], [240, 3], [262, 7], [286, 12], [310, 30]], 0.55, 'hare');
    this.life.hare(zones.edge, [[136, 9], [150, 4], [168, 7], [186, 13], [204, 26]], 0.3);
    this.life.hare(zones.loads, [[244, 9], [252, 3], [262, 7], [290, -4], [304, -14], [316, -30]], 0.7);
    this.life.hare(zones.bedroom, [[14, -8], [22, -11], [38, -14], [56, -30]], 1);
    for (const [ds, x, y, turn] of [[26, 10.4, 2.1, 0.4], [26.6, 9.4, 1.9, -0.6]] as const) this.life.bird(at(zones.bedroom, ds), x, y, turn);
    for (const [ds, x] of [[121, 5.6], [122.6, 6.8], [131, 4.4]] as const) this.life.bird(at(zones.gorge, ds), x, 0.02, ds);
  }

  /** Footprints and runners, and where they lead. */
  private traces(): void {
    const { zones } = this;
    const ground = (s: number, x: number, out: THREE.Vector3): THREE.Vector3 => this.at(s, x, 0, out);
    const from = ({ from: start }: Zone, line: readonly (readonly [number, number])[]): (readonly [number, number])[] => line.map(([at, x]) => [start + at, x] as const);
    this.group.add(
      footprints([
        { kind: 'paw', line: from(zones.edge, [[2, 5], [16, 4.2], [34, 7.5], [58, 8]]) },
        { kind: 'deer', line: from(zones.edge, [[62, -14], [80, -5], [104, 7], [150, 6], [176, -6]]) },
        { kind: 'hare', line: from(zones.edge, [[136, 9], [150, 4], [168, 7], [186, 12]]) },
      ], ground),
      footprints([
        // These lead to something that lies behind the rock.
        { kind: 'fox', line: from(zones.tracks, [[2, -1.4], [12, -4.6], [22, -7.6], [32, -7.8], [37, -10], [38.4, -12.6]]) },
        { kind: 'hare', line: from(zones.tracks, [[8, 8], [26, 10], [46, 5], [70, 11], [100, 12]]) },
        { kind: 'hare', line: from(zones.tracks, [[222, 6], [240, 3], [262, 7], [286, 4]]) },
        { kind: 'deer', line: from(zones.tracks, [[214, -9], [236, -6], [262, -11], [284, -9]]) },
      ], ground),
      footprints([
        { kind: 'paw', line: from(zones.loads, [[2, 3], [30, -6], [70, 8], [100, 7]]) },
        { kind: 'fox', line: from(zones.loads, [[240, -3], [262, 7], [290, -4]]) },
      ], ground),
      footprints([
        { kind: 'boot', line: from(zones.snowmen, [[30, 11], [46, 3], [62, -4], [78, 2], [96, 8], [120, 2], [150, -6], [190, 4]]), size: 1 },
        { kind: 'boot', line: from(zones.snowmen, [[28, 13], [50, -2], [70, 6], [90, -1], [108, 1]]), size: 0.8, step: 1.2 },
        { kind: 'paw', line: from(zones.snowmen, [[60, 0], [100, 5], [140, -3], [176, 2], [190, -3], [200, 4]]) },
        { kind: 'fox', line: from(zones.bedroom, [[2, 4], [14, 5], [22, 7]]) },
      ], ground),
      grooves(from(zones.sledge, [[0, 0], [24, 0], [40, 3.4], [58, -3.4], [76, 3], [100, 0], [130, -3.4], [150, 0], [176, 2], [224, 0]]), 0.95, ground),
      grooves(from(zones.snowball, [[0, 0], [28, 0], [42, 3.4], [62, 0], [83, -3.4], [102, 0], [144, 0], [159, 3.6], [174, -3.6], [200, 0], [262, 0]]), 0.95, ground),
      footprints([{ kind: 'boot', line: [...from(zones.landing, [[40, -5], [70, -4]]), ...from(zones.cabin, [[10, -3], [40, -4], [84, -2], [116, 0]])], size: 0.7, step: 1 }], ground),
    );
  }

  private rink(): void {
    const middle = this.zones.rink.from + 17;
    const origin = this.point(middle, 0, this.land.lake.level).clone();
    const spots = ([[-15, -13], [-2, -15.4], [12, -15], [24, -13], [24, 13], [12, 15], [-2, 15.4], [-15, 13]] as const).map(([ds, x]) => this.point(middle + ds, x, origin.y, new THREE.Vector3()).sub(origin));
    const root = garland(spots, [3]);
    root.position.copy(origin);
    if (this.c.quality.shadows) this.c.shadow.add(root);
    this.still(root, middle - 20, middle + 30);
  }

  /** The home of the marmot, and the sledge that he does not need until spring. */
  private summit(): void {
    const { marmot } = this.zones;
    this.group.add(this.placed(this.lent, marmot.from + 26, -4.6, this.country.height(marmot.from + 26, -4.6), 0.5));
    this.railing(marmot.from + 2, marmot.to + 6, () => 16.5, 5);
  }

  /** The hut on the shore. */
  private home(): void {
    const { hut: { root, lamps }, zones } = this;
    const { land } = this.c;
    const { length } = land.path;
    root.scale.setScalar(1.12);
    this.group.add(this.placed(root, length + 9, -1.5, land.ground(length), 0.12));
    // From the top of the mountain one sees both huts on the shore.
    this.homes.push({ root, s: length + 9, ahead: length + 9 - zones.ridge.to + 40 });
    root.updateMatrixWorld(true);
    for (const at of lamps) this.lamp(at.clone().applyMatrix4(root.matrixWorld), '#ffb04a', 12, 0.7, 0.12, 1.2);
    this.railing(zones.cabin.from - 30, length - 4, (at) => 13 + Math.sin(at * 0.07), 7);
    // One sees another hut on the shore while she rides down.
    const { shore } = this.land;
    const far = zones.sledge.from + 206;
    let x = 40;
    while (x < 110 && this.country.height(far, x) > shore.level + 1.2) x += 1;
    this.neighbour.root.scale.setScalar(1.7);
    this.group.add(this.placed(this.neighbour.root, far, x, shore.level + 1, -0.9));
    this.homes.push({ root: this.neighbour.root, s: far, ahead: far - zones.ridge.to + 40 });
    this.set(signpost([{ turn: 0.2, color: '#f58a1f' }]), length - 6, -9.5, 0.2);
    for (const [ds, x, y] of [[-6, -9.5, 3.35], [-2.2, 13, 1.7], [-7.6, 13, 1.7]] as const) this.life.bird(length + ds, x, y, ds);
  }

  // -------------------------------------------------------------------------------- while it runs

  override update(dt: number, round: Round, camera: THREE.PerspectiveCamera): void {
    super.update(dt, round, camera);
    const { zones, lakes, spot } = this;
    const { s, x, y } = round.body;
    this.splashes.update(round);
    this.tracks.update(s, x, round.body.mode === 'ground' && !round.body.on && !round.riding && this.ice(s) < y - 0.3);
    this.peaks.update(s);
    for (const { root, s: at, ahead } of this.homes) root.visible = at > s - 90 && at < s + ahead;
    lakes[0].group.visible = s > zones.lynx.from - 60 && s < zones.snowmen.from + 20;
    lakes[1].group.visible = s > zones.ridge.from + 60;
    for (const { solid, root } of this.cracks) root.visible = solid.worn >= 0;
    this.life.update(dt, round.clock, s, this.point(s, x, y, spot));
    this.gather(dt);
    this.watch(dt);
    this.shaking = Math.max(this.shaking, this.story.update(dt, s));
    this.drift(dt, round);
  }

  /** The camera shows what is behind her, for so many seconds. */
  private lookBack(long: number): void {
    if (!this.c.gentle) this.back = { t: 0, long };
  }

  private watch(dt: number): void {
    const { back } = this;
    back.t += dt;
    this.turned = smooth(0, 0.35, back.t) * (1 - smooth(0.35 + back.long, 0.85 + back.long, back.t));
  }

  /** The first landing shakes the snow off a bough, and after a while new snow has gathered. */
  private gather(dt: number): void {
    for (const pile of this.piles.values()) {
      if (pile.t < 0) continue;
      pile.t += dt;
      const { t, mesh } = pile;
      const flies = t < 0.7;
      mesh.visible = flies || t > 14;
      mesh.position.y = flies ? 5 * t - 16 * t * t : 0;
      mesh.scale.setScalar(flies ? 1 : Math.max(0.01, smooth(14, 16, t)));
      if (t > 16) pile.t = -1;
    }
  }

  /** Into the snowdrift: only her cap looks out, and the sledge has gone on without her. */
  private drift(dt: number, round: Round): void {
    const { cap, thrown, spot, zones: { landing } } = this;
    const { body, clock } = round;
    cap.visible = round.hidden && body.s > landing.from - 6 && body.s < landing.from + 40;
    if (cap.visible) {
      // She burrows through it.
      this.stir -= dt * Math.hypot(body.vs, body.vx);
      if (this.stir < 0) {
        this.stir = 0.9;
        this.splashes.puffs.burst({ position: this.point(body.s, body.x, this.country.height(body.s, body.x) + DRIFT - 0.1), count: 5, size: 0.7, radius: 0.5, spread: 2.4, up: 3, life: 0.9, gravity: 7 });
      }
      this.point(body.s, body.x, this.country.height(body.s, body.x) + DRIFT + 0.06 + 0.07 * Math.sin(clock * 9), cap.position);
      cap.rotation.set(-0.12, this.towards(body.s, Math.PI) + 0.4 * Math.sin(clock * 2.1), 0.1 * Math.sin(clock * 3.3), 'YXZ');
    }
    if (thrown.t < 0) return;
    thrown.t += dt;
    const t = Math.min(thrown.t, 0.85);
    const [s, x] = [thrown.s + 15 * t, thrown.x + 7 * t];
    this.point(s, x, Math.max(this.country.height(s, x) + 0.5, thrown.y + 6 * t - 16 * t * t), spot);
    thrown.root.position.copy(spot);
    thrown.root.rotation.set(-1.06 * t, this.towards(s, 0.6 * t), 1.3 * t, 'YXZ');
    thrown.root.visible = body.s < thrown.s + 120;
  }

  override before(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const lake = this.lakes.find((each) => each.group.visible);
    if (!lake || this.c.quality.mirror === 0) return;
    // Whatever is far from her would not be seen in the ice.
    const { s } = this.c.round.body;
    const away = [...this.hunters, ...this.pieces.all.filter(({ solid }) => Math.abs(solid.s - s) > 45).map(({ root }) => root)].filter((root) => root.visible);
    for (const root of away) root.visible = false;
    this.trees.mirror(true);
    lake.mirror(renderer, scene, camera);
    this.trees.mirror(false);
    for (const root of away) root.visible = true;
  }

  override cue(name: string): void {
    this.life.cue(name);
    if (name === 'back') this.lookBack(0.35);
  }

  override event(event: RoundEvent, round: Round): void {
    super.event(event, round);
    const { zones, c } = this;
    const { s, x, y } = round.body;
    switch (event.type) {
      case 'jump': {
        const piece = event.bounce ? this.pieces.all.find(({ solid, kick }) => solid.look === 'bough' && kick === 1) : undefined;
        const pile = piece && this.piles.get(piece.solid);
        if (!pile || pile.t >= 0) break;
        pile.t = 0;
        this.splashes.puffs.burst({ position: this.point(s, x, y + 0.4), count: 34, size: 0.8, radius: 1.4, spread: 6, up: 5, life: 1.2, gravity: 7 });
        c.sound('snow_thud', { gain: 0.6 });
        break;
      }
      case 'ride':
        this.lent.visible = !event.on && s < zones.sledge.from;
        if (event.on) c.sound('sledge_start');
        if (!event.on && s > zones.landing.from - 5) Object.assign(this.thrown, { t: 0, s, x, y });
        break;
      case 'chase':
        if (event.phase === 'end') this.story.finish(s);
        else if (event.phase === 'start') {
          this.story.loosen();
          this.lookBack(1.1);
        }
        break;
      default:
        break;
    }
  }

  override dispose(): void {
    super.dispose();
    for (const lake of this.lakes) lake.dispose();
    this.peaks.dispose();
    this.splashes.dispose();
    this.tracks.dispose();
    this.story.dispose();
    for (const powder of [...this.steam, this.den.smoke, this.hut.smoke, this.neighbour.smoke]) powder.dispose();
  }
}
