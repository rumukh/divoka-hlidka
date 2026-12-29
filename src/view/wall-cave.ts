import * as THREE from 'three';

import { fbm, noise3, smooth } from '../core/noise';
import type { Hole } from '../game/types';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from './globals';
import { Mesher, type Tone, tones } from './mesher';
import { type Area, cracks, stretches, strips, STUFF, weakSpot } from './openings';
import { blend, DEEP, halo, lantern, lip, type Look, nail, ragged, slab, type WallKit, WOOD, woodFrame } from './wall-kit';

/** Walls under the ground: rock, planks, rotten boards, crystal. */

const COLD = tones('#a59ac8', '#5d64a6') as [Tone, Tone];
const WARM = tones('#d8a08a', '#94606a') as [Tone, Tone];
const MOSS = new THREE.Color('#7fa04a');

/** Tufts along the upper edge of a rock that stands in the open air. */
function grass(area: Area, outer: (x: number, y: number) => number, { rng, random }: WallKit): Mesher {
  const m = new Mesher();
  for (let x = area.left; x < area.right; x += rng.range(0.7, 1.5)) {
    let y = area.top;
    while (y > area.h * 0.5 && outer(x, y) < 0.35) y -= 0.2;
    if (y <= area.h * 0.5) continue;
    const tone = MOSS.clone().offsetHSL(rng.range(-0.03, 0.05), 0, rng.range(-0.04, 0.1));
    m.part(x, y, 0, random());
    for (let k = 0; k < 6; k++) {
      const [lean, long, z] = [rng.range(-0.7, 0.7), rng.range(0.8, 1.9), rng.range(-0.8, 0.9)];
      const from = x + rng.range(-0.4, 0.4);
      m.tube([[from, y - 0.35, z], [from + lean * 0.3, y + long * 0.5, z + 0.08], [from + lean, y + long * 0.85, z + 0.2]], (t) => 0.13 * (1 - t) + 0.012, 4, (t) => blend(tone, FRESH, t), { caps: false });
    }
  }
  return m;
}
const FRESH = new THREE.Color('#b8d070');

export const rock: Look = (kit) => {
  const { area, style, e } = kit;
  const seed = e.id * 1.37;
  const [one, two] = kit.tones ?? (style.cave ? COLD : WARM);
  const outer = style.cave ? null : ragged(area, seed, 5);
  /** In the open air something grows on its upper edge. */
  const green = (x: number, y: number): number => (outer ? smooth(2.6 + 1.6 * noise3(x * 0.35, seed, 2), 0.2, outer(x, y)) * smooth(area.h * 0.4, area.h + 2.5, y) : 0);
  const relief = (x: number, y: number, gap: number): number => {
    const large = fbm(x * 0.13 + seed, y * 0.13, 1.7, 2);
    const layers = Math.abs(fbm(x * 0.05, y * 0.55 + seed, 4.1, 2));
    const fine = fbm(x * 0.6, y * 0.6, seed, 2);
    return DEEP + large * 1.5 + layers * 1.1 + fine * 0.34 - lip(gap, 1.5, 1.5) - (outer ? lip(outer(x, y), 5, 5) : 0);
  };
  const stone = new Mesher();
  slab(stone, area, seed, {
    gap: outer ? (x, y) => Math.min(kit.gap(x, y), outer(x, y)) : (x, y) => kit.gap(x, y),
    step: 0.66,
    relief,
    back: -DEEP - 0.6,
    tone: (x, y, _z, gap) => {
      const shade = 0.72 + 0.5 * noise3(x * 0.7, y * 0.7, seed) - 0.3 * smooth(0.5, -0.4, fbm(x * 0.6, y * 0.6, seed, 2));
      const bare = blend(two, one, noise3(x * 0.12 + seed, y * 0.2, 0.5) * 0.8 + 0.6 * smooth(1.6, 0, gap)).multiplyScalar(shade + 0.28 * smooth(1.2, 0.1, gap));
      return outer ? bare.lerp(MOSS, green(x, y) * 0.9) : bare;
    },
  });
  kit.add(stone, STUFF.rock(style.cave));
  if (outer) kit.add(grass(area, outer, kit), STUFF.leaf());
  kit.rims('#ffdc9a', DEEP + 0.5);
};

