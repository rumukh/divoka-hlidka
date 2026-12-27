import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity } from '../../game/types';
import { lightShaft, mistField } from '../air';
import { type Glow, glowField } from '../effects';
import { G } from '../globals';
import type { SceneryContext } from '../scenery';
import { transform } from '../scatter';
import { surface } from '../surface';
import { Water } from '../water';
import { Cavern, growing, mood, type Part, type Room, standing } from './cavern';
import { urchin } from './crystals';
import { Crowd, daylight, fungus, fungusMaterial, type Member, type Species, TONES } from './fungi';

/** Flight 1: the crystal cave, from the bats' home to the bottom of the shaft. */

interface CaveRoom extends Room {
  /** Colours of the crystals that light the room, and the distance between two of the large ones. */
  colors: readonly string[];
  lampStep: number;
  /** How many of them there are. */
  crystals: number;
  mushrooms: number;
  drips: number;
}

const ROOMS: Record<string, CaveRoom> = {
  home: { margin: 7, roof: 9, colors: ['#ffb347', '#ff9e5a'], rock: '#8a76a8', rock2: '#5c5a94', vein: '#ff9a4a', lampStep: 34, crystals: 0.3, mushrooms: 0.7, drips: 0.8, mood: mood('#6a5aa8', '#3a2a6e', 0.0095, 1.2) },
  tunnel: { margin: 3.5, roof: 3, colors: ['#1fd1c1', '#5b8cff'], rock: '#7a72ab', rock2: '#4e5796', vein: '#1fd1c1', lampStep: 24, crystals: 1, mushrooms: 0.6, drips: 1, mood: mood('#4a62b4', '#1f3380', 0.0105, 1.2) },
  crystal: { margin: 7, roof: 7, colors: ['#ff4fd8', '#8f5bff', '#5b8cff'], rock: '#8a6fb3', rock2: '#4f4a94', vein: '#e05bff', lampStep: 20, crystals: 2, mushrooms: 0.25, drips: 0.8, mood: mood('#6a4cb4', '#46238c', 0.0092, 1.2) },
  dark: { margin: 5, roof: 5, colors: ['#2a4a8f'], rock: '#565a80', rock2: '#3c4270', vein: '#0a1a33', lampStep: 95, crystals: 0.12, mushrooms: 0.1, drips: 1.4, mood: mood('#1c2458', '#0a1030', 0.017, 1.2) },
  hall: { margin: 26, roof: 34, colors: ['#1fd1c1', '#5b8cff', '#8f5bff'], rock: '#7d79b8', rock2: '#46549a', vein: '#38e0ff', lampStep: 26, crystals: 2.4, mushrooms: 1.6, drips: 1.6, mood: mood('#4f6ac0', '#2a4290', 0.0055, 1.25) },
  lake: { margin: 15, roof: 12, colors: ['#1fd1c1', '#37ffa8', '#5b8cff'], rock: '#6a86a8', rock2: '#3f5a94', vein: '#2bffb0', lampStep: 24, crystals: 1.5, mushrooms: 1.5, drips: 1.3, mood: mood('#3a78b4', '#155082', 0.0078, 1.2) },
  shake: { margin: 6, roof: 9, colors: ['#ff5a4a', '#ff8a3d', '#ff4fd8'], rock: '#94708f', rock2: '#5c4a86', vein: '#ff5a3a', lampStep: 22, crystals: 1.4, mushrooms: 0.1, drips: 1.2, mood: mood('#8a4c8c', '#5e2464', 0.0095, 1.2) },
  vein: { margin: 3, roof: 3, colors: ['#35e8ff', '#7d8bff', '#ff5fd0'], rock: '#7d7cc0', rock2: '#464fa2', vein: '#57f2ff', lampStep: 14, crystals: 3.4, mushrooms: 0, drips: 0.7, mood: mood('#5a72d8', '#2a3aa0', 0.0088, 1.22) },
  gate: { margin: 8, roof: 9, colors: ['#ffc45a', '#ffa04a', '#ff7ab8'], rock: '#a08ab0', rock2: '#6a5a9c', vein: '#ffcf6a', lampStep: 18, crystals: 0.8, mushrooms: 0.4, drips: 0.7, mood: mood('#8a6aa8', '#4a3078', 0.0088, 1.2) },
  shaft: { margin: 5, roof: 5, colors: ['#5b8cff', '#23d9ff', '#ff5fd0'], rock: '#6f6cb0', rock2: '#3c4690', vein: '#38b8ff', lampStep: 26, crystals: 0.8, mushrooms: 1.1, drips: 0.6, mood: mood('#4a5cc0', '#28409c', 0.0072, 1.2) },
  glow: { margin: 34, roof: 26, floor: 22, colors: ['#ff3fc8', '#23d9ff'], rock: '#5f66a8', rock2: '#39417e', moss: '#3f8a86', mossy: 0.7, vein: '#ff4fd0', lampStep: 60, crystals: 0.2, mushrooms: 0, drips: 0.5, mood: mood('#5a58c4', '#3a2f92', 0.0058, 1.22) },
};

