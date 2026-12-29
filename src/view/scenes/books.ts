import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity, FlightEvent, Section } from '../../game/types';
import { lightShaft, mistField } from '../air';
import { G, GLSL_HAZE, GLSL_SHARED, shared } from '../globals';
import { blendMood, LevelScenery, type Mood, type RibbonPart, type SceneryContext } from '../scenery';
import { Scatter, transform } from '../scatter';
import type { SkyLook } from '../sky';
import { bookSurface } from './books-backs';
import { Dome, planDome } from './books-dome';
import { Avalanche, FALL, hallOfGiants } from './books-fall';
import { desk, hall, maps, reading } from './books-halls';
import { Drinkers, Flocks, Nestlings } from './books-life';
import { behind, hill, type Hill, type Meadow } from './books-outside';
import { gilding, heaven } from './books-print';
import { bookGate, canyon, type CanyonLook, type Putting, type Site, type Span } from './books-rooms';
import { SecretShelf } from './books-secret';
import { openBook, type Setting, Things } from './books-things';
import { type Face, Room } from './room';

/** Flight 1 of the library: through the open window into a canyon of bookshelves, where books nest like birds. */

const mood = (over: Partial<Mood> = {}): Mood => ({
  ambientTop: '#4a7488', ambientBottom: '#84502e', moon: '#c4d8ff', moonPower: 1.05, hazeLow: '#24505e', hazeHigh: '#10283a', hazeMoon: '#3a5a68',
  haze: 0.0044, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.2, ...over,
});

/** What a zone is: its light, where the moon stands as seen in flight, and how large its room is for the things in it. */
interface Quarter {
  mood: Mood;
  moon: readonly [right: number, up: number];
  floor: number;
  half: number;
}

const WARM = '#ffb35a';
const CANYONS: Readonly<Record<string, CanyonLook>> = {
  canyon: { half: 42, floor: -74, top: 74, edge: [16.4, 21], lamp: WARM, moon: '#a9c8ff', cloth: '#8c2434', galleries: [-24, 31], rails: [9], mist: '#5fa0b8', guests: 'nests', letters: 0 },
  ladders: { half: 37, floor: -62, top: 60, edge: [15.8, 18.4], wood: new THREE.Color('#a8c8a0'), books: new THREE.Color('#f0ffe4'), lamp: '#ffc266', moon: '#d8e8b8', cloth: '#2f5a40', galleries: [-29], rails: [13, -14], mist: '#7ab890', guests: 'soldiers', letters: 14 },
  folios: { half: 35, floor: -50, top: 58, edge: [17.4, 18.6], wood: new THREE.Color('#d89a94'), books: new THREE.Color('#ffd4dc'), style: 'works', lamp: '#ff9a5a', moon: '#e0b8ff', cloth: '#7a1c34', galleries: [], rails: [], mist: '#a86a90' },
  drawers: { half: 32, floor: -48, top: 48, edge: [17, 18], lamp: '#ffc878', moon: '#cfe0ff', cloth: '#2c4a7c', galleries: [], rails: [16], mist: '#8aa0c0' },
  corner: { half: 40, floor: -70, top: 66, edge: [16.4, 19], lamp: WARM, moon: '#ffe0b0', cloth: '#8c2434', galleries: [-24], rails: [9], mist: '#b8906a' },
};
const deep = (zone: string): Pick<Quarter, 'floor' | 'half'> => { const { floor, half } = CANYONS[zone] as CanyonLook; return { floor, half }; };

