import * as THREE from 'three';

import { G, GLSL_ATMOSPHERE, GLSL_HAZE, GLSL_SHARED, shared } from '../../globals';
import { textures } from '../../surface';

/** The light of the camp: a full moon, warm spots below the lanterns, and the beams of the tower. */

// -------------------------------------------------------------------------------------- the moon

/** A full moon that always stands where one can see it: a little to the right of the way, above the trees. The light itself comes from higher up. */
export class Moon {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly dir = new THREE.Vector3(0, 0.2, -1);

  constructor(size: number) {
    const uniforms = { ...shared(), uAt: { value: this.dir }, uSize: { value: size }, tMoon: { value: textures().moon } };
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        name: 'film',
        uniforms,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `
          uniform vec3 uAt; uniform float uSize; varying vec2 vP; varying vec3 vDir;
          void main() {
            vec3 right = normalize(cross(uAt, vec3(0.0, 1.0, 0.0))), up = cross(right, uAt);
            vP = position.xy * 7.0;
            vDir = uAt + (right * vP.x + up * vP.y) * uSize;
            gl_Position = (projectionMatrix * mat4(mat3(viewMatrix)) * vec4(vDir, 1.0)).xyww;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying vec3 vDir; uniform sampler2D tMoon, uNoise; uniform float uTime;
          void main() {
            float r = length(vP), disc = smoothstep(1.0, 0.965, r);
            float tone = dot(texture2D(tMoon, vP * 0.497 + 0.5).rgb, vec3(0.333));
            vec3 light = mix(vec3(0.66, 0.76, 1.05), vec3(1.3, 1.2, 0.98), smoothstep(0.3, 0.85, tone)) * (0.4 + tone * 1.15) * (0.8 + 0.2 * sqrt(max(1.0 - r * r, 0.0))) * 1.7;
            float edge = smoothstep(7.0, 3.4, r);
            vec3 halo = vec3(0.34, 0.46, 0.86) * (0.85 * exp(-max(r - 1.0, 0.0) * 1.5) + 0.3 * exp(-max(r - 1.0, 0.0) * 0.55)) * edge;
            // Thin clouds drift past it and shine at their edges.
            vec3 d = normalize(vDir);
            vec2 cp = d.xz / (d.y + 0.16);
            float puff = texture2D(uNoise, cp * vec2(0.16, 0.3) + vec2(uTime * 0.0016, 0.21)).r * 0.65 + texture2D(uNoise, cp * vec2(0.5, 0.9) - vec2(uTime * 0.002, 0.0)).g * 0.35;
            float cloud = smoothstep(0.42, 0.68, puff) * edge;
            vec3 silver = vec3(0.5, 0.6, 0.95) * (0.18 + 0.75 * exp(-max(r - 0.6, 0.0) * 0.62));
            vec3 c = mix(halo + light * disc, silver, cloud * (0.72 - 0.3 * disc));
            gl_FragColor = vec4(c, max(disc, cloud * 0.66));
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -900;
    this.mesh.userData.own = true;
  }

  /** `heading` of the way, and where the moon stands from there: to the right and up, in degrees. */
  update(heading: number, right: number, up: number): void {
    const [a, b] = [heading + THREE.MathUtils.degToRad(right), THREE.MathUtils.degToRad(up)];
    this.dir.set(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b));
  }
}

// --------------------------------------------------------------------------- light on the snow

let warm: THREE.ShaderMaterial | null = null;
/** The engine lights only the eight nearest lamps; all others show their light through this. */
const poolMaterial = (): THREE.ShaderMaterial =>
  (warm ??= new THREE.ShaderMaterial({
    name: 'film',
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      attribute float aGlow; varying float vGlow; varying vec3 vW;
      void main() { vGlow = aGlow; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying float vGlow; varying vec3 vW;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      void main() {
        float bumps = 0.72 + 0.56 * texture2D(uNoise, vW.xz * 0.09).r;
        float a = clamp(vGlow * vGlow * (3.0 - 2.0 * vGlow) * bumps, 0.0, 1.0);
        vec3 c = mix(vec3(0.95, 0.36, 0.1), vec3(1.3, 0.86, 0.42), a);
        gl_FragColor = vec4(atmosphere(c, vW, vec3(0.0, 1.0, 0.0)) * a, a * 0.8);
      }`,
  }));

