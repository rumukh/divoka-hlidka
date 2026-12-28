import * as THREE from 'three';

import type { Flight } from '../../game/flight';
import { SHEARS } from '../../game/levels/paper';
import type { Entity } from '../../game/types';
import { Mesher, type Point, tones } from '../mesher';
import type { SceneryContext } from '../scenery';
import { surface } from '../surface';
import { DEEP } from './paper-things';

/**
 * Steel among all the paper: scissors as wide as the way, and craft knives that come down. The blades of the
 * scissors are cut into slices, one for each of the posts that hit, and all of them turn around the same screw.
 */

const TAU = Math.PI * 2;
const [STEEL, EDGE, GROOVE, RED, BRASS] = tones('#aab4cc', '#f2f6ff', '#5c6684', '#e8323c', '#ffce62') as [THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color];
const [YELLOW, BLACK] = tones('#ffb81c', '#2a2638') as [THREE.Color, THREE.Color];

/** Height of a blade, and half of its thickness. */
const TALL = 8.7;
const THICK = 0.36;
/** Half the length of a slice: a little more than half the distance of two posts, because they lie at a slant. */
const HALF = 1.42;

type Made = readonly (readonly [Mesher, string])[];
const made = new Map<string, readonly { geometry: THREE.BufferGeometry; name: string }[]>();
/** Models of steel, plastic and brass, made once. */
function build(key: string, make: () => Made): THREE.Group {
  let parts = made.get(key);
  if (!parts) made.set(key, (parts = make().map(([mesher, name]) => ({ geometry: mesher.geometry(), name }))));
  const group = new THREE.Group();
  for (const { geometry, name } of parts) group.add(new THREE.Mesh(geometry, surface(name, 'shears')));
  return group;
}

/** A plate between two outlines [x, low, high], its cutting edge at the upper side ground to a bevel. */
function plate(steel: Mesher, rows: readonly (readonly [x: number, low: number, high: number])[]): void {
  for (let i = 0; i < rows.length - 1; i++) {
    const [a, l0, h0] = rows[i] as (typeof rows)[number];
    const [b, l1, h1] = rows[i + 1] as (typeof rows)[number];
    const [g0, g1] = [Math.max(l0, h0 - 1.25), Math.max(l1, h1 - 1.25)];
    const at = (x: number, y: number, z: number): Point => [x, y, z];
    // Face, ground edge, back, and the narrow sides above and below.
    steel.quad([at(a, l0, THICK), at(b, l1, THICK), at(b, g1, THICK), at(a, g0, THICK)], STEEL, [0.78, 0.78, 1, 1]);
    steel.quad([at(a, g0, THICK), at(b, g1, THICK), at(b, h1, 0.04), at(a, h0, 0.04)], EDGE, [0.95, 0.95, 1.25, 1.25]);
    steel.quad([at(b, l1, -THICK), at(a, l0, -THICK), at(a, h0, -THICK), at(b, h1, -THICK)], STEEL, 0.7);
    steel.quad([at(a, l0, -THICK), at(b, l1, -THICK), at(b, l1, THICK), at(a, l0, THICK)], STEEL, 0.6);
    steel.quad([at(a, h0, 0.04), at(b, h1, 0.04), at(b, h1, -THICK), at(a, h0, -THICK)], EDGE, 1.1);
  }
}

/** A slice of a blade. */
const slice = (): THREE.Group =>
  build('slice', () => {
    const steel = new Mesher();
    plate(steel, [[-HALF, -TALL, 0], [HALF, -TALL, 0]]);
    // A groove runs along the blade.
    steel.quad([[-HALF, -5.5, THICK + 0.02], [HALF, -5.5, THICK + 0.02], [HALF, -5.2, THICK + 0.02], [-HALF, -5.2, THICK + 0.02]], GROOVE, 0.9);
    steel.quad([[-HALF, -5.2, THICK + 0.02], [HALF, -5.2, THICK + 0.02], [HALF, -5.08, THICK + 0.02], [-HALF, -5.08, THICK + 0.02]], EDGE, 1.1);
    return [[steel, 'metal']];
  });

