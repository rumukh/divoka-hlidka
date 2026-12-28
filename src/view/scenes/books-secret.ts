import * as THREE from 'three';

import { FlightPath, type Frame } from '../../core/path';
import { Random } from '../../core/rng';
import type { Secret } from '../../game/types';
import type { Assets } from '../assets';
import { type Glow, glowField } from '../effects';
import { G } from '../globals';
import { Mesher, type Point, type Tone, tones } from '../mesher';
import type { Post } from '../post';
import { Scatter } from '../scatter';
import { blendMood, type Mood } from '../scenery';
import { surface } from '../surface';
import { bookSurface } from './books-backs';
import { CELL, pilaster, rowsOf, shelf, WALNUT } from './books-kit';
import { type Course, Flocks } from './books-life';
import { carpet, waitingSign } from './books-print';
import { finished, plain } from './books-things';
import { BRASS } from './clock-kit';
import { block, build, forge, GOLD } from './town-kit';

/**
 * The secret shelf: a narrow corridor behind the bookcases, with books that nobody has written yet. They are blank, they
 * shine a little, and they wake when somebody comes near. Some shelves are still empty. All passages of the game are
 * built of stone; this one stands inside of it and hides it.
 */

const MOOD: Mood = {
  ambientTop: '#7a78c4', ambientBottom: '#6a4844', moon: '#8fa8ff', moonPower: 0, hazeLow: '#2c2858', hazeHigh: '#1c1a40', hazeMoon: '#000000',
  haze: 0.0098, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.2,
};

/** How far the shelves stand from the way, and how large they are compared with those of the canyon. */
const SIDE = 0.42;
const SIZE = 0.44;
/** They are not as deep as others: there is no room behind them. */
const THIN = 0.2;
const FLOOR = 1.86;
/** The passage has candles on its walls, on the right and on the left in turn: there the shelves stay empty for them. */
const CANDLES = { every: 28, right: 0.9, left: 14.9 };
/** So far before the end of the way stands the last bookcase. She has gone just before she would reach it. */
const LAST = 14;
/** The covers of the small books that fly ahead. */
const PALE = ['#b8c4ff', '#d8ccff', '#a8d4ff'].map((c) => new THREE.Color(c));

/** Does something in every picture: the scene asks all its objects for their place before it is drawn. */
class Pulse extends THREE.Object3D {
  constructor(private readonly beat: () => void) {
    super();
  }

  override updateMatrixWorld(force?: boolean): void {
    super.updateMatrixWorld(force);
    this.beat();
  }
}

/** A closed cupboard under the shelves, one compartment wide. A light shines through its keyhole. */
const cupboard = (assets: Assets): string =>
  forge(assets, 'secret_cupboard', (bench) => {
    const wood = bench('wood');
    const w = (CELL.wide * SIZE) / 2;
    block(wood, 0, 0, -0.5, w * 2, 3.9, 1, WALNUT[0] as Tone, 0.08);
    for (const x of [-1, 1]) {
      block(wood, (x * w) / 2, 0.5, 0.1, w - 0.4, 2.8, 0.24, WALNUT[3] as Tone, 0.14);
      block(wood, (x * w) / 2, 1, 0.24, w - 1.2, 1.8, 0.12, WALNUT[1] as Tone, 0.06);
    }
    block(wood, 0, 3.7, 0.02, w * 2, 0.3, 0.5, WALNUT[3] as Tone, 0.08);
    const gold = bench('gold');
    gold.lathe([0.34, 2, 0.16], [0, 0, 1], [[0, 0.001], [0.001, 0.26], [0.08, 0.22], [0.09, 0.001]], 10, BRASS[1] as Tone);
    bench('glow').ball(0.34, 2.02, 0.26, [0.06, 0.12, 0.03], new THREE.Color('#ffd890'), 6, 4);
    gold.beam([-w, 3.58, 0.3], [w, 3.58, 0.3], 0.1, 0.1, GOLD[1] as Tone, 0.02);
  });

