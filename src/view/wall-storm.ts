import * as THREE from 'three';

import { noise3, smooth } from '../core/noise';
import { Mesher, type Point, type Tone, tones } from './mesher';
import { outline, setHoles, STUFF } from './openings';
import { type Puff, puffGeometry, puffMaterial } from './puffs';
import { blend, BRASS, DEEP, halo, lip, type Look, slab } from './wall-kit';

/** Walls in the sky: a thundercloud with openings, and the side of a great airship. */

let thunder: THREE.ShaderMaterial | null = null;
const thunderclouds = (): THREE.ShaderMaterial => (thunder ??= puffMaterial({ dark: '#2a1c58', light: '#9a8ae8', glow: '#a890ff' }, true));

export const cloud: Look = (kit) => {
  const { area, holes, burst, rng } = kit;
  const puffs: Puff[] = [];
  const add = (x: number, y: number, z: number, size: number): void => void puffs.push({ p: new THREE.Vector3(x, y, z), size });
  // Large ones behind, small ones in front and around the openings.
  const [w, h] = [area.w + 9, area.h + 8];
  for (const [step, size, z] of [[4.2, 6.2, -1.6], [3.4, 5.0, -0.4], [3.2, 3.8, 0.7]] as const) {
    for (let y = -h, row = 0; y <= h; y += step * 0.86, row++) {
      for (let x = -w; x <= w; x += step) {
        const [px, py] = [x + rng.range(-1, 1) * step * 0.4 + (row % 2) * step * 0.5, y + rng.range(-1, 1) * step * 0.35];
        // Ragged at the outer edge.
        const far = Math.hypot(px / w, py / h);
        if (far > 1.0 - 0.2 * rng.next() || kit.gap(px, py) < size * 0.2) continue;
        add(px, py, z + rng.range(-0.4, 0.4), size * rng.range(0.8, 1.25) * (1.1 - 0.35 * far));
      }
    }
  }
  for (const hole of holes) {
    outline(hole, 1.05, 18).forEach(([x, y]) => {
      if (kit.gap(x, y) > 0.7) add(x, y, 0.9 + rng.range(-0.3, 0.3), rng.range(1.7, 2.6));
    });
  }
  puffs.sort((a, b) => a.p.z - b.p.z);
  const material = thunderclouds();
  const mesh = new THREE.Mesh(puffGeometry(puffs.length, puffs), material);
  mesh.frustumCulled = false;
  mesh.onBeforeRender = () => {
    const u = material.uniforms as Record<string, THREE.IUniform>;
    (u.uBurst as THREE.IUniform<THREE.Vector4>).value.copy(burst);
    setHoles(u.uHoles as THREE.IUniform<THREE.Vector4[]>, holes);
    material.uniformsNeedUpdate = true;
  };
  mesh.renderOrder = 17;
  kit.group.add(mesh);
  kit.rims('#d8c8ff', 1.35);
};

/** How strongly the clouds flicker (0 in calm mode). */
export function setCloudSpark(value: number): void {
  (thunderclouds().uniforms.uSpark as THREE.IUniform).value = value;
}

const HULL = tones('#a02f68', '#4c2468', '#e07a94');
const ROPE = new THREE.Color('#d8b070');
const LAMP = new THREE.Color('#ffb04a');