/** A warm spot on the ground. `at` gives a place `right` and `ahead` of its middle, close above the snow. */
export function pool(radius: number, power: number, at: (right: number, ahead: number, out: THREE.Vector3) => THREE.Vector3): THREE.Mesh {
  const RINGS = 4;
  const SIDES = 14;
  const position: number[] = [];
  const glow: number[] = [];
  const index: number[] = [];
  const v = new THREE.Vector3();
  const origin = at(0, 0, new THREE.Vector3()).clone();
  for (let i = 0; i <= RINGS; i++) for (let k = 0; k < SIDES; k++) {
    const r = (radius * i) / RINGS;
    const a = (k / SIDES) * Math.PI * 2;
    at(Math.cos(a) * r, Math.sin(a) * r, v).sub(origin);
    position.push(v.x, v.y + 0.04, v.z);
    glow.push(power * (1 - i / RINGS));
    if (i === RINGS) continue;
    const [p, q] = [i * SIDES + k, i * SIDES + ((k + 1) % SIDES)];
    index.push(p, p + SIDES, q, q, p + SIDES, q + SIDES);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, poolMaterial());
  mesh.position.copy(origin);
  mesh.renderOrder = 1;
  mesh.userData.own = true;
  return mesh;
}

// ------------------------------------------------------------------------------------- the beams

/** The beam of a searchlight, from its lamp to a place. */
export class Beam {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly uniforms;

  /** `wide`: radius at its end. `far`: how much of its light is left there, from 0 to 1. */
  constructor(wide: number, far = 0.25) {
    this.uniforms = { ...shared(), uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3() }, uWide: { value: wide }, uFar: { value: far }, uPower: { value: 1 } };
    this.mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 30, 10, true),
      new THREE.ShaderMaterial({
        name: 'film',
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          uniform vec3 uFrom, uTo; uniform float uWide;
          varying float vT, vEdge, vSeen; varying vec3 vW;
          ${GLSL_SHARED}
          ${GLSL_HAZE}
          void main() {
            float t = position.y + 0.5;
            vec3 axis = normalize(uTo - uFrom), side = normalize(cross(axis, vec3(0.0, 1.0, 0.0))), up = cross(side, axis);
            vec3 n = side * normal.x + up * normal.z;
            vW = mix(uFrom, uTo, t) + n * mix(0.32, uWide, t);
            vT = t;
            float d = distance(vW, cameraPosition);
            vec3 V = (cameraPosition - vW) / d;
            vEdge = abs(dot(n, normalize(V - axis * dot(V, axis) + 1e-5)));
            vSeen = (1.0 - 0.8 * hazeAmount(cameraPosition, -V, d)) * smoothstep(5.0, 30.0, d);
            gl_Position = projectionMatrix * (viewMatrix * vec4(vW, 1.0));
          }`,
        fragmentShader: /* glsl */ `
          varying float vT, vEdge, vSeen; varying vec3 vW; uniform float uTime, uPower, uFar; uniform sampler2D uNoise;
          void main() {
            float t = clamp(vT, 0.0, 1.0);
            float dust = 0.7 + 0.5 * texture2D(uNoise, vW.xz * 0.03 + vW.y * 0.04 + uTime * 0.02).r;
            float a = pow(clamp(vEdge, 0.0, 1.0), 2.2) * mix(0.3, 0.3 * uFar, sqrt(t)) * smoothstep(1.0, 0.8, t) * dust;
            gl_FragColor = vec4(vec3(1.0, 0.9, 0.62) * a * uPower * vSeen, 1.0);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 41;
    this.mesh.userData.own = true;
  }

  aim(from: THREE.Vector3, to: THREE.Vector3): void {
    this.uniforms.uFrom.value.copy(from);
    this.uniforms.uTo.value.copy(to);
  }

  set power(value: number) {
    this.uniforms.uPower.value = value;
    this.mesh.visible = value > 0.02;
  }
}

/** The great lamp of the tower sweeps over the whole camp; it only looks dangerous. */
export class Sweep {
  readonly beam = new Beam(9, 0.12);
  private readonly to = new THREE.Vector3();

  constructor(private readonly lamp: THREE.Vector3) {}

  update(heading: number, visible: boolean): void {
    this.beam.power = visible ? 1.5 : 0;
    if (!visible) return;
    const a = heading + Math.PI + 1.25 * Math.sin(G.uTime.value * 0.24);
    this.beam.aim(this.lamp, this.to.set(Math.sin(a), 0.03 + 0.05 * Math.sin(G.uTime.value * 0.31), -Math.cos(a)).multiplyScalar(120).add(this.lamp));
  }
}
