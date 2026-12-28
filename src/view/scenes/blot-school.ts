import * as THREE from 'three';

import { FlightPath, type Frame } from '../../core/path';
import { Random } from '../../core/rng';
import type { Secret } from '../../game/types';
import type { Assets } from '../assets';
import { type Glow, glowField } from '../effects';
import { Mesher, type Point, type Tone, tones } from '../mesher';
import type { Post } from '../post';
import { Scatter } from '../scatter';
import { blendMood, type Mood } from '../scenery';
import { surface } from '../surface';
import { canvas, lessons, painted, post, printed } from './blot-print';
import { ballModel, BRASS, melted, plain } from './blot-props';

/**
 * What nobody knows: a school for one. The walls of a narrow corridor are full of one single letter, painted again and
 * again; it begins with scribbles, and gets better from wall to wall. At its end hangs the one that is nearly beautiful.
 * All passages of the game are built of stone; this one stands inside of it and hides it.
 */

const MOOD: Mood = {
  ambientTop: '#343070', ambientBottom: '#3c2838', moon: '#8fa8ff', moonPower: 0, hazeLow: '#120f34', hazeHigh: '#0c0a24', hazeMoon: '#000000',
  haze: 0.0105, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.2,
};
/** How far the walls stand from the way, and how deep the floor lies. */
const SIDE = 0.4;
const FLOOR = 1.84;
/** So far before the end of the way stands the last wall. She has gone just before she would reach it. */
const LAST = 13;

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

const across = (f: Frame, x: number, y: number): Point => [f.px + f.rx * x + f.ux * y, f.py + f.ry * x + f.uy * y, f.pz + f.rz * x + f.uz * y];

/** The one of which he is proud: a red star beside it, which he has given to himself. */
const best = (): string =>
  printed('den-best', () => {
    const pen = canvas(512, 512, '#f6ecd0');
    pen.strokeStyle = 'rgba(90, 130, 190, 0.5)';
    pen.lineWidth = 3;
    for (const y of [116, 256, 400]) {
      pen.beginPath();
      pen.moveTo(0, y);
      pen.lineTo(512, y);
      pen.stroke();
    }
    painted(pen, 246, 258, 142, new Random('best'), 0, 0.86, '#2a3cc0');
    pen.fillStyle = '#c8283c';
    pen.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i / 10) * Math.PI * 2 + 0.12;
      const r = (i % 2 ? 0.45 : 1) * 40;
      pen.lineTo(430 + Math.cos(a) * r, 84 + Math.sin(a) * r);
    }
    pen.closePath();
    pen.fill();
    return pen.canvas;
  }, { glow: 0.12 });

