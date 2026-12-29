import * as THREE from 'three';

import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';

/** Water that falls from the isles and never arrives anywhere: on the way it turns into spray. */

export interface Fall {
  /** Where it leaves the edge. */
  at: THREE.Vector3;
  /** Direction away from the isle, level. */
  out: THREE.Vector3;
  width: number;
  height: number;
}

const COLUMNS = 6;
const ROWS = 20;

const GLSL_WATER = /* glsl */ `
/** x: across in units, y: units below the edge. Bright threads in turquoise water. */
float threads(vec2 p, float seed) {
  float t = uTime + seed * 17.0;
  float a = texture2D(uNoise, vec2(p.x * 0.055 + seed, p.y * 0.0085 - t * 0.21)).g;
  float b = texture2D(uNoise, vec2(p.x * 0.13 + seed * 3.0, p.y * 0.015 - t * 0.33)).g;
  float c = texture2D(uNoise, vec2(p.x * 0.33 - seed, p.y * 0.035 - t * 0.6)).g;
  return smoothstep(0.3, 0.76, a * 0.46 + b * 0.36 + c * 0.32);
}
vec3 water(float bright) {
  vec3 light = uMoonColor * 0.62 + uAmbientTop * 0.8 + vec3(0.1, 0.14, 0.16);
  return mix(vec3(0.05, 0.42, 0.5), vec3(0.86, 1.0, 0.98), bright) * light * (0.75 + 0.75 * bright);
}`;

