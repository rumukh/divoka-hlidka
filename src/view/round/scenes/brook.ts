import * as THREE from 'three';

import type { Hole } from '../../../round/land';
import type { Round } from '../../../round/round';
import type { RoundEvent } from '../../../round/types';
import { G } from '../../globals';
import { NO_MIRROR } from '../../scatter';
import { FOREST } from '../country';
import type { Piece, Season } from '../pieces';
import { FAR, type RoundContext, RoundScenery } from '../scenery';
import { air } from './brook-air';
import { Beavers } from './brook-beavers';
import { crane, type Site, siteModels } from './brook-build';
import { Course } from './brook-course';
import { DAMS } from './brook-dam';
import { HAZARDS, rideLog, SWITCHES } from './brook-dangers';
import { Flood } from './brook-flood';
import { banks, carpet, type Planter, undergrowth, wood } from './brook-green';
import { Floaters, leafModels, litter } from './brook-leaves';
import { Dragonflies, reeds } from './brook-life';
import { melt } from './brook-melt';
import { Mills, WHEELS } from './brook-mills';
import { MOODS } from './brook-moods';
import { boulderModels, FAR_BOULDER, WILD } from './brook-pieces';
import { crest, newDam, workshop } from './brook-site';
import { homes } from './brook-stops';
import { collars, Flow, type Stander, waterfalls, type WaterPart } from './brook-water';
import { BUILT, runWorks } from './brook-works';

/** Round 2: the gorge of the beavers. Golden trees at its edge, moss, ferns and white water below. */

/** Down here everything is green. */
export const GORGE: Season = { moss: '#7d9a2a', leaves: ['#a5c25e', '#8fb552', '#b9c65a', '#7aa84e'], dry: false, bark: '#6b5140', wood: '#b98d5c', rock: '#80857e' };

/** What stands in the water with its feet. */
const WADES = new Set(['mossstone', 'roller']);

export class BrookScenery extends RoundScenery {
  private readonly flow: Flow;
  private readonly course: Course;
  private readonly mills: Mills;
  private readonly flood: Flood;
  private readonly beavers: Beavers;
  private readonly floaters: Floaters;
  private readonly flies: Dragonflies;
  /** The wheel that lifts the lift, and the water that drives it. */
  private readonly sluice: { on: boolean };
  private readonly gush: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Pieces that move by themselves, and the real height of the beam from which the lift hangs. */
  private readonly moving: readonly Piece[];
  private readonly rollers: readonly { piece: Piece; inner: THREE.Object3D; speed: number }[];
  private readonly gantry: number;
  /** Everything that is hidden while it is far away. */
  private readonly far: { mesh: THREE.Object3D; from: number; to: number }[] = [];
  private readonly standers: (Stander & { s: number })[] = [];