/** What stands on an empty shelf: a small sign without a word on it. */
const blankSign = (assets: Assets): string =>
  forge(assets, 'secret_sign', (bench) => {
    const gold = bench('gold');
    gold.beam([0, 0, 0], [0, 1.6, 0], 0.24, 0.24, BRASS[1] as Tone, 0.05);
    block(gold, 0, 1.5, 0, 4.4, 2.4, 0.3, BRASS[1] as Tone, 0.1);
    block(bench('cloth'), 0, 1.76, 0.2, 3.9, 1.9, 0.06, new THREE.Color('#fff2d2'), 0);
  });

const across = (f: Frame, x: number, y: number): Point => [f.px + f.rx * x + f.ux * y, f.py + f.ry * x + f.uy * y, f.pz + f.rz * x + f.uz * y];

export class SecretShelf {
  /** Hidden among the things of the level until she comes in, so that everything is compiled in time. */
  readonly group = new THREE.Group();
  private readonly scatter: Scatter;
  private readonly parts: { mesh: THREE.Object3D; start: number; end: number }[] = [];
  /** The passage as if it began at the origin. Where it really is, the game says. */
  private readonly path: FlightPath;
  private readonly flock: Flocks;
  /** Lights in the empty shelves, and thoughts that are not on paper yet. They are made when the real place is known. */
  private readonly lights: { soft: Glow[]; sparks: Glow[] } = { soft: [], sparks: [] };
  private glowing = false;
  private lit = false;

  constructor(
    private readonly assets: Assets,
    secret: Secret,
    private readonly post: Post,
    /** Place of the hero on the way. */
    private readonly here: () => number,
  ) {
    this.group.visible = false;
    this.path = new FlightPath(secret.sections);
    this.scatter = new Scatter(assets, 40, 230, 80);
    this.flock = new Flocks(assets, 'flyer', 7, PALE);
    const end = this.path.length - LAST;
    this.flock.add(-1e6, end, 7, this.leading, 9);
    this.group.add(this.scatter.group, this.flock.winged.group);
    this.shelves(end);
    this.last(end);
    this.shell(end + 0.4);
    this.scatter.build();
    this.group.add(new Pulse(() => this.live()));
  }

  private place(s: number, x: number, y: number, turn: number, scale: readonly [number, number, number] = [1, 1, 1]): THREE.Matrix4 {
    const p = new THREE.Vector3();
    this.path.point(s, x, y, p);
    return new THREE.Matrix4().makeRotationY(turn - this.path.heading(s)).scale(new THREE.Vector3(...scale)).setPosition(p);
  }

  private shelves(end: number): void {
    const { assets, path, scatter, lights } = this;
    const rng = new Random('secret');
    const rows = rowsOf(assets, 'mixed');
    const thin = rowsOf(assets, 'sparse');
    const frame = shelf(assets);
    const wide = CELL.wide * SIZE;
    const blank = bookSurface(true);
    const wood = new THREE.Color('#a49ac8');
    const size = [SIZE, SIZE, THIN] as const;
    for (let s = -6 + wide / 2, n = 0; s < end; s += wide, n++) {
      const f = path.frame(s);
      const at = Math.max(0, s);
      for (const side of [-1, 1]) {
        const x = side * (f.width + SIDE);
        const turn = (-side * Math.PI) / 2;
        const low = -f.height - FLOOR;
        scatter.add(cupboard(assets), at, this.place(s, x, low, turn), { color: wood });
        const { every, right, left } = CANDLES;
        const candle = Math.abs(((s - (side > 0 ? right : left) + every * 1.5) % every) - every / 2) < wide / 2 + 0.6;
        for (let y = low + 4, j = 0; y < f.height - 0.6; y += CELL.tall * SIZE, j++) {
          const cell = this.place(s, x, y + 0.42, turn, size);
          scatter.add(frame.near, at, cell, { far: frame.far, color: wood });
          if (candle && j === 0) continue;
          // The nearer the end, the emptier.
          if (rng.chance(0.14 + 0.3 * Math.max(0, s / path.length))) {
            scatter.add(blankSign(assets), at, this.place(s, x + side * 0.5, y + 0.44, turn, [0.62, 0.62, 0.62]));
            lights.soft.push(this.glow(s, x + side * 0.3, y + 2.3, 3.1, '#26309a', 0, 0.35));
            continue;
          }
          const row = rng.pick(rng.chance(0.2) ? thin : rows);
          scatter.add(row.near, at, cell, { far: row.far, variant: blank, color: new THREE.Color(rng.range(0.8, 1.1), rng.range(0.85, 1.05), rng.range(0.9, 1.15)) });
        }
        if (n % 3 === 0) for (let y = low + 4; y < f.height - 1; y += CELL.tall * SIZE) scatter.add(pilaster(assets), at, this.place(s - wide / 2, x, y + 0.1, turn, [0.36, SIZE, 0.3]), { color: wood });
      }
      if (n % 2 && s > 0 && s < path.length) lights.sparks.push(this.glow(s, (n % 4 === 1 ? 1 : -1) * (f.width - 1.5), rng.range(-1.5, 3), 0.7, '#c8d0ff', 1.4, 0.7));
    }
  }

