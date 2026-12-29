import * as THREE from 'three';

import { smooth } from '../../../core/noise';
import type { Round } from '../../../round/round';
import type { RoundEvent } from '../../../round/types';
import { SeaOfClouds } from '../clouds';
import { Range } from '../mountains';
import type { Piece } from '../pieces';
import type { Powder } from '../powder';
import type { RoundContext, RoundMood } from '../scenery';
import { bough, join, lerp, part, tone, type Vec } from '../shapes';
import { footprints, OwnTracks } from '../snow-marks';
import { PEAKS, WINTER } from '../winter';
import { Birds } from '../winter-beasts';
import { Splashes } from '../winter-dangers';
import { fence, type Hut, logHut, signpost } from '../winter-houses';
import { snowshoes } from '../winter-props';
import { winterTrees } from '../winter-trees';
import { Avalanche } from './cable-avalanche';
import { banks, cableHills, cablePlaces, HEIGHTS, MASSIFS, massifs } from './cable-country';
import { CABLE_DANGERS, CABLE_SWITCHES, overhang } from './cable-dangers';
import { Eagle } from './cable-eagle';
import { type Bay, bay, front, HALL, mouth } from './cable-engine';
import { CableLand } from './cable-land';
import { cabin, cablePieces, CLOUDS, hanger, METALS, ROPE } from './cable-pieces';
import { belfry, type Built, bullwheel, chapel, flags, glacier, iceDoor, observatory, station, summitCross } from './cable-places';
import { slideBand } from './snow-places';

/**
 * Round 8: a clear day high above a sea of clouds. An old red cabin, pylons on pinnacles of rock, a chapel, an observatory, the engine house, and
 * the summit, from which everything comes down again a little faster than planned.
 */

/** A golden sun low above the clouds. */
const GOLDEN: RoundMood = {
  ...PEAKS,
  moon: '#ffd08a',
  moonPower: 1.56,
  hazeMoon: '#4a3416',
  hazeLow: '#c3d3f4',
  sun: [32, 21],
  sky: { ...PEAKS.sky, sun: '#ffe3ac', sunSize: 0.05, cloud: '#fff0de', horizon: '#cfdcf4', clouds: 0.2 } as RoundMood['sky'],
  grade: { ...PEAKS.grade, bloom: 0.22, rays: 0.38, contrast: 1.15 },
};
/** In the engine house: lamps, fire and the light of tall windows. */
const INDOORS: RoundMood = { ...PEAKS, ambientTop: '#8a7a78', ambientBottom: '#7a5a44', moon: '#ffd6a0', moonPower: 0.7, haze: 0.002, mist: 0, exposure: 1.3, grade: { ...PEAKS.grade, bloom: 0.4, vignette: 0.36 } };
/** Light from the side: every wave in the snow has a shadow. */
const FLIGHT: RoundMood = { ...GOLDEN, sun: [78, 25] };
/** After it: everything is muffled, and fine snow hangs in the air. */
const STILL: RoundMood = { ...PEAKS, haze: 0.0042, hazeLow: '#d3e2f8', hazeHigh: '#9cc0ee', sun: [48, 26], exposure: 1.16, grade: { ...PEAKS.grade, saturation: 1.04 } };

export class CableScenery extends CableLand {
  private readonly sea: SeaOfClouds;
  private readonly peaks: Range;
  private readonly splashes: Splashes;
  private readonly birds = new Birds();
  private readonly tracks = new OwnTracks((s, x, out) => this.at(s, x, 0, out));
  private readonly avalanche: Avalanche;
  private readonly hut: Hut = logHut({ seed: 6 });
  private readonly summit: Hut = logHut({ seed: 9 });
  private readonly smoke: Powder[] = [];
  private readonly wheels: { mesh: THREE.Object3D; period: number; flat: number }[] = [];
  private readonly cogs: { mesh: THREE.Object3D; speed: number; s: number }[] = [];
  private readonly bells: THREE.Object3D[] = [];
  private readonly bunting: THREE.Object3D[] = [];
  private readonly belts: { slats: THREE.Object3D; speed: number }[];
  /** Small cabins on a line far away. */
  private readonly traffic: { root: THREE.Object3D; t: number }[] = [];
  private readonly eagles = [new Eagle(1.5), new Eagle(1.3)];
  /** Houses with smoke. */
  private readonly homes: { root: THREE.Object3D; s: number }[] = [];
  private back = { t: 9, long: 0 };
  private ringing = 9;
  private gusty = false;
  private readonly spot = new THREE.Vector3();