const QUARTERS: Record<string, Quarter> = {
  hill: { floor: -46, half: 90, moon: [-128, 27], mood: mood({ ambientTop: '#4e5ab8', ambientBottom: '#3c2c50', moon: '#c4d0ff', moonPower: 1.15, hazeLow: '#4a4a9c', hazeHigh: '#141848', hazeMoon: '#8a94e0', haze: 0.0018, exposure: 1.12 }) },
  hall: { floor: -38, half: 47, moon: [122, 42], mood: mood({ ambientTop: '#8a7c70', ambientBottom: '#a06a38', moon: '#e4dcff', moonPower: 0.95, hazeLow: '#6e5438', hazeHigh: '#2c2a40', hazeMoon: '#5a5044', haze: 0.0029 }) },
  canyon: { ...deep('canyon'), moon: [125, 40], mood: mood() },
  ladders: { ...deep('ladders'), moon: [128, 44], mood: mood({ ambientTop: '#5a8064', ambientBottom: '#86602c', moon: '#eaf0c8', hazeLow: '#2c503c', hazeHigh: '#10261e', hazeMoon: '#4a5a40', haze: 0.0046 }) },
  folios: { ...deep('folios'), moon: [120, 40], mood: mood({ ambientTop: '#745088', ambientBottom: '#943e30', moon: '#e8c8ff', hazeLow: '#4e2644', hazeHigh: '#1e1232', hazeMoon: '#5a3458', haze: 0.0048 }) },
  drawers: { ...deep('drawers'), moon: [124, 42], mood: mood({ ambientTop: '#6e80a0', ambientBottom: '#a06e34', moon: '#ffe8c4', hazeLow: '#5a5c66', hazeHigh: '#22304a', hazeMoon: '#5a5a58', haze: 0.0042, exposure: 1.18 }) },
  desk: { floor: -9.4, half: 60, moon: [130, 46], mood: mood({ ambientTop: '#424c90', ambientBottom: '#54404a', moon: '#b8c4ff', moonPower: 0.62, hazeLow: '#20285a', hazeHigh: '#0c102e', hazeMoon: '#2c3468', haze: 0.0034, exposure: 1.22 }) },
  maps: { floor: -14, half: 33, moon: [118, 40], mood: mood({ ambientTop: '#648e88', ambientBottom: '#946a3c', moon: '#e4f0ff', hazeLow: '#40706a', hazeHigh: '#1a3230', hazeMoon: '#4a6a60', haze: 0.0044 }) },
  reading: { floor: -54, half: 60, moon: [104, 40], mood: mood({ ambientTop: '#6474b8', ambientBottom: '#465470', moon: '#ccdaff', moonPower: 1.35, hazeLow: '#364c84', hazeHigh: '#141e44', hazeMoon: '#4a5c98', haze: 0.0026, exposure: 1.16 }) },
  corner: { ...deep('corner'), moon: [122, 42], mood: mood({ ambientTop: '#746e7a', ambientBottom: '#906038', moon: '#ffe8cc', hazeLow: '#60503f', hazeHigh: '#28202c', hazeMoon: '#5a4a3c', haze: 0.0046 }) },
};
/** Light of the rooms that are more than a corridor. */
Object.assign(QUARTERS, {
  fall: { floor: FALL.floor, half: 92, moon: [116, 40], mood: mood({ ambientTop: '#8c7868', ambientBottom: '#a8683c', moon: '#ffe8cc', moonPower: 1.2, hazeLow: '#8a6544', hazeHigh: '#3a2a34', hazeMoon: '#8a7050', haze: 0.0032, exposure: 1.16 }) },
  dome: { floor: -74, half: 120, moon: [150, 44], mood: mood({ ambientTop: '#6474cc', ambientBottom: '#86624c', moon: '#ccd6ff', moonPower: 1.15, hazeLow: '#2e3f88', hazeHigh: '#161f58', hazeMoon: '#4a5aa0', haze: 0.0009, exposure: 1.2 }) },
  night: { floor: -60, half: 90, moon: [-24, 23], mood: mood({ ambientTop: '#5864c8', ambientBottom: '#3c325c', moon: '#d0dcff', moonPower: 1.5, hazeLow: '#4650a4', hazeHigh: '#161a52', hazeMoon: '#94a0ec', haze: 0.0022, exposure: 1.12 }) },
} satisfies Record<string, Quarter>);
/** Where a room ends, so far behind the last answers of its task; the desk keeps its page to itself. */
const SILL: Readonly<Record<string, number>> = { hill: 3, desk: 46 };

const SKY: SkyLook = { zenith: '#070b2c', middle: '#1c2468', horizon: '#4a4a9c', milky: '#a8b0ff', auroraA: '#6b9bff', auroraB: '#b06bff', aurora: 0.12, stars: 1, clouds: 0.45, moonSize: 0.12 };

/** Rooms are drawn up to this distance; there the dusk closes them. */
const VIEW = 280;
const BEHIND = 50;
/** So far the first room goes on behind the start, and the last one behind the end. */
const REAR = 250;