export const planks: Look = (kit) => {
  const { area, holes, rng, random, style } = kit;
  const wood = new Mesher();
  const iron = new Mesher();
  const gold = new Mesher();
  const glow = new Mesher();
  const own = kit.tones;
  const tone = (): Tone => (own ? blend(own[0], own[1], random()) : (rng.pick(WOOD) as Tone));
  const top = style.cave ? area.top : area.h + 2.6;
  const shape: Area = { ...area, top };
  for (const s of strips(shape, holes, 1.08, random)) {
    const front = 0.24 + random() * 0.16;
    const gap = 0.035;
    const lift = s.cutHigh || style.cave ? 0 : random() * 0.7;
    const middle = (s.low[0] + s.high[0]) / 2;
    wood.part((s.x0 + s.x1) / 2, Math.max(-area.h, Math.min(area.h, middle)), 0, random());
    const color = tone().clone().multiplyScalar(0.8 + random() * 0.35);
    wood.board(s.x0 + gap, s.x1 - gap, s.low, [s.high[0] + lift, s.high[1] + lift], front, 0.4, color, 0.06, random() * 9);
    // In the open the boards end in points, like a fence.
    if (!s.cutHigh && !style.cave) wood.crystal([(s.x0 + s.x1) / 2, s.high[0] + lift - 0.05, front - 0.2], [0, 1, 0], 0.9, (s.x1 - s.x0) * 0.66, 4, color, color, Math.PI / 4, 0.1, 1);
  }
  // Beams across, wherever no opening is in the way.
  const rows = Math.ceil((area.h * 2 + 5) / 3.4);
  for (let i = 0; i <= rows; i++) {
    const y = -area.h - 2 + i * 3.4 + rng.range(-0.3, 0.3);
    if (y > top - 0.6) break;
    for (const [from, to] of stretches(shape, holes, y, 0.55)) {
      wood.part(Math.max(-area.w, Math.min(area.w, (from + to) / 2)), y, 0.5, random());
      wood.beam([from, y + rng.range(-0.08, 0.08), 0.56], [to, y + rng.range(-0.08, 0.08), 0.56], 0.62, 0.4, tone().clone().multiplyScalar(0.72), 0.07, random() * 9);
      for (let x = Math.max(from + 0.5, -area.w - 3); x < Math.min(to - 0.3, area.w + 3); x += 1.62) {
        iron.part(x, y, 0.5, random());
        nail(iron, x, y + 0.04, 0.76);
      }
    }
  }
  for (const hole of holes) {
    woodFrame(wood, iron, hole, 0.68, 0.46, blend(WOOD[2] as Tone, WOOD[0] as Tone, random()).clone(), kit);
    if (hole.round) continue;
    for (const side of [-1, 1]) {
      const x = hole.x + side * (hole.w + 1.0);
      const y = hole.y + hole.h + 0.1;
      if (!kit.solid(x, y, 0.8) || Math.abs(x) > area.w + 1) continue;
      lantern(gold, glow, x, y, 1.15, 1.5);
      kit.light(halo(x, y - 0.3, 1.3, 1.9, '#ffb050'));
    }
  }
  kit.add(wood, STUFF.wood());
  kit.add(iron, STUFF.metal());
  kit.add(gold, STUFF.gold());
  kit.add(glow, STUFF.glow());
  kit.rims('#ffcf86', 1.05);
};

let shine: THREE.ShaderMaterial | null = null;

