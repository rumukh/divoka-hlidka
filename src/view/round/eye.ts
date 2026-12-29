import * as THREE from 'three';

import type { Challenge } from '../../game/types';
import type { Mechanic } from '../../learn/types';
import { type Offset, offset, topAt } from '../../round/land';
import type { Round } from '../../round/round';
import { cardEdge, type Cover, sideCard, sideShift } from '../../ui/layout';

/**
 * The camera of a round. It follows by itself: behind and above her on the ground, farther back while she glides, below her while she
 * climbs, and during a task so that she, the answers and the card all have their place.
 */

/** Where the camera is and where it looks, in way space from her feet. */
interface Rig {
  back: number;
  up: number;
  reach: number;
  look: number;
  /** Across the way: place of the camera and of the point it looks at. */
  x: number;
  lookX: number;
  fov: number;
  shift: number;
}

/** Half the width of an answer, and how high the answers reach. */
const HALF: Readonly<Record<Mechanic, number>> = { pick: 1.7, gates: 3, tunnel: 3.2, chain: 1.4, hunt: 1.5, lock: 0 };
const TALL: Readonly<Record<Mechanic, number>> = { pick: 4.9, gates: 6.4, tunnel: 5.4, chain: 3, hunt: 0, lock: 5.2 };
/** An answer keeps so far away from a card, and stays on this side of the edge of the picture. */
const GAP = 0.03;
const EDGE = 0.97;
/** Places between the camera and her at which the ground must not hide her, and how much higher the camera goes for that at most. */
const BETWEEN = [0.15, 0.3, 0.45, 0.6, 0.75];
const PEEK = 5;
/** Share of half the picture that has to stay free for her under the answers. */
const CLEAR = 0.4;

const { clamp, damp, degToRad, smoothstep } = THREE.MathUtils;

export class Eye {
  /** Lower edge of the task card on the screen, once the page has drawn it. */
  edge: number | null = null;
  /** The left side of the picture is covered, although the card is not there. */
  aside = false;
  /** An explanation in the lower left corner. */
  cover: Cover | null = null;
  /** Right edge of a card at the side, once the page has drawn it: no answer may lie behind it. */
  beside: number | null = null;
  /** Height that the camera has to stay below, for hollows and rooms: metres above her. */
  roof = Infinity;
  /** 1 to 0 while the opening shot runs. */
  intro = 1;
  /** 0 to 1: the same way back at the end of a round. */
  ending = 0;
  /** 0 to 1: a look back in the middle of it, led by the round. */
  turned = 0;
  /** Trembling, 0 to 1. */
  shake = 0;
  /** 0 = on the move, 1 = in front of a task. */
  focus = 0;
  /** So much farther back and higher the camera goes when something comes from behind. */
  behind = { back: 2.6, up: 1.1 };
  private readonly rig: Rig = { back: 6.8, up: 3.1, reach: 7, look: 1.2, x: 0, lookX: 0, fov: 56, shift: 0 };
  private readonly want: Rig = { ...this.rig };
  /** Height that the camera follows: her feet, but not every little jump. */
  private height = 0;
  private lift = 0;
  /** How far the camera is behind when she has been put somewhere else, and where she was. */
  private late = 0;
  private lastS = 0;
  private roll = 0;
  private ease = 0;
  private thinking = false;
  private first = true;
  private readonly o: Offset = { s: 0, x: 0, y: 0 };
  private readonly position = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly top = new THREE.Vector3();

  constructor(private readonly gentle: boolean) {}

  /** She is suddenly somewhere else. */
  jump(): void {
    this.first = true;
  }

  get shift(): number {
    return this.rig.shift;
  }

