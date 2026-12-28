import * as THREE from 'three';

import type { Flight } from '../../game/flight';
import type { FlightEvent } from '../../game/types';
import { pageOf } from '../../learn/pages';
import { G } from '../globals';
import { place } from '../place';
import { transform } from '../scatter';
import { Copies } from './copies';
import type { Site } from './ink-banks';
import { Captain, LARGE } from './ink-captain';
import { Crowns, type Drops } from './ink-flow';
import { BRASS, bulb } from './ink-kit';
import { whole } from './ink-melt';
import { glassy, page, polish, rewrite, scale } from './ink-print';
import { PAGE, raft, springboard } from './ink-props';
import type { Ink } from './ink-river';
import { bottleRoom, Wave } from './ink-wave';
import { type Bench, build, forge } from './town-kit';

/**
 * What happens on the river: Captain Kaňka drinks from it and later jumps into it, the page swims along on its raft,
 * droppers are squeezed, and the great wave comes.
 */

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;

/** He sits so far behind the bank that his nose reaches into the river when he bends down. The land has a small beach there. */
const PERCH = 3;
/** Height of the inkwell on which he sits. */
const SEAT = 3.2;
/** His jump into the river: seconds, and where it begins and ends, counted from the start of the flood. */
const LEAP = { long: 1.62, from: [80, 13.5, 11.5], to: [16, -1.5, -8], high: 26 } as const;
/** How long he rides on the wave. */
const RIDE = 3.7;
/** So near he is seen in the ink. */
const MIRRORED = 140;
/** The raft swims so far ahead of the hero. */
const AHEAD = 33;

type Sound = (id: string, options?: { gain?: number; delay?: number; pan?: number; rate?: number }) => void;

export class Stage {
  /** Without the story there is no captain, no wave and no raft. */
  private readonly captain: Captain | null = null;
  private readonly wave: Wave | null = null;
  private readonly crowns = new Crowns();
  private readonly raft: THREE.Group | null = null;
  private readonly bulbs: Copies;
  private readonly squeezed: { s: number; x: number; at: THREE.Vector3 }[] = [];
  /** Seconds since he jumped, since he rides on the wave, and since he has hiccuped by the way; -1 = not now. */
  private leapt = -1;
  private rides = -1;
  private met = false;
  private again = false;
  private quake = 0;
  private barrel = false;
  /** Where the raft is, and the page that stands on it. */
  private afloat = 0;
  private shown: string | undefined;
  /** The page whose last question has been answered: it has its title back. */
  private healed: string | undefined;
  private readonly p = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();

  constructor(
    private readonly site: Site,
    group: THREE.Group,
    private readonly ink: Ink,
    private readonly drops: Drops,
    private readonly sound: Sound,
    private readonly gentle: boolean,
  ) {
    const { assets, path, level, story } = site;
    group.add(this.crowns.group);
    if (story.drink !== null || story.leap !== null) {
      this.captain = new Captain(assets);
      group.add(this.captain.root, this.captain.letters.mesh);
    }
    if (story.drink !== null) this.table(story.drink);
    if (story.leap !== null) {
      const board = story.leap + LEAP.from[0];
      path.point(board, LEAP.from[1] - 2, LEAP.from[2] - 1.2, this.p);
      site.add(springboard(assets), board, transform(this.p.x, this.p.y, this.p.z, -path.heading(board), 1), { variant: scale() });
    }
    if (level.sections.some((q) => q.chase)) {
      this.wave = new Wave(path, (story.dam ?? path.length + 100) - 10);
      group.add(this.wave.group);
    }
    if (story.dam !== null) site.stand(bottleRoom(path, story.dam + 3, story.dam + 46), story.dam + 3, story.dam + 46, 330);
    if (story.page !== null || story.whole !== null) {
      this.raft = new THREE.Group().add(whole(build((bench: Bench) => raft(bench)), page()));
      this.raft.visible = false;
      group.add(this.raft);
    }

    level.sections.forEach((section, i) => {
      for (const spawn of section.spawn ?? []) {
        if (spawn.kind !== 'jet' || spawn.from !== 'roof') continue;
        const s = (path.starts[i] as number) + spawn.at;
        const q = path.frame(s);
        const l = Math.hypot(q.rx, q.rz) || 1;
        this.squeezed.push({ s, x: spawn.x ?? 0, at: new THREE.Vector3(q.px + (q.rx / l) * (spawn.x ?? 0), q.py + 19.1, q.pz + (q.rz / l) * (spawn.x ?? 0)) });
      }
    });
    this.bulbs = new Copies(assets.parts(bulb(assets)), this.squeezed.length);
    group.add(this.bulbs.group);
  }

