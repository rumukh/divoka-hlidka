import * as THREE from 'three';

import { offset } from '../../../round/land';
import type { Round } from '../../../round/round';
import type { RoundEvent } from '../../../round/types';
import { G } from '../../globals';
import { dress } from '../../surface';
import { fuse } from '../fuse';
import { Crowd } from '../market-people';
import type { People } from '../people';
import type { PieceMaker } from '../pieces';
import { type RoundContext, RoundScenery } from '../scenery';
import type { CoverMaker, SwitchMaker } from '../things';
import { CHRISTMAS, FarLand, type FarColors, Town, type TownSite } from '../town';
import { SNOWFIELD, WINTER } from '../winter';
import { SNOWY, SNOWY_BORDER, SNOWY_WOOD, winterTrees } from '../winter-trees';
import { biscuits } from './eve-attic';
import { counter, crate, firs, iceslide, shedroof, skater, sledges, sleighbox, snowcastle, snowtower, snowwall, throwball, woodpile } from './eve-battle';
import { bulbsOf, type Shine } from './eve-kit';
import { type Bulb, Bulbs } from './eve-lights';
import { angel, balcony, carptub, disc, dischalf, gatebell, gatepier, gingerhouse, lights, parcel, portcullis, stallroof } from './eve-market';
import { Finale } from './eve-finale';
import { Hunt } from './eve-hunt';
import { MOODS } from './eve-moods';
import { Piglet } from './eve-piglet';
import { townPlan } from './eve-plan';
import { basket, canopy, chimney, dormer, drift, hoistbell, longroof, pipe, shed, slope, snowhouse, snowslide, softdrift, turret } from './eve-roofs';
import { Streets } from './eve-streets';
import { DogSleigh, snowman, snowramp, treesledge } from './eve-sledge';
import { bellTower, chime, churchsteps, gallery, loft } from './eve-tower';
import { BigTree, TREE_PIECES } from './eve-tree';
import { type Built, fence, scrap, tarpaulin, treestand, workbench } from './eve-yard';
import type { Alive } from './lodge-kit';
import { ATTIC_PIECES } from './roofs-attic';

/** Round 12: Christmas Eve. The whole town in the snow, with all its lights on. */

const FAR_WINTER: FarColors = { fields: ['#dfe6f6', '#cfd9ee', '#e8eefb'], woods: ['#8fa0b8', '#a4b2c8', '#7f92ae'], trees: ['#6f8294', '#5f7488', '#7f90a2'], spruces: '#5f7a88', lights: 320 };

const PIECES: Readonly<Record<string, PieceMaker>> = {
  ...TREE_PIECES,
  coffer: ATTIC_PIECES.coffer as PieceMaker,
  ...{ snowman, snowramp, treesledge },
  ...{ parcel, carptub, stallroof, gingerhouse, lights, disc, dischalf, angel, balcony, gatepier, portcullis },
  ...{ drift, softdrift, shed, pipe, snowhouse, slope, chimney, canopy, turret, basket, snowslide, longroof },
  ...{ churchsteps, chime, loft, gallery, sleighbox },
  ...{ snowwall, snowcastle, snowtower, iceslide, woodpile, shedroof, sledges, counter },
};
const COVERS: Readonly<Record<string, CoverMaker>> = { firs, crate };
const SWITCHES: Readonly<Record<string, SwitchMaker>> = { gatebell, hoistbell };

/** The carillon from its largest to its smallest bell: C D E F G A. */
const NOTES = [0, 2, 4, 5, 7, 9] as const;

/** The space of the world itself. */
const still = new THREE.Object3D();

export class EveScenery extends RoundScenery {
  private readonly town: Town;
  private readonly crowd: Crowd;
  private readonly far: FarLand;
  private readonly tree: BigTree;
  /** Way positions of the three bells and of the star. */
  private readonly bells: readonly number[];
  private lastS = -1;
  private readonly o = { s: 0, x: 0, y: 0 };
  /** Lights of what is no piece of the script. */
  private readonly sparks: (Bulb & { s: number })[] = [];
  private readonly great: THREE.Group;
  /** Seconds since the great bell was rung, or -1. */
  private rung = -1;
  private readonly hunt: Hunt;
  private readonly finale: Finale;
  private readonly piglet: Piglet;
  /** Seconds until something is to be heard again from the yard. */
  private hammer = 0;
  private readonly castle: THREE.Vector3;
  /** For so many seconds she shows what is behind her. */
  private looks = 0;
  private friends: People | null = null;

