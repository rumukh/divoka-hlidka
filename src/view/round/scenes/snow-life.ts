import * as THREE from 'three';

import type { Zone } from './snow-country';
import { Birds, Deer, Hare } from '../winter-beasts';

/** The animals of round 7 that do not wait for a letter: deer at the feeder, hares that cross the way, bullfinches. */

export interface Grounds {
  /** World position, `y` above the ground. */
  at(s: number, x: number, y?: number, out?: THREE.Vector3): THREE.Vector3;
  /** Angle for something that looks back along the way. */
  towards(s: number, turn?: number): number;
  /** Adds something that throws a shadow. */
  add(what: THREE.Object3D): void;
}

type Line = readonly (readonly [at: number, x: number])[];

interface Wild {
  deer: Deer;
  s: number;
  x: number;
  turn: number;
  /** Seconds since it has run off, or -1. */
  gone: number;
  aside: number;
}

interface Runner {
  hare: Hare;
  line: Line;
  /** So far it has come along its line, or -1 while it sits. */
  far: number;
  /** It waits for this moment of the script; others run when she comes near. */
  cue: string;
}

/** How fast a hare runs when it is not even in a hurry. */
const HARE = 13;

export class SnowLife {
  readonly birds = new Birds();
  private readonly herd: Wild[] = [];
  private readonly hares: Runner[] = [];
  private readonly v = new THREE.Vector3();
  private readonly w = new THREE.Vector3();

  constructor(private readonly ground: Grounds) {
    ground.add(this.birds.group);
  }

  deer(s: number, x: number, turn: number, size: number): void {
    const deer = new Deer(this.herd.length, size);
    this.ground.add(deer.root);
    this.herd.push({ deer, s, x, turn, gone: -1, aside: this.herd.length % 2 ? 0.2 : -0.35 });
  }

  /** A hare that will run along a line of its zone. */
  hare({ from }: Zone, line: Line, white: number, cue = ''): void {
    const hare = new Hare(this.hares.length, white);
    hare.root.scale.setScalar(1.25);
    this.ground.add(hare.root);
    this.hares.push({ hare, line: line.map(([at, x]) => [from + at, x] as const), far: -1, cue });
  }

  bird(s: number, x: number, y: number, turn: number): void {
    this.birds.add(this.ground.at(s, x, y, new THREE.Vector3()), turn);
  }

  cue(name: string): void {
    for (const each of this.hares) if (each.cue === name && each.far < 0) each.far = 0;
  }

  /** `hero`: where she is; `s`: her place on the way. */
  update(dt: number, now: number, s: number, hero: THREE.Vector3): void {
    this.birds.update(dt, now, hero);
    for (const each of this.herd) this.graze(each, dt, s);
    for (const each of this.hares) this.run(each, dt, s);
  }

  /** The deer look up when she comes, and run off when she runs past them. */
  private graze(each: Wild, dt: number, s: number): void {
    const { deer } = each;
    deer.root.visible = Math.abs(each.s - s) < 130 && each.gone < 6;
    if (!deer.root.visible) {
      if (Math.abs(each.s - s) > 200) each.gone = -1;
      return;
    }
    if (each.gone < 0 && s > each.s - 1) each.gone = 0;
    if (each.gone >= 0) each.gone += dt;
    deer.mode = each.gone >= 0 ? 'run' : each.s - s < 32 && each.s - s > 17 ? 'look' : 'eat';
    const far = Math.max(0, each.gone) * 9.5;
    const at = each.s + far * 0.9;
    deer.root.position.copy(this.ground.at(at, each.x - far * (0.35 - each.aside), 0, this.v));
    deer.root.rotation.y = this.ground.towards(at, each.gone >= 0 ? Math.PI + 0.35 : each.turn);
    deer.update(dt);
  }

  private run(each: Runner, dt: number, s: number): void {
    const { hare, line } = each;
    const [from, fromX] = line[0] as Line[number];
    const [end] = line[line.length - 1] as Line[number];
    hare.root.visible = s > from - 90 && s < end + 40;
    if (!hare.root.visible) {
      each.far = -1;
      return;
    }
    if (each.far < 0 && !each.cue && from - s < 17) each.far = 0;
    if (each.far < 0) {
      hare.speed = 0;
      hare.root.position.copy(this.ground.at(from, fromX, 0, this.v));
      hare.root.rotation.y = this.ground.towards(from, 0.5);
    } else {
      each.far += dt * HARE;
      const place = this.along(line, each.far, this.v);
      hare.speed = place ? HARE : 0;
      const next = this.along(line, each.far + 0.8, this.w);
      hare.root.position.copy(this.v);
      if (place && next) hare.root.rotation.y = Math.atan2(this.w.x - this.v.x, this.w.z - this.v.z);
    }
    hare.update(dt);
  }

  /** The place so many units along a line. False at its end. */
  private along(line: Line, far: number, out: THREE.Vector3): boolean {
    let left = far;
    for (let i = 1; i < line.length; i++) {
      const [a, ax] = line[i - 1] as Line[number];
      const [b, bx] = line[i] as Line[number];
      const long = Math.hypot(b - a, bx - ax);
      if (left < long) {
        this.ground.at(a + ((b - a) * left) / long, ax + ((bx - ax) * left) / long, 0, out);
        return true;
      }
      left -= long;
    }
    const [s, x] = line[line.length - 1] as Line[number];
    this.ground.at(s, x, 0, out);
    return false;
  }
}
