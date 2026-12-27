import * as THREE from 'three';

import type { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity } from '../../game/types';
import type { Assets } from '../assets';
import { G } from '../globals';
import { blendMood, type Mood, type SceneryContext } from '../scenery';
import { transform } from '../scatter';
import type { SkyLook } from '../sky';
import { propFor } from '../standin';
import { dress, type Lamp, materialName, surface } from '../surface';
import { DYES, Fireworks, FLOWERS } from './market-fire';
import { bigWheel, booth, boothFar, BOOTHS, FAKE, festoon, festoonFar, fireCrate, fireHeap, garland, guest, guestFar, GUESTS, kite, merryGoRound, PAPER, paper, type Ride, swingBoat, swingFrame, tent } from './market-kit';
import { Heavens, type Quarter, type Stretch, StreetScenery, VARIANT } from './street';
import { build, CLOTH } from './town-kit';
import { signboards } from './town-things';

/** Flight 10: the night market. Stalls and lampions, a fair, and a firework that nobody has ordered yet. */

const night = (over: Partial<Mood> = {}): Mood => ({
  ambientTop: '#4c489c', ambientBottom: '#6e3a2e', moon: '#aab6ff', moonPower: 0.85, hazeLow: '#6a3c74', hazeHigh: '#171243', hazeMoon: '#7a6cc0',
  haze: 0.0028, mist: 0.012, mistHeight: 1, mistFall: 0.07, exposure: 1.18, ...over,
});

const QUARTERS: Readonly<Record<string, Quarter>> = {
  lane: { below: 9, plan: 'street', line: 13.4, lamps: 0, mood: night() },
  stalls: { below: 9, plan: 'street', line: 17.4, lamps: 0, mood: night({ hazeLow: '#74406c' }) },
  carts: { below: 4.9, plan: 'street', line: 20, lamps: 0, mood: night({ hazeLow: '#7a4464' }) },
  kites: { below: 15, plan: 'square', line: 48, lamps: 0, mood: night({ ambientTop: '#5054ac', ambientBottom: '#5c3638', moonPower: 1.1, hazeLow: '#5a4488' }) },
  fair: { below: 8, plan: 'square', line: 62, lamps: 0, mood: night({ hazeLow: '#7a4070', exposure: 1.2 }) },
  alley: { below: 5.2, plan: 'street', line: 14.2, lamps: 0, mood: night({ ambientTop: '#4a4a9c', ambientBottom: '#3a4630', hazeLow: '#4a4a78', haze: 0.0036, mist: 0.02 }) },
  fountains: { below: 9, plan: 'square', line: 32, lamps: 0, mood: night({ hazeLow: '#74446c' }) },
  firework: { below: 8, plan: 'square', line: 38, lamps: 0, still: true, mood: night({ ambientTop: '#2c2a72', ambientBottom: '#3a2230', moonPower: 0.42, hazeLow: '#2c1c48', hazeHigh: '#0a0822', hazeMoon: '#3a3470', haze: 0.0022, exposure: 1.2 }) },
  lanterns: { below: 80, plan: 'roofs', line: 0, lamps: 23, still: true, mood: night({ ambientTop: '#5054b0', ambientBottom: '#5e3a3c', moonPower: 1.15, hazeLow: '#5a4490', haze: 0.0022 }) },
};

const SKY: SkyLook = { zenith: '#090722', middle: '#271b58', horizon: '#74406e', milky: '#c48cff', auroraA: '#ff8a6b', auroraB: '#ff6bc4', aurora: 0.08, stars: 1, clouds: 0.42, moonSize: 0.1 };
/** Dark enough for a firework. */
const STAGE: SkyLook = { ...SKY, zenith: '#02020c', middle: '#0a0824', horizon: '#241440', milky: '#4a3a80', aurora: 0, stars: 0.7, clouds: 0.1, moonSize: 0.075 };

/** How high above the line of flight the swing boats hang. */
const AXLE = 11.6;
/** Distance from the start of the last great part to the pile of fireworks. */
const PILE = 198;

interface Turning {
  ride: Ride;
  root: THREE.Group;
  s: number;
  angle: number;
  speed: number;
  /** A wheel stands upright, a merry-go-round lies flat. */
  wheel: boolean;
  seats: THREE.InstancedMesh[];
}

export class MarketScenery extends StreetScenery {
  /** Room for the stalls between the way and the houses. */
  protected override readonly verge: number = 6;
  private readonly rides: Turning[] = [];
  private readonly fire: Fireworks;
  private readonly flares: { lamp: Lamp; born: number; tone: THREE.Color }[];
  private flare = 0;
  private wait = 1;
  private round = 0;
  private readonly crossings = new Set<number>();
  private readonly fuses: { from: number; to: number; lamp: Lamp; done: boolean }[] = [];
  private readonly lanterns: SkyLanterns | null;
  private readonly look = new THREE.Vector3();
  private readonly heavens: Heavens;