  constructor(c: RoundContext) {
    winterTrees(c.assets);
    c.sky.phase = 1;
    const sleigh = new DogSleigh(c.assets, c.quality.shadows ? 16 : 8);
    const start = (zone: string): number => c.land.path.starts[c.def.stretches.findIndex((stretch) => stretch.zone === zone)] as number;
    const gate = start('gate');
    super(c, {
      country: { ...SNOWFIELD, way: '#a9b6dc', beside: '#c6d0ee', path: 0.8, wind: 0.1 },
      season: WINTER,
      climate: { snow: true },
      // Woods on the hill, and below it a town that is almost level: it only falls a little on both sides, so that no two streets lie in one plane.
      hills: (s, out) => {
        const up = 1 - THREE.MathUtils.smoothstep(s, gate - 80, gate - 8);
        return up * (THREE.MathUtils.smoothstep(out, 2, 46) * 9 + 1.4 * Math.sin(s * 0.09 + out * 0.13) * THREE.MathUtils.smoothstep(out, 1, 9)) - (1 - up) * out * 0.006;
      },
      pieces: PIECES,
      switches: SWITCHES,
      covers: COVERS,
      dangers: { throwball, skater: skater(c.assets) },
      door: () => dormer().root,
      furnish: biscuits,
      rides: { sledge: () => sleigh },
      // The machine drives by itself, see `Hunt`.
      chasers: { machine: () => ({ root: new THREE.Group(), climbs: false, update: () => undefined, dispose: () => undefined }) },
      moods: MOODS,
      answers: 'winter',
      shadeless: ['metal', 'gold', 'leaf', 'cap', 'stone', 'cloth', 'petal'],
      weather: [['snow', 0.5]],
    });
    const { assets, land } = c;
    const houses: TownSite = { assets, land, country: this.country, random: this.random, put: (...o) => this.put(...o), lamp: (...o) => this.lamp(...o) };
    // Every kind of house has one colour of its own: so whole streets are drawn with few calls.
    this.town = new Town(houses, { ...CHRISTMAS, coats: 1 });
    this.crowd = new Crowd(assets, land, this.random);
    this.tree = this.plant();
    this.bells = [start('market') + 209, start('roofs') + 134, start('chimes') + 74, start('flight') + 6];
    const tree = this.tree.root.position;
    this.castle = Streets.castle(tree);
    this.group.add(townPlan({ assets, land, random: this.random, ground: this.country.material, tree, holes: [{ at: this.castle, r: 240 }, { at: this.at(start('battle') + 20, 62), r: 36 }], from: gate, base: land.ground(gate + 1) }), this.tree.root);
    this.hill(gate);
    this.great = this.tower();
    this.behind = { back: 2.4, up: 0.9 };
    const rows = this.streets();
    new Streets({
      rows,
      c,
      random: this.random,
      crowd: this.crowd,
      town: this.town,
      houses,
      tree,
      zone: (name) => this.zone(name),
      at: (...o) => this.at(...o),
      towards: (...o) => this.towards(...o),
      put: (...o) => this.put(...o),
      build: (...o) => this.build(...o),
      shine: (lights, s) => this.shine(lights, still, s),
      lamp: (...o) => this.lamp(...o),
      still: (...o) => this.nearby(...o),
    });
    this.yard();
    // The torches of the gate behind the market.
    for (const x of [-4, 4]) this.lamp(this.at(this.zone('market').from + 210, x, 6.4), '#ffa04a', 17, 0.9, 0.2);
    this.hunt = new Hunt({
      c,
      group: this.group,
      random: this.random,
      pieces: this.pieces.all,
      zone: (name) => this.zone(name),
      at: (s, x, y, out) => this.at(s, x, y, out),
      towards: (s, turn) => this.towards(s, turn),
      stand: (built, s, x, o) => this.build(built, s, x, o),
      back: (seconds) => {
        if (!c.gentle) this.looks = Math.max(this.looks, seconds);
      },
      shake: (power) => {
        this.shaking = Math.max(this.shaking, power);
      },
    });
    this.finale = new Finale({ c, group: this.group, crowd: this.crowd, zone: (name) => this.zone(name), at: (...o) => this.at(...o), towards: (...o) => this.towards(...o), people: () => this.friends });
    for (const { built, s } of this.hunt.lights()) this.shine(built.lights, built.root, s);
    // On the houses behind the place where the sleighs stand.
    const corner = this.zone('sleighs').from;
    this.piglet = new Piglet((k, root) => {
      const s = corner - 12 + 46 * k;
      this.at(s, -(land.width(corner) + 13.2), 2.6, root.position);
      root.rotation.set(0, this.towards(s, Math.PI / 2), 0);
    });
    this.group.add(this.piglet.root);
    this.twinkle();
    this.cluster();
    this.far = new FarLand(assets, FAR_WINTER, 12);
    this.group.add(this.far.group, this.crowd.group);
    this.crowd.build(c.quality.shadows ? c.shadow : null);
    this.finish();
  }