export class CaveScenery extends Cavern {
  private readonly lakes: { water: Water; from: number; to: number }[] = [];
  private readonly spell = daylight();
  private readonly crowds: Crowd[] = [];
  private readonly urchins = new Map<number, THREE.BufferGeometry>();
  private quake = 0;

  constructor(context: SceneryContext) {
    super(context, ROOMS, 'crystal', { beyond: 150 });
    this.decorate();
    for (const part of this.lakeParts()) {
      const water = this.lake(part.from + 14, part.to - 10);
      if (!water) continue;
      this.group.add(water.mesh);
      this.lakes.push({ water, from: part.from, to: part.to });
    }
    this.finish();
    context.sky.mesh.visible = false;
  }

  /** Neighbouring parts at the lake share its water. */
  private lakeParts(): { from: number; to: number }[] {
    const list: { from: number; to: number }[] = [];
    for (const { from, to } of this.parts('lake')) {
      const last = list.at(-1);
      if (last && from - last.to < 1) last.to = to;
      else list.push({ from, to });
    }
    return list;
  }

  private decorate(): void {
    const rng = new Random('cave-decor');
    const end = this.end - 40;
    const tone = new THREE.Color();
    let lampAt = 14;
    let side = 1;
    for (let s = 6; s < end; s += 3) {
      const at = Math.min(s, this.c.path.length - 1);
      const zone = this.zone(at);
      const look = (ROOMS[zone] ?? ROOMS.crystal) as CaveRoom;
      const wet = zone === 'lake';
      const large = zone === 'hall' || zone === 'glow';
      // Dripstones on the ceiling, stalagmites on the floor.
      if (rng.chance(0.34 * look.drips)) {
        const { p } = this.onWall(s + rng.range(-1.5, 1.5), Math.PI / 2 + rng.range(-1.05, 1.05), 0.8);
        this.put(rng.pick(['stalactite_a', 'stalactite_b', 'stalactite_c']), s, large ? rng.range(1.1, 2.1) : rng.range(0.35, 0.8), standing(p, rng.range(0, 6.3)));
      }
      if (rng.chance(0.24 * look.drips) && !wet) {
        const { p } = this.onWall(s, -Math.PI / 2 + rng.range(-1.05, 1.05) * (large ? 1 : 0.95), 0.5);
        this.put(rng.pick(['stalagmite_a', 'stalagmite_b', 'stalagmite_c']), s, large ? rng.range(0.9, 1.9) : rng.range(0.35, 0.62), standing(p, rng.range(0, 6.3)));
      }
      if (rng.chance(0.2) && !wet) {
        const { p, out } = this.onWall(s, -Math.PI / 2 + rng.range(-1.2, 1.2), 0.5);
        this.put(rng.pick(['rock_a', 'rock_b', 'rock_c', 'rock_d']), s, rng.range(0.4, 0.9), growing(p, out, rng.range(0, 6.3)));
      }
      // Crystals glow in the colours of the room.
      for (let k = rng.chance(Math.min(1, 0.22 * look.crystals)) ? (look.crystals > 3 ? 3 : 1) : 0; k > 0; k--) {
        const angle = zone === 'vein' ? rng.range(0, Math.PI * 2) : rng.chance(0.72) ? -Math.PI / 2 + rng.range(-1.7, 1.7) : rng.range(0, Math.PI);
        const { p, out } = this.onWall(s + k, angle, 0.45);
        tone.set(rng.pick(look.colors));
        this.put(rng.pick(['crystal_a', 'crystal_b', 'crystal_c', 'crystal_d', 'crystal_d']), s, large ? rng.range(0.9, 2.2) : rng.range(0.45, 0.95), growing(p, out, rng.range(0, 6.3)), tone);
      }
      if (rng.chance(0.16 * look.mushrooms)) {
        const { p, out } = this.onWall(s, zone === 'shaft' ? rng.range(0, Math.PI * 2) : -Math.PI / 2 + rng.range(-0.95, 0.95), 0.25);
        out.lerp(new THREE.Vector3(0, 1, 0), 0.75).normalize();
        tone.set(rng.pick(['#8fffe6', '#ffb0f0', '#a8c4ff']));
        const scale = this.put(rng.pick(['mushroom_a', 'mushroom_b', 'mushroom_c']), s, large ? rng.range(0.9, 2) : rng.range(0.4, 0.75), growing(wet ? p : p.clone().setY(p.y - 0.1), out, rng.range(0, 6.3)), tone);
        if (scale > 0.8) this.glows.push({ position: p.clone().addScaledVector(out, 4 * scale), size: 7 * scale, color: tone.clone().multiplyScalar(0.25) });
      }
      // Main lights: a large crystal every few metres, left and right in turn.
      if (s > lampAt) {
        lampAt = s + look.lampStep * rng.range(0.8, 1.2);
        side = -side;
        const { p, out } = this.onWall(s, -Math.PI / 2 + side * rng.range(0.75, 1.5), 0.2);
        const color = rng.pick(look.colors);
        tone.set(color);
        let scale = large ? rng.range(1.5, 2.6) : rng.range(0.7, 1.05);
        if (zone !== 'home' && zone !== 'dark') scale = this.put(rng.pick(['crystal_b', 'crystal_c']), s, scale, growing(p, out, rng.range(0, 6.3)), tone) || 0.4;
        this.lamp(p.clone().addScaledVector(out, 3.4 * scale), color, large ? 46 : 26, zone === 'dark' ? 0.4 : 1.25, 0.12, 9 * scale);
      }
    }
    for (const part of this.parts('home')) this.home(part, rng);
    for (const part of this.parts('hall')) this.hall(part);
    for (const part of this.parts('gate')) this.bridge(part.from + 60, 9.6, false);
    for (const part of this.parts('shaft')) this.shaft(part, rng);
    for (const part of this.parts('glow')) this.meadow(part, rng);
  }

