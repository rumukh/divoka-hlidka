import * as THREE from 'three';

/**
 * Builds small models from simple solids: planks, bars, tubes, crystals, plates with openings. All
 * parts go into one geometry with vertex colours and texture coordinates in units (V counts from the
 * top, as in the models). Every part also remembers its middle, so that it can fly away on its own when
 * the whole thing bursts.
 */

export type Tone = THREE.Color;
export type Point = readonly [x: number, y: number, z: number];

/** Shades of a colour, made once. */
export const tones = (...colors: readonly string[]): Tone[] => colors.map((c) => new THREE.Color(c));

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const n = new THREE.Vector3();
const side = new THREE.Vector3();
const up = new THREE.Vector3();
const along = new THREE.Vector3();

export class Mesher {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];
  private readonly piece: number[] = [];
  private readonly index: number[] = [];
  private readonly middle = [0, 0, 0, 0] as [number, number, number, number];

  get empty(): boolean {
    return this.index.length === 0;
  }

  get size(): number {
    return this.position.length / 3;
  }

  /** What follows belongs together and has its middle here. */
  part(x: number, y: number, z: number, seed: number): this {
    this.middle[0] = x;
    this.middle[1] = y;
    this.middle[2] = z;
    this.middle[3] = seed;
    return this;
  }

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, tone: Tone, light = 1): number {
    this.position.push(x, y, z);
    this.normal.push(nx, ny, nz);
    this.uv.push(u, v);
    this.color.push(tone.r * light, tone.g * light, tone.b * light);
    this.piece.push(this.middle[0], this.middle[1], this.middle[2], this.middle[3]);
    return this.position.length / 3 - 1;
  }

  triangle(i: number, j: number, k: number): void {
    this.index.push(i, j, k);
  }

  /** A flat face with its corners counter-clockwise; `wide` and `tall` are its size for the texture. */
  quad(p: readonly [Point, Point, Point, Point], tone: Tone, light: readonly [number, number, number, number] | number = 1, shift: readonly [number, number] = [0, 0]): void {
    a.set(...p[0]);
    b.set(...p[1]).sub(a);
    c.set(...p[3]).sub(a);
    const wide = b.length();
    const tall = c.length();
    n.crossVectors(b, c).normalize();
    const uv = [[0, 0], [wide, 0], [wide, -tall], [0, -tall]] as const;
    const first = this.size;
    p.forEach((q, i) => {
      const [u, v] = uv[i] as readonly [number, number];
      this.vertex(q[0], q[1], q[2], n.x, n.y, n.z, u + shift[0], v + shift[1], tone, typeof light === 'number' ? light : light[i]);
    });
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  /**
   * An upright board from x0 to x1 with its front at `front`, `deep` thick. Its ends may be slanted:
   * `low` and `high` hold the heights at the left and the right edge. The grain runs upwards.
   */
  board(x0: number, x1: number, low: readonly [number, number], high: readonly [number, number], front: number, deep: number, tone: Tone, bevel = 0.05, shift = 0): void {
    const w = Math.min(bevel, (x1 - x0) / 4);
    const z0 = front - deep;
    const [l0, l1] = low;
    const [h0, h1] = high;
    const at = (x: number, y: number, z: number): Point => [x, y, z];
    const from = [shift, shift * 0.71] as const;
    const f = front - w;
    // Front, slightly smaller, and the bevels that catch the light.
    this.quad([at(x0 + w, l0 + w, front), at(x1 - w, l1 + w, front), at(x1 - w, h1 - w, front), at(x0 + w, h0 - w, front)], tone, [0.86, 0.86, 1, 1], from);
    this.quad([at(x0, l0 + w, f), at(x0 + w, l0 + w, front), at(x0 + w, h0 - w, front), at(x0, h0 - w, f)], tone, 1.2, from);
    this.quad([at(x1 - w, l1 + w, front), at(x1, l1 + w, f), at(x1, h1 - w, f), at(x1 - w, h1 - w, front)], tone, 0.75, from);
    this.quad([at(x0 + w, h0 - w, front), at(x1 - w, h1 - w, front), at(x1, h1, f), at(x0, h0, f)], tone, 1.25, from);
    this.quad([at(x0, l0, f), at(x1, l1, f), at(x1 - w, l1 + w, front), at(x0 + w, l0 + w, front)], tone, 0.7, from);
    // Sides, top and bottom, back.
    this.quad([at(x0, l0, z0), at(x0, l0, f), at(x0, h0, f), at(x0, h0, z0)], tone, 0.72, from);
    this.quad([at(x1, l1, f), at(x1, l1, z0), at(x1, h1, z0), at(x1, h1, f)], tone, 0.62, from);
    this.quad([at(x0, h0, f), at(x1, h1, f), at(x1, h1, z0), at(x0, h0, z0)], tone, 0.95, from);
    this.quad([at(x0, l0, z0), at(x1, l1, z0), at(x1, l1, f), at(x0, l0, f)], tone, 0.55, from);
    this.quad([at(x1, l1, z0), at(x0, l0, z0), at(x0, h0, z0), at(x1, h1, z0)], tone, 0.6, from);
  }

  /** A box along any direction: from `p` to `q`, `wide` across and `deep` along Z. The grain runs along it. */
  beam(p: Point, q: Point, wide: number, deep: number, tone: Tone, bevel = 0.06, shift = 0): void {
    along.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    const long = along.length() || 1e-6;
    along.divideScalar(long);
    side.set(along.y, -along.x, 0);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    up.crossVectors(side, along).normalize();
    const [sx, sy, sz] = [side.x, side.y, side.z];
    const [ux, uy, uz] = [up.x, up.y, up.z];
    const [ax, ay, az] = [along.x, along.y, along.z];
    const w = wide / 2;
    const d = deep / 2;
    const e = Math.min(bevel, w / 2, d / 2);
    // Cross-section with cut corners.
    const ring = [[-w + e, -d], [w - e, -d], [w, -d + e], [w, d - e], [w - e, d], [-w + e, d], [-w, d - e], [-w, -d + e]] as const;
    const shades = [0.6, 0.6, 0.72, 0.9, 1.05, 1.05, 0.95, 0.75];
    let run = 0;
    for (let i = 0; i < 8; i++) {
      const [x0, y0] = ring[i] as readonly [number, number];
      const [x1, y1] = ring[(i + 1) % 8] as readonly [number, number];
      const l = Math.hypot(x1 - x0, y1 - y0);
      const nx = (y1 - y0) / l;
      const ny = -(x1 - x0) / l;
      const [mx, my, mz] = [sx * nx + ux * ny, sy * nx + uy * ny, sz * nx + uz * ny];
      const first = this.size;
      for (const [x, y, t, u] of [[x0, y0, 0, run], [x1, y1, 0, run + l], [x1, y1, long, run + l], [x0, y0, long, run]] as const) {
        this.vertex(p[0] + sx * x + ux * y + ax * t, p[1] + sy * x + uy * y + ay * t, p[2] + sz * x + uz * y + az * t, mx, my, mz, u + shift, -t + shift * 0.63, tone, shades[i]);
      }
      this.index.push(first, first + 2, first + 1, first, first + 3, first + 2);
      run += l;
    }
    for (const [o, k] of [[0, -1], [long, 1]] as const) {
      const first = this.size;
      for (const [x, y] of ring) this.vertex(p[0] + sx * x + ux * y + ax * o, p[1] + sy * x + uy * y + ay * o, p[2] + sz * x + uz * y + az * o, ax * k, ay * k, az * k, x, y, tone, 0.8);
      for (let i = 1; i < 7; i++) this.index.push(first, k > 0 ? first + i + 1 : first + i, k > 0 ? first + i : first + i + 1);
    }
  }

  /** A round tube through several points. `radius` and `tone` may change along it. */
  tube(points: readonly Point[], radius: number | ((t: number) => number), sides: number, tone: Tone | ((t: number) => Tone), options: { closed?: boolean; caps?: boolean; twist?: number; bump?: (t: number, a: number) => number; turns?: number } = {}): void {
    const count = points.length;
    const { closed = false, caps = true, twist = 0, bump } = options;
    const r = typeof radius === 'number' ? () => radius : radius;
    const color = typeof tone === 'function' ? tone : () => tone;
    side.set(0, 0, 0);
    const base = this.size;
    let run = 0;
    const rows = closed ? count + 1 : count;
    const get = (i: number): Point => points[closed ? (i + count) % count : Math.min(count - 1, Math.max(0, i))] as Point;
    for (let i = 0; i < rows; i++) {
      const p = get(i);
      a.set(...get(i - 1));
      b.set(...get(i + 1));
      along.subVectors(b, a).normalize();
      if (i > 0) run += Math.hypot(p[0] - get(i - 1)[0], p[1] - get(i - 1)[1], p[2] - get(i - 1)[2]);
      if (i === 0) {
        side.set(0, 0, 1);
        if (Math.abs(along.z) > 0.9) side.set(1, 0, 0);
      }
      side.addScaledVector(along, -side.dot(along)).normalize();
      up.crossVectors(along, side);
      const t = i / (rows - 1);
      const size = r(t);
      const shade = color(t);
      for (let k = 0; k <= sides; k++) {
        const angle = (k / sides) * Math.PI * 2 + twist * t;
        const wide = size * (bump ? bump(t, angle) : 1);
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const nx = side.x * cos + up.x * sin;
        const ny = side.y * cos + up.y * sin;
        const nz = side.z * cos + up.z * sin;
        this.vertex(p[0] + nx * wide, p[1] + ny * wide, p[2] + nz * wide, nx, ny, nz, (k / sides) * size * 6.3, -run, shade, 0.78 + 0.22 * ny);
      }
    }
    const step = sides + 1;
    for (let i = 0; i < rows - 1; i++) {
      for (let k = 0; k < sides; k++) {
        const q = base + i * step + k;
        this.index.push(q, q + 1, q + step, q + 1, q + step + 1, q + step);
      }
    }
    if (closed || !caps) return;
    for (const [i, k] of [[0, -1], [rows - 1, 1]] as const) {
      const p = get(i);
      a.set(...get(i - (k > 0 ? 1 : 0)));
      b.set(...get(i + (k > 0 ? 0 : 1)));
      along.subVectors(b, a).normalize().multiplyScalar(k);
      const middle = this.vertex(p[0], p[1], p[2], along.x, along.y, along.z, 0, 0, color(i / (rows - 1)), 0.9);
      for (let q = 0; q < sides; q++) {
        const at = base + i * step + q;
        if (k > 0) this.index.push(middle, at, at + 1);
        else this.index.push(middle, at + 1, at);
      }
    }
  }

  /** A solid of revolution around the line from `p` in direction `axis`: `outline` holds [distance along it, radius]. */
  lathe(p: Point, axis: Point, outline: readonly (readonly [number, number])[], sides: number, tone: Tone | ((t: number, i: number) => Tone), bump?: (t: number, a: number) => number): void {
    along.set(...axis).normalize();
    side.set(0, 0, 1);
    if (Math.abs(along.z) > 0.9) side.set(1, 0, 0);
    side.addScaledVector(along, -side.dot(along)).normalize();
    up.crossVectors(along, side);
    const [ax, ay, az, sx, sy, sz, ux, uy, uz] = [along.x, along.y, along.z, side.x, side.y, side.z, up.x, up.y, up.z];
    const base = this.size;
    const rows = outline.length;
    let run = 0;
    outline.forEach(([h, r], i) => {
      const before = outline[Math.max(0, i - 1)] as readonly [number, number];
      const after = outline[Math.min(rows - 1, i + 1)] as readonly [number, number];
      const dh = after[0] - before[0];
      const dr = after[1] - before[1];
      const l = Math.hypot(dh, dr) || 1;
      run += Math.hypot(h - before[0], r - before[1]);
      const t = i / (rows - 1);
      const shade = typeof tone === 'function' ? tone(t, i) : tone;
      for (let k = 0; k <= sides; k++) {
        const angle = (k / sides) * Math.PI * 2;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const wide = r * (bump ? bump(t, angle) : 1);
        const ox = sx * cos + ux * sin;
        const oy = sy * cos + uy * sin;
        const oz = sz * cos + uz * sin;
        this.vertex(
          p[0] + ax * h + ox * wide, p[1] + ay * h + oy * wide, p[2] + az * h + oz * wide,
          (ox * dh - ax * dr) / l, (oy * dh - ay * dr) / l, (oz * dh - az * dr) / l,
          (k / sides) * Math.max(r, 0.3) * 6.3, -run, shade,
        );
      }
    });
    const step = sides + 1;
    for (let i = 0; i < rows - 1; i++) {
      for (let k = 0; k < sides; k++) {
        const q = base + i * step + k;
        this.index.push(q, q + 1, q + step, q + 1, q + step + 1, q + step);
      }
    }
  }

  ball(x: number, y: number, z: number, r: number | Point, tone: Tone, sides = 10, rings = 7): void {
    const [rx, ry, rz] = typeof r === 'number' ? [r, r, r] : r;
    const base = this.size;
    for (let i = 0; i <= rings; i++) {
      const lat = (i / rings) * Math.PI;
      for (let k = 0; k <= sides; k++) {
        const lon = (k / sides) * Math.PI * 2;
        const nx = Math.sin(lat) * Math.cos(lon);
        const ny = Math.cos(lat);
        const nz = Math.sin(lat) * Math.sin(lon);
        this.vertex(x + nx * rx, y + ny * ry, z + nz * rz, nx, ny, nz, lon * rx, lat * ry, tone, 0.75 + 0.25 * ny);
      }
    }
    const step = sides + 1;
    for (let i = 0; i < rings; i++) {
      for (let k = 0; k < sides; k++) {
        const q = base + i * step + k;
        this.index.push(q, q + 1, q + step, q + 1, q + step + 1, q + step);
      }
    }
  }

  /** A crystal with flat sides: from `p` along `axis`, pointed at the far end. */
  crystal(p: Point, axis: Point, long: number, radius: number, sides: number, root: Tone, tip: Tone, turn = 0, point = 0.28, taper = 0.82): void {
    along.set(...axis).normalize();
    side.set(0, 0, 1);
    if (Math.abs(along.z) > 0.9) side.set(1, 0, 0);
    side.addScaledVector(along, -side.dot(along)).normalize();
    up.crossVectors(along, side);
    const [ax, ay, az, sx, sy, sz, ux, uy, uz] = [along.x, along.y, along.z, side.x, side.y, side.z, up.x, up.y, up.z];
    const shoulder = long - Math.min(long * 0.6, radius * 2.4 * (0.6 + point));
    const corner = (k: number, r: number, h: number): Point => {
      const angle = (k / sides) * Math.PI * 2 + turn;
      const wide = r * (1 + 0.16 * Math.sin(k * 2.4 + turn * 3));
      const cos = Math.cos(angle) * wide;
      const sin = Math.sin(angle) * wide;
      return [p[0] + ax * h + sx * cos + ux * sin, p[1] + ay * h + sy * cos + uy * sin, p[2] + az * h + sz * cos + uz * sin];
    };
    const summit: Point = [p[0] + ax * long + sx * radius * 0.2, p[1] + ay * long + sy * radius * 0.2, p[2] + az * long + sz * radius * 0.2];
    const tone = (at: number): Tone => mixed.copy(root).lerp(tip, at);
    // Every side catches the light in its own way.
    const face = (corners: readonly Point[], at: readonly number[], k: number): void => {
      const light = 0.62 + 0.62 * Math.abs(Math.sin(k * 2.39 + turn * 5.1));
      a.set(...(corners[0] as Point));
      b.set(...(corners[1] as Point)).sub(a);
      c.set(...(corners[corners.length - 1] as Point)).sub(a);
      n.crossVectors(b, c).normalize();
      const [nx, ny, nz] = [n.x, n.y, n.z];
      const first = this.size;
      corners.forEach((q, i) => this.vertex(q[0], q[1], q[2], nx, ny, nz, i, 0, tone(at[i] as number), light));
      for (let i = 1; i < corners.length - 1; i++) this.index.push(first, first + i, first + i + 1);
    };
    for (let k = 0; k < sides; k++) {
      face([corner(k, radius, 0), corner(k + 1, radius, 0), corner(k + 1, radius * taper, shoulder), corner(k, radius * taper, shoulder)], [0, 0, 0.7, 0.7], k);
      face([corner(k, radius * taper, shoulder), corner(k + 1, radius * taper, shoulder), summit], [0.7, 0.7, 1], k + 0.4);
    }
  }

  /** `burst`: with the middles of the parts. */
  geometry(burst = false): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    if (burst) g.setAttribute('aPiece', new THREE.Float32BufferAttribute(this.piece, 4));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}
const mixed = new THREE.Color();