  protected quarters(): Readonly<Record<string, Quarter>> {
    return QUARTERS;
  }

  constructor(context: SceneryContext) {
    super(context, 'market');
    const { path, level, assets, gentle } = context;
    level.sections.forEach((section, i) => {
      const start = path.starts[i] as number;
      for (const x of section.spawn ?? []) {
        if (x.kind === 'ball' && x.look === 'cart') this.crossings.add(Math.round(start + x.at));
        if (x.kind === 'post' && x.look === 'swing') this.frameFor(start + x.at);
      }
    });
    this.settle();
    this.fire = new Fireworks(7000, gentle ? 0.4 : 1);
    this.group.add(this.fire.mesh);
    this.flares = Array.from({ length: gentle ? 1 : 3 }, () => ({ lamp: context.lamps.add({ position: new THREE.Vector3(0, -999, 0), color: new THREE.Color(0, 0, 0), radius: 120 }), born: -99, tone: new THREE.Color() }));
    const floating: THREE.Vector3[] = [];
    for (const stretch of this.stretches) {
      const { zone, from, to } = stretch;
      this.festoons(stretch);
      if (zone === 'lane' || zone === 'stalls' || zone === 'carts') this.trade(stretch);
      if (zone === 'alley') this.trade(stretch, true);
      if (zone === 'kites') this.meadow(from, to);
      if (zone === 'fair') this.fair(from, to);
      if (zone === 'fountains') this.yard(from, to);
      if (zone === 'firework') this.pile(from, to);
      if (zone === 'lanterns') {
        const last = stretch === this.stretches.at(-1);
        for (let i = 0; i < Math.round(((to - from) / 3.4) * context.quality.density); i++) {
          const s = this.rng.range(from - 130, to + (last ? 300 : 0));
          floating.push(this.at(s, (this.rng.chance(0.5) ? 1 : -1) * (14 + this.rng.next() ** 1.5 * 100), this.rng.range(-34, 30)));
        }
      }
    }
    this.lanterns = floating.length > 0 && assets.has('lampion') ? new SkyLanterns(assets, floating, this.rng) : null;
    if (this.lanterns) this.group.add(this.lanterns.group);
    this.landmarks();
    this.finish();
    context.sky.mesh.visible = true;
    this.heavens = new Heavens(context.sky, SKY);
    this.moonAt(Math.min(900, path.length), -16, 24);
    blendMood(this.moodAt(0), 1, context.post);
  }

  /** Puts a model at a place of the way, turned with it. */
  private put(model: string, s: number, x: number, y: number, turn = 0, scale: number | [number, number, number] = 1, far?: string): THREE.Vector3 {
    const p = this.at(s, x, y);
    this.scatter.add(model, Math.max(0, s), transform(p.x, p.y, p.z, -this.c.path.heading(s) + turn, scale), far ? { far } : {});
    return p;
  }

  private glow(at: THREE.Vector3, tone: THREE.Color, radius: number, power: number, halo: number): void {
    this.lamp(at, `#${tone.getHexString()}`, radius, power, 0.12, halo);
  }

  // ------------------------------------------------------------------------------- lanes

  /** Cords with lampions over the lanes, higher than anybody flies. */
  private festoons(stretch: Stretch): void {
    const { rng } = this;
    const { quarter, to, zone } = stretch;
    if (quarter.plan !== 'street' && zone !== 'fair' && zone !== 'kites') return;
    const from = this.origin(stretch);
    const free = quarter.plan !== 'street';
    const half = zone === 'fair' ? 19 : free ? 24 : quarter.line + 0.6;
    const names = [0, 1, 2].map((k) => [festoon(this.c.assets, half, k), festoonFar(this.c.assets, half, k)] as const);
    let k = 0;
    for (let s = from + 9; s < to - 3; s += zone === 'alley' ? 31 : zone === 'kites' ? 34 : 21) {
      const { height } = this.c.path.frame(s, this.frame);
      const y = height + rng.range(5.8, 7.4);
      const [cord, far] = names[k % 3] as readonly [string, string];
      this.put(cord, s, 0, y, rng.range(-0.12, 0.12), [free ? 1 : (this.edge(s, quarter) + 0.6) / half, 1, 1], far);
      const tone = PAPER[(k * 3) % 8] as THREE.Color;
      const side = k % 2 ? 1 : -1;
      this.glow(this.at(s, side * half * 0.45, y - 2.6), tone, 26, 1.15, 5);
      if (free) for (const x of [-half, half]) this.put(this.pole(), s, x, this.under(s, x), 0, [1, (y - this.under(s, x)) / 10, 1]);
      k++;
    }
  }