export const hull: Look = (kit) => {
  const { area, holes, random, rng } = kit;
  const seed = kit.e.id;
  const skin = new Mesher();
  const gold = new Mesher();
  const glow = new Mesher();
  const [one, two] = kit.tones ?? [HULL[0] as Tone, HULL[1] as Tone];
  const long = area.w + 15;
  const tall = area.h + 8.5;
  // A huge balloon seen from the side: strips of cloth that meet at both ends.
  const wide = (x: number): number => tall * Math.sqrt(Math.max(0, 1 - (x / long) ** 2));
  const outer = (x: number, y: number): number => (1 - Math.sqrt((x / long) ** 2 + (y / tall) ** 2)) * tall;
  const STRIPES = 9;
  const strip = (x: number, y: number): number => (Math.asin(Math.max(-1, Math.min(1, y / Math.max(0.3, wide(x))))) / Math.PI + 0.5) * STRIPES;
  const bulge = (x: number, y: number): number => Math.sqrt(Math.max(0, 1 - (x / long) ** 2 - (y / tall) ** 2)) * 6.4 - 4.4;
  slab(skin, { left: -long, right: long, top: tall, bottom: -tall, w: long, h: tall }, seed, {
    gap: (x, y) => Math.min(kit.gap(x, y), outer(x, y) - 0.05),
    step: 0.7,
    back: -DEEP,
    chunk: 3,
    crisp: true,
    relief: (x, y, gap) => {
      const t = strip(x, y) % 1;
      return bulge(x, y) + 0.4 * Math.sqrt(Math.max(0, 1 - (t * 2 - 1) ** 2)) - lip(Math.min(gap, kit.gap(x, y)), 0.5, 0.4);
    },
    band: (x, y) => Math.min(STRIPES - 1, Math.max(0, Math.floor(strip(x, y)))),
    // Like the meridians and parallels of a globe: four rows for each stripe.
    grid: {
      columns: 93,
      rows: STRIPES * 4 + 1,
      at: (column, row) => {
        const [u, v] = [(column / 92 - 0.5) * Math.PI, (row / (STRIPES * 4) - 0.5) * Math.PI];
        return [long * Math.sin(u), tall * Math.cos(u) * Math.sin(v)];
      },
    },
    tone: (x, y, _z, _gap, band) => {
      const t = Math.min(1, Math.max(0, strip(x, y) - band));
      const seam = smooth(0.1, 0.03, Math.min(t, 1 - t));
      const patch = noise3(Math.floor(x / 4.2) * 2.7 + band, band * 1.9, seed);
      const shade = (0.62 + 0.5 * Math.sin(t * Math.PI)) * (0.6 + 0.5 * smooth(0, 0.8, outer(x, y) / tall)) * (0.86 + 0.24 * smooth(-tall, tall, y)) + 0.1 * noise3(x * 1.2, y * 1.2, 4);
      return blend(band % 2 ? one : two, HULL[2] as Tone, patch * 0.16).multiplyScalar(shade * (1 - 0.3 * seam));
    },
  });
  // Ropes around the balloon, from top to bottom.
  for (let x = -long + 4; x < long - 3; x += 4.6) {
    const rows = 18;
    let run: Point[] = [];
    const flush = (): void => {
      if (run.length > 1) {
        const [mx, my] = run[Math.floor(run.length / 2)] as Point;
        gold.part(mx, my, 1, random());
        gold.tube(run, 0.085, 5, ROPE, { caps: false });
      }
      run = [];
    };
    for (let i = 0; i <= rows; i++) {
      const y = wide(x) * 0.985 * Math.sin((i / rows - 0.5) * Math.PI);
      if (kit.gap(x, y) < 0.8) flush();
      else run.push([x, y, bulge(x, y) + 0.45]);
    }
    flush();
  }
  // Hatches of brass.
  for (const hole of holes) {
    const z = Math.max(DEEP, bulge(hole.x, hole.y) + 0.2);
    kit.hem(gold, hole, 0.32, z, 0.36, BRASS[0] as Tone);
    outline(hole, 0.32, 16).forEach(([x, y]) => {
      gold.part(x, y, z, random());
      gold.lathe([x, y, z + 0.28], [0, 0, 1], [[0, 0.16], [0.12, 0.13], [0.17, 0.001]], 6, BRASS[2] as Tone);
    });
  }
  // Round windows with light.
  for (let i = 0, made = 0; i < 40 && made < 9; i++) {
    const x = rng.range(-area.w - 5, area.w + 5);
    const y = rng.range(-area.h - 1, area.h + 1);
    if (!kit.solid(x, y, 1.8) || outer(x, y) < 2) continue;
    made++;
    const z = bulge(x, y) + 0.5;
    gold.part(x, y, z, random());
    gold.tube(Array.from({ length: 16 }, (_, k): Point => [x + Math.cos((k / 16) * Math.PI * 2) * 0.7, y + Math.sin((k / 16) * Math.PI * 2) * 0.7, z]), 0.17, 7, BRASS[2] as Tone, { closed: true });
    gold.beam([x - 0.66, y, z], [x + 0.66, y, z], 0.08, 0.08, BRASS[1] as Tone, 0.02);
    gold.beam([x, y - 0.66, z], [x, y + 0.66, z], 0.08, 0.08, BRASS[1] as Tone, 0.02);
    glow.part(x, y, z, random());
    glow.lathe([x, y, z - 0.08], [0, 0, 1], [[0, 0.66], [0.1, 0.001]], 14, LAMP);
    kit.light(halo(x, y, z + 0.3, 1.9, '#8a4c20'));
  }
  kit.add(skin, STUFF.canvas());
  kit.add(gold, STUFF.gold());
  kit.add(glow, STUFF.window());
  if (kit.e.brittle) kit.crack(2.4);
  kit.rims('#ffd890', 1.6);
};