/** Light behind a wall with gaps: seen only through them. */
function backlight(area: Area, holes: readonly Hole[], x: number, y: number, z: number, color: string, power: number): THREE.Mesh {
  shine ??= new THREE.ShaderMaterial({
    uniforms: shared(),
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `attribute vec3 color; attribute vec3 aSpot; varying vec3 vC, vS; varying vec2 vP; varying vec3 vW; void main() { vC = color; vS = aSpot; vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC, vS, vW; varying vec2 vP;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_ATMOSPHERE}
      void main() {
        float r = length(vP - vS.xy);
        float n = texture2D(uNoise, vP * 0.045 + vec2(uTime * 0.02, uTime * 0.035)).r;
        vec3 c = vC * vS.z * (0.3 * exp(-r * 0.12) + 1.4 * exp(-r * r * 0.02)) * (0.45 + 1.1 * n) * (0.88 + 0.12 * sin(uTime * 3.4));
        vec3 ray = vW - cameraPosition; float d = length(ray);
        gl_FragColor = vec4(mix(c, hazeColor(ray / d), 0.45 * hazeAmount(cameraPosition, ray / d, d)), 1.0);
      }`,
  });
  const position: number[] = [];
  const index: number[] = [];
  for (const s of strips(area, holes, 6, () => 0.5)) {
    const first = position.length / 3;
    // Not quite up to the openings: it must not peep out.
    const low = s.cutLow ? 0.3 : 0;
    const high = s.cutHigh ? 0.3 : 0;
    position.push(s.x0, s.low[0] + low, z, s.x1, s.low[1] + low, z, s.x1, s.high[1] - high, z, s.x0, s.high[0] - high, z);
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const count = position.length / 3;
  const tone = new THREE.Color(color);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => tone.toArray()).flat(), 3));
  g.setAttribute('aSpot', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [x, y, power]).flat(), 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  return new THREE.Mesh(g, shine);
}

const ROTTEN = tones('#86785c', '#7b8462', '#94785a', '#6d7060', '#a08a68');

export const boards: Look = (kit) => {
  const { area, holes, rng, random, style } = kit;
  const wood = new Mesher();
  const iron = new Mesher();
  const own = kit.tones;
  const tone = (): Tone => (own ? blend(own[0], own[1], random()) : (rng.pick(ROTTEN) as Tone));
  const weak = weakSpot(area, holes);
  const top = style.cave ? area.top : area.h + 2.2;
  for (const s of strips({ ...area, top }, holes, 1.25, random, 0.3)) {
    const width = s.x1 - s.x0;
    const near = Math.hypot((s.x0 + s.x1) / 2 - weak.x, 0) < 6;
    // Old boards: uneven, some with a piece missing.
    const gap = 0.05 + random() * (near ? 0.16 : 0.06);
    const lean = (random() - 0.5) * 0.24;
    const y = weak.y + rng.range(-2.6, 2.6);
    const broken = near && random() < 0.75 && s.low[0] < y - 1.6 && s.high[0] > y + 1.6;
    const parts: [[number, number], [number, number], boolean, boolean][] = broken
      ? [[s.low, [y - 0.1 - random() * 0.5, y - 0.1 - random() * 0.5], s.cutLow, false], [[y + 0.15 + random() * 0.3, y + 0.15 + random() * 0.3], s.high, false, s.cutHigh]]
      : [[s.low, s.high, s.cutLow, s.cutHigh]];
    parts.forEach(([low, high, cutLow, cutHigh], i) => {
      const push = i ? lean : -lean;
      const up = !cutHigh && !style.cave && high === s.high ? random() * 1.4 - 0.7 : 0;
      wood.part((s.x0 + s.x1) / 2, Math.max(-area.h - 1, Math.min(area.h + 1, (low[0] + high[0]) / 2)), 0, random());
      wood.board(s.x0 + gap / 2 + (cutLow || cutHigh ? 0 : push * 0.2), s.x1 - gap / 2 + (cutLow || cutHigh ? 0 : push * 0.2), low, [high[0] + up, high[1] + up], 0.1 + random() * 0.3, 0.22, tone().clone().multiplyScalar(0.62 + random() * 0.5), 0.05, random() * 9);
      void width;
    });
  }
  // Hastily nailed across: slanted boards that leave the openings free.
  for (let k = 0; k < 7; k++) {
    const y = weak.y + rng.range(-3.6, 3.6);
    const x = k < 4 ? weak.x + rng.range(-2.5, 2.5) : rng.range(-area.w, area.w);
    const angle = rng.range(-0.5, 0.5);
    const long = rng.range(2.6, 4.4);
    const [dx, dy] = [Math.cos(angle) * long, Math.sin(angle) * long];
    if ([-1, -0.5, 0, 0.5, 1].some((t) => !kit.solid(x + dx * t, y + dy * t, 0.55))) continue;
    wood.part(x, y, 0.6, random());
    wood.beam([x - dx, y - dy, 0.62 + k * 0.02], [x + dx, y + dy, 0.62 + k * 0.02], rng.range(0.6, 0.95), 0.2, tone().clone().multiplyScalar(0.95), 0.05, random() * 9);
    for (const t of [-0.86, 0.86]) {
      iron.part(x + dx * t, y + dy * t, 0.7, random());
      nail(iron, x + dx * t, y + dy * t, 0.74, 0.11);
    }
  }
  for (const hole of holes) woodFrame(wood, iron, hole, 0.5, 0.36, ROTTEN[4] as Tone, kit);
  kit.add(wood, STUFF.wood());
  kit.add(iron, STUFF.metal());
  kit.light(backlight(area, holes, weak.x, weak.y, -0.5, '#ffb347', 1.5));
  kit.light(cracks(weak.x, weak.y, 3.4, 0.95, random()));
  kit.rims('#ffcf86', 0.9);
};

