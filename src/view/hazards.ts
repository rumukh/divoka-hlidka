import * as THREE from 'three';

import { emptyFrame, type FlightPath, type Frame } from '../core/path';
import { type Flight, STEP } from '../game/flight';
import { gapTo, PENDULUM, placeAt, rotorAngle, type Spot, swingAt } from '../game/obstacles';
import { LETTERS } from '../game/library';
import type { Entity, EntityKind, FlightEvent, LevelId, Section } from '../game/types';
import type { Assets } from './assets';
import { Portal } from './burrow';
import type { Debris, Flash, Sparks } from './effects';
import { gearMaterial } from './gear';
import { G } from './globals';
import { hoopParts, type Part, RING_LIGHT, RING_SPIN, rotorParts, wakePart } from './hoops';
import { JetField, type Side } from './jets';
import { rims } from './openings';
import { place } from './place';
import { Signs } from './signs';
import { propFor, standInKey, standInParts } from './standin';
import { materialName } from './surface';
import { goldenLetter } from './treasure';
import { setCloudSpark } from './wall-storm';
import { makeWall, type WallModel, type WallStyle } from './walls';

/**
 * Everything solid along the way: rings, moonstones, doors, and all obstacles. Models are made when the hero
 * comes near and put away behind him. Whatever moves stands exactly where the flight says (see
 * src/game/obstacles.ts), so what is seen is what hits.
 *
 * Models that a scenery gives for posts, beams, balls and falling things stand upright with their front to
 * the player (+Z); their origin is the axis of a post, the height of a beam, the middle of a ball. They are
 * moved here, and balls are also turned by their look (see `GAIT`): carts turn into their direction, wheels
 * roll. A pendulum hangs straight down in its model and is swung here. `object.userData.gait = 'still'` (or
 * another gait) in a scenery overrides that.
 */

/** What a scenery may add. All of it is optional; a method with the name is enough. */
export interface HazardHooks {
  /** Its own model for a wall, a ring, a rotor or a door. `null`: the usual one. */
  hazard?(e: Entity): THREE.Object3D | null;
  /** Colours, light and reach of the usual walls. */
  wallStyle?(e: Entity): Partial<WallStyle>;
  /** Height of the ground at a place, in path space: there jets from the floor have their source. */
  floorAt?(s: number, x: number): number | null;
  /** Looks of jets that it draws itself. */
  ownJets?: ReadonlySet<string>;
}

export interface HazardContext {
  flight: Flight;
  assets: Assets;
  sparks: Sparks;
  debris: Debris;
  /** The same for ink and wax: round drops. */
  blobs: Debris;
  flash: Flash;
  gentle: boolean;
  hooks: HazardHooks;
  /** Model of a post, beam, ball or falling thing. */
  obstacle(e: Entity): THREE.Object3D | null;
}

interface Thing {
  e: Entity;
  /** The way it belongs to. */
  way: number;
  gait: Gait;
  limbs: { node: THREE.Object3D; wheel: boolean }[];
  /** Stands at the place of the entity; X right, Y up, Z towards the player. */
  object: THREE.Group;
  /** What turns by itself. */
  inner: THREE.Object3D;
  age: number;
  wall: WallModel | null;
  portal: Portal | null;
  /** Seconds since it burst, or -1. */
  gone: number;
  /** Geometry that belongs to it alone. */
  own: THREE.BufferGeometry[];
}

/** From how far things are seen: large ones earlier, so that they never pop up. */
const VIEW = 170;
const FAR_VIEW = 260;
const LARGE: ReadonlySet<EntityKind> = new Set(['wall', 'hoop', 'rotor']);
/** What the camera can get into: see `clear`. */
const SOLID: ReadonlySet<EntityKind> = new Set(['post', 'beam', 'ball', 'fall']);
/** Things are put away when they are so far behind. */
const BEHIND = 24;
/** So far ahead large things are built while a task is open: nobody notices a picture that comes a little later. */
const PREPARED = 1100;

/**
 * How balls move by themselves. `roll`: a barrel, whose axle lies across the way in its model. `wheel`: a disc,
 * which always shows its face, because from the edge one would see less than what hits.
 */