  private pole(): string {
    const { assets } = this.c;
    if (!assets.has('festoon_pole')) assets.register('festoon_pole', build((bench) => {
      for (let i = 0; i < 10; i++) bench('cloth').tube([[0, i, 0], [0, i + 1, 0]], 0.22, 7, (i % 2 ? CLOTH[1] : CLOTH[0]) as THREE.Color);
      bench('cloth').ball(0, 10.2, 0, 0.42, CLOTH[3] as THREE.Color, 9, 7);
    }));
    return 'festoon_pole';
  }

  /** Rows of stalls with people between them. In the alley mosquitoes sell lanterns of their own make. */
  private trade(stretch: Stretch, dodgy = false): void {
    const { rng } = this;
    const { assets } = this.c;
    const { to, quarter } = stretch;
    const from = this.origin(stretch);
    let last = -1;
    /** The way leads close over the ground: nobody can stand below it. */
    const low = quarter.below < 8.4;
    for (const side of [-1, 1]) {
      let s = from + rng.range(5, 10);
      while (s < to - 5) {
        const crossed = [...this.crossings].some((c) => Math.abs(c - s) < 7.5);
        const edge = this.edge(s, quarter);
        const x = side * (edge - 2.3);
        if (!crossed) {
          const fake = dodgy && rng.chance(0.62);
          const kind = fake ? FAKE : rng.pick(Array.from({ length: BOOTHS }, (_, i) => i).filter((k) => k !== last));
          last = kind;
          const p = this.stall(kind, s, x, rng.range(-0.06, 0.06));
          const tone = fake ? FAKE_LIGHT : (PAPER[[1, 2, 3, 4, 0, 5][kind] as number] as THREE.Color);
          if (rng.chance(0.55)) this.glow(new THREE.Vector3(p.x, p.y + 3.6, p.z).lerp(this.at(s, 0, 0).setY(p.y + 3.6), 0.2), tone, 19, 1.1, fake ? 5 : 4.4);
          if (fake && assets.has('mosquito')) this.beside('mosquito', s, x + side * 0.3, { scale: 1.5, y: this.ground(s, x) + 3.1, turn: rng.range(-0.4, 0.4) });
        }
        // Somebody is always looking at something.
        const crowd = crossed ? 0 : rng.int(dodgy ? 0 : 1, dodgy ? 1 : 3);
        // Where the way is low they keep to the stalls.
        const { width } = this.c.path.frame(s, this.frame);
        for (let i = 0; i < crowd; i++) this.someone(s + rng.range(-4.5, 4.5), side * Math.max(edge - rng.range(5.2, 7.4), low ? width + 1.3 : 0), rng.chance(0.7) ? Math.PI : rng.range(0, 6));
        s += rng.range(9.6, 13.5);
      }
    }
    // And some are on their way.
    if (low) return;
    for (let s = from + 12; s < to - 6; s += dodgy ? 34 : 13) {
      if ([...this.crossings].some((c) => Math.abs(c - s) < 9)) continue;
      const x = rng.range(-1, 1) * Math.max(2, quarter.line - 9);
      this.someone(s, x, Math.PI / 2 + (rng.chance(0.5) ? 0 : Math.PI) + rng.range(-0.3, 0.3));
      if (rng.chance(0.3)) this.someone(s + 1.2, x + 1.3, Math.PI / 2, 0.68);
    }
  }

  private stall(kind: number, s: number, x: number, turn = 0): THREE.Vector3 {
    const { assets } = this.c;
    return this.beside(booth(assets, kind), s, x, { scale: 1.29, turn, far: boothFar(assets, kind) });
  }

  /** `turn`: 0 = the face towards the way. */
  private someone(s: number, x: number, turn: number, scale = 1): void {
    const { rng } = this;
    const { assets } = this.c;
    const kind = rng.int(0, GUESTS - 1);
    this.beside(guest(assets, kind), s, x || 0.1, { turn: turn + rng.range(-0.4, 0.4), scale: scale * rng.range(0.92, 1.1), far: guestFar(assets, kind) });
  }

  // ------------------------------------------------------------------------------ squares

