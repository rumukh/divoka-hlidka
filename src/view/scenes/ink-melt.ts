import * as THREE from 'three';

import type { Assets } from '../assets';
import { materialName, surface } from '../surface';
import { GLSL_POLISH, UNPRINTED } from './ink-print';

/**
 * Models in one piece. A pencil is made of lacquer and brass, a paper boat of five different things, and each of them
 * would be drawn by itself, once more for the mirror image in the ink and once more for the shadow. Here a model is one
 * mesh: every vertex knows what it is made of, and the shader looks up how that shines and what is printed on it.
 */

/** What there is. Its number is in the attribute `aGlow`, which other melted models use for their light. */
const STUFF = ['skin', 'cloth', 'petal', 'cap', 'gold', 'metal', 'glass', 'crystal', 'glow', 'window', 'wood', 'stone', 'plaster', 'roof'] as const;
/** These have textures that repeat, and near by they stay by themselves. */
const TILED: ReadonlySet<string> = new Set(['wood', 'stone', 'plaster', 'roof']);

interface Part {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrix: THREE.Matrix4;
}

const is = (name: (typeof STUFF)[number]): string => `kind == ${STUFF.indexOf(name)}`;

/** The material for all melted models of a variant. It looks like the single materials of that variant do. */
function molten(variant: string): void {
  const material = surface('merged', variant);
  if (material.uniforms.uLookA) return;
  const single = STUFF.map((name) => surface(name, variant));
  const values = (uniform: string): unknown[] => single.map(({ uniforms }) => (uniforms[uniform] as THREE.IUniform).value);
  Object.assign(material.uniforms, { uLookA: { value: values('uFinishA') }, uLookB: { value: values('uFinishB') }, uTints: { value: values('uTint') } });
  for (const name of ['cloth', 'petal'] as const) {
    const { uPrint, uPrintSize } = (single[STUFF.indexOf(name)] as THREE.ShaderMaterial).uniforms;
    if (!uPrint || !uPrintSize) continue;
    material.defines[`PRINT_${name.toUpperCase()}`] = 1;
    Object.assign(material.uniforms, { [`uPrint_${name}`]: uPrint, [`uSize_${name}`]: uPrintSize });
  }
  // Reeds and quills in the wind.
  if (single[0]?.defines.WIND) {
    material.defines.WIND = 1;
    material.uniforms.uLeafy = { value: 0 };
  }
  // Paper is thin and has two sides.
  material.side = THREE.DoubleSide;
  material.vertexShader = material.vertexShader.replace('vC *= instanceColor.rgb;', `if (abs(aGlow - ${STUFF.indexOf('crystal')}.0) < 0.5) vC *= instanceColor.rgb;`);
  material.fragmentShader = material.fragmentShader
    .replace(
      'void main() {',
      /* glsl */ `uniform vec4 uLookA[${STUFF.length}]; uniform vec3 uLookB[${STUFF.length}], uTints[${STUFF.length}];
#ifdef PRINT_CLOTH
uniform sampler2D uPrint_cloth; uniform vec2 uSize_cloth;
#endif
#ifdef PRINT_PETAL
uniform sampler2D uPrint_petal; uniform vec2 uSize_petal;
#endif
void main() {`,
    )
    .replace(
      '#ifdef INSECT_EYE',
      /* glsl */ `int kind = int(vGlow + 0.5);
  f = Look(uLookA[kind].x, uLookA[kind].y, uLookA[kind].z, uLookA[kind].w, uLookB[kind].x, uLookB[kind].y, uLookB[kind].z);
  vec3 tint = uTints[kind];
  color *= tint;
  #ifdef PRINT_CLOTH
    vec2 p1 = vT * uSize_cloth, x1 = dFdx(p1), y1 = dFdy(p1);
    if (${is('cloth')}) color *= gl_FrontFacing ? textureGrad(uPrint_cloth, p1, x1, y1).rgb : ${UNPRINTED};
  #endif
  #ifdef PRINT_PETAL
    vec2 p2 = vT * uSize_petal, x2 = dFdx(p2), y2 = dFdy(p2);
    if (${is('petal')}) color *= gl_FrontFacing ? textureGrad(uPrint_petal, p2, x2, y2).rgb : ${UNPRINTED};
  #endif
  if (${is('crystal')}) {
    // The same cheap look into the glass as in surface.ts.
    vec3 V = normalize(cameraPosition - vW), inside = refract(-V, N, 0.72);
    float n1 = noise3(vLocal * 1.6 + inside * 2.4), n2 = noise3(vLocal * 4.5 - inside * 3.0), face = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.0);
    color = color * (0.55 + 0.9 * n1) + vC * tint * smoothstep(0.62, 0.95, n2) * 0.9;
    f.glow *= 0.55 + 0.9 * n1 + 0.7 * face;
  }
  #ifdef INSECT_EYE`,
    )
    .replace('f.glow = vGlow;', '')
    .replace('lit = mix(lit, vec3(1.6), uFlash);', `float power = ${is('gold')} ? 0.62 : ${is('metal')} ? 0.5 : 0.0;\n  ${GLSL_POLISH}`);
  material.needsUpdate = true;
}