export type Gait = 'still' | 'log' | 'roll' | 'wheel' | 'drive' | 'leap' | 'spin' | 'tumble' | 'sway' | 'hang' | 'float' | 'fly';
/** Looks that are not here only stand where they are: their scenery brings them to life. */
const GAIT: Readonly<Record<string, Gait>> = {
  trunk: 'log', log: 'log', barrel: 'roll', millstone: 'wheel', gear: 'wheel', puffball: 'wheel', minecart: 'drive', cart: 'drive', carp: 'leap', cannonball: 'spin', crate: 'tumble', sack: 'tumble', stone: 'tumble', hail: 'tumble', crystal: 'float',
  lampion: 'sway', balloon: 'sway', kite: 'sway', chandelier: 'hang', islet: 'float', rocket: 'fly',
};
/** Parts of the props that move by themselves, whoever has put the model there. */
const LIMBS = /^(cart_wheel_[lr]|carp_tail|kite_tail)$/;
/** Length of a chandelier's chain and size of a cart's wheels, both in radii of the whole thing. */
const CHAIN = 14 / 1.6;
const WHEEL = 0.46;
/** What flies up when something starts; the others start without dust. */
const DUST = ['#ffd9a8', '#c8b0a0'];
const SPRAY = ['#cfeaff', '#ffffff'];
const RAISES: Readonly<Record<string, readonly string[]>> = { barrel: DUST, millstone: DUST, gear: DUST, minecart: DUST, cart: DUST, stone: DUST, crate: DUST, sack: DUST, carp: SPRAY, frog: SPRAY, trunk: SPRAY, log: SPRAY };
/** Colours of the pieces of things that burst, and whether these are long like splinters. */
const PIECES: Readonly<Record<string, readonly [colors: readonly string[], long: number]>> = {
  crystal: [['#c56bff', '#8fd0ff', '#ffb0f4'], 1.6], stalagmite: [['#8a80b4', '#5d64a6'], 1], stalactite: [['#8a80b4', '#5d64a6'], 1], stone: [['#8a94b0', '#6a7290'], 0.9], pillar: [['#8a80b4', '#6a6498'], 0.9], islet: [['#8a80a4', '#7aa06a'], 0.9], rock: [['#a59ac8', '#5d64a6'], 0.9],
  planks: [['#a8764c', '#8a5c40', '#b98858'], 3], boards: [['#86785c', '#a08a68', '#7b8462'], 3], trunk: [['#8a6a52', '#6a5040'], 2.4], log: [['#8a6a52', '#6a5040'], 2.4], crate: [['#b98858', '#966541'], 2.4], barrel: [['#a8764c', '#7a4e38'], 2.6],
  web: [['#dfe8ff'], 2.2], reeds: [['#94a85c', '#b8ac74'], 4], laundry: [['#f2f0ff', '#ffe2ec', '#d8ecff'], 1.4], facade: [['#e8c9a0', '#b87c70'], 1], brass: [['#c9963c', '#e0b45c'], 1], gate: [['#767c94', '#b8b0c4'], 2.6], cloud: [['#8a7ae0', '#c8b4ff'], 0.8], hull: [['#a83a6a', '#d86a8a', '#d9a441'], 1.4],
  mushroom: [['#ff8ad0', '#f0e0f0'], 1], chimney: [['#b88a74', '#8a6a78'], 1], lampion: [['#ff8a3c', '#ffc04a'], 1.2], thorns: [['#7a5a86', '#ff9ac8'], 2.4], ice: [['#cfeaff', '#ffffff'], 1.6],
  // In the library: paper tears into flat snippets, ink bursts into round lumps, glass into flakes, wood into splinters.
  map: [['#f2e6bc', '#dcc998', '#7fb0c0'], 0.06], tome: [['#f4ead0', '#e4d4b0', '#8c2a30'], 0.06], folio: [['#f4ead0', '#e4d4b0', '#2a5a50'], 0.06], pile: [['#f4ead0', '#e4d4b0', '#6a3a7a'], 0.06], flyer: [['#f4ead0', '#e4d4b0', '#8c2a30'], 0.06], tumbler: [['#f4ead0', '#e4d4b0', '#2a4a7c'], 0.06],
  cabinet: [['#b98858', '#8a5c38', '#e0c080'], 2.4], case: [['#a8764c', '#8a5c38', '#7a4e38'], 3], ladder: [['#a8764c', '#7a4e38'], 3], gangway: [['#a8764c', '#7a4e38'], 3], plank: [['#a8764c', '#7a4e38'], 3], stand: [['#a8764c', '#7a4e38'], 2.4], drawer: [['#b98858', '#8a5c38'], 2.4], drawer_box: [['#b98858', '#8a5c38'], 2.4],
  spruce: [['#3a6a4a', '#5a8a58', '#6a5040'], 2.4], globe: [['#7fb0c0', '#e0c080', '#c9963c'], 0.2], planet: [['#e0b45c', '#8fb0d8', '#d88a6a'], 0.2], swing: [['#a8764c', '#f0e6d0'], 2.4], unseen: [['#8a9aff', '#74f0a0'], 1], lampions: [['#ff8a3c', '#ffc04a'], 1.2],
  orrery: [['#c9963c', '#e0b45c'], 1.4], armilla: [['#c9963c', '#e0b45c'], 1.4], lens: [['#c9963c', '#cfeaff'], 1.4], glasses: [['#c9963c', '#cfeaff'], 1.4], chandelier: [['#c9963c', '#fff4d8'], 1.4], pendulum: [['#c9963c', '#e0b45c'], 1.4], coil: [['#c8ccd8', '#8a94b0'], 1.4], ladle: [['#d88a5c', '#b8683c'], 1.4],
  scissors: [['#c8ccd8', '#d8484a'], 1.6], knife: [['#c8ccd8', '#f0c030'], 1.6], waxdrop: [['#c8283a', '#ff5a34'], 0.9], ham: [['#ffd08a', '#e8a048', '#f0dcb0'], 0.9],
  pigeonholes: [['#a8764c', '#7a4e38', '#f0e0c0'], 2.4], press: [['#a8764c', '#c9963c'], 2], piston: [['#a8764c', '#c9963c'], 2], stamp: [['#a8764c', '#8c2a30'], 2], belt: [['#a8764c', '#5a4a48'], 2.4], parcel: [['#c89a68', '#f0e0c0'], 0.06], paperball: [['#f4ead0', '#e4d4b0'], 0.06],
  waxfall: [['#c8283a', '#ff5a34'], 0.9], waxstick: [['#c8283a', '#8c1426'], 0.9], seal: [['#c8283a', '#8c1426'], 0.9], candle: [['#f4ead0', '#c8283a'], 0.9], jar: [['#9fd0ff', '#ffb0d8', '#ffe0a0'], 0.2], sausages: [['#9fd0ff', '#ffe0a0'], 0.2], blotlet: [['#1a1ca0', '#3428d0', '#5c24b0'], 1],
  blotter: [['#f4b4b4', '#ffdcd4', '#4038c8'], 0.06], boat: [['#f0e6d0', '#d4c8b0'], 0.06], shaving: [['#f0c890', '#e0584a'], 0.08], inkfall: [['#1a1ca0', '#3428d0', '#5c24b0'], 1], letter: [['#3a48e0', '#8a9aff'], 1],
  stencil: [['#1ea45a', '#74f0a0'], 0.14], cork: [['#9fd0ff', '#ffb0d8', '#ffe0a0'], 0.2], bottle: [['#9fd0ff', '#ffb0d8', '#ffe0a0'], 0.2], bottleneck: [['#c8283a', '#8c1426'], 0.9], wax: [['#c8283a', '#8c1426'], 0.9],
  pencil: [['#e8b070', '#d8484a', '#f0c030'], 3], ruler: [['#e8c070', '#c89850'], 3], quill: [['#f4ead8', '#b09878'], 3.4], dart: [['#f4ead8', '#b09878'], 3.4], compass: [['#c8ccd8', '#d8a848'], 1.6], nib: [['#c8ccd8', '#d8a848'], 1.6], nib_up: [['#c8ccd8', '#d8a848'], 1.6], nib_down: [['#c8ccd8', '#d8a848'], 1.6], rocker: [['#9a5a38', '#f4b4b4'], 2],
};
/** What is thick and wet does not break: it bursts into drops. */
const WET: ReadonlySet<string> = new Set(['inkfall', 'letter', 'blotlet', 'unseen', 'wax', 'waxfall', 'waxstick', 'waxdrop', 'bottleneck', 'seal', 'candle']);
const PLAIN_PIECES = [['#a59ac8', '#c8b4a0'], 1.2] as const;
/** Everything that is cut out of paper falls into snippets. */
const SNIPPETS = [['#fbf2dc', '#ff8a6c', '#7cc8b4', '#ffd268'], 0.06] as const;
const PAPER = /^(cut_(moon|star|leaf|bat)|papertree|bloom|mound|cloudlet|bough|garland|washing|scarecrow|stork|hedge|plane|crane|loose|horse|stick|pinwheel|dragon|blackpine|wolf|serpent|rabbit)$/;