  constructor(c: RoundContext) {
    winterTrees(c.assets);
    const zones = cablePlaces(c);
    const { land } = c;
    const start = land.ground(zones.ride.from);
    /** The second cable of the ride: a straight line above all small cabins. */
    const rope = (s: number): number => start + 24.6 + (s - zones.ride.from - 174) * 0.088;
    super(c, {
      country: HEIGHTS,
      season: WINTER,
      climate: { snow: true },
      answers: 'winter',
      hills: cableHills(c, zones),
      pieces: cablePieces(rope),
      dangers: CABLE_DANGERS,
      switches: CABLE_SWITCHES,
      covers: { overhang },
      door: iceDoor,
      raptor: () => new Eagle(),
      chasers: { avalanche: () => ({ root: new THREE.Group(), climbs: false, update: () => undefined, dispose: () => undefined }) },
      wear: (_who, root) => snowshoes(root),
      moods: { all: GOLDEN, engine: INDOORS, slope: FLIGHT, cliff: FLIGHT, leap: { ...FLIGHT, sun: [84, 27] }, hush: STILL, rescue: { ...STILL, haze: 0.0024 } },
      weather: [['snow', 0.3]],
    }, zones);
    this.splashes = new Splashes(c.round.ways[0] as (typeof c.round.ways)[number], c.sound);
    this.belts = this.pieces.all.flatMap(({ solid, root }: Piece) => (solid.look === 'drivebelt' ? [{ slats: root.getObjectByName('slats') as THREE.Object3D, speed: solid.belt?.s ?? 0 }] : []));
    for (const { slats } of this.belts) slats.matrixAutoUpdate = true;
    const places = massifs(c, this.random);
    this.peaks = new Range(land.path, MASSIFS, places, 1500, 420);
    this.sea = new SeaOfClouds(land.path, CLOUDS + 5, { light: '#fff6ea', dark: '#d6dcf4' }, banks(c, places, this.random));
    this.group.add(this.peaks.group, this.sea.group);
    this.nature();
    this.valley();
    this.cables(rope);
    this.crest();
    this.chairs();
    this.machines();
    this.top();
    this.home();
    this.distance();
    const edge = zones.leap.from + 1;
    this.avalanche = new Avalanche(c, this.splashes.puffs, { from: zones.slope.from, edge, below: land.ground(zones.leap.to - 4), height: (s, x) => this.packed(s, x) });
    this.group.add(this.splashes.puffs.mesh, this.tracks.mesh, this.birds.group, this.avalanche.group, ...this.eagles.map((eagle) => eagle.root));
    this.joinStills();
    this.finish();
  }

  // ------------------------------------------------------------------------------------- helpers

  private building({ root, lamps }: Built, s: number, x: number, turn = 0, y = 0, reach = 20): void {
    this.placed(root, s, x, this.country.height(s, x) + y, turn);
    root.updateMatrixWorld(true);
    for (const at of lamps) this.lamp(at.clone().applyMatrix4(root.matrixWorld), '#ffb04a', 11, 0.55, 0.1, 1);
    this.still(root, s - reach, s + reach);
  }

  private cabinOf({ root, smoke, lamps }: Hut, s: number, x: number, turn: number, size: number): void {
    root.scale.setScalar(size);
    this.group.add(this.shaded(this.placed(root, s, x, this.country.height(s, x), turn)));
    this.homes.push({ root, s });
    root.updateMatrixWorld(true);
    for (const at of lamps) this.lamp(at.clone().applyMatrix4(root.matrixWorld), '#ffb04a', 12, 0.6, 0.12, 1.1);
    this.smoke.push(smoke);
  }

