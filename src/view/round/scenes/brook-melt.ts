import * as THREE from 'three';

import { join } from '../shapes';

/** Many small things that never move as few large ones: one mesh for each surface. */

const NAMES = ['position', 'normal', 'uv', 'color'] as const;

/** The same shape with exactly those four attributes and an index, moved to where it stands. */
function plain(source: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const count = source.getAttribute('position').count;
  for (const name of NAMES) {
    const found = source.getAttribute(name);
    const size = name === 'uv' ? 2 : 3;
    const values = new Float32Array(count * size).fill(name === 'color' ? 1 : 0);
    if (found) for (let i = 0; i < count; i++) for (let k = 0; k < size; k++) values[i * size + k] = found.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(values, size));
  }
  const index = source.getIndex();
  g.setIndex(index ? [...index.array] : Array.from({ length: count }, (_, i) => i));
  return g.applyMatrix4(matrix);
}

/** Joins everything in these groups. What has a material of its own stays as it is. */
export function melt(roots: readonly THREE.Object3D[], origin: THREE.Vector3): THREE.Group {
  const all = new THREE.Group();
  all.position.copy(origin);
  const shift = new THREE.Matrix4().makeTranslation(-origin.x, -origin.y, -origin.z);
  const lists = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const root of roots) {
    root.updateMatrixWorld(true);
    root.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const matrix = shift.clone().multiply(node.matrixWorld);
      const material = node.material as THREE.Material;
      if (node instanceof THREE.InstancedMesh || node.renderOrder > 0) {
        const copy = node.clone();
        copy.geometry = (node.geometry as THREE.BufferGeometry).clone();
        matrix.decompose(copy.position, copy.quaternion, copy.scale);
        all.add(copy);
        return;
      }
      const list = lists.get(material) ?? [];
      list.push(plain(node.geometry as THREE.BufferGeometry, matrix));
      lists.set(material, list);
    });
  }
  for (const [material, list] of lists) {
    const mesh = new THREE.Mesh(join(list), material);
    mesh.userData.own = true;
    all.add(mesh);
  }
  return all;
}
