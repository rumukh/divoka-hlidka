import * as THREE from 'three';

import { fbm } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Land } from '../../round/land';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import { NO_MIRROR } from '../scatter';
import { GLSL_CLEARING, textures } from '../surface';
import { Water } from '../water';

/**
 * Ice: frozen puddles, floes, waterfalls and whole lakes. One looks into it: cracks and bubbles lie at different depths, its sides shine
 * blue-green, snow dust lies on it, and a lake mirrors the trees.
 */

// ---------------------------------------------------------------------------------------- the texture

let drawn: THREE.CanvasTexture | null = null;

/** Red: cracks, green: bubbles, blue: scratches of skates. It can be repeated. */
function lines(): THREE.CanvasTexture {
  if (drawn) return drawn;
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.fillStyle = '#000';
  c.fillRect(0, 0, size, size);
  c.globalCompositeOperation = 'lighter';
  c.lineCap = c.lineJoin = 'round';
  const random = new Random('ice');
  // Whatever leaves the picture on one side comes in on the other one.
  const everywhere = (draw: () => void): void => {
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      c.save();
      c.translate(dx, dy);
      draw();
      c.restore();
    }
  };
  const crack = (x: number, y: number, turn: number, long: number, wide: number, power: number): void => {
    const points: [number, number][] = [[x, y]];
    let [px, py, a] = [x, y, turn];
    const branches: [number, number, number, number][] = [];
    for (let run = 0; run < long; ) {
      const step = random.range(14, 46);
      a += random.range(-0.3, 0.3);
      px += Math.cos(a) * step;
      py += Math.sin(a) * step;
      run += step;
      points.push([px, py]);
      if (wide > 0.8 && random.next() < 0.3) branches.push([px, py, a + random.pick([-1, 1]) * random.range(0.5, 1.2), long * random.range(0.15, 0.4)]);
    }
    everywhere(() => {
      for (const [w, share] of [[wide * 3.4, 0.22], [wide, 1]] as const) {
        c.strokeStyle = `rgba(255,0,0,${(power * share).toFixed(3)})`;
        c.lineWidth = w;
        c.beginPath();
        points.forEach(([qx, qy], i) => (i === 0 ? c.moveTo(qx, qy) : c.lineTo(qx, qy)));
        c.stroke();
      }
    });
    for (const [bx, by, b, far] of branches) crack(bx, by, b, far, wide * 0.55, power * 0.75);
  };
  for (let i = 0; i < 9; i++) crack(random.range(0, size), random.range(0, size), random.range(0, 6.28), random.range(500, 1300), random.range(1.3, 2.6), random.range(0.6, 1));
  for (let i = 0; i < 16; i++) crack(random.range(0, size), random.range(0, size), random.range(0, 6.28), random.range(90, 300), 0.8, 0.5);
  for (let i = 0; i < 300; i++) {
    const [x, y] = [random.range(0, size), random.range(0, size)];
    const r = random.range(1.5, 9) * (random.next() < 0.1 ? 2.4 : 1);
    const power = random.range(0.25, 0.8);
    everywhere(() => {
      const g = c.createRadialGradient(x, y, r * 0.2, x, y, r);
      g.addColorStop(0, `rgba(0,255,0,${(power * 0.5).toFixed(3)})`);
      g.addColorStop(0.8, `rgba(0,255,0,${power.toFixed(3)})`);
      g.addColorStop(1, 'rgba(0,255,0,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
    });
  }
  for (let i = 0; i < 46; i++) {
    const [x, y, r, a] = [random.range(0, size), random.range(0, size), random.range(90, 420), random.range(0, 6.28)];
    everywhere(() => {
      c.strokeStyle = `rgba(0,0,255,${random.range(0.3, 0.75).toFixed(3)})`;
      c.lineWidth = random.range(0.8, 2);
      c.beginPath();
      c.arc(x, y, r, a, a + random.range(0.4, 1.5));
      c.stroke();
    });
  }
  drawn = new THREE.CanvasTexture(canvas);
  drawn.wrapS = drawn.wrapT = THREE.RepeatWrapping;
  drawn.colorSpace = THREE.NoColorSpace;
  drawn.anisotropy = 8;
  return drawn;
}

