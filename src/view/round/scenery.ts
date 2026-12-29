import * as THREE from 'three';

import { emptyFrame } from '../../core/path';
import { Random } from '../../core/rng';
import type { Land } from '../../round/land';
import type { Round } from '../../round/round';
import type { FoeKind, FolkId, RoundDef, RoundEvent } from '../../round/types';
import type { Assets } from '../assets';
import { type Glow, glowField } from '../effects';
import { G } from '../globals';
import type { Post, PostSettings } from '../post';
import { blendMood, type Mood } from '../scenery';
import { Scatter, transform } from '../scatter';
import { NIGHT_SKY, type Sky, type SkyLook } from '../sky';
import { type Climate, dress, type Lamps, materialName, type MoonShadow, useClimate } from '../surface';
import type { Season as AnswerSeason } from './answers-board';
import { Country, type CountryLook, FOREST } from './country';
import { type DayLook, DaySky, MORNING } from './day';
import { nightly } from './night';
import type { FoeBody } from './foes-kit';
import type { ChaserMaker, People } from './people';
import type { Room } from './inside';
import { AUTUMN, type PieceMaker, Pieces, type Season } from './pieces';
import { board, bough, cushion, join, mottled, part, tone } from './shapes';
import { type OwnThings, Things } from './things';
import { Weather, type WeatherKind } from './weather';

/**
 * What a round looks like. This base makes the country, everything she stands on, light, sky and weather from a few descriptions; each
 * round adds what is its own: buildings, trees, animals, moving things.
 */

export interface RoundContext {
  assets: Assets;
  def: RoundDef;
  round: Round;
  /** The way of the round itself. */
  land: Land;
  /** The night sky of world 1, for rounds in the dark. */
  sky: Sky;
  lamps: Lamps;
  shadow: MoonShadow;
  post: Post;
  /** Calm mode: no flashes. */
  gentle: boolean;
  /** The round is walked at night, with a lantern. */
  night: boolean;
  sound(id: string, options?: { gain?: number; delay?: number; pan?: number; rate?: number }): void;
  quality: { mirror: number; density: number; shadows: boolean };
}

/** Light, haze and sky of a part of the way. */
export interface RoundMood extends Mood {
  /** Where the sun stands: degrees to the right of the way, and above the horizon. */
  sun: readonly [right: number, up: number];
  /** null = the night sky of world 1, with its look in `night`. */
  sky: DayLook | null;
  night?: SkyLook;
  grade?: Partial<Pick<PostSettings, 'bloom' | 'rays' | 'saturation' | 'contrast' | 'vignette'>>;
}

export interface RoundLook extends OwnThings {
  country: CountryLook;
  season: Season;
  /** Snow or rain on all surfaces. */
  climate?: Pick<Climate, 'snow' | 'wet'>;
  /** Height of the hills beside the way, `out` units beyond its edge. */
  hills: (s: number, out: number, side: -1 | 1) => number;
  /** Looks of what she stands on that only this round has. Those of dangers, covers and switches are in `OwnThings`. */
  pieces?: Readonly<Record<string, PieceMaker>>;
  /** Puts things of this round into its hollows, beside those of their theme. */
  furnish?: (room: Room) => void;
  /** Whatever comes from behind in a chase, and what she rides on. */
  chasers?: Readonly<Record<string, ChaserMaker>>;
  rides?: Readonly<Record<string, RideMaker>>;
  /** Who hunts from above instead of the owl. */
  raptor?: () => FoeBody;
  /** Puts something on those who are after her: snowshoes, for example. */
  wear?: (who: FoeKind, root: THREE.Object3D) => void;
  /** She carries a lantern: how bright it is, 0 to 1. For rounds that are dark anyway. */
  lantern?: number;
  /** Clothes of the answers, and what her feet stir up. */
  answers?: AnswerSeason;
  /** From so far ahead on the light models of trees are drawn; 90 without it. */
  detail?: number;
  /** Surfaces of trees and buildings whose parts are too small for a shadow: that saves drawing. */
  shadeless?: readonly string[];
  /** For each zone; `all` for the rest. */
  moods: { all: RoundMood } & Readonly<Record<string, RoundMood>>;
  weather?: readonly (readonly [kind: WeatherKind, amount: number])[];
}