  /** A cable through several places (way position, to the right, real height). */
  private line(places: readonly Vec[], thick = 0.07): void {
    const [from] = places[0] as Vec;
    const [to] = places[places.length - 1] as Vec;
    const origin = this.point(from, 0, 0).clone();
    const points: Vec[] = [];
    places.forEach(([s, x, y], i) => {
      const next = places[i + 1];
      const steps = next ? Math.max(1, Math.ceil(Math.abs(next[0] - s) / 9)) : 1;
      for (let k = 0; k < (next ? steps : 1); k++) {
        const t = k / steps;
        points.push(this.point(next ? lerp(s, next[0], t) : s, next ? lerp(x, next[1], t) : x, next ? lerp(y, next[2], t) : y, this.v).sub(origin).toArray() as [number, number, number]);
      }
    });
    const mesh = part(bough(points, () => thick, (_t, _a, _p, out) => out.copy(METALS.DARK), { sides: 6, rows: points.length * 2, rough: 0 }), 'metal');
    mesh.position.copy(origin);
    this.still(mesh, from, to);
  }

  // -------------------------------------------------------------------------------- what grows there

  // ------------------------------------------------------------------------------------- the stations

  private valley(): void {
    const { zones } = this;
    this.set(signpost([{ turn: 0.3, color: '#f58a1f' }, { turn: 2.7, color: '#1f3a7a' }]), 14, 8.6, -0.3);
    const rail = (from: number, to: number, x: number, seed: number): void => {
      const origin = this.at(from, x).clone();
      const g = fence(Array.from({ length: Math.round((to - from) / 2.7) + 1 }, (_, i) => this.at(from + i * 2.7, x, 0, new THREE.Vector3()).sub(origin).toArray() as [number, number, number]), seed);
      g.position.copy(origin);
      this.still(g, from, to);
    };
    rail(2, 92, 13.4, 3);
    rail(152, 186, 12.6, 4);
    // The hall from which the red cabin starts.
    const s = zones.ride.from + 9;
    this.building(station(9.6, 32, 9.6, 1), s, 0, 0, 0, 44);
    for (const [ds, x, y] of [[-1, 13.4, 1.7], [4, 13.4, 1.7], [60, 13.4, 1.7]] as const) this.birds.add(this.at(20 + ds, x, y, new THREE.Vector3()), ds);
    this.group.add(footprints([{ kind: 'boot', line: [[4, 5], [40, 6.4], [66, 4], [92, 5]] }, { kind: 'hare', line: [[60, -9], [74, -4], [90, -8]] }, { kind: 'fox', line: [[zones.crest.from + 58, -4], [zones.crest.from + 80, -3], [zones.crest.from + 118, -4]] }], (at, x, out) => this.at(at, x, 0, out)));
  }

  /** Cables above the ride, and the pylons that carry them. */
  private cables(rope: (s: number) => number): void {
    const { from } = this.zones.ride;
    const car = this.c.land.solids.find((solid) => solid.look === 'cablecar');
    if (!car?.call) return;
    const up = (s: number): number => car.top + ROPE.car + 0.32 + ((s - car.s) * (car.call?.y ?? 0)) / (car.call?.s ?? 1);
    for (const x of [-0.28, 0.28]) this.line([[from + 4, x, up(from + 4)], [from + 160, x, up(from + 160)]], 0.09);
    for (const x of [-0.24, 0.24]) this.line([[from + 168, x, rope(from + 168)], [from + 282, x, rope(from + 282)]], 0.08);
    // Where a beam reaches across the way there is a pylon beside it.
    for (const at of [65, 117]) this.mast(from + at, up(from + at) + 0.5, 6.4);
    for (const at of [174, 280]) this.mast(from + at, rope(from + at) + 0.5, 7.6);
    this.building(station(9, 14, 10, 2), from + 153, 0, 0, 0, 24);
  }

