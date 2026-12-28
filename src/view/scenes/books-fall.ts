import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import { materialName, surface } from '../surface';
import { bookSurface } from './books-backs';
import { CELL, column, cornice, gallery, panel, rowsOf, shelf, WALNUT } from './books-kit';
import { carpet } from './books-print';
import { inward, rack, type Site, type Span, tallWindow } from './books-rooms';
import { type Face, faces } from './room';
import { block, forge } from './town-kit';

/**
 * The hall of the avalanche: bookcases as high as houses stand on both sides of the way, and one falls against the
 * next. The wave runs along with the hero, always a little ahead, so that every fall is seen from its beginning to
 * the crash. Only what the script puts into the way can hit; these giants fall beside it.
 */

const TAU = Math.PI * 2;
export const FALL = { half: 92, floor: -34, spring: 44, top: 74 };
/** Shelves above each other and compartments side by side. */
const SHELVES = 7;
const WIDE = 2 * CELL.wide + 3;
const HIGH = SHELVES * CELL.tall + 4;
/** Distance between two giants, and how far ahead of the hero they begin to fall. */
const GAP = 38;
const LEAD = 78;
/** The angle at which one lies on the next. */
const REST = 1.13;

const matrix = new THREE.Matrix4();
const turn = new THREE.Matrix4();
const point = new THREE.Vector3();

// ------------------------------------------------------------------------------ the giants

/** Melts models into one geometry for each material. Every row of books gets numbers of its own, so that all differ. */
function fuse(assets: Assets, list: readonly { model: string; at: THREE.Matrix4; row?: number }[]): Map<string, THREE.BufferGeometry> {
  const sheets = new Map<string, { position: number[]; normal: number[]; uv: number[]; color: number[]; index: number[] }>();
  const normal = new THREE.Matrix3();
  for (const { model, at, row } of list) {
    for (const part of assets.parts(model)) {
      const name = materialName(part.material);
      let sheet = sheets.get(name);
      if (!sheet) sheets.set(name, (sheet = { position: [], normal: [], uv: [], color: [], index: [] }));
      matrix.multiplyMatrices(at, part.matrix);
      normal.getNormalMatrix(matrix);
      const g = part.geometry;
      const [p, n, uv, c] = ['position', 'normal', 'uv', 'color'].map((k) => g.getAttribute(k) as THREE.BufferAttribute) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
      const first = sheet.position.length / 3;
      for (let i = 0; i < p.count; i++) {
        point.fromBufferAttribute(p, i).applyMatrix4(matrix);
        sheet.position.push(point.x, point.y, point.z);
        point.fromBufferAttribute(n, i).applyMatrix3(normal).normalize();
        sheet.normal.push(point.x, point.y, point.z);
        sheet.uv.push(uv.getX(i), uv.getY(i));
        sheet.color.push(c.getX(i), c.getY(i) + (row ?? 0), c.getZ(i));
      }
      const index = g.index as THREE.BufferAttribute;
      for (let i = 0; i < index.count; i++) sheet.index.push(index.getX(i) + first);
    }
  }
  const out = new Map<string, THREE.BufferGeometry>();
  for (const [name, { position, normal: n, uv, color, index }] of sheets) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setIndex(index);
    g.computeBoundingSphere();
    out.set(name, g);
  }
  return out;
}

const back = (assets: Assets): string =>
  forge(assets, 'giant_back', (bench) => {
    const wood = bench('wood');
    block(wood, 0, 0, -0.3, WIDE, HIGH - 4, 0.6, WALNUT[2] as THREE.Color, 0);
    for (let y = 6; y < HIGH - 8; y += 18) block(wood, 0, y, -0.8, WIDE - 2, 1.6, 0.8, WALNUT[0] as THREE.Color, 0.1);
  });