/** Parts of the level that follow one another in the same room. */
interface Stretch {
  zone: string;
  /** Of the script, and of the room: a room ends a little later than its last task. */
  from: number;
  to: number;
  room: Span;
  /** World height that the room is measured from: the way at its beginning. */
  level: number;
  /** On a patrol the way climbs or sinks all the time. Then the room goes with it, or it would lead through the floor. */
  sloping: boolean;
}

/** Zones in which nothing closes the view. */
const OPEN: ReadonlySet<string> = new Set(['hill', 'dome', 'night']);

/** The colour of the haze itself, so that nobody sees where it takes over. */
const duskMaterial = (): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    uniforms: shared(),
    vertexShader: 'varying vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * (viewMatrix * p); }',
    fragmentShader: `${GLSL_SHARED}${GLSL_HAZE} varying vec3 vP; void main() { gl_FragColor = vec4(hazeColor(normalize(vP - cameraPosition)), 1.0); }`,
  });

export class BooksScenery extends LevelScenery implements Site {
  readonly rng = new Random('books');
  private readonly stretches: Stretch[] = [];
  /** Things that throw no shadow: the books themselves, and whatever is small. */
  private readonly indoor: Scatter;
  /** Outside, where one can see far. */
  private readonly yard: Scatter;
  /** Ground, drawn only while the hero is between two places. */
  private readonly lands: { parts: readonly RibbonPart[]; from: number; to: number }[] = [];
  private readonly rooms: Room[] = [];
  private readonly strips: { node: THREE.Object3D; start: number; end: number; far: number }[] = [];
  private readonly lives: { from: number; to: number; live: (t: number, s: number, dt: number) => void }[] = [];
  private readonly dusk = new THREE.Mesh(new THREE.PlaneGeometry(340, 340), duskMaterial());
  private readonly things: Things;
  private readonly moon = new THREE.Vector3();
  private readonly birds: Flocks;
  private readonly moths: Flocks;
  private readonly nestlings: Nestlings;
  private readonly soldiers: Drinkers;
  private slope: Hill | null = null;
  private avalanche: Avalanche | null = null;
  private dome: Dome | null = null;
  private meadow: Meadow | null = null;
  private readonly secret: SecretShelf | null;
  private flight: Flight | null = null;
  /** When the window flew open, or -1. */
  private opened = -1;

  constructor(context: SceneryContext) {
    super(context, 40, VIEW, 95);
    const { assets, path, level } = context;
    this.things = new Things(assets);
    bookSurface();
    heaven();
    gilding();
    this.indoor = new Scatter(assets, 40, VIEW, 95);
    this.yard = new Scatter(assets, 60, 640, 130);
    this.birds = new Flocks(assets, 'flyer', 44);
    this.moths = new Flocks(assets, 'moth', 18);
    this.nestlings = new Nestlings(assets, 24);
    this.soldiers = new Drinkers(assets, 12);
    this.group.add(this.indoor.group, this.yard.group, this.birds.winged.group, this.moths.winged.group, this.nestlings.group, this.soldiers.group);
    level.sections.forEach(({ zone, length, climb = 0 }, i) => {
      const start = path.starts[i] as number;
      let last = this.stretches.at(-1);
      if (last?.zone === zone) last.to = start + length;
      else this.stretches.push((last = { zone, from: start, to: start + length, room: { from: start, to: start }, level: path.frame(start, this.frame).py, sloping: false }));
      last.sloping ||= climb !== 0;
    });
    this.stretches.forEach((stretch, i) => {
      const before = this.stretches[i - 1];
      // The opening shot looks back, and behind the end somebody may still be flying.
      stretch.room.from = before ? before.room.to : -REAR;
      stretch.room.to = i === this.stretches.length - 1 ? path.length + REAR : stretch.to + (SILL[stretch.zone] ?? 14);
    });
    const hidden = level.secrets?.[0];
    this.secret = hidden ? new SecretShelf(assets, hidden, context.post, () => this.flight?.s ?? 0) : null;
    if (this.secret) this.group.add(this.secret.group);
    this.stretches.forEach((stretch, i) => this.furnish(stretch, this.stretches[i + 1]));
    this.indoor.build(undefined);
    this.yard.build(context.quality.shadows ? context.shadow : undefined);
    this.dusk.userData.own = true;
    this.group.add(this.dusk);
    this.finish();
    context.sky.mesh.visible = true;
    context.sky.look(SKY);
    this.turnMoon(0, 1);
    blendMood(this.moodAt(0), 1, context.post);
  }