/** All falls of a scenery in one draw call. */
export function cascades(falls: readonly Fall[]): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  const grid: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= ROWS; j++) {
    for (let i = 0; i <= COLUMNS; i++) {
      grid.push((i / COLUMNS) * 2 - 1, (j / ROWS) ** 1.3, 0);
      if (i < COLUMNS && j < ROWS) {
        const a = j * (COLUMNS + 1) + i;
        index.push(a, a + COLUMNS + 1, a + 1, a + 1, a + COLUMNS + 1, a + COLUMNS + 2);
      }
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
  g.setIndex(index);
  const place = new Float32Array(falls.length * 4);
  const shape = new Float32Array(falls.length * 4);
  const box = new THREE.Box3();
  falls.forEach((f, i) => {
    place.set([f.at.x, f.at.y, f.at.z, (i * 0.618) % 1], i * 4);
    shape.set([f.out.x, f.out.z, f.width, f.height], i * 4);
    box.expandByPoint(f.at);
  });
  g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(place, 4));
  g.setAttribute('aShape', new THREE.InstancedBufferAttribute(shape, 4));
  g.instanceCount = falls.length;
  g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  g.boundingSphere.radius += 90;
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: shared(),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aPlace, aShape; uniform float uTime;
        varying vec3 vW; varying vec4 vP;
        void main() {
          float v = position.y, down = v * aShape.w;
          vec3 fore = vec3(aShape.x, 0.0, aShape.y), side = vec3(aShape.y, 0.0, -aShape.x);
          float wide = aShape.z * (1.0 + 0.7 * v);
          vec3 p = aPlace.xyz + side * position.x * wide + fore * (1.15 * sqrt(down) * (1.0 - 0.18 * position.x * position.x) - 0.5);
          p.y -= down - 0.12;
          p += (side * sin(uTime * 0.9 + down * 0.13 + aPlace.w * 9.0) + fore * sin(uTime * 1.3 + down * 0.21)) * 0.055 * down * 0.4;
          vW = p; vP = vec4(position.x, down, v, aPlace.w);
          gl_Position = projectionMatrix * (viewMatrix * vec4(p, 1.0));
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW; varying vec4 vP;
        ${GLSL_SHARED}
        ${GLSL_NOISE}
        ${GLSL_ATMOSPHERE}
        ${GLSL_WATER}
        void main() {
          float bright = threads(vec2(vP.x * 1.6, vP.y), vP.w);
          float spray = smoothstep(0.15, 0.95, vP.z);
          float edge = smoothstep(1.0, 0.62, abs(vP.x) + (0.5 - bright) * 0.55 * (0.4 + vP.z));
          float a = edge * mix(0.62 + 0.38 * bright, bright * 0.85, spray) * (1.0 - spray * spray) * smoothstep(470.0, 380.0, distance(vW, cameraPosition));
          if (a < 0.01) discard;
          vec3 c = mix(water(bright), vec3(0.9, 0.97, 1.0) * (uMoonColor * 0.5 + uAmbientTop * 0.9 + 0.12), spray * 0.7);
          gl_FragColor = vec4(atmosphere(c, vW, normalize(cameraPosition - vW)), a);
        }`,
    }),
  );
  mesh.renderOrder = 13;
  mesh.userData.own = true;
  return mesh;
}

let columnMaterial: THREE.ShaderMaterial | null = null;
const columns = new Map<string, THREE.BufferGeometry>();
/** Over so many units at its lower end a column turns to spray. */
const SPRAY = 13;

/**
 * A column of falling water to fly around. Its edges are white with foam, because they are what hurts. From
 * `top` down to `bottom`, where it has turned to spray.
 */
export function waterColumn(radius: number, top: number, bottom: number): THREE.Mesh {
  const key = `${radius}|${top.toFixed(1)}|${bottom.toFixed(1)}`;
  let geometry = columns.get(key);
  if (!geometry) {
    geometry = new THREE.CylinderGeometry(radius, radius * 0.94, top - bottom, 20, 22, true);
    geometry.translate(0, (top + bottom) / 2, 0);
    const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
    const above = new Float32Array(uv.count);
    for (let i = 0; i < uv.count; i++) {
      above[i] = uv.getY(i) * (top - bottom);
      uv.setXY(i, uv.getX(i) * radius * 6.28, (1 - uv.getY(i)) * (top - bottom));
    }
    geometry.setAttribute('aAbove', new THREE.BufferAttribute(above, 1));
    geometry.userData.shared = true;
    columns.set(key, geometry);
  }
  columnMaterial ??= new THREE.ShaderMaterial({
    uniforms: shared(),
    transparent: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aAbove; uniform float uTime; varying vec3 vW, vN; varying vec2 vT; varying float vSpray;
      void main() {
        vec3 p = position;
        vSpray = smoothstep(${SPRAY.toFixed(1)}, 0.0, aAbove);
        p.xz *= 1.0 + 0.05 * sin(uTime * 7.0 - position.y * 0.9 + uv.x * 2.0) + 0.03 * sin(uTime * 11.0 - position.y * 1.7) + 0.45 * vSpray * vSpray;
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz; vN = mat3(modelMatrix) * normal; vT = uv;
        gl_Position = projectionMatrix * (viewMatrix * w);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; varying vec2 vT; varying float vSpray;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_ATMOSPHERE}
      ${GLSL_WATER}
      void main() {
        vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
        float facing = abs(dot(N, V));
        float bright = threads(vT, 0.3);
        float foam = smoothstep(0.62, 0.18, facing + (bright - 0.5) * 0.35) * (1.0 - vSpray);
        vec3 c = water(max(bright * 0.85, foam));
        c += vec3(0.7, 0.95, 1.0) * foam * 0.4 + sparkLight(vW, N) * 0.5;
        c = mix(c, vec3(0.9, 0.97, 1.0) * (uMoonColor * 0.5 + uAmbientTop * 0.9 + 0.12), vSpray * 0.6);
        float a = (gl_FrontFacing ? 0.8 : 0.35) + 0.2 * max(bright, foam);
        a *= smoothstep(0.0, 1.2, vT.y);
        // The gaps between the threads open first, then the threads themselves are gone, and the round sides before the middle.
        a *= 1.0 - smoothstep(bright - 0.3, bright + 0.3, vSpray * 1.35);
        a *= mix(1.0, smoothstep(0.0, 0.75, facing), vSpray);
        if (a < 0.01) discard;
        gl_FragColor = vec4(atmosphere(c, vW, N), a);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, columnMaterial);
  mesh.renderOrder = 16;
  return mesh;
}