  /** The meadow of the kites: tents, stalls, and children with their cords. */
  private meadow(from: number, to: number): void {
    const { rng } = this;
    const { assets } = this.c;
    let k = 0;
    for (let s = from + 12; s < to - 4; s += 15) {
      for (const side of [-1, 1]) {
        k++;
        const what = k % 5;
        if (what === 0) {
          const p = this.beside(tent(assets, k % 2 ? 1 : 2), s, side * rng.range(27, 33), { scale: rng.range(0.95, 1.15), turn: rng.range(-0.3, 0.3) });
          this.glow(new THREE.Vector3(p.x, p.y + 4, p.z).lerp(this.at(s, 0, 0).setY(p.y + 4), 0.32), PAPER[1] as THREE.Color, 30, 1.1, 7);
        } else {
          const p = this.stall((k * 3) % BOOTHS, s, side * rng.range(14, 21), rng.range(-0.5, 0.5));
          if (k % 2) this.glow(p.setY(p.y + 4.4), PAPER[k % 8] as THREE.Color, 22, 1.1, 4.5);
        }
        for (let i = 0; i < 2; i++) this.someone(s + rng.range(-6, 6), side * rng.range(3, 25), rng.range(0, 6), rng.pick([1, 1, 0.68]));
        // Kites to both sides of the way, in the wind.
        if (k % 2) {
          const x = side * rng.range(17, 46);
          this.put(kite(assets, k % 4), s, x, rng.range(-1, 19), rng.range(-0.5, 0.5), rng.range(1.3, 2.1));
        }
      }
    }
  }

  /** Wheels, tents and swing boats. */
  private fair(from: number, to: number): void {
    const { rng } = this;
    const { assets } = this.c;
    const long = to - from;
    const middle = (from + to) / 2;
    if (long > 420) {
      this.ride(bigWheel(24, 27), from + 200, -40, 27, 0.4, true, 0.13);
      this.ride(bigWheel(19, 22), from + long * 0.82, 37, 22, -0.45, true, -0.16);
      this.ride(merryGoRound(), from + 96, 28, 0, 0, false, 0.5);
      this.ride(merryGoRound(), from + long * 0.6, -29, 0, 0, false, -0.45);
    } else {
      this.ride(bigWheel(21, 24), Math.min(to + 30, middle + 90), 36, 24, -0.42, true, 0.14);
      this.ride(merryGoRound(), middle, -30, 0, 0, false, 0.5);
    }
    let k = 0;
    for (let s = from + 10; s < to - 4; s += 19) {
      for (const side of [-1, 1]) {
        k++;
        const p = this.at(s, side * 30, 0);
        const near = this.rides.some((r) => Math.hypot(r.root.position.x - p.x, r.root.position.z - p.z) < 25);
        if (!near && k % 3 === 0) {
          const q = this.beside(tent(assets, k % 2 ? 0 : 1), s, side * 32, { turn: rng.range(-0.25, 0.25) });
          this.glow(new THREE.Vector3(q.x, q.y + 4.4, q.z).lerp(this.at(s, 0, 0).setY(q.y + 4.4), 0.36), PAPER[k % 2 ? 1 : 3] as THREE.Color, 34, 1.15, 8);
        } else if (k % 3 === 1) {
          const q = this.stall((k * 2) % BOOTHS, s, side * 17.5, rng.range(-0.15, 0.15));
          if (k % 2) this.glow(q.setY(q.y + 4.4), PAPER[(k * 3) % 8] as THREE.Color, 22, 1.1, 4.5);
        }
        for (let i = 0; i < 2; i++) this.someone(s + rng.range(-8, 8), side * rng.range(11.5, 24), rng.range(0, 6), rng.pick([1, 1, 0.68]));
      }
    }
  }

  private frameFor(s: number): void {
    const { width } = this.c.path.frame(s, this.frame);
    const foot = this.under(s, width + 3);
    this.put(swingFrame(this.c.assets, width + 3, AXLE - foot), s, 0, foot);
  }

