import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity } from '../../game/types';
import { G, GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import { Mesher, type Point, tones } from '../mesher';
import { NO_MIRROR, transform } from '../scatter';
import { dress, surface } from '../surface';
import { Copies } from './copies';
import type { Site } from './ink-banks';
import { fir, loose, piece, swallow } from './ink-kit';
import { cliffs, GLSL_LETTERS, leviathan, letterPicture, polish, sheets } from './ink-print';

/**
 * The sea of ink and its other shore. Under the surface letters swim in shoals and follow the bat; the largest of them
 * leaps over the way. The shore is made of the edges of thousands of pages, and behind it a folded wood stands up.
 */

const { clamp, lerp, smoothstep } = THREE.MathUtils;

const FISH = 170;
/** The great letter: seconds of its leap, how far to the sides it begins and ends, how high it goes, and how far ahead. */
const LEAP = { long: 5.2, wide: 47, high: 25, ahead: 132 } as const;
/** The cliff stands so far in front of the end of the way, so high above the sea, and reaches so far to both sides. */
const CLIFF = { back: 128, high: 25, wide: 1050 } as const;
const TREES = 150;

type Plunge = (position: THREE.Vector3, size: number, now: number) => void;

/** Letters that swim close under the surface. They always turn their face to the bat, or nobody could read them. */
function shoal(): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.InstancedBufferGeometry();
  // Four strips, so that a letter can bend like a fish.
  const [grid, index]: [number[], number[]] = [[], []];
  for (let j = 0; j <= 5; j++) {
    grid.push(-1, (j / 5) * 2 - 1, 0, 1, (j / 5) * 2 - 1, 0);
    if (j < 5) index.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
  g.setIndex(index);
  g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(new Float32Array(FISH * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(FISH * 4), 4));
  g.instanceCount = FISH;
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...shared(), tLetters: { value: letterPicture() }, uAway: { value: new THREE.Vector2(0, -1) } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aPlace, aKind; uniform float uTime; uniform vec2 uAway; varying vec2 vP; varying vec4 vK; varying vec3 vW;
        void main() {
          vP = position.xy; vK = aKind;
          vec2 right = vec2(-uAway.y, uAway.x);
          float swim = uTime * (3.2 + 2.0 * aKind.y) + aKind.x * 40.0, tilt = 0.32 * sin(swim * 0.31 + aKind.z * 9.0);
          vec2 p = vec2(position.x + 0.24 * sin(swim - position.y * 1.7), position.y);
          p = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * p * aPlace.w;
          // Seen at a flat angle it has to be drawn out, as the signs on a road are.
          vec2 at = aPlace.xz + right * p.x + uAway * p.y * 2.3;
          vW = vec3(at.x, aPlace.y, at.y);
          gl_Position = projectionMatrix * (viewMatrix * vec4(vW, 1.0));
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec4 vK; varying vec3 vW;
        ${GLSL_SHARED}
        ${GLSL_ATMOSPHERE}
        ${GLSL_LETTERS}
        void main() {
          vec2 mark = letterAt(vK.x, vP * 1.12, clamp(log2(max(length(fwidth(vP)) * 45.0, 1.0)), 0.0, 4.0));
          float d = distance(vW, cameraPosition), deep = 0.55 + 0.45 * sin(uTime * 0.7 + vK.z * 20.0);
          vec3 tone = mix(vec3(0.45, 0.75, 1.0), vec3(1.0, 0.86, 0.55), step(0.72, vK.w));
          // The surface breathes above them.
          float veil = 0.7 + 0.5 * texture2D(uNoise, vW.xz * 0.05 + uTime * 0.02).r;
          vec3 c = tone * (smoothstep(0.28, 0.62, mark.r) * 0.62 + mark.g * 0.34) * (0.45 + 0.55 * deep) * veil;
          gl_FragColor = vec4(c * smoothstep(5.0, 14.0, d) * smoothstep(120.0, 60.0, d), 1.0);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 12;
  mesh.layers.set(NO_MIRROR);
  mesh.userData.own = true;
  return mesh;
}

/** Where a column of ink rises out of the calm sea, the surface turns around it. */
function whirlpools(places: readonly THREE.Vector3[]): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(new Float32Array(places.flatMap((p) => [p.x, p.y, p.z])), 3));
  g.instanceCount = places.length;
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: shared(),
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `attribute vec3 aPlace; varying vec2 vP; varying vec3 vW; void main() { vP = position.xz; vW = aPlace + position * 13.0; gl_Position = projectionMatrix * (viewMatrix * vec4(vW, 1.0)); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec3 vW;
        ${GLSL_SHARED}
        ${GLSL_ATMOSPHERE}
        void main() {
          float r = length(vP); if (r > 1.0) discard;
          float a = atan(vP.y, vP.x) / 6.2831853, arm = fract(a * 3.0 + 0.55 * log(r + 0.05) + uTime * 0.42);
          float ridge = smoothstep(0.34, 0.0, abs(arm - 0.5)), hollow = smoothstep(0.42, 0.05, r);
          vec3 light = uAmbientTop * 1.1 + uMoonColor * 0.6;
          vec3 c = mix(vec3(0.004, 0.005, 0.03), vec3(0.03, 0.07, 0.75), ridge * 0.55) + light * ridge * ridge * 0.42;
          c = mix(c, vec3(0.002, 0.002, 0.012), hollow * 0.8);
          gl_FragColor = vec4(atmosphere(c, vW, vec3(0.0, 1.0, 0.0)), smoothstep(1.0, 0.45, r) * (0.35 + 0.6 * ridge + 0.5 * hollow));
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 11;
  mesh.layers.set(NO_MIRROR);
  mesh.userData.own = true;
  return mesh;
}

export class Sea {
  private readonly from: number;
  private readonly shore: number;
  private readonly level: number;
  private readonly fish = shoal();
  /** Home of each letter: ahead of the hero, to the side, and its own rhythm. */
  private readonly homes: { ahead: number; x: number; k: number; size: number }[];
  private readonly whale: THREE.Object3D;
  private readonly leaping = new Map<number, 1 | 2>();
  private readonly wood: { copies: Copies; trees: { p: THREE.Vector3; turn: number; size: number; late: number }[] }[] = [];
  private readonly birds: Copies;
  /** Cliffs and land of the other shore. It comes up out of the sea when the great letter has gone. */
  private readonly coast = new THREE.Group();
  /** Seconds since the great letter came out, since the wood began to unfold; -1 = not yet. */
  private leapt = -1;
  /** Where it crosses the way. */
  private at = 0;
  private unfolded = -1;
  private dived = false;
  private readonly p = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();

  constructor(
    private readonly site: Site,
    group: THREE.Group,
    private readonly plunge: Plunge,
    private readonly sound: (id: string, options?: { gain?: number; delay?: number; pan?: number; rate?: number }) => void,
  ) {
    const { path, level, assets } = site;
    this.from = site.story.sea ?? path.length;
    this.shore = site.story.shore ?? path.length;
    this.level = site.ink(this.from);
    const rng = new Random('shoal');
    const kind = this.fish.geometry.getAttribute('aKind') as THREE.InstancedBufferAttribute;
    this.homes = Array.from({ length: FISH }, (_, i) => {
      kind.setXYZW(i, rng.next(), rng.next(), rng.next(), rng.next());
      // Three shoals with room between them.
      const x = [-15, 2, 17][i % 3] as number;
      return { ahead: 12 + 66 * rng.next(), x: x + rng.range(-7, 7), k: rng.next(), size: rng.range(1, 2.1) };
    });
    this.whale = dress(assets.clone('letter_whale'), leviathan());
    this.whale.visible = false;
    group.add(this.fish, this.whale);

    const pools: { s: number; p: THREE.Vector3 }[] = [];
    level.sections.forEach((section, i) => {
      if (section.zone !== 'sea') return;
      for (const spawn of section.spawn ?? []) {
        if (spawn.kind !== 'jet') continue;
        const s = (path.starts[i] as number) + spawn.at;
        path.point(s, spawn.x ?? 0, 0, this.p);
        pools.push({ s, p: this.p.clone().setY(this.level + 0.12) });
      }
    });
    const [first, last] = [pools[0], pools[pools.length - 1]];
    if (first && last) site.stand(whirlpools(pools.map(({ p }) => p)), first.s, last.s, 260);
    this.isles();
    this.cliff();
    this.birds = new Copies(assets.parts(swallow(assets)), 9, () => surface('cloth', sheets()));
    group.add(this.birds.group);
    for (const { copies } of this.wood) group.add(copies.group);
  }

  /** Islands of sealing wax, far enough away to leave the sea its width. */
  private isles(): void {
    const { site } = this;
    const { path } = site;
    const rng = new Random('isles');
    for (let s = this.from + 60, i = 0; s < this.shore + 60; s += 96, i++) {
      const side = i % 2 ? -1 : 1;
      const x = side * rng.range(48, 120);
      path.point(s, x, 0, this.p);
      site.add('wax_c', s, transform(this.p.x, this.level, this.p.z, rng.range(0, 6), rng.range(0.6, 1.5)), { variant: polish() });
      if (i % 2) continue;
      path.point(s + 30, -side * rng.range(26, 40), 0, this.p);
      site.add('wax_b', s, transform(this.p.x, this.level, this.p.z, rng.range(0, 6), rng.range(1, 1.7)), { variant: polish() });
      site.lamp(this.p.clone().setY(this.level + 19), '#ffb45a', 30, 1.2, 0.2, 5);
    }
  }

  /** White cliffs: reams of paper, one on the other, and never quite straight. */
  private cliff(): void {
    const { site } = this;
    const { path, assets } = site;
    const rng = new Random('cliff');
    const edge = path.length - CLIFF.back;
    const f = path.frame(edge);
    const l = Math.hypot(f.tx, f.tz) || 1;
    // In the space of the coast: X to the right, Z towards the hero, the sea at y = 0.
    const { coast } = this;
    coast.position.set(f.px, this.level, f.pz);
    coast.rotation.y = -path.heading(edge);
    coast.updateMatrixWorld();
    const place = coast.matrixWorld;
    const m = new Mesher();
    const [white, cream, pale] = tones('#fffdf4', '#f6ecd6', '#e8e4f0');
    const ream = (x: number, wide: number, z: number, low: number, high: number, deep: number): void => {
      const tone = rng.pick([white, white, cream, pale]) as THREE.Color;
      const [a, b] = [x - wide / 2, x + wide / 2];
      const quad = (p: readonly [Point, Point, Point, Point], light: readonly [number, number, number, number] | number): void => m.quad(p, tone, light, [x, z]);
      quad([[a, low, z], [b, low, z], [b, high, z], [a, high, z]], [0.8, 0.8, 1.06, 1.06]);
      quad([[a, low, z - deep], [a, low, z], [a, high, z], [a, high, z - deep]], [0.7, 0.8, 0.98, 0.9]);
      quad([[b, low, z], [b, low, z - deep], [b, high, z - deep], [b, high, z]], [0.7, 0.62, 0.8, 0.88]);
      quad([[a, high, z], [b, high, z], [b, high, z - deep], [a, high, z - deep]], 1.08);
    };
    for (let x = -CLIFF.wide, step = 0; x < CLIFF.wide; x += step) {
      // Far away the reams are larger, and the coast bends back and sinks into the sea.
      const off = Math.abs(x);
      const far = smoothstep(off, 260, CLIFF.wide);
      step = lerp(21, 62, far);
      // A bay in the middle, where the way leads over it.
      const back = -26 * Math.exp(-((x / 90) ** 2)) + 16 * Math.sin(x * 0.021 + 1) - Math.max(0, off - 300) ** 1.3 * 0.09;
      const top = (CLIFF.high + rng.range(-3, 3) + 7 * smoothstep(off, 70, 200)) * (1 - 0.94 * far ** 1.6);
      for (let low = -2; low < top; ) {
        const high = Math.min(top, low + rng.range(3.4, 9));
        ream(x + rng.range(-3, 3), step * rng.range(1, 1.28), back - low * 0.32 + rng.range(-2.6, 2.6), low, high, 46);
        low = high;
      }
    }
    // Reams that stand in the sea before it.
    for (const [x, z, high, wide] of [[-52, 74, 13, 20], [64, 96, 17, 24], [-104, 120, 21, 26], [118, 150, 14, 22], [-70, 176, 8, 18], [46, 34, 9, 16]] as const) {
      for (let low = -2, i = 0; low < high; low += high / 3, i++) ream(x + rng.range(-2, 2), wide * (1 - i * 0.12), z + rng.range(-2, 2), low, low + high / 3 + 0.2, wide * 0.8);
    }
    const mesh = new THREE.Mesh(m.geometry(), surface('cloth', cliffs()));

    // The land behind: one page beside the other, as far as one can see.
    const land = new Mesher();
    for (let j = 0; j < 9; j++) {
      for (let i = -6; i < 6; i++) {
        const [x, z, y] = [i * 62, -34 - j * 62, CLIFF.high - 1.6 + j * 1.1 + rng.range(-0.3, 0.3)];
        piece(land, [[x, y, z], [x + 61, y, z], [x + 61, y + 1, z - 61], [x, y + 1, z - 61]], [[0, 1], [1, 1], [1, 0], [0, 0]], rng.pick([white, cream]) as THREE.Color, 0.92);
      }
    }
    const field = new THREE.Mesh(land.geometry(), surface('cloth', sheets()));
    mesh.userData.own = field.userData.own = true;
    coast.add(mesh, field);
    site.stand(coast, edge, path.length + 400, 760);
    for (let i = 0; i < 16; i++) {
      this.p.set(rng.range(-120, 120), CLIFF.high + 0.4, rng.range(-44, -190)).applyMatrix4(place);
      site.add(loose(assets, i % 3), path.length - 2, transform(this.p.x, this.p.y, this.p.z, -path.heading(edge) + rng.range(-0.7, 0.7), rng.range(1.4, 2.8)), { variant: sheets() });
    }
    for (let k = 0; k < 2; k++) {
      const trees = Array.from({ length: TREES / 2 }, () => {
        // An aisle stays open in front of the way.
        const z = rng.range(-30, -330);
        const x = rng.pick([-1, 1]) * (22 + rng.next() ** 1.5 * 190);
        const p = new THREE.Vector3(x, CLIFF.high - 1.4 + (-z - 34) * 0.018, z).applyMatrix4(place);
        return { p, turn: rng.range(0, 6), size: rng.range(1.5, 4.4) * (1 + -z * 0.0018), late: (-z - 30) * 0.0062 + rng.next() * 0.5 };
      });
      this.wood.push({ trees, copies: new Copies(assets.parts(fir(assets, k)), trees.length, (name) => surface(name, name === 'cloth' ? sheets() : '')) });
    }
    site.lamp(new THREE.Vector3(f.px - (f.tx / l) * 30, this.level + 30, f.pz - (f.tz / l) * 30), '#dfe6ff', 90, 1.1, 0, 0);
  }

  cue(name: string, flight: Flight): void {
    if (name === 'whale') {
      this.leapt = 0;
      this.dived = false;
      this.at = flight.s + LEAP.ahead;
      this.site.path.point(this.at, LEAP.wide, 0, this.p);
      this.plunge(this.p.setY(this.level), 12, G.uTime.value);
    } else if (name === 'unfold') this.unfolded = 0;
  }

  update(dt: number, flight: Flight): void {
    const { s } = flight;
    const near = s > this.from - 60 && s < this.shore + 230;
    this.fish.visible = near;
    if (near) this.swim(flight);
    this.leaps(dt, flight);
    this.coast.scale.y = Math.max(0.001, smoothstep(s, this.shore - 360, this.shore - 130));
    if (s < this.shore - 80) {
      for (const { copies } of this.wood) copies.group.visible = false;
      this.birds.group.visible = false;
      return;
    }
    this.unfold(dt, s);
  }

  private swim({ s }: Flight): void {
    const { path } = this.site;
    const place = this.fish.geometry.getAttribute('aPlace') as THREE.InstancedBufferAttribute;
    const time = G.uTime.value;
    this.homes.forEach(({ ahead, x, k, size }, i) => {
      // They keep up with the bat, now in front of the others, now behind them.
      const at = s + ahead + 7 * Math.sin(time * (0.35 + 0.3 * k) + k * 50);
      path.point(at, x + 4 * Math.sin(time * 0.5 + at * 0.05 + k * 6), 0, this.p);
      const there = smoothstep(at, this.from - 6, this.from + 60) * (1 - smoothstep(at, this.shore + 130, this.shore + 210));
      place.setXYZW(i, this.p.x, this.level + 0.16, this.p.z, size * there);
    });
    place.needsUpdate = true;
    const f = path.frame(s + 20);
    const l = Math.hypot(f.tx, f.tz) || 1;
    (this.fish.material.uniforms.uAway as THREE.IUniform<THREE.Vector2>).value.set(f.tx / l, f.tz / l);
  }

  /** The great letter crosses the way from the right to the left, with its nose in front; and the small ones splash. */
  private leaps(dt: number, flight: Flight): void {
    const { whale, site } = this;
    const now = G.uTime.value;
    if (this.leapt >= 0) {
      this.leapt += dt;
      const t = clamp(this.leapt / LEAP.long, 0, 1);
      const s = this.at;
      const x = lerp(LEAP.wide, -LEAP.wide, t);
      const y = -20 + (LEAP.high + 20) * 4 * t * (1 - t);
      site.path.point(s, x, 0, this.p);
      whale.position.copy(this.p).setY(this.level + y);
      const climb = ((LEAP.high + 20) * 4 * (1 - 2 * t)) / (LEAP.wide * 2);
      whale.rotation.set(0, -site.path.heading(s) + 0.12 * Math.sin(now * 2.2), clamp(-Math.atan(climb) * 0.72, -0.9, 0.9), 'YXZ');
      whale.visible = t < 1;
      if (!this.dived && t > 0.88) {
        this.dived = true;
        site.path.point(s, x - 8, 0, this.p);
        this.plunge(this.p.setY(this.level), 13, now);
        this.sound('splash_l', { gain: 1, rate: 0.5, pan: -0.5 });
      }
      if (t >= 1) this.leapt = -1;
    }
    for (let i = flight.first; i < flight.entities.length; i++) {
      const e = flight.entities[i] as Entity;
      if (e.s > flight.s + 90) break;
      if (e.look !== 'letter' || !e.cross || e.began < 0) continue;
      const done = this.leaping.get(e.id) ?? 0;
      const t = (flight.now - e.began) / e.cross.time;
      if (done === 0 || (done === 1 && t > 0.93)) {
        this.leaping.set(e.id, done === 0 ? 1 : 2);
        site.path.point(e.s, e.x, 0, this.p);
        this.plunge(this.p.setY(this.level), 3.4, now);
      }
    }
  }

  /** The wood stands up like the pictures in a pop-up book, the nearest trees first. */
  private unfold(dt: number, s: number): void {
    if (this.unfolded < 0 && s > this.shore + 200) this.unfolded = 0;
    if (this.unfolded >= 0) this.unfolded += dt;
    const { m, p } = this;
    for (const { copies, trees } of this.wood) {
      copies.begin();
      for (const { p: foot, turn, size, late } of trees) {
        const t = this.unfolded - late;
        if (this.unfolded < 0 || t <= 0) continue;
        const up = t > 1.6 ? 1 : 1 - Math.exp(-t * 4.2) * Math.cos(t * 9);
        m.copy(transform(foot.x, foot.y, foot.z, turn + (1 - Math.min(1, t)) * 1.4, [size * Math.min(1, t * 3), size * Math.max(0.02, up), size * Math.min(1, t * 3)]));
        copies.add(m);
      }
      copies.end();
    }
    const { birds, site } = this;
    const time = G.uTime.value;
    birds.begin();
    for (let i = 0; i < 9; i++) {
      const a = time * (0.32 + 0.05 * (i % 3)) + i * 0.7;
      const r = 26 + (i % 4) * 9;
      site.path.point(site.path.length - 60, Math.cos(a) * r, 13 + (i % 3) * 5 + 2 * Math.sin(time + i), p);
      p.x += Math.sin(a) * r * 0.6;
      p.z += Math.sin(a) * r * 0.6;
      birds.add(transform(p.x, p.y, p.z, -a - site.path.heading(site.path.length), 1.9, 0.1, 0.45));
    }
    birds.end();
  }

  dispose(): void {
    this.fish.material.dispose();
    this.birds.dispose();
    for (const { copies } of this.wood) copies.dispose();
  }
}