  /** `country`: height of the ground at a place. The camera never goes below it, and looks over it. */
  update(dt: number, round: Round, camera: THREE.PerspectiveCamera, s: number, x: number, y: number, country: (s: number, x: number) => number): void {
    const { rig, want } = this;
    const { body } = round;
    const c = round.challenge;
    const thinking = c !== null && c.phase !== 'done';
    if (thinking !== this.thinking) {
      this.thinking = thinking;
      this.ease = 1;
    }
    this.ease = Math.max(0, this.ease - dt / 1.2);
    this.focus = damp(this.focus, thinking ? 1 : 0, 3.2, dt);
    // The height follows softly; hops do not move the picture.
    if (this.first) this.height = y;
    else if (body.mode === 'ground' || body.mode === 'climb' || body.mode === 'glide') this.height = damp(this.height, y, body.mode === 'climb' ? 8 : 6, dt);
    else this.height += clamp(y - this.height, -1.2, 2.8) === y - this.height ? 0 : (y - this.height - clamp(y - this.height, -1.2, 2.8)) * (1 - Math.exp(-dt * 14));

    // Put back after a fall: the camera follows her softly.
    const leap = this.first ? 0 : s - this.lastS;
    if (Math.abs(leap) > 1.6) this.late = clamp(this.late - leap, -30, 30);
    this.late = this.first ? 0 : this.late * Math.exp(-dt * 5.5);
    this.lastS = s;

    const { aspect } = camera;
    want.shift = 0;
    if (c && thinking) this.frameTask(c, x, aspect);
    else this.follow(round, x);
    want.up = Math.min(want.up, this.roof);

    const quick = 1 - Math.exp(-dt * (5.5 - 3 * this.ease));
    const slow = 1 - Math.exp(-dt * 3);
    for (const key of ['x', 'lookX', 'up', 'look'] as const) rig[key] += (want[key] - rig[key]) * (this.first ? 1 : key === 'up' || key === 'look' ? slow + (quick - slow) * 0.4 : quick);
    for (const key of ['back', 'reach', 'fov', 'shift'] as const) rig[key] += (want[key] - rig[key]) * (this.first ? 1 : slow);

    // The opening: from in front of her around to behind her.
    this.intro = Math.max(0, this.intro - dt / 3.2);
    const open = Math.max(this.intro, this.ending, this.turned);
    const k = open * open * (3 - 2 * open);
    const swing = k * Math.PI * 0.82;
    const back = rig.back * (1 - 0.35 * k);
    const base = thinking ? round.counter.floor : this.height;
    const eyeS = s + this.late - Math.cos(swing) * back;
    const eyeX = rig.x + Math.sin(swing) * back;
    let eyeY = base + rig.up * (1 - 0.55 * k);

    // Above everything solid that is where the camera wants to be, and above the ground.
    let room = Math.max(this.above(round, eyeS, eyeX, eyeY), country(eyeS, eyeX) + 0.9) - eyeY;
    // Behind an edge that she has just gone over it rises until it sees her again.
    if (this.roof === Infinity && k < 0.02) {
      let peek = 0;
      for (const t of BETWEEN) peek = Math.max(peek, (country(eyeS + (s - eyeS) * t, eyeX + (x - eyeX) * t) + 0.3 - (y + 0.7) * t) / (1 - t) - eyeY);
      room = Math.max(room, Math.min(peek, PEEK));
    }
    this.lift = this.first ? Math.max(0, room) : damp(this.lift, Math.max(0, room), room > this.lift ? 11 : 3, dt);
    eyeY += this.lift;

    round.path.point(eyeS, eyeX, eyeY, this.position);
    round.path.point(s + this.late + rig.reach * (1 - k), rig.lookX * (1 - k) + x * k, base + rig.look * (1 - k) + 0.9 * k - this.lift * 0.35, this.target);

    this.shake = Math.max(0, this.shake - dt * 2.3);
    const calm = this.gentle ? 0.35 : 1;
    const j = this.shake * this.shake * 0.3 * calm;
    this.roll = damp(this.roll, body.mode === 'glide' ? -round.steerX * 0.09 * calm : 0, 4, dt);
    const t = round.time;
    camera.position.copy(this.position).add(this.v.set(Math.sin(t * 47) * j, Math.sin(t * 53 + 1) * j, Math.sin(t * 41 + 2) * j));
    camera.up.copy(this.top.set(0, 1, 0)).applyAxisAngle(this.v.subVectors(this.target, this.position).normalize(), this.roll);
    camera.lookAt(this.target);
    camera.fov = rig.fov;
    if (rig.shift > 0.001) camera.setViewOffset(1000, 1000 / aspect, -rig.shift * 1000, 0, 1000, 1000 / aspect);
    else if (camera.view) camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.first = false;
  }

  /** On the move. */
  private follow(round: Round, x: number): void {
    const { want } = this;
    const { body } = round;
    const calm = this.gentle ? 0.4 : 1;
    const fast = round.express > 0 ? 1 : 0;
    const speed = Math.hypot(body.vs, body.vx) / 11.5;
    want.x = x * 0.74;
    want.lookX = x * 0.88;
    want.fov = 56 + 13 * fast * calm;
    switch (body.mode) {
      case 'glide':
        want.back = 8.4;
        want.up = 3.7;
        want.reach = 15;
        want.look = -3.4;
        want.fov += 7 * calm;
        break;
      case 'climb': {
        const { on } = body;
        const left = on ? on.top - body.y : 9;
        // Beside her when she goes around a trunk, and above the edge when she comes near the top.
        const near = 1 - smoothstep(left, 0.5, 5);
        const wide = on ? Math.max(on.halfS, 1) : 1;
        want.back = 7.4 + Math.min(4, wide * 0.7);
        want.up = 0.9 + 2.9 * near;
        want.reach = 1.5 + 4 * near;
        want.look = 2.6 - 1.2 * near;
        if (on?.kind === 'trunk') want.x = x + (x - on.x) * 1.1;
        break;
      }
      default:
        want.back = 6.6 + 0.5 * Math.min(1.4, speed);
        want.up = 3.15;
        want.reach = 7;
        want.look = 1.15;
        // From a high edge one wants to see what is below.
        if (body.mode === 'air' && body.vy < -10) want.look = -1.5;
    }
    if (round.riding) {
      want.back += 1.6;
      want.up += 0.9;
      want.reach += 4;
      want.fov += 6 * calm;
    }
    if (round.hidden) {
      want.back -= 1.6;
      want.up -= 0.7;
    }
    if (round.chaser) {
      // Something comes from behind: it has to be seen, too.
      want.back += this.behind.back;
      want.up += this.behind.up;
    }
  }

