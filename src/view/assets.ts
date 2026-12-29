import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import tileInfo from '../../public/textures/textures.json';
import { patiently } from '../core/patience';
import { G, makeNoiseTexture } from './globals';
import { moreTextures, type TextureLibrary, type TileSet, useTextures } from './surface';

/** Loads models and textures. Models are kept by the names of their top-level objects. */

export type ModelGroup = 'hero' | 'bugs' | 'props' | 'cave' | 'trees' | 'pond' | 'town' | 'storm' | 'hazards' | 'bosses' | 'isles' | 'fleet' | 'court' | 'books' | 'ink' | 'paper' | 'den' | 'kanka' | 'folkwoods' | 'folktown' | 'folkpeaks' | 'mail' | 'squirrel' | 'hunters' | 'beasts';

const SETS = tileInfo.sets as Record<string, { size: number; world?: number }>;

/** Address of a file of the game, on any base path. */
export const url = (path: string): string => new URL(path, document.baseURI).href;

export class Assets {
  private readonly loader = new GLTFLoader();
  private readonly groups = new Map<ModelGroup, Promise<Map<string, THREE.Object3D>>>();
  private readonly loaded = new Map<string, THREE.Object3D>();
  private readonly images = new THREE.TextureLoader();
  private core: Promise<void> | null = null;
  /** Finished and expected steps, for the loading bar. */
  done = 0;
  total = 0;
  onProgress: ((share: number) => void) | null = null;

  private async track<T>(work: Promise<T>): Promise<T> {
    this.total++;
    const result = await work;
    this.done++;
    this.onProgress?.(this.done / this.total);
    return result;
  }

  private async texture(name: string, color: boolean, repeat = true): Promise<THREE.Texture> {
    const texture = await this.track(patiently(() => this.images.loadAsync(url(`textures/${name}`))));
    texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = this.sharpness;
    this.sharp.add(texture);
    return texture;
  }

  /** Anisotropic filtering keeps textures sharp at flat angles; weak cards cannot afford it. */
  private sharpness = 8;
  private readonly sharp = new Set<THREE.Texture>();

  sharpen(value: number): void {
    if (value === this.sharpness) return;
    this.sharpness = value;
    for (const texture of this.sharp) {
      texture.anisotropy = value;
      texture.needsUpdate = true;
    }
  }

  /** Textures and the models every level needs. */
  loadCore(): Promise<void> {
    this.core ??= (async () => {
      G.uNoise.value = makeNoiseTexture();
      const tiles: Record<string, TileSet> = {};
      const jobs = Object.keys(SETS).filter((name) => SETS[name]?.world === undefined).map(async (name) => {
        tiles[name] = await this.tile(name);
      });
      const [leaves, water, moon] = await Promise.all([
        // The UVs of the models count from the top, as glTF wants it.
        this.texture('leaves.webp', true, false).then((leaves) => {
          leaves.flipY = false;
          leaves.needsUpdate = true;
          return leaves;
        }),
        this.texture('waternormal.webp', false),
        this.texture('moon.webp', true, false),
        this.group('hero'),
        this.group('bugs'),
        this.group('props'),
        ...jobs,
      ]);
      const library: TextureLibrary = { tiles, leaves: leaves as THREE.Texture, water: water as THREE.Texture, moon: moon as THREE.Texture };
      useTextures(library);
    })();
    return this.core;
  }

  private async tile(name: string): Promise<TileSet> {
    const [c, n, m] = await Promise.all([this.texture(`${name}_c.webp`, true), this.texture(`${name}_n.webp`, false), this.texture(`${name}_m.webp`, false)]);
    return { c, n, m, size: (SETS[name] as { size: number }).size };
  }

  private readonly later = new Map<string, Promise<void>>();

  /** Surfaces that only some scenes need, each loaded once. */
  async tiles(names: readonly string[]): Promise<void> {
    await this.loadCore();
    await Promise.all(
      names.map((name) => {
        let found = this.later.get(name);
        if (!found) {
          found = this.tile(name).then((set) => moreTextures({ [name]: set }));
          this.later.set(name, found);
        }
        return found;
      }),
    );
  }

