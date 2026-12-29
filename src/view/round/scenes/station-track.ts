import * as THREE from 'three';

import type { Assets } from '../../assets';
import { type Mesher, type Point, type Tone, tones } from '../../mesher';
import { surface } from '../../surface';
import { BRASS, forged, IRON, NAVY, pillow, PLANK, RED, rod, WHITE } from './station-kit';
import { across, type Site, spot } from './station-site';

/** Everything that belongs to the tracks: rails, crossings, buffers, signals with lamps, gates of tunnels. */

const STEEL = tones('#c3cce0', '#8f9bb8');
const SLEEPER = tones('#5b4638', '#6d5544', '#4b3a30');
const BALLAST = new THREE.Color('#8a8494');
/** Length of one panel of a track, and half the distance of its rails. */
const PANEL = 8;
export const GAUGE = 2.1;

/** One panel: a bed of gravel, sleepers and two rails. Its origin is on top of the rails, it lies along Z. */
function panel(assets: Assets): string {
  return forged(assets, 'st_track', (b) => {
    const bed = b.of('gravel');
    const h = PANEL / 2 + 0.02;
    const rows: readonly Point[][] = [[[-4.1, -0.95, h], [-3.3, -0.5, h], [3.3, -0.5, h], [4.1, -0.95, h]], [[-4.1, -0.95, -h], [-3.3, -0.5, -h], [3.3, -0.5, -h], [4.1, -0.95, -h]]];
    for (let i = 0; i < 3; i++) bed.quad([rows[0]![i]!, rows[0]![i + 1]!, rows[1]![i + 1]!, rows[1]![i]!], BALLAST, 1);
    for (let i = 0; i < 5; i++) {
      const z = -PANEL / 2 + (i + 0.5) * (PANEL / 5);
      b.of('wood').beam([-3, -0.42, z], [3, -0.42, z], 0.3, 0.62, SLEEPER[i % 3] as Tone, 0.05, i * 2.3);
    }
    rails(b.of('metal'), h);
  });
}

function rails(m: Mesher, h: number): void {
  for (const side of [-1, 1]) {
    const x = side * GAUGE;
    // Foot, web and the polished head.
    m.quad([[x - 0.26, -0.26, h], [x - 0.07, -0.2, h], [x - 0.07, -0.2, -h], [x - 0.26, -0.26, -h]], IRON[1] as Tone);
    m.quad([[x - 0.07, -0.2, h], [x - 0.12, -0.06, h], [x - 0.12, -0.06, -h], [x - 0.07, -0.2, -h]], IRON[0] as Tone);
    m.quad([[x - 0.12, -0.06, h], [x - 0.1, 0, h], [x - 0.1, 0, -h], [x - 0.12, -0.06, -h]], STEEL[1] as Tone);
    m.quad([[x - 0.1, 0, h], [x + 0.1, 0, h], [x + 0.1, 0, -h], [x - 0.1, 0, -h]], STEEL[0] as Tone, 1.25);
    m.quad([[x + 0.1, 0, h], [x + 0.12, -0.06, h], [x + 0.12, -0.06, -h], [x + 0.1, 0, -h]], STEEL[1] as Tone);
    m.quad([[x + 0.12, -0.06, h], [x + 0.07, -0.2, h], [x + 0.07, -0.2, -h], [x + 0.12, -0.06, -h]], IRON[0] as Tone);
    m.quad([[x + 0.07, -0.2, h], [x + 0.26, -0.26, h], [x + 0.26, -0.26, -h], [x + 0.07, -0.2, -h]], IRON[1] as Tone);
  }
}

/** A track that lies in the pavement, so that one can walk across it: only the heads of the rails look out of boards. */
function sunk(assets: Assets): string {
  return forged(assets, 'st_track_sunk', (b) => {
    const h = PANEL / 2 + 0.02;
    for (const [i, x] of [-3.0, -1.35, -0.45, 0.45, 1.35, 3.0].entries()) pillow(b.of('wood'), [x, -0.06, 0], [i % 5 === 0 ? 1.4 : 0.86, 0.2, PANEL - 0.04], 0.04, PLANK[i % 3] as Tone, { fine: 1 });
    for (const side of [-1, 1]) {
      const x = side * GAUGE;
      b.of('metal').quad([[x - 0.12, 0.07, h], [x + 0.12, 0.07, h], [x + 0.12, 0.07, -h], [x - 0.12, 0.07, -h]], STEEL[0] as Tone, 1.25);
      for (const e of [-1, 1]) b.of('metal').quad([[x + e * 0.12, e < 0 ? -0.1 : 0.07, h], [x + e * 0.12, e < 0 ? 0.07 : -0.1, h], [x + e * 0.12, e < 0 ? 0.07 : -0.1, -h], [x + e * 0.12, e < 0 ? -0.1 : 0.07, -h]], STEEL[1] as Tone);
      b.of('metal').quad([[x - 0.32, 0.01, h], [x + 0.32, 0.01, h], [x + 0.32, 0.01, -h], [x - 0.32, 0.01, -h]], IRON[1] as Tone, 0.6);
    }
  });
}