  /** Where he sits, in path space. */
  private perch(s: number): number {
    return -this.site.bank(s, -1) - PERCH;
  }

  /** His place at the river: an inkwell that he has turned over, and what he has already emptied. */
  private table(s: number): void {
    const { site } = this;
    const { assets, path } = site;
    const x = this.perch(s);
    const ground = site.ink(s) + 0.2;
    const seat = forge(assets, 'ink_seat', (bench) => {
      bench('skin').lathe([0, 0, 0], [0, 1, 0], [[0, 3.4], [0.4, 3.6], [0.6, 3.2], [1, 3.3], [1.5, 4.5], [2.6, 4.6], [3, 4.3], [SEAT, 3.8], [SEAT + 0.02, 0.01]], 28, (t) => tone.set('#101a5c').lerp(PALE, t * 0.7));
      bench('gold').lathe([0, 0.65, 0], [0, 1, 0], [[-0.25, 3.35], [-0.15, 3.65], [0.2, 3.65], [0.3, 3.35]], 28, BRASS[1] as THREE.Color);
    });
    const at = (ds: number, dx: number, up: number): THREE.Vector3 => {
      const q = path.frame(s + ds);
      const l = Math.hypot(q.rx, q.rz) || 1;
      return this.p.set(q.px + (q.rx / l) * (x + dx), ground + up, q.pz + (q.rz / l) * (x + dx));
    };
    let p = at(0, 0, 0);
    site.add(seat, s, transform(p.x, p.y, p.z, 0, 1), { variant: polish() });
    // Empty bottles lie around him: he has been here for a while.
    for (const [ds, dx, name, size, lies] of [[-13, -2, 'bottle_a', 1.5, true], [-10, -9, 'bottle_c', 1.4, false], [9, -8, 'bottle_d', 1.5, true], [12, -3, 'bottle_b', 1.4, true], [6, -13, 'bottle_a', 1.7, false], [-17, -8, 'bottle_d', 1.2, false]] as const) {
      p = at(ds, dx, lies ? size * 1.6 : 0);
      const turn = ds * 1.7;
      const lying = lies ? new THREE.Matrix4().makeRotationY(turn).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).scale(new THREE.Vector3(size, size, size)).setPosition(p) : transform(p.x, p.y, p.z, turn, size);
      site.add(name, s + ds, lying, { variant: glassy(), color: EMPTY });
    }
    site.lamp(at(-6, 9, 17).clone(), '#ffd9a0', 40, 0.7, 0, 0);
    site.lamp(at(8, -4, 12).clone(), '#8fa8ff', 30, 0.6, 0, 0);
  }

  cue(name: string, flight: Flight): void {
    const now = G.uTime.value;
    if (name === 'hik') {
      this.met = true;
      this.captain?.hik(11);
    } else if (name === 'leap') {
      this.leapt = 0;
      this.sound('flap_big', { gain: 0.8, rate: 0.7, delay: 0.1 });
    } else if (name === 'splash') {
      this.quake = 1;
      // What he throws up comes flying over the hero from behind.
      flight.path.point(flight.s - 13, 0, 3, this.p);
      const f = flight.path.frame(flight.s);
      this.v.set(f.tx, 0.32, f.tz).multiplyScalar(44);
      this.drops.burst({ position: this.p, count: 130, velocity: this.v, spread: 15, radius: 9, size: 0.62, life: 2, gravity: 20 }, now);
      this.captain?.letters.burst({ position: this.p, count: 26, velocity: this.v.multiplyScalar(0.9), spread: 12, size: 1.5, life: 2.6, rise: 5, radius: 7 }, now);
    } else if (name === 'tube') {
      this.barrel = true;
      this.sound('splash_l', { gain: 0.9, rate: 0.55 });
    }
  }

  handle(event: FlightEvent, flight: Flight): void {
    this.wave?.handle(event);
    if (event.type === 'answer' && event.correct && event.last && flight.challenge?.task.skill === 'read.whole') this.healed = flight.page;
    if (event.type !== 'say') return;
    this.captain?.hear(event.line);
    if (event.line === 'ink.flood2') this.rides = 0;
  }

  /** Something large has fallen into the ink. */
  plunge(position: THREE.Vector3, size: number, now: number): void {
    this.crowns.burst(position, size, now, 0.7 + size * 0.07);
    this.ink.drop(position.x, position.z, 1.6, now);
    this.drops.burst({ position, count: Math.round(14 + size * 5), spread: 7 + size * 1.5, radius: size * 0.6, size: 0.35 + size * 0.03, life: 1.6 }, now);
  }

  update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    const now = G.uTime.value;
    const { s } = flight;
    this.crowns.update(now);
    this.drinks(dt, flight);
    this.floats(dt, flight);
    this.squeeze(flight);
    const { wave } = this;
    const { leap, tube, dam } = this.site.story;
    if (wave) {
      // The barrel closes in the last part and opens again before the dam.
      if (tube === null || dam === null || s > dam - 26 || s < tube - 30) this.barrel = false;
      wave.over = damp(wave.over, this.barrel ? 1 : 0, this.barrel ? 1.5 : 4, dt);
      wave.update(dt, flight, camera);
      const surge = this.ink.uniforms.uSurge.value;
      const rough = leap !== null && dam !== null && s > leap + 26 && s < dam + 28 ? 1 : 0;
      surge.set(s + lerp(6, 70, wave.sides), 1.5 * wave.sides, damp(surge.z, rough, 1.4, dt));
    }
    if (this.quake > 0) {
      this.quake = Math.max(0, this.quake - dt * 1.5);
      const k = 0.3 * this.quake ** 2 * (this.gentle ? 0.4 : 1);
      camera.position.add(this.v.set(Math.sin(now * 51) * k, Math.sin(now * 47 + 1) * k, Math.sin(now * 43 + 2) * k));
      camera.updateMatrixWorld();
    }
  }

  /** Draws a mirror image. The captain has forty parts, and from far away nobody misses him in it. */
  reflect(draw: () => void, camera: THREE.Camera): void {
    const { root } = this.captain ?? {};
    const hidden = root?.visible === true && root.position.distanceTo(camera.position) > MIRRORED;
    if (hidden) root.visible = false;
    draw();
    if (hidden) root.visible = true;
  }

  // -------------------------------------------------------------------------- the captain

  private drinks(dt: number, flight: Flight): void {
    const { captain, site } = this;
    if (!captain) return;
    const { root } = captain;
    const { drink, leap, dam } = site.story;
    const { path } = site;
    const { s } = flight;
    const now = G.uTime.value;
    if (this.leapt >= 0) this.leapt += dt;
    if (this.rides >= 0) this.rides += dt;
    const flood = leap === null ? -Infinity : s - leap;
    if (drink !== null && s > drink - 330 && s < drink + 40) {
      // He bobs up and down like the glass bird that drinks from a glass.
      // He hiccups, looks at the hero, and drinks again when the owl speaks about it.
      const thirsty = this.met ? s > drink - 50 && !this.again : true;
      captain.dip = damp(captain.dip, thirsty ? 1 - 0.07 * (0.5 + 0.5 * Math.sin(now * 7)) : 0, thirsty ? 4.2 : 7, dt);
      captain.free = 0;
      place(root, path, drink, this.perch(drink), 0);
      root.position.y = site.ink(drink) + 0.2 + SEAT;
      root.rotateY(1.05);
      root.visible = true;
      if (!this.again && s > drink - 12) {
        this.again = true;
        captain.hik(9);
        this.sound('hik', { gain: 0.8, pan: -0.8 });
      }
      if (captain.dip > 0.8 && Math.random() < dt * 3) this.ink.drop(root.position.x + 7, root.position.z, 0.8, now);
      captain.update(dt, false, this.met ? 0.4 : 0);
    } else if (leap !== null && flood > -190 && this.leapt < LEAP.long && flood < 90) {
      // On the springboard; then over the hero, and into the river behind him.
      const k = clamp(this.leapt / LEAP.long, 0, 1);
      const [a, b] = [LEAP.from, LEAP.to];
      const up = this.leapt < 0 ? 0.35 * Math.sin(now * 5) : LEAP.high * 4 * k * (1 - k);
      place(root, path, leap + lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k) + up);
      root.visible = true;
      captain.dip = 0;
      captain.free = damp(captain.free, this.leapt > 0.12 ? 1 : 0, 9, dt);
      captain.update(dt, this.leapt > 0.18, 0.3);
    } else if (this.rides >= 0 && this.rides < RIDE && flood > 0 && s < (dam ?? Infinity)) {
      // Only in the gorge: whoever starts later at a resting place hears his line late, and there is no wave.
      const t = this.rides;
      const sink = smoothstep(t, RIDE - 0.7, RIDE);
      const ahead = -9 + 34 * smoothstep(t, 0, 1.5) + 4 * t;
      place(root, path, s + ahead, 13.2 + 0.5 * Math.sin(t * 3), -3.6 + 0.7 * Math.sin(t * 4.2) - 13 * sink ** 1.5);
      root.rotateY(-0.35 + 0.25 * Math.sin(t * 2.4));
      root.rotateZ(0.16 * Math.sin(t * 3.1));
      root.visible = true;
      captain.dip = 0;
      captain.free = 1;
      if (t > 0.15 && t - dt <= 0.15) captain.hik(12);
      if (t > RIDE - 0.55 && t - dt <= RIDE - 0.55) this.plunge(this.p.copy(root.position).setY(site.ink(s)), LARGE * 1.6, now);
      captain.update(dt, false, -0.2);
    } else {
      root.visible = false;
      captain.update(dt, false);
    }
  }

  // ------------------------------------------------------------------------ raft and page

  private floats(dt: number, flight: Flight): void {
    const { raft: node, site } = this;
    if (!node) return;
    const { s } = flight;
    const { page: early, whole: late } = site.story;
    const first = early !== null && (late === null || s < early + 420);
    const from = (first ? early : late) as number;
    const [entry, last, x] = first ? [from + 66, from + 330, 21] : [from + 44, from + 132, 17.5];
    node.visible = s > from - 230 && s < last + 20;
    if (!node.visible) {
      this.afloat = entry;
      return;
    }
    // It comes with the current, stays beside the hero while he reads, and is left behind when he goes on.
    const want = clamp(s + AHEAD, entry, last);
    this.afloat = Math.max(entry, damp(this.afloat || entry, want, 1.6, dt));
    const now = G.uTime.value;
    const f = site.path.frame(this.afloat);
    place(node, site.path, this.afloat, x + 0.8 * Math.sin(now * 0.3), 0);
    node.position.y = site.ink(this.afloat) + 0.5 + 0.22 * Math.sin(now * 1.1);
    node.rotation.set(0, Math.atan2(-f.tx, -f.tz) - 0.42 + 0.06 * Math.sin(now * 0.5), 0);
    node.rotateZ(0.02 * Math.sin(now * 0.9));
    node.rotateX(0.018 * Math.sin(now * 1.2));
    if (Math.random() < dt * 0.6) this.ink.drop(node.position.x, node.position.z, 0.5, now);
    const { page: id } = flight;
    const state = `${id}|${this.healed}`;
    if (id === undefined || state === this.shown) return;
    this.shown = state;
    const read = pageOf(id);
    if (read) rewrite(this.healed === id ? read.title.cs : null, read.text);
  }

  /** Where the light of the raft is, or null. */
  get beacon(): THREE.Vector3 | null {
    if (!this.raft?.visible) return null;
    return this.p.set(0, PAGE.low + PAGE.tall * 0.5, 16).applyQuaternion(this.raft.quaternion).add(this.raft.position);
  }

  // ----------------------------------------------------------------------------- droppers

  /** Somebody squeezes the rubber a moment before the ink comes, and lets it go afterwards. */
  private squeeze(flight: Flight): void {
    const { bulbs, squeezed, m } = this;
    bulbs.begin();
    for (const { s, x, at } of squeezed) {
      if (s < flight.s - 30 || s > flight.s + 330) continue;
      const e = flight.entities.find((o) => o.kind === 'jet' && o.s === s && o.baseX === x);
      let k = 0;
      if (e?.cycle) {
        const { period, on, phase } = e.cycle;
        const t = ((((flight.now / period + phase) % 1) + 1) % 1) * period;
        k = t < on ? 1 : Math.max(smoothstep(t, period - 0.6, period), 1 - smoothstep(t, on, on + 0.5));
      }
      m.makeScale(1 - 0.12 * k, 1 - 0.36 * k, 1 - 0.12 * k).setPosition(at);
      bulbs.add(m);
    }
    bulbs.end();
  }

  dispose(): void {
    this.captain?.dispose();
    this.wave?.dispose();
    this.crowns.dispose();
    this.bulbs.dispose();
  }
}
const tone = new THREE.Color();
const PALE = new THREE.Color('#4f6ae0');
const EMPTY = new THREE.Color('#5a6ea8');
