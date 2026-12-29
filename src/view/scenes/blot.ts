import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import { BLOT } from '../../game/levels/blot';
import type { Entity, FlightEvent } from '../../game/types';
import { lightShaft, mistField } from '../air';
import { G, GLSL_HAZE, GLSL_SHARED, shared } from '../globals';
import { Scatter, transform } from '../scatter';
import { blendMood, LevelScenery, type Mood, type SceneryContext } from '../scenery';
import type { SkyLook } from '../sky';
import { farewell, libraryWell, overTheRoof } from './blot-free';
import { hall } from './blot-hall';
import { lake, type Splash } from './blot-ink';
import type { Live, Placed, Putting, Side, Site, Span, Spring } from './blot-kit';
import { bellyRoom, kitchen, larder } from './blot-larder';
import { barrel, lastPage } from './blot-page';
import { bedroom, postOffice, postSign } from './blot-post';
import { type Bay, Burrow, type Hollow, type Light, MOUTH, NECK, type Neck, type Paper, paper, type Reach } from './blot-shell';
import { melted } from './blot-props';
import { School } from './blot-school';
import { type Setting, Things } from './blot-things';

/** Flight 4 of the library: down through a fountain pen into the den of Captain Kaňka, and up again with all the letters. */

const mood = (over: Partial<Mood> = {}): Mood => ({
  ambientTop: '#3a3468', ambientBottom: '#33233c', moon: '#ffd8a8', moonPower: 0.5, hazeLow: '#161238', hazeHigh: '#0b091e', hazeMoon: '#2a2240',
  haze: 0.0046, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.2, ...over,
});

/** What a zone is: its light, where that comes from as seen in flight, and what has been dug there. */
interface Quarter {
  mood: Mood;
  moon: readonly [right: number, up: number];
  hollow?: Hollow;
  paper?: Paper;
}

const bay = (s: number, x: number, y: number, long: number, wide: number, tall: number): Bay => ({ s, x, y, long, wide, tall });

/** Every room has its own colour, and all of them are dark: what is bright are the candles. */
const QUARTERS: Record<string, Quarter> = {
  page: { moon: [24, 30], mood: mood({ ambientTop: '#4452a4', ambientBottom: '#34326c', moon: '#cfdaff', moonPower: 0.95, hazeLow: '#1a2260', hazeHigh: '#0a0e34', hazeMoon: '#3c4c98', haze: 0.0019, exposure: 1.08 }) },
  pen: { moon: [20, 62], mood: mood({ ambientTop: '#3e5be3', ambientBottom: '#453667', moon: '#c8dcff', moonPower: 0.8, hazeLow: '#182ab6', hazeHigh: '#101660', hazeMoon: '#314cd8', haze: 0.0044 }) },
  // Still blue, and the first candles.
  tank: { moon: [110, 56], mood: mood({ ambientTop: '#3e52c7', ambientBottom: '#3b315c', moon: '#d8dcff', hazeLow: '#182390', hazeHigh: '#0d1346', hazeMoon: '#3141ba', haze: 0.0048 }), hollow: { half: 30, top: 26, floor: -13 }, paper: { wall: '#3c4688', floor: '#343c78', ink: 0.62, written: 0.1 } },
  // Bottle green, brass and amber.
  stamps: { moon: [118, 52], mood: mood({ ambientTop: '#3e7772', ambientBottom: '#3e334c', moon: '#ffd9a0', moonPower: 0.55, hazeLow: '#1a4d50', hazeHigh: '#0d2033', hazeMoon: '#314c3b' }), hollow: { half: 27, top: 33, floor: -11.5 }, paper: { wall: '#466a58', floor: '#3a4c48', ink: 0.36, written: 0.42 } },
  // Plum, and one candle.
  bed: { moon: [104, 44], mood: mood({ ambientTop: '#6c4197', ambientBottom: '#512e5c', moon: '#ffb884', moonPower: 0.42, hazeLow: '#381a62', hazeHigh: '#180d30', hazeMoon: '#4e2b56' }), hollow: { half: 26, top: 21, floor: -11, bays: [bay(200, 0, 2, 110, 44, 27)] }, paper: { wall: '#7a4c7c', floor: '#5c3c66', ink: 0.24, written: 0.24 } },
  // Black and red, and all light from below.
  wax: { moon: [112, 48], mood: mood({ ambientTop: '#3e1f4d', ambientBottom: '#e34623', moon: '#ff9a58', moonPower: 0.4, hazeLow: '#5e121c', hazeHigh: '#1d0a18', hazeMoon: '#7a1e10', haze: 0.005, exposure: 1.14 }), hollow: { half: 30, top: 30, floor: -13.6 }, paper: { wall: '#5c323c', floor: '#48222c', ink: 0.12, written: 0.12, rim: '#ff3a10' } },
  // Blue-black, and hundreds of coloured lights in the jars.
  larder: { moon: [120, 50], mood: mood({ ambientTop: '#305594', ambientBottom: '#332856', moon: '#b8d0ff', moonPower: 0.42, hazeLow: '#122a70', hazeHigh: '#0b1233', hazeMoon: '#263b71' }), hollow: { half: 27, top: 38, floor: -12.4, bays: [bay(560, 42, 16, 92, 48, 76)] }, paper: { wall: '#344c74', floor: '#2c3c60', ink: 0.3, written: 0.2 } },
  belly: { moon: [110, 46], mood: mood({ ambientTop: '#4a4d9f', ambientBottom: '#4c3364', moon: '#ffd098', moonPower: 0.5, hazeLow: '#212070', hazeHigh: '#101036', hazeMoon: '#3b3361' }), hollow: { half: 27, top: 24, floor: -11 }, paper: { wall: '#4c4a80', floor: '#423c6c', ink: 0.36, written: 0.3 } },
};