  /** The big tree: its floors reach as far as those of the script. */
  private plant(): BigTree {
    const { c } = this;
    const { land } = c;
    const trunk = land.solids.find(({ look }) => look === 'treetop') as (typeof land.solids)[number];
    const foot = this.point(trunk.s, trunk.x, land.ground(trunk.s), new THREE.Vector3());
    const floors = land.solids.filter(({ look }) => look === 'treefloor').map((solid) => ({ r: this.point(solid.s - solid.halfS, 0, foot.y).distanceTo(foot), top: solid.top - foot.y }));
    const tree = new BigTree(c.assets, floors, trunk.top - foot.y, c.quality.shadows ? c.shadow : null, this.weak);
    tree.root.position.copy(foot);
    return tree;
  }

  /** Woods beside the track of the sledge. */
  private hill(gate: number): void {
    this.wood(-60, gate - 40, { kinds: SNOWY_WOOD, every: 13, near: 5, reach: 90 });
    this.border(-30, gate - 30, { models: SNOWY_BORDER, every: 3.4, reach: 6 });
  }

  /** What is hidden sooner than the rest of the scenery: from which place to which it stands, and from how far away one sees it. */
  private readonly small: { root: THREE.Object3D; from: number; to: number; far: number }[] = [];

  private readonly loose: { root: THREE.Object3D; s: number }[] = [];

  /** Adds something that never moves and that nobody misses from far away. */
  private nearby(root: THREE.Object3D, from: number, to: number, far = 230, shadow = false): void {
    root.traverse((node) => {
      node.updateMatrix();
      node.matrixAutoUpdate = false;
    });
    root.updateMatrixWorld(true);
    if (shadow && this.c.quality.shadows) this.c.shadow.add(root);
    this.group.add(root);
    this.small.push({ root, from, to, far });
  }

  /** Puts something made here on the ground for good, with its lights. `turn` 0 looks back along the way. */
  private stand(what: THREE.Object3D, s: number, x: number, o: { turn?: number; y?: number; reach?: number; far?: number; lights?: readonly Shine[] } = {}): THREE.Object3D {
    this.at(s, x, o.y ?? 0, what.position);
    what.rotation.y = this.towards(s, o.turn ?? 0);
    what.updateMatrixWorld(true);
    this.shine(o.lights ?? [], what, s);
    // Small things are drawn together with the pieces of the script around them, see `cluster`.
    if (o.reach === undefined && o.far === undefined) this.loose.push({ root: what, s });
    else this.nearby(what, s - (o.reach ?? 12), s + (o.reach ?? 12), o.far, true);
    return what;
  }

  private build({ root, lights }: Built, s: number, x: number, o: { turn?: number; reach?: number; far?: number } = {}): void {
    this.stand(root, s, x, { ...o, lights });
  }

  private shine(lights: readonly Shine[], what: THREE.Object3D, s: number): void {
    for (const { at, color, size } of lights) this.sparks.push({ at: new THREE.Vector3(...at).applyMatrix4(what.matrixWorld), color, s, ...(size ? { size } : {}) });
  }