/** All these parts as one mesh. */
function fuse(parts: readonly Part[]): THREE.Mesh {
  const count = parts.reduce((n, { geometry }) => n + geometry.getAttribute('position').count, 0);
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const color = new Float32Array(count * 3).fill(1);
  const uv = new Float32Array(count * 2);
  const kind = new Float32Array(count);
  const index: number[] = [];
  let start = 0;
  for (const { geometry, material, matrix } of parts) {
    const [p, n, c, t] = ['position', 'normal', 'color', 'uv'].map((name) => geometry.getAttribute(name));
    if (!p || !n) continue;
    const turn = normals.getNormalMatrix(matrix);
    const what = Math.max(0, (STUFF as readonly string[]).indexOf(materialName(material)));
    for (let i = 0; i < p.count; i++) {
      const at = start + i;
      v.fromBufferAttribute(p, i).applyMatrix4(matrix).toArray(position, at * 3);
      v.fromBufferAttribute(n, i).applyMatrix3(turn).normalize().toArray(normal, at * 3);
      if (c) color.set([c.getX(i), c.getY(i), c.getZ(i)], at * 3);
      if (t) uv.set([t.getX(i), t.getY(i)], at * 2);
      kind[at] = what;
    }
    const order = geometry.index;
    for (let i = 0; i < (order ? order.count : p.count); i++) index.push(start + (order ? order.getX(i) : i));
    start += p.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aGlow', new THREE.BufferAttribute(kind, 1));
  g.setIndex(index);
  const material = new THREE.MeshBasicMaterial();
  material.name = 'merged';
  return new THREE.Mesh(g, material);
}
const v = new THREE.Vector3();
const normals = new THREE.Matrix3();

const tiled = ({ material }: Part): boolean => TILED.has(materialName(material));

/**
 * Registers a loaded model in one piece and returns its name; what has a texture that repeats stays beside it. With
 * `far` that is melted in as well: from far away nobody sees the grain of wood.
 */
export function melt(assets: Assets, model: string, variant: string, far = false): string {
  molten(variant);
  const parts = assets.parts(model);
  const apart = far ? [] : parts.filter(tiled);
  // Without a texture that repeats there is only one model for near and far.
  const name = `${model}~${far && parts.some(tiled) ? 'far' : 'one'}`;
  if (assets.has(name)) return name;
  const root = new THREE.Group();
  const rest = parts.filter((part) => !apart.includes(part));
  if (rest.length > 0) root.add(fuse(rest));
  for (const { geometry, material, matrix } of apart) {
    const mesh = new THREE.Mesh(geometry, material);
    matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
    root.add(mesh);
  }
  for (const { geometry } of root.children as THREE.Mesh[]) geometry.userData.shared = true;
  assets.register(name, root);
  return name;
}

/** The same for a model that has just been built and exists only once. It gets its materials here, too. */
export function whole(root: THREE.Object3D, variant: string): THREE.Object3D {
  molten(variant);
  root.updateMatrixWorld(true);
  const parts: Part[] = [];
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) parts.push({ geometry: node.geometry as THREE.BufferGeometry, material: node.material as THREE.Material, matrix: node.matrixWorld.clone() });
  });
  const group = new THREE.Group();
  const add = (mesh: THREE.Mesh): void => {
    mesh.material = surface(materialName(mesh.material), variant);
    mesh.userData.own = true;
    group.add(mesh);
  };
  const rest = parts.filter((part) => !tiled(part));
  if (rest.length > 0) add(fuse(rest));
  for (const { geometry, material, matrix } of parts.filter(tiled)) {
    const mesh = new THREE.Mesh(geometry, material);
    matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
    add(mesh);
  }
  return group;
}
