import * as THREE from 'three';

import { type Land, type Solid, topAt } from '../../../round/land';
import type { Tone } from '../../mesher';
import type { MoonShadow } from '../../surface';
import { surface } from '../../surface';
import { Bench, BRASS, IRON, NAVY, rod } from './station-kit';

/** Luggage belts: they follow the way, and their arrows run along with whatever lies on them. The slide for parcels is one of them, too. */

const REST = { s: 0, x: 0, y: 0 };
/** Distance between two bars on the rubber, and every so many comes an arrow. */
const BAR = 1.5;
const ARROW = 4;
const VIEW = 130;

interface Belt {
  solid: Solid;
  root: THREE.Group;
  bars: THREE.InstancedMesh;
  arrows: THREE.InstancedMesh;
}

export class Belts {
  readonly group = new THREE.Group();
  private readonly belts: Belt[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly e = new THREE.Euler();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);

  constructor(
    private readonly land: Land,
    shadow: MoonShadow | null,
  ) {
    for (const solid of land.solids) {
      if (!solid.belt || !['belt', 'chute'].includes(solid.look)) continue;
      const root = solid.look === 'chute' ? this.slide(solid) : this.frame(solid);
      shadow?.add(root);
      const wide = solid.halfX * 2 - 0.5;
      const long = solid.halfS * 2;
      const bar = new THREE.BoxGeometry(wide, 0.09, 0.22);
      paint(bar, '#454a5e');
      const bars = new THREE.InstancedMesh(bar, surface('claw'), Math.ceil(long / BAR) + 1);
      const arrow = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0.75), new THREE.Vector2(0.95, -0.15), new THREE.Vector2(0.95, -0.6), new THREE.Vector2(0, 0.2), new THREE.Vector2(-0.95, -0.6), new THREE.Vector2(-0.95, -0.15)])).rotateX(-Math.PI / 2);
      paint(arrow, '#f2b42c');
      const arrows = new THREE.InstancedMesh(arrow, surface('cloth', 'arrow'), Math.ceil(long / (BAR * ARROW)) + 1);
      for (const mesh of [bars, arrows]) {
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        root.add(mesh);
      }
      if (solid.look === 'chute') bars.visible = false;
      this.group.add(root);
      this.belts.push({ solid, root, bars, arrows });
    }
  }

  private point(s: number, x: number, y: number): THREE.Vector3 {
    const v = new THREE.Vector3();
    this.land.path.point(s, x, 0, v);
    v.y = y;
    return v;
  }

  /** Rows of points along the belt, for its surface and its sides. */
  private along(solid: Solid, step = 2): number[] {
    const count = Math.max(2, Math.ceil((solid.halfS * 2) / step));
    return Array.from({ length: count + 1 }, (_, i) => solid.s - solid.halfS + (i * solid.halfS * 2) / count);
  }

  /** A strip between two lines beside each other. */
  private strip(b: Bench, stuff: string, rows: readonly number[], a: (s: number) => THREE.Vector3, c: (s: number) => THREE.Vector3, tone: Tone, light = 1): void {
    const m = b.of(stuff);
    for (let i = 0; i < rows.length - 1; i++) {
      const [s0, s1] = [rows[i] as number, rows[i + 1] as number];
      const [p, q, r, t] = [a(s0), c(s0), c(s1), a(s1)];
      m.quad([[p.x, p.y, p.z], [q.x, q.y, q.z], [r.x, r.y, r.z], [t.x, t.y, t.z]], tone, light);
    }
  }

  private frame(solid: Solid): THREE.Group {
    const b = new Bench();
    const rows = this.along(solid);
    const top = (s: number): number => topAt(solid, s, solid.x, REST);
    const half = solid.halfX;
    const at = (x: number, y: number) => (s: number): THREE.Vector3 => this.point(s, solid.x + x, top(s) + y);
    this.strip(b, 'claw', rows, at(-half + 0.2, -0.02), at(half - 0.2, -0.02), new THREE.Color('#2f3342'));
    for (const side of [-1, 1]) {
      const [inner, outer] = [side * (half - 0.22), side * (half + 0.14)];
      const [l, r] = side < 0 ? [outer, inner] : [inner, outer];
      this.strip(b, 'metal', rows, at(l, 0.07), at(r, 0.07), NAVY[2] as Tone, 1.1);
      const wall = [at(outer, 0.07), at(outer, -0.75)] as const;
      this.strip(b, 'metal', rows, side < 0 ? wall[0] : wall[1], side < 0 ? wall[1] : wall[0], NAVY[0] as Tone, 0.95);
      this.strip(b, 'gold', rows, side < 0 ? at(outer - 0.02, -0.08) : at(outer + 0.02, -0.2), side < 0 ? at(outer - 0.02, -0.2) : at(outer + 0.02, -0.08), BRASS[0] as Tone);
      const lip = [at(inner, 0.07), at(inner, -0.04)] as const;
      this.strip(b, 'metal', rows, side < 0 ? lip[1] : lip[0], side < 0 ? lip[0] : lip[1], IRON[0] as Tone);
    }
    // Rollers at both ends, and legs with crossed bars.
    for (const s of [rows[0] as number, rows[rows.length - 1] as number]) {
      const [p, q] = [at(-half - 0.1, -0.36)(s), at(half + 0.1, -0.36)(s)];
      rod(b.of('gold'), [p.x, p.y, p.z], [q.x, q.y, q.z], 0.38, BRASS[2] as Tone, 14);
    }
    const every = 5.4;
    const count = Math.max(1, Math.round((solid.halfS * 2) / every));
    for (let i = 0; i <= count; i++) {
      const s = solid.s - solid.halfS + 0.6 + (i * (solid.halfS * 2 - 1.2)) / count;
      const foot = this.land.ground(s);
      const high = top(s) - 0.5 - foot;
      if (high < 0.5) continue;
      const legs = [-1, 1].map((side) => [this.point(s, solid.x + side * (half - 0.1), top(s) - 0.5), this.point(s, solid.x + side * (half + 0.1 + high * 0.03), foot)] as const);
      for (const [up, down] of legs) {
        b.of('metal').beam([down.x, down.y, down.z], [up.x, up.y, up.z], 0.32, 0.32, NAVY[1] as Tone, 0.05);
        b.of('metal').lathe([down.x, foot, down.z], [0, 1, 0], [[0, 0.42], [0.14, 0.4], [0.2, 0.2]], 10, IRON[1] as Tone);
      }
      const [l, r] = legs as [readonly [THREE.Vector3, THREE.Vector3], readonly [THREE.Vector3, THREE.Vector3]];
      for (let y = 0; y < high - 1.4; y += 4) {
        const [t0, t1] = [y / high, Math.min(1, (y + 3.6) / high)];
        const mix = (pair: readonly [THREE.Vector3, THREE.Vector3], t: number): [number, number, number] => new THREE.Vector3().lerpVectors(pair[1], pair[0], t).toArray() as [number, number, number];
        rod(b.of('metal'), mix(l, t0), mix(r, t1), 0.07, IRON[2] as Tone, 6);
        rod(b.of('metal'), mix(r, t0), mix(l, t1), 0.07, IRON[2] as Tone, 6);
      }
    }
    const root = b.root();
    root.name = 'belt';
    return root;
  }

  /** The parcel slide: polished steel between two brass rails. */
  private slide(solid: Solid): THREE.Group {
    const b = new Bench();
    const rows = this.along(solid, 1.4);
    const top = (s: number): number => topAt(solid, s, solid.x, REST);
    const half = solid.halfX;
    const at = (x: number, y: number) => (s: number): THREE.Vector3 => this.point(s, solid.x + x, top(s) + y);
    this.strip(b, 'metal', rows, at(-half + 0.5, 0), at(half - 0.5, 0), new THREE.Color('#b9c4dc'));
    for (const side of [-1, 1]) {
      const [low, high] = [at(side * (half - 0.5), 0), at(side * (half + 0.25), 0.75)];
      this.strip(b, 'metal', rows, side < 0 ? high : low, side < 0 ? low : high, new THREE.Color('#9aa8c8'));
      const [up, under] = [at(side * (half + 0.27), 0.75), at(side * (half + 0.1), -0.6)];
      this.strip(b, 'metal', rows, side < 0 ? under : up, side < 0 ? up : under, NAVY[0] as Tone);
      b.of('gold').tube(rows.map((s) => at(side * (half + 0.26), 0.8)(s).toArray() as [number, number, number]), 0.13, 8, BRASS[0] as Tone);
    }
    for (let i = 1; i < rows.length - 1; i += 4) {
      const s = rows[i] as number;
      for (const side of [-1, 1]) {
        const [up, down] = [at(side * half, -0.4)(s), this.point(s, solid.x + side * (half + 0.4), this.land.ground(s))];
        if (up.y - down.y > 0.4) b.of('metal').beam([down.x, down.y, down.z], [up.x, up.y, up.z], 0.3, 0.3, NAVY[1] as Tone, 0.05);
      }
    }
    const root = b.root();
    root.name = 'chute';
    return root;
  }

  update(s: number, now: number): void {
    const { m, e, q, p, one, land } = this;
    for (const { solid, root, bars, arrows } of this.belts) {
      root.visible = solid.s + solid.halfS > s - 30 && solid.s - solid.halfS < s + VIEW;
      if (!root.visible) continue;
      const pull = solid.belt?.s ?? 0;
      const long = solid.halfS * 2;
      const start = solid.s - solid.halfS;
      const tilt = Math.atan(solid.riseS);
      const lay = (mesh: THREE.InstancedMesh, step: number, high: number, turn: number): void => {
        const shift = ((((now * pull) % step) + step) % step) / step;
        let n = 0;
        for (let i = 0; i < mesh.instanceMatrix.count; i++) {
          const at = (i + shift) * step;
          if (at > long - 0.2) continue;
          const where = start + at;
          land.path.point(where, solid.x, 0, p);
          p.y = topAt(solid, where, solid.x, REST) + high;
          mesh.setMatrixAt(n++, m.compose(p, q.setFromEuler(e.set(turn > 0 ? -tilt : tilt, -land.path.heading(where) + turn, 0, 'YXZ')), one));
        }
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
      };
      if (bars.visible) lay(bars, BAR, 0, 0);
      lay(arrows, BAR * ARROW, bars.visible ? 0.055 : 0.02, pull < 0 ? Math.PI : 0);
    }
  }

  dispose(): void {
    this.group.traverse((node) => {
      if (node instanceof THREE.InstancedMesh) node.dispose();
      if (node instanceof THREE.Mesh) (node.geometry as THREE.BufferGeometry).dispose();
    });
  }
}

/** One colour for all of a shape. */
function paint(g: THREE.BufferGeometry, color: string): void {
  const c = new THREE.Color(color);
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: g.getAttribute('position').count }, () => c.toArray()).flat()), 3));
}