/** What is outside of the way: the root and the point of a blade, the screw, and the red handle on the other side of it. */
const root = (): THREE.Group =>
  build('root', () => {
    const steel = new Mesher();
    // The blade runs to the right, as in the slices; the handle lies on the left.
    plate(steel, [[-2.6, -5.6, 1.2], [-1, -7.6, 1.2], [1.5, -TALL, 0.6], [3.4, -TALL, 0], [4.9, -TALL, 0]]);
    // And its point, on the far side of the way.
    const end = SHEARS.screw + SHEARS.xs[7] + HALF - 0.1;
    plate(steel, [[end, -TALL, 0], [end + 2.4, -TALL * 0.93, 0], [end + 5, -TALL * 0.75, 0], [end + 7.4, -TALL * 0.48, 0], [end + 9, -TALL * 0.22, 0], [end + 9.8, -0.25, -0.1]]);
    return [[steel, 'metal']];
  });
const handle = (): THREE.Group =>
  build('handle', () => {
    const [steel, red] = [new Mesher(), new Mesher()];
    steel.beam([-2, -2.2, 0], [-6.4, 0.9, 0], 3.4, 0.7, STEEL, 0.12);
    red.tube([[-4.6, -0.2, 0], [-6.6, 1.3, 0], [-8.2, 2.3, 0]], (t) => 1.35 + 0.1 * t, 9, RED);
    const ring = Array.from({ length: 22 }, (_, i): Point => { const a = (i / 22) * TAU; return [-13 + Math.cos(a) * 4.9, 3.9 + Math.sin(a) * 3.5, 0]; });
    red.tube(ring, 0.95, 9, RED, { closed: true });
    return [[steel, 'metal'], [red, 'skin']];
  });

const screw = (): THREE.Group =>
  build('screw', () => {
    const brass = new Mesher();
    brass.lathe([0, -1.6, 0.2], [0, 0, 1], [[0, 1.5], [0.7, 1.5], [0.95, 1.3], [1.05, 0.001]], 20, BRASS);
    const slot = new Mesher();
    slot.beam([-1.05, -1.2, 1.24], [1.05, -2, 1.24], 0.26, 0.05, BLACK, 0.01);
    return [[brass, 'gold'], [slot, 'cloth']];
  });

/** A craft knife that has come down: its blade sticks in the page. `top`: the end of its handle, `r`: half of its width. */
export function knife(top: number, r: number): THREE.Object3D {
  return build(`knife ${top} ${r}`, () => {
    const [steel, shell, dark] = [new Mesher(), new Mesher(), new Mesher()];
    const low = -8.4;
    // The blade with its breaking lines.
    const w = r * 0.86;
    plate(steel, [[-w, low - 0.4, low + 2], [w, low - 0.4, low + 2]]);
    steel.quad([[-w, -DEEP + 2.4, 0.3], [w, -DEEP - 0.4, 0.3], [w, low, 0.3], [-w, low, 0.3]], STEEL, [1.1, 0.9, 0.9, 1.1]);
    steel.quad([[w, -DEEP - 0.4, 0.2], [-w, -DEEP + 2.4, 0.2], [-w, low, 0.2], [w, low, 0.2]], STEEL, 0.7);
    for (let i = 0; i < 4; i++) dark.beam([-w, low - 0.6 - i * 1.6, 0.32], [w, low - 1.8 - i * 1.6, 0.32], 0.1, 0.04, GROOVE, 0.01);
    // The handle, two halves of plastic with a slot, the slider in it.
    shell.beam([0, low - 0.6, 0], [0, top - 0.5, 0], r * 2, 1.5, YELLOW, 0.32);
    shell.beam([0, top - 0.7, 0], [0, top, 0], r * 1.6, 1.2, YELLOW, 0.3);
    dark.beam([0, low + 1, 0.74], [0, top - 1.6, 0.74], 0.62, 0.1, BLACK, 0.02);
    dark.beam([0, low + 2.4, 0.85], [0, low + 5.2, 0.85], 1.2, 0.5, BLACK, 0.12);
    for (let i = 0; i < 5; i++) shell.beam([-0.5, low + 2.8 + i * 0.5, 1.12], [0.5, low + 2.8 + i * 0.5, 1.12], 0.12, 0.08, YELLOW, 0.02);
    return [[steel, 'metal'], [shell, 'skin'], [dark, 'cloth']];
  });
}

interface Slice {
  e: Entity;
  tilt: THREE.Group;
  /** Which way it turns when the scissors open. */
  way: number;
}
interface Pair {
  s: number;
  side: 1 | -1;
  period: number;
  phase: number;
  group: THREE.Group;
  /** Roots and handles of the lower and of the upper blade. */
  roots: readonly [THREE.Group, THREE.Group];
  arms: readonly [THREE.Group, THREE.Group];
  /** Part of its period that has passed. */
  at: number;
}