  /** The bats' village at the beginning. */
  private home(part: Part, rng: Random): void {
    let k = 0;
    for (let s = part.from + 14; s < part.to - 12; s += 13) {
      const side = k % 2 === 0 ? 1 : -1;
      const { p } = this.onWall(s, Math.PI / 2 - side * rng.range(0.5, 0.95), 0.4);
      const model = (['bathouse_a', 'bathouse_b', 'bathouse_c'] as const)[k % 3] as string;
      this.scatter.add(model, s, transform(p.x, p.y, p.z, -this.c.path.heading(s) - side * 0.7, rng.range(0.85, 1.1)));
      this.lamp(p.clone().add(new THREE.Vector3(0, -4.4, 0)), '#ffb25a', 24, 1.35, 0.2, 7);
      if (k % 2 === 0) {
        const q = this.at(s + 6, -side * 4.5, 9);
        this.scatter.add(k % 4 === 0 ? 'lantern_a' : 'lantern_b', s, transform(q.x, q.y, q.z, 0, 1.25));
        this.lamp(q.clone().add(new THREE.Vector3(0, -1, 0)), '#ffc97a', 16, 0.8, 0.25, 4);
      }
      k++;
    }
    // Old mine carts on the floor of the village.
    for (const [at, side, turn] of [[34, 1, 0.5], [82, -1, -0.8]] as const) {
      const { p } = this.onWall(part.from + at, -Math.PI / 2 + side * 0.62, 0.1);
      this.scatter.add('minecart', part.from + at, transform(p.x, p.y, p.z, -this.c.path.heading(part.from + at) + turn, 1.25));
    }
    this.bridge(part.from + 96, 7.6, false);
  }

  /** A rope bridge high above. */
  private bridge(s: number, y: number, large: boolean): void {
    const p = this.at(s, 0, y);
    this.scatter.add('ropebridge', s, transform(p.x, p.y, p.z, -this.c.path.heading(s), large ? [3.6, 1.8, 1.8] : [1.75, 1.1, 1.1]));
  }

