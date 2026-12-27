import * as THREE from 'three';

import { Random } from '../../core/rng';
import { Mesher, tones } from '../mesher';

/** Crystals that float: spikes in all directions around a middle, as a solid of radius 1. */
export function urchin(seed: number): THREE.BufferGeometry {
  const rng = new Random(`urchin${seed}`);
  const mesher = new Mesher();
  const [root, tip, pale] = tones('#8d6bff', '#ffd9ff', '#ffffff') as [THREE.Color, THREE.Color, THREE.Color];
  const count = 22;
  const axis = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    // Evenly spread over a ball, but not too evenly.
    const y = 1 - ((i + 0.5) / count) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996323;
    axis.set(Math.cos(a) * r, y, Math.sin(a) * r).add(new THREE.Vector3(rng.range(-0.16, 0.16), rng.range(-0.16, 0.16), rng.range(-0.16, 0.16))).normalize();
    const long = i % 3 === 0 ? rng.range(0.98, 1.08) : rng.range(0.72, 0.95);
    mesher.crystal([0, 0, 0], [axis.x, axis.y, axis.z], long, long * rng.range(0.17, 0.24), 6, root, i % 4 === 0 ? pale : tip, rng.range(0, 3), 0.4, 0.9);
  }
  return mesher.geometry();
}
