import * as THREE from 'three';

import type { FlightPath, Frame } from '../../core/path';
import type { Flight } from '../../game/flight';
import { placeAt, type Spot } from '../../game/obstacles';
import type { Entity } from '../../game/types';
import type { Assets } from '../assets';
import { G } from '../globals';
import type { Tone } from '../mesher';
import { dress, materialName, surface } from '../surface';
import { bent, boat, frill, INKS, LACQUER, lying, pencil, ruler, tackle } from './ink-kit';
import { melt, whole } from './ink-melt';
import { boats, glassy, lively, mirrored, polish, scale } from './ink-print';
import type { Ink } from './ink-river';
import { blotter, fall, neck, stencil, unseen, type Wall } from './ink-walls';
import { type Bench, build } from './town-kit';

/**
 * Everything on the river that one can bump into. hazards.ts puts the models where the flight says; what moves in
 * them (quills that bend, legs of compasses, boats on their ropes) is moved here, from the same numbers.
 */

const QUILLS = [['quill_goose', 1.03], ['quill_raven', 1.06], ['quill_owl', 1.04], ['quill_pheasant', 0.9]] as const;
/** Only letters without a wide gap: nobody shall be struck by a place where there is nothing. */
const LETTERS = ['letter_b', 'letter_rz', 'letter_o', 'letter_u', 'letter_a'] as const;

/** Bottles that fill the ball that hits, however they lean: width and height of the model, and how deep its foot is, for a ball of radius 1. */
const SQUAT = [['bottle_a', 0.54, 0.41, 0.96], ['bottle_c', 0.486, 0.372, 0.96], ['bottle_b', 0.42, 0.404, 0.92]] as const;

/** Quills bend as if they had their root so far below the way. */
const ROOT = 20;
/** Size of the compasses, and how high above the way their hinge is. */
const COMPASS = { size: 1.42, hinge: 42, leg: 36 } as const;
/** Radius of the drum of a blotter, and its size. */
const DRUM = { radius: 4.4, size: 0.9 } as const;
/** The axle of what swings from a crane (see `HANGING` in obstacles.ts). */
const AXLE = 11.6;

/** A bottle whose glass has the colour of its ink. */
function bottle(assets: Assets, name: 'bottle_a' | 'bottle_b' | 'bottle_c' | 'bottle_d', k: number): THREE.Object3D {
  const n = k % INKS.length;
  const variant = glassy(`ink-${n}`);
  (surface('crystal', variant).uniforms.uTint as THREE.IUniform<THREE.Color>).value.copy(INKS[n] as Tone);
  return dress(assets.clone(melt(assets, name, variant)), variant);
}

/** Registers the pen without most of its holder: for places where that would reach into the sky. */
function shortNib(assets: Assets): string {
  if (!assets.has('nib_short')) {
    const short = assets.clone('nib');
    short.traverse((node) => {
      if (!(node instanceof THREE.Mesh) || materialName(node.material) !== 'wood') return;
      const g = (node.geometry as THREE.BufferGeometry).clone();
      const p = g.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) if (p.getX(i) < -18.6) p.setX(i, -18.6 + (p.getX(i) + 18.6) * 0.3);
      g.userData.shared = true;
      node.geometry = g;
    });
    assets.register('nib_short', short);
  }
  return 'nib_short';
}

const made = (make: (bench: Bench) => void, variant = polish()): THREE.Object3D => whole(build(make), variant);
/** A number between 0 and 1 that belongs to an entity. */
const chance = (e: Entity, k = 0): number => ((e.id * 0.618034 + k * 0.7548777) % 1 + 1) % 1;

export class Things {
  /** Walls by their entity. */
  readonly walls = new Map<number, Wall & { e: Entity }>();
  /** What moves by itself. There are models only for what is near, so all of them are kept in their pose. */
  private readonly live = new Map<number, { e: Entity; move(now: number, time: number, flight: Flight): void }>();
  private readonly spot: Spot = { x: 0, y: 0 };
  private readonly p = new THREE.Vector3();
  /** How many pairs of compasses have been built: each draws a circle of its own. */
  private circles = 0;

  constructor(
    private readonly assets: Assets,
    private readonly path: FlightPath,
    private readonly ink: Ink,
    /** Height of the ink in path space. */
    private readonly floorAt: (s: number) => number,
  ) {}