  /** In front of a task: the answers below the card, and she below the answers. */
  private frameTask(c: Challenge, x: number, aspect: number): void {
    const { want } = this;
    const { mechanic } = c.task;
    want.fov = 48;
    want.x = x * 0.45;
    want.lookX = x * 0.28;
    const slope = Math.tan(degToRad(want.fov / 2));
    const edge = this.edge ?? cardEdge(c.task, aspect);
    const high = c.options.reduce((max, o) => Math.max(max, o.y), 0);
    const low = c.options.reduce((min, o) => Math.min(min, o.y), 10);
    const top = mechanic === 'hunt' ? high + 1.7 : TALL[mechanic];
    const bottom = mechanic === 'hunt' ? low - 1.2 : 0.2;
    const room = (top - bottom) / (slope * (edge + 0.86 - CLEAR)) - c.distance;
    const side = sideCard(c.task, aspect);
    // Beside a wide card the answers need so much distance to fit into what is left of the picture.
    const row = this.row(c);
    const free = side && row && this.beside !== null ? (row.right - row.left) / (slope * aspect * (EDGE - this.beside - GAP)) - c.distance : 0;
    want.back = clamp(Math.max(room, free), 8.5, free > 14 ? 18 : 14);
    want.reach = c.distance;
    const far = want.back + c.distance;
    const under = edge - (top - bottom) / (far * slope);
    const place = clamp(CLEAR - under, 0.6, 0.84);
    const y = ((edge + place) * slope - top / far + 0.7 / want.back) / (1 / want.back - 1 / far);
    want.up = clamp(y, 1.6, 8);
    want.look = top - edge * slope * far;
    if (side || (this.aside && mechanic !== 'lock')) {
      want.shift = sideShift(c.task);
      if (side && row && this.beside !== null) {
        const wide = far * slope * aspect;
        const needed = (this.beside + GAP - (row.left - want.lookX) / wide) / 2;
        want.shift = Math.max(want.shift, Math.min(needed, (EDGE - (row.right - want.lookX) / wide) / 2));
      }
    } else if (this.cover && (bottom - want.look) / (far * slope) < this.cover.top) want.shift = this.stepAside(c, this.cover, x, far * slope * aspect, want.back * slope * aspect);
  }

  /** Outer edges of the answers that are still there, or null when there are none. */
  private row(c: Challenge): { left: number; right: number } | null {
    const wide = HALF[c.task.mechanic];
    let left = Infinity;
    let right = -Infinity;
    for (const o of c.options) {
      if (o.gone) continue;
      left = Math.min(left, o.x - wide);
      right = Math.max(right, o.x + wide);
    }
    return left > right ? null : { left, right };
  }

  /** How far the picture moves to the right so that an explanation covers no answer, as a part of its width. */
  private stepAside(c: Challenge, cover: Cover, x: number, far: number, near: number): number {
    const row = this.row(c);
    if (!row) return 0;
    const { x: eye, lookX, back, reach } = this.want;
    const hero = (x - eye - ((lookX - eye) * back) / (back + reach)) / near;
    const needed = cover.right + GAP - (row.left - lookX) / far;
    const room = Math.min(EDGE - (row.right - lookX) / far, 0.8 - hero, 0.24);
    return Math.max(0, Math.min(needed, room)) / 2;
  }

  /** Lowest height for the camera above the solids at its place. */
  private above(round: Round, s: number, x: number, y: number): number {
    let least = -Infinity;
    const { o } = this;
    for (const solid of round.land.near(s)) {
      if (solid.thin || solid.kind === 'trunk') continue;
      offset(solid, round.clock, o);
      const ds = Math.abs(s - solid.s - o.s);
      const dx = Math.abs(x - solid.x - o.x);
      if (ds > solid.halfS + 1.1 || dx > solid.halfX + 0.8 || solid.bottom + o.y > y + 0.5) continue;
      least = Math.max(least, topAt(solid, s, x, o) + 1.1);
    }
    return least;
  }
}