  /** Builds the room of a stretch. */
  private furnish({ zone, from, to, room }: Stretch, next: Stretch | undefined): void {
    const { path, quality, shadow } = this.c;
    const look = CANYONS[zone];
    const end = room.to - 8;
    if (look) {
      canyon(this, { from: room.from, to: end }, look);
      bookGate(this, end, look, look, look.lamp);
      if (zone === 'canyon') this.flocks(room.from, end);
    } else if (zone === 'hill') {
      this.slope = hill(this, { from: room.from, to: room.to });
      this.land(this.slope.ground, -1e6, room.to + 12);
      const { window } = this.slope;
      // They burst out of the window as soon as it is open.
      const back = new THREE.Vector3();
      this.birds.add(-1e6, room.to + 40, 22, (i, t, _s, at, along) => {
        const age = this.opened < 0 ? -1 : t - this.opened - 0.25 - i * 0.07;
        if (age < 0 || age > 7) return 0;
        const f = path.frame(room.to, this.frame);
        back.set(-f.tx, 0, -f.tz);
        const [wide, up] = [Math.sin(i * 2.4) * (9 + (i % 5) * 4), 7 + (i % 4) * 5];
        along.copy(back).multiplyScalar(30 + (i % 3) * 7).addScaledVector(at.set(f.rx, 0, f.rz), wide);
        along.y = up + 3 * Math.sin(t * 2 + i);
        at.copy(window).addScaledVector(along, age);
        at.y += 4 + 1.6 * Math.sin(t * 3 + i * 2);
        return 3 * THREE.MathUtils.smoothstep(age, 0, 0.5) * THREE.MathUtils.smoothstep(7 - age, 0, 1);
      }, 10);
    } else if (zone === 'fall') {
      hallOfGiants(this, { from: room.from, to: end });
      bookGate(this, end, { half: 93, floor: FALL.floor, top: 66 }, { wood: new THREE.Color('#d8b89c') });
      this.avalanche = new Avalanche(this, { from: room.from, to: end }, this.point(from + 20, 0, 0).y, quality.shadows ? shadow.casters : null, (id, options) => this.c.sound(id, options));
      this.group.add(this.avalanche.group);
      // They flee before it does.
      this.birds.add(from + 6, end + 30, 16, (i, t, s, at, along) => {
        const f = path.frame(Math.min(path.length, s + 44 + (i % 6) * 14 + 8 * Math.sin(t * 1.1 + i)), this.frame);
        const x = Math.sin(i * 2.4 + t * 0.5) * 15;
        const y = 13 + (i % 5) * 4 + 2 * Math.sin(t * 1.7 + i);
        at.set(f.px + f.rx * x, f.py + y, f.pz + f.rz * x);
        along.set(f.tx, 0.12 * Math.sin(t * 2 + i), f.tz);
        return (1.8 + (i % 3) * 0.4) * THREE.MathUtils.smoothstep(s, from + 6, from + 60);
      }, 12);
    } else if (zone === 'dome') {
      const plan = planDome(path, from, to, 74);
      this.dome = new Dome(this, plan);
      this.group.add(this.dome.group);
      this.birds.add(from - 60, plan.out + 10, 18, this.dome.circling, 6);
      if (next?.zone === 'night') {
        this.meadow = behind(this, { from: plan.out, to: path.length });
        this.land(this.meadow.ground, plan.out - 420, 1e6);
      }
    } else if (zone === 'hall') {
      hall(this, { from: room.from, to: end });
      bookGate(this, end, { half: 48, floor: -38, top: 60 }, { wood: new THREE.Color('#ffe2c4') });
    } else if (zone === 'desk') {
      desk(this, { from: room.from, to: room.to }, to);
      // Still a part of this room: the next one is measured from another height.
      bookGate(this, room.to - 0.1, { half: 66, floor: -46, top: 62 }, { wood: new THREE.Color('#9a90b0'), books: new THREE.Color('#a0a4d8') });
    } else if (zone === 'maps') {
      maps(this, { from: room.from, to: end });
      bookGate(this, end, { half: 34, floor: -26, top: 32 });
    } else if (zone === 'reading') {
      reading(this, { from: room.from, to: end }, this.hush(room));
      this.readers(room.from, end);
      bookGate(this, end, { half: 77, floor: -54, top: 76 }, { wood: new THREE.Color('#b8b0c8'), books: new THREE.Color('#a8b0d8') });
    }
  }