/** The four parts of the hall, indigo and gold. He lives in all of them. */
const HALLS: readonly Quarter[] = [
  {
    moon: [116, 54],
    mood: mood({ ambientTop: '#5058c7', ambientBottom: '#513967', moon: '#ffd69c', moonPower: 0.6, hazeLow: '#2a268c', hazeHigh: '#121243', hazeMoon: '#4e4177', haze: 0.0036, exposure: 1.18 }),
    hollow: { half: 46, top: 42, floor: -15, heap: 7, bays: [bay(250, 0, 0, 170, 78, 62), bay(560, -8, 0, 130, 70, 56)] },
    paper: { wall: '#4e4e94', floor: '#403e78', ink: 0.34, written: 0.4 },
  },
  {
    moon: [-112, 50],
    mood: mood({ ambientTop: '#3e61e3', ambientBottom: '#41366c', moon: '#d8d4ff', moonPower: 0.55, hazeLow: '#1c31a1', hazeHigh: '#0d1346', hazeMoon: '#364eb8', haze: 0.004 }),
    hollow: { half: 44, top: 38, floor: -14, heap: 6, bays: [bay(180, 10, 0, 130, 70, 52), bay(470, -6, 0, 150, 72, 58)] },
    paper: { wall: '#3c4c98', floor: '#343f80', ink: 0.6, written: 0.24 },
  },
  {
    moon: [118, 52],
    mood: mood({ ambientTop: '#6c4ab6', ambientBottom: '#613651', moon: '#ffcf90', moonPower: 0.6, hazeLow: '#42206c', hazeHigh: '#1a0d33', hazeMoon: '#643b67', haze: 0.0038, exposure: 1.18 }),
    hollow: { half: 46, top: 46, floor: -15, heap: 8, bays: [bay(150, 0, 6, 150, 74, 64), bay(480, 8, 4, 160, 76, 66)] },
    paper: { wall: '#684c88', floor: '#523c6c', ink: 0.4, written: 0.36 },
  },
  {
    moon: [-114, 52],
    mood: mood({ ambientTop: '#3372ff', ambientBottom: '#393b87', moon: '#d0deff', moonPower: 0.62, hazeLow: '#153fd2', hazeHigh: '#0b165a', hazeMoon: '#3b6cf8', haze: 0.0039 }),
    hollow: { half: 50, top: 48, floor: -15, heap: 6, bays: [bay(230, 0, 6, 200, 82, 68), bay(600, 0, 8, 190, 92, 84)] },
    paper: { wall: '#3858a8', floor: '#304a90', ink: 0.78, written: 0.2 },
  },
];
Object.assign(QUARTERS, {
  free: { moon: [30, 60], mood: mood({ ambientTop: '#6c69d8', ambientBottom: '#8f5e46', moon: '#ffe0a8', moonPower: 0.8, hazeLow: '#4d3c90', hazeHigh: '#201d50', hazeMoon: '#8f6761', haze: 0.003, exposure: 1.16 }), hollow: { half: 60, top: 62, floor: -16, ramp: 90 }, paper: { wall: '#6a5c94', floor: '#544878', ink: 0.24, written: 0.4 } },
  shaft: { moon: [28, 40], mood: mood({ ambientTop: '#3a4c98', ambientBottom: '#4c3834', moon: '#cfdcff', moonPower: 0.9, hazeLow: '#1c2a64', hazeHigh: '#0e133c', hazeMoon: '#3a4a90', haze: 0.0022, exposure: 1.18 }) },
  roof: { moon: [-26, 24], mood: mood({ ambientTop: '#3c48a0', ambientBottom: '#282040', moon: '#c8d6ff', moonPower: 1.15, hazeLow: '#1c2468', hazeHigh: '#0a0e30', hazeMoon: '#4a58a8', haze: 0.0011, exposure: 1.06 }) },
} satisfies Record<string, Quarter>);