/** A bookcase that can fall. Its origin is the lower edge at its back, on which it turns; its books look to +Z. */
function giant(assets: Assets, seed: number, fine: boolean): Map<string, THREE.BufferGeometry> {
  const rng = new Random(`giant${seed}`);
  const list: { model: string; at: THREE.Matrix4; row?: number }[] = [];
  const deep = CELL.deep + 0.6;
  const rows = rowsOf(assets, 'mixed');
  const frame = shelf(assets);
  const post = column(assets);
  const add = (model: string, x: number, y: number, z: number, about = 0, row?: number): void => {
    list.push({ model, at: new THREE.Matrix4().makeRotationY(about).setPosition(x, y, z), ...(row === undefined ? {} : { row }) });
  };
  for (let j = 0; j < SHELVES; j++) {
    const y = 1 + j * CELL.tall;
    for (const i of [0, 1]) {
      const x = (i - 0.5) * CELL.wide;
      const row = rows[rng.int(0, rows.length - 1)] as (typeof rows)[number];
      add(fine ? row.near : row.far, x, y, deep, 0, 1 + j * 2 + i);
      add(fine ? frame.near : frame.far, x, y, deep);
    }
    for (const side of [-1, 1]) {
      if (fine) add(panel(assets), side * (WIDE / 2 - 0.4), y, deep / 2, (side * Math.PI) / 2);
      add(fine ? post.near : post.far, side * (WIDE / 2 - 0.6), y, deep + 0.3);
    }
  }
  add(back(assets), 0, 0, 0.2);
  add(cornice(assets, 2), 0, 1 + SHELVES * CELL.tall, deep);
  return fuse(assets, list);
}

interface Case {
  s: number;
  /** Which model. */
  kind: number;
  place: THREE.Matrix4;
  side: number;
  /** Seconds since it began to fall, or -1. */
  since: number;
  /** It has struck. */
  down: boolean;
  x: number;
  /** Those of the outer rows are light models and fall without books. */
  outer: boolean;
}

// ---------------------------------------------------------------------- books and dust

/** Loose books that fly out of the shelves, tumble and drop. They never come near the way. */
class Loose {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly items: { p: THREE.Vector3; v: THREE.Vector3; spin: THREE.Vector3; turn: THREE.Euler; size: number; life: number; s: number; side: number }[] = [];
  private next = 0;
  private readonly helper = new THREE.Object3D();

  constructor(assets: Assets, private readonly most: number, private readonly floor: number) {
    const model = forge(assets, 'loose_book', (bench) => {
      const white = new THREE.Color('#ffffff');
      const skin = bench('skin');
      for (const z of [-1, 1]) block(skin, 0, -4, z * 0.95, 5.6, 8, 0.24, white, 0);
      block(skin, -2.75, -4, 0, 0.3, 8, 2, white, 0);
      block(bench('cloth'), 0.1, -3.7, 0, 5.2, 7.4, 1.7, new THREE.Color('#ead7ac'), 0);
    });
    const rng = new Random('loose');
    const tones = ['#a83240', '#2f5f96', '#3f7a52', '#b8803a', '#6a4488', '#2f7a80', '#c8b48c'].map((c) => new THREE.Color(c));
    for (const part of assets.parts(model)) {
      const kind = materialName(part.material);
      const mesh = new THREE.InstancedMesh(part.geometry, surface(kind), most);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (kind === 'skin') for (let i = 0; i < most; i++) mesh.setColorAt(i, rng.pick(tones));
      mesh.count = 0;
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
  }

  /** Throws a book from a place in the world; `side` = on which side of the way it stays. */
  throw(p: THREE.Vector3, v: THREE.Vector3, s: number, side: number): void {
    const spin = (): number => (Math.random() - 0.5) * 7;
    this.items[this.next] = { p: p.clone(), v: v.clone(), spin: new THREE.Vector3(spin(), spin(), spin()), turn: new THREE.Euler(spin(), spin(), spin()), size: 0.75 + Math.random() * 0.5, life: 4.5, s, side };
    this.next = (this.next + 1) % this.most;
  }

  update(dt: number, site: Site): void {
    let n = 0;
    for (const item of this.items) {
      if (item.life <= 0) continue;
      item.life -= dt;
      item.v.y -= 34 * dt;
      item.p.addScaledVector(item.v, dt);
      if (item.p.y < this.floor + 1.6) {
        item.p.y = this.floor + 1.6;
        item.v.set(item.v.x * 0.5, Math.abs(item.v.y) * 0.22, item.v.z * 0.5);
        item.spin.multiplyScalar(0.5);
      }
      // The way itself stays free: what would come near it is turned away.
      const f = site.path.frame(item.s);
      const x = (item.p.x - f.px) * f.rx + (item.p.z - f.pz) * f.rz;
      if (x * item.side < 15) {
        item.p.x += f.rx * item.side * (15 - x * item.side);
        item.p.z += f.rz * item.side * (15 - x * item.side);
      }
      item.turn.x += item.spin.x * dt;
      item.turn.y += item.spin.y * dt;
      item.turn.z += item.spin.z * dt;
      const { helper } = this;
      helper.position.copy(item.p);
      helper.rotation.copy(item.turn);
      helper.scale.setScalar(item.size * Math.min(1, item.life * 1.5));
      helper.updateMatrix();
      for (const mesh of this.meshes) mesh.setMatrixAt(n, helper.matrix);
      n++;
    }
    for (const mesh of this.meshes) {
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mesh of this.meshes) mesh.dispose();
  }
}

/** Clouds of dust that well up where something heavy has struck. They live in the vertex shader. */
export class Dust {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly from: THREE.InstancedBufferAttribute;
  private readonly fly: THREE.InstancedBufferAttribute;
  private next = 0;
  private until = 0;