  private model(name: string, variant = polish()): THREE.Object3D {
    return dress(this.assets.clone(melt(this.assets, name, variant)), variant);
  }

  private animate(e: Entity, move: (now: number, time: number, flight: Flight) => void): void {
    this.live.set(e.id, { e, move });
  }

  /** How far an obstacle is from the middle of its movement. */
  private off(e: Entity, now: number): number {
    return placeAt(e, now, this.spot).x - e.baseX;
  }

  // --------------------------------------------------------------------- posts, beams, balls

  obstacle(e: Entity): THREE.Object3D | null {
    const holder = new THREE.Group();
    const floor = this.floorAt(e.s);
    const side = e.id % 2 ? 1 : -1;
    switch (e.look) {
      case 'pencil': {
        const tone = LACQUER[e.id % 5] as Tone;
        if (e.kind === 'beam') {
          const model = made((bench) => lying(bench, -21, 17, 0, 0, e.radius, tone));
          model.rotation.set(0, side > 0 ? 0 : Math.PI, 0.012);
          return holder.add(model);
        }
        const rubber = e.id % 3 !== 0;
        const model = made((bench) => pencil(bench, floor - 3, e.high + (rubber ? 0 : 1.2), e.radius, tone, rubber));
        model.rotation.set(0.03 * side, chance(e) * 6, 0.05 * (chance(e, 1) - 0.5) * 2);
        return holder.add(model);
      }
      case 'quill': {
        const [name, size] = QUILLS[Math.floor(chance(e, 2) * 4)] as (typeof QUILLS)[number];
        const model = this.model(name);
        model.scale.set(size * side, size, size);
        model.position.y = floor - 2.7;
        model.rotation.y = (chance(e) - 0.5) * 0.8;
        const bend = new THREE.Group().add(model);
        this.animate(e, (now, time) => bend.rotation.set(0.022 * Math.sin(time * 1.3 + e.id), 0, -this.off(e, now) / ROOT - 0.014 * Math.sin(time * 1.9 + e.id * 2)));
        return holder.add(bend);
      }
      case 'dart': {
        const [name] = QUILLS[Math.floor(chance(e, 2) * 3)] as (typeof QUILLS)[number];
        const model = this.model(name);
        model.scale.setScalar(0.44);
        model.rotation.y = (chance(e) - 0.5) * 0.7;
        const root = new THREE.Group().add(model);
        root.position.y = floor;
        let stuck = -1;
        this.animate(e, (_now, time) => {
          if (e.fallen < 1) return;
          if (stuck < 0) stuck = time;
          const age = time - stuck;
          root.rotation.z = 0.14 * Math.exp(-age * 2.6) * Math.sin(age * 24);
        });
        return holder.add(root);
      }
      case 'boat': {
        const model = made((bench) => boat(bench, e.cross ? 'side' : 'sail'), boats());
        model.scale.setScalar(e.radius / 3.3);
        // It turns around instead of being mirrored, or one could not read the newspaper.
        if (e.cross && e.cross.x < e.baseX) model.rotation.y = Math.PI;
        const float = new THREE.Group().add(model);
        this.animate(e, (_now, time) => {
          float.rotation.set(0.05 * Math.sin(time * 1.4 + e.id), 0, 0.05 * Math.sin(time * 1.9 + e.id * 1.7));
          float.position.y = 0.16 * Math.sin(time * 1.6 + e.id);
        });
        return holder.add(float);
      }
      case 'swing': {
        const size = 0.31 * e.radius;
        const keel = e.low + 5.3 * size - AXLE;
        const hull = made((bench) => boat(bench, 'hull'), boats());
        hull.scale.setScalar(size);
        hull.position.y = keel;
        const hang = new THREE.Group().add(hull, made((bench) => tackle(bench, 3.4 * size, keel - 0.2 * size, keel + 5.4 * size, 0)));
        hang.position.y = AXLE;
        this.animate(e, (now) => {
          const off = this.off(e, now);
          hang.position.x = -off;
          hang.rotation.z = Math.atan(off / AXLE);
        });
        return holder.add(hang);
      }
      case 'ruler': {
        const model = made((bench) => {
          ruler(bench('cloth'), -17, 17, 0, 0.21);
          for (const x of [-14.6, 14.6]) pencil(bench, floor - 3 - e.baseY, -1.45, 0.95, LACQUER[(e.id + (x > 0 ? 1 : 3)) % 5] as Tone, true, x, 0);
        }, scale());
        return holder.add(model);
      }
      case 'compass':
        return holder.add(this.leg(e, floor));
      case 'shaving': {
        const model = made((bench) => frill(bench('petal'), e.radius * 1.12, LACQUER[e.id % 5] as Tone, 1.6));
        holder.userData.gait = 'wheel';
        return holder.add(model);
      }
      case 'nib': {
        const model = this.model('nib');
        const left = e.high < 50;
        model.position.x = left ? e.high : e.low;
        if (!left) model.scale.x = -1;
        model.rotation.z = left ? -0.012 : 0.012;
        return holder.add(model);
      }
      case 'nib_up':
      case 'nib_down': {
        const model = this.model(shortNib(this.assets));
        const up = e.look === 'nib_up';
        model.position.set(0, up ? e.high + 1.2 : e.low - 1.2, 0);
        model.scale.setScalar(1.45);
        // It lies along X: its point has to look up or down, and its face to the player.
        model.rotation.z = up ? Math.PI / 2 : -Math.PI / 2;
        return holder.add(model);
      }
      case 'rocker': {
        const { radius, size } = DRUM;
        const model = this.model('rocker');
        const paper = made((bench) => bent(bench('cloth'), 12, 1, (u, v) => [-Math.cos(u * Math.PI) * (radius + 0.05), -Math.sin(u * Math.PI) * (radius + 0.05), (0.5 - v) * 9.3], (u, v) => [u * 13.8, v * 9.3], undefined, (u) => 0.72 + 0.3 * Math.abs(u - 0.5)), mirrored());
        const drum = new THREE.Group().add(model, paper);
        drum.scale.setScalar(size);
        drum.position.y = floor + radius * size - 0.35;
        // On ink it slides a little while it rolls.
        this.animate(e, (now, time) => (drum.rotation.z = (-0.8 * this.off(e, now)) / (radius * size) + 0.02 * Math.sin(time * 2.3)));
        return holder.add(drum);
      }
      case 'cork': {
        const [name, wide, tall, foot] = SQUAT[e.id % 3] as (typeof SQUAT)[number];
        const model = bottle(this.assets, name, e.id);
        model.scale.set(wide * e.radius, tall * e.radius, wide * e.radius);
        model.position.y = -foot * e.radius;
        holder.userData.gait = 'sway';
        // In the passage one hangs on a thread.
        if (e.move) holder.add(made((bench) => bench('skin').beam([0, 1.05 * e.radius, 0], [0, 9, 0], 0.07, 0.07, LACQUER[0] as Tone, 0.01)));
        return holder.add(model);
      }
      case 'bottle': {
        if (e.kind === 'fall') {
          const model = bottle(this.assets, 'bottle_d', e.id);
          const size = (e.high - floor + 0.8) / 7.4;
          model.scale.set(size * 0.98, size, size * 0.98);
          model.position.y = floor - 0.8;
          model.rotation.y = (chance(e) - 0.5) * 1.6;
          return holder.add(model);
        }
        // It turns head over heels, and only this shape is about as high as wide from every side.
        const [name, wide, tall, foot] = SQUAT[0];
        const model = bottle(this.assets, name, e.id);
        model.scale.set(wide * e.radius, tall * e.radius, wide * e.radius);
        model.position.y = -foot * e.radius;
        holder.userData.gait = 'tumble';
        return holder.add(model);
      }
      case 'wax': {
        // Only the one without a flame: it is as wide as what hits up to its top.
        const model = this.model('wax_a');
        model.scale.set(e.radius * 0.45 * side, (e.high - floor) / 10.6, e.radius * 0.45);
        model.position.y = floor;
        model.rotation.y = (chance(e) - 0.5) * 0.8;
        return holder.add(model);
      }
      case 'letter': {
        const model = this.model(LETTERS[e.id % LETTERS.length] as string, lively());
        model.scale.setScalar(e.radius * 0.56);
        const leap = new THREE.Group().add(model);
        this.animate(e, (now, time) => {
          // It follows its arc with its head in front, and wriggles like a fish.
          const { cross } = e;
          const t = cross && e.began >= 0 ? (now - e.began) / cross.time : 0;
          const way = Math.sign((cross?.x ?? 1) - e.baseX);
          leap.rotation.set(0, 0.35 * Math.sin(time * 9), way * (0.3 - 0.6 * Math.min(1, t)) + 0.06 * Math.sin(time * 13));
        });
        return holder.add(leap);
      }
      default:
        return null;
    }
  }