  /** Flocks that circle high between the shelves, and one that flies far ahead. */
  private flocks(from: number, to: number): void {
    const { path } = this.c;
    for (let s0 = from + 150, k = 0; s0 < to - 60; s0 += 165, k++) {
      const [turn, high] = [k % 2 ? 1 : -1, 21 + (k % 3) * 5];
      this.birds.add(s0 - 250, s0 + 50, 9, (i, t, _s, at, along) => {
        const a = turn * (t * 0.62 + i * 0.7);
        const f = path.frame(s0 + 34 * Math.cos(a), this.frame);
        const [x, y] = [11 * Math.sin(a), high + (i % 4) * 3.4 + 1.6 * Math.sin(t * 1.3 + i)];
        at.set(f.px + f.rx * x, f.py + y, f.pz + f.rz * x);
        const [ds, dx] = [-34 * Math.sin(a) * turn, 11 * Math.cos(a) * turn];
        along.set(f.tx * ds + f.rx * dx, 1.4 * Math.cos(t * 1.3 + i), f.tz * ds + f.rz * dx);
        return 1.7 + (i % 3) * 0.35;
      });
    }
    const first = from + 70;
    this.birds.add(first, first + 300, 7, (i, t, s, at, along) => {
      const [side, back] = [i % 2 ? 1 : -1, Math.ceil(i / 2)];
      const f = path.frame(Math.min(path.length, s + 74 + (s - first) * 0.42 - back * 6), this.frame);
      const [x, y] = [side * back * 3.6, 15 + 1.2 * Math.sin(t * 2 + i)];
      at.set(f.px + f.rx * x, f.py + y, f.pz + f.rz * x);
      along.set(f.tx, f.ty + 0.05, f.tz);
      return 2.1;
    });
  }

  /** Moths with reading glasses: some around the chandeliers, two that keep her company for a while. */
  private readers(from: number, to: number): void {
    const { path } = this.c;
    this.moths.add(from - 40, to, 14, (i, t, s, at, along) => {
      const s0 = from + 12 + (Math.floor((s - from) / 52) + (i % 3)) * 52 + 26;
      const f = path.frame(Math.max(0, s0), this.frame);
      const a = t * (0.7 + (i % 4) * 0.13) * (i % 2 ? 1 : -1) + i * 1.9;
      const r = 15 + (i % 5) * 4;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      at.set(f.px + f.rx * x + f.tx * z, f.py + 30 + ((i * 5) % 14) + 2 * Math.sin(t * 1.9 + i), f.pz + f.rz * x + f.tz * z);
      const way = i % 2 ? 1 : -1;
      along.set((-f.rx * Math.sin(a) + f.tx * Math.cos(a)) * way, 0.2 * Math.cos(t * 1.9 + i), (-f.rz * Math.sin(a) + f.tz * Math.cos(a)) * way);
      return 2.2;
    }, 14);
    const meet = from + 120;
    this.moths.add(meet, meet + 260, 2, (i, t, s, at, along) => {
      const side = i ? 1 : -1;
      const f = path.frame(s + 26 + 5 * Math.sin(t * 0.6 + i * 2), this.frame);
      const [x, y] = [side * (17 + 1.6 * Math.sin(t * 0.9 + i)), 5 + 2 * Math.sin(t * 1.3 + i * 3)];
      at.set(f.px + f.rx * x, f.py + y, f.pz + f.rz * x);
      along.set(f.tx - f.rx * side * 0.35, 0.1 * Math.cos(t * 1.3), f.tz - f.rz * side * 0.35);
      return 1.7 * THREE.MathUtils.smoothstep(s, meet, meet + 30) * THREE.MathUtils.smoothstep(meet + 260 - s, 0, 40);
    }, 13);
  }