  private glow(s: number, x: number, y: number, size: number, color: string, roam: number, blink: number): Glow {
    const position = new THREE.Vector3();
    this.path.point(s, x, y, position);
    return { position, size, color: new THREE.Color(color), roam, blink };
  }

  /** The bookcase across the end of the corridor. In its middle there is room for some more books, and a sign says for whose. */
  private last(end: number): void {
    const { assets, path, scatter, lights } = this;
    const rng = new Random('last');
    const rows = rowsOf(assets, 'mixed');
    const frame = shelf(assets);
    const wide = CELL.wide * SIZE;
    const blank = bookSurface(true);
    const wood = new THREE.Color('#a49ac8');
    const f = path.frame(end);
    const low = -f.height - FLOOR;
    for (let i = -2; i <= 2; i++) {
      scatter.add(cupboard(assets), end, this.place(end, i * wide, low, 0), { color: wood });
      for (let y = low + 4, j = 0; y < f.height + 3; y += CELL.tall * SIZE, j++) {
        const at = this.place(end, i * wide, y + 0.42, 0, [SIZE, SIZE, THIN]);
        scatter.add(frame.near, end, at, { far: frame.far, color: wood });
        if (i === 0 && j < 2) continue;
        const row = rng.pick(rows);
        scatter.add(row.near, end, at, { far: row.far, variant: blank });
      }
    }
    const [half, tall, y] = [3.9, 1.95, low + 4 + 0.8 * CELL.tall * SIZE];
    const sign = finished(
      build((bench) => {
        const gold = bench('gold');
        gold.tube([[-half, -tall, 0], [half, -tall, 0], [half, tall, 0], [-half, tall, 0]], 0.24, 6, BRASS[1] as Tone, { closed: true });
        for (const x of [-half * 0.7, half * 0.7]) gold.tube([[x, tall, 0], [x, tall + 3.4, -0.3]], 0.07, 4, BRASS[0] as Tone, { caps: false });
      }),
    );
    sign.add(plain(new THREE.PlaneGeometry(half * 2, tall * 2), surface('cloth', waitingSign())));
    sign.applyMatrix4(this.place(end - 0.7, 0, y, 0));
    this.group.add(sign);
    this.parts.push({ mesh: sign, start: end, end });
    lights.soft.push(this.glow(end - 1.2, 0, y, 9, '#7a5c26', 0, 0.2));
  }