  /** One leg of a pair of compasses. The first of the two carries the hinge as well. */
  private leg(e: Entity, floor: number): THREE.Object3D {
    const point = e.baseX < 0;
    const { size, hinge, leg: long } = COMPASS;
    const group = new THREE.Group();
    const leg = this.model(point ? 'compass_point' : 'compass_pencil');
    leg.scale.setScalar(size);
    group.add(leg);
    const head = point ? this.model('compass_head') : null;
    if (head) {
      head.scale.setScalar(size);
      group.add(head);
    }
    let other: Entity | undefined;
    const slot = this.circles;
    if (head) this.circles++;
    this.animate(e, (now, time, flight) => {
      other ??= flight.entities.find((o) => o.s === e.s && o.id !== e.id && o.look === 'compass');
      if (!other) return;
      const x = placeAt(e, now, this.spot).x;
      const y = placeAt(other, now, this.spot).x;
      const top = (x + y) / 2 - x;
      const a = Math.atan2(-top, hinge);
      leg.position.set(top, hinge, 0);
      leg.rotation.z = a;
      // On tiptoe: one foot after the other leaves the ink for a moment.
      const lift = 1.5 * Math.max(0, Math.sin(((now / (e.move?.period ?? 5)) * 2 + (point ? 0 : 0.5)) * Math.PI * 2));
      leg.scale.y = (size * (hinge - floor + 0.8 - lift)) / (long * size * Math.cos(a));
      if (!head) return;
      head.position.set(top, hinge, 0);
      head.rotation.set(0, 0.5 * Math.sin(time * 1.2 + e.id), 0.05 * Math.sin(time * 2.1));
      // The pencil draws a circle of light around the steel point. It is closed when the hero is there.
      const part = THREE.MathUtils.smoothstep(flight.s, e.s - 120, e.s - 12) * (flight.s > e.s + 30 ? 0 : 1);
      this.path.point(e.s, x, floor, this.p);
      this.ink.circle(slot, this.p.x, this.p.z, y - x, part, this.path.heading(e.s) - part * Math.PI * 2);
    });
    return group;
  }

