import * as THREE from 'three';

import type { FlightPath } from '../../core/path';
import { emptyFrame } from '../../core/path';
import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import { type Glow, glowField } from '../effects';
import { G } from '../globals';
import { Scatter, transform } from '../scatter';
import type { SceneryContext } from '../scenery';
import { type Kind, LampMap, type Model, page, type PageLook, pictured, variantOf } from './paper-kit';
import { DEEP } from './paper-things';

/**
 * The land of the paper book: a page along the way, and everything that is put on it. The worlds are furnished in
 * `paper-rooms.ts` and the files after it; here is what they all need: a place for a model, a lamp between the
 * layers, a line of the tale that stands on the page.
 */

const VIEW = 480;
/** The page itself is seen up to where the haze has swallowed it. */
const PAGE_VIEW = 700;
/** Halos and pages are drawn in stretches of this length, so that they can be culled. */
const STRETCH = 90;
const SERIF = "Georgia, 'Noto Serif', 'Times New Roman', serif";

interface Putting {
  /** Height above the page. */
  y?: number;
  turn?: number;
  scale?: number | [number, number, number];
  tint?: string;
  kind?: Kind;
  /** It throws a shadow on the page. */
  shade?: boolean;
  /** Large layers far away. */
  wide?: boolean;
  /** Goes on across lanes that are kept free (see `keepFree`). */
  row?: boolean;
}

/** `hero`: where on the way he is. */
type Move = (t: number, dt: number, hero: number) => void;

interface Part {
  object: THREE.Object3D;
  start: number;
  end: number;
  /** Called for each picture in which it is seen. */
  move?: Move | undefined;
}

export class Land {
  readonly group = new THREE.Group();
  readonly rng = new Random('paper');
  readonly assets: Assets;
  readonly path: FlightPath;
  /** Worlds that only pass by for a few seconds unfold more quickly. */
  quick = false;
  /** Nothing hangs from above before this place of the way: there the cover of the book swings. */
  bareUntil = -Infinity;
  private readonly back: Scatter;
  private readonly shades: Scatter;
  private readonly map: LampMap;
  private readonly glows: { glow: Glow; s: number }[] = [];
  private readonly parts: Part[] = [];
  private readonly pages: Part[] = [];
  private readonly lanes: (readonly [from: number, to: number, left: number, right: number])[] = [];
  private readonly frame = emptyFrame();

  constructor(
    readonly c: SceneryContext,
    private readonly near: Scatter,
    /** How deep a model at a place reaches into the way of the hero. */
    private readonly reaches: (model: string, s: number, place: THREE.Matrix4) => number,
  ) {
    this.assets = c.assets;
    this.path = c.path;
    this.back = new Scatter(c.assets, 60, VIEW, VIEW);
    this.shades = new Scatter(c.assets, 40, 200, 200);
    this.group.add(this.back.group, this.shades.group);
    const box = new THREE.Box2();
    for (let s = -200; s <= c.path.length + 300; s += 20) {
      const f = c.path.frame(s, this.frame);
      box.expandByPoint(new THREE.Vector2(f.px, f.pz));
    }
    this.map = new LampMap(box.min.x - 230, box.min.y - 230, box.max.x + 230, box.max.y + 230);
  }

  /** World height of the page at a place of the way. */
  floor(s: number): number {
    return this.path.frame(s, this.frame).py - DEEP;
  }

  /** A place in the world: `x` to the right of the way, `y` above the page. */
  spot(s: number, x: number, y = 0): THREE.Vector3 {
    const f = this.path.frame(s, this.frame);
    const l = Math.hypot(f.rx, f.rz) || 1;
    return new THREE.Vector3(f.px + (f.rx / l) * x, f.py - DEEP + y, f.pz + (f.rz / l) * x);
  }

  /** Nothing is put here any more, from one place of the way to another, between `left` and `right`. */
  keepFree(from: number, to: number, left: number, right: number): void {
    this.lanes.push([from, to, left, right]);
  }

  /** Puts a model on the page. */
  put(model: Model, s: number, x: number, o: Putting = {}): void {
    const { y = 0, turn = 0, scale = 1, tint, shade = true, wide = false, row = false } = o;
    if (!row && !wide && y < 20 && this.lanes.some(([from, to, left, right]) => s > from && s < to && x > left && x < right)) return;
    const kind = o.kind ?? (this.quick ? 'quick' : wide ? 'wide' : 'near');
    if (kind === 'hung' && s < this.bareUntil) return;
    let [across, high, size] = [x, y, scale];
    const lay = (): THREE.Matrix4 => {
      const p = this.spot(s, across, high);
      return transform(p.x, p.y, p.z, -this.path.heading(s) + turn, size);
    };
    let place = lay();
    // Whatever reaches into the way is made smaller, hung higher or moved aside.
    for (let i = 0; !row && i < 9 && this.reaches(model.near, s, place) > 0.05; i++) {
      if (y > 0) high += 3;
      else if (typeof size === 'number' && i < 3) size *= 0.84;
      else across += Math.sign(x || 1) * 3;
      place = lay();
    }
    const at = Math.max(0, s);
    (wide ? this.back : this.near).add(model.near, at, place, { far: model.far, variant: variantOf(kind), ...(tint ? { color: new THREE.Color(tint) } : {}) });
    if (shade && y === 0) this.shades.add(model.far, at, place, { far: model.far, variant: variantOf(kind, true) });
  }

