import * as THREE from 'three';

import type { Assets } from './assets';
import { materialName, type MoonShadow, surface } from './surface';

/** Layer of things that are not mirrored in water. */
export const NO_MIRROR = 1;
/** Things farther ahead than this are not mirrored. */
const MIRROR_VIEW = 240;
/** The shadow map reaches this far ahead. */
const SHADOW_VIEW = 140;
/** Things stay visible until they are this far behind. */
const BEHIND = 45;
/** Parts that keep their own colour when a copy is tinted. */
const OWN_COLOR = new Set(['rock', 'bark', 'skin', 'gold', 'metal']);

interface Part {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrix: THREE.Matrix4;
}

interface Item {
  stretch: number;
  matrix: THREE.Matrix4;
  color: THREE.Color | null;
}

/** A part of a model with the places (and tints) of all its copies. */
interface Source {
  part: Part;
  places: Float32Array;
  colors: Float32Array | null;
}

function fill(attribute: THREE.InstancedBufferAttribute, values: Float32Array): void {
  (attribute.array as Float32Array).set(values);
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, values.length);
  attribute.needsUpdate = true;
}

/** Draws a run of the copies of one part. */
class Strip {
  readonly mesh: THREE.InstancedMesh;
  private main = 0;
  private mirrored = 0;

  constructor(
    private readonly source: Source,
    variant: string,
    capacity: number,
  ) {
    const { part, colors } = source;
    const size = Math.max(1, capacity);
    const mesh = new THREE.InstancedMesh(part.geometry, surface(materialName(part.material), variant), size);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (colors) {
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(size * 3).fill(1), 3);
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    mesh.count = 0;
    this.mesh = mesh;
  }

  /**
   * Takes the copies from number `from` up to `to`. The first `main` of them are drawn in the picture,
   * the first `mirrored` in mirror images and the first `shade` in the shadow map.
   */
  take(from: number, to: number, main: number, mirrored: number, shade: number): void {
    const { mesh, source } = this;
    if (to > from) {
      fill(mesh.instanceMatrix, source.places.subarray(from * 16, to * 16));
      if (source.colors && mesh.instanceColor) fill(mesh.instanceColor, source.colors.subarray(from * 3, to * 3));
    }
    this.main = main;
    this.mirrored = mirrored;
    mesh.userData.shade = shade;
    this.mirror(false);
  }

  mirror(on: boolean): void {
    this.mesh.count = on ? this.mirrored : this.main;
    this.mesh.visible = this.mesh.count > 0;
  }
}

/** All copies of one model in the order of the path. */
interface Kind {
  /** Number of copies in front of each stretch of the path, and of all copies at the end. */
  before: number[];
  near: Strip[];
  far: Strip[];
  /** Light models of what is close, only for mirror images. */
  twin: Strip[];
}

/**
 * Many copies of models along a level. The path is cut into stretches; the copies in the stretches
 * around the hero are drawn with one call for each part of a model, detailed models close to the hero
 * and light ones farther away. When the hero reaches the next stretch, the window moves on.
 */
export class Scatter {
  readonly group = new THREE.Group();
  private readonly waiting = new Map<string, { near: string; far: string | null; variant: string; items: Item[] }>();
  private readonly kinds: Kind[] = [];
  private stretches = 0;
  private shown = '';
  private built = false;

  constructor(
    private readonly assets: Assets,
    private readonly size = 60,
    /** How far ahead things are visible, and where the light models begin. */
    private readonly view = 420,
    private readonly detail = 95,
  ) {}

  add(model: string, s: number, matrix: THREE.Matrix4, options: { far?: string; color?: THREE.Color; variant?: string } = {}): void {
    const stretch = Math.max(0, Math.floor(s / this.size));
    this.stretches = Math.max(this.stretches, stretch + 1);
    const key = `${model}|${options.far ?? ''}|${options.variant ?? ''}`;
    let entry = this.waiting.get(key);
    if (!entry) {
      entry = { near: model, far: options.far ?? null, variant: options.variant ?? '', items: [] };
      this.waiting.set(key, entry);
    }
    entry.items.push({ stretch, matrix: matrix.clone(), color: options.color ?? null });
  }