  private ride(ride: Ride, s: number, x: number, y: number, turn: number, wheel: boolean, speed: number): void {
    const { path } = this.c;
    const root = new THREE.Group();
    const p = this.at(s, x, 0);
    root.position.set(p.x, this.ground(s, x) + y, p.z);
    root.rotation.y = -path.heading(s) + turn;
    root.add(dress(ride.still), dress(ride.turning));
    const seats: THREE.InstancedMesh[] = [];
    ride.hanging.updateMatrixWorld(true);
    ride.hanging.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const mesh = new THREE.InstancedMesh(node.geometry as THREE.BufferGeometry, surface(materialName(node.material as THREE.Material)), ride.seats);
      mesh.frustumCulled = false;
      mesh.userData.own = true;
      root.add(mesh);
      seats.push(mesh);
    });
    this.group.add(root);
    this.rides.push({ ride, root, s, angle: this.rng.range(0, 6), speed, wheel, seats });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const far = wheel ? 18 : 7;
      const q = new THREE.Vector3(Math.cos(a) * far, wheel ? Math.sin(a) * far : 6, wheel ? 4 : Math.sin(a) * far).applyMatrix4(root.matrixWorld.compose(root.position, root.quaternion, root.scale));
      this.glow(q, PAPER[(i * 3 + 1) % 8] as THREE.Color, 30, 1.1, wheel ? 12 : 8);
    }
  }

  /** Where the firework is unpacked. */
  private yard(from: number, to: number): void {
    const { rng } = this;
    const { assets } = this.c;
    let k = 0;
    for (let s = from + 8; s < to - 4; s += 9.5) {
      const side = k++ % 2 ? 1 : -1;
      const what = k % 4;
      if (what < 2) {
        this.beside(fireCrate(assets), s, side * rng.range(12.5, 17), { scale: rng.range(1.2, 1.6), turn: rng.range(-0.5, 0.5) });
        if (rng.chance(0.5)) this.beside(fireCrate(assets), s + 3.4, side * rng.range(17, 21), { scale: rng.range(1.2, 1.7), turn: rng.range(-0.8, 0.8) });
      } else if (what === 2) {
        const p = this.stall(k % BOOTHS, s, side * 23);
        this.glow(p.setY(p.y + 4.4), PAPER[(k * 3) % 8] as THREE.Color, 24, 1.1, 4.5);
      } else {
        const p = this.beside(tent(assets, 1 + (k % 2)), s, side * 25, { turn: rng.range(-0.3, 0.3) });
        this.glow(new THREE.Vector3(p.x, p.y + 4, p.z).lerp(this.at(s, 0, 0).setY(p.y + 4), 0.36), PAPER[1] as THREE.Color, 30, 1.1, 7);
      }
      for (let i = 0; i < 2; i++) this.someone(s + rng.range(-5, 5), side * rng.range(19, 28), rng.range(-0.6, 0.6), rng.pick([1, 1, 0.68]));
    }
  }

  /** The square with the great pile, its fuse, and everybody who came to watch. */
  private pile(from: number, to: number): void {
    const { rng } = this;
    const { lamps } = this.c;
    this.yard(from, Math.min(to, from + 170));
    for (let s = from + 180; s < to; s += 8) for (const side of [-1, 1]) if (rng.chance(0.75)) this.someone(s, side * rng.range(13.5, 33), rng.range(-0.7, 0.7), rng.pick([1, 1, 0.68]));
    for (let s = from + 230, k = 0; s < to; s += 26, k++) {
      const side = k % 2 ? 1 : -1;
      const p = this.stall(k % BOOTHS, s, side * rng.range(19, 27));
      this.glow(p.setY(p.y + 4.4), PAPER[(k * 3) % 8] as THREE.Color, 26, 1.1, 5);
    }
    if (to - from < PILE + 60) return;
    const s = from + PILE;
    this.put(fireHeap(this.c.assets), s, 0, this.under(s, 0), 0, 0.72);
    // The fuse winds along the ground.
    const line = Array.from({ length: 48 }, (_, i): [number, number, number] => {
      const q = from + 12 + ((PILE - 16) * i) / 47;
      const p = this.at(q, winding(q - from), 0);
      return [p.x, this.ground(q, winding(q - from)) + 0.3, p.z];
    });
    this.group.add(dress(build((bench) => bench('cloth').tube(line, 0.16, 5, new THREE.Color('#7a5a48')))));
    this.fuses.push({ from, to: s, lamp: lamps.add({ position: new THREE.Vector3(0, -999, 0), color: new THREE.Color('#ffb04a').multiplyScalar(2), radius: 26, flicker: 0.5 }), done: false });
  }

  /** The tower of the next flight, and the castle on its hill. */
  private landmarks(): void {
    const { path } = this.c;
    const end = path.length;
    const f = path.frame(end, this.frame);
    const l = Math.hypot(f.tx, f.tz) || 1;
    const [tx, tz, rx, rz, px, pz] = [f.tx / l, f.tz / l, f.rx, f.rz, f.px, f.pz];
    const place = (ahead: number, x: number, up: number): THREE.Vector3 => new THREE.Vector3(px + tx * ahead + rx * x, this.floor(end) + up, pz + tz * ahead + rz * x);
    const add = (model: string, p: THREE.Vector3, turn: number, scale: number): void => this.scatter.add(model, end - 1, transform(p.x, p.y, p.z, -path.heading(end) + turn, scale), { variant: VARIANT });
    const tower = place(230, 34, -3);
    add('clocktower', tower, -0.16, 1.3);
    const facing = -path.heading(end) - 0.16;
    const dial = new THREE.Vector3(tower.x + Math.sin(facing) * 22.1, tower.y + 106, tower.z + Math.cos(facing) * 22.1);
    add('clock_face', dial, -0.16, 1.56);
    this.halo(dial, 40, '#ffd08a', 1);
    const castle = place(CASTLE.s, CASTLE.x, 84);
    add('castle', castle, 0.35, 1.6);
    for (let i = 0; i < 12; i++) this.halo(new THREE.Vector3(castle.x + this.rng.range(-50, 50), castle.y + this.rng.range(24, 70), castle.z + this.rng.range(-40, 40)), this.rng.range(7, 12), '#ffb25a', 0.3);
  }

  protected override relief(s: number, x: number): number {
    const away = s - this.c.path.length - CASTLE.s;
    return away > -260 ? 90 * Math.exp(-(away ** 2 + (x - CASTLE.x) ** 2) / 16000) : 0;
  }

  // --------------------------------------------------------------------------- obstacles

  /** The fountains stand on the ground. */
  floorAt(s: number, x: number): number | null {
    return this.under(s, x) + 0.3;
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    const { width } = this.c.path.frame(e.s, this.frame);
    const holder = new THREE.Group();
    switch (e.look) {
      case 'garland':
        return holder.add(dress(build((bench) => garland(bench, width + 7, e.radius, e.id))));
      case 'sign':
        return holder.add(dress(build((bench) => signboards(bench, e, width))));
      case 'swing': {
        const y = e.low + e.radius * 0.95;
        const boat = new THREE.Group();
        boat.position.y = y;
        boat.add(dress(build((bench) => swingBoat(bench, e.radius, AXLE - y, e.id))));
        this.swing(e, boat, AXLE - y);
        return holder.add(boat);
      }
      case 'lampion':
        return holder.add(
          dress(
            build((bench) => {
              paper(bench, 0, 0, 0, e.radius * 0.94, PAPER[(e.id * 3) % 8] as THREE.Color, e.id % 3 === 2 ? 2 : 0, 20, true, 0.72);
              bench('cloth').tube([[0, e.radius * 0.9, 0], [0, 16, 0]], 0.06, 4, new THREE.Color('#6a4a3a'));
            }),
          ),
        );
      case 'crate': {
        if (e.kind !== 'fall' || !this.c.assets.has('crate')) return null;
        // A pile that stands on the pavement and is as high as what is in the way.
        const foot = this.under(e.s, e.x);
        const count = Math.max(1, Math.round((e.high - foot) / (e.radius * 2)));
        const tall = (e.high - foot) / count;
        for (let i = 0; i < count; i++) {
          const crate = this.model('crate');
          crate.scale.set((e.radius * 1.94) / 1.8, tall / 1.8, (e.radius * 1.94) / 1.8);
          crate.position.y = foot + (i + 0.5) * tall;
          crate.rotation.y = i % 2 ? 0.12 : -0.05;
          holder.add(crate);
        }
        return holder;
      }
      case 'kite': {
        const model = propFor(e, this.c.assets);
        if (!model) return null;
        // Its cord leads down to somebody on the ground.
        const foot = this.under(e.s, e.x);
        const side = e.id % 2 ? 1 : -1;
        const cord = dress(build((bench) => bench('cloth').tube(Array.from({ length: 9 }, (_, i): [number, number, number] => [side * (i / 8) ** 2 * 7, -e.radius * 0.5 + (foot + e.radius * 0.5 + 1.6) * (i / 8), (i / 8) * 9]), 0.035, 3, new THREE.Color('#f2e6d4'))));
        holder.add(model, cord);
        return holder;
      }
      default:
        return null;
    }
  }

  // ----------------------------------------------------------------------------- firework

  /** One rocket and its flower. `ahead`: distance from the hero. */
  private launch(flight: Flight, ahead: number, x: number, y: number, size: number, options: { comet: boolean; loud: number; middle?: boolean }): void {
    const { path, gentle } = this.c;
    const { fire, rng } = this;
    const now = G.uTime.value;
    const s = flight.s + ahead;
    const at = this.at(s, x, y);
    const f = path.frame(s, this.frame);
    const right = this.look.set(f.rx, 0, f.rz).normalize();
    const wait = options.comet ? 0.95 : 0.02;
    const dyes = DYES[(this.round * 3 + rng.int(0, 1)) % DYES.length] as readonly [string, string];
    const kind = options.middle ? 'ring' : (FLOWERS[this.round % FLOWERS.length] as (typeof FLOWERS)[number]);
    this.round++;
    if (options.comet) {
      const foot = this.at(s, x * 0.8 + rng.range(-4, 4), 0);
      foot.y = Math.max(this.ground(s, x), at.y - 70);
      fire.comet(foot, at, now, wait, dyes[1]);
    }
    fire.bloom(kind, at, right, size, dyes, now + wait);
    const pan = THREE.MathUtils.clamp(x / 50, -0.9, 0.9);
    if (options.loud > 0) {
      const gain = options.loud * (gentle ? 0.45 : 1) * (1 - Math.min(0.7, ahead / 420));
      this.c.sound(this.round % 2 ? 'thunder_b' : 'thunder_a', { gain: gain * 0.5, rate: rng.range(1.7, 2.3), delay: wait + ahead / 900, pan });
      if (kind === 'crackle') this.c.sound('jet_sparks', { gain: gain * 0.6, rate: 1.6, delay: wait + 0.3, pan });
    }
    const flare = this.flares[this.flare++ % this.flares.length] as (typeof this.flares)[number];
    flare.lamp.position.copy(at);
    flare.born = now + wait;
    flare.tone.set(dyes[0]);
  }

  private show(dt: number, flight: Flight): void {
    const { gentle } = this.c;
    const { rng } = this;
    const { zone, from, to } = this.stretch(flight.s);
    const since = flight.s - from;
    const great = zone === 'firework' && since > PILE - 8 && to - from > PILE + 60;
    this.wait -= dt;
    if (this.wait > 0 || flight.finished) return;
    const side = this.round % 2 ? 1 : -1;
    if (great) {
      const far = since - PILE;
      const calm = gentle ? 2.4 : 1;
      this.wait = calm * (far < 40 ? 0.12 : far < 560 ? 0.24 : 0.6);
      // Every fourth one opens right in the middle of the way.
      if (this.round % 5 === 3) this.launch(flight, 96, rng.range(-3, 3), rng.range(-1, 3), rng.range(17, 22), { comet: false, loud: 0.7, middle: true });
      else this.launch(flight, rng.range(75, 190), side * rng.range(24, 80), rng.range(-4, 44), rng.range(19, 34), { comet: this.round % 3 === 0, loud: this.round % 3 === 1 ? 0.8 : 0.3 });
    } else if (zone === 'fountains' || zone === 'firework') {
      this.wait = (gentle ? 5 : 2.6) * rng.range(0.7, 1.3);
      this.launch(flight, rng.range(200, 310), side * rng.range(50, 130), rng.range(26, 60), rng.range(20, 28), { comet: true, loud: 0.35 });
    } else this.wait = 1.5;
  }

  private burn(flight: Flight): void {
    for (const fuse of this.fuses) {
      const share = (flight.s - fuse.from) / (PILE - 22);
      if (share < 0.02 || fuse.done) continue;
      const s = Math.min(fuse.to - 4, fuse.from + 34 + share * (PILE - 38));
      const p = this.at(s, winding(s - fuse.from), 0);
      p.y = this.ground(s, winding(s - fuse.from)) + 0.6;
      fuse.lamp.position.copy(p).y += 1.2;
      this.fire.glitter(p, 3, 7, ['#ffe08a', '#ffb040', '#ffffff']);
      if (Math.random() < 0.5) this.fire.spark(p, 0, 0.4, 0, { born: G.uTime.value, life: 0.3, tone: '#ffb050', light: 1.4, size: 2.6, trail: 0, fall: 0, kind: 'glow' });
      if (share >= 1) {
        fuse.done = true;
        fuse.lamp.color.setScalar(0);
        this.bang(fuse.to);
      }
    }
  }

  /** The pile goes off. */
  private bang(s: number): void {
    const { rng, fire } = this;
    const now = G.uTime.value;
    const at = this.at(s, 0, 0);
    at.y = this.ground(s, 0) + 4;
    for (let i = 0; i < (this.c.gentle ? 8 : 20); i++) {
      const to = this.at(s + rng.range(20, 170), rng.range(-1, 1) * 44, rng.range(14, 50));
      fire.comet(at.clone().add(new THREE.Vector3(rng.range(-6, 6), 0, rng.range(-3, 3))), to, now + rng.range(0, 0.7), rng.range(0.8, 1.3), (DYES[i % DYES.length] as readonly [string, string])[1]);
    }
    fire.glitter(at, 90, 22, ['#ffe08a', '#ff9a4a', '#ff62b0', '#7fc8ff'], 1.3);
    this.c.sound('jet_sparks', { gain: 1, rate: 0.8 });
    this.c.sound('thunder_a', { gain: 0.7, rate: 1.4, delay: 0.1 });
    this.wait = 0.5;
  }

  // ------------------------------------------------------------------------------ update

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const now = G.uTime.value;
    this.heavens.towards(this.zone(Math.min(s + 10, this.c.path.length)) === 'firework' ? STAGE : SKY, 1 - Math.exp(-dt * 0.9));
    this.show(dt, flight);
    this.burn(flight);
    this.fire.flush();
    for (const { lamp, born, tone } of this.flares) {
      const age = now - born;
      const power = age < 0 ? 0 : Math.min(1, age * 9) * Math.exp(-age * 1.9) * (this.c.gentle ? 0.7 : 2.6);
      lamp.color.copy(tone).multiplyScalar(power);
    }
    for (const turning of this.rides) {
      const { ride, root, wheel, seats, speed } = turning;
      root.visible = turning.s > s - 70 && turning.s < s + 430;
      if (!root.visible) continue;
      turning.angle += dt * speed;
      const { angle } = turning;
      ride.turning.rotation[wheel ? 'z' : 'y'] = angle;
      for (let i = 0; i < ride.seats; i++) {
        const a = (i / ride.seats) * Math.PI * 2 + (wheel ? angle : -angle);
        if (wheel) matrix.compose(place.set(Math.cos(a) * ride.radius, Math.sin(a) * ride.radius, 0), quaternion.setFromAxisAngle(FORWARD, Math.sin(now * 1.3 + i) * 0.06), ONE);
        else matrix.compose(place.set(Math.cos(a) * ride.radius, 3.1 + Math.sin(now * 2.2 + i * 2.4) * 0.6, Math.sin(a) * ride.radius), quaternion.setFromAxisAngle(UP, (speed > 0 ? Math.PI / 2 : -Math.PI / 2) - a), ONE);
        for (const mesh of seats) mesh.setMatrixAt(i, matrix);
      }
      for (const mesh of seats) mesh.instanceMatrix.needsUpdate = true;
    }
    this.lanterns?.update(now, camera);
  }

  override dispose(): void {
    super.dispose();
    this.lanterns?.dispose();
    for (const { seats } of this.rides) for (const mesh of seats) mesh.dispose();
  }
}