  constructor(private readonly most: number, color: string) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const attribute = (): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.from = attribute();
    this.fly = attribute();
    for (let i = 0; i < most; i++) this.from.setW(i, -100);
    g.setAttribute('aFrom', this.from);
    g.setAttribute('aFly', this.fly);
    g.instanceCount = most;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...shared(), uColor: { value: new THREE.Color(color) } },
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          attribute vec4 aFrom, aFly; varying vec2 vP; varying vec3 vW; varying float vT, vS; uniform float uTime;
          void main() {
            float age = uTime - aFrom.w, t = age / 3.4;
            vP = position.xy; vT = t; vS = fract(aFrom.w * 7.13 + aFly.w);
            if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            vec3 c = aFrom.xyz + aFly.xyz * (1.0 - exp(-1.5 * age)) / 1.5;
            float size = aFly.w * (0.35 + 1.05 * (1.0 - exp(-2.2 * age)));
            vec4 m = viewMatrix * vec4(c, 1.0);
            m.xy += position.xy * size;
            vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
            vW = c + (right * position.x + up * position.y) * size;
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying vec3 vW; varying float vT, vS; uniform vec3 uColor;
          ${GLSL_SHARED}
          ${GLSL_ATMOSPHERE}
          void main() {
            float r = length(vP);
            float n = texture2D(uNoise, vP * 0.23 + vS * 5.0 + vT * 0.12).r * 0.6 + texture2D(uNoise, vP * 0.6 - vS * 3.0 - vT * 0.2).g * 0.4;
            float a = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.9) * smoothstep(0.0, 0.05, vT) * pow(1.0 - vT, 1.4);
            if (a < 0.01) discard;
            vec3 ray = vW - cameraPosition; float d = length(ray); ray /= d;
            vec3 c = uColor * (ambientLight(vec3(0.0, 0.6 + 0.4 * vP.y, 0.0)) * 1.5 + uMoonColor * (0.4 + 0.35 * vP.y) + lampLight(vW, -ray) * 0.5 + 0.08) * (0.7 + 0.6 * n);
            c = mix(c, hazeColor(ray), hazeAmount(cameraPosition, ray, d) * 0.7);
            gl_FragColor = vec4(c, a * 0.62 * smoothstep(3.0, 14.0, d));
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 32;
    this.mesh.userData.own = true;
  }

  /** `wide`: how far apart the clouds rise, `axis`: along which line. */
  puff(at: THREE.Vector3, axis: THREE.Vector3, wide: number, count: number, size: number, up: number, now: number): void {
    for (let i = 0; i < count; i++) {
      const k = this.next;
      this.next = (this.next + 1) % this.most;
      const u = (Math.random() - 0.5) * wide;
      this.from.setXYZW(k, at.x + axis.x * u, at.y + Math.random() * 2, at.z + axis.z * u, now - Math.random() * 0.05);
      this.fly.setXYZW(k, (Math.random() - 0.5) * 16, up * (0.4 + Math.random()), (Math.random() - 0.5) * 16, size * (0.6 + 0.7 * Math.random()));
    }
    this.from.needsUpdate = this.fly.needsUpdate = true;
    this.until = now + 3.6;
    this.mesh.visible = true;
  }

