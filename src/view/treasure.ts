import * as THREE from 'three';

import { gearMaterial } from './gear';
import { label, signMaterial } from './labels';

/** A golden letter of the library: a thick piece of gold, like the type of a printer, with the letter on both sides. */

const WIDE = 0.72;
const DEEP = 0.2;

let body: THREE.BufferGeometry | null = null;
function block(): THREE.BufferGeometry {
  if (body) return body;
  const r = 0.24;
  const shape = new THREE.Shape();
  shape.moveTo(-WIDE + r, -WIDE);
  shape.lineTo(WIDE - r, -WIDE).quadraticCurveTo(WIDE, -WIDE, WIDE, -WIDE + r);
  shape.lineTo(WIDE, WIDE - r).quadraticCurveTo(WIDE, WIDE, WIDE - r, WIDE);
  shape.lineTo(-WIDE + r, WIDE).quadraticCurveTo(-WIDE, WIDE, -WIDE, WIDE - r);
  shape.lineTo(-WIDE, -WIDE + r).quadraticCurveTo(-WIDE, -WIDE, -WIDE + r, -WIDE);
  body = new THREE.ExtrudeGeometry(shape, { depth: DEEP * 2 - 0.16, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 4, curveSegments: 8 });
  body.translate(0, 0, -DEEP + 0.08);
  const n = body.getAttribute('position').count;
  const gold = new THREE.Color('#ffc24a');
  const tone = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) gold.toArray(tone, i * 3);
  body.setAttribute('color', new THREE.BufferAttribute(tone, 3));
  return body;
}

const face = new THREE.PlaneGeometry(1.5, 1.5);

export function goldenLetter(letter: string): THREE.Group {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(block(), gearMaterial('gold', 'actor')));
  const { texture, aspect } = label(letter, 'lantern');
  for (const side of [1, -1]) {
    const material = signMaterial();
    (material.uniforms.tMap as THREE.IUniform).value = texture;
    const sign = new THREE.Mesh(face, material);
    sign.scale.x = aspect;
    sign.position.z = side * (DEEP + 0.015);
    if (side < 0) sign.rotation.y = Math.PI;
    group.add(sign);
  }
  return group;
}