export class Shears {
  readonly group = new THREE.Group();
  private readonly slices = new Map<number, Slice>();
  private readonly pairs: Pair[] = [];

  /** `snip` is told where scissors have just closed. */
  constructor(
    c: SceneryContext,
    private readonly snip: (s: number) => void,
  ) {
    const { level, path } = c;
    level.sections.forEach((section, i) => {
      for (const spawn of section.spawn ?? []) {
        // One of the posts of each pair is enough to know it.
        if (spawn.kind !== 'post' || spawn.look !== 'scissors' || spawn.top === undefined || !spawn.move || spawn.x !== SHEARS.xs.at(-1)) continue;
        const s = (path.starts[i] as number) + spawn.at;
        const side = spawn.top > -SHEARS.slope * SHEARS.screw ? 1 : -1;
        const group = new THREE.Group();
        const f = path.frame(s);
        group.position.set(f.px, f.py, f.pz);
        group.rotation.y = -path.heading(s);
        group.visible = false;
        const [roots, arms] = [[root(), root()], [handle(), handle()]] as const;
        // The lower blade in front of the upper one, both in the same places as the slices.
        for (const [low, high] of [roots, arms]) {
          low.scale.set(-side, 1, 1);
          high.scale.set(-side, -1, 1);
          low.position.set(side * SHEARS.screw, 0, THICK + 0.05);
          high.position.set(side * SHEARS.screw, 0, -THICK - 0.05);
          group.add(low, high);
        }
        const pin = screw();
        pin.position.set(side * SHEARS.screw, 1.6, THICK);
        group.add(pin);
        this.group.add(group);
        this.pairs.push({ s, side, period: spawn.move.period, phase: spawn.move.phase ?? 0, group, roots, arms, at: 0 });
      }
    });
  }

  /** The part of a blade that belongs to one of the posts. */
  model(e: Entity): THREE.Object3D {
    const lower = e.high < 50;
    const d = Math.abs(lower ? e.high : e.low) / SHEARS.slope;
    const side = Math.abs(Math.abs(e.baseX - SHEARS.screw) - d) < 0.1 ? 1 : -1;
    const piece = slice();
    piece.scale.set(-side, lower ? 1 : -1, 1);
    const tilt = new THREE.Group().add(piece);
    tilt.position.set(0, (lower ? -d : d) * SHEARS.slope, lower ? THICK + 0.05 : -THICK - 0.05);
    this.slices.set(e.id, { e, tilt, way: lower ? side : -side });
    return new THREE.Group().add(tilt);
  }

  /** How steep a blade stands at a moment: units upwards for each unit across. */
  private static steep(time: number, period: number, phase: number): number {
    return SHEARS.slope + SHEARS.open * Math.sin((time / period + phase) * TAU);
  }

  /**
   * Slants a piece of a blade. What hits are upright posts, so its sides have to stay upright; turned as a whole, its
   * lower end would swing away from them.
   */
  private static slant(node: THREE.Group, k: number): void {
    node.matrixAutoUpdate = false;
    node.matrix.makeShear(k, 0, 0, 0, 0, 0).setPosition(node.position).scale(node.scale);
    node.matrixWorldNeedsUpdate = true;
  }

  update(flight: Flight): void {
    const { now, s } = flight;
    for (const { e, tilt, way } of this.slices.values()) if (e.move) Shears.slant(tilt, way * Shears.steep(now, e.move.period, e.move.phase ?? 0));
    for (const pair of this.pairs) {
      const ahead = pair.s - s;
      pair.group.visible = ahead > -24 && ahead < 170;
      if (!pair.group.visible) continue;
      const steep = Shears.steep(now, pair.period, pair.phase);
      for (const [i, way] of [pair.side, -pair.side].entries()) {
        Shears.slant(pair.roots[i] as THREE.Group, way * steep);
        (pair.arms[i] as THREE.Group).rotation.z = way * Math.atan(steep);
      }
      const at = (((now / pair.period + pair.phase) % 1) + 1) % 1;
      if (pair.at < 0.74 && at >= 0.74 && ahead > -4 && ahead < 120) this.snip(pair.s);
      pair.at = at;
    }
  }
}