  /** The bell tower around the script of its zone. Returns its great bell. */
  private tower(): THREE.Group {
    const { land } = this.c;
    const top = land.solids.find(({ look }) => look === 'gallery') as (typeof land.solids)[number];
    const floor = land.solids.find(({ look }) => look === 'loft') as (typeof land.solids)[number];
    const from = this.zone('chimes').from;
    const [a, b] = [from + 37, top.s + top.halfS + 0.6];
    const base = land.ground(a);
    const { root, bell, lights } = bellTower({ half: 10.4, long: b - a, loft: floor.top - base, gallery: top.top - base });
    this.stand(root, (a + b) / 2, 0, { reach: 60, far: 420, lights });
    this.point(top.s, 0, top.top + 11.4, bell.position);
    bell.rotation.order = 'YXZ';
    bell.rotation.y = this.towards(top.s);
    if (this.c.quality.shadows) this.c.shadow.add(bell);
    this.group.add(bell);
    for (const [s, y] of [[a + 3, 7], [a + 10, 15], [floor.s, floor.top - base + 5], [top.s - 4, top.top - base - 4], [top.s, top.top - base + 5]] as const) this.lamp(this.point(s, 0, base + y, new THREE.Vector3()), '#ffac58', 26, 1, 0.08);
    return bell;
  }

  /** Houses on both sides of all streets. Returns where they stand. */
  private streets(): readonly (readonly [from: number, to: number, out: number])[] {
    const { town } = this;
    const z = (name: string): { from: number; to: number } => this.zone(name);
    const rows: readonly (readonly [from: number, to: number, out: number])[] = [
      [z('gate').from + 8, z('market').from, 4],
      [z('market').from, z('stand').to, 4.4],
      [z('roofs').from, z('terrace').to, 1.4],
      [z('sleighs').from - 20, z('battle').from + 26, 14],
      [z('battle').from + 30, z('carols').to, 4],
      [z('escape').from + 6, z('alley').from + 135, 1.6],
      [z('alley').to + 8, z('wreck').to, 1.8],
    ];
    for (const [from, to, out] of rows) for (const side of [-1, 1] as const) town.row({ from, to, side, out, gaps: 0.04, tall: [0.98, 1.18] });
    // Beside the bell tower stands its nave.
    const chimes = z('chimes').from;
    for (const [from, to, side] of [[chimes, z('sleighs').from - 22, -1], [chimes, chimes + 30, 1], [chimes + 91, z('sleighs').from - 22, 1]] as const) town.row({ from, to, side, out: 5, gaps: 0.04, tall: [0.98, 1.18] });
    // Beside the post office there is a gate on the left.
    town.row({ from: z('post').from, to: z('escape').from + 6, side: 1, out: 1.6, gaps: 0.04, tall: [0.98, 1.18] });
    town.row({ from: z('post').from, to: z('escape').from - 15, side: -1, out: 1.6, gaps: 0.04, tall: [0.98, 1.18] });
    town.lamps({ from: z('gate').from, to: z('wreck').from, every: 26, out: 1, power: 0.8, halo: 2.6 });
    return [...rows, [chimes, z('sleighs').from - 20, 5], [z('post').from, z('escape').from + 6, 1.6]];
  }

  /** The yard of the man who sells Christmas trees: a fence around it, trees in rows, and Nimrod's things between them. */
  private yard(): void {
    const { from, to } = this.zone('yard');
    const wide = 14.6;
    for (let s = from + 14; s < to - 14; s += 12) for (const side of [-1, 1] as const) {
      const alcove = side < 0 && s > from + 72 && s < from + 100;
      this.build(fence(12.2, s + side), s, side * (alcove ? wide + 5 : wide), { turn: (-side * Math.PI) / 2 });
    }
    for (const s of [from + 73, from + 97]) this.build(fence(5.4, s), s, -wide - 2.6, { turn: s < from + 80 ? Math.PI : 0 });
    this.build(tarpaulin(), from + 86, -13.6, { turn: 0.9 });
    const tree = (i: number): THREE.Object3D => dress(this.c.assets.clone(i % 3 ? SNOWY.firB : SNOWY.firA));
    for (const [s, x, long] of [[34, -12.4, 12], [58, -12.4, 10], [112, -12.4, 13], [134, -12.4, 11]] as const) this.build(treestand(tree, long), from + s, x, { turn: Math.PI / 2 });
    this.build(workbench(), from + 69, -11.6, { turn: 1.2 });
    for (const [s, x, seed] of [[46, -12, 1], [99, -11.4, 2], [150, -12, 3], [47, 13, 4], [118, 13, 5]] as const) this.build(scrap(seed), from + s, x);
    for (const s of [34, 69, 112, 150]) this.lamp(this.at(from + s, -8, 5.4), '#ffbe6a', 20, 1, 0.1);
  }