/** Something that carries her. Its origin is where its runners or its lowest side touch the ground; it looks towards -Z. */
export interface RideBody {
  readonly root: THREE.Object3D;
  /** She sits so high above the ground. */
  readonly seat: number;
  /** It jumps with her; otherwise it stays down and she comes back to it. */
  readonly leaps: boolean;
  /** Somebody who otherwise waits at a stop. */
  readonly who?: FolkId;
  /** `steer` -1 to 1, `air` true while she has jumped. */
  update?(dt: number, state: { speed: number; steer: number; air: boolean }): void;
}
export type RideMaker = (assets: Assets) => RideBody;

/** A golden autumn morning in the forest. Good to start from. */
export const GOLDEN: RoundMood = {
  ambientTop: '#a4c2ee',
  ambientBottom: '#a27c55',
  moon: '#ffd79a',
  moonPower: 1.5,
  hazeLow: '#e6bd90',
  hazeHigh: '#93bbe4',
  hazeMoon: '#e8a850',
  haze: 0.0021,
  mist: 0.012,
  mistHeight: -2.5,
  mistFall: 0.3,
  exposure: 0.88,
  sun: [38, 27],
  sky: MORNING,
  grade: { bloom: 0.4, rays: 0.4, saturation: 1.22, contrast: 1.12, vignette: 0.28 },
};

const GRADES = ['bloom', 'rays', 'saturation', 'contrast', 'vignette'] as const;
/** How far one can see. */
export const FAR = 420;

export abstract class RoundScenery {
  readonly group = new THREE.Group();
  readonly country: Country;
  readonly pieces: Pieces;
  readonly things: Things;
  /** What the round wants from the camera: 1 = a look at her from in front, and how much the ground trembles, 0 to 1. The show uses both up. */
  glance = 0;
  shaking = 0;
  /** Like `glance`, but the round itself leads the camera there and back: 0 = behind her, 1 = in front of her. */
  turned = 0;
  /** Room for something large that comes from behind: so much farther back and higher the camera goes in a chase. */
  behind: { back: number; up: number } | null = null;
  /** How fast the light changes: more than 1 where she comes through a door or a window. */
  protected haste = 1;
  /** A computer with weak graphics: light models begin sooner, and what is far away has fewer parts. */
  protected readonly weak: boolean;
  /** Trees and other large things, and small plants that are drawn only nearby. */
  protected readonly trees: Scatter;
  protected readonly plants: Scatter;
  protected readonly random: Random;
  protected readonly glows: Glow[] = [];
  protected readonly frame = emptyFrame();
  protected readonly v = new THREE.Vector3();
  private readonly day = new DaySky();
  /** In the order in which the look names them. */
  protected readonly weather: Weather[] = [];
  private readonly light = new THREE.Vector3();
  private lit = false;
  private built = false;
  /** Look of the night sky that is set. */
  private stars: SkyLook | null = null;

  constructor(
    protected readonly c: RoundContext,
    readonly look: RoundLook,
  ) {
    const { land, assets } = c;
    useClimate({ clear: true, ...look.climate });
    this.random = new Random(`${c.def.id} scenery`);
    this.weak = c.quality.density < 0.5;
    this.trees = this.weak ? new Scatter(assets, 30, FAR, (look.detail ?? 90) * 0.6) : new Scatter(assets, 60, FAR, look.detail ?? 90);
    this.plants = new Scatter(assets, 30, 120, 120);
    this.country = new Country(land, { ...FOREST, ...look.country }, look.hills, c.quality.mirror);
    this.pieces = new Pieces(land, look.pieces ?? {}, assets, look.season ?? AUTUMN, c.quality.shadows ? c.shadow : null, this.plants);
    this.things = new Things(c.round.ways[0] as (typeof c.round.ways)[number], assets, look.season, look, c.quality.shadows ? c.shadow : null);
    this.group.add(this.day.mesh, this.country.group, this.pieces.group, this.things.group, this.trees.group, this.plants.group);
    for (const [kind, amount] of look.weather ?? []) {
      const weather = new Weather(kind, amount, c.quality.density);
      this.weather.push(weather);
      this.group.add(weather.mesh);
    }
    this.adjust(1, 1);
  }

