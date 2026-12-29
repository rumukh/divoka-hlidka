import * as THREE from 'three';

import { fbm, noise3, smooth } from '../../core/noise';
import type { Frame } from '../../core/path';
import type { Entity } from '../../game/types';
import { G, GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import { Mesher, type Point, type Tone, tones } from '../mesher';
import { cracks, GLSL_HOLES, gapOfAll, holeUniform, outline, rims, setHoles, weakSpot } from '../openings';
import { surface } from '../surface';
import { halo, lip, ragged, slab, WallKit } from '../wall-kit';
import type { Assets } from '../assets';
import { curtain } from './ink-flow';
import { brassRing, clips, gable } from './ink-kit';
import { whole } from './ink-melt';
import { books, mirrored, polish } from './ink-print';
import { build } from './town-kit';

/**
 * Walls with openings along the river of ink: curtains of ink with doors in them, a template of green plastic, sheets
 * of blotting paper, and the neck of a bottle in a dam of sealing wax. In their own space X is right, Y up, Z towards
 * the player, and the middle of the way is the origin.
 */

/** Light in the doors of the falls: `ink.falls` says that this is where one has to go. */
const WARM = '#ffd08a';

/** None of these walls is simply gone when somebody bursts through it: it stays, with a hole where he was. */
export interface Wall {
  group: THREE.Group;
  /** He has burst through it at this place. */
  burst(x: number, y: number): void;
  /** For every picture: how far it is in front of him, and the time that has passed. */
  step?(ahead: number, dt: number): void;
}

// --------------------------------------------------------------------------------- the falls

/** Where a curtain begins, and how far it reaches to the sides. Below it ends in the river. */
const CURTAIN = { top: 9.4, side: 13, bottom: -8.2 } as const;

/**
 * A curtain of ink. Doors have an open book for a roof, on which the ink runs off to both sides; round openings that
 * wander are held open by rings of brass on chains of paper clips.
 */
export function fall(e: Entity, f: Frame): Wall & { shift: THREE.IUniform<number> } {
  const group = new THREE.Group();
  const reach = f.width + CURTAIN.side + Math.abs(e.move?.x ?? 0);
  const sheet = curtain({ left: -reach, right: reach, top: CURTAIN.top, bottom: CURTAIN.bottom, holes: e.holes });
  group.add(sheet);
  const model = build((bench) => {
    e.holes.forEach(({ x, y, w, h, round }, i) => {
      if (!round) {
        gable(bench, w + 1.7, 2.3, 5, e.id + i * 3, y + h + 0.5, x);
        return;
      }
      brassRing(bench('gold'), x, y, w + 0.32, 0.42, 0.5);
    });
  });
  group.add(whole(model, books()));
  // The chains hang in front of the ink, whose folds reach out so far.
  const chains = build((bench) => {
    for (const { x, y, h, round } of e.holes) if (round) for (const side of [-1, 1]) clips(bench('metal'), CURTAIN.top + 0.6, y + h + 0.4, x + side * 0.9);
  });
  chains.position.z = 1.5;
  group.add(whole(chains, polish()));
  const light = rims(e.holes, WARM, 0.9);
  light.userData.own = true;
  group.add(light);
  for (const { x, y, w, h } of e.holes) {
    const glow = halo(x, y, -1.6, Math.min(w, h) * 2.7, '#8a5a24');
    glow.userData.own = true;
    group.add(glow);
  }
  const { uShift: shift, uBreach } = sheet.material.uniforms as { uShift: THREE.IUniform<number>; uBreach: THREE.IUniform<THREE.Vector3> };
  return {
    group,
    shift,
    burst: (x, y) => void uBreach.value.set(x, y, 0),
    step: (_ahead, dt) => void (uBreach.value.z += uBreach.value.z < 0 ? 0 : dt),
  };
}

// ------------------------------------------------------------------------------- the template

const SMALL = 14;

/** A template for drawing circles: green plastic through which one can see, bright wherever it has been cut. */
export function stencil(e: Entity, f: Frame): Wall {
  const group = new THREE.Group();
  const [left, right, top, bottom] = [-f.width - 8, f.width + 8, f.height + 5.5, -f.height - 2.6];
  // Circles for everything that is smaller than a bat.
  const small: THREE.Vector3[] = [];
  for (let i = 0; i < 90 && small.length < SMALL; i++) {
    const [u, v, r] = [noise3(i * 7.3, e.id, 0.5), noise3(i * 3.1, e.id, 9.5), 0.35 + 0.75 * noise3(i * 5.7, e.id, 4.5)];
    const [x, y] = [left + 2 + u * (right - left - 4), -f.height + 1 + v * (top + f.height - 3.4)];
    if (gapOfAll(e.holes, x, y) < r + 0.8 || small.some((s) => Math.hypot(s.x - x, s.y - y) < s.z + r + 0.6)) continue;
    small.push(new THREE.Vector3(x, y, r));
  }
  while (small.length < SMALL) small.push(new THREE.Vector3(0, 99, 0.1));
  const uHoles = holeUniform();
  setHoles(uHoles, e.holes);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uHoles, uEnds: { value: new THREE.Vector4(left, right, top, bottom) }, uSmall: { value: small } },
    transparent: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vP; varying vec3 vW, vN; varying float vBack; void main() { vP = position.xy; vBack = step(position.z, -0.1); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(modelMatrix[2].xyz); gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying vec3 vW, vN; varying float vBack;
      uniform vec4 uEnds; uniform vec3 uSmall[${SMALL}];
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      ${GLSL_HOLES}
      void main() {
        vec2 h = vec2(uEnds.y - uEnds.x, uEnds.z - uEnds.w) * 0.5, m = vec2(uEnds.x + uEnds.y, uEnds.z + uEnds.w) * 0.5, d = abs(vP - m) - h + 1.6;
        float edge = min(gapAt(vP), 1.6 - length(max(d, 0.0)) - min(max(d.x, d.y), 0.0)), mark = 0.0;
        for (int i = 0; i < ${SMALL}; i++) {
          vec2 o = vP - uSmall[i].xy;
          edge = min(edge, length(o) - uSmall[i].z);
        }
        if (edge < 0.0) discard;
        // A scale along the upper edge, and cross lines at the large circles.
        float ruler = uEnds.z - vP.y, tick = abs(fract(vP.x * 2.0) - 0.5) * 0.5, tall = mod(floor(vP.x * 2.0), 10.0) < 0.5 ? 1.5 : mod(floor(vP.x * 2.0), 5.0) < 0.5 ? 1.1 : 0.7;
        mark = smoothstep(0.2, 0.23, tick) * step(0.35, ruler) * step(ruler, tall);
        for (int i = 0; i < ${2}; i++) {
          vec2 o = abs(vP - uHoles[i].xy), s = vec2(abs(uHoles[i].z), uHoles[i].w);
          if (s.y <= 0.0) continue;
          mark = max(mark, max(smoothstep(0.09, 0.05, o.x) * step(s.y + 0.25, o.y) * step(o.y, s.y + 1.1), smoothstep(0.09, 0.05, o.y) * step(s.x + 0.25, o.x) * step(o.x, s.x + 1.1)));
        }
        vec3 V = normalize(cameraPosition - vW), N = normalize(vN + 0.05 * (texture2D(uNoise, vP * 0.05).rgb - 0.5));
        if (dot(N, V) < 0.0) N = -N;
        vec3 R = reflect(-V, N), light = ambientLight(N) * 1.3 + uMoonColor * (0.25 + 0.6 * max(dot(-V, uMoonDir), 0.0)) + lampLight(vW, N) * 0.7 + sparkLight(vW, N) * 0.8;
        float fresnel = pow(1.0 - abs(dot(N, V)), 4.0), cut = exp(-edge * 6.5), soft = exp(-edge * 1.1);
        vec3 c = vec3(0.015, 0.36, 0.17) * light * 1.5 + vec3(0.0, 0.05, 0.022);
        // Light runs inside the plate and comes out where it has been cut.
        c += vec3(0.16, 1.0, 0.42) * (cut * 1.25 + soft * 0.24) * (0.45 + 0.55 * length(light));
        c += hazeColor(R) * (0.1 + 0.8 * fresnel);
        c += uMoonColor * pow(max(dot(R, uMoonDir), 0.0), 60.0) * 0.6;
        c = mix(c, vec3(0.75, 1.0, 0.85) * (0.4 + light), mark * 0.75);
        float a = clamp(0.5 + 0.4 * fresnel + cut * 0.5 + mark * 0.3, 0.0, 0.97) * mix(1.0, 0.55, vBack);
        gl_FragColor = vec4(atmosphere(c, vW, N), a);
      }`,
  });
  for (const z of [-0.8, 0]) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(right - left, top - bottom).translate((left + right) / 2, (top + bottom) / 2, z), material);
    mesh.renderOrder = z < 0 ? 17 : 19;
    mesh.userData.own = true;
    group.add(mesh);
  }
  // Between front and back the cut itself.
  const cut = new Mesher();
  const green = new THREE.Color('#1c7a46');
  const strip = (line: readonly (readonly [number, number])[]): void => line.forEach(([x, y], i) => {
    const [p, q] = line[(i + 1) % line.length] as readonly [number, number];
    cut.quad([[p, q, 0], [x, y, 0], [x, y, -0.8], [p, q, -0.8]], green, [0.75, 0.75, 0.3, 0.3]);
  });
  for (const hole of e.holes) strip(outline(hole, 0, 44));
  for (const { x, y, z } of small) if (y < 90) strip(outline({ x, y, w: z, h: z, round: true }, 0, 18));
  const inside = new THREE.Mesh(cut.geometry(), surface('glow'));
  inside.userData.own = true;
  const light = rims(e.holes, '#d8ffb0', 0.25);
  light.userData.own = true;
  group.add(inside, light);
  // One more circle, as large as a bat.
  return { group, burst: (x, y) => void (small[SMALL - 1] as THREE.Vector3).set(x, y, 3.4) };
}

// --------------------------------------------------------------------------- blotting paper

/**
 * A sheet of blotting paper on a line. In its middle a spot of ink grows, and the ink comes apart in it into its
 * colours, as it does in every school. There the paper is soft: a dash goes through.
 */
export function blotter(e: Entity, f: Frame): Wall {
  const group = new THREE.Group();
  const [left, right, top, bottom] = [-f.width - 3.2, f.width + 3.2, f.height + 3.4, -f.height - 1.8];
  const weak = weakSpot({ left, right, top, bottom, w: f.width, h: f.height }, e.holes);
  const uHoles = holeUniform();
  setHoles(uHoles, e.holes);
  /** How much it has drunk (0 to 1), and where it has been torn (x, y) so many seconds ago. */
  const wet = { value: 0 };
  const tear = { value: new THREE.Vector3(0, 0, -1) };
  const print = surface('cloth', mirrored()).uniforms.uPrint as THREE.IUniform<THREE.Texture>;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uHoles, uWet: wet, uTear: tear, uPrint: print, uEnds: { value: new THREE.Vector4(left, right, top, bottom) }, uSpot: { value: new THREE.Vector2(weak.x, weak.y) } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime; uniform vec3 uTear; uniform vec4 uEnds; varying vec2 vP; varying vec3 vW, vRight, vUp;
      void main() {
        vec3 p = position;
        vP = p.xy;
        float down = (uEnds.z - p.y) / (uEnds.z - uEnds.w);
        p.z += (0.42 * sin(p.x * 0.5 + uTime * 1.1) + 0.2 * sin(p.x * 1.15 - uTime * 1.7 + p.y * 0.4)) * down;
        if (uTear.z >= 0.0) {
          // The edges of the hole are thrown back and flutter.
          vec2 off = p.xy - uTear.xy; float far = length(off), t = uTear.z, open = smoothstep(0.0, 0.16, t);
          p.z -= open * 6.0 * exp(-far * 0.33) * (1.0 - 0.35 * exp(-t * 2.4) * cos(t * 15.0 + far));
          p.xy += off / (far + 0.4) * open * 1.5 * exp(-far * 0.3);
        }
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz; vRight = normalize(modelMatrix[0].xyz); vUp = normalize(modelMatrix[1].xyz);
        gl_Position = projectionMatrix * (viewMatrix * w);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying vec3 vW, vRight, vUp;
      uniform vec4 uEnds; uniform vec3 uTear; uniform vec2 uSpot; uniform float uWet; uniform sampler2D uPrint;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      ${GLSL_HOLES}
      void main() {
        float gap = gapAt(vP), fibre = texture2D(uNoise, vP * 0.21).g, rough = texture2D(uNoise, vP * 0.075 + 0.4).r, torn = 0.0;
        // Rather torn than cut: the edges are never straight.
        if (gap + (fibre - 0.5) * 0.3 < 0.02) discard;
        if (uTear.z >= 0.0) {
          vec2 off = vP - uTear.xy;
          float a = atan(off.y, off.x), r = (3.3 + 1.7 * texture2D(uNoise, vec2(a * 0.32, 0.27)).r + 1.3 * texture2D(uNoise, vec2(a * 1.3, 0.61)).g) * smoothstep(0.0, 0.14, uTear.z);
          float d = length(off) - r + (fibre - 0.5) * 0.5;
          if (d < 0.0) discard;
          torn = smoothstep(0.55, 0.05, d);
        }
        vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
        if (dot(N, cameraPosition - vW) < 0.0) N = -N;
        vec3 paper = texture2D(uPrint, vec2(vP.x, -vP.y) / 12.0).rgb * (0.86 + 0.28 * fibre);
        // The spot in the middle, and what climbs up from the river.
        float spot = length((vP - uSpot) * vec2(1.0, 1.12)) + (rough - 0.5) * 3.4 + (fibre - 0.5) * 0.7, climb = vP.y - uEnds.w + (rough - 0.5) * 3.0 + (fibre - 0.5) * 0.9;
        float inside = max(uWet * 6.4 - spot, uWet * 3.4 + 2.6 - climb);
        // Black, blue, violet, rose, and a last rim of turquoise.
        vec3 dyes = mix(vec3(0.14, 0.62, 0.72), vec3(0.72, 0.22, 0.62), smoothstep(0.1, 0.5, inside));
        dyes = mix(dyes, vec3(0.2, 0.12, 0.72), smoothstep(0.4, 1.0, inside));
        dyes = mix(dyes, vec3(0.025, 0.035, 0.22), smoothstep(0.9, 2.2, inside));
        vec3 color = mix(paper, dyes * (0.85 + 0.3 * fibre), smoothstep(0.0, 0.16, inside) * 0.94);
        color = mix(color, vec3(1.0, 0.86, 0.82), torn * 0.8);
        vec3 V = normalize(cameraPosition - vW);
        vec3 light = ambientLight(N) * 1.6 + uMoonColor * (max(dot(N, uMoonDir), 0.0) * 0.8 + 0.4 * max(dot(-V, uMoonDir), 0.0)) + lampLight(vW, N) + sparkLight(vW, N);
        vec3 c = color * light + color * 0.06;
        c += vec3(1.0, 0.7, 0.4) * color * exp(-gap * 1.2) * 0.9;
        gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(right - left, top - bottom, 44, 30).translate(0, (top + bottom) / 2, 0), material);
  mesh.userData.own = true;
  mesh.frustumCulled = false;
  group.add(mesh);
  const holder = build((bench) => {
    const [skin, thread] = [bench('skin'), tones('#e8564c', '#e8c890', '#c89a5c')];
    skin.tube([[left - 9, top + 1.3, 0], [left, top + 0.3, 0], [0, top - 0.1, 0], [right, top + 0.3, 0], [right + 9, top + 1.3, 0]], 0.13, 6, thread[0] as Tone);
    // Clothes pegs.
    for (let i = 0; i < 6; i++) {
      const x = left + 1.4 + (i / 5) * (right - left - 2.8);
      for (const side of [-1, 1]) skin.beam([x + side * 0.12, top - 1.5, 0.3], [x + side * 0.46, top + 1.5, 0.35], 0.42, 0.7, thread[side < 0 ? 1 : 2] as Tone, 0.06);
      bench('metal').lathe([x, top + 0.2, 0.2], [0, 0, 1], [[-0.2, 0.32], [0.6, 0.32], [0.61, 0.05]], 9, thread[1] as Tone);
    }
  });
  group.add(whole(holder, polish()));
  const frail = [rims(e.holes, WARM, 0.5), cracks(weak.x, weak.y, 4.2, 0.8, noise3(e.id, 2, 3))];
  for (const light of frail) light.userData.own = true;
  group.add(...frail);
  return {
    group,
    burst(x, y) {
      tear.value.set(x, y, 0);
      for (const light of frail) light.visible = false;
    },
    step(ahead, dt) {
      wet.value = 1 - THREE.MathUtils.smoothstep(ahead, 16, 125);
      if (tear.value.z >= 0) tear.value.z += dt;
    },
  };
}

// ------------------------------------------------------------------------ wax and a bottleneck

const WAX = tones('#6c0c20', '#c8283a', '#ff7c68');

/** A dam of sealing wax. In it sticks a bottle, and its neck is the only way through. */
export function neck(e: Entity, f: Frame, assets: Assets): Wall {
  const kit = new WallKit(e, f, { cave: true, reach: { side: 17, up: 13, down: 6 }, fitted: true, light: '#c8ffb8' }, assets);
  const { area, holes, rng } = kit;
  const wax = new Mesher();
  const tone = new THREE.Color();
  // What has run down and frozen, thicker around the glass.
  const relief = (x: number, y: number, gap: number): number => {
    const run = 0.5 + 0.5 * Math.sin(x * 1.15 + 2.6 * noise3(x * 0.22, 4, e.id));
    const low = smooth(-0.25, 0.35, fbm(x * 0.5, y * 0.07, 3, 2));
    return 1.7 * run ** 2 * low + 1.5 * noise3(x * 0.17, y * 0.12, 7) + 1.6 * Math.exp(-Math.max(0, gap - 1.6) * 0.55) - lip(Math.max(0, gap - 1.5), 0.9, 0.9);
  };
  const outer = ragged(area, e.id, 5);
  slab(wax, area, e.id, {
    gap: (x, y) => Math.min(kit.gap(x, y) - 1.5, outer(x, y)),
    step: 0.75,
    back: -5,
    chunk: 40,
    relief: (x, y) => relief(x, y, kit.gap(x, y)),
    tone: (x, y, z) => tone.copy(WAX[0] as Tone).lerp(WAX[1] as Tone, smooth(-9, 1, y)).lerp(WAX[2] as Tone, smooth(1.6, 3.6, z) * 0.7 + 0.16 * noise3(x, y, 2)),
  });
  kit.add(wax, surface('cap', polish()));
  const { x, y, w } = holes[0] as { x: number; y: number; w: number };
  // The lip of the bottle, thick and green.
  const glass = new Mesher();
  glass.lathe([x, y, 0], [0, 0, 1], [[-14, w + 1.5], [2.4, w + 1.5], [2.7, w + 2.3], [4.2, w + 2.4], [4.7, w + 2.0], [4.6, w + 0.7], [3.4, w + 0.1], [-14, w + 0.35]], 40, (_t, i) => (i > 5 ? DEEP : i > 2 ? BRIGHT : GREEN));
  kit.add(glass, surface('crystal', polish()));
  // A seal: whoever has made this was proud of it.
  const seal = new Mesher();
  const [sx, sy] = [x + rng.range(-0.6, 0.6), y + w + 6.1];
  seal.lathe([sx, sy, 1.6], [0, 0, 1], [[0, 3.1], [0.9, 3.0], [1.5, 2.5], [1.3, 2.2], [1.1, 2.0], [1.1, 0.01]], 26, (_t, i) => WAX[i > 2 ? 1 : 2] as Tone, (_t, a) => 1 + 0.05 * Math.sin(a * 5 + 1) + 0.03 * Math.sin(a * 11));
  for (const side of [-1, 1]) {
    const wing: Point[] = [[0, -0.5], [0.4, 0.05], [0.75, -0.25], [1.15, 0.1], [1.6, -0.1], [1.7, 0.75], [0.9, 0.85], [0.25, 0.45], [0.22, 0.95], [0, 0.6]].map(([u, v]) => [sx + side * (u as number), sy + (v as number), 2.95]);
    const middle = seal.vertex(sx + side * 0.6, sy + 0.25, 3.1, 0, 0, 1, 0, 0, WAX[2] as Tone, 1.1);
    const rim = wing.map(([u, v, z]) => seal.vertex(u, v, z, side * 0.2, 0.2, 0.96, 0, 0, WAX[2] as Tone, 0.95));
    for (let i = 0; i + 1 < rim.length; i++) seal.triangle(middle, rim[side > 0 ? i : i + 1] as number, rim[side > 0 ? i + 1 : i] as number);
  }
  kit.add(seal, surface('cap', polish()));
  kit.rims('#c8ffb8', 4.8);
  kit.group.traverse((node) => (node.userData.own = true));
  // This one is too thick for everybody.
  return { group: kit.group, burst: () => undefined };
}
const GREEN = new THREE.Color('#1f7a4c');
const BRIGHT = new THREE.Color('#5ad890');
const DEEP = new THREE.Color('#0f4a34');

// ---------------------------------------------------------------------------- invisible ink

/** A ring drawn with invisible ink: only who comes near sees its outline. */
export function unseen(e: Entity): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(e.long, e.radius, 14, 60), ghostly());
  mesh.renderOrder = 18;
  mesh.userData.own = true;
  return mesh;
}

let ghost: THREE.ShaderMaterial | null = null;
/** Nothing but an outline that shows itself where the hero is near, as if somebody warmed the paper. */
export function ghostly(): THREE.ShaderMaterial {
  ghost ??= new THREE.ShaderMaterial({
    uniforms: { uTime: G.uTime, uHeroPos: G.uHeroPos, uNoise: G.uNoise },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vW, vN;
      void main() {
        mat4 place = modelMatrix;
        #ifdef USE_INSTANCING
        place = modelMatrix * instanceMatrix;
        #endif
        vec4 w = place * vec4(position, 1.0);
        vW = w.xyz;
        vN = normalize(mat3(place) * normal);
        gl_Position = projectionMatrix * (viewMatrix * w);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; uniform float uTime; uniform vec3 uHeroPos; uniform sampler2D uNoise;
      void main() {
        float n = texture2D(uNoise, vW.xy * 0.06 + vW.z * 0.05).r, d = distance(vW, uHeroPos) + (n - 0.5) * 9.0, near = smoothstep(40.0, 20.0, d);
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW))), 2.2);
        // The front of the warmth runs over it as a bright line.
        float front = smoothstep(4.0, 0.0, abs(d - 31.0)) * 0.5;
        vec3 c = mix(vec3(0.5, 0.75, 1.0), vec3(1.0, 0.86, 0.6), near) * (rim * (0.05 + 1.25 * near) + front * rim + 0.05 * near);
        gl_FragColor = vec4(c * (0.85 + 0.15 * sin(uTime * 5.0 + vW.x)) * smoothstep(1.5, 5.0, distance(vW, cameraPosition)), 1.0);
      }`,
  });
  return ghost;
}