  /** A gate of iron: two legs down to the clouds, and a beam across the way at the height of the cable. */
  private mast(s: number, y: number, half: number): void {
    const { IRON } = METALS;
    const color = tone('#5f7a74');
    const foot = Math.max(CLOUDS - 6, Math.min(this.country.height(s, -half - 2), this.country.height(s, half + 2)) - 1) - y;
    const g = new THREE.Group();
    const bars: THREE.BufferGeometry[] = [];
    const add = (a: Vec, b: Vec, r: number, paint = color): void => void bars.push(bough([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b], () => r, (_t, _a, _p, out) => out.copy(paint), { sides: 6, rows: 3, rough: 0 }));
    for (const side of [-1, 1]) {
      const at = (t: number, dz: number): Vec => [side * (half + 2.6 * t), foot * t, dz * (0.7 + 1.7 * t)];
      const steps = Math.max(3, Math.round(-foot / 5));
      for (const dz of [-1, 1]) add(at(0, dz), at(1, dz), 0.19);
      for (let i = 0; i < steps; i++) {
        add(at(i / steps, -1), at((i + 1) / steps, 1), 0.08);
        add(at(i / steps, 1), at((i + 1) / steps, -1), 0.08);
        add(at((i + 1) / steps, -1), at((i + 1) / steps, 1), 0.08);
      }
    }
    for (const dz of [-0.7, 0.7]) add([-half - 0.6, 0, dz], [half + 0.6, 0, dz], 0.2);
    for (let i = 0; i < 6; i++) add([lerp(-half, half, i / 6), 0, i % 2 ? 0.7 : -0.7], [lerp(-half, half, (i + 1) / 6), 0, i % 2 ? -0.7 : 0.7], 0.08);
    for (const x of [-0.26, 0.26]) add([x, 0, 0], [x, -0.62, 0], 0.1, IRON);
    const iron = part(join(bars), 'metal');
    g.add(iron);
    this.still(this.placed(g, s, 0, y), s - 6, s + 6);
  }

  private crest(): void {
    const { zones } = this;
    const terrace = zones.terrace.from + 30;
    this.cabinOf(logHut({ seed: 3, post: false }), terrace, -14.5, 0.75, 0.86);
    const at = zones.chapel.from + 30;
    this.building(chapel(), at, -12.4, 0.62);
    // Flags from the chapel to the rocks and across the way.
    const from = zones.chapel.from;
    const high = (s: number, x: number, y: number): THREE.Vector3 => this.at(s, x, y, new THREE.Vector3());
    for (const [a, b, seed] of [[high(from + 29, -9.6, 8.6), high(from + 37, 9.5, 5.2), 1], [high(from + 29, -9.6, 8.6), high(from + 8, -10.5, 4.4), 2], [high(from + 37, 9.5, 5.2), high(from + 14, 11.5, 4.4), 3]] as const) {
      const line = this.shaded(flags(a, b, 1.1, seed));
      this.group.add(line);
      this.bunting.push(line);
    }
    this.posts([[from + 37, 9.5, 5.3], [from + 8, -10.5, 4.5], [from + 14, 11.5, 4.5]]);
    // The hanging bridge: ropes at both sides of its boards.
    this.bridge();
    this.building(observatory(), zones.dome.from + 32, -13, 0.62);
    this.set(signpost([{ turn: 0.5, color: '#3f5f9a' }]), zones.dome.from + 12, -9.6, 0.4);
  }

  private posts(places: readonly Vec[]): void {
    for (const [s, x, high] of places) this.set(part(bough([[0, -0.6, 0], [0.04, high / 2, 0], [0, high, 0]], () => 0.11, (_t, _a, _p, out) => out.copy(tone('#8a5f3e')), { sides: 7, rows: 6, rough: 0.05 }), 'bark', 'still'), s, x, 0, 0, 5);
  }

  private bridge(): void {
    const { from } = this.zones.bridge;
    const base = this.c.land.ground(from);
    const [a, b] = [from + 20, from + 112];
    const hang = (s: number): number => base - 5 * (1 - ((s - (a + b) / 2) / ((b - a) / 2)) ** 2);
    const steps = Array.from({ length: 21 }, (_, i) => lerp(a - 1.5, b + 1.5, i / 20));
    for (const x of [-2.2, 2.2]) for (const [high, thick] of [[-0.14, 0.09], [1.5, 0.08]] as const) this.line(steps.map((s): Vec => [s, x, hang(s) + high + (s < a || s > b ? 0.2 : 0)]), thick);
    // Short ropes from the railing down to the boards.
    for (let start = a; start < b; start += 23) {
      const origin = this.point(start, 0, hang(start)).clone();
      const cords: THREE.BufferGeometry[] = [];
      for (let s = start; s < Math.min(b, start + 23); s += 1.45) for (const x of [-2.2, 2.2]) {
        const p = this.point(s, x, hang(s) - 0.1, new THREE.Vector3()).sub(origin);
        cords.push(bough([[p.x, p.y, p.z], [p.x, p.y + 0.8, p.z], [p.x, p.y + 1.6, p.z]], () => 0.028, (_t, _a, _p, out) => out.copy(tone('#d9c08a')), { sides: 4, rows: 3, rough: 0 }));
      }
      const mesh = part(join(cords), 'cloth');
      mesh.position.copy(origin);
      this.still(mesh, start, start + 23);
    }
    this.posts([[a - 1.4, -2.2, 2.2], [a - 1.4, 2.2, 2.2], [b + 1.6, -2.2, 2.2], [b + 1.6, 2.2, 2.2]]);
  }