  override update(dt: number, round: Round, camera: THREE.PerspectiveCamera): void {
    super.update(dt, round, camera);
    for (const { root, from, to, far } of this.small) root.visible = to > round.body.s - 70 && from < round.body.s + far;
    this.crowd.update(dt, round, round.clock);
    // No hills in front of the castle, and later none in front of the tree.
    const sight = round.body.s < this.zone('flight').from ? this.castle : this.tree.root.position;
    this.far.update(dt, camera.position, this.c.land, round.body.s, Math.atan2(sight.z - camera.position.z, sight.x - camera.position.x));
    // She begins in the middle of the round, or has been carried on.
    const { s } = round.body;
    if (this.lastS < 0 || Math.abs(s - this.lastS) > 30) {
      const done = this.bells.filter((at) => at < s - 2).length;
      this.tree.set(Math.min(3, done), done > 3 ? 1 : 0);
    }
    this.lastS = s;
    this.ring(round);
    this.looks = Math.max(0, this.looks - dt);
    this.turned = 0.92 * Math.min(1, this.looks / 1.3);
    // The jay flies just where the camera is then.
    if (this.friends) this.friends.jay.root.visible = this.looks < 0.4;
    this.hunt.update(dt, round);
    this.finale.update(dt, round, camera);
    this.piglet.update(dt);
    this.listen(dt, s);
    for (const { root, solid, kick } of this.pieces.all) if (root.visible) (root.userData.alive as Alive | undefined)?.act(G.uTime.value, dt, offset(solid, round.clock, this.o), kick);
    this.tree.update(dt, camera, round.clock);
    if (this.rung >= 0) this.rung += dt;
    this.great.rotation.x = this.rung < 0 ? 0 : 0.5 * Math.sin(this.rung * 2.3) * Math.exp(-this.rung * 0.05);
    this.great.visible = Math.abs(s - this.zone('chimes').from - 74) < 380;
  }

  /** What stands still is drawn together: one mesh for each material, 45 units long. */
  private cluster(): void {
    const long = 45;
    const { shadow, quality } = this.c;
    const groups = new Map<number, THREE.Object3D[]>();
    for (const { root, solid, moves } of this.pieces.all) {
      if (moves || root.userData.alive || root.userData.turning || this.hunt.breaks(solid)) continue;
      const k = Math.floor(solid.s / long);
      groups.set(k, [...(groups.get(k) ?? []), root]);
    }
    for (const { root, s } of this.loose.splice(0)) groups.set(Math.floor(s / long), [...(groups.get(Math.floor(s / long)) ?? []), root]);
    for (const [k, roots] of groups) {
      const all = fuse(roots, new THREE.Vector3());
      for (const root of roots) {
        root.traverse((node) => void shadow.casters.delete(node as THREE.Mesh));
        root.clear();
      }
      this.nearby(all, k * long, (k + 1) * long, 210, quality.shadows);
    }
  }

  /** Hammering in the yard, long before one sees who it is. */
  private listen(dt: number, s: number): void {
    const { from } = this.zone('yard');
    this.hammer -= dt;
    if (this.hammer > 0 || s < from - 30 || s > from + 74) return;
    const gain = 0.14 + 0.34 * THREE.MathUtils.smoothstep(s, from - 30, from + 60);
    for (const [i, delay] of [0, 0.36, 0.72, 1.5].entries()) this.c.sound('hammer_fall', { gain: i === 3 ? gain * 0.5 : gain, delay, rate: 1.5 });
    this.hammer = 3.6;
  }

  /** The lights of all pieces: those of what stands still together, piece by piece for what moves. */
  private twinkle(): void {
    const all: (Bulb & { s: number })[] = [];
    for (const { solid, root } of this.pieces.all) {
      const own = bulbsOf(root);
      const turning = root.userData.turning as { spin: THREE.Object3D; lights: readonly { at: readonly [number, number, number]; color: string; size?: number }[] } | undefined;
      if (turning && turning.lights.length > 0) turning.spin.add(new Bulbs(turning.lights.map(({ at, color, size }) => ({ at: new THREE.Vector3(...at), color, ...(size ? { size } : {}) }))).mesh);
      if (own.length === 0) continue;
      if (solid.move || solid.wheel || solid.call) {
        root.add(new Bulbs(own).mesh);
        continue;
      }
      root.updateMatrixWorld(true);
      for (const each of own) all.push({ ...each, at: each.at.applyMatrix4(root.matrixWorld), s: solid.s });
    }
    this.lightUp([...all, ...this.sparks]);
  }

