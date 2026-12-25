import * as THREE from 'three';

import { fbm, smooth } from '../../core/noise';
import { emptyFrame } from '../../core/path';
import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import { mistField } from '../air';
import { glowField } from '../effects';
import { G } from '../globals';
import { ground, type Mood, type SceneryContext } from '../scenery';
import { Scatter, transform } from '../scatter';
import { Water } from '../water';

/**
 * Moon Valley seen from above: hills, forest, the pond with the moon in it, the town with its
 * castle. The cave opens into it, and the title picture stands in it.
 */
export class Valley {
  static readonly MOOD: Mood = {
    ambientTop: '#33479a',
    ambientBottom: '#141537',
    moon: '#a9c2ff',
    moonPower: 1.15,
    hazeLow: '#243a86',
    hazeHigh: '#0c1440',
    hazeMoon: '#5d78c4',
    haze: 0.0021,
    mist: 0.012,
    mistHeight: 0,
    mistFall: 0.045,
    exposure: 1.08,
  };

  readonly group = new THREE.Group();
  private readonly scatter: Scatter;
  private readonly water: Water;
  readonly level: number;

  /** `s` is the place on the path from which the valley opens. */
  constructor(
    private readonly c: SceneryContext,
    private readonly s: number,
    /** Height of the viewer above the pond. */
    drop = 46,
  ) {
    const { path, assets, quality } = c;
    const f = path.frame(s, emptyFrame());
    const heading = path.heading(s);
    const fx = Math.sin(heading);
    const fz = -Math.cos(heading);
    const rx = -fz;
    const rz = fx;
    this.level = f.py - drop;
    const level = this.level;
    // Valley coordinates: `a` along the flight, `b` to the right.
    const toWorld = (a: number, b: number): [number, number] => [f.px + fx * a + rx * b, f.pz + fz * a + rz * b];
    const pond = (a: number, b: number): number => Math.hypot((a - 330) / 210, (b - 10) / 120) + fbm(a * 0.012, b * 0.012, 3, 2) * 0.35;
    const height = (x: number, z: number): number => {
      const dx = x - f.px;
      const dz = z - f.pz;
      const a = dx * fx + dz * fz;
      const b = dx * rx + dz * rz;
      const p = pond(a, b);
      let h = -7 + 13 * smooth(0.82, 1.25, p);
      h += fbm(x * 0.011, 0, z * 0.011, 4) * 13 * smooth(1.0, 2.2, p);
      // Slopes to both sides, hills at the end.
      h += smooth(120, 420, Math.abs(b)) * 72 + smooth(560, 980, a) * 60;
      h += Math.max(0, fbm(x * 0.0045 + 3, 0, z * 0.0045, 3)) * 46 * smooth(150, 500, Math.abs(b) + Math.max(0, a - 420));
      // The cliff with the mouth of the cave.
      h += smooth(26, -30, a) * (drop + 40);
      return level + h;
    };
    const [cx, cz] = toWorld(420, 0);
    const reach = 660;
    this.group.add(ground({ height, minX: cx - reach, maxX: cx + reach, minZ: cz - reach, maxZ: cz + reach, step: 11, cells: 30 }));

    this.scatter = new Scatter(assets, 1e6, 1e6, 1e6);
    const rng = new Random('valley');
    const count = Math.round(1500 * quality.density);
    for (let i = 0; i < count; i++) {
      const a = rng.range(-10, 980);
      const b = rng.range(-430, 430);
      const [x, z] = toWorld(a, b);
      const p = pond(a, b);
      if (p < 1.12 || a < 30) continue;
      // The town keeps its meadow.
      if (Math.hypot(a - 600, b - 170) < 75) continue;
      const forest = fbm(x * 0.012 + 20, 0, z * 0.012, 2);
      if (forest < -0.12 && rng.chance(0.75)) continue;
      const y = height(x, z) - 0.6;
      const near = Math.hypot(a, b) < 260;
      const spruce = rng.chance(0.62);
      const model = near ? (spruce ? 'spruce_lod' : rng.pick(['oak_lod', 'birch_lod', 'linden_lod'])) : spruce ? 'spruce_far' : 'round_far';
      this.scatter.add(model, 0, transform(x, y, z, rng.range(0, 6.3), rng.range(0.75, 1.45)));
    }
    const sites = [assets.has('house_a'), assets.has('castle')];
    if (sites[0]) {
      const houses = ['house_a', 'house_b', 'house_c', 'house_d', 'house_e', 'house_f'];
      for (let i = 0; i < 34; i++) {
        const ring = i < 12 ? 24 : 46;
        const t = (i / (i < 12 ? 12 : 22)) * Math.PI * 2;
        const [x, z] = toWorld(600 + Math.cos(t) * ring, 170 + Math.sin(t) * ring);
        this.scatter.add(rng.pick(houses), 0, transform(x, height(x, z) - 0.4, z, -t + rng.range(-0.3, 0.3), rng.range(0.9, 1.1)));
      }
    }
    if (sites[1]) {
      const [x, z] = toWorld(700, 250);
      this.scatter.add('castle', 0, transform(x, height(x, z) - 4, z, -heading + 0.5, 1.15));
    }
    this.scatter.build();
    this.group.add(this.scatter.group);

    // The pond.
    const step = 14;
    const n = 34;
    const position: number[] = [];
    const depth: number[] = [];
    const index: number[] = [];
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const a = 330 + (j - n / 2) * step;
        const b = 10 + (i - n / 2) * step;
        const [x, z] = toWorld(a, b);
        position.push(x, level, z);
        depth.push(Math.max(0, level - height(x, z)));
        if (i < n && j < n) {
          const k = j * (n + 1) + i;
          index.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
    geometry.setIndex(index);
    geometry.computeBoundingSphere();
    this.water = new Water(geometry, level, { deep: '#071a38', shallow: '#1c5a66', foam: '#cfe9ff', scale: 0.02, waves: 0.4, flow: 0.1 }, quality.mirror);
    this.group.add(this.water.mesh);

    // Mist over the water, fireflies in the trees, windows of the town.
    const mist = Array.from({ length: 34 }, () => {
      const [x, z] = toWorld(rng.range(140, 540), rng.range(-150, 170));
      return { position: new THREE.Vector3(x, level + rng.range(2, 7), z), size: rng.range(26, 60) };
    });
    this.group.add(mistField(mist, '#8fa9ee', 0.3));
    const lights = Array.from({ length: 150 }, () => {
      const [x, z] = toWorld(rng.range(40, 420), rng.range(-180, 180));
      return { position: new THREE.Vector3(x, height(x, z) + rng.range(2, 12), z), size: rng.range(0.7, 1.5), color: new THREE.Color('#d8ff7a'), roam: 3, blink: 0.9 };
    });
    this.group.add(glowField(lights, 1));
    const windows = Array.from({ length: 46 }, () => {
      const t = rng.range(0, 6.3);
      const r = rng.range(10, 58);
      const [x, z] = toWorld(600 + Math.cos(t) * r, 170 + Math.sin(t) * r);
      return { position: new THREE.Vector3(x, height(x, z) + rng.range(4, 14), z), size: rng.range(3, 7), color: new THREE.Color('#ffb25a').multiplyScalar(0.8) };
    });
    this.group.add(glowField(windows));
  }

  update(_dt: number, _flight: Flight | null, _camera: THREE.Camera): void {
    this.scatter.update(0);
    if (G.uHaze.value.z === 0) G.uHaze.value.z = this.level;
    void this.s;
    void this.c;
  }

  before(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    this.water.mirror(renderer, scene, camera);
  }

  dispose(): void {
    this.scatter.dispose();
    this.water.dispose();
  }
}