/** Lays panels along a line of world points. `s`: way position, for what is drawn when. */
export function track(site: Site, line: readonly { at: THREE.Vector3; s: number }[], inPavement = false): void {
  const model = inPavement ? sunk(site.assets) : panel(site.assets);
  let [from, rest] = [line[0]!, 0];
  const joints: { at: THREE.Vector3; s: number }[] = [{ at: from.at.clone(), s: from.s }];
  for (const next of line.slice(1)) {
    const long = from.at.distanceTo(next.at);
    for (let d = PANEL - rest; d <= long; d += PANEL) joints.push({ at: new THREE.Vector3().lerpVectors(from.at, next.at, d / long), s: from.s + ((next.s - from.s) * d) / long });
    rest = (rest + long) % PANEL;
    from = next;
  }
  for (let i = 0; i < joints.length - 1; i++) {
    const [a, b] = [joints[i]!, joints[i + 1]!];
    const turn = Math.atan2(a.at.x - b.at.x, a.at.z - b.at.z);
    const long = Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z);
    const mid = new THREE.Vector3().addVectors(a.at, b.at).multiplyScalar(0.5);
    site.world(model, (a.s + b.s) / 2, mid, turn, [1, 1, long / PANEL]);
  }
}

/** A track beside the way. `y`: height of the rails above the ground of the way. */
export function beside(site: Site, from: number, to: number, x: number, y = -1.6): void {
  const line: { at: THREE.Vector3; s: number }[] = [];
  for (let s = from; s <= to; s += 4) line.push({ at: spot(site.land, s, x, site.land.ground(clamp(s, 0, site.land.path.length)) + y), s });
  track(site, line);
}

/** A track straight across the way: in the pavement where she walks, on gravel farther out. */
export function crossing(site: Site, s: number, reach: number, y: number, paved: number): void {
  const at = (x: number, high: number): { at: THREE.Vector3; s: number } => ({ at: spot(site.land, s, x, high), s });
  track(site, [at(-reach, y), at(-paved, y)]);
  track(site, [at(paved, y), at(reach, y)]);
  track(site, [at(-paved, y), at(paved, y)], true);
}

const GREEN = new THREE.Color('#37ffb0');
const STOP = new THREE.Color('#ff3a30');

/** Mast with two lamps, as in the picture: one of them burns. The lamps look towards whoever comes. */
export function signalMast(assets: Assets, lit: 'green' | 'red'): string {
  return forged(assets, `st_signal_${lit}`, (b) => {
    const m = b.of('metal');
    m.lathe([0, 0, 0], [0, 1, 0], [[0, 0.75], [0.3, 0.75], [0.45, 0.5], [1.6, 0.42], [1.8, 0.3], [9.2, 0.2], [9.4, 0.32], [9.6, 0.1], [10.2, 0.02]], 14, IRON[1] as Tone);
    for (const y of [3.4, 6, 8.4]) m.lathe([0, y, 0], [0, 1, 0], [[0, 0.26], [0.08, 0.36], [0.16, 0.26]], 14, BRASS[2] as Tone);
    // A ladder at the back.
    for (const x of [-0.34, 0.34]) rod(m, [x, 0.2, -0.75], [x, 8.6, -0.5], 0.05, IRON[2] as Tone, 5);
    for (let y = 0.8; y < 8.4; y += 0.7) rod(m, [-0.34, y, -0.73 + y * 0.028], [0.34, y, -0.73 + y * 0.028], 0.045, IRON[2] as Tone, 5);
    m.beam([0, 8.1, 0], [1.6, 8.1, 0], 0.22, 0.22, IRON[1] as Tone);
    m.beam([0, 5.7, 0], [1.6, 5.7, 0], 0.22, 0.22, IRON[1] as Tone);
    pillow(m, [1.7, 6.9, 0.1], [1.15, 3.6, 0.55], 0.3, IRON[1] as Tone);
    for (const [y, color] of [[7.85, GREEN], [6.0, STOP]] as const) {
      const on = color === (lit === 'green' ? GREEN : STOP);
      m.lathe([1.7, y, 0.36], [0, 0, 1], [[0, 0.56], [0.55, 0.62], [0.58, 0.55], [0.1, 0.48]], 16, IRON[0] as Tone);
      b.of(on ? 'glow' : 'glass').lathe([1.7, y, 0.4], [0, 0, 1], [[0, 0.47], [0.1, 0.36], [0.15, 0.001]], 16, new THREE.Color().copy(color).multiplyScalar(on ? 1.15 : 0.16));
    }
  });
}