  /** `shadeless`: surfaces that throw no shadow, because their parts are small. */
  build(shadow?: MoonShadow, mirrored = true, shadeless: readonly string[] = []): void {
    if (this.built) return;
    this.built = true;
    const { assets, size, stretches } = this;
    for (const { near, far, variant, items } of this.waiting.values()) {
      items.sort((a, b) => a.stretch - b.stretch);
      const before = [0];
      for (let c = 0, i = 0; c < stretches; c++) {
        while (i < items.length && (items[i] as Item).stretch === c) i++;
        before.push(i);
      }
      // The largest number of copies in `n` neighbouring stretches.
      const most = (n: number): number => {
        let max = 0;
        for (let c = 0; c < stretches; c++) max = Math.max(max, (before[Math.min(stretches, c + n)] as number) - (before[c] as number));
        return max;
      };
      const tinted = items.some((item) => item.color);
      const sources = (parts: readonly Part[]): Source[] =>
        parts.map((part) => {
          const places = new Float32Array(items.length * 16);
          items.forEach((item, i) => scratch.multiplyMatrices(item.matrix, part.matrix).toArray(places, i * 16));
          const colors = tinted ? new Float32Array(items.length * 3).fill(1) : null;
          if (colors && (!OWN_COLOR.has(materialName(part.material)) || (variant.startsWith('dry') && materialName(part.material) === 'skin'))) items.forEach((item, i) => item.color?.toArray(colors, i * 3));
          return { part, places, colors };
        });
      const strips = (list: readonly Source[], n: number, cast: boolean): Strip[] =>
        list.map((source) => {
          const strip = new Strip(source, variant, most(n));
          const { mesh } = strip;
          mesh.name = near;
          if (!mirrored) mesh.layers.set(NO_MIRROR);
          if (cast && shadow && !['window', 'glow', 'snowcap', ...shadeless].includes(materialName(source.part.material))) shadow.casters.add(mesh);
          this.group.add(mesh);
          return strip;
        });
      const close = Math.ceil((BEHIND + Math.min(this.detail, this.view)) / size) + 1;
      const detailed = sources(assets.parts(near));
      const kind: Kind = { before, near: strips(detailed, close, true), far: [], twin: [] };
      // With a single stretch everything is always close.
      if (stretches > 1) {
        // Without a light model of its own, the parts are melted into one mesh.
        const light = far ? sources(assets.parts(far)) : variant === '' && detailed.length > 1 ? sources([assets.merged(near)]) : detailed;
        kind.twin = strips(light, close, false);
        if (this.view > this.detail) kind.far = strips(light, Math.ceil((this.view - this.detail) / size) + 1, far !== null);
      }
      this.kinds.push(kind);
    }
    this.waiting.clear();
  }

  /** `s` is the position of the hero. */
  update(s: number): void {
    const { size, stretches } = this;
    const upTo = (ahead: number): number => Math.min(stretches, Math.max(0, Math.ceil((s + ahead) / size)));
    const from = Math.min(stretches, Math.max(0, Math.floor((s - BEHIND) / size)));
    const middle = Math.max(from, upTo(Math.min(this.detail, this.view)));
    const to = Math.max(middle, upTo(this.view));
    const mirror = upTo(MIRROR_VIEW);
    const shade = upTo(SHADOW_VIEW);
    const shown = `${from} ${middle} ${to} ${mirror} ${shade}`;
    if (shown === this.shown) return;
    this.shown = shown;
    for (const { before, near, far, twin } of this.kinds) {
      const at = (stretch: number): number => before[stretch] as number;
      const [a, b, c] = [at(from), at(middle), at(to)];
      const share = (end: number, start: number, stop: number): number => Math.max(0, Math.min(end, stop) - start);
      for (const strip of near) strip.take(a, b, b - a, 0, share(at(shade), a, b));
      for (const strip of twin) strip.take(a, b, 0, share(at(mirror), a, b), 0);
      for (const strip of far) strip.take(b, c, c - b, share(at(mirror), b, c), share(at(shade), b, c));
    }
  }

  /** While a mirror image is drawn: light models everywhere and nothing far away. Waves hide it. */
  mirror(on: boolean): void {
    for (const { near, far, twin } of this.kinds) for (const strips of [near, far, twin]) for (const strip of strips) strip.mirror(on);
  }

  dispose(): void {
    for (const { near, far, twin } of this.kinds) for (const strips of [near, far, twin]) for (const strip of strips) strip.mesh.dispose();
  }
}
const scratch = new THREE.Matrix4();

/** Matrix from a position, a turn around Y, a scale and an optional tilt. */
export function transform(x: number, y: number, z: number, turn: number, scale: number | [number, number, number], tiltX = 0, tiltZ = 0): THREE.Matrix4 {
  euler.set(tiltX, turn, tiltZ, 'YXZ');
  quaternion.setFromEuler(euler);
  if (typeof scale === 'number') size.setScalar(scale);
  else size.set(...scale);
  return new THREE.Matrix4().compose(position.set(x, y, z), quaternion, size);
}

/** Matrix that puts the up axis of a model along `up`, turned by `turn` around it. */
export function transformAlong(x: number, y: number, z: number, up: THREE.Vector3, turn: number, scale: number | [number, number, number]): THREE.Matrix4 {
  quaternion.setFromUnitVectors(Y, up);
  spin.setFromAxisAngle(Y, turn);
  quaternion.multiply(spin);
  if (typeof scale === 'number') size.setScalar(scale);
  else size.set(...scale);
  return new THREE.Matrix4().compose(position.set(x, y, z), quaternion, size);
}
const Y = new THREE.Vector3(0, 1, 0);
const euler = new THREE.Euler();
const quaternion = new THREE.Quaternion();
const spin = new THREE.Quaternion();
const position = new THREE.Vector3();
const size = new THREE.Vector3();