  constructor(c: RoundContext) {
    const course = new Course(c.land, c.def);
    /** The calm lakes mirror the forest; running water is drawn by the round itself. */
    const calm = (hole: Hole): boolean => hole.right > 40;
    super(c, {
      country: {
        ...FOREST,
        ground: ['ground', 'moss', 'rock'],
        way: '#8d7a58',
        beside: '#6d7d2e',
        patch: '#8a7a3e',
        cliff: '#7d786c',
        path: 0.4,
        water: { deep: '#0c4a52', shallow: '#4fa88e', foam: '#ffffff', scale: 0.05, waves: 0.4, flow: 0.2 },
        gorge: true,
        own: (hole) => !calm(hole),
      },
      season: GORGE,
      hills: (s, out, side) => course.hills(s, out, side),
      pieces: { ...WILD, ...WHEELS, ...BUILT, ...DAMS, crane },
      dangers: HAZARDS,
      switches: SWITCHES,
      rides: { log: rideLog },
      moods: MOODS,
      weather: [
        ['leaves', 0.5],
        ['pollen', 1.2],
      ],
    });
    this.course = course;
    const { land, assets, quality } = c;
    const shadow = quality.shadows ? c.shadow : null;
    const height = (s: number, x: number): number => this.country.height(s, x);
    const start = (zone: string): number => this.zone(zone).from;
    this.flow = new Flow(land, height, [...course.reaches, this.bed()]);
    this.mills = new Mills(land, height, shadow);
    this.group.add(this.flow.group, this.mills.group);
    const { from: dam, to: brink } = this.zone('flood');
    this.flood = new Flood({ land, dam, brink: brink + 7, group: this.group, flow: this.flow, sound: (id, o) => c.sound(id, o) });
    this.moving = this.pieces.all.filter(({ solid }) => solid.look === 'conveyor' || solid.look === 'lift');
    this.rollers = this.pieces.all.flatMap((piece) => {
      const inner = piece.root.getObjectByName('barrel');
      return inner ? [{ piece, inner, speed: (piece.solid.belt?.s ?? piece.solid.belt?.x ?? 0) / (inner.userData.radius as number) }] : [];
    });
    this.gantry = land.ground(start('works') + 193) + 18;
    this.floaters = new Floaters(land, course, this.random);
    this.beavers = new Beavers(assets, shadow, 20);
    this.flies = new Dragonflies(assets, land);
    for (const [zone, at, x] of [['logs', 44, 5], ['logs', 112, -4], ['pool', 44, 6], ['pool', 72, 9], ['pool', 96, 6], ['dam', 32, 7], ['lake', 18, -4], ['lake', 32, 5], ['lake', 68, -5], ['lake', 86, 4], ['leap', 30, 4], ['leap', 46, -6]] as const) this.flies.add(start(zone) + at, x, (land.hole(start(zone) + at, x)?.y ?? land.ground(start(zone) + at)) + 1.5);
    this.group.add(this.floaters.mesh, this.beavers.group, this.flies.group);
    const works = start('works');
    this.sluice = this.mills.add(land, works + 193.6, 14.6, land.ground(works + 190) + 4.6, 3.7, 0, 4.6, shadow);
    this.gush = waterfalls([{ at: this.point(works + 198.6, 14.6, land.ground(works + 190) + 8.6), out: this.point(works + 190, 14.6, 0, new THREE.Vector3()).sub(this.point(works + 191, 14.6, 0, new THREE.Vector3())), wide: 2.4, high: 6.4 }]);
    this.group.add(this.gush);
    this.plant();
    const built: { root: THREE.Object3D; at: number; shade: boolean }[] = [];
    const site: Site = {
      land,
      random: this.random,
      beavers: this.beavers,
      start,
      height,
      point: (s, x, y) => this.point(s, x, y),
      towards: (s, turn) => this.towards(s, turn),
      still: (root, from, to, shade = false) => built.push({ root, at: (from + to) / 2, shade }),
      lamp: (at, radius, power = 0.9) => this.lamp(at, '#ffb04a', radius, power, 0.6, 1.1),
      put: (model, s, x, scale, o) => this.put(model, s, x, scale, o),
      register: (name, object) => assets.register(name, object),
    };
    const models = siteModels(site);
    crest(site, models);
    newDam(site, models);
    workshop(site, models);
    homes(site, (c.round.ways[0]?.stops ?? []).map((stop) => stop.s));
    // What stands together is drawn together.
    for (let from = -40; from < land.path.length + 60; from += 70) {
      for (const shade of [true, false]) {
        const here = built.filter((each) => each.shade === shade && each.at >= from && each.at < from + 70);
        if (here.length === 0) continue;
        const root = melt(here.map((each) => each.root), this.point(Math.max(0, from), 0, land.ground(Math.max(0, from)), new THREE.Vector3()));
        this.still(root, from, from + 70);
        if (shade) shadow?.add(root);
        else root.traverse((node) => node.layers.set(NO_MIRROR));
      }
    }
    this.far.push(...air({ land, course, mills: this.mills, random: this.random, group: this.group, start, height, point: (s, x, y) => this.point(s, x, y) }));
    this.foam();
    this.finish();
  }

  /** The bed below the new dam: a rill, until the flood comes. */
  private bed(): WaterPart {
    const { land } = this.c;
    const { from, to } = this.zone('flood');
    const level = (s: number): number => land.country(s) + 0.12;
    return { from: from + 2, to: to + 9, left: -17, right: 17, level, speed: 15, rough: 0.85, rise: (s) => land.ground(s) - level(s) + 0.05, step: 1.3 };
  }

  /** Collars of foam around everything that stands in running water. */
  private foam(): void {
    const { land } = this.c;
    for (const { solid } of this.pieces.all) {
      const hole = WADES.has(solid.look) ? land.hole(solid.s, solid.x) : null;
      if (!hole || hole.look !== 'water' || hole.right > 40) continue;
      const calm = this.course.reaches.some((reach) => reach.from === hole.from && reach.rough < 0.2);
      this.standers.push({ s: solid.s, at: this.point(solid.s, solid.x, hole.y), turn: this.towards(solid.s), halfX: solid.halfX + 0.5, halfZ: solid.halfS + 0.5, square: solid.look === 'roller' ? 5 : 3, power: calm ? 0.12 : 0.75 });
    }
    for (const { s, x, hub, radius, wide } of this.mills.places) {
      const hole = land.hole(s, x);
      if (hole?.look === 'water') for (const side of [-1, 1]) this.standers.push({ s, at: this.point(s, x + side * wide, hole.y), turn: this.towards(s), halfX: 0.6, halfZ: Math.sqrt(Math.max(1, radius ** 2 - (hub - hole.y) ** 2)), square: 3, power: 1 });
    }
    for (let from = 0; from < land.path.length; from += 120) {
      const here = this.standers.filter(({ s }) => s >= from && s < from + 120);
      if (here.length === 0) continue;
      const mesh = collars(here);
      this.group.add(mesh);
      this.far.push({ mesh, from, to: from + 120 });
    }
  }