  /** Where the cat sleeps: a little behind the line that asks for silence. */
  private hush({ from, to }: Span): number | null {
    const { level, path } = this.c;
    const i = level.sections.findIndex((s, k) => s.lines?.some(({ line }) => line === 'books.hush') && (path.starts[k] as number) >= from - 60 && (path.starts[k] as number) < to);
    if (i < 0) return (from + to) / 2;
    return (path.starts[i] as number) + ((level.sections[i] as Section).lines?.find(({ line }) => line === 'books.hush')?.at ?? 0) + 50;
  }

  // ---------------------------------------------------------------------------- the site

  get assets(): SceneryContext['assets'] {
    return this.c.assets;
  }
  get path(): SceneryContext['path'] {
    return this.c.path;
  }

  private stretch(s: number): Stretch {
    return this.stretches.find((q) => s < q.room.to) ?? (this.stretches.at(-1) as Stretch);
  }

  /** World height from which everything at a place is measured. */
  private levelAt(s: number, { level, sloping } = this.stretch(s)): number {
    return sloping ? this.path.frame(s, this.frame).py : level;
  }

  point(s: number, x: number, y: number): THREE.Vector3 {
    const level = this.levelAt(s);
    const f = this.path.frame(s, this.frame);
    return new THREE.Vector3(f.px + f.rx * x, level + y, f.pz + f.rz * x);
  }

  place(s: number, x: number, y: number, turn = 0, scale: number | [number, number, number] = 1, tiltX = 0, tiltZ = 0): THREE.Matrix4 {
    const p = this.point(s, x, y);
    return transform(p.x, p.y, p.z, -this.path.heading(s) + turn, scale, tiltX, tiltZ);
  }

  put(model: string, s: number, place: THREE.Matrix4, { cast = false, wide = false, ...options }: Putting = {}): void {
    (wide ? this.yard : cast ? this.scatter : this.indoor).add(model, Math.max(0, s), place, options);
  }

  private land(parts: readonly RibbonPart[], from: number, to: number): void {
    for (const { mesh } of parts) this.group.add(mesh);
    this.lands.push({ parts, from, to });
  }

  nest(s: number, place: THREE.Matrix4): void {
    this.put('nest', s, place);
    this.nestlings.settle(s, place, Math.round(s));
  }

  drinkers(s: number, place: THREE.Matrix4): void {
    this.put(openBook(this.assets), s, place);
    for (const [k, [x, z, turn]] of ([[-3.4, 2.6, 2.6], [3.6, 1.6, -2.4], [0.4, -3.4, 0.2]] as const).entries()) this.soldiers.sit(s, place.clone().multiply(transform(x, 3.1, z, turn, 1.9)), k * 2.1 + s);
  }

  room(list: readonly Face[], from: number, to: number, step = 10, variant = ''): void {
    const room = new Room(this.path, list, { from, to, step, chunk: 5, variant });
    // The way climbs and sinks, floors do not. The first texture coordinate of a room is the place along the way.
    const stretch = this.stretch((from + to) / 2);
    for (const { mesh } of room.parts) {
      const [position, uv] = [mesh.geometry.getAttribute('position'), mesh.geometry.getAttribute('uv')];
      for (let i = 0; i < position.count; i++) {
        const s = uv.getX(i);
        position.setY(i, position.getY(i) + this.levelAt(s, stretch) - this.path.frame(s, this.frame).py);
      }
      mesh.geometry.computeBoundingSphere();
    }
    this.group.add(room.group);
    this.rooms.push(room);
  }

  override lamp(position: THREE.Vector3, color: string, radius: number, power: number, flicker = 0, halo = 0): void {
    super.lamp(position, color, radius, power, flicker, halo);
  }

  halo(position: THREE.Vector3, size: number, color: string, power = 0.8): void {
    this.glows.push({ position, size, color: new THREE.Color(color).multiplyScalar(power) });
  }

