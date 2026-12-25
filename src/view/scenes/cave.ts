import * as THREE from 'three';

import { fbm, noise3, smooth } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity } from '../../game/types';
import { lightShaft, waterfall } from '../air';
import { G } from '../globals';
import { blendMood, LevelScenery, type Mood, type SceneryContext } from '../scenery';
import { transform, transformAlong } from '../scatter';
import { surface } from '../surface';
import { Water } from '../water';
import { Valley } from './valley';

/** Level 1: the crystal cave, from the bats' home to the waterfall. */

interface ZoneLook {
  /** Space between the flight corridor and the walls. */
  margin: number;
  /** Height above the corridor (the big hall opens upwards). */
  roof: number;
  colors: readonly string[];
  rock: string;
  rock2: string;
  vein: string;
  lampStep: number;
  crystals: number;
  mushrooms: number;
  drips: number;
  mood: Mood;
}

const mood = (ambient: string, low: string, haze: number, exposure = 1.05): Mood => ({
  ambientTop: ambient,
  ambientBottom: '#1d1a4a',
  moon: '#8fa8ff',
  moonPower: 0.0,
  hazeLow: low,
  hazeHigh: low,
  hazeMoon: '#000000',
  haze,
  mist: 0,
  mistHeight: 0,
  mistFall: 0.1,
  exposure,
});

const ZONES: Record<string, ZoneLook> = {
  home: { margin: 7, roof: 9, colors: ['#ffb347', '#ff9e5a'], rock: '#8a76a8', rock2: '#5c5a94', vein: '#ff9a4a', lampStep: 34, crystals: 0.3, mushrooms: 0.7, drips: 0.8, mood: mood('#6a5aa8', '#3a2a6e', 0.0095, 1.2) },
  tunnel: { margin: 3.5, roof: 3, colors: ['#1fd1c1', '#5b8cff'], rock: '#7a72ab', rock2: '#4e5796', vein: '#1fd1c1', lampStep: 24, crystals: 1, mushrooms: 0.6, drips: 1, mood: mood('#4a62b4', '#1f3380', 0.0105, 1.2) },
  crystal: { margin: 7, roof: 7, colors: ['#ff4fd8', '#8f5bff', '#5b8cff'], rock: '#8a6fb3', rock2: '#4f4a94', vein: '#e05bff', lampStep: 20, crystals: 2, mushrooms: 0.25, drips: 0.8, mood: mood('#6a4cb4', '#46238c', 0.0092, 1.2) },
  dark: { margin: 5, roof: 5, colors: ['#2a4a8f'], rock: '#565a80', rock2: '#3c4270', vein: '#0a1a33', lampStep: 95, crystals: 0.12, mushrooms: 0.1, drips: 1.4, mood: mood('#1c2458', '#0a1030', 0.017, 1.2) },
  hall: { margin: 26, roof: 34, colors: ['#1fd1c1', '#5b8cff', '#8f5bff'], rock: '#7d79b8', rock2: '#46549a', vein: '#38e0ff', lampStep: 26, crystals: 2.4, mushrooms: 1.6, drips: 1.6, mood: mood('#4f6ac0', '#2a4290', 0.0055, 1.25) },
  lake: { margin: 15, roof: 12, colors: ['#1fd1c1', '#37ffa8', '#5b8cff'], rock: '#6a86a8', rock2: '#3f5a94', vein: '#2bffb0', lampStep: 24, crystals: 1.5, mushrooms: 1.5, drips: 1.3, mood: mood('#3a78b4', '#155082', 0.0078, 1.2) },
  shake: { margin: 6, roof: 9, colors: ['#ff5a4a', '#ff8a3d', '#ff4fd8'], rock: '#94708f', rock2: '#5c4a86', vein: '#ff5a3a', lampStep: 22, crystals: 1.4, mushrooms: 0.1, drips: 1.2, mood: mood('#8a4c8c', '#5e2464', 0.0095, 1.2) },
  gate: { margin: 8, roof: 9, colors: ['#ffc45a', '#ffa04a', '#ff7ab8'], rock: '#a08ab0', rock2: '#6a5a9c', vein: '#ffcf6a', lampStep: 18, crystals: 0.8, mushrooms: 0.4, drips: 0.7, mood: mood('#8a6aa8', '#4a3078', 0.0088, 1.2) },
  exit: { margin: 4, roof: 4, colors: ['#7fb4ff', '#bcd8ff'], rock: '#8c94c8', rock2: '#5a6cb0', vein: '#9fd0ff', lampStep: 30, crystals: 0.5, mushrooms: 0.4, drips: 0.8, mood: mood('#6a88dc', '#4464b8', 0.0078, 1.2) },
  valley: { margin: 4, roof: 4, colors: ['#bcd8ff'], rock: '#8c94c8', rock2: '#5a6cb0', vein: '#9fd0ff', lampStep: 999, crystals: 0, mushrooms: 0, drips: 0, mood: Valley.MOOD },
};