/** Puts a signal beside a track, with its light in the wet ground. `ground`: height at which its light is mirrored. */
export function signal(site: Site, s: number, x: number, lit: 'green' | 'red', y: number, scale = 1.25): void {
  const turn = -site.land.path.heading(s);
  site.put(signalMast(site.assets, lit), s, x, y, turn, scale);
  const at = spot(site.land, s, x + 1.7 * scale, y + (lit === 'green' ? 7.85 : 6) * scale);
  const color = lit === 'green' ? '#2fff9a' : '#ff3428';
  site.lamp(at, color, 13, 0.9, 0, 3.2);
  site.mirrors.add(at, y, color, 0.6, 1.4);
}

/** The end of a track: two buffers on a frame of old rails, with a red board. It looks towards +Z. */
export function buffers(assets: Assets): string {
  return forged(assets, 'st_buffers', (b) => {
    const m = b.of('metal');
    for (const x of [-GAUGE, GAUGE]) {
      m.beam([x, -0.4, -2.6], [x, 2.6, 0], 0.4, 0.4, IRON[0] as Tone);
      m.beam([x, -0.4, 0.2], [x, 2.8, 0], 0.4, 0.4, IRON[0] as Tone);
      m.lathe([x, 2.1, 0.2], [0, 0, 1], [[0, 0.42], [0.5, 0.42], [0.5, 0.24], [1, 0.24], [1, 0.78], [1.16, 0.74], [1.2, 0.001]], 16, NAVY[0] as Tone);
    }
    pillow(b.of('wood'), [0, 2.4, 0.1], [6.2, 1.3, 0.5], 0.1, RED, { fine: 1 });
    for (const x of [-1.6, 1.6]) pillow(b.of('wood'), [x, 2.4, 0.13], [1.2, 1.2, 0.5], 0.08, WHITE, { fine: 1 });
    b.of('glow').ball(0, 3.5, 0.1, 0.34, STOP, 12, 8);
    m.lathe([0, 3, 0.1], [0, 1, 0], [[0, 0.3], [0.2, 0.42], [0.24, 0.1]], 12, IRON[1] as Tone);
  });
}

/** A light that warns of a train: a mast with a white cross and two red lamps, which are lit by turns. */
export class Warning {
  readonly root = new THREE.Group();
  private readonly lamps: THREE.ShaderMaterial[];
  private readonly at: THREE.Vector3[] = [];