  /** The wheels of the lift, and the cable for the seats. */
  private chairs(): void {
    const { zones: { halfway }, c: { land } } = this;
    const seats = land.solids.filter((solid) => solid.look === 'chair');
    const middles = new Map<number, (typeof seats)[number]>();
    for (const seat of seats) if (seat.wheel) middles.set(Math.round(seat.s), seat);
    for (const { s, top, wheel } of middles.values()) {
      if (!wheel) continue;
      const { root, wheel: mesh } = bullwheel(wheel.radius, top - CLOUDS + 4);
      this.group.add(this.shaded(this.placed(root, s, 0, top)));
      this.wheels.push({ mesh, period: wheel.period, flat: wheel.flat ?? 1 });
    }
    const rows = seats.filter((seat) => !seat.wheel);
    const [first, last] = [rows[0], rows[rows.length - 1]];
    if (first && last) for (const x of [-2, 2]) this.line([[first.s - 8, x, first.top + ROPE.chair + 0.2], [last.s + 9, x, last.top + ROPE.chair + 0.2]], 0.08);
    this.building(station(8.6, 14, 9.4, 4), halfway.from + 2, 0, 0, 0, 20);
  }

  /** The engine house: bays along the way, and a chimney through the rock. */
  private machines(): void {
    const { zones: { engine }, c: { land } } = this;
    const from = engine.from + 11;
    const count = Math.floor((engine.from + 124 - from) / HALL.bay);
    this.set(front(), from, 0, 0, 0, 16);
    const add = (made: Bay, s: number): void => {
      this.placed(made.root, s, 0, land.ground(s));
      made.root.updateMatrixWorld(true);
      for (const at of made.lamps) this.lamp(at.clone().applyMatrix4(made.root.matrixWorld), '#ffa84a', 17, 1.15, 0.1, 1.5);
      for (const { mesh, speed } of made.cogs) {
        this.cogs.push({ mesh, speed, s });
        // Everything else in the bay stands still.
        this.group.attach(mesh);
      }
      this.still(made.root, s, s + HALL.bay);
    };
    for (let i = 0; i < count; i++) {
      const s = from + i * HALL.bay;
      const shaft = land.holes.some((hole) => hole.look === 'deep' && s + HALL.bay > hole.from + 1 && s < hole.to - 1);
      add(bay(i, land.ground(s + HALL.bay) - land.ground(s), !shaft), s);
    }
    const end = from + count * HALL.bay;
    add(bay(count, 0, true, false), end);
    this.still(this.placed(mouth(6.4, 10, 13.72), end + 5, 0, land.ground(engine.from + 140) + 0.7), end - 4, end + 14);
  }

  private top(): void {
    const { zones } = this;
    const frame = belfry();
    this.group.add(this.placed(this.shaded(frame.root), zones.bells.from + 31, -11.5, this.country.height(zones.bells.from + 31, -11.5) - 0.2, 0.6));
    this.bells.push(...frame.bells);
    const s = zones.summit.from;
    this.cabinOf(this.summit, s + 33, -16.5, 0.72, 0.95);
    this.set(summitCross(), s + 40, 10.6, -0.3);
    this.set(signpost([{ turn: 0.2, color: '#f58a1f' }, { turn: 1.6, color: '#1f3a7a' }, { turn: 2.9, color: '#c9281f' }]), s + 11, 9.6, -0.2);
    const [a, b] = [this.at(s + 40, 10.6, 5.6, new THREE.Vector3()), this.at(s + 31, -12, 7.6, new THREE.Vector3())];
    const line = flags(a, b, 1.4, 7);
    this.group.add(line);
    this.bunting.push(line);
    this.piste();
    // The slide on the slope.
    const { land } = this.c;
    const run = land.solids.filter((solid) => solid.look === 'slide').sort((one, two) => one.s - two.s);
    if (run.length > 0) {
      const { root, from, to } = slideBand(run, (at) => land.ground(at), (at, x, y, out) => this.point(at, x, y, out));
      this.still(root, from, to);
    }
  }

