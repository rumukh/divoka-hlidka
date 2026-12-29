import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Models from files keep their colours as bytes; what is joined has to be of the same kind. */
function plain(shape: THREE.BufferGeometry): void {
  for (const [name, attribute] of Object.entries(shape.attributes)) {
    if (attribute instanceof THREE.BufferAttribute && attribute.array instanceof Float32Array) continue;
    const { count, itemSize } = attribute;
    const values = new Float32Array(count * itemSize);
    for (let i = 0; i < count; i++) for (let k = 0; k < itemSize; k++) values[i * itemSize + k] = attribute.getComponent(i, k);
    shape.setAttribute(name, new THREE.BufferAttribute(values, itemSize));
  }
}

/**
 * Makes one mesh for each material out of many small things that never move. Everything that is built from single boards and stones goes
 * through here: the graphics card draws a hundred thousand triangles at once faster than a hundred meshes.
 */
export function fuse(roots: readonly THREE.Object3D[], origin: THREE.Vector3): THREE.Group {
  const all = new THREE.Group();
  const byKind = new Map<string, { material: THREE.Material; order: number; shapes: THREE.BufferGeometry[] }>();
  const rest: THREE.Object3D[] = [];
  const shift = new THREE.Matrix4().makeTranslation(-origin.x, -origin.y, -origin.z);
  const matrix = new THREE.Matrix4();
  for (const root of roots) {
    root.updateMatrixWorld(true);
    root.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const geometry = node.geometry as THREE.BufferGeometry;
      if (node instanceof THREE.InstancedMesh || geometry instanceof THREE.InstancedBufferGeometry || Array.isArray(node.material)) {
        rest.push(node);
        return;
      }
      const shape = node.userData.own ? geometry : geometry.clone();
      if (!shape.index) shape.setIndex(Array.from({ length: shape.getAttribute('position').count }, (_, i) => i));
      plain(shape);
      shape.applyMatrix4(matrix.multiplyMatrices(shift, node.matrixWorld));
      const material = node.material as THREE.Material;
      const kind = `${material.uuid}|${node.renderOrder}|${Object.entries(shape.attributes).map(([name, { itemSize }]) => name + itemSize).sort().join()}`;
      const found = byKind.get(kind);
      if (found) found.shapes.push(shape);
      else byKind.set(kind, { material, order: node.renderOrder, shapes: [shape] });
    });
  }
  for (const { material, order, shapes } of byKind.values()) {
    const merged = shapes.length > 1 ? mergeGeometries(shapes) : (shapes[0] as THREE.BufferGeometry);
    if (shapes.length > 1) for (const shape of shapes) shape.dispose();
    const mesh = new THREE.Mesh(merged, material);
    mesh.renderOrder = order;
    mesh.userData.own = true;
    all.add(mesh);
  }
  all.position.copy(origin);
  all.updateMatrixWorld(true);
  for (const node of rest) all.attach(node);
  return all;
}