// --------------------------------------------------------------------------------------- the material

export interface IceLook {
  deep: THREE.ColorRepresentation;
  shallow: THREE.ColorRepresentation;
  /** How much snow dust lies on it, 0 to 1. */
  dust: number;
  /** How many tracks of skates. */
  skates: number;
}

export const ICE: IceLook = { deep: '#14508c', shallow: '#6fc4e6', dust: 0.4, skates: 0.3 };

export interface IceOptions extends Partial<IceLook> {
  /** Water whose mirror image is used; without it only the sky is mirrored. */
  mirror?: Water;
  /** It dissolves when it is between the camera and her. */
  clear?: boolean;
}

/**
 * The material. Vertex colours: red = how white it is (snow, thick bubbly ice), green = shade, blue = light from inside. `aDepth` (only with
 * a mirror): how far it is to the shore.
 */
export function iceMaterial(o: IceOptions = {}): THREE.ShaderMaterial {
  const { deep, shallow, dust, skates, mirror, clear = false } = { ...ICE, ...o };
  const from = mirror?.mesh.material.uniforms as Record<string, THREE.IUniform> | undefined;
  return new THREE.ShaderMaterial({
    name: 'ice',
    defines: { ...(mirror ? { MIRROR: 1 } : {}), ...(clear ? { CLEARING: 1 } : {}) },
    uniforms: {
      ...shared(),
      tLines: { value: lines() },
      tWave: { value: textures().water },
      uDeep: { value: new THREE.Color(deep) },
      uShallow: { value: new THREE.Color(shallow) },
      uDust: { value: dust },
      uSkates: { value: skates },
      ...(from ? { tMirror: from.tMirror as THREE.IUniform, uMirror: from.uMirror as THREE.IUniform, uMirrorMatrix: from.uMirrorMatrix as THREE.IUniform } : {}),
    },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      varying vec3 vW, vN, vC;
      #ifdef MIRROR
        attribute float aDepth; varying float vDepth; varying vec4 vM; uniform mat4 uMirrorMatrix;
      #endif
      void main() {
        vec4 p = vec4(position, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        vec4 w = modelMatrix * p;
        vW = w.xyz; vN = mat3(modelMatrix) * n; vC = color;
        #ifdef MIRROR
          vDepth = aDepth; vM = uMirrorMatrix * w;
        #endif
        gl_Position = projectionMatrix * (viewMatrix * w);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN, vC;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_ATMOSPHERE}
      ${clear ? GLSL_CLEARING : ''}
      uniform sampler2D tLines, tWave; uniform vec3 uDeep, uShallow; uniform float uDust, uSkates;
      #ifdef MIRROR
        varying float vDepth; varying vec4 vM; uniform sampler2D tMirror; uniform float uMirror;
      #endif
      void main() {
        #ifdef CLEARING
          clearing(vW);
        #endif
        vec3 ray = vW - cameraPosition;
        float dist = length(ray);
        vec3 V = -ray / dist, N = normalize(vN + vec3(0.0, 1e-5, 0.0));
        if (dot(N, V) < 0.0) N = -N;
        float up = smoothstep(0.35, 0.8, N.y), calm = exp(-dist * 0.012);
        // On a side the texture stands upright.
        vec2 at = mix(vec2(vW.x + vW.z, vW.y * 1.4), vW.xz, step(0.5, up));
        vec3 wave = texture2D(tWave, at * 0.028).xyz * 2.0 - 1.0;
        vec3 M = normalize(N + vec3(wave.x, 0.0, wave.y) * (0.035 * exp(-dist * 0.02) + 0.12 * (1.0 - up)));
        // One looks into it: what lies deeper moves against what is on top.
        vec3 inside = refract(-V, N, 0.76);
        vec2 slide = up > 0.5 ? inside.xz / max(-inside.y, 0.35) : vec2(0.0);
        vec3 top = texture2D(tLines, at * 0.045).rgb;
        vec3 mid = texture2D(tLines, (at + slide * 0.7) * 0.031 + 0.31).rgb;
        vec3 low = texture2D(tLines, (at + slide * 2.2) * 0.022 + 0.67).rgb;
        float cloudy = texture2D(uNoise, (at + slide) * 0.021).r;
        float shadow = moonShadow(vW, N);
        vec3 sun = uMoonColor * shadow;
        float facing = max(dot(N, uMoonDir), 0.0);
        vec3 light = ambientLight(N) * 1.55 + sun * (0.25 + 0.75 * facing) + lampLight(vW, N) * 0.6;
        // The ice itself: deep blue, lighter where it is cloudy, blue-green light at the sides.
        vec3 body = mix(uDeep, uShallow, smoothstep(0.3, 0.75, cloudy) * 0.55 + (1.0 - up) * 0.75 + vC.b * 0.6);
        body = body * light * 0.75 + uShallow * (vC.b + (1.0 - up) * 0.35) * (uAmbientTop * 0.5 + sun * 0.3);
        body += (uAmbientTop * 0.55 + sun * 0.28) * (low.r * 0.3 + mid.r * 0.5 + mid.g * 0.28 + low.g * 0.12) * (0.35 + 0.65 * calm);
        // What it mirrors.
        float fresnel = 0.05 + 0.95 * pow(1.0 - clamp(dot(M, V), 0.0, 1.0), 4.0);
        vec3 R = reflect(-V, M);
        vec3 sky = hazeColor(vec3(R.x, abs(R.y), R.z)) * 1.15;
        #ifdef MIRROR
          if (uMirror > 0.5) {
            vec2 m = vM.xy / vM.w + wave.xy * vec2(0.012, 0.02) * calm;
            sky = texture2D(tMirror, clamp(m, 0.002, 0.998)).rgb;
            // The sun breaks into a path of glints.
            float burn = smoothstep(0.75, 1.5, dot(sky, vec3(0.333))), chip = texture2D(uNoise, vW.xz * vec2(0.21, 0.23)).g * texture2D(uNoise, vW.zx * 0.057).r;
            sky *= 1.0 - burn * (0.62 - 0.75 * smoothstep(0.26, 0.42, chip));
          }
        #endif
        vec3 c = mix(body, sky, fresnel * (0.55 + 0.45 * up));
        // Fine lines on its surface, dust of snow, and the sun.
        vec3 white = vec3(0.9, 0.94, 1.0) * (ambientLight(N) * 1.55 + uMoonColor * 1.5 * facing * shadow);
        // The wind lays it in long streaks.
        vec2 blown = vec2(vW.x * 0.86 + vW.z * 0.51, vW.z * 0.86 - vW.x * 0.51);
        float dust = texture2D(uNoise, blown * vec2(0.009, 0.026)).r * 0.6 + texture2D(uNoise, blown * vec2(0.05, 0.13)).g * 0.28 + texture2D(uNoise, vW.xz * 0.6).r * 0.12;
        float snow = smoothstep(0.86 - uDust, 1.08 - uDust, dust) * up;
        #ifdef MIRROR
          snow = max(snow, smoothstep(0.95, 0.1, vDepth + (dust - 0.5) * 1.1));
        #endif
        snow = max(snow, vC.r * smoothstep(0.25, 0.6, vC.r + (dust - 0.5) * 0.6));
        c = mix(c, white * 0.8, clamp(top.r * 0.62 + top.b * uSkates, 0.0, 0.8) * (0.25 + 0.75 * calm) * up);
        c = mix(c, white, snow * 0.92);
        vec3 H = normalize(uMoonDir + V);
        // The sun lies on it as a path of single glints.
        vec3 fine = texture2D(tWave, at * 0.37).xyz * 2.0 - 1.0;
        float glint = pow(max(dot(normalize(M + vec3(fine.x, 0.0, fine.y) * 0.16 * up), H), 0.0), 420.0) * 3.4 + pow(max(dot(M, H), 0.0), 40.0) * 0.07;
        c += uMoonColor * glint * shadow * (1.0 - snow);
        float star = step(0.93, hash13(floor(vW * 6.0))) * pow(max(sin(hash13(floor(vW * 6.0) + 3.0) * 80.0 + dot(V, hash33(floor(vW * 6.0)) * 40.0)), 0.0), 40.0);
        c += uMoonColor * star * smoothstep(0.4, 0.1, length(fract(vW * 6.0) - 0.5)) * smoothstep(26.0, 6.0, dist) * 1.6;
        c *= mix(0.55, 1.0, vC.g);
        gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
      }`,
  });
}

let plain: THREE.ShaderMaterial | null = null;
/** The material of single pieces: puddles, floes, icicles. */
export const pieceOfIce = (): THREE.ShaderMaterial => (plain ??= iceMaterial({ clear: true, dust: 0.36 }));

/** A mesh of ice. Its colours: see `iceMaterial`. */
export function ice(geometry: THREE.BufferGeometry, material: THREE.ShaderMaterial = pieceOfIce()): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.own = true;
  return mesh;
}

// -------------------------------------------------------------------------------------------- a lake

export interface LakeOptions {
  from: number;
  to: number;
  /** World height of the ice. */
  level: number;
  /** Open channels across the whole lake, in way positions. */
  channels: readonly { from: number; to: number }[];
  /** Holes in the ice: in the script they have straight edges, here they are round. */
  holes: readonly { from: number; to: number; left: number; right: number }[];
  /** World height of the country at a place, for the shores. */
  height(s: number, x: number): number;
  mirror: number;
  look?: Partial<IceLook>;
  /** How far it reaches to each side of the way. */
  wide?: number;
}

const ACROSS = [0, 2.5, 5, 7.5, 10, 12.5, 15, 17.5, 20.5, 24, 28, 33, 39, 46, 55, 66, 80, 97, 118, 145, 180] as const;
/** Thickness of the ice at an edge. */
const THICK = 0.75;

/** The ice of a lake. It lies in world space; the shores are wherever the country is higher. */
export class Lake {
  readonly group = new THREE.Group();
  private readonly water: Water;

  constructor(land: Land, o: LakeOptions) {
    const { from, to, level, channels, holes, mirror, wide = 180, look = {} } = o;
    const { path } = land;
    const columns = [...ACROSS.filter((x) => x <= wide).map((x) => -x).reverse(), ...ACROSS.filter((x) => x > 0 && x <= wide)];
    // Between the channels there are fields of ice. Far from the way their edges wind.
    const edges = [from, ...channels.flatMap((channel) => [channel.from, channel.to]), to];
    const bend = (x: number, k: number): number => {
      const out = Math.max(0, Math.abs(x) - 17);
      return fbm(x * 0.035, k * 3.7, 0, 3) * Math.min(11, out * 0.35) + fbm(x * 0.6, k * 9.1, 5, 2) * 0.35;
    };
    const position: number[] = [];
    const color: number[] = [];
    const depth: number[] = [];
    const index: number[] = [];
    const sidePosition: number[] = [];
    const sideColor: number[] = [];
    const sideNormal: number[] = [];
    const sideIndex: number[] = [];
    const v = new THREE.Vector3();
    const w = new THREE.Vector3();
    for (let k = 0; k < edges.length; k += 2) {
      const [a, b] = [edges[k] as number, edges[k + 1] as number];
      const rows = Math.max(2, Math.ceil((b - a) / 4));
      const first = position.length / 3;
      const at = (x: number, t: number): number => {
        const low = k === 0 ? a : a + bend(x, k);
        const high = k + 2 >= edges.length ? b : b + bend(x, k + 1);
        return low + (high - low) * t;
      };
      for (let j = 0; j <= rows; j++) for (const x of columns) {
        const s = at(x, j / rows);
        path.point(s, x, 0, v);
        position.push(v.x, level, v.z);
        const rim = (j === 0 && k > 0) || (j === rows && k + 2 < edges.length);
        color.push(rim ? 0.6 : 0, 1, rim ? 0.6 : 0.05);
        depth.push(level - o.height(s, x));
      }
      const n = columns.length;
      for (let j = 0; j < rows; j++) for (let i = 0; i < n - 1; i++) {
        const q = first + j * n + i;
        index.push(q, q + 1, q + n, q + 1, q + n + 1, q + n);
      }
      // Where the ice has broken one sees how thick it is.
      for (const [t, open] of [[0, k > 0], [1, k + 2 < edges.length]] as const) {
        if (!open) continue;
        const start = sidePosition.length / 3;
        columns.forEach((x, i) => {
          const s = at(x, t);
          path.point(s, x, 0, v);
          path.point(s + (t === 0 ? -1 : 1), x, 0, w);
          w.sub(v).normalize();
          for (const y of [level, level - THICK]) {
            sidePosition.push(v.x, y, v.z);
            sideNormal.push(w.x, 0, w.z);
            sideColor.push(0, y < level ? 0.5 : 1, y < level ? 0.25 : 0.9);
          }
          if (i > 0) {
            const q = start + i * 2;
            if (t === 0) sideIndex.push(q - 2, q - 1, q, q, q - 1, q + 1);
            else sideIndex.push(q - 2, q, q - 1, q, q + 1, q - 1);
          }
        });
      }
    }
    const sheet = new THREE.BufferGeometry();
    sheet.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    sheet.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    sheet.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    sheet.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
    sheet.setIndex(index);
    sheet.computeBoundingSphere();
    this.water = new Water(sheet, level, undefined, mirror);
    const material = iceMaterial({ ...look, mirror: this.water });
    this.cut(material, land, holes, level);
    this.water.mesh.material.dispose();
    this.water.mesh.material = material;
    this.water.mesh.userData.own = true;
    this.group.add(this.water.mesh);
    if (sidePosition.length > 0) {
      const sides = new THREE.BufferGeometry();
      sides.setAttribute('position', new THREE.Float32BufferAttribute(sidePosition, 3));
      sides.setAttribute('normal', new THREE.Float32BufferAttribute(sideNormal, 3));
      sides.setAttribute('color', new THREE.Float32BufferAttribute(sideColor, 3));
      sides.setIndex(sideIndex);
      const mesh = ice(sides, iceMaterial({ ...look }));
      (mesh.material as THREE.ShaderMaterial).side = THREE.DoubleSide;
      mesh.layers.set(NO_MIRROR);
      this.group.add(mesh);
    }
  }

  /** Round holes with a rim. */
  private cut(material: THREE.ShaderMaterial, land: Land, holes: LakeOptions['holes'], level: number): void {
    if (holes.length === 0) return;
    const v = new THREE.Vector3();
    const places = holes.map(({ from, to, left, right }) => {
      land.path.point((from + to) / 2, (left + right) / 2, 0, v);
      return new THREE.Vector3(v.x, v.z, Math.min(to - from, right - left) / 2 + 0.25);
    });
    material.uniforms.uHoles = { value: places };
    material.fragmentShader = material.fragmentShader
      .replace('void main() {', `uniform vec3 uHoles[${places.length}];\nvoid main() {\n  float rim = 9.0;\n  for (int i = 0; i < ${places.length}; i++) {\n    vec2 away = vW.xz - uHoles[i].xy;\n    float a = atan(away.y, away.x);\n    rim = min(rim, length(away) - uHoles[i].z * (1.0 + 0.05 * sin(a * 3.0 + float(i)) + 0.03 * sin(a * 7.0)));\n  }\n  if (rim < 0.0) discard;`)
      .replace('c *= mix(0.55, 1.0, vC.g);', 'c = mix(c, white * 0.9, smoothstep(0.5, 0.1, rim) * 0.8);\n        c *= mix(0.55, 1.0, vC.g);');
    for (const { x, y, z: r } of places) {
      const ring = new THREE.CylinderGeometry(r, r * 0.94, THICK, 28, 1, true);
      const color = new Float32Array(ring.getAttribute('position').count * 3);
      const p = ring.getAttribute('position');
      for (let i = 0; i < p.count; i++) color.set([0, p.getY(i) > 0 ? 1 : 0.5, p.getY(i) > 0 ? 0.9 : 0.3], i * 3);
      ring.setAttribute('color', new THREE.BufferAttribute(color, 3));
      const mesh = ice(ring, iceMaterial());
      (mesh.material as THREE.ShaderMaterial).side = THREE.BackSide;
      mesh.position.set(x, level - THICK / 2, y);
      this.group.add(mesh);
    }
  }

  /** Draws what it mirrors. Call before the main picture. */
  mirror(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    if (this.group.visible) this.water.mirror(renderer, scene, camera);
  }

  dispose(): void {
    this.water.dispose();
  }
}