  /** Small lights along the way, in groups that are hidden when they are far away. */
  private lightUp(all: readonly (Bulb & { s: number })[]): void {
    const long = 110;
    const groups = new Map<number, Bulb[]>();
    for (const each of all) groups.set(Math.floor(each.s / long), [...(groups.get(Math.floor(each.s / long)) ?? []), each]);
    for (const [k, list] of groups) this.still(new Bulbs(list).mesh, k * long, (k + 1) * long);
  }

  override meet(people: People): void {
    this.friends = people;
    // A cow needs more room beside the answers than others.
    people.move(6, this.zone('stable').from + 18, 8.4);
  }

  /** The great bell rings when she comes to its rope, and the star shines when she stands below it. */
  private ring(round: Round): void {
    const { body } = round;
    const [, , great, star] = this.bells as [number, number, number, number];
    const { tree } = this;
    if (tree.goal < 3 && Math.abs(body.s - great) < 2.5 && body.y > this.c.land.ground(great) + 30) this.cue('bell3', round);
    if (tree.bright < 1 && Math.abs(body.s - star) < 4 && body.y > tree.root.position.y + 54) this.cue('star', round);
  }

  override cue(name: string, round: Round): void {
    super.cue(name, round);
    const { tree } = this;
    this.hunt.cue(name, round);
    this.finale.cue(name);
    const { c } = this;
    if (name === 'bell1' || name === 'bell2') {
      tree.goal = Math.max(name === 'bell1' ? 1 : 2, tree.goal);
      c.sound('bell_big', { gain: 0.7, rate: name === 'bell1' ? 1.5 : 1.26 });
      c.sound('stars_on', { gain: 0.6, delay: 0.9 });
    } else if (name === 'bell3') {
      tree.goal = 3;
      this.rung = 0;
      for (const i of [0, 1, 2]) c.sound('bell_big', { gain: 0.9, delay: i * 1.36 });
      c.sound('church_bells', { gain: 0.5, delay: 0.8 });
      c.sound('stars_on', { gain: 0.8, delay: 1.1 });
      this.crowd.cheer(12);
    } else if (name === 'star') {
      tree.bright = 1;
      c.sound('star', { gain: 0.9 });
      c.sound('stars_on', { gain: 0.8, delay: 0.3 });
      c.sound('church_bells', { gain: 0.35, delay: 1.2 });
      this.crowd.cheer(14);
    } else if (name === 'piglet') this.piglet.start();
  }

  override event(event: RoundEvent, round: Round): void {
    super.event(event, round);
    this.finale.event(event);
    if (event.type === 'signal') this.cue(event.signal, round);
    else if (event.type === 'jump' && event.bounce) this.sing(event.look ?? '', round);
  }

  /** What she jumps on answers: bells with their notes, carps with a splash. */
  private sing(look: string, round: Round): void {
    const { c } = this;
    if (look === 'carptub') c.sound('splash_small', { gain: 0.8 });
    else if (look === 'treebell') c.sound('bell_small', { gain: 0.8 });
    else if (look === 'chime') {
      const bells = c.land.solids.filter((solid) => solid.look === 'chime').sort((a, b) => a.top - b.top);
      const i = bells.reduce((best, bell, k) => (Math.abs(bell.top - round.body.y) + Math.abs(bell.s - round.body.s) < Math.abs((bells[best] as typeof bell).top - round.body.y) + Math.abs((bells[best] as typeof bell).s - round.body.s) ? k : best), 0);
      c.sound('bell', { gain: 0.8, rate: 2 ** (((NOTES[i] ?? 0) - 9) / 12) });
    }
  }

  override dispose(): void {
    super.dispose();
    this.crowd.dispose();
    this.hunt.dispose();
    this.finale.dispose();
    this.piglet.dispose();
    this.tree.dispose();
  }
}