const SKY: SkyLook = { zenith: '#070b2c', middle: '#1c2468', horizon: '#4a4a9c', milky: '#a8b0ff', auroraA: '#6b9bff', auroraB: '#b06bff', aurora: 0.1, stars: 1, clouds: 0.4, moonSize: 0.12 };

/** Rooms are drawn up to this distance; there the dusk closes them. */
const VIEW = 290;
const BEHIND = 50;
/** So far the first room goes on behind the start, and the last one behind the end. */
const REAR = 250;

/** Parts of the level that follow one another in the same room. */
interface Stretch extends Span {
  zone: string;
  /** Length of its action, without the tasks behind it. */
  long: number;
  quarter: Quarter;
}

/** Zones that no burrow closes. */
const OPEN: ReadonlySet<string> = new Set(['page', 'pen', 'free', 'shaft', 'roof']);

/** The colour of the haze itself, so that nobody sees where it takes over. */
const duskMaterial = (): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    uniforms: shared(),
    vertexShader: 'varying vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * (viewMatrix * p); }',
    fragmentShader: `${GLSL_SHARED}${GLSL_HAZE} varying vec3 vP; void main() { gl_FragColor = vec4(hazeColor(normalize(vP - cameraPosition)), 1.0); }`,
  });

export class BlotScenery extends LevelScenery implements Site {
  readonly rng = new Random('blot');
  readonly burrow: Burrow;
  private readonly stretches: Stretch[] = [];
  /** Things that throw no shadow. */
  private readonly indoor: Scatter;
  /** Small things, each melted into one piece. Nobody sees them from far away. */
  private readonly small: Scatter;
  private readonly lights: Light[] = [];
  private readonly strips: { node: THREE.Object3D; start: number; end: number; far: number }[] = [];
  private readonly lives: { from: number; to: number; live: Live }[] = [];
  private readonly acts = new Map<string, (() => void)[]>();
  private readonly dusk = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), duskMaterial());
  private readonly moon = new THREE.Vector3();
  private readonly solid: Placed[] = [];
  private readonly sides = new Map<string, Side>();
  private readonly things: Things;
  private readonly school: School | null;
  private flight: Flight | null = null;
  /** See `HazardHooks`. */
  readonly ownJets = Things.JETS;

  constructor(context: SceneryContext) {
    super(context, 40, VIEW, 95);
    const { path, level } = context;
    this.indoor = new Scatter(context.assets, 40, VIEW, 95);
    this.small = new Scatter(context.assets, 40, 190, 190);
    this.group.add(this.indoor.group, this.small.group);
    let halls = 0;
    level.sections.forEach(({ zone, length, turn, challenges }, i) => {
      const from = path.starts[i] as number;
      const last = this.stretches.at(-1);
      // A new part of the hall begins with every fight.
      if (last?.zone === zone && (zone !== 'hall' || challenges?.length)) last.to = from + length;
      else {
        const home = BLOT.sections.find((s) => s.zone === zone && !s.challenges?.length);
        const quarter = zone === 'hall' ? (HALLS[halls++ % HALLS.length] as Quarter) : ((QUARTERS[zone] ?? QUARTERS.stamps) as Quarter);
        this.stretches.push({ zone, from, to: from + length, long: length, side: (turn ?? 0) * (home?.turn ?? 0) < 0 ? -1 : 1, quarter });
      }
    });
    level.sections.forEach((section, i) => {
      for (const spawn of section.spawn ?? []) {
        if (!('look' in spawn) || !spawn.look) continue;
        const { x = 0, y = 0, radius = 1, from = 'floor' } = spawn as { x?: number; y?: number; radius?: number; from?: Side };
        const s = (path.starts[i] as number) + spawn.at;
        this.solid.push({ look: spawn.look, s, x, y, radius, from });
        if (spawn.kind === 'jet') this.sides.set(`${s}|${x}|${y}`, from);
      }
    });
    this.burrow = new Burrow(path, this.reaches());
    this.things = new Things(this, (s) => this.setting(s));
    this.group.add(this.things.group);
    const hidden = level.secrets?.[0];
    this.school = hidden ? new School(context.assets, hidden, context.post, () => this.flight?.s ?? 0) : null;
    if (this.school) this.group.add(this.school.group);
    for (const stretch of this.stretches) this.furnish(stretch);
    // Last of all, when it is known where all the lamps are.
    for (const stretch of this.stretches) this.dig(stretch);
    this.indoor.build(undefined);
    this.small.build(undefined);
    this.dusk.userData.own = true;
    this.group.add(this.dusk);
    this.finish();
    context.sky.mesh.visible = true;
    context.sky.look(SKY);
    this.turnMoon(0, 1);
    blendMood(this.stretch(0).quarter.mood, 1, context.post);
  }

  /** The rooms that hang together under the ground. */
  private reaches(): Reach[] {
    return this.stretches.flatMap(({ zone, from, to, side, quarter }, i): Reach[] => {
      const { hollow } = quarter;
      if (!hollow) return [];
      // The night patrol puts the rooms in any order.
      const [before, next] = [this.stretches[i - 1], this.stretches[i + 1]];
      const between = (other: Stretch): Neck | null => (other.zone === 'hall' && zone === 'hall' ? null : other.quarter.hollow ? NECK : MOUTH);
      return [{
        from: from === 0 ? -REAR : from,
        to: next ? to : to + REAR,
        hollow: { ...hollow, bays: (hollow.bays ?? []).filter((b) => from + b.s < to).map((b) => ({ ...b, s: from + b.s, x: b.x * side })) },
        // At its end the last hall is a dome that opens into the library.
        neck: zone === 'free' ? { half: 24, top: 24, floor: -24 } : next ? between(next) : null,
        entry: before && !before.quarter.hollow ? MOUTH : null,
      }];
    });
  }

  /** The walls of a stretch. */
  private dig({ zone, quarter, from, to }: Stretch): void {
    if (!quarter.hollow) return;
    const name = zone === 'hall' ? `hall${HALLS.indexOf(quarter)}` : zone;
    const large = quarter.hollow.half > 40;
    const last = to >= this.path.length - 1;
    const walls = this.burrow.build(from === 0 ? -REAR : from, last ? to + REAR : to, paper(name, quarter.paper ?? {}), this.lights, large ? { step: 3.4, around: 108, chunk: 18 } : {});
    for (const { mesh, start, end } of walls) {
      this.group.add(mesh);
      this.strips.push({ node: mesh, start, end, far: VIEW });
    }
  }

  private furnish(stretch: Stretch): void {
    const { zone, quarter, from, to } = stretch;
    if (zone === 'page') lastPage(this, stretch);
    else if (zone === 'pen') barrel(this, stretch, from === 0 ? REAR : 0, to >= this.path.length - 1 ? REAR : 0);
    else if (zone === 'stamps') {
      postSign(this, from + 5);
      postOffice(this, stretch);
    } else if (zone === 'bed') bedroom(this, stretch);
    else if (zone === 'wax') kitchen(this, stretch, to - from > stretch.long);
    else if (zone === 'larder') larder(this, stretch);
    else if (zone === 'belly') bellyRoom(this, stretch);
    else if (zone === 'hall') hall(this, stretch, HALLS.indexOf(quarter));
    else if (zone === 'free') farewell(this, stretch, this.path.length);
    else if (zone === 'shaft') libraryWell(this, stretch);
    else if (zone === 'roof') overTheRoof(this, stretch);
  }

  // ---------------------------------------------------------------------------- the site

  get assets(): SceneryContext['assets'] {
    return this.c.assets;
  }
  get path(): SceneryContext['path'] {
    return this.c.path;
  }
  get quality(): SceneryContext['quality'] {
    return this.c.quality;
  }

  private stretch(s: number): Stretch {
    return this.stretches.find((q) => s < q.to) ?? (this.stretches.at(-1) as Stretch);
  }

  spot(s: number, x: number, y: number, out = new THREE.Vector3()): THREE.Vector3 {
    const f = this.path.frame(s, this.frame);
    return out.set(f.px + f.rx * x, f.py + y, f.pz + f.rz * x);
  }

  placed(look: string, from: number, to: number): readonly Placed[] {
    return this.solid.filter((p) => p.look === look && p.s >= from && p.s < to);
  }

  place(s: number, x: number, y: number, turn = 0, scale: number | [number, number, number] = 1, tiltX = 0, tiltZ = 0): THREE.Matrix4 {
    const p = this.spot(s, x, y);
    return transform(p.x, p.y, p.z, -this.path.heading(s) + turn, scale, tiltX, tiltZ);
  }

  put(model: string, s: number, place: THREE.Matrix4, { cast = false, small = false, tint, ...options }: Putting = {}): void {
    if (small) this.small.add(melted(this.assets, model, tint), Math.max(0, s), place);
    else (cast ? this.scatter : this.indoor).add(model, Math.max(0, s), place, options);
  }

  stand(node: THREE.Object3D, s: number, reach = 12, far = VIEW, cast = false): void {
    this.group.add(node);
    this.strips.push({ node, start: s - reach, end: s + reach, far });
    if (cast && this.c.quality.shadows) this.c.shadow.add(node);
  }

  each(from: number, to: number, live: Live): void {
    this.lives.push({ from, to, live });
  }

  on(cue: string, act: () => void): void {
    this.acts.set(cue, [...(this.acts.get(cue) ?? []), act]);
  }

  override lamp(position: THREE.Vector3, color: string, radius: number, power: number, flicker = 0, halo = 0): void {
    super.lamp(position, color, radius, power, flicker, halo);
    this.lights.push({ at: position.clone(), color: new THREE.Color(color).multiplyScalar(power), reach: radius });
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

  now(): number {
    return G.uTime.value;
  }

  flood(from: number, to: number, half: number, y: number): THREE.Object3D[] {
    return lake(this.path, { from, to, half, y, wax: false }).map(({ mesh, start, end }) => {
      this.stand(mesh, (start + end) / 2, (end - start) / 2);
      return mesh;
    });
  }

  geyser(spring: Spring): void {
    this.things.spring(spring);
  }

  splash(splash: Splash): void {
    this.things.drops.burst(splash, G.uTime.value);
  }

  sound(id: string, options?: { gain?: number; delay?: number; pan?: number; rate?: number }): void {
    this.c.sound(id, options);
  }

  // --------------------------------------------------------------------------- obstacles

  /** The room at a place, measured from the way. */
  private setting(s: number): Setting {
    const { zone, quarter } = this.stretch(s);
    if (zone === 'page') return { floor: -16, top: 60, half: 160 };
    if (zone === 'pen') return { floor: -17, top: 17, half: 17 };
    if (!quarter.hollow) return { floor: -20, top: 40, half: 40 };
    const { half, top } = this.burrow.size(s);
    return { floor: this.burrow.floor(s, 0), top, half };
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    return this.things.obstacle(e);
  }

  /** Walls and rings (see `HazardHooks`). */
  hazard(e: Entity): THREE.Object3D | null {
    return this.things.hazard(e);
  }

  override event(event: FlightEvent, flight: Flight): void {
    this.things.event(event, flight, G.uTime.value);
    if (event.type !== 'door') return;
    this.flight = flight;
    const { parent } = this.group;
    const passage = flight.ways[event.secret + 1];
    if (event.phase === 'enter' && parent && passage) this.school?.enter(parent, passage.path);
    else this.school?.leave(this.group);
  }

  // ------------------------------------------------------------------------------ update

  private turnMoon(s: number, k: number): void {
    const { from, to, side, quarter } = this.stretch(s);
    const [right, up] = quarter.moon;
    const now = this.moon.copy(G.uMoonDir.value);
    this.moonAt((from + to) / 2, right * side, up);
    G.uMoonDir.value.lerpVectors(now, G.uMoonDir.value, k).normalize();
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    this.indoor.update(s);
    this.small.update(s);
    const t = G.uTime.value;
    this.things.update(dt, t, flight, (e) => this.sides.get(`${e.s}|${e.baseX}|${e.baseY}`) ?? 'floor');
    for (const { from, to, live } of this.lives) if (s > from && s < to) live(t, s, dt);
    // The opening shot looks back.
    const back = s < 90 ? REAR : BEHIND;
    for (const { node, start, end, far } of this.strips) node.visible = end > s - back && start < s + far;
    const { quarter, zone } = this.stretch(s);
    blendMood(quarter.mood, 1 - Math.exp(-dt * 2.4), this.c.post);
    this.turnMoon(s, 1 - Math.exp(-dt * 3));
    const last = s + VIEW - 4;
    this.dusk.visible = !OPEN.has(zone) && !OPEN.has(this.stretch(last).zone);
    this.dusk.position.copy(this.at(last, 0, 0));
    this.dusk.rotation.y = -this.path.heading(last);
  }

  override cue(name: string, _flight: Flight): void {
    for (const act of this.acts.get(name) ?? []) act();
  }

  override dispose(): void {
    super.dispose();
    this.indoor.dispose();
    this.small.dispose();
    this.things.dispose();
    this.school?.dispose();
  }
}