export class Hazards {
  readonly group = new THREE.Group();
  /** What is near now, by entity. */
  readonly things = new Map<number, Thing>();
  private readonly jets: JetField;
  private readonly signs = new Signs();
  private readonly shared = new Map<string, Part[]>();
  private readonly sides = new Map<string, Side>();
  /** Looks for which the scenery has thrown an error. */
  private readonly failed = new Set<string>();
  private readonly frame: Frame = emptyFrame();
  private readonly p = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly spot: Spot = { x: 0, y: 0 };
  private readonly before: Spot = { x: 0, y: 0 };
  private readonly cave: boolean;
  private shownWay = 0;
  private pause = 0;

  constructor(private readonly c: HazardContext) {
    const { flight, gentle } = c;
    this.cave = flight.level.chapter === 'cave';
    setCloudSpark(gentle ? 0 : 1);
    const looks = new Set<string>();
    for (const way of flight.ways) {
      this.remember(way.path, way.sections);
      for (const e of way.entities) if (e.kind === 'jet' && !c.hooks.ownJets?.has(e.look)) looks.add(e.look);
    }
    this.jets = new JetField(looks, this.cave, gentle);
    this.group.add(this.jets.group, this.signs.mesh);
    // One of each kind now: their materials have to be ready when the flight begins.
    const seen = new Map<string, number>();
    for (const way of flight.ways) {
      for (const e of way.entities) {
        if (e.kind === 'dust' || e.kind === 'bug' || e.kind === 'jet') continue;
        // Sceneries choose among several models by the number of the entity.
        const many = LARGE.has(e.kind) || e.kind === 'ring' || e.kind === 'gem' ? 1 : 3;
        const key = `${e.kind}|${e.look}|${e.brittle ? 1 : 0}|${e.needs ?? ''}|${e.kind === 'door' ? e.secret : ''}`;
        const n = seen.get(key) ?? 0;
        if (n >= many) continue;
        seen.set(key, n + 1);
        this.make(e, way.path, flight.ways.indexOf(way)).object.visible = false;
      }
    }
    // And everything large until the first task.
    while (this.prepare());
  }