  /** Has to be called at the end of the constructor: everything that was scattered is built. */
  protected finish(): void {
    if (this.built) return;
    this.built = true;
    for (const { look, from, to } of this.decks()) this.deck(look, from, to);
    const shadow = this.c.quality.shadows ? this.c.shadow : undefined;
    this.trees.build(shadow, true, this.look.shadeless);
    for (const { root } of this.look.shadeless ? this.pieces.all : []) root.traverse((node) => {
      if (node instanceof THREE.Mesh && this.look.shadeless?.includes(materialName(node.material))) this.c.shadow.casters.delete(node);
    });
    this.plants.build(undefined, false);
    const byPlace = new Map<string, Glow[]>();
    for (const glow of this.glows) {
      const key = `${Math.round(glow.position.x / 120)}|${Math.round(glow.position.z / 120)}`;
      byPlace.set(key, [...(byPlace.get(key) ?? []), glow]);
    }
    for (const list of byPlace.values()) this.group.add(glowField(list));
  }

  // ----------------------------------------------------------------------------- for the rounds

  /** Where the way is not on the ground but on something built. */
  protected decks(): { look: string; from: number; to: number }[] {
    const { land, def } = this.c;
    const all: { look: string; from: number; to: number }[] = [];
    let open: { look: string; from: number; to: number } | null = null;
    for (let s = 0; s <= land.path.length; s += 0.5) {
      const look = def.stretches[land.stretch(s)]?.deck;
      const high = land.ground(s) - land.country(s) > 1.2 && Math.abs(land.ground(s + 0.5) - land.ground(s)) < 0.5 && !land.hole(s, 0);
      if (open && (!high || look !== open.look)) open = null;
      if (high && look && !open) all.push((open = { look, from: s, to: s }));
      if (open) open.to = s;
    }
    return all;
  }

