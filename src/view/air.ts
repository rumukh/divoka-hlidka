import * as THREE from 'three';

import { GLSL_ATMOSPHERE, GLSL_HAZE, GLSL_NOISE, GLSL_SHARED, shared } from './globals';
import { NO_MIRROR } from './scatter';

/** Light shafts, waterfalls, smoke: things made of air and water. */

/** A beam of light with dust in it. Origin at the top, pointing along -Y, length 1. */
export function lightShaft(color: THREE.ColorRepresentation, top: number, bottom: number, length: number, power = 1): THREE.Mesh {
  const geometry = new THREE.CylinderGeometry(top, bottom, length, 40, 1, true);
  geometry.translate(0, -length / 2, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uColor: { value: new THREE.Color(color) }, uPower: { value: power } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vW, vN; varying vec2 vT;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; vT = uv; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; varying vec2 vT;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_HAZE}
      uniform vec3 uColor; uniform float uPower;
      void main() {
        vec3 V = normalize(cameraPosition - vW);
        float soft = pow(abs(dot(normalize(vN), V)), 1.6);
        soft *= pow(1.0 - hazeAmount(cameraPosition, -V, distance(vW, cameraPosition)), 1.4);
        float streaks = 0.45 + 0.55 * texture2D(uNoise, vec2(vT.x * 1.5 + uTime * 0.006, 0.3)).g;
        float dust = 0.55 + 0.45 * noise3(vW * 0.35 + vec3(0.0, uTime * 0.25, uTime * 0.1));
        float fade = smoothstep(0.0, 0.35, vT.y) * smoothstep(1.02, 0.8, vT.y);
        float near = smoothstep(1.0, 12.0, distance(vW, cameraPosition));
        gl_FragColor = vec4(uColor * uPower * soft * streaks * dust * fade * near * 0.5, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 35;
  mesh.userData.own = true;
  return mesh;
}

/** A curtain of falling water, width x height, origin at the top edge, facing +Z. */
export function waterfall(width: number, height: number): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const geometry = new THREE.PlaneGeometry(width, height, 40, 30);
  geometry.translate(0, -height / 2, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uOpen: { value: 0 }, uHole: { value: new THREE.Vector2(0, -height / 2) } },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime; varying vec3 vW; varying vec2 vP;
      void main() {
        vec3 p = position;
        p.z += sin(p.x * 0.9 + uTime * 2.0) * 0.35 + sin(p.y * 0.5 - uTime * 6.0 + p.x) * 0.25;
        vP = p.xy; vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW; varying vec2 vP;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      uniform float uOpen; uniform vec2 uHole;
      void main() {
        float a = texture2D(uNoise, vec2(vP.x * 0.05, vP.y * 0.012 + uTime * 0.42)).g;
        float b = texture2D(uNoise, vec2(vP.x * 0.13 + 0.4, vP.y * 0.02 + uTime * 0.7)).g;
        float c = texture2D(uNoise, vec2(vP.x * 0.31, vP.y * 0.05 + uTime * 1.1)).g;
        float strands = smoothstep(0.32, 0.78, a * 0.5 + b * 0.35 + c * 0.3);
        vec3 light = uMoonColor * 0.75 + vec3(0.1, 0.16, 0.3);
        vec3 col = light * (0.22 + 1.25 * strands * strands);
        // Moonlight from outside shines through.
        col += uHazeMoon * 0.55 * (0.5 + 0.5 * b);
        float hole = length((vP - uHole) * vec2(1.0, 0.9));
        float open = smoothstep(uOpen * 7.0, uOpen * 7.0 + 2.5, hole + c * 2.0);
        float rim = (1.0 - smoothstep(0.0, 1.6, abs(hole - uOpen * 7.0 - 1.0))) * step(0.02, uOpen);
        gl_FragColor = vec4(col + rim * light, (0.42 + 0.5 * strands) * mix(1.0, open, step(0.02, uOpen)));
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 28;
  mesh.userData.own = true;
  return mesh;
}

/** Slowly rolling mist cards near the ground or above water. */
export function mistField(places: readonly { position: THREE.Vector3; size: number }[], color: THREE.ColorRepresentation, power = 0.35): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const data = new Float32Array(places.length * 4);
  const box = new THREE.Box3();
  places.forEach((p, i) => {
    data.set([p.position.x, p.position.y, p.position.z, p.size], i * 4);
    box.expandByPoint(p.position);
  });
  g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(data, 4));
  g.instanceCount = places.length;
  g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  g.boundingSphere.radius += 60;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uColor: { value: new THREE.Color(color) }, uPower: { value: power } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 aPlace; uniform float uTime; uniform vec4 uHaze; varying vec2 vP; varying vec3 vW; varying float vS, vAbove;
      void main() {
        vP = position.xy; vS = fract(aPlace.x * 0.137 + aPlace.z * 0.071);
        vec3 c = aPlace.xyz + vec3(sin(uTime * 0.09 + vS * 9.0) * 4.0, 0.0, cos(uTime * 0.07 + vS * 7.0) * 4.0);
        vec4 m = viewMatrix * vec4(c, 1.0);
        m.xy += position.xy * vec2(aPlace.w, aPlace.w * 0.32);
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vW = c + (right * position.x + up * position.y * 0.32) * aPlace.w;
        vAbove = (vW.y - uHaze.z) / (aPlace.w * 0.16);
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying vec3 vW; varying float vS, vAbove;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      uniform vec3 uColor; uniform float uPower;
      void main() {
        float r = length(vP);
        float n = texture2D(uNoise, vP * 0.22 + vec2(vS + uTime * 0.008, vS * 3.0)).r * 0.6 + texture2D(uNoise, vP * 0.5 - vec2(uTime * 0.012, vS)).g * 0.4;
        float d = distance(vW, cameraPosition);
        float a = smoothstep(1.0, 0.2, r) * smoothstep(0.3, 0.75, n) * uPower * smoothstep(4.0, 24.0, d) * smoothstep(0.0, 1.0, vAbove);
        vec3 dir = normalize(vW - cameraPosition);
        vec3 c = uColor * (0.5 + 2.2 * pow(max(dot(dir, uMoonDir), 0.0), 6.0)) + lampLight(vW, -dir) * 0.35 + sparkLight(vW, -dir) * 0.2;
        gl_FragColor = vec4(c, a * exp(-d * 0.004));
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.renderOrder = 33;
  mesh.layers.set(NO_MIRROR);
  mesh.userData.own = true;
  return mesh;
}