export class School {
  /** Hidden among the things of the level until she comes in, so that everything is compiled in time. */
  readonly group = new THREE.Group();
  private readonly scatter: Scatter;
  private readonly parts: { mesh: THREE.Object3D; start: number; end: number }[] = [];
  /** The passage as if it began at the origin. Where it really is, the game says. */
  private readonly path: FlightPath;
  private readonly glows: Glow[] = [];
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
    this.scatter = new Scatter(assets, 40, 230, 230);
    this.group.add(this.scatter.group);
    const end = this.path.length - LAST;
    this.walls(end);
    this.trials(end);
    this.desk(end);
    this.scatter.build();
    this.group.add(new Pulse(() => this.live()));
  }

  private place(s: number, x: number, y: number, turn = 0, size = 1, tilt = 0): THREE.Matrix4 {
    const p = new THREE.Vector3();
    this.path.point(s, x, y, p);
    return new THREE.Matrix4().makeRotationY(turn - this.path.heading(s)).multiply(new THREE.Matrix4().makeRotationX(tilt)).scale(new THREE.Vector3(size, size, size)).setPosition(p);
  }

  /** Paper on both walls and on the ceiling, boards on the floor. */
  private walls(end: number): void {
    const { path } = this;
    const white = new THREE.Color('#ffffff');
    const [board, dark] = tones('#6a4a48', '#3c2c40') as [Tone, Tone];
    const [step, long] = [4, 40];
    for (let from = -6; from < end; from += long) {
      const to = Math.min(end + 0.4, from + long);
      // Scribbles, letters that lie and stand on their heads, letters.
      const stage = from < end * 0.3 ? 0 : from < end * 0.62 ? 1 : 2;
      const paper = new Mesher();
      const wood = new Mesher();
      for (let s = from; s < to - 0.01; s += step) {
        const next = Math.min(to, s + step);
        const [a, b] = [path.frame(s), path.frame(next)];
        const n = Math.round((s - from) / step);
        const profile = (f: Frame): Point[] => {
          const [w, low, top] = [f.width + SIDE, -f.height - FLOOR, f.height + 2.4];
          return [across(f, w, low), across(f, w, 1.4), across(f, w * 0.82, top * 0.82), across(f, w * 0.42, top), across(f, -w * 0.42, top), across(f, -w * 0.82, top * 0.82), across(f, -w, 1.4), across(f, -w, low)];
        };
        const [p, q] = [profile(a), profile(b)];
        let run = 0;
        for (let i = 0; i < 7; i++) {
          const [c, d] = [p[i] as Point, p[i + 1] as Point];
          const wide = Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2]);
          const light = i === 0 || i === 6 ? 0.5 : i === 1 || i === 5 ? 0.34 : 0.2;
          const first = paper.size;
          // The letters stand upright on both walls: the texture runs along the way, and upwards.
          const way = i < 3 ? -1 : 1;
          const up = i < 3 ? run : -run;
          const more = i < 3 ? wide : -wide;
          const normal = new THREE.Vector3(...(q[i] as Point)).sub(new THREE.Vector3(...c)).cross(new THREE.Vector3(...d).sub(new THREE.Vector3(...c))).normalize().negate();
          for (const [v, u, t] of [[c, s, up], [q[i] as Point, next, up], [q[i + 1] as Point, next, up + more], [d, s, up + more]] as const) paper.vertex(v[0], v[1], v[2], normal.x, normal.y, normal.z, u * way, t, white, light);
          paper.triangle(first, first + 2, first + 1);
          paper.triangle(first, first + 3, first + 2);
          run += wide;
        }
        const [fa, fb] = [-a.height - FLOOR, -b.height - FLOOR];
        for (let i = 0; i < 6; i++) {
          const [u, v] = [1 - i / 3, 1 - (i + 1) / 3];
          wood.quad([across(a, (a.width + 1) * u, fa), across(b, (b.width + 1) * u, fb), across(b, (b.width + 1) * v, fb), across(a, (a.width + 1) * v, fa)], board, 0.6 + 0.1 * ((n * 7 + i * 5) % 4));
        }
        if (n % 3 === 0) wood.tube(p, 0.24, 5, dark, { caps: false });
      }
      for (const [mesher, material] of [[paper, surface('cloth', lessons(stage))], [wood, surface('wood')]] as const) {
        const mesh = new THREE.Mesh(mesher.geometry(), material);
        mesh.userData.own = true;
        this.group.add(mesh);
        this.parts.push({ mesh, start: from, end: to });
      }
    }
  }

  /** Sheets that he has crumpled and thrown away, and candle ends: he has been here in many nights. */
  private trials(end: number): void {
    const { assets, path, scatter } = this;
    const rng = new Random('trials');
    for (let s = 8; s < end - 8; s += 3.4) {
      const f = path.frame(s);
      const side = rng.chance(0.5) ? 1 : -1;
      const size = rng.range(0.34, 0.8);
      const x = side * rng.range(f.width * 0.5, f.width - 0.5);
      scatter.add(ballModel(assets, rng.int(0, 1)), s, this.place(s, x, -f.height - FLOOR + size * 0.7, rng.range(0, 6), size, rng.range(0, 3)), { variant: post() });
    }
    for (let s = 30, k = 0; s < end - 20; s += 47, k++) {
      const f = path.frame(s);
      const x = (k % 2 ? 1 : -1) * (f.width - 0.9);
      scatter.add(melted(assets, 'den_stub'), s, this.place(s, x, -f.height - FLOOR, k, 0.5));
      this.glow(s, x, -f.height - FLOOR + 2, 3.4, '#c8701c');
    }
    for (let s = 58, k = 0; s < end - 30; s += 88, k++) {
      const f = path.frame(s);
      scatter.add(melted(assets, 'den_pencil'), s, this.place(s, (k % 2 ? -1 : 1) * (f.width - 2), -f.height - FLOOR, k * 1.7, 0.7));
    }
  }

  /** The last wall: a stool, a primer that is open at its first page, half a pencil, a lamp with a mended neck. */
  private desk(end: number): void {
    const { assets, path, scatter } = this;
    const f = path.frame(end);
    const low = -f.height - FLOOR;
    // More of the same paper behind it.
    const back = plain(new THREE.PlaneGeometry(24, 20), surface('cloth', lessons(2)), '#5c5c5c');
    const uv = back.geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 24, uv.getY(i) * 20);
    back.applyMatrix4(this.place(end + 0.2, 0, 2));
    const sheet = plain(new THREE.PlaneGeometry(7.6, 7.6, 6, 6), surface('cloth', best()));
    const p = sheet.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.02 * p.getX(i) ** 2 * (p.getY(i) < 0 ? 1.4 : 0.4));
    sheet.geometry.computeVertexNormals();
    sheet.applyMatrix4(this.place(end - 0.3, 0.3, 1.5, 0.02).multiply(new THREE.Matrix4().makeRotationZ(0.03)));
    const pins = new Mesher();
    for (const [x, y] of [[-3.5, 3.5], [3.5, 3.4], [-3.4, -3.4]] as const) pins.ball(...across(path.frame(end - 0.5), x + 0.3, y + 1.5), 0.28, BRASS[1] as Tone, 8, 6);
    const pinned = new THREE.Mesh(pins.geometry(), surface('gold'));
    pinned.userData.own = true;
    for (const mesh of [back, sheet, pinned]) {
      this.group.add(mesh);
      this.parts.push({ mesh, start: end, end });
    }
    // A pile of books is his desk.
    for (let i = 0; i < 2; i++) scatter.add(melted(assets, 'den_book', i ? '#2f6a7c' : '#a83248'), end, this.place(end - 3, 2.6, low + i * 1.36, i * 0.3 - 0.1, 0.8));
    scatter.add(melted(assets, 'den_primer'), end, this.place(end - 3, 2.4, low + 2.7, -0.15, 0.66, 0.24));
    scatter.add(melted(assets, 'den_pencil'), end, this.place(end - 5, 4.9, low, 0.6, 0.62));
    scatter.add(melted(assets, 'den_stool'), end, this.place(end - 6, 0.6, low, 0.4, 0.62));
    scatter.add(melted(assets, 'den_lamp'), end, this.place(end - 3, -3.4, low, 2.9, 0.86));
    this.glow(end - 3.4, -2.6, low + 4.2, 6.4, '#ffb04a');
    this.glow(end - 1, 0.3, 1.5, 11, '#7a5424');
  }

  private glow(s: number, x: number, y: number, size: number, color: string): void {
    const position = new THREE.Vector3();
    this.path.point(s, x, y, position);
    this.glows.push({ position, size, color: new THREE.Color(color) });
  }

  private live(): void {
    if (!this.group.visible) return;
    if (!this.lit) {
      this.lit = true;
      blendMood(MOOD, 1, this.post);
    }
    const s = this.here();
    this.scatter.update(s);
    for (const { mesh, start, end } of this.parts) mesh.visible = end > s - 30 && start < s + 230;
  }

  /** She comes in, and the things of the level are hidden meanwhile. `path` is the passage where it really is. */
  enter(scene: THREE.Object3D, path: FlightPath): void {
    this.lit = false;
    path.point(0, 0, 0, this.group.position);
    if (!this.glowing) {
      this.glowing = true;
      for (const glow of this.glows) glow.position.add(this.group.position);
      const field = glowField(this.glows);
      field.position.copy(this.group.position).negate();
      field.frustumCulled = false;
      field.userData.own = true;
      this.group.add(field);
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
    this.group.traverse((node) => {
      if (node instanceof THREE.Mesh && node.userData.own) (node.geometry as THREE.BufferGeometry).dispose();
    });
  }
}