  // ----------------------------------------------------------------------------------- walls

  hazard(e: Entity): THREE.Object3D | null {
    if (e.look === 'unseen') return unseen(e);
    const wall = this.wall(e, this.path.frame(e.s));
    if (wall) this.walls.set(e.id, { ...wall, e });
    return wall?.group ?? null;
  }

  private wall(e: Entity, f: Frame): Wall | null {
    switch (e.look) {
      case 'inkfall': {
        const wall = fall(e, f);
        if (e.move) this.animate(e, (now) => void (e.alive && (wall.shift.value = placeAt(e, now, this.spot).x)));
        return wall;
      }
      case 'stencil':
        return stencil(e, f);
      case 'blotter':
        return blotter(e, f);
      case 'bottleneck':
        return neck(e, f, this.assets);
      default:
        return null;
    }
  }

  // ----------------------------------------------------------------------------------- moving

  update(dt: number, flight: Flight): void {
    const { s, now } = flight;
    const time = G.uTime.value;
    for (const [id, { e, move }] of this.live) {
      if (e.s < s - 40) this.live.delete(id);
      else move(now, time, flight);
    }
    for (const [id, { e, step }] of this.walls) {
      if (e.s < s - 40) this.walls.delete(id);
      else step?.(e.s - s, dt);
    }
    // Where something stands in the river, slow rings run outwards.
    if (Math.random() > dt * 1.8) return;
    const near = [...this.live.values()].filter(({ e }) => e.kind === 'post' && e.s > s + 14 && e.s < s + 80 && e.look !== 'swing' && e.look !== 'nib_down');
    const one = near[Math.floor(Math.random() * near.length)];
    if (!one) return;
    this.path.point(one.e.s, one.e.x, this.floorAt(one.e.s), this.p);
    this.ink.drop(this.p.x, this.p.z, 0.35, time);
  }
}