  /** Loads a group of models once. */
  group(name: ModelGroup): Promise<Map<string, THREE.Object3D>> {
    let found = this.groups.get(name);
    if (!found) {
      found = this.track(patiently(() => this.loader.loadAsync(url(`models/${name}.glb`)))).then((gltf) => {
        const map = new Map<string, THREE.Object3D>();
        gltf.scene.updateMatrixWorld(true);
        gltf.scene.traverse((node) => {
          if (node instanceof THREE.Mesh) (node.geometry as THREE.BufferGeometry).userData.shared = true;
        });
        for (const child of [...gltf.scene.children]) {
          map.set(child.name, child);
          this.loaded.set(child.name, child);
        }
        this.loaded.set(`#${name}`, gltf.scene);
        return map;
      });
      this.groups.set(name, found);
    }
    return found;
  }

  /** A loaded model (shared, do not change it; `clone` it for own transforms). */
  get(name: string): THREE.Object3D {
    const found = this.loaded.get(name);
    if (!found) throw new Error(`Model ${name} is not loaded`);
    return found;
  }

  has(name: string): boolean {
    return this.loaded.has(name);
  }

  /** Adds an object under a name (development stand-ins). */
  register(name: string, object: THREE.Object3D): void {
    object.name = name;
    this.loaded.set(name, object);
  }

  /** The whole scene of a group (the hero is built from all its parts). */
  scene(group: ModelGroup): THREE.Object3D {
    return this.get(`#${group}`);
  }

  clone(name: string): THREE.Object3D {
    return this.get(name).clone(true);
  }

  /**
   * All parts of a model melted into one mesh for distant copies: the colours stay, windows and
   * flames keep glowing (attribute `aGlow`), the tiling textures are left out.
   */
  merged(name: string): { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4 } {
    const found = this.melted.get(name);
    if (found) return found;
    const parts = this.parts(name);
    const count = parts.reduce((n, p) => n + p.geometry.getAttribute('position').count, 0);
    const position = new Float32Array(count * 3);
    const normal = new Float32Array(count * 3);
    const color = new Float32Array(count * 3);
    const glow = new Float32Array(count);
    const index: number[] = [];
    const v = new THREE.Vector3();
    let start = 0;
    for (const part of parts) {
      const g = part.geometry;
      const p = g.getAttribute('position');
      const n = g.getAttribute('normal');
      const c = g.getAttribute('color');
      const turn = new THREE.Matrix3().getNormalMatrix(part.matrix);
      const kind = part.material.name.replace(/\.\d+$/, '');
      const light = kind === 'window' ? 2.1 : kind === 'glow' ? 2.6 : 0;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(part.matrix).toArray(position, (start + i) * 3);
        v.fromBufferAttribute(n, i).applyMatrix3(turn).normalize().toArray(normal, (start + i) * 3);
        if (c) color.set([c.getX(i), c.getY(i), c.getZ(i)], (start + i) * 3);
        glow[start + i] = light;
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) index.push(g.index.getX(i) + start);
      else for (let i = 0; i < p.count; i++) index.push(start + i);
      start += p.count;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
    geometry.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
    geometry.setIndex(index);
    geometry.userData.shared = true;
    const material = new THREE.MeshBasicMaterial();
    material.name = 'merged';
    const made = { geometry, material, matrix: new THREE.Matrix4() };
    this.melted.set(name, made);
    return made;
  }
  private readonly melted = new Map<string, { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4 }>();

  /** Meshes of a model with their transforms relative to its origin, for instancing. */
  parts(name: string): { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4 }[] {
    const root = this.get(name);
    root.updateMatrixWorld(true);
    const inverse = root.matrixWorld.clone().invert();
    const list: { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4 }[] = [];
    root.traverse((node) => {
      if (node instanceof THREE.Mesh) list.push({ geometry: node.geometry as THREE.BufferGeometry, material: node.material as THREE.Material, matrix: inverse.clone().multiply(node.matrixWorld) });
    });
    return list;
  }
}