  /** Builds the next large thing ahead that is not there yet. False: there is none. */
  private prepare(): boolean {
    const { flight } = this.c;
    const { entities } = flight;
    for (let i = flight.first; i < entities.length; i++) {
      const e = entities[i] as Entity;
      if (e.s > flight.s + PREPARED) return false;
      if (!LARGE.has(e.kind) || !e.alive || this.things.has(e.id)) continue;
      this.make(e, flight.path, flight.way).object.visible = false;
      return true;
    }
    return false;
  }

  /** From which side a jet comes is known to the script alone. */
  private remember(path: FlightPath, sections: readonly Section[]): void {
    sections.forEach((section, i) => {
      for (const spawn of section.spawn ?? []) if (spawn.kind === 'jet') this.sides.set(`${(path.starts[i] as number) + spawn.at}|${spawn.x ?? 0}|${spawn.y ?? 0}`, spawn.from ?? 'floor');
    });
  }

  // ----------------------------------------------------------------------------- models

  private style(e: Entity): WallStyle {
    const own = this.c.hooks.wallStyle?.(e) ?? {};
    const inside = own.cave ?? (this.cave || this.c.flight.way > 0);
    // Crystals grow from wall to wall where a scenery says how large its room is.
    return { cave: inside, reach: inside ? { side: 24, up: 20, down: 12 } : { side: 13, up: 9, down: 26 }, fitted: e.look === 'crystal' && own.reach !== undefined, ...own };
  }

  private parts(key: string, make: () => Part[]): Part[] {
    let found = this.shared.get(key);
    if (!found) this.shared.set(key, (found = make()));
    return found;
  }

  /** Builds the model of an entity. */
  private make(e: Entity, path: FlightPath, way: number): Thing {
    const known = this.things.get(e.id);
    if (known) return known;
    const { assets, hooks } = this.c;
    const object = new THREE.Group();
    const inner = new THREE.Group();
    object.add(inner);
    const thing: Thing = { e, way, gait: GAIT[e.look] ?? 'still', limbs: [], object, inner, age: 0, wall: null, portal: null, gone: -1, own: [] };
    const add = (part: Part, to: THREE.Object3D = inner): THREE.Mesh => {
      const mesh = new THREE.Mesh(part.geometry, part.material);
      if (part.order !== undefined) mesh.renderOrder = part.order;
      to.add(mesh);
      return mesh;
    };
    const special = LARGE.has(e.kind) || e.kind === 'door' ? (hooks.hazard?.(e) ?? null) : null;
    if (special) inner.add(special);
    else
      switch (e.kind) {
        case 'ring':
          inner.add(this.actor('moonring'));
          break;
        case 'gem': {
          // In the library it is the next letter of the word that she collects.
          const letters = LETTERS[this.c.flight.level.id as LevelId];
          inner.add(letters ? goldenLetter(letters[Math.min(letters.length - 1, this.c.flight.gems)] as string) : this.actor('moonstone'));
          break;
        }
        case 'door':
          thing.portal = new Portal(e, this.c.flight.level.secrets?.[e.secret]?.theme ?? 'crystal', this.cave);
          inner.add(thing.portal.group);
          break;
        case 'wall': {
          const f = path.frame(e.s, this.frame);
          thing.wall = makeWall(e, f, this.style(e), assets);
          inner.add(thing.wall.group);
          break;
        }
        case 'hoop': {
          for (const part of this.parts(`hoop|${e.look}|${e.long}|${e.radius}`, () => hoopParts(e))) add(part);
          const light = rims([{ x: 0, y: 0, w: e.long - e.radius, h: e.long - e.radius, round: true }], RING_LIGHT[e.look] ?? '#ffd9a0', e.radius * 0.7);
          thing.own.push(light.geometry);
          object.add(light);
          break;
        }
        case 'rotor':
          for (const part of this.parts(`rotor|${e.look}|${e.arms}|${e.long}|${e.radius}`, () => rotorParts(e, assets))) add(part);
          for (const part of this.parts(`wake|${e.look}|${e.arms}|${e.long}|${e.radius}|${Math.sign(e.spin)}`, () => [wakePart(e)])) add(part);
          break;
        default: {
          const f = path.frame(e.s, this.frame);
          const model = this.wanted(e) ?? propFor(e, assets, f);
          if (model) {
            inner.add(model);
            thing.gait = (model.userData as { gait?: Gait }).gait ?? thing.gait;
            if (thing.gait !== 'still')
              model.traverse((node) => {
                if (LIMBS.test(node.name)) thing.limbs.push({ node, wheel: node.name.startsWith('cart') });
              });
            break;
          }
          // The scenery may have used the frame for something else.
          path.frame(e.s, f);
          for (const part of this.parts(standInKey(e, f), () => standInParts(e, f))) add(part);
        }
      }
    this.group.add(object);
    this.things.set(e.id, thing);
    return thing;
  }

  /** What the scenery has for it. A model that cannot be made must not end the flight: then something plain has to do. */
  private wanted(e: Entity): THREE.Object3D | null {
    if (this.failed.has(e.look)) return null;
    try {
      return this.c.obstacle(e);
    } catch (error) {
      this.failed.add(e.look);
      console.error(`No model for ${e.kind} "${e.look}":`, error);
      return null;
    }
  }