const SEGMENTS = 76;

export class CaveScenery extends LevelScenery {
  private readonly rings: { margin: number; roof: number; look: ZoneLook }[] = [];
  private readonly walls: { mesh: THREE.Mesh; start: number; end: number }[] = [];
  private readonly rock: THREE.ShaderMaterial;
  private readonly water: Water | null = null;
  private readonly fall: ReturnType<typeof waterfall>;
  private readonly mouth: number;
  private readonly valley: Valley;
  private opened = 0;
  private quake = 0;

  constructor(context: SceneryContext) {
    super(context, 60, 330, 330);
    const { path } = context;
    this.rock = surface('rock', 'cave');
    this.mouth = this.zoneStart('valley');
    for (let s = 0; s <= path.length + 2; s += 2) {
      const look = ZONES[this.zone(s)] as ZoneLook;
      this.rings.push({ margin: look.margin, roof: look.roof, look });
    }
    // Rooms open and close gradually.
    for (let pass = 0; pass < 3; pass++) {
      const copy = this.rings.map((r) => ({ margin: r.margin, roof: r.roof }));
      const reach = 7;
      this.rings.forEach((ring, i) => {
        let m = 0;
        let h = 0;
        let n = 0;
        for (let k = -reach; k <= reach; k++) {
          const other = copy[Math.min(copy.length - 1, Math.max(0, i + k))] as { margin: number; roof: number };
          m += other.margin;
          h += other.roof;
          n++;
        }
        ring.margin = m / n;
        ring.roof = h / n;
      });
    }
    this.buildWalls();
    this.decorate();
    this.shafts();
    this.water = this.lake();
    if (this.water) this.group.add(this.water.mesh);

    this.fall = waterfall(46, 46);
    this.at(this.mouth, 0, 22, this.fall.position);
    this.fall.rotation.y = -path.heading(this.mouth);
    this.group.add(this.fall);
    this.valley = new Valley(context, this.mouth);
    this.group.add(this.valley.group);
    this.finish();
    blendMood((ZONES.home as ZoneLook).mood, 1, context.post);
    context.sky.mesh.visible = false;
    this.moonAt(this.mouth + 60, 15, 17);
  }

  /** Distance from the middle of the corridor to the rock in direction `angle` (0 = right, up = 90°). */
  private wall(s: number, angle: number): number {
    const i = Math.min(this.rings.length - 1, Math.max(0, Math.round(s / 2)));
    const ring = this.rings[i] as { margin: number; roof: number };
    const f = this.c.path.frame(s, this.frame);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const a = f.width + ring.margin;
    const b = f.height + (sin > 0 ? ring.roof : Math.min(ring.margin, 5) * 0.75);
    const n = 2.5;
    let r = 1 / (Math.abs(cos / a) ** n + Math.abs(sin / b) ** n) ** (1 / n);
    const large = fbm(cos * 2.2 + s * 0.045, sin * 2.2, s * 0.021, 3);
    const middle = fbm(cos * 5 + 7, sin * 5, s * 0.075, 3);
    const strata = Math.abs(fbm(s * 0.02, r * sin * 0.32, 4.2, 2));
    // Mostly outwards, so that nothing pokes into the corridor.
    const room = 0.16 + ring.margin * 0.022;
    r *= 1 + room * (0.65 + 0.9 * large);
    r += (0.9 + ring.margin * 0.05) * (0.5 + 0.8 * middle) + strata * 1.6;
    return r;
  }