  /** The page from one place to another. */
  ground(from: number, to: number, look: PageLook): void {
    for (const { mesh, start, end } of page(this.path, from, to, (s) => this.floor(s), look)) {
      this.group.add(mesh);
      this.pages.push({ object: mesh, start, end });
    }
  }

  /** Something of its own that is drawn while the hero is near. */
  keep(object: THREE.Object3D, start: number, end = start, move?: Move): void {
    this.group.add(object);
    this.parts.push({ object, start, end, move });
  }

  /** A lamp between the layers, with a halo. */
  light(s: number, x: number, radius: number, color: string, power = 1, halo = 1): void {
    const p = this.spot(s, x);
    const tone = new THREE.Color(color).multiplyScalar(power);
    this.map.add(p.x, p.z, radius, tone);
    if (halo > 0) this.halo(s, x, radius * 0.1, radius * 0.95, color, power * 0.3 * halo);
    if (Math.abs(x) < 34) this.c.lamps.add({ position: p.setY(p.y + 5), color: tone.multiplyScalar(0.8), radius: 30 });
  }

  /** Only the glow of something that shines. */
  halo(s: number, x: number, y: number, size: number, color: string, power: number): void {
    this.glows.push({ glow: { position: this.spot(s, x, y), size, color: new THREE.Color(color).multiplyScalar(power) }, s });
  }

  /** A line of the tale, cut out of paper, that stands up on the page below the way. Nothing that comes later is put in front of it. */
  write(text: string, s: number, o: { x?: number; tall?: number; tone?: string; edge?: string; y?: number } = {}): void {
    const { x = 0, tall = 7, tone = '#d8503c', edge = '#fbf4e2', y = 0 } = o;
    const pen = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D;
    const size = 168;
    const font = `bold ${size}px ${SERIF}`;
    pen.font = font;
    const wide = Math.ceil(pen.measureText(text).width) + 90;
    const high = 300;
    [pen.canvas.width, pen.canvas.height] = [wide, high];
    pen.font = font;
    pen.lineJoin = 'round';
    pen.textBaseline = 'alphabetic';
    // Letters with a white margin, on a strip that holds them together.
    pen.strokeStyle = pen.fillStyle = edge;
    pen.lineWidth = 34;
    pen.strokeText(text, 45, 214);
    pen.fillRect(30, 236, wide - 60, 34);
    for (let k = 60; k < wide - 60; k += 160) pen.fillRect(k, 260, 60, 40);
    pen.fillStyle = tone;
    pen.fillText(text, 45, 214);
    const drawing = new THREE.CanvasTexture(pen.canvas);
    drawing.colorSpace = THREE.SRGBColorSpace;
    drawing.anisotropy = 8;
    const h = tall * (high / 200);
    const w = (h * wide) / high;
    this.keepFree(s - 34, s + 2, x - w / 2 - 6, x + w / 2 + 6);
    const g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0);
    const n = g.getAttribute('position').count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    g.setAttribute('aSheet', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4));
    g.setAttribute('aFold', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4));
    const mesh = new THREE.Mesh(g, pictured(this.quick ? 'quick' : 'near', drawing, w, h));
    mesh.position.copy(this.spot(s, x, y));
    mesh.rotation.y = -this.path.heading(s);
    mesh.userData.own = true;
    this.keep(mesh, s);
  }

  /** The papers take their light from the lamps of this land. */
  shine(): void {
    this.map.use();
  }

  /** After everything has been put into its place. */
  build(): void {
    this.map.build();
    this.shine();
    this.back.build(undefined, false);
    this.shades.build(undefined, false);
    this.shades.group.traverse((node) => (node.renderOrder = 2));
    const stretches = new Map<number, Glow[]>();
    for (const { glow, s } of this.glows) {
      const key = Math.floor(s / STRETCH);
      const list = stretches.get(key) ?? [];
      list.push(glow);
      stretches.set(key, list);
    }
    for (const [key, list] of stretches) this.keep(glowField(list), key * STRETCH, (key + 1) * STRETCH);
  }

  /** `end`: so far ahead the book is open. */
  update(s: number, end: number, dt: number): void {
    this.back.update(s);
    this.shades.update(s);
    for (const { object, start, end: last, move } of this.parts) {
      object.visible = last > s - 40 && start < s + Math.min(VIEW, end);
      if (object.visible) move?.(G.uTime.value, dt, s);
    }
    for (const { object, start, end: last } of this.pages) object.visible = last > s - 40 && start < s + Math.min(PAGE_VIEW, end);
  }

  dispose(): void {
    this.back.dispose();
    this.shades.dispose();
    this.map.dispose();
    for (const { object } of this.parts) {
      if (!(object instanceof THREE.Mesh)) continue;
      const material = object.material as THREE.ShaderMaterial;
      if (material.name === 'picture') {
        (material.uniforms.uPicture as THREE.IUniform<THREE.Texture>).value.dispose();
        material.dispose();
      }
    }
  }
}