  private actor(name: string): THREE.Object3D {
    const object = this.c.assets.clone(name);
    object.position.set(0, 0, 0);
    object.traverse((node) => {
      if (node instanceof THREE.Mesh) node.material = gearMaterial(materialName(node.material), 'actor');
    });
    return object;
  }

  private drop(thing: Thing): void {
    this.group.remove(thing.object);
    this.things.delete(thing.e.id);
    for (const geometry of thing.own) geometry.dispose();
    thing.object.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const geometry = node.geometry as THREE.BufferGeometry;
      if (thing.wall || thing.portal || node.userData.own) geometry.dispose();
    });
  }

  /** The model of an entity as it stands at this moment, made now if there is none yet (for tools that measure them). */
  reveal(e: Entity): THREE.Object3D {
    const { flight } = this.c;
    const thing = this.make(e, flight.path, flight.way);
    this.pose(thing, 30, 0, G.uTime.value, flight.now, 0);
    if (e.kind === 'fall') {
      thing.inner.position.set(0, 0, 0);
      thing.inner.rotation.set(0, 0, 0);
    }
    thing.object.scale.setScalar(1);
    thing.object.visible = true;
    return thing.object;
  }

  // ----------------------------------------------------------------------------- events

  handle(event: FlightEvent): void {
    const { flight, sparks } = this.c;
    if (event.type === 'smash') {
      const thing = this.things.get(event.id);
      if (!thing) return;
      const { e } = thing;
      const now = G.uTime.value;
      const [colors, long] = PIECES[e.look] ?? (PAPER.test(e.look) ? SNIPPETS : PLAIN_PIECES);
      flight.path.point(e.s, e.kind === 'beam' || e.kind === 'wall' ? flight.x : e.x, e.kind === 'ball' ? e.y : flight.y, this.p);
      flight.path.frame(e.s, this.frame);
      // Forward with the hero, so that they stay in the picture for a while.
      this.v.set(this.frame.tx, this.frame.ty, this.frame.tz).multiplyScalar(Math.min(34, flight.speed * 0.9 + 12 * flight.dash));
      const large = e.kind === 'wall' ? 2.4 : Math.min(2.2, e.radius);
      const debris = WET.has(e.look) ? this.c.blobs : this.c.debris;
      debris.burst({ position: this.p, count: e.kind === 'wall' ? 46 : 26, colors, velocity: this.v, spread: 11, radius: large, size: e.kind === 'wall' ? 0.34 : 0.3, long }, now);
      sparks.burst({ position: this.p, count: 34, colors: ['#ffffff', '#ffe2a0', ...colors], velocity: this.v, spread: 13, size: 0.3, life: 0.8, radius: large * 0.6 }, now);
      if (thing.wall) {
        thing.wall.burst.set(flight.x - e.x, flight.y - e.y, 0.001, Math.min(1.5, 0.75 + flight.speed / 60));
        for (const light of thing.wall.frail) light.visible = false;
        thing.wall.group.traverse((node) => (node.frustumCulled = false));
        thing.gone = 0;
      } else thing.object.visible = false;
    } else if (event.type === 'fall' && event.landed) {
      const thing = this.things.get(event.id);
      if (!thing) return;
      const { e } = thing;
      flight.path.point(e.s, e.x, -flight.path.frame(e.s, this.frame).height, this.p);
      sparks.burst({ position: this.p, count: 40, colors: e.look === 'crystal' ? ['#bfa8ff', '#7fe8ff', '#ffffff'] : ['#d8c8b0', '#ffffff'], spread: 11, size: 0.34, life: 1, gravity: 9 }, G.uTime.value);
      const [colors, long] = PIECES[e.look] ?? PLAIN_PIECES;
      const wet = WET.has(e.look);
      // Paper stays flat also when it falls down.
      (wet ? this.c.blobs : this.c.debris).burst({ position: this.p, count: 14, colors, spread: 9, radius: 1, size: 0.22, long: wet ? 1 : long < 0.5 ? long : 1.2 }, G.uTime.value);
    } else if (event.type === 'reveal') {
      const thing = this.things.get(event.id);
      if (thing) thing.age = 0;
    }
  }

  // ----------------------------------------------------------------------------- update

  /** `alpha`: the part of a simulation step that has passed since the last one. */
  update(dt: number, alpha: number): void {
    const { flight } = this.c;
    const { path, entities } = flight;
    const t = G.uTime.value;
    const late = alpha * STEP * flight.pace;
    const now = flight.now + late;
    if (flight.way !== this.shownWay) {
      // Things of the level wait where they are; a passage is flown only once.
      const left = this.shownWay;
      this.shownWay = flight.way;
      for (const thing of this.things.values()) {
        if (thing.way !== flight.way) thing.object.visible = false;
        if (thing.way === left && left > 0) this.drop(thing);
      }
    }
    this.jets.begin();
    this.signs.begin();
    let made = 0;
    for (let i = flight.first; i < entities.length; i++) {
      const e = entities[i] as Entity;
      const ahead = e.s - flight.s;
      if (ahead > FAR_VIEW) break;
      if (e.kind === 'dust' || e.kind === 'bug') continue;
      if (e.kind === 'jet') {
        if (ahead < 210 && ahead > -BEHIND && !this.c.hooks.ownJets?.has(e.look)) this.jets.add(e, this.sides.get(`${e.s}|${e.baseX}|${e.baseY}`) ?? 'floor', path, now, t, this.c.hooks.floorAt?.(e.s, e.x) ?? null);
        continue;
      }
      if (ahead > (LARGE.has(e.kind) ? FAR_VIEW : VIEW)) continue;
      let thing = this.things.get(e.id);
      if (!thing) {
        if (!e.alive || ahead < -BEHIND) continue;
        // Not many in the same picture: building takes time.
        if (made > 0 && ahead > 110) continue;
        made++;
        thing = this.make(e, path, flight.way);
      }
      this.pose(thing, ahead, dt, t, now, late);
    }
    this.jets.end();
    this.signs.end();
    if (flight.challenge && (this.pause -= dt) < 0) {
      this.pause = 0.35;
      this.prepare();
    }
    for (const thing of this.things.values()) if (thing.way === flight.way && thing.e.s < flight.s - BEHIND) this.drop(thing);
  }

  /**
   * What the camera is just about to fly through is left out: after a bump, or when it cuts a corner, a barrel
   * seen from within would fill the whole picture. `s`, `x`, `y`: where the camera is, in path space.
   */
  clear(s: number, x: number, y: number): void {
    const { flight } = this.c;
    for (const { e, object, way } of this.things.values()) {
      if (!object.visible || way !== flight.way || !SOLID.has(e.kind)) continue;
      const ahead = e.s - s;
      const r = e.radius;
      if (ahead < -r - 1 || ahead > r * 1.6 + 1) continue;
      // Right ahead of it, or so close beside it that it is grazed.
      const beside = Math.sqrt(Math.max(0, r * r - ahead * ahead)) - r + 0.4;
      if (gapTo(e, x, y, flight.now, 0) < Math.max(r * -0.15, beside)) object.visible = false;
    }
  }

  /** Puts a thing where the entity is at this moment. */
  private stand(thing: Thing, late: number, now: number): void {
    const { e, object } = thing;
    const { flight } = this.c;
    const { path } = flight;
    const s = e.began >= 0 && e.rush > 0 ? e.s - e.rush * late : e.s;
    let { x, y } = e;
    if (e.look === 'pendulum') x = e.baseX;
    else if ((e.move || e.cross) && now > 0) ({ x, y } = placeAt(e, now, this.spot));
    if (e.kind === 'beam') x = 0;
    if (e.kind === 'fall') y = 0;
    place(object, path, s, x, y);
  }

  private pose(thing: Thing, ahead: number, dt: number, t: number, now: number, late: number): void {
    const { e, object, inner } = thing;
    const { flight, sparks } = this.c;
    if (thing.gone >= 0) {
      thing.gone += dt;
      if (thing.wall) thing.wall.burst.z = thing.gone;
      object.visible = thing.gone < 1.4;
      return;
    }
    if (!e.alive || e.hidden) {
      object.visible = false;
      if (e.hidden && e.alive && e.s > flight.s && ahead < 125 && Math.random() < dt * 5) {
        // A secret glints now and then.
        flight.path.point(e.s, e.x, e.y, this.p);
        sparks.burst({ position: this.p, count: 1, colors: ['#8fffe0'], spread: 0.8, size: 0.5, life: 0.7, radius: 1.2, shape: 1, power: 0.9 }, t);
      }
      return;
    }
    object.visible = true;
    thing.age += dt;
    this.stand(thing, late, now);
    switch (e.kind) {
      case 'ring': {
        inner.rotation.z = t * 0.7 + e.phase;
        inner.scale.setScalar(1 + 0.035 * Math.sin(t * 3 + e.phase));
        break;
      }
      case 'gem':
        inner.rotation.y = t * 1.3 + e.phase;
        inner.position.y = Math.sin(t * 1.8 + e.phase) * 0.3;
        inner.scale.setScalar(1.45 * Math.min(1, thing.age * 3) * (1 + 0.6 * Math.max(0, 0.35 - thing.age)));
        break;
      case 'door':
        if (thing.portal && ahead < 1 && thing.portal.close() && e.needs && Math.hypot(flight.x - e.x, flight.y - e.y) < e.radius) this.sealed(thing);
        thing.portal?.update(dt, t, thing.age, ahead);
        break;
      case 'wall':
        thing.wall?.update?.(dt, t);
        break;
      case 'hoop':
        inner.rotation.z = t * (RING_SPIN[e.look] ?? 0.02) * Math.PI * 2 + (e.id % 7);
        break;
      case 'rotor':
        inner.rotation.z = rotorAngle(e, now);
        break;
      case 'fall': {
        const k = e.fallen;
        inner.position.y = (1 - k * k) * 42;
        inner.rotation.z = (1 - k) * 0.35;
        object.visible = k > 0;
        // Dust trickles down before it comes.
        if (k === 0 && ahead < 96 && ahead > 40 && Math.random() < dt * 9) {
          flight.path.point(e.s, e.x + (Math.random() - 0.5) * e.radius, flight.path.frame(e.s, this.frame).height + 2, this.p);
          sparks.burst({ position: this.p, count: 1, colors: ['#e8d8ff', '#ffd8a0'], spread: 0.6, size: 0.3, life: 1.1, gravity: 12, power: 0.9 }, t);
        }
        break;
      }
      case 'ball':
        this.gait(thing, ahead, dt, t, now);
        break;
      case 'post':
        if (e.look === 'pendulum') {
          const a = swingAt(e, now);
          inner.rotation.z = a;
          inner.position.set(Math.sin(a) * PENDULUM.pivot, (1 - Math.cos(a)) * PENDULUM.pivot, 0);
        }
        break;
      default:
        break;
    }
    // Large things far away grow softly out of the haze.
    const far = LARGE.has(e.kind) ? FAR_VIEW : VIEW;
    const grow = e.kind === 'ring' || e.kind === 'gem' || e.kind === 'door' ? 1 : THREE.MathUtils.smoothstep(far - ahead, 0, 12);
    object.scale.setScalar(Math.max(0.001, grow));
  }

  /** A bump against a sealed door: it needs more than that. */
  private sealed(thing: Thing): void {
    const { flight, sparks, debris } = this.c;
    const { e } = thing;
    flight.path.point(e.s, flight.x, flight.y, this.p);
    flight.path.frame(e.s, this.frame);
    this.v.set(this.frame.tx, this.frame.ty, this.frame.tz).multiplyScalar(flight.speed * 0.8);
    if (e.needs === 'dash') debris.burst({ position: this.p, count: 12, colors: ['#8a80a8', '#5f5c88'], velocity: this.v, spread: 8, radius: 1.4, size: 0.2, long: 1 }, G.uTime.value);
    sparks.burst({ position: this.p, count: 24, colors: [...(thing.portal?.tone ?? []), '#ffffff'], velocity: this.v, spread: 9, size: 0.3, life: 0.6, radius: 1 }, G.uTime.value);
  }

  /** Rolling, driving, leaping, swaying; and the signs before something starts. */
  private gait(thing: Thing, ahead: number, dt: number, t: number, now: number): void {
    const { e, inner } = thing;
    const { flight, sparks } = this.c;
    const { path } = flight;
    const { gait } = thing;
    const waiting = (e.cross !== null || e.rush > 0) && e.began < 0;
    const start = e.cross?.ahead ?? 105;
    // Where it goes: per second to the right and upwards.
    let vx = 0;
    let vy = 0;
    if ((e.cross && e.began >= 0) || e.move) {
      placeAt(e, now - 0.05, this.before);
      placeAt(e, now, this.spot);
      vx = (this.spot.x - this.before.x) / 0.05;
      vy = (this.spot.y - this.before.y) / 0.05;
    } else if (e.cross) vx = Math.sign(e.cross.x - e.baseX);
    const gone = e.began >= 0 ? now - e.began : 0;
    const seed = e.phase;
    inner.position.set(0, 0, 0);
    switch (gait) {
      case 'log':
        inner.rotation.set(Math.sin(t * 1.3 + seed) * 0.04, Math.sin(t * 0.7 + seed) * 0.06, Math.sin(t * 0.9 + seed) * 0.3);
        inner.position.y = Math.sin(t * 1.9 + seed) * 0.12;
        break;
      case 'roll': {
        // The axle has to lie along the way for things that cross it, and across for those that come along it.
        const across = !e.cross && !e.move;
        inner.rotation.order = across ? 'XYZ' : 'ZYX';
        if (across) inner.rotation.set((gone * e.rush) / e.radius, 0, 0);
        else inner.rotation.set(0, Math.PI / 2, -(e.x - e.baseX) / e.radius);
        break;
      }
      case 'wheel':
        inner.rotation.order = 'ZYX';
        if (e.rush > 0) inner.rotation.set(Math.sin(t * 3.1 + seed) * 0.16, Math.cos(t * 2.7 + seed) * 0.16, (gone * e.rush * 0.4) / e.radius);
        else inner.rotation.set(0, 0, -(e.x - e.baseX) / e.radius);
        break;
      case 'drive':
        // The front of a model looks towards the player; across the way it looks to the side.
        inner.rotation.set(0, e.cross || e.move ? Math.sign(vx || 1) * (Math.PI / 2) : 0, Math.sin(t * 17 + seed) * (e.began >= 0 ? 0.02 : 0));
        inner.position.y = e.began >= 0 ? Math.abs(Math.sin(t * 13 + seed)) * 0.07 : 0;
        break;
      case 'leap': {
        const side = Math.sign(vx || 1);
        inner.rotation.set(0, side * (Math.PI / 2) + Math.sin(t * 13) * 0.16, 0);
        thing.object.rotateZ(Math.atan2(vy, Math.abs(vx) || 1) * side);
        break;
      }
      case 'spin':
        inner.rotation.set(t * 5 + seed, t * 2.1, 0);
        break;
      case 'tumble':
        inner.rotation.set(t * 0.8 + seed, t * 0.55, t * 0.35);
        break;
      case 'sway':
        inner.rotation.set(Math.sin(t * 1.1 + seed) * 0.1, Math.sin(t * 0.6 + seed) * 0.35, Math.sin(t * 1.5 + seed) * 0.14 - THREE.MathUtils.clamp(vx * 0.03, -0.3, 0.3));
        inner.position.y = Math.sin(t * 1.7 + seed) * 0.16;
        break;
      case 'hang':
        // The end of the chain stays where it is.
        inner.rotation.set(Math.sin(t * 1.2 + seed) * 0.03, 0, Math.atan2(e.x - e.baseX, CHAIN * e.radius) + Math.sin(t * 0.9 + seed) * 0.012);
        break;
      case 'fly':
        inner.rotation.set(0, e.cross || e.move ? Math.sign(vx || 1) * (Math.PI / 2) : 0, 0);
        thing.object.rotateZ(Math.sin(t * 9 + seed) * 0.05);
        break;
      case 'float':
        inner.position.y = Math.sin(t * 0.9 + seed) * 0.14;
        break;
      case 'still':
        break;
    }
    for (const { node, wheel } of thing.limbs) {
      if (wheel) node.rotation.z = -((e.cross ? Math.abs(e.x - e.baseX) : gone * e.rush) / (e.radius * WHEEL));
      else if (gait === 'leap') node.rotation.y = Math.sin(t * 15 + seed) * 0.5;
      else node.rotation.set(Math.sin(t * 2.6 + seed) * 0.2, 0, Math.sin(t * 3.4 + seed) * 0.3 - THREE.MathUtils.clamp(vx * 0.05, -0.5, 0.5));
    }
    if (waiting && ahead < start + 45) {
      // It trembles, and light shows where it will come from.
      const k = THREE.MathUtils.smoothstep(start + 45 - ahead, 0, 40);
      inner.position.x += Math.sin(t * 34 + seed) * 0.06 * k;
      inner.rotation.z += Math.sin(t * 27 + seed) * 0.03 * k;
      if (e.cross) this.sign(e, k * 0.7, t);
      else {
        path.point(e.s, e.x, e.y, this.p);
        this.signs.add(this.p, 0, 0, e.radius * 2.6, k * 0.6);
      }
      if (Math.random() < dt * 14 * k) this.dust(e, 1);
    } else if (e.cross && gone > 0 && gone < 1.3) {
      this.sign(e, 1 - gone / 1.3, t);
      if (Math.random() < dt * 30) this.dust(e, 1);
    } else if (e.rush > 0 && gone > 0) {
      if (gone < 1.6) {
        path.point(e.s, e.x, e.y, this.p);
        this.signs.add(this.p, 0, 0, e.radius * 2.6, 1 - gone / 1.6);
      }
      if (gait !== 'fly' && gait !== 'spin' && Math.random() < dt * 16) this.dust(e, 1);
    }
    if ((gait === 'fly' || gait === 'spin') && (e.began >= 0 || !waiting) && Math.random() < dt * 60) {
      // A tail of sparks or smoke behind rockets and cannonballs.
      const back = e.rush > 0 ? 1.2 : 0;
      path.point(e.s + back * e.radius, e.x - (e.rush > 0 ? 0 : Math.sign(vx) * e.radius), e.y, this.p);
      if (gait === 'fly') sparks.burst({ position: this.p, count: 2, colors: ['#ffd070', '#ff8a4a', '#ffffff'], spread: 2.4, size: 0.28, life: 0.6 }, t);
      else sparks.burst({ position: this.p, count: 1, colors: ['#8a86a8'], spread: 0.8, size: 0.7, life: 0.8, power: 0.4 }, t);
    }
  }

  /** The sign for something that crosses the way stands at the edge of the corridor where it will come in. */
  private sign(e: Entity, power: number, t: number): void {
    const { path } = this.c.flight;
    const f = path.frame(e.s, this.frame);
    const goal = e.cross as NonNullable<Entity['cross']>;
    const side = Math.sign(e.baseX - goal.x) || 1;
    const x = Math.max(-f.width - 1, Math.min(f.width + 1, e.began >= 0 ? e.x : e.baseX));
    const share = goal.x === e.baseX ? 0 : (x - e.baseX) / (goal.x - e.baseX);
    const y = THREE.MathUtils.clamp(e.baseY + (goal.y - e.baseY) * share + Math.sin(Math.max(0, share) * Math.PI) * goal.high, -f.height, f.height);
    path.point(e.s, x, y, this.p);
    this.signs.add(this.p, -side, 0, e.radius * 2.1 + 0.4 * Math.sin(t * 9), power);
  }

  private dust(e: Entity, count: number): void {
    const { path } = this.c.flight;
    const colors = RAISES[e.look];
    if (!colors) return;
    path.point(e.s, e.x + (Math.random() - 0.5) * e.radius * 1.6, e.y - e.radius * 0.8, this.p);
    this.c.sparks.burst({ position: this.p, count, colors, spread: 2.6, size: 0.55, life: 0.8, power: 0.5 }, G.uTime.value);
  }

  dispose(): void {
    this.jets.dispose();
    this.signs.dispose();
    for (const thing of [...this.things.values()]) this.drop(thing);
    for (const list of this.shared.values()) for (const { geometry } of list) geometry.dispose();
    this.shared.clear();
  }
}