// --------------------------------------------------------------------------------- crystal

const GEMS: readonly (readonly [string, string])[] = [['#3c1050', '#f06ae0'], ['#24104e', '#b46aff'], ['#14245e', '#6aa8ff'], ['#0e3a52', '#5ae4f0']];
const DEPTH = tones('#3a2c66', '#241c4a');
const hsl = { h: 0, s: 0, l: 0 };
/** Makes a colour at most so light, and strong instead of pale. */
const deepen = (c: Tone, most: number): void => {
  c.getHSL(hsl);
  if (hsl.l > most) c.setHSL(hsl.h, Math.min(0.85, Math.max(0.65, hsl.s)), most);
};

export const crystal: Look = (kit) => {
  const { area, rng, random, style, holes } = kit;
  const seed = kit.e.id * 1.7;
  const own = kit.style.tones;
  // Two colours that go together, others for the next wall.
  const first = rng.int(0, 2);
  const pairs = (own ? [own] : [GEMS[first], GEMS[first + 1]]).map((pair) => tones(...(pair as readonly [string, string])) as [Tone, Tone]);
  // A pale wall would be as bright as the light of its openings: of pale colours only the hue is taken.
  if (own)
    for (const [root, tip] of pairs) {
      deepen(root, 0.06);
      deepen(tip, 0.4);
    }
  const outer = style.cave || style.fitted ? null : ragged(area, seed, 5);
  const edge = (x: number, y: number): number => Math.min(kit.gap(x, y), outer ? outer(x, y) - 1.5 : 99);
  // Dark rock behind closes the gaps.
  const stone = new Mesher();
  slab(stone, area, seed, {
    gap: edge,
    step: 1.1,
    back: -DEEP - 0.3,
    relief: (x, y, gap) => -0.45 + fbm(x * 0.4 + seed, y * 0.4, 1, 2) * 0.6 - lip(gap, 0.6, 0.4),
    tone: (x, y) => blend(DEPTH[0] as Tone, DEPTH[1] as Tone, noise3(x * 0.3, y * 0.3, seed)),
  });
  const gems = new Mesher();
  // Neighbours mostly have the same colour.
  const pair = (x: number, y: number): [Tone, Tone] => {
    const k = Math.floor((noise3(x * 0.13 + seed, y * 0.13, 3) * 1.5 - 0.25) * pairs.length + random() * 0.8);
    return pairs[Math.min(pairs.length - 1, Math.max(0, k))] as [Tone, Tone];
  };
  /** Distance to the nearest opening along a whole crystal. */
  const room = (x: number, y: number, dir: number, long: number, lean: number): number => {
    let free = 99;
    for (let t = 0; t <= 1; t += 0.125) free = Math.min(free, kit.gap(x - lean * long * (1 - t), y + dir * long * t));
    return free;
  };
  /** One that stands beside the openings: straight and thinner where there is little room. */
  const beside = (x: number, y: number, dir: number, long: number, r: number, z: number, lean: number): void => {
    const straight = room(x, y, dir, long, lean) < r * 1.2 ? 0 : lean;
    const free = room(x, y, dir, long, straight) / 1.2;
    if (free > 0.2) grow(x, y, dir, long, Math.min(r, free), z, straight);
  };
  const grow = (x: number, y: number, dir: number, long: number, r: number, z: number, lean: number): void => {
    const [root, tip] = pair(x, y);
    gems.part(x, Math.max(-area.h - 1, Math.min(area.h + 1, y + (dir * long) / 2)), z, random());
    gems.crystal([x - lean * long, y, z], [lean, dir, rng.range(0.02, 0.14)], long, r, rng.int(5, 6), root, tip, random() * 6, rng.range(0.25, 0.7), rng.range(0.7, 0.95));
  };
  for (const [wide, z] of [[2.7, 0.0], [1.8, 0.75]] as const) {
    for (const s of strips({ ...area, bottom: Math.max(area.bottom, -area.h - 6), top: Math.min(area.top, area.h + 6) }, holes, wide, random, 0.34)) {
      const x = (s.x0 + s.x1) / 2;
      const r = (s.x1 - s.x0) * 0.56;
      const low = Math.max(s.low[0], s.low[1]);
      const high = Math.min(s.high[0], s.high[1]);
      if (high - low < 0.4 || (outer && outer(x, (low + high) / 2) < 1)) continue;
      const depth = z + rng.range(-0.3, 0.35);
      const long = Math.min(high - low, rng.range(4, 8));
      // Points towards the opening; where there is none they stand on top of one another.
      if (s.cutHigh && s.cutLow) {
        const y = (low + high) / 2;
        grow(x, y, 1, high - y, r, depth, 0);
        grow(x, y, -1, y - low, r, depth, 0);
      } else if (s.cutHigh) grow(x, high - long, 1, long, r, depth, 0);
      else if (s.cutLow) grow(x, low + long, -1, long, r, depth, 0);
      const [from, to] = s.cutHigh === s.cutLow ? [low, high] : s.cutHigh ? [low, high - long + 1] : [low + long - 1, high];
      if (s.cutHigh && s.cutLow) continue;
      for (let y = from + rng.range(0, 1.5); y < to - 1; y += rng.range(3.4, 5.6)) {
        const tall = Math.min(rng.range(4.6, 8.5), to - y + (s.cutHigh ? 0 : 1));
        const up = random() < 0.6;
        const free = !s.cutHigh && !s.cutLow;
        (free ? beside : grow)(x + (free ? 0 : rng.range(-0.3, 0.3)), up ? y : y + tall, up ? 1 : -1, tall, r * rng.range(0.7, 1.05), depth + rng.range(-0.3, 0.3), free ? rng.range(-0.16, 0.16) : 0);
      }
    }
  }
  // Bunches that point at the player.
  for (let i = 0; i < 16; i++) {
    const [x, y] = [rng.range(-area.w - 4, area.w + 4), rng.range(-area.h - 3, area.h + 3)];
    if (edge(x, y) < 1.7) continue;
    const [root, tip] = pair(x, y);
    gems.part(x, y, 1, random());
    for (let k = 0; k < 5; k++) gems.crystal([x, y, 0.4], [rng.range(-0.8, 0.8), rng.range(-0.8, 0.8), 1], rng.range(1.0, 2.0), rng.range(0.22, 0.42), 5, root, tip, random() * 6, 0.6);
  }
  kit.add(stone, STUFF.rock(style.cave));
  kit.add(gems, STUFF.crystal());
  if (kit.e.brittle) kit.crack(1.9);
  kit.rims('#ffe6b0', 1.15);
};