  update(now: number): void {
    if (this.mesh.visible && now > this.until) this.mesh.visible = false;
  }
}

// ------------------------------------------------------------------------------ the wave

/** Seconds until a bookcase strikes. */
const STRIKES = 1.75;
/** The two at the end take as long to meet. */
const MEETS = 1.7;
/** Its sound begins with a groan. This much later the blow is heard. */
const GROAN = 0.88;

/** How a bookcase falls: slowly at first, then faster and faster, and a small jump where it strikes. */
export function falling(t: number): { angle: number; struck: boolean } {
  const time = STRIKES;
  if (t < time) return { angle: REST * (0.04 * Math.sin(Math.min(t, 0.5) * TAU) * 0.5 + (t / time) ** 2.7), struck: false };
  const k = t - time;
  return { angle: REST - 0.09 * Math.exp(-k * 5) * Math.abs(Math.sin(k * 9)), struck: true };
}

export class Avalanche {
  readonly group = new THREE.Group();
  readonly dust = new Dust(150, '#cda67a');
  private readonly loose: Loose;
  private readonly cases: Case[] = [];
  private readonly herds: { meshes: THREE.InstancedMesh[] }[] = [];
  /** The last two fall towards each other and stand like the roof of a house. */
  private readonly arch: { node: THREE.Object3D; side: number }[] = [];
  private arched = -1;
  private running = false;
  /** How far the wave has come. It starts behind her, overtakes her and then stays a little ahead. */
  private head = 0;
  private readonly gate: number;

  constructor(
    private readonly site: Site,
    { from, to }: Span,
    level: number,
    shadow: Set<THREE.Mesh> | null,
    private readonly sound: (id: string, options: { gain: number; pan: number; rate: number; delay?: number }) => void,
  ) {
    const { assets } = site;
    this.gate = to - 34;
    this.head = from - 6;
    this.loose = new Loose(assets, 130, level + FALL.floor);
    bookSurface();
    const kinds = [0, 1, 2, 3].map((k) => ({ models: giant(assets, k, k < 3), cases: [] as Case[] }));
    for (const [row, near] of [15.6, 53].entries()) {
      for (const side of [-1, 1]) {
        let n = 0;
        for (let s = from + 26 + (side > 0 ? GAP / 2 : 0) + row * 11; s < this.gate - (row ? -20 : 34); s += GAP, n++) {
          const kind = kinds[row ? 3 : (n + (side > 0 ? 1 : 0)) % 3] as (typeof kinds)[number];
          const x = side * (near + WIDE / 2);
          const c: Case = { s, kind: kinds.indexOf(kind), place: site.place(s, x, FALL.floor), side, since: -1, down: false, x, outer: row > 0 };
          kind.cases.push(c);
          this.cases.push(c);
        }
      }
    }
    for (const { models, cases } of kinds) {
      const meshes = [...models].map(([name, geometry]) => {
        const mesh = new THREE.InstancedMesh(geometry, surface(name, name === 'cloth' ? bookSurface() : ''), Math.max(1, cases.length));
        mesh.userData.own = true;
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.count = 0;
        if (name !== 'cloth') shadow?.add(mesh);
        this.group.add(mesh);
        return mesh;
      });
      this.herds.push({ meshes });
    }
    for (const side of [-1, 1]) {
      const node = new THREE.Group();
      node.applyMatrix4(site.place(this.gate, side * 32, FALL.floor));
      const lean = new THREE.Group();
      node.add(lean);
      const inside = new THREE.Group();
      // It turns on its lower inner corner.
      inside.position.x = (side * WIDE) / 2;
      lean.add(inside);
      const { meshes } = this.herds[side > 0 ? 0 : 1] as { meshes: THREE.InstancedMesh[] };
      for (const mesh of meshes) inside.add(new THREE.Mesh(mesh.geometry, mesh.material));
      this.arch.push({ node: lean, side });
      this.group.add(node);
    }
    this.group.add(this.loose.group, this.dust.mesh);
  }