  private home(): void {
    const { length } = this.c.land.path;
    this.cabinOf(this.hut, length + 8, -1, 0.1, 1.1);
    this.set(signpost([{ turn: 0.2, color: '#d3352a' }]), length - 7, -9, 0.2);
    for (const [ds, x, y] of [[-7, -9, 3.3]] as const) this.birds.add(this.at(length + ds, x, y, new THREE.Vector3()), 0.4);
  }

  /** What one sees far away: old ice between the mountains, and a second cable car. */
  private distance(): void {
    const { zones, c: { land } } = this;
    for (const [s, x, y, turn, wide, long, drop, seed] of [
      [zones.crest.to + 330, -300, 96, -0.5, 46, 420, 120, 1],
      [zones.chairs.to + 330, 290, 130, 0.5, 52, 460, 150, 2],
      [zones.summit.to + 380, -240, 118, -0.35, 60, 480, 140, 3],
      [zones.ride.from + 420, 260, 84, 0.6, 40, 360, 106, 4],
    ] as const) {
      const ice = glacier(wide, long, drop, seed);
      this.point(Math.min(s, land.path.length + 400), x, y, ice.position);
      ice.rotation.y = this.towards(Math.min(s, land.path.length), turn);
      this.still(ice, s - 700, s + 260);
    }
    const from = zones.ride.from + 40;
    const cable: Vec[] = [[from, 74, 26], [from + 190, 86, 52], [from + 380, 78, 84]];
    this.line(cable, 0.1);
    for (const [s, x, y] of cable) this.far(s, x, y);
    for (let i = 0; i < 6; i++) {
      const small = new THREE.Group();
      const box = cabin({ halfX: 1.5, halfZ: 1.9, tall: 3.2, color: '#d3352a', panes: [2, 1] }, i);
      box.position.y = -3.4;
      const arm = hanger(1.5, 3.2, 1.3);
      arm.position.y = -3.4;
      small.add(box, arm);
      this.group.add(small);
      this.traffic.push({ root: small, t: i / 6 });
    }
  }

  /** A slender mast far away. */
  private far(s: number, x: number, y: number): void {
    const foot = Math.max(CLOUDS - 4, this.country.height(s, x)) - y;
    const mast = part(join([-1, 1].map((side) => bough([[side * 0.4, 0, 0], [side * 1.5, foot / 2, 0], [side * 2.6, foot, 0]], () => 0.26, (_t, _a, _p, out) => out.copy(tone('#5f7a74')), { sides: 6, rows: 4, rough: 0 }))), 'metal');
    this.still(this.placed(mast, s, x, y), s - 260, s + 60);
  }

  // -------------------------------------------------------------------------------- while it runs

  /** Out of the chimney she comes into the sun again. */
  protected override moodAt(s: number): RoundMood {
    const { engine } = this.zones ?? cablePlaces(this.c);
    return super.moodAt(s > engine.from + 134 && s < engine.to ? engine.to + 1 : s);
  }

  /** It lies on the clouds, not on the crest. */
  protected override mistLevel(): number {
    return CLOUDS - 3;
  }