  /** Floor with a carpet, a roof of boards, and boards behind the uppermost shelves. */
  private shell(end: number): void {
    const { path } = this;
    const [board, dark] = tones('#7a5a50', '#4c3a48') as [Tone, Tone];
    const white = new THREE.Color('#ffffff');
    const wide = 7.6;
    const step = 4;
    const long = 40;
    for (let from = -6; from < end; from += long) {
      const wood = new Mesher();
      const cloth = new Mesher();
      const to = Math.min(end, from + long);
      for (let s = from; s < to - 0.01; s += step) {
        const next = Math.min(to, s + step);
        const [a, b] = [path.frame(s), path.frame(next)];
        const n = Math.round((s - from) / step);
        const [fa, fb] = [-a.height - FLOOR, -b.height - FLOOR];
        for (let i = 0; i < 6; i++) {
          const [u, v] = [1 - i / 3, 1 - (i + 1) / 3];
          wood.quad([across(a, (a.width + 1) * u, fa), across(b, (b.width + 1) * u, fb), across(b, (b.width + 1) * v, fb), across(a, (a.width + 1) * v, fa)], board, 0.75 + 0.1 * ((n * 7 + i * 5) % 4));
        }
        cloth.quad([across(a, wide / 2, fa + 0.06), across(b, wide / 2, fb + 0.06), across(b, -wide / 2, fb + 0.06), across(a, -wide / 2, fa + 0.06)], white, 1, [s, 0]);
        // The roof follows the round of the vault that it hides.
        const arch = (f: Frame, k: number): Point => {
          const x = (f.width + SIDE + 0.3) * (1 - k / 4);
          return across(f, x, f.height * 0.25 + (f.height * 0.75 + 2.4) * Math.sqrt(1 - (x / (f.width + 2.1)) ** 2));
        };
        for (let k = 0; k < 8; k++) wood.quad([arch(b, k), arch(a, k), arch(a, k + 1), arch(b, k + 1)], dark, 0.7 + 0.12 * ((n * 3 + k * 5) % 4));
        for (const [k, side] of [[0, 1], [8, -1]] as const) {
          const foot = (f: Frame): Point => across(f, side * (f.width + 1.5), f.height * 0.25 + 1.2);
          wood.quad([foot(b), foot(a), arch(a, k), arch(b, k)], dark, 0.8);
        }
        if (n % 2 === 0) wood.tube(Array.from({ length: 9 }, (_, k) => arch(a, k)), 0.34, 6, WALNUT[1] as Tone, { caps: false });
      }
      for (const [mesher, material] of [[wood, surface('wood')], [cloth, surface('cloth', carpet('#4a2a7a', wide))]] as const) {
        const mesh = new THREE.Mesh(mesher.geometry(), material);
        mesh.userData.own = true;
        this.group.add(mesh);
        this.parts.push({ mesh, start: from, end: to });
      }
    }
  }

  /** The small books: always a little ahead, close under the roof, and gone before the end. */
  private readonly leading: Course = (i, t, s, at, along) => {
    const { path } = this;
    const ahead = s + 30 + i * 7.5 + 3 * Math.sin(t * 0.7 + i * 1.7);
    const f = path.frame(ahead);
    const x = Math.sin(t * 0.9 + i * 2.4) * 2.6;
    path.point(ahead, x, f.height + 0.4 + 0.5 * Math.sin(t * 1.7 + i), at);
    path.point(ahead + 4, x + Math.cos(t * 0.9 + i * 2.4) * 1.4, f.height + 0.4, along);
    along.sub(at);
    return 0.62 * THREE.MathUtils.smoothstep(path.length - ahead, 2, 14);
  };

  private live(): void {
    if (!this.group.visible) return;
    if (!this.lit) {
      this.lit = true;
      blendMood(MOOD, 1, this.post);
    }
    const s = this.here();
    this.scatter.update(s);
    this.flock.update(G.uTime.value, s);
    for (const { mesh, start, end } of this.parts) mesh.visible = end > s - 30 && start < s + 230;
  }

  /** She comes in, and the things of the level are hidden meanwhile. `path` is the passage where it really is. */
  enter(scene: THREE.Object3D, path: FlightPath): void {
    this.lit = false;
    path.point(0, 0, 0, this.group.position);
    if (!this.glowing) {
      this.glowing = true;
      const { soft, sparks } = this.lights;
      for (const [list, sharp] of [[soft, 0], [sparks, 1]] as const) {
        for (const glow of list) glow.position.add(this.group.position);
        const field = glowField(list, sharp);
        field.frustumCulled = false;
        field.userData.own = true;
        this.group.add(field);
      }
    }
    this.group.visible = true;
    scene.add(this.group);
  }

  leave(level: THREE.Object3D): void {
    this.group.visible = false;
    level.add(this.group);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.scatter.dispose();
    this.flock.dispose();
    this.group.traverse((node) => {
      if (node instanceof THREE.Mesh && node.userData.own) (node.geometry as THREE.BufferGeometry).dispose();
    });
  }
}