  /** The first one has been pushed. */
  topple(): void {
    this.running = true;
  }

  /** The last two begin to fall towards each other. */
  meet(): void {
    this.arched = 0;
  }

  /** Shows only what is near; `s` = place of the hero. */
  update(t: number, dt: number, s: number): void {
    const { site } = this;
    const { group } = this;
    group.visible = s > (this.cases[0]?.s ?? 0) - 300 && s < this.gate + 80;
    if (!group.visible) return;
    const f = site.path.frame(Math.max(0, s));
    if (this.running) this.head = Math.min(s + LEAD, this.head + 66 * dt);
    const shown = this.herds.map(() => 0);
    for (const c of this.cases) {
      if (c.since < 0 && this.running && c.s < this.head + (c.outer ? 26 : 0)) c.since = 0;
      const before = c.since;
      if (c.since >= 0) c.since += dt;
      const near = c.s > s - 70 && c.s < s + 290;
      if (!near) continue;
      const rate = 0.9 + 0.2 * ((c.s * 0.137) % 1);
      const cue = STRIKES - GROAN / rate;
      if (!c.outer && before < cue && c.since >= cue) this.sound('topple', { gain: 0.95 * THREE.MathUtils.clamp(1 - (c.s - s) / 120, 0.25, 1), pan: c.side * 0.55, rate });
      const { angle, struck } = falling(Math.max(0, c.since));
      turn.makeRotationX(-angle);
      matrix.multiplyMatrices(c.place, turn);
      const herd = this.herds[c.kind] as { meshes: THREE.InstancedMesh[] };
      for (const mesh of herd.meshes) mesh.setMatrixAt(shown[c.kind] as number, matrix);
      shown[c.kind] = (shown[c.kind] as number) + 1;
      if (c.since < 0) continue;
      if (c.outer) {
        if (struck && !c.down) c.down = true;
        continue;
      }
      // Books slide out while it leans.
      if (!struck && angle > 0.2 && Math.random() < dt * 24) this.spill(c, 1, 5);
      if (struck && !c.down) {
        c.down = true;
        this.spill(c, 9, 17);
        point.set(0, HIGH * 0.72, 4).applyMatrix4(matrix);
        point.y -= 6;
        this.dust.puff(point, new THREE.Vector3(f.rx, 0, f.rz), WIDE + 6, 9, 13, 12, t);
        point.set(0, 4, 6).applyMatrix4(c.place);
        this.dust.puff(point, new THREE.Vector3(f.rx, 0, f.rz), WIDE + 10, 6, 11, 7, t);
      }
    }
    this.herds.forEach(({ meshes }, k) => {
      for (const mesh of meshes) {
        mesh.count = shown[k] as number;
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
    });
    this.close(t, dt);
    this.loose.update(dt, site);
    this.dust.update(t);
  }

  /** The two at the end strike against each other high above the way. */
  private close(t: number, dt: number): void {
    if (this.arched < 0 || this.arched > 6) return;
    const before = this.arched;
    this.arched += dt;
    const time = MEETS;
    const most = 0.405;
    // Two of them, one deeper than the other, and one blow.
    const cue = MEETS - GROAN / 0.7;
    if (before < cue && this.arched >= cue) for (const [rate, side] of [[0.7, -1], [0.85, 1]] as const) this.sound('topple', { gain: 1, pan: side * 0.4, rate, delay: GROAN / 0.7 - GROAN / rate });
    const k = Math.min(1, this.arched / time);
    const a = this.arched < time ? most * k ** 2.4 : most - 0.035 * Math.exp(-(this.arched - time) * 4) * Math.abs(Math.sin((this.arched - time) * 11));
    for (const { node, side } of this.arch) node.rotation.z = side * a;
    if (before < time && this.arched >= time) {
      const top = this.site.point(this.gate, 0, FALL.floor + HIGH * Math.cos(most) + 2);
      const f = this.site.path.frame(this.gate);
      this.dust.puff(top, new THREE.Vector3(f.rx, 0, f.rz), 26, 16, 14, 9, t);
      for (const side of [-1, 1]) for (let i = 0; i < 12; i++) this.loose.throw(this.site.point(this.gate, side * (15 + i * 1.6), 20 + i), new THREE.Vector3(f.rx * side * (4 + Math.random() * 8), 6 + Math.random() * 10, f.rz * side * 6), this.gate, side);
    }
  }

  /** Books fly out of a bookcase that falls. */
  private spill(c: Case, count: number, power: number): void {
    const f = this.site.path.frame(c.s);
    for (let i = 0; i < count; i++) {
      point.set((Math.random() - 0.5) * (WIDE - 4), HIGH * (0.35 + 0.6 * Math.random()), CELL.deep + 1).applyMatrix4(matrix);
      const v = new THREE.Vector3(f.tx, 0, f.tz).multiplyScalar(power * (0.2 + Math.random()));
      v.x += (Math.random() - 0.5) * power + f.rx * c.side * 5;
      v.z += (Math.random() - 0.5) * power + f.rz * c.side * 5;
      v.y = power * (0.5 + 0.8 * Math.random());
      this.loose.throw(point, v, c.s, c.side);
    }
  }

  dispose(): void {
    this.loose.dispose();
    for (const { meshes } of this.herds) for (const mesh of meshes) mesh.dispose();
  }
}

/** The hall around them: high windows, a gallery and shelves that nobody can push over. */
export function hallOfGiants(site: Site, { from, to }: Span): void {
  const { assets, rng } = site;
  const { half, floor, spring, top } = FALL;
  const tiles = 16;
  const wood = new THREE.Color('#d8b89c');
  site.room(
    [
      { a: [half, spring + 1], b: [half, floor], stuff: 'plaster', tone: '#b08a64', shade: [0.9, 0.5] },
      ...Array.from({ length: tiles }, (_, i): Face => ({ a: [half - (2 * half * i) / tiles, floor], b: [half - (2 * half * (i + 1)) / tiles, floor], stuff: 'stone', tone: '#c8a888', piece: (n) => ((n + i) % 2 ? 0.4 : 1) })),

      { a: [-half, floor], b: [-half, spring + 1], stuff: 'plaster', tone: '#b08a64', shade: [0.5, 0.9] },
    ],
    from,
    to,
    11.5,
  );
  const line = Array.from({ length: 11 }, (_, i): [number, number] => { const a = Math.PI - (i / 10) * Math.PI; return [Math.cos(a) * half, spring + Math.sin(a) ** 0.9 * (top - spring)]; });
  site.room([{ a: [11, floor + 0.2], b: [-11, floor + 0.2], stuff: 'cloth', tone: '#ffffff' }], from, to, 12, carpet('#9a2636', 22));
  site.room(faces(line, { stuff: 'cloth', tone: '#ffe8d0' }), from, to, 12, 'heaven');
  const walk = gallery(assets, 6);
  for (let s = from + 30, n = 0; s < to - 20; s += 54, n++) {
    for (const side of [-1, 1] as const) {
      if ((n + (side > 0 ? 0 : 1)) % 2) {
        site.put(tallWindow(assets, 26, 62), s, site.place(s, side * (half - 0.8), floor + 14, inward(side)));
        site.halo(site.point(s, side * (half - 6), 12), 48, '#ffe0b8', 0.2);
        if (side > 0) site.shaft(s + 26, site.point(s, half - 4, 36), site.point(s + 46, -20, floor + 4), '#ffe2bc', 0.75, 12);
      } else rack(site, { s, x: side * (half - 8), low: floor + 14, turn: inward(side), cells: 3, shelves: 5, wood });
    }
  }
  for (let s = from + CELL.wide / 2; s < to - 6; s += CELL.wide) for (const side of [-1, 1]) site.put(walk.near, s, site.place(s, side * (half - 15), 22, inward(side)), { far: walk.far, color: wood });
  const mist = Array.from({ length: Math.round((to - from) / 9) }, () => ({ position: site.point(rng.range(from, to), rng.range(-half * 0.8, half * 0.8), rng.range(floor + 3, floor + 16)), size: rng.range(20, 36) }));
  site.mist(mist, '#d8a870', 0.34);
  for (let s = from + 40; s < to; s += 72) site.lamp(site.point(s, 0, 30), '#ffc890', 90, 0.9, 0, 0);
}