  private buildWalls(): void {
    const { path } = this.c;
    const end = this.mouth + 2;
    const step = 2;
    const chunk = 60;
    const rock = new THREE.Color();
    const other = new THREE.Color();
    const moss = new THREE.Color('#4f9a8a');
    for (let start = -16; start < end; start += chunk) {
      const rows = Math.floor(Math.min(chunk, end - start) / step);
      const n = SEGMENTS + 1;
      const position = new Float32Array((rows + 1) * n * 3);
      const color = new Float32Array((rows + 1) * n * 3);
      const p = new THREE.Vector3();
      for (let j = 0; j <= rows; j++) {
        const s = start + j * step;
        const look = (this.rings[Math.min(this.rings.length - 1, Math.max(0, Math.round(s / 2)))] as { look: ZoneLook }).look;
        const closed = s < 0 ? Math.max(0.02, 1 - (s / -16) ** 2) : 1;
        for (let i = 0; i <= SEGMENTS; i++) {
          const angle = (i / SEGMENTS) * Math.PI * 2;
          const r = this.wall(Math.max(0, s), angle) * closed;
          path.point(s, Math.cos(angle) * r, Math.sin(angle) * r, p);
          const k = (j * n + i) * 3;
          position.set([p.x, p.y, p.z], k);
          const mix = noise3(p.x * 0.05, p.y * 0.05, p.z * 0.05);
          rock.set(look.rock).lerp(other.set(look.rock2), mix);
          const floor = smooth(-0.35, -0.85, Math.sin(angle));
          rock.lerp(moss, floor * 0.35 * smooth(0.4, 0.7, noise3(p.x * 0.1 + 5, 0, p.z * 0.1)));
          const depth = fbm(Math.cos(angle) * 5 + 7, Math.sin(angle) * 5, s * 0.075, 3);
          const ao = 0.98 - 0.42 * smooth(0, 0.6, depth) - 0.12 * smooth(0.1, -0.4, depth);
          color.set([rock.r * ao, rock.g * ao, rock.b * ao], k);
        }
      }
      const index: number[] = [];
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < SEGMENTS; i++) {
          const a = j * n + i;
          index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      // The seam at angle 0 gets matching normals.
      const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      for (let j = 0; j <= rows; j++) {
        a.fromBufferAttribute(normal, j * n).add(b.fromBufferAttribute(normal, j * n + SEGMENTS)).normalize();
        normal.setXYZ(j * n, a.x, a.y, a.z);
        normal.setXYZ(j * n + SEGMENTS, a.x, a.y, a.z);
      }
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, this.rock);
      mesh.userData.own = true;
      this.walls.push({ mesh, start, end: start + chunk });
      this.group.add(mesh);
    }
    // And so do the borders between neighbouring stretches.
    for (let w = 1; w < this.walls.length; w++) {
      const before = (this.walls[w - 1] as { mesh: THREE.Mesh }).mesh.geometry.getAttribute('normal') as THREE.BufferAttribute;
      const after = (this.walls[w] as { mesh: THREE.Mesh }).mesh.geometry.getAttribute('normal') as THREE.BufferAttribute;
      const n = SEGMENTS + 1;
      const offset = before.count - n;
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        a.fromBufferAttribute(before, offset + i).add(b.fromBufferAttribute(after, i)).normalize();
        before.setXYZ(offset + i, a.x, a.y, a.z);
        after.setXYZ(i, a.x, a.y, a.z);
      }
    }
  }

  /** Point on the rock and the direction away from it. */
  private onWall(s: number, angle: number, sink = 0.3): { p: THREE.Vector3; out: THREE.Vector3 } {
    const r = this.wall(s, angle) + sink;
    const p = this.at(s, Math.cos(angle) * r, Math.sin(angle) * r);
    const centre = this.at(s, 0, 0);
    return { p, out: centre.sub(p).normalize() };
  }

  private decorate(): void {
    const rng = new Random('cave-decor');
    const end = this.mouth - 14;
    const tone = new THREE.Color();
    let lampAt = 14;
    let side = 1;
    for (let s = 6; s < end; s += 3) {
      const zone = this.zone(s);
      const look = ZONES[zone] as ZoneLook;
      const lake = zone === 'lake';
      // Dripstones on the ceiling, stalagmites on the floor.
      if (rng.chance(0.34 * look.drips)) {
        const { p } = this.onWall(s + rng.range(-1.5, 1.5), Math.PI / 2 + rng.range(-1.05, 1.05), 0.8);
        const big = zone === 'hall' ? rng.range(1.1, 2.1) : rng.range(0.35, 0.8);
        this.put(rng.pick(['stalactite_a', 'stalactite_b', 'stalactite_c']), s, big, standing(p, rng.range(0, 6.3)));
      }
      if (rng.chance(0.24 * look.drips) && !lake) {
        const { p } = this.onWall(s, -Math.PI / 2 + rng.range(-1.05, 1.05) * (zone === 'hall' ? 1 : 0.95), 0.5);
        const model = rng.pick(['stalagmite_a', 'stalagmite_b', 'stalagmite_c']);
        const place = standing(p, rng.range(0, 6.3));
        this.put(model, s, zone === 'hall' ? rng.range(0.9, 1.9) : rng.range(0.35, 0.62), place);
      }
      if (rng.chance(0.2) && !lake) {
        const { p, out } = this.onWall(s, -Math.PI / 2 + rng.range(-1.2, 1.2), 0.5);
        const model = rng.pick(['rock_a', 'rock_b', 'rock_c', 'rock_d']);
        const place = growing(p, out, rng.range(0, 6.3));
        this.put(model, s, rng.range(0.4, 0.9), place);
      }
      // Crystals glow in the colours of the zone.
      if (rng.chance(0.22 * look.crystals)) {
        const angle = rng.chance(0.72) ? -Math.PI / 2 + rng.range(-1.7, 1.7) : rng.range(0, Math.PI);
        const { p, out } = this.onWall(s, angle, 0.45);
        const scale = zone === 'hall' ? rng.range(0.9, 2.2) : rng.range(0.45, 0.95);
        tone.set(rng.pick(look.colors));
        this.put(rng.pick(['crystal_a', 'crystal_b', 'crystal_c', 'crystal_d', 'crystal_d']), s, scale, growing(p, out, rng.range(0, 6.3)), tone);
      }
      if (rng.chance(0.16 * look.mushrooms)) {
        const { p, out } = this.onWall(s, -Math.PI / 2 + rng.range(-0.95, 0.95), 0.25);
        out.lerp(new THREE.Vector3(0, 1, 0), 0.75).normalize();
        const large = zone === 'hall' ? rng.range(0.9, 2) : rng.range(0.4, 0.75);
        tone.set(rng.pick(['#8fffe6', '#ffb0f0', '#a8c4ff']));
        const model = rng.pick(['mushroom_a', 'mushroom_b', 'mushroom_c']);
        const scale = this.put(model, s, large, growing(lake ? p : p.clone().setY(p.y - 0.1), out, rng.range(0, 6.3)), tone);
        if (scale > 0.8) this.glows.push({ position: p.clone().addScaledVector(out, 4 * scale), size: 7 * scale, color: tone.clone().multiplyScalar(0.25) });
      }
      // Main lights: a large crystal every few metres, left and right in turn.
      if (s > lampAt) {
        lampAt = s + look.lampStep * rng.range(0.8, 1.2);
        side = -side;
        const { p, out } = this.onWall(s, -Math.PI / 2 + side * rng.range(0.75, 1.5), 0.2);
        const color = rng.pick(look.colors);
        tone.set(color);
        let scale = zone === 'hall' ? rng.range(1.5, 2.6) : rng.range(0.7, 1.05);
        if (zone !== 'home' && zone !== 'dark') scale = this.put(rng.pick(['crystal_b', 'crystal_c']), s, scale, growing(p, out, rng.range(0, 6.3)), tone) || 0.4;
        this.lamp(p.clone().addScaledVector(out, 3.4 * scale), color, zone === 'hall' ? 46 : 26, zone === 'dark' ? 0.4 : 1.25, 0.12, 9 * scale);
      }
    }
    this.home(rng);
    this.landmarks();
  }

  /** Adds a decoration. One that would stand in the way becomes smaller or is left out. Returns its size. */
  private put(model: string, s: number, size: number, place: (size: number) => THREE.Matrix4, color?: THREE.Color): number {
    for (const share of [1, 0.8, 0.62, 0.48, 0.36]) {
      const matrix = place(size * share);
      if (this.inTheWay(model, s, matrix) > 0) continue;
      this.scatter.add(model, s, matrix, color ? { color: color.clone() } : {});
      return size * share;
    }
    return 0;
  }

  /** The bats' village at the beginning. */
  private home(rng: Random): void {
    const until = this.zoneStart('tunnel');
    let k = 0;
    for (let s = 14; s < until - 12; s += 13) {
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
  }

  private landmarks(): void {
    const { path } = this.c;
    // Old mine carts on the floor of the village.
    for (const [at, side, turn] of [[34, 1, 0.5], [82, -1, -0.8]] as const) {
      const { p } = this.onWall(at, -Math.PI / 2 + side * 0.62, 0.1);
      this.scatter.add('minecart', at, transform(p.x, p.y, p.z, -path.heading(at) + turn, 1.25));
    }
    // Rope bridges high above.
    for (const [zone, at, y] of [
      ['home', 96, 7.6],
      ['hall', 120, 13],
      ['hall', 300, 17],
      ['gate', 60, 9.6],
    ] as const) {
      const s = this.zoneStart(zone) + at;
      const p = this.at(s, 0, y);
      const hall = zone === 'hall';
      this.scatter.add('ropebridge', s, transform(p.x, p.y, p.z, -path.heading(s), [hall ? 3.6 : 1.75, hall ? 1.8 : 1.1, hall ? 1.8 : 1.1]));
    }
    // Pillars of the great hall.
    for (const at of [70, 210, 330]) {
      const s = this.zoneStart('hall') + at;
      const x = at === 210 ? 24 : -24;
      const p = this.at(s, x, 0);
      const floor = this.at(s, x, -this.wall(s, -Math.PI / 2) * 0.98);
      this.scatter.add(at === 210 ? 'pillar_b' : 'pillar_a', s, transform(p.x, floor.y - 1, p.z, at, [1.7, 2.1, 1.7]));
    }
  }

  private shafts(): void {
    const start = this.zoneStart('hall');
    const list: [number, number, number][] = [
      [40, -9, 1],
      [150, 12, 1.25],
      [255, -14, 1.15],
      [350, 6, 1],
    ];
    for (const [at, x, k] of list) {
      const s = start + at;
      const shaft = lightShaft('#a9c6ff', 3.2 * k, 8.5 * k, 74, 1.1);
      this.at(s, x, 40, shaft.position);
      shaft.rotation.set(0.12, 0, x > 0 ? 0.14 : -0.12);
      this.group.add(shaft);
      this.lamp(this.at(s, x * 0.8, -this.c.path.frame(s, this.frame).height), '#a9c6ff', 34, 0.8);
    }
  }

  private lake(): Water | null {
    const from = this.zoneStart('lake') + 14;
    const to = this.zoneStart('shake') - 10;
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
    const f = this.c.path.frame(e.s, this.frame);
    const holder = new THREE.Group();
    const add = (name: string, scale: number, y: number, color?: string): THREE.Object3D => {
      const o = this.model(name, color ? `tint${color}` : '');
      if (color) {
        o.traverse((n) => {
          if (n instanceof THREE.Mesh && (n.material as THREE.ShaderMaterial).name === 'crystal') ((n.material as THREE.ShaderMaterial).uniforms.uTint as THREE.IUniform<THREE.Color>).value.set(color);
        });
      }
      o.scale.setScalar(scale);
      o.position.y = y;
      holder.add(o);
      return o;
    };
    const floor = -(f.height + 2.4);
    switch (e.look) {
      case 'stalagmite':
        add(e.id % 2 ? 'stalagmite_c' : 'stalagmite_b', (e.high - floor) / (e.id % 2 ? 11 : 7), floor).rotation.y = e.phase;
        return holder;
      case 'stalactite': {
        const top = f.height + 5;
        add(e.id % 2 ? 'stalactite_b' : 'stalactite_c', (top - e.low) / (e.id % 2 ? 11 : 16), top).rotation.y = e.phase;
        return holder;
      }
      case 'pillar': {
        const o = add(e.id % 2 ? 'pillar_a' : 'pillar_b', 1, floor - 1);
        o.scale.set((e.radius / 2.1) * 1.07, (f.height * 2 + 12) / 28, (e.radius / 2.1) * 1.07);
        o.rotation.y = e.phase;
        return holder;
      }
      case 'crystal':
        if (e.kind === 'fall') {
          // A slim, upright one: it must stand where it hurts.
          const o = add('crystal_b', (e.high - floor) / 5.5, floor, '#ff7a4a');
          o.scale.x = o.scale.z = e.radius / 1.5;
          o.rotation.y = e.phase;
        } else add('crystal_b', e.radius / 1.7, e.kind === 'ball' ? -e.radius : floor, '#c56bff').rotation.y = e.phase;
        return holder;
      case 'mushroom': {
        const o = add('mushroom_a', (e.high - floor) / 5.5, floor);
        // A narrow cap, because the bat is only stopped near the stem.
        o.scale.x = o.scale.z = o.scale.y * 0.62;
        o.rotation.y = e.phase;
        return holder;
      }
      default: {
        // A stone rib across the tunnel.
        const o = add('stalactite_c', 1, 0);
        const long = f.width * 2 + 8;
        o.scale.set(e.radius / 1.7, long / 16, e.radius / 1.7);
        o.rotation.z = Math.PI / 2;
        o.position.x = -long / 2;
        return holder;
      }
    }
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const outside = s > this.mouth - 1;
    const look = ZONES[this.zone(s + 12)] as ZoneLook;
    blendMood(outside ? Valley.MOOD : look.mood, 1 - Math.exp(-dt * (outside ? 5 : 1.4)), this.c.post);
    (this.rock.uniforms.uVein as THREE.IUniform<THREE.Color>).value.lerp(vein.set(look.vein), 1 - Math.exp(-dt * 1.2));
    for (const wall of this.walls) wall.mesh.visible = wall.end > s - 40 && wall.start < s + 560 && s < this.mouth + 40;
    const nearMouth = s > this.mouth - 330;
    this.c.sky.mesh.visible = nearMouth;
    this.c.clear.copy(G.uHazeLow.value);
    this.valley.group.visible = nearMouth;
    if (nearMouth) this.valley.update(dt, flight, camera);
    // The curtain opens for the bat.
    if (s > this.mouth - 26) this.opened = Math.min(1, this.opened + dt * 1.8);
    const u = this.fall.material.uniforms as Record<string, THREE.IUniform>;
    (u.uOpen as THREE.IUniform).value = this.opened;
    (u.uHole as THREE.IUniform<THREE.Vector2>).value.set(flight.x, flight.y - 22);
    this.fall.visible = nearMouth && s < this.mouth + 30;
    if (this.water) {
      const f = this.c.path.frame(s, this.frame);
      const y = f.py + flight.y * f.uy;
      this.water.mesh.visible = s > this.zoneStart('lake') - 200 && s < this.zoneStart('shake') + 60;
      if (this.water.mesh.visible && y - this.water.level < 2.6 && Math.random() < dt * 9) this.water.ripple(f.px + f.rx * flight.x, f.pz + f.rz * flight.x, 0.8, G.uTime.value);
    }
    this.quake = Math.max(0, this.quake - dt * 0.12);
    if (this.quake > 0) {
      camera.position.x += (Math.random() - 0.5) * 0.22 * this.quake;
      camera.position.y += (Math.random() - 0.5) * 0.22 * this.quake;
    }
  }

  before(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const { water } = this;
    if (water?.mesh.visible) this.reflect(() => water.mirror(renderer, scene, camera));
    if (this.valley.group.visible) this.valley.before(renderer, scene, camera);
  }

  override cue(name: string): void {
    if (name === 'quake') this.quake = 1;
  }

  override dispose(): void {
    super.dispose();
    this.water?.dispose();
    this.valley.dispose();
  }
}
const vein = new THREE.Color();

/** Places for `put`: upright, or growing out of the rock in direction `out`. */
const standing = (p: THREE.Vector3, turn: number) => (size: number) => transform(p.x, p.y, p.z, turn, size);
const growing = (p: THREE.Vector3, out: THREE.Vector3, turn: number) => (size: number) => transformAlong(p.x, p.y, p.z, out, turn, size);