  shaft(s: number, from: THREE.Vector3, to: THREE.Vector3, color: string, power: number, wide: number): void {
    const way = to.clone().sub(from);
    const beam = lightShaft(color, wide, wide * 1.7, way.length(), power);
    beam.position.copy(from);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), way.normalize());
    this.stand(beam, s, 40);
  }

  mist(places: readonly { position: THREE.Vector3; size: number }[], color: string, power: number): void {
    if (places.length > 0) this.group.add(mistField(places, color, power));
  }

  stand(node: THREE.Object3D, s: number, reach = 12, far = VIEW, cast = false): void {
    this.group.add(node);
    this.strips.push({ node, start: s - reach, end: s + reach, far });
    if (cast && this.c.quality.shadows) this.c.shadow.add(node);
  }

  each(from: number, to: number, live: (t: number, s: number, dt: number) => void): void {
    this.lives.push({ from, to, live });
  }

  // --------------------------------------------------------------------------- obstacles

  /** The room around an obstacle, measured from the way. */
  private setting(e: Entity): Setting {
    const stretch = this.stretch(e.s);
    const level = this.levelAt(e.s, stretch);
    const f = this.path.frame(e.s, this.frame);
    const { floor, half } = QUARTERS[stretch.zone] ?? (QUARTERS.canyon as Quarter);
    return { floor: floor - (f.py - level), half, width: f.width, height: f.height };
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    return this.things.obstacle(e, this.setting(e));
  }

  /** Walls, rings and arms (see `HazardHooks`). */
  hazard(e: Entity): THREE.Object3D | null {
    return this.things.hazard(e, this.setting(e));
  }

  // ------------------------------------------------------------------------------ update

  /** The moon shines through the windows of every room from the same side. */
  private turnMoon(s: number, k: number): void {
    const { zone, from, to } = this.stretch(s);
    const [right, up] = (QUARTERS[zone] ?? (QUARTERS.canyon as Quarter)).moon;
    const now = this.moon.copy(G.uMoonDir.value);
    this.moonAt((from + to) / 2, right, up);
    G.uMoonDir.value.lerpVectors(now, G.uMoonDir.value, k).normalize();
  }

  private moodAt(s: number): Mood {
    return (QUARTERS[this.stretch(s).zone] ?? (QUARTERS.canyon as Quarter)).mood;
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    this.indoor.update(s);
    this.yard.update(s);
    const t = G.uTime.value;
    this.things.update(s, t);
    this.birds.update(t, s);
    this.moths.update(t, s);
    this.nestlings.update(t, s);
    this.soldiers.update(t, s);
    this.avalanche?.update(t, dt, s);
    this.dome?.update(t, dt, s);
    for (const { parts, from, to } of this.lands) for (const { mesh, start, end } of parts) mesh.visible = s > from && s < to && end > s - 260 && start < s + 700;
    for (const { from, to, live } of this.lives) if (s > from && s < to) live(G.uTime.value, s, dt);
    // The opening shot looks back.
    const back = s < 90 ? REAR : BEHIND;
    for (const room of this.rooms) room.update(s, VIEW, back);
    for (const { node, start, end, far } of this.strips) node.visible = end > s - back && start < s + far;
    blendMood(this.moodAt(s), 1 - Math.exp(-dt * 2.4), this.c.post);
    this.turnMoon(s, 1 - Math.exp(-dt * 3));
    const last = s + VIEW - 4;
    this.dusk.visible = !OPEN.has(this.stretch(s).zone) && !OPEN.has(this.stretch(last).zone);
    this.dusk.position.copy(this.at(last, 0, 0));
    this.dusk.rotation.y = -this.path.heading(last);
  }

  override cue(name: string, _flight: Flight): void {
    if (name === 'casement') {
      this.slope?.open();
      this.opened = G.uTime.value;
      // The window itself is heard in the soundtrack, the books that fly out are heard here.
      this.c.sound('flap_big', { gain: 0.8, delay: 0.7 });
    } else if (name === 'topple') this.avalanche?.topple();
    else if (name === 'crash') this.avalanche?.meet();
    else if (name === 'ink') this.meadow?.spill();
    else if (name === 'stars') this.dome?.wake();
  }

  override event(event: FlightEvent, flight: Flight): void {
    if (event.type !== 'door') return;
    this.flight = flight;
    const { parent } = this.group;
    const passage = flight.ways[event.secret + 1];
    if (event.phase === 'enter' && parent && passage) this.secret?.enter(parent, passage.path);
    else this.secret?.leave(this.group);
  }

  override dispose(): void {
    super.dispose();
    for (const each of [this.indoor, this.yard, this.birds, this.moths, this.nestlings, this.soldiers, this.avalanche, this.dome, this.secret]) each?.dispose();
  }
}