  /** Builds what she walks on high above the ground. Without a look of its own: a boardwalk with railings of rope. */
  protected deck(_look: string, from: number, to: number): void {
    const { land, shadow, quality } = this.c;
    const { random } = this;
    const { path } = land;
    const wood = tone(this.look.season.wood);
    const bark = tone(this.look.season.bark);
    const step = 0.78;
    // A short rest belongs to the piece before it.
    for (let start = from, end = from; to - start > 2; start = end) {
      end = to - start < 30 ? to : start + 24;
      const boards: THREE.BufferGeometry[] = [];
      const ropes: THREE.BufferGeometry[] = [];
      const posts: THREE.BufferGeometry[] = [];
      const origin = this.point(start, 0, land.ground(start), new THREE.Vector3());
      const local = (s: number, x: number, y: number): THREE.Vector3 => this.point(s, x, y, new THREE.Vector3()).sub(origin);
      for (let s = start; s < end; s += step) {
        const wide = land.width(s);
        const rise = Math.atan2(land.ground(s + step) - land.ground(s), step);
        if (Math.abs(rise) > 0.7) continue;
        // Every row is made of a few boards of different length and colour.
        const cuts = [-wide - random.range(0.1, 0.4), random.range(-0.6, -0.1) * wide, random.range(0.05, 0.6) * wide, wide + random.range(0.1, 0.4)];
        for (let i = 0; i < 3; i++) {
          const [a, b] = [cuts[i] as number, cuts[i + 1] as number];
          const q = local(s + step / 2, (a + b) / 2, land.ground(s + step / 2) - 0.1 + random.range(-0.02, 0.02));
          boards.push(board([q.x, q.y, q.z], [b - a - 0.05, 0.2, step * 0.93], mottled(new THREE.Color(), wood, new THREE.Vector3(s, i * 7, 1), 0.3, 1), { turn: -path.heading(s) + random.range(-0.02, 0.02), tilt: rise, shift: s * 1.3 + i }));
        }
      }
      for (const side of [-1, 1]) {
        const beam = Array.from({ length: 7 }, (_, i) => {
          const s = start + ((end - start) * i) / 6;
          const p = local(s, side * land.width(s) * 0.7, land.ground(s) - 0.5);
          return [p.x, p.y, p.z] as const;
        });
        posts.push(bough(beam, () => 0.3, (_t, _a, p, out) => mottled(out, bark, p, 0.2, 0.8), { sides: 8, rows: 14 }));
        for (let s = start + 1; s < end; s += 4) {
          const x = side * (land.width(s) + 0.1);
          const a = local(s, x, land.ground(s));
          posts.push(bough([[a.x, a.y - 0.5, a.z], [a.x, a.y + 0.6, a.z], [a.x, a.y + 1.35, a.z]], () => 0.13, (_t, _a, p, out) => mottled(out, bark, p), { sides: 7, rows: 5 }));
          const b = local(Math.min(end, s + 4), side * (land.width(s + 4) + 0.1), land.ground(Math.min(to, s + 4)));
          for (const high of [0.65, 1.22]) ropes.push(bough([[a.x, a.y + high, a.z], [(a.x + b.x) / 2, (a.y + b.y) / 2 + high - 0.2, (a.z + b.z) / 2], [b.x, b.y + high, b.z]], () => 0.055, (t, _a, _p, out) => out.copy(tone('#d9c08a')).multiplyScalar(0.85 + 0.15 * Math.sin(t * 60)), { sides: 5, rows: 9, rough: 0 }));
        }
      }
      const moss: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 3; i++) {
        const s = random.range(start, end);
        const p = local(s, random.range(-0.7, 0.7) * land.width(s), land.ground(s) + 0.01);
        moss.push(cushion(random.range(0.5, 1.2), random.range(0.5, 1.1), random, tone(this.look.season.moss), { thick: 0.05 }).translate(p.x, p.y, p.z));
      }
      const group = new THREE.Group();
      if (boards.length > 0) group.add(part(join(boards), 'wood'), part(join(ropes), 'cloth'), part(join(posts), 'bark', 'still'), part(join(moss), 'moss'));
      group.position.copy(origin);
      group.updateMatrixWorld(true);
      if (quality.shadows) shadow.add(group);
      this.still(group, start, end);
    }
  }

  private readonly stills: { root: THREE.Object3D; from: number; to: number }[] = [];

  /** Adds something that never moves, and hides it while it is far away. */
  protected still(root: THREE.Object3D, from: number, to: number): void {
    root.traverse((node) => {
      node.updateMatrix();
      node.matrixAutoUpdate = false;
    });
    root.updateMatrixWorld(true);
    this.group.add(root);
    this.stills.push({ root, from, to });
  }

  /** World position at a real height. */
  protected point(s: number, x: number, y: number, out = new THREE.Vector3()): THREE.Vector3 {
    this.c.land.path.point(s, x, 0, out);
    out.y = y;
    return out;
  }

  /** Way position at which a zone begins, and its length. */
  protected zone(name: string): { from: number; to: number; long: number } {
    const { def, land } = this.c;
    const i = def.stretches.findIndex((stretch) => stretch.zone === name);
    if (i < 0) throw new Error(`No zone ${name}`);
    const from = land.path.starts[i] as number;
    const long = (def.stretches[i] as { length: number }).length;
    return { from, to: from + long, long };
  }

  /** World position; `y` above the ground of the country there. */
  protected at(s: number, x: number, y = 0, out = new THREE.Vector3()): THREE.Vector3 {
    this.country.point(s, x, out);
    out.y += y;
    return out;
  }

  /** Angle around Y for something that shall look back along the way, towards the one who comes. */
  protected towards(s: number, turn = 0): number {
    return -this.c.land.path.heading(s) + turn;
  }

  /** Puts a model beside the way for good. Its colour only counts for leaves and for models without textures. */
  protected put(model: string, s: number, x: number, scale: number | [number, number, number] = 1, o: { y?: number; turn?: number; tilt?: number; lean?: number; color?: THREE.ColorRepresentation; far?: string; variant?: string; small?: boolean } = {}): void {
    const p = this.at(s, x, o.y ?? 0, this.v);
    (o.small ? this.plants : this.trees).add(model, s, transform(p.x, p.y, p.z, o.turn ?? this.random.range(0, 6.28), scale, o.tilt ?? 0, o.lean ?? 0), {
      ...(o.far ? { far: o.far } : {}),
      ...(o.color ? { color: new THREE.Color(o.color) } : {}),
      ...(o.variant ? { variant: o.variant } : {}),
    });
  }

  /** Is there room for a thing with this radius beside the way? Not on the way, not in water, not in front of answers. */
  protected free(s: number, x: number, radius: number): boolean {
    const { land, def } = this.c;
    const out = Math.abs(x) - radius - land.width(clamp(s, 0, land.path.length));
    if (out < 0.4) return false;
    if (land.holes.some((hole) => s > hole.from - 3 - radius && s < hole.to + 3 + radius)) return false;
    // Around a stop there has to be room for all answers.
    const stretch = def.stretches[land.stretch(clamp(s, 0, land.path.length))];
    return !(stretch?.stop && out < 3);
  }

  /**
   * A wood on both sides of the way: trees that stand closer the farther away they are. `kinds`: model, its light twin, size, share, and
   * colours for its leaves: `colors` of their own (autumn), or `tints` for the green they have.
   */
  protected wood(from: number, to: number, o: { kinds: readonly { model: string; far: string; size: readonly [number, number]; share: number; colors?: readonly string[]; tints?: readonly string[] }[]; every: number; near?: number; reach?: number; side?: -1 | 1 }): void {
    const { random } = this;
    const { every, near = 3.5, reach = 120 } = o;
    const total = o.kinds.reduce((sum, kind) => sum + kind.share, 0);
    const count = Math.round((((to - from) / every) * reach) / 26 * Math.max(0.45, Math.min(1.1, this.c.quality.density)));
    for (let i = 0; i < count; i++) {
      const s = random.range(from, to);
      const side = o.side ?? random.pick([-1, 1]);
      const x = side * (this.c.land.width(clamp(s, 0, this.c.land.path.length)) + near + reach * random.next() ** 1.5);
      let pick = random.range(0, total);
      const kind = o.kinds.find((each) => (pick -= each.share) <= 0) ?? (o.kinds[0] as (typeof o.kinds)[number]);
      const size = random.range(...kind.size);
      if (!this.free(s, x, 1.1 * size)) continue;
      const color = kind.colors ? random.pick(kind.colors) : undefined;
      // Deep in the wood only the outline of a tree can be seen.
      const deep = Math.abs(x) > 95;
      this.put(deep ? kind.far : kind.model, s, x, size, { y: -0.2, far: deep ? (kind.model.includes('spruce') ? 'spruce_far' : 'round_far') : kind.far, ...(color ? { color, variant: 'dry' } : kind.tints ? { color: random.pick(kind.tints) } : {}) });
    }
  }

  /** Low plants along both edges of the way, so that one sees where it ends. */
  protected border(from: number, to: number, o: { models: readonly { model: string; size: readonly [number, number]; share: number; colors?: readonly string[] }[]; every: number; reach?: number }): void {
    const { random } = this;
    const { land } = this.c;
    const { every, reach = 5 } = o;
    const total = o.models.reduce((sum, kind) => sum + kind.share, 0);
    for (const side of [-1, 1] as const) {
      for (let s = from; s < to; s += random.range(0.6, 1.4) * every) {
        let pick = random.range(0, total);
        const kind = o.models.find((each) => (pick -= each.share) <= 0) ?? (o.models[0] as (typeof o.models)[number]);
        const size = random.range(...kind.size);
        const x = side * (land.width(clamp(s, 0, land.path.length)) + 0.7 * size + reach * random.next() ** 2);
        if (!this.free(s, x, 0.3 * size)) continue;
        const color = kind.colors ? random.pick(kind.colors) : undefined;
        this.put(kind.model, s, x, size, { small: true, y: -0.05, ...(color ? { color, variant: 'dry' } : {}) });
      }
    }
  }

  protected lamp(position: THREE.Vector3, color: THREE.ColorRepresentation, radius: number, power = 1, flicker = 0, halo = 0): void {
    const tone = new THREE.Color(color);
    this.c.lamps.add({ position: position.clone(), color: tone.clone().multiplyScalar(power), radius, flicker });
    if (halo > 0) this.glows.push({ position: position.clone(), size: halo, color: tone.clone().multiplyScalar(0.8) });
  }

  /** Only the leaves of a tree, with their lowest ones at the height 0: for the crowns of giant trees. Returns the name of the new model. */
  protected leavesOf(model: string): string {
    const { assets } = this.c;
    const name = `${model} leaves`;
    if (assets.has(name)) return name;
    const root = new THREE.Group();
    const box = new THREE.Box3();
    for (const { geometry, material, matrix } of assets.parts(model)) {
      if (material.name.replace(/\.\d+$/, '') !== 'leaf') continue;
      const mesh = new THREE.Mesh(geometry, material);
      mesh.applyMatrix4(matrix);
      mesh.updateMatrix();
      geometry.computeBoundingBox();
      box.union((geometry.boundingBox as THREE.Box3).clone().applyMatrix4(matrix));
      root.add(mesh);
    }
    for (const mesh of root.children) mesh.position.y -= box.min.y;
    assets.register(name, root);
    return name;
  }

  protected model(name: string, variant = ''): THREE.Object3D {
    const object = dress(this.c.assets.clone(name), variant);
    object.position.set(0, 0, 0);
    return object;
  }

  // --------------------------------------------------------------------------- while it runs

  /** Light and haze of a place; a round may tell inside from outside within a zone. */
  protected moodAt(s: number): RoundMood {
    const { land, def } = this.c;
    const zone = def.stretches[land.stretch(clamp(s, 0, land.path.length - 1))]?.zone ?? 'all';
    const mood = this.look.moods[zone] ?? this.look.moods.all;
    return this.c.night ? nightly(mood) : mood;
  }

  /** The light of the place where she is, at once: after a hollow or a jump to another place. */
  relight(s: number): void {
    this.lit = false;
    this.adjust(s, 1);
  }

  /** World height of the mist: it lies on the country, wherever that is. */
  protected mistLevel(s: number, above: number): number {
    return above + this.c.land.country(s);
  }

  /** Light, sky and haze move towards those of the place she is at. */
  private adjust(s: number, k: number): void {
    const { path } = this.c.land;
    const mood = this.moodAt(s);
    const { post } = this.c;
    blendMood(mood, k, post);
    // Also when she goes down fast.
    G.uHaze.value.z += (this.mistLevel(clamp(s, 0, path.length), mood.mistHeight) - G.uHaze.value.z) * (1 - (1 - k) ** 4);
    for (const key of GRADES) if (mood.grade?.[key] !== undefined) post.settings[key] += ((mood.grade[key] as number) - post.settings[key]) * k;
    if (mood.sky) this.day.look(mood.sky, k);
    this.day.mesh.visible = mood.sky !== null;
    this.c.sky.mesh.visible = mood.sky === null;
    if (!mood.sky && this.stars !== (mood.night ?? NIGHT_SKY)) {
      this.stars = mood.night ?? NIGHT_SKY;
      this.c.sky.look(this.stars);
    }
    const heading = path.heading(clamp(s, 0, path.length)) + (mood.sun[0] * Math.PI) / 180;
    const up = (mood.sun[1] * Math.PI) / 180;
    this.light.set(Math.sin(heading) * Math.cos(up), Math.sin(up), -Math.cos(heading) * Math.cos(up)).normalize();
    if (!this.lit) G.uMoonDir.value.copy(this.light);
    else G.uMoonDir.value.lerp(this.light, 1 - (1 - k) ** 0.5).normalize();
    this.lit = true;
  }

  /** Each picture, before it is drawn. */
  update(dt: number, round: Round, _camera: THREE.PerspectiveCamera): void {
    const { s } = round.body;
    this.adjust(s, 1 - Math.exp(-dt * 0.9 * this.haste));
    this.country.update(s, FAR);
    this.pieces.update(dt, s, round.clock);
    this.things.update(dt, round);
    for (const { root, from, to } of this.stills) root.visible = to > s - 80 && from < s + FAR;
    this.trees.update(s);
    this.plants.update(s);
  }

  /** Extra pictures before the main one: what the water mirrors. */
  before(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    this.trees.mirror(true);
    this.country.before(renderer, scene, camera, this.c.round.body.s);
    this.trees.mirror(false);
  }

  /** Everybody who waits for a letter is there. A round may move them: into a door, onto a balcony, along with something that rolls. */
  meet(_people: People): void {}

  /** Named moments of the script. */
  cue(_name: string, _round: Round): void {}

  /** Everything that happens in the round. */
  event(event: RoundEvent, round: Round): void {
    const { body } = round;
    if (event.type === 'jump' && event.bounce) {
      const piece = this.pieces.all.reduce<(typeof this.pieces.all)[number] | null>((best, each) => (each.solid.bounce > 0 && (!best || Math.hypot(each.solid.s - body.s, each.solid.x - body.x) < Math.hypot(best.solid.s - body.s, best.solid.x - body.x)) ? each : best), null);
      if (piece) piece.kick = 1;
    } else if (event.type === 'fall' && event.look === 'water') this.country.splash(body.s, body.x, 1.6, G.uTime.value);
  }

  dispose(): void {
    this.trees.dispose();
    this.plants.dispose();
    this.country.dispose();
    this.pieces.dispose();
    this.day.dispose();
    for (const { root } of this.stills) root.traverse((node) => {
      if (node instanceof THREE.Mesh && node.userData.own) (node.geometry as THREE.BufferGeometry).dispose();
    });
    for (const weather of this.weather) weather.dispose();
    this.c.sky.mesh.visible = true;
  }
}

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