  constructor(site: Site, s: number, x: number, turn: number, id: string) {
    const { assets, land } = site;
    const y = site.country.height(s, x);
    site.put(
      forged(assets, 'st_warning', (b) => {
        const m = b.of('metal');
        m.lathe([0, 0, 0], [0, 1, 0], [[0, 0.5], [0.3, 0.46], [0.4, 0.2], [6.4, 0.17], [6.6, 0.3], [6.9, 0.001]], 12, WHITE);
        for (const y0 of [0.9, 2.3, 3.7]) m.lathe([0, y0, 0], [0, 1, 0], [[0, 0.21], [0.7, 0.21]], 12, RED);
        for (const roll of [-0.62, 0.62]) {
          pillow(b.of('wood'), [0, 5.7, 0.26], [4.1, 0.52, 0.12], 0.05, WHITE, { roll, fine: 1 });
          for (const e of [-1, 1]) pillow(b.of('wood'), [e * Math.cos(roll) * 1.74, 5.7 + e * Math.sin(roll) * 1.74, 0.28], [0.62, 0.54, 0.13], 0.05, RED, { roll, fine: 1 });
        }
        m.beam([-1.05, 4.1, 0.1], [1.05, 4.1, 0.1], 0.16, 0.16, IRON[1] as Tone);
        for (const e of [-1, 1]) m.lathe([e * 0.95, 4.1, 0.12], [0, 0, 1], [[0, 0.3], [0.1, 0.62], [0.42, 0.66], [0.45, 0.56], [0.2, 0.5]], 16, IRON[1] as Tone);
        b.of('gold').lathe([0, 6.9, 0], [0, 1, 0], [[0, 0.42], [0.06, 0.46], [0.3, 0.38], [0.44, 0.12], [0.5, 0.001]], 14, BRASS[1] as Tone);
      }),
      s,
      x,
      y,
      turn,
      1.15,
    );
    this.lamps = [-1, 1].map((side) => {
      const mat = surface('glow', `warn${id}${side}`);
      const g = new THREE.SphereGeometry(0.47, 14, 10);
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).map((_, i) => STOP.toArray()[i % 3] as number), 3));
      const lens = new THREE.Mesh(g, mat);
      lens.scale.set(1, 1, 0.45);
      lens.position.set(side * 0.95 * 1.15, 4.1 * 1.15, 0.45);
      this.root.add(lens);
      return mat;
    });
    spot(land, s, x, y, this.root.position);
    this.root.rotation.y = turn;
    this.root.updateMatrixWorld(true);
    for (const lens of this.root.children) this.at.push(lens.getWorldPosition(new THREE.Vector3()));
  }

  /** `on`: a train comes. Returns the lamp that is lit at the moment. */
  update(on: boolean, now: number): THREE.Vector3 | null {
    const which = Math.floor(now * 2.4) % 2;
    this.lamps.forEach((mat, i) => (mat.uniforms.uTint as THREE.IUniform<THREE.Color>).value.setScalar(on && i === which ? 1.4 : 0.07));
    return on ? (this.at[which] ?? null) : null;
  }
}

/** The gate of a tunnel or of a shed, for one track: stones around a dark hole. It looks towards +Z; its origin is on the rails. */
export function portal(assets: Assets, kind: 'stone' | 'brick'): string {
  return forged(assets, `st_portal_${kind}`, (b) => {
    const wall = kind === 'stone' ? tones('#a79d95', '#8f867f', '#bdb2a6') : tones('#a8604c', '#8f4c3c', '#c9a98a');
    const [half, spring] = [5.2, 6.2];
    const m = b.of(kind);
    const top = 15;
    const wide = 12.5;
    m.quad([[-wide, -3, 0], [-half, -3, 0], [-half, top, 0], [-wide, top, 0]], wall[0] as Tone);
    m.quad([[half, -3, 0], [wide, -3, 0], [wide, top, 0], [half, top, 0]], wall[0] as Tone);
    const n = 14;
    for (let i = 0; i < n; i++) {
      const [a, c] = [Math.PI * (1 - i / n), Math.PI * (1 - (i + 1) / n)];
      const [x0, x1] = [Math.cos(a) * half, Math.cos(c) * half];
      const [y0, y1] = [spring + Math.sin(a) * half, spring + Math.sin(c) * half];
      m.quad([[x0, y0, 0], [x1, y1, 0], [x1, top, 0], [x0, top, 0]], wall[0] as Tone, 1, [x0, -y0]);
      const mid = (a + c) / 2;
      pillow(b.of('stone'), [Math.cos(mid) * (half + 0.45), spring + Math.sin(mid) * (half + 0.45), 0.15], [1.3, 1.25, 0.7], 0.1, wall[2] as Tone, { roll: mid, fine: 1 });
    }
    for (const side of [-1, 1]) {
      for (let y = -1; y < spring; y += 1.3) pillow(b.of('stone'), [side * (half + 0.45), y + 0.6, 0.15], [1.3, 1.22, 0.7], 0.1, wall[2] as Tone, { fine: 1 });
      pillow(b.of('stone'), [side * (wide - 0.8), top / 2 - 1, 0.3], [2, top + 3, 1], 0.12, wall[1] as Tone, { fine: 1 });
    }
    pillow(b.of('stone'), [0, top + 0.4, 0.4], [wide * 2 + 1, 1.1, 1.8], 0.16, wall[2] as Tone, { fine: 1 });
    // The dark inside.
    const black = new THREE.Color('#05060c');
    b.of('claw').quad([[-half, -1.2, -0.4], [half, -1.2, -0.4], [half, spring + half, -0.4], [-half, spring + half, -0.4]], black, 0.3);
  });
}

/** Turn of something that stands beside the way at `s` and looks at it. */
export const facing = across;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