  /** In the gorge the brook runs along the way: things only have to keep out of the water. */
  protected override free(s: number, x: number, radius: number): boolean {
    const { land, def } = this.c;
    const at = Math.min(land.path.length, Math.max(0, s));
    const out = Math.abs(x) - radius - land.width(at);
    if (out < 0.3 || this.course.wet(s, x, radius)) return false;
    return !(def.stretches[land.stretch(at)]?.stop && out < 3);
  }

  private plant(): void {
    const { c, random, course } = this;
    const { land, assets, quality } = c;
    const register = (name: string, object: THREE.Object3D): void => assets.register(name, object);
    const green: Planter = {
      random,
      land,
      course,
      density: Math.max(0.45, Math.min(1.1, quality.density)),
      boulders: boulderModels(register, random),
      free: (s, x, radius) => this.free(s, x, radius),
      put: (model, s, x, scale, o) => this.put(model, s, x, scale, o),
      set: (model, s, x, y, scale, small) => this.put(model, s, x, scale, { y: y - this.country.height(s, x), small, far: FAR_BOULDER }),
      wade: (s, x, level, half, power) => this.standers.push({ s, at: this.point(s, x, level), turn: this.towards(s), halfX: half, halfZ: half, square: 2.4, power }),
    };
    const end = land.path.length;
    const depth = this.zone('rim').from + 54;
    wood(green, -40, end + 150);
    undergrowth(green, -30, end + 50, (s) => (s < depth ? 0.25 : 1));
    carpet(green, 4, end - 2);
    for (const reach of course.reaches) banks(green, reach);
    for (const hole of land.holes) if (hole.look === 'water' && hole.right > 40) reeds(land, hole, random, (s, x) => this.country.height(s, x), (model, s, x, scale, o) => this.put(model, s, x, scale, o));
    litter({ random, land, course, models: leafModels(register), put: (model, s, x, scale, o) => this.put(model, s, x, scale, o) }, -10, end + 30, (s) => (s < depth ? 1 : 0.6));
  }

  override update(dt: number, round: Round, camera: THREE.PerspectiveCamera): void {
    super.update(dt, round, camera);
    const { s, x, y } = round.body;
    const now = round.clock;
    this.flow.update(s, FAR);
    this.mills.update(s, now, dt);
    const flows = this.gush.material.uniforms.uPower as THREE.IUniform<number>;
    flows.value += ((this.sluice.on ? 1 : 0) - flows.value) * Math.min(1, dt * 3);
    this.gush.visible = flows.value > 0.02;
    this.flood.update(dt, round, now);
    this.shaking = Math.max(this.shaking, this.flood.tremble);
    for (const { solid, root } of this.moving) if (root.visible) runWorks(solid, root, now, this.gantry);
    for (const { piece, inner, speed } of this.rollers) {
      if (!piece.root.visible) continue;
      inner.rotation[inner.userData.across ? 'x' : 'z'] = -speed * now;
      inner.updateMatrix();
    }
    for (const { mesh, from, to } of this.far) mesh.visible = to > s - 50 && from < s + FAR;
    this.floaters.update(s, now);
    this.flies.update(s, now);
    this.beavers.update(dt, s, this.point(s, x, y, this.v), now);
  }

  override cue(name: string): void {
    this.flood.cue(name);
  }

  override event(event: RoundEvent, round: Round): void {
    super.event(event, round);
    const { s, x } = round.body;
    if (event.type === 'fall' && event.look === 'water') {
      const p = this.at(s, x);
      this.flow.ripple(p.x, p.z, 1.6, G.uTime.value);
    } else if (event.type === 'stop' && event.phase === 'leave') this.beavers.cheer(s - 30, s + 70);
    else if (event.type === 'signal' && event.signal === 'sluice') {
      this.sluice.on = true;
      this.c.sound('waterfall_hit', { gain: 0.8 });
    }
  }

  override dispose(): void {
    super.dispose();
    this.flow.dispose();
    this.mills.dispose();
    this.beavers.dispose();
  }
}
