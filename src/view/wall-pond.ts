import * as THREE from 'three';

import { smooth } from '../core/noise';
import type { Hole } from '../game/types';
import type { Assets } from './assets';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from './globals';
import { Mesher, type Point, type Tone, tones } from './mesher';
import { type Area, cracks, outline, type Strip, stretches, strips, STUFF, weakSpot } from './openings';
import { surface } from './surface';
import { blend, type Look } from './wall-kit';

/** Walls by the water: a spider web, and a fence woven of reeds. */

// ------------------------------------------------------------------------------------ web

let silk: THREE.ShaderMaterial | null = null;

/** Threads that never get thinner than a pixel, with drops of dew on them. */
function silkMaterial(): THREE.ShaderMaterial {
  silk ??= new THREE.ShaderMaterial({
    uniforms: { ...shared(), uBurst: { value: new THREE.Vector4(0, 0, -1, 1) } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aLine; attribute vec4 aPiece; uniform float uTime; uniform vec4 uBurst;
      varying vec2 vP; varying float vDrop, vPower, vSeed; varying vec3 vW;
      void main() {
        // aLine: direction of the thread, place across it, half its width (below 0: a drop).
        vec3 p = position;
        float swing = sin(uTime * 1.7 + p.x * 0.35 + p.y * 0.2) * 0.16;
        p.z += swing;
        float t = max(uBurst.z, 0.0);
        vec2 off = aPiece.xy - uBurst.xy;
        float far = length(off), hit = exp(-far * far * 0.02);
        p += vec3(off / (far + 0.6) * (7.0 + 8.0 * aPiece.w), -(9.0 + 16.0 * aPiece.w)) * hit * t + vec3(sin(aPiece.w * 40.0 + t * 5.0), -4.0 * t, 0.0) * t;
        vec4 m = modelViewMatrix * vec4(p, 1.0);
        float pixel = -m.z * 0.0016;
        vDrop = aLine.w < 0.0 ? 1.0 : 0.0;
        float wide = abs(aLine.w);
        vPower = min(1.0, wide / pixel * 1.3) * (1.0 - smoothstep(0.25, 1.0, t));
        wide = max(wide, pixel);
        vSeed = aPiece.w;
        if (vDrop > 0.5) { vP = aLine.xy; m.xy += aLine.xy * wide * 1.6; vPower = 1.0; }
        else {
          vec2 d = normalize((modelViewMatrix * vec4(aLine.xy, 0.0, 0.0)).xy + vec2(1e-5, 0.0));
          vP = vec2(aLine.z, 0.0);
          m.xy += vec2(-d.y, d.x) * aLine.z * wide * 1.7;
        }
        vW = (modelMatrix * vec4(p, 1.0)).xyz;
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying float vDrop, vPower, vSeed; varying vec3 vW;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      void main() {
        vec3 ray = vW - cameraPosition; float d = length(ray); ray /= d;
        vec3 light = uMoonColor * 0.75 + ambientLight(-ray) * 1.6 + vec3(0.3, 0.34, 0.46) + lampLight(vW, -ray) * 0.5 + sparkLight(vW, -ray) * 0.6;
        float a; vec3 c = vec3(0.86, 0.92, 1.0) * light;
        if (vDrop > 0.5) {
          float r = length(vP);
          a = smoothstep(1.0, 0.55, r) * 0.6;
          float twinkle = pow(max(sin(uTime * (1.5 + vSeed * 2.0) + vSeed * 90.0), 0.0), 6.0);
          c = c * 0.7 + vec3(1.3, 1.5, 1.9) * (smoothstep(0.5, 0.0, length(vP - vec2(-0.25, 0.3))) + twinkle * 1.8);
          a = max(a, smoothstep(0.5, 0.0, r) * (0.5 + twinkle));
        } else a = max(1.0 - vP.x * vP.x, 0.0) * 0.95;
        c = mix(c, hazeColor(ray), hazeAmount(cameraPosition, ray, d) * 0.55);
        gl_FragColor = vec4(c + echoLight(vW, -ray), a * vPower);
      }`,
  });
  return silk;
}

class Threads {
  private readonly position: number[] = [];
  private readonly line: number[] = [];
  private readonly piece: number[] = [];
  private readonly index: number[] = [];

  segment(p: Point, q: Point, wide: number, seed: number): void {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const dx = (q[0] - p[0]) / l;
    const dy = (q[1] - p[1]) / l;
    const first = this.position.length / 3;
    for (const [r, s] of [[p, -1], [p, 1], [q, 1], [q, -1]] as const) {
      this.position.push(...r);
      this.line.push(dx, dy, s, wide);
      this.piece.push((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, p[2], seed);
    }
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  drop(p: Point, size: number, seed: number): void {
    const first = this.position.length / 3;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      this.position.push(...p);
      this.line.push(x, y, 0, -size);
      this.piece.push(p[0], p[1], p[2], seed);
    }
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  mesh(burst: THREE.Vector4): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('aLine', new THREE.Float32BufferAttribute(this.line, 4));
    g.setAttribute('aPiece', new THREE.Float32BufferAttribute(this.piece, 4));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    const material = silkMaterial();
    const mesh = new THREE.Mesh(g, material);
    mesh.onBeforeRender = () => {
      (material.uniforms.uBurst as THREE.IUniform<THREE.Vector4>).value.copy(burst);
      material.uniformsNeedUpdate = true;
    };
    mesh.renderOrder = 19;
    return mesh;
  }
}

let film: THREE.ShaderMaterial | null = null;
/** A hint of mist between the threads, so that the web is seen as a wall. */
function veil(area: Area, holes: readonly Hole[], z: number, color: string): THREE.Mesh {
  film ??= new THREE.ShaderMaterial({
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `attribute vec3 color; attribute vec2 aEnd; varying vec3 vC, vW; varying vec2 vP, vEnd; void main() { vC = color; vP = position.xy; vEnd = aEnd; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC, vW; varying vec2 vP, vEnd;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      void main() {
        vec3 ray = vW - cameraPosition; float d = length(ray); ray /= d;
        float n = texture2D(uNoise, vP * 0.05 + uTime * 0.01).r * 0.6 + texture2D(uNoise, vP * 0.16 - uTime * 0.013).g * 0.4;
        vec3 c = vC * (uMoonColor * 0.6 + uAmbientTop * 1.3 + vec3(0.16, 0.18, 0.28)) + lampLight(vW, -ray) * 0.3;
        gl_FragColor = vec4(mix(c, hazeColor(ray), hazeAmount(cameraPosition, ray, d) * 0.7), (0.05 + 0.3 * smoothstep(0.35, 0.8, n)) * smoothstep(1.5, 9.0, d) * smoothstep(1.0, 0.5, length(vP / vEnd)));
      }`,
  });
  const position: number[] = [];
  const index: number[] = [];
  for (const s of strips(area, holes, 5, () => 0.5)) {
    const first = position.length / 3;
    position.push(s.x0, s.low[0], z, s.x1, s.low[1], z, s.x1, s.high[1], z, s.x0, s.high[0], z);
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const tone = new THREE.Color(color);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: position.length / 3 }, () => tone.toArray()).flat(), 3));
  g.setAttribute('aEnd', new THREE.Float32BufferAttribute(Array.from({ length: position.length / 3 }, () => [area.right, area.top]).flat(), 2));
  g.setIndex(index);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, film);
  mesh.renderOrder = 18;
  return mesh;
}

export const web: Look = (kit) => {
  const { area, holes, rng, random, style } = kit;
  const threads = new Threads();
  const hub = weakSpot(area, holes);
  const spokes = 26;
  const reach = Math.hypot(area.w, area.h) + (style.cave ? 14 : 6);
  const free = (x: number, y: number): boolean => kit.gap(x, y) > 0.02;
  // A thread through several points; it is torn where an opening is.
  const thread = (points: readonly Point[], wide: number, dew: number): void => {
    for (let i = 0; i + 1 < points.length; i++) {
      const p = points[i] as Point;
      const q = points[i + 1] as Point;
      const [a, b] = [free(p[0], p[1]), free(q[0], q[1])];
      if (!a && !b) continue;
      let [from, to] = [p, q];
      if (a !== b) {
        // Up to the edge.
        let [low, high] = [0, 1];
        for (let k = 0; k < 7; k++) {
          const t = (low + high) / 2;
          if (free(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) === a) low = t;
          else high = t;
        }
        const cut: Point = [p[0] + (q[0] - p[0]) * low, p[1] + (q[1] - p[1]) * low, p[2] + (q[2] - p[2]) * low];
        if (a) to = cut;
        else from = cut;
      }
      const seed = random();
      threads.segment(from, to, wide, seed);
      const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
      if (random() < dew * long) {
        const t = random();
        threads.drop([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + 0.04], 0.05 + random() * 0.09, seed);
      }
    }
  };
  const angles = Array.from({ length: spokes }, (_, i) => ((i + rng.range(-0.22, 0.22)) / spokes) * Math.PI * 2);
  const at = (angle: number, r: number, sag = 0): Point => [hub.x + Math.cos(angle) * r, hub.y + Math.sin(angle) * r * 0.86 - sag, 0.25 - r * 0.02 + Math.sin(angle * 3 + r * 0.3) * 0.12];
  for (const [i, angle] of angles.entries()) {
    const steps = 18;
    thread(Array.from({ length: steps + 1 }, (_, k) => at(angle, (k / steps) * reach)), i % 4 ? 0.028 : 0.06, 0.35);
  }
  // The spiral hangs through between the spokes.
  let r = 0.55;
  while (r < reach * 0.96) {
    for (let i = 0; i < spokes; i++) {
      const a = angles[i] as number;
      const b = i + 1 < spokes ? (angles[i + 1] as number) : (angles[0] as number) + Math.PI * 2;
      if (r > 3 && random() < 0.06) continue;
      const inner = r + ((i / spokes) * 0.62);
      const points = [0, 0.33, 0.67, 1].map((t) => at(a + (b - a) * t, inner * (1 - 0.075 * Math.sin(t * Math.PI)), 0.03 * inner * Math.sin(t * Math.PI)));
      thread(points, 0.024, 0.8);
    }
    r += 0.62 + r * 0.035;
  }
  // Strong ropes hold it, and one runs around every opening.
  for (const hole of holes) {
    const line = outline(hole, 0.05, 40);
    line.forEach(([x, y], i) => {
      const [p, q] = line[(i + 1) % line.length] as [number, number];
      threads.segment([x, y, 0.3], [p, q, 0.3], 0.055, random());
      if (i % 2 === 0) threads.drop([x, y - 0.05, 0.36], 0.1 + random() * 0.08, random());
    });
  }
  kit.group.add(threads.mesh(kit.burst));
  kit.light(veil({ ...area, left: -area.w - 11, right: area.w + 11, bottom: -area.h - 9, top: area.h + 9 }, holes, 0, '#b8c8ff'));
  kit.light(cracks(hub.x, hub.y, 2.6, 0.5, random()));
  if (kit.assets.has('spider')) {
    const x = hub.x > 0 ? -area.w * 0.62 : area.w * 0.62;
    if (kit.solid(x, area.h * 0.55, 1.4)) {
      const spider = actor(kit.assets, 'spider');
      spider.position.set(x, area.h * 0.55, 0.7);
      kit.light(spider);
      kit.update = (_dt, t) => {
        spider.position.y = area.h * 0.55 + Math.sin(t * 1.1) * 0.35;
        spider.rotation.z = Math.sin(t * 1.7) * 0.12;
      };
    }
  }
  kit.rims('#d8ecff', 0.4);
};

/** A model with the materials of the game. */
function actor(assets: Assets, name: string): THREE.Object3D {
  const object = assets.clone(name);
  object.position.set(0, 0, 0);
  object.traverse((node) => {
    if (node instanceof THREE.Mesh) node.material = surface((node.material as THREE.Material).name.replace(/\.\d+$/, ''));
  });
  return object;
}

// ---------------------------------------------------------------------------------- reeds

const REED = tones('#7f9a52', '#94a85c', '#a8a468', '#6a8a4c', '#b8ac74');

export const reeds: Look = (kit) => {
  const { area, holes, rng, random, style } = kit;
  const stalks = new Mesher();
  const own = kit.tones;
  // Darker than the light at the openings, or they would not be seen in the mist.
  const tone = (): Tone => (own ? blend(own[0], own[1], random()) : (rng.pick(REED) as Tone)).clone().multiplyScalar(0.5 + random() * 0.32);
  const top = area.h + 2.5;
  const wall: Area = { ...area, top };
  const stalk = (s: Strip, z: number, radius: number): void => {
    const x = (s.x0 + s.x1) / 2;
    const low = (s.low[0] + s.low[1]) / 2;
    const free = !s.cutHigh;
    // Loose at the sides, where the wall ends.
    const edge = style.cave ? 0 : smooth(area.w + 3, area.right, Math.abs(x));
    if (random() < edge * 0.75) return;
    const high = (s.high[0] + s.high[1]) / 2 + (free ? rng.range(-0.6, 2.8) - edge * 3 : 0);
    const lean = (free ? rng.range(-0.5, 0.5) : rng.range(-0.05, 0.05)) + edge * rng.range(-1, 1);
    const color = tone();
    const tip = color.clone().lerp(DRY, 0.55);
    const rows = 5;
    stalks.part(x, Math.max(-area.h, Math.min(area.h, (low + high) / 2)), z, random());
    stalks.tube(
      Array.from({ length: rows }, (_, i): Point => {
        const t = i / (rows - 1);
        return [x + lean * t * t, low + (high - low) * t, z + Math.sin(t * 3 + x) * 0.06];
      }),
      (t) => radius * (free ? 1 - 0.6 * t ** 4 : 1), 5, (t) => blend(color, tip, t * t),
    );
    if (free && random() < 0.3) stalks.tube([[x + lean, high - 0.2, z], [x + lean * 1.05, high + 0.35, z], [x + lean * 1.1, high + 1.1, z], [x + lean * 1.12, high + 1.35, z]], (t) => 0.05 + 0.15 * Math.sin(Math.min(1, t * 1.15) * Math.PI), 6, COB);
    // Long leaves.
    if (random() < 0.6) {
      const y = low + (high - low) * rng.range(0.3, 0.92);
      const way = rng.pick([-1, 1]);
      const far = rng.range(1.2, 2.6);
      if (kit.gap(x + way * far, y + 0.4) > 0.4 && kit.gap(x + way * far * 0.6, y) > 0.3) leafBlade(stalks, [x, y, z + 0.16], way, far, color.clone().lerp(FRESH, 0.5));
    }
  };
  // A dark mat behind the stalks: nobody can look or fly through them.
  for (const s of strips({ ...wall, left: -area.w - (style.cave ? 14 : 4.4), right: area.w + (style.cave ? 14 : 4.4), top: area.h + 0.6 }, holes, 1.1, random, 0.3)) {
    const ragged = s.cutHigh ? 0 : rng.range(-0.8, 1.2);
    stalks.part((s.x0 + s.x1) / 2, Math.max(-area.h, Math.min(area.h, (s.low[0] + s.high[0]) / 2)), -0.5, random());
    stalks.board(s.x0, s.x1 + 0.02, s.low, [s.high[0] + ragged, s.high[1] + ragged], -0.42, 0.16, tone().multiplyScalar(0.3), 0.02);
  }
  for (const s of strips(wall, holes, 0.5, random, 0.25)) stalk(s, rng.range(0.0, 0.26), rng.range(0.19, 0.27));
  for (const s of strips(wall, holes, 0.72, random, 0.3)) stalk(s, rng.range(-0.32, -0.12), rng.range(0.17, 0.25));
  // Woven bands hold them together.
  for (let y = -area.h - 1.2; y < area.h + 1.6; y += rng.range(2.3, 2.9)) {
    for (const [from, to] of stretches({ ...wall, left: -area.w - (style.cave ? 12 : 5), right: area.w + (style.cave ? 12 : 5) }, holes, y, 0.12)) {
      const count = Math.max(4, Math.round((to - from) / 0.5));
      for (const [phase, lift] of [[0, 0], [Math.PI, 0.05]] as const) {
        const points = Array.from({ length: count + 1 }, (_, i): Point => {
          const x = from + ((to - from) * i) / count;
          return [x, y + lift + Math.sin(i * 1.05 + phase) * 0.2, 0.42 + Math.cos(i * 1.05 + phase) * 0.12];
        });
        const color = tone().lerp(DRY, 0.75);
        // In pieces, so that it can burst.
        for (let i = 0; i < count; i += 6) {
          const part = points.slice(i, Math.min(count + 1, i + 7));
          if (part.length < 2) continue;
          const [x] = part[Math.floor(part.length / 2)] as Point;
          stalks.part(x, y, 0.2, random());
          stalks.tube(part, 0.17, 6, color, { caps: false });
        }
      }
    }
  }
  // Bundles frame the openings.
  for (const hole of holes) {
    const line = outline(hole, 0.24, 36);
    for (let i = 0; i < line.length; i += 6) {
      const part = Array.from({ length: 7 }, (_, k): Point => {
        const [x, y] = line[(i + k) % line.length] as [number, number];
        return [x, y, 0.42];
      });
      stalks.part((part[3] as Point)[0], (part[3] as Point)[1], 0.3, random());
      stalks.tube(part, 0.24, 7, blend(REED[4] as Tone, REED[1] as Tone, random()).clone(), { caps: false, bump: (_t, a) => 1 + 0.18 * Math.sin(a * 3 + i) });
    }
  }
  kit.add(stalks, STUFF.leaf());
  if (kit.e.brittle) {
    const weak = weakSpot(area, holes);
    kit.light(cracks(weak.x, weak.y, 3, 0.75, random()));
  }
  kit.rims('#e4ffb0', 0.72);
};
const DRY = new THREE.Color('#cdbb86');
const COB = new THREE.Color('#8a4e2c');
const FRESH = new THREE.Color('#8fc060');

function leafBlade(m: Mesher, p: Point, way: number, long: number, tone: Tone): void {
  const rows = 5;
  const first = m.size;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const x = p[0] + way * long * t;
    const y = p[1] + 0.75 * long * t - 0.95 * long * t * t;
    const w = (0.09 + 0.06 * long) * Math.sin(Math.min(1, t + 0.15) * Math.PI) + 0.01;
    m.vertex(x, y - w, p[2] + t * 0.2, 0, 0.3, 0.95, 0, 0, tone, 0.75);
    m.vertex(x, y + w, p[2] + t * 0.2, 0, 0.6, 0.8, 0, 0, tone, 1.1);
    if (i < rows) {
      const q = first + i * 2;
      m.triangle(q, q + 2, q + 1);
      m.triangle(q + 1, q + 2, q + 3);
    }
  }
}