  /** The great hall: pillars, bridges, and moonlight from holes in the roof. */
  private hall(part: Part): void {
    const { path } = this.c;
    if (part.section.challenges?.length) return;
    for (let at = 70, k = 0; at < part.to - part.from - 60; at += 130, k++) {
      const s = part.from + at;
      const x = k % 2 ? 24 : -24;
      const p = this.at(s, x, 0);
      const floor = this.at(s, x, -this.wall(s, -Math.PI / 2) * 0.98);
      this.scatter.add(k % 2 ? 'pillar_b' : 'pillar_a', s, transform(p.x, floor.y - 1, p.z, at, [1.7, 2.1, 1.7]));
    }
    this.bridge(part.from + 120, 13, true);
    this.bridge(part.from + 300, 17, true);
    for (let at = 40, k = 0; at < part.to - part.from - 30; at += 105, k++) {
      const s = part.from + at;
      const x = [-9, 12, -14, 6][k % 4] as number;
      const size = [1, 1.25, 1.15, 1][k % 4] as number;
      const beam = lightShaft('#a9c6ff', 3.2 * size, 8.5 * size, 74, 1.1);
      this.at(s, x, 40, beam.position);
      beam.rotation.set(0.12, 0, x > 0 ? 0.14 : -0.12);
      this.group.add(beam);
      this.lamp(this.at(s, x * 0.8, -path.frame(s, this.frame).height), '#a9c6ff', 34, 0.8);
    }
  }

  /** The way down: light from below, and drops that fall as fast as the bat. */
  private shaft(part: Part, rng: Random): void {
    const { path } = this.c;
    for (let at = 60, k = 0; at < part.to - part.from + 30; at += 88, k++) {
      const s = part.from + at;
      const x = (k % 2 ? 1 : -1) * 5;
      // A beam that rises along the way from the glow at the bottom.
      const beam = lightShaft(k % 2 ? '#ff7fd8' : '#5fd8ff', 1.4, 5.5, 70, 0.75);
      this.at(s, x, 3, beam.position);
      path.frame(s, this.frame);
      beam.quaternion.setFromUnitVectors(DOWN, new THREE.Vector3(this.frame.tx, this.frame.ty, this.frame.tz));
      this.group.add(beam);
    }
    const drops: Glow[] = Array.from({ length: 60 }, () => {
      const s = rng.range(part.from, part.to);
      return { position: this.at(s, rng.range(-7, 7), rng.range(-5, 5)), size: rng.range(0.25, 0.6), color: new THREE.Color('#9fe8ff').multiplyScalar(0.8), roam: 0.6, blink: 0.8 };
    });
    this.group.add(glowField(drops, 1));
  }

  /** Where the dive ends: above the first giant mushrooms. */
  private meadow(part: Part, rng: Random): void {
    const { path, quality } = this.c;
    const members = new Map<Species, Member[]>([['parasol', []], ['bell', []], ['funnel', []]]);
    const count = Math.round(130 * Math.max(0.5, quality.density));
    for (let i = 0; i < count; i++) {
      const s = rng.range(part.from - 10, this.end - 50);
      const near = i % 3 === 0;
      const x = (rng.chance(0.5) ? 1 : -1) * (near ? rng.range(1, 13) : rng.range(12, 44));
      const p = this.onFloor(Math.min(s, path.length + 90), x, 0.4);
      const species = rng.pick(['parasol', 'parasol', 'bell', 'funnel'] as const);
      const room = this.at(s, 0, -path.frame(s, this.frame).height - 2.5).y - p.y;
      const size = Math.min(near ? rng.range(0.5, 1.3) : rng.range(0.8, 2.6), Math.abs(x) < 15 ? room / 10 : 3);
      if (size < 0.3) continue;
      const tone = new THREE.Color(rng.pick(TONES));
      (members.get(species) as Member[]).push({ s, matrix: transform(p.x, p.y, p.z, rng.range(0, 6.3), size), tone, seed: rng.next() });
      if (size > 0.9 && rng.chance(0.6)) this.glows.push({ position: p.clone().add(new THREE.Vector3(0, 7.4 * size, 0)), size: 9 * size, color: tone.clone().multiplyScalar(0.3) });
      if (near && i % 9 === 0) this.lamp(p.clone().add(new THREE.Vector3(0, 6.5 * size, 0)), tone, 34, 1.5, 0.05);
    }
    const material = fungusMaterial(this.spell);
    for (const [species, list] of members) {
      const crowd = new Crowd(fungus(species, 1), material, list);
      this.crowds.push(crowd);
      this.group.add(crowd.mesh);
    }
    const mist = Array.from({ length: 26 }, () => {
      const s = rng.range(part.from, this.end - 60);
      return { position: this.onFloor(Math.min(s, path.length + 80), rng.range(-30, 30), -rng.range(1, 5)), size: rng.range(14, 26) };
    });
    this.group.add(mistField(mist, '#b48cff', 0.3));
  }