  override update(dt: number, round: Round, camera: THREE.PerspectiveCamera): void {
    super.update(dt, round, camera);
    const { zones, spot } = this;
    const { s, x, y, mode, on } = round.body;
    const now = round.clock;
    this.splashes.update(round);
    this.tracks.update(s, x, mode === 'ground' && !on && !(s > zones.engine.from + 10 && s < zones.engine.from + 126));
    // It does not snow in the engine house.
    const indoors = s > zones.engine.from + 8 && s < zones.engine.from + 134;
    for (const weather of this.weather) weather.mesh.visible = !indoors;
    this.sea.update(s, camera);
    this.peaks.update(s);
    for (const { root, s: at } of this.homes) root.visible = at > s - 90 && at < s + 400;
    this.birds.update(dt, now, this.point(s, x, y, spot));
    for (const { mesh, period, flat } of this.wheels) mesh.rotation.y = -((now / period) * Math.PI * 2) * flat;
    for (const { mesh, speed, s: at } of this.cogs) {
      mesh.visible = Math.abs(at - s) < 110;
      mesh.rotation.x += speed * dt;
    }
    for (const { slats, speed } of this.belts) slats.position.z = -((((now * speed) % 1) + 1) % 1);
    this.ringing += dt;
    this.bells.forEach((bell, i) => (bell.rotation.x = 0.07 * Math.sin(now * 1.2 + i) + 0.8 * Math.exp(-this.ringing * 0.45) * Math.sin(this.ringing * (4.2 + i * 0.7))));
    this.bunting.forEach((line, i) => (line.rotation.x = 0.1 * Math.sin(now * 1.7 + i * 2)));
    // One hears a gust coming before it is at its strongest.
    const gusty = Math.hypot(round.around.wind.s, round.around.wind.x) > 4;
    if (gusty && !this.gusty) this.c.sound('wind_gust', { gain: 0.7 });
    this.gusty = gusty;
    this.travel(dt, s);
    this.circle(dt, now, s);
    this.avalanche.update(dt, s, round.chaser ? round.chaser.gap : null);
    this.shaking = Math.max(this.shaking, this.avalanche.shake);
    this.back.t += dt;
    this.turned = smooth(0, 0.35, this.back.t) * (1 - smooth(0.35 + this.back.long, 0.85 + this.back.long, this.back.t));
  }

  /** The small red cabins go up on the far line. */
  private travel(dt: number, s: number): void {
    const from = this.zones.ride.from + 40;
    for (const each of this.traffic) {
      each.t = (each.t + dt * 0.012) % 1;
      const at = from + 380 * each.t;
      const half = each.t < 0.5;
      const k = half ? each.t * 2 : each.t * 2 - 1;
      this.point(at, half ? lerp(74, 86, k) : lerp(86, 78, k), half ? lerp(26, 52, k) : lerp(52, 84, k), each.root.position);
      each.root.rotation.set(0.05 * Math.sin(each.t * 90), this.towards(at), 0);
      each.root.visible = Math.abs(at - s) < 420;
    }
  }

  private circle(dt: number, now: number, s: number): void {
    this.eagles.forEach((eagle, i) => {
      const a = now * (0.16 + i * 0.03) + i * 2.4;
      const { root } = eagle;
      this.point(s + 90 + i * 40, i ? -46 : 52, 0, root.position);
      root.position.x += Math.cos(a) * 26;
      root.position.z += Math.sin(a) * 26;
      root.position.y = this.c.land.country(Math.max(0, Math.min(s + 60, this.c.land.path.length))) + 24 + i * 9 + 3 * Math.sin(now * 0.3 + i);
      root.rotation.set(0, Math.atan2(-Math.sin(a), Math.cos(a)), 0.32);
      eagle.update(dt, { mode: 'chase', t: 0, speed: 8, look: 0 });
    });
  }

  /** The camera shows what is behind her, for so many seconds. */
  private lookBack(long: number): void {
    if (!this.c.gentle) this.back = { t: 0, long };
  }

  override cue(name: string): void {
    if (name === 'back') this.lookBack(0.4);
    else if (name === 'bells') {
      this.ringing = 0;
      this.c.sound('bell_big', { gain: 0.5 });
    }
  }

  override event(event: RoundEvent, round: Round): void {
    super.event(event, round);
    const { c } = this;
    switch (event.type) {
      case 'chase':
        if (event.phase === 'start') {
          this.avalanche.loosen(round.body.s, round.chaser?.gap ?? 19);
          this.lookBack(1.2);
          c.sound('avalanche');
        } else if (event.phase === 'end') this.lookBack(1.3);
        break;
      case 'signal':
        if (event.signal === 'car') c.sound('cabin_bell');
        break;
      default:
        break;
    }
  }

  override dispose(): void {
    super.dispose();
    this.sea.dispose();
    this.peaks.dispose();
    this.splashes.dispose();
    this.tracks.dispose();
    this.avalanche.dispose();
    for (const powder of this.smoke) powder.dispose();
    for (const eagle of this.eagles) eagle.dispose();
  }
}