/** The fuse lies in bends. */
const winding = (along: number): number => 3 * Math.sin(along * 0.075) + 1.4 * Math.sin(along * 0.19 + 1);
/** The castle behind the end of the way. */
const CASTLE = { s: 470, x: -190 };
const FAKE_LIGHT = new THREE.Color('#8fe05a');
const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);
const ONE = new THREE.Vector3(1, 1, 1);
const place = new THREE.Vector3();
const quaternion = new THREE.Quaternion();
const matrix = new THREE.Matrix4();

/** Sky lanterns that rise slowly and sway. */
class SkyLanterns {
  readonly group = new THREE.Group();
  private readonly meshes: { mesh: THREE.InstancedMesh; part: THREE.Matrix4 }[];
  private readonly scale = new THREE.Vector3();

  constructor(
    assets: Assets,
    private readonly places: readonly THREE.Vector3[],
    rng: Random,
  ) {
    const tint = new THREE.Color();
    this.meshes = assets.parts('lampion').map((part) => {
      const mesh = new THREE.InstancedMesh(part.geometry, surface(materialName(part.material)), places.length);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return { mesh, part: part.matrix };
    });
    places.forEach((_, i) => {
      tint.set(rng.pick(['#ffffff', '#ffffff', '#ffd8a0', '#ffb0a0', '#ffc0e0', '#c0e0ff']));
      for (const { mesh } of this.meshes) mesh.setColorAt(i, tint);
    });
  }

  update(time: number, camera: THREE.PerspectiveCamera): void {
    let n = 0;
    for (const [i, home] of this.places.entries()) {
      const far = camera.position.distanceToSquared(home);
      if (far > 380 * 380) continue;
      // They rise, grow dim high above, and others come up from below.
      const t = (time * 0.03 + i * 0.618) % 1;
      const size = 1.7 * Math.min(1, t * 9, (1 - t) * 9);
      place.set(home.x + Math.sin(time * 0.3 + i) * 1.6, home.y + (t - 0.5) * 34, home.z + Math.cos(time * 0.24 + i * 2) * 1.6);
      quaternion.setFromAxisAngle(FORWARD, Math.sin(time * 0.6 + i * 1.7) * 0.12);
      matrix.compose(place, quaternion, this.scale.setScalar(Math.max(0.001, size)));
      for (const { mesh, part } of this.meshes) mesh.setMatrixAt(n, whole.multiplyMatrices(matrix, part));
      n++;
    }
    this.group.visible = n > 0;
    for (const { mesh } of this.meshes) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const { mesh } of this.meshes) mesh.dispose();
  }
}
const whole = new THREE.Matrix4();