  private lake(from: number, to: number): Water | null {
    const { path } = this.c;
    if (to <= from) return null;
    const f = path.frame((from + to) / 2, this.frame);
    const level = f.py - f.height - 1.0;
    const rows = Math.ceil((to - from) / 6);
    const cols = 16;
    const position: number[] = [];
    const depth: number[] = [];
    const index: number[] = [];
    const p = new THREE.Vector3();
    for (let j = 0; j <= rows; j++) {
      const s = from + ((to - from) * j) / rows;
      for (let i = 0; i <= cols; i++) {
        const x = (i / cols - 0.5) * 2 * 44;
        path.point(s, x, 0, p);
        position.push(p.x, level, p.z);
        // Shallow near the ends and the walls.
        const wide = this.wall(s, x > 0 ? -0.3 : Math.PI + 0.3) * 0.94;
        depth.push(Math.max(0, Math.min((wide - Math.abs(x)) * 0.8, (s - from) * 0.35, (to - s) * 0.35)));
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = j * (cols + 1) + i;
        const b = a + cols + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
    geometry.setIndex(index);
    geometry.computeBoundingSphere();
    return new Water(geometry, level, { deep: '#04202e', shallow: '#0f8a7a', foam: '#c8fff0', scale: 0.06, waves: 0.32, flow: 0.03 }, this.c.quality.mirror);
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    if (e.look === 'mushroom') {
      const f = this.c.path.frame(e.s, this.frame);
      const holder = new THREE.Group();
      const floor = -(f.height + 2.4);
      const o = this.stand(holder, 'mushroom_a', (e.high - floor) / 5.5, floor);
      // A narrow cap, because the bat is only stopped near the stem.
      o.scale.x = o.scale.z = o.scale.y * 0.62;
      o.rotation.y = e.phase;
      return holder;
    }
    if (e.look === 'crystal' && e.kind === 'ball') {
      // Spikes to all sides, a little longer than what it hits: between them there is only air.
      const holder = new THREE.Group();
      const key = e.id % 3;
      const geometry = this.urchins.get(key) ?? urchin(key);
      this.urchins.set(key, geometry);
      const material = surface('crystal', 'urchin');
      (material.uniforms.uTint as THREE.IUniform<THREE.Color>).value.set('#ff8ad8');
      const mesh = new THREE.Mesh(geometry, material);
      mesh.scale.setScalar(e.radius * 1.14);
      mesh.rotation.set(e.phase, e.phase * 1.7, 0);
      holder.add(mesh);
      return holder;
    }
    return super.obstacle(e);
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    for (const crowd of this.crowds) crowd.update(s);
    for (const { water, from, to } of this.lakes) {
      water.mesh.visible = s > from - 200 && s < to + 60;
      if (!water.mesh.visible) continue;
      const f = this.c.path.frame(s, this.frame);
      const y = f.py + flight.y * f.uy;
      if (y - water.level < 2.6 && Math.random() < dt * 9) water.ripple(f.px + f.rx * flight.x, f.pz + f.rz * flight.x, 0.8, G.uTime.value);
    }
    this.quake = Math.max(0, this.quake - dt * 0.12);
    if (this.quake > 0) {
      const k = 0.22 * this.quake * (this.c.gentle ? 0.4 : 1);
      camera.position.x += (Math.random() - 0.5) * k;
      camera.position.y += (Math.random() - 0.5) * k;
    }
  }

  before(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    // Only the nearest lake: one mirror image is enough for a picture.
    const lake = this.lakes.find(({ water }) => water.mesh.visible);
    if (lake) this.reflect(() => lake.water.mirror(renderer, scene, camera));
  }

  override cue(name: string): void {
    if (name === 'quake') this.quake = 1;
  }

  override dispose(): void {
    super.dispose();
    for (const { water } of this.lakes) water.dispose();
    for (const crowd of this.crowds) crowd.dispose();
    for (const geometry of this.urchins.values()) geometry.dispose();
  }
}
const DOWN = new THREE.Vector3(0, -1, 0);
