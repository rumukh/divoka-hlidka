import * as THREE from 'three';

import { fbm, noise3, smooth } from '../../core/noise';
import type { Flight } from '../../game/flight';
import type { Entity, Section } from '../../game/types';
import type { Lamp } from '../surface';
import { surface } from '../surface';
import { G } from '../globals';
import { blendMood, LevelScenery, type Mood, type SceneryContext } from '../scenery';
import { transform, transformAlong } from '../scatter';

/** Everything the flights under the ground have in common: rooms of rock around the way, and what grows in them. */

/** Shape, stone and light of one kind of room. */
export interface Room {
  /** Free space between the flight corridor and the rock: at the sides, above and below. */
  margin: number;
  roof: number;
  floor?: number;
  /** 1 = the ground is level from wall to wall. */
  flat?: number;
  rock: string;
  rock2: string;
  /** What grows on the ground, and how much of the ground it covers (0 to 1). */
  moss?: string;
  mossy?: number;
  /** Light in the cracks of the stone. */
  vein: string;
  mood: Mood;
}

export const mood = (ambient: string, low: string, haze: number, exposure = 1.05, more: Partial<Mood> = {}): Mood => ({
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
  ...more,
});

/** A part of the way that lies in one zone. */
export interface Part {
  zone: string;
  from: number;
  to: number;
  section: Section;
}

export interface CavernOptions {
  /** Where the rock ends: at this place of the path it opens, otherwise it is closed some way behind the end. */
  mouth?: number;
  /** Distance between two rows of the rock along the way, and number of faces around it. */
  step?: number;
  segments?: number;
  /** How far one can see. */
  view?: number;
  /** Length of the rock behind the end of the path. */
  beyond?: number;
  /** Variant of the rock, for one with a shine of its own. */
  stone?: string;
}

interface Ring {
  margin: number;
  roof: number;
  floor: number;
  flat: number;
  room: Room;
}

/** Rings of the rock every so many units. */
const GRID = 2;
/** The rock behind the hero and far ahead is not drawn. */
const BEHIND = 40;

export abstract class Cavern extends LevelScenery {
  protected readonly rock: THREE.ShaderMaterial;
  /** Where the rock ends. */
  protected readonly end: number;
  private readonly rings: Ring[] = [];
  private readonly walls: { mesh: THREE.Mesh; start: number; end: number }[] = [];
  private readonly sight: number;
  private readonly vein = new THREE.Color();

  constructor(
    context: SceneryContext,
    protected readonly rooms: Readonly<Record<string, Room>>,
    /** Stands in for zones without a room of their own. */
    private readonly usual: string,
    options: CavernOptions = {},
  ) {
    super(context, 60, options.view ?? 330, options.view ?? 330);
    const { path } = context;
    this.sight = (options.view ?? 330) + 230;
    this.rock = surface('rock', options.stone ?? 'cave');
    this.end = options.mouth ?? path.length + (options.beyond ?? 120);
    for (let s = 0; s <= path.length + GRID; s += GRID) {
      const room = this.room(s);
      this.rings.push({ margin: room.margin, roof: room.roof, floor: room.floor ?? Math.min(room.margin, 5) * 0.75, flat: room.flat ?? 0, room });
    }
    // Rooms open and close gradually.
    const reach = 7;
    for (let pass = 0; pass < 3; pass++) {
      const copy = this.rings.map((r) => [r.margin, r.roof, r.floor, r.flat] as const);
      this.rings.forEach((ring, i) => {
        let [m, h, d, l] = [0, 0, 0, 0];
        for (let k = -reach; k <= reach; k++) {
          const other = copy[Math.min(copy.length - 1, Math.max(0, i + k))] as readonly [number, number, number, number];
          m += other[0];
          h += other[1];
          d += other[2];
          l += other[3];
        }
        const n = 2 * reach + 1;
        ring.margin = m / n;
        ring.roof = h / n;
        ring.floor = d / n;
        ring.flat = l / n;
      });
    }
    this.build(options.step ?? GRID, options.segments ?? 76, options.mouth === undefined);
    blendMood(this.room(0).mood, 1, context.post);
    (this.rock.uniforms.uVein as THREE.IUniform<THREE.Color>).value.set(this.room(0).vein);
  }

  protected room(s: number): Room {
    return this.rooms[this.zone(Math.max(0, s))] ?? (this.rooms[this.usual] as Room);
  }

  /** All parts of the way in these zones. The night patrol mixes them, so there may be none or several. */
  protected parts(...zones: readonly string[]): Part[] {
    const { path, level } = this.c;
    return level.sections.flatMap((section, i) => {
      const from = path.starts[i] as number;
      return zones.includes(section.zone) ? [{ zone: section.zone, from, to: from + section.length, section }] : [];
    });
  }

  private ring(s: number): Ring {
    return this.rings[Math.min(this.rings.length - 1, Math.max(0, Math.round(s / GRID)))] as Ring;
  }

  /** Distance from the middle of the corridor to the rock in direction `angle` (0 = right, up = 90°). */
  protected wall(s: number, angle: number): number {
    const ring = this.ring(s);
    const f = this.c.path.frame(s, this.frame);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const a = f.width + ring.margin;
    const b = f.height + (sin > 0 ? ring.roof : ring.floor);
    const n = 2.5;
    let r = 1 / (Math.abs(cos / a) ** n + Math.abs(sin / b) ** n) ** (1 / n);
    const large = fbm(cos * 2.2 + s * 0.045, sin * 2.2, s * 0.021, 3);
    const middle = fbm(cos * 5 + 7, sin * 5, s * 0.075, 3);
    const strata = Math.abs(fbm(s * 0.02, r * sin * 0.32, 4.2, 2));
    // Mostly outwards, so that nothing pokes into the corridor.
    const space = 0.16 + Math.min(ring.margin, 28) * 0.022;
    r *= 1 + space * (0.65 + 0.9 * large);
    r += (0.9 + Math.min(ring.margin, 28) * 0.05) * (0.5 + 0.8 * middle) + strata * 1.6;
    if (ring.flat > 0 && sin < -0.02) {
      // Up to the walls the ground is level.
      const level = (f.height + ring.floor + 0.3 * middle) / -sin;
      r += (level - r) * ring.flat * smooth(a + 1.5, a - 1.5, Math.abs(cos) * level);
    }
    return r;
  }

  private build(step: number, segments: number, closed: boolean): void {
    const { path } = this.c;
    const end = closed ? this.end : this.end + 2;
    const chunk = 60;
    const rock = new THREE.Color();
    const other = new THREE.Color();
    const moss = new THREE.Color();
    const n = segments + 1;
    const p = new THREE.Vector3();
    for (let start = -16; start < end; start += chunk) {
      const rows = Math.ceil(Math.min(chunk, end - start) / step - 1e-6);
      const position = new Float32Array((rows + 1) * n * 3);
      const color = new Float32Array((rows + 1) * n * 3);
      for (let j = 0; j <= rows; j++) {
        const s = Math.min(start + j * step, end);
        const { room } = this.ring(s);
        const tail = path.length + 14;
        const shut = s < 0 ? Math.max(0.02, 1 - (s / -16) ** 2) : closed && s > tail ? Math.max(0.02, 1 - ((s - tail) / (end - tail)) ** 2.4) : 1;
        for (let i = 0; i <= segments; i++) {
          const angle = (i / segments) * Math.PI * 2;
          const r = this.wall(Math.max(0, s), angle) * shut;
          path.point(s, Math.cos(angle) * r, Math.sin(angle) * r, p);
          const k = (j * n + i) * 3;
          position[k] = p.x;
          position[k + 1] = p.y;
          position[k + 2] = p.z;
          const mix = noise3(p.x * 0.05, p.y * 0.05, p.z * 0.05);
          rock.set(room.rock).lerp(other.set(room.rock2), mix);
          const floor = smooth(-0.35, -0.85, Math.sin(angle));
          if (floor > 0) rock.lerp(moss.set(room.moss ?? '#4f9a8a'), floor * (room.mossy === undefined ? 0.35 * smooth(0.4, 0.7, noise3(p.x * 0.1 + 5, 0, p.z * 0.1)) : room.mossy * (0.55 + 0.45 * smooth(0.25, 0.65, noise3(p.x * 0.07 + 5, 0, p.z * 0.07)))));
          const depth = fbm(Math.cos(angle) * 5 + 7, Math.sin(angle) * 5, s * 0.075, 3);
          const ao = 0.98 - 0.42 * smooth(0, 0.6, depth) - 0.12 * smooth(0.1, -0.4, depth);
          color[k] = rock.r * ao;
          color[k + 1] = rock.g * ao;
          color[k + 2] = rock.b * ao;
        }
      }
      const index: number[] = [];
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < segments; i++) {
          const a = j * n + i;
          index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      // The seam at angle 0 gets matching normals.
      const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
      for (let j = 0; j <= rows; j++) melt(normal, j * n, normal, j * n + segments);
      const mesh = new THREE.Mesh(geometry, this.rock);
      mesh.userData.own = true;
      this.walls.push({ mesh, start, end: start + chunk });
      this.group.add(mesh);
    }
    // And so do the borders between neighbouring stretches.
    for (let w = 1; w < this.walls.length; w++) {
      const before = (this.walls[w - 1] as { mesh: THREE.Mesh }).mesh.geometry.getAttribute('normal') as THREE.BufferAttribute;
      const after = (this.walls[w] as { mesh: THREE.Mesh }).mesh.geometry.getAttribute('normal') as THREE.BufferAttribute;
      for (let i = 0; i < n; i++) melt(before, before.count - n + i, after, i);
    }
  }

  /** Point on the rock and the direction away from it. */
  protected onWall(s: number, angle: number, sink = 0.3): { p: THREE.Vector3; out: THREE.Vector3 } {
    const r = this.wall(s, angle) + sink;
    const p = this.at(s, Math.cos(angle) * r, Math.sin(angle) * r);
    const centre = this.at(s, 0, 0);
    return { p, out: centre.sub(p).normalize() };
  }

  /** About how far the ground lies below the corridor. */
  protected depth(s: number): number {
    return this.ring(s).floor;
  }

  /** Height of the ground at a distance `x` from the middle of the way, in path space. */
  protected ground(s: number, x: number): number {
    let y = -(this.c.path.frame(s, this.frame).height + this.ring(s).floor);
    for (let i = 0; i < 4; i++) {
      const angle = Math.atan2(y, x);
      y = Math.sin(angle) * this.wall(s, angle);
    }
    return y;
  }

  /** Point on the ground at a distance `x` from the middle of the way. */
  protected onFloor(s: number, x: number, sink = 0.1): THREE.Vector3 {
    return this.at(s, x, this.ground(s, x) - sink);
  }

  /** Adds a decoration. One that would stand in the way becomes smaller or is left out. Returns its size. */
  protected put(model: string, s: number, size: number, place: (size: number) => THREE.Matrix4, color?: THREE.Color): number {
    for (const share of [1, 0.8, 0.62, 0.48, 0.36]) {
      const matrix = place(size * share);
      if (this.inTheWay(model, s, matrix) > 0) continue;
      this.scatter.add(model, s, matrix, color ? { color: color.clone() } : {});
      return size * share;
    }
    return 0;
  }

  protected override finish(): void {
    // No moon shines down here, so nothing throws a shadow.
    this.scatter.build();
    super.finish();
  }

  /** Like `lamp`, but the light can be changed later. */
  protected light(position: THREE.Vector3, color: THREE.ColorRepresentation, radius: number, power = 1, flicker = 0): Lamp {
    return this.c.lamps.add({ position: position.clone(), color: new THREE.Color(color).multiplyScalar(power), radius, flicker });
  }

  /** The light at a place of the way; a flight may change it. */
  protected moodAt(s: number): Mood {
    return this.room(s).mood;
  }

  protected veinAt(s: number): THREE.ColorRepresentation {
    return this.room(s).vein;
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    blendMood(this.moodAt(s + 12), 1 - Math.exp(-dt * 1.4), this.c.post);
    (this.rock.uniforms.uVein as THREE.IUniform<THREE.Color>).value.lerp(this.vein.set(this.veinAt(s + 12)), 1 - Math.exp(-dt * 1.2));
    for (const wall of this.walls) wall.mesh.visible = wall.end > s - BEHIND && wall.start < s + this.sight;
    this.c.clear.copy(G.uHazeLow.value);
  }

  // ----------------------------------------------------------------------------- obstacles

  /** A model inside a holder for `obstacle`, with its foot at height `y`. */
  protected stand(holder: THREE.Group, name: string, scale: number, y: number, color?: string): THREE.Object3D {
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
  }

  /** Stones of the cave as obstacles: dripstones, pillars, crystals, ribs of rock. */
  override obstacle(e: Entity): THREE.Object3D | null {
    const f = this.c.path.frame(e.s, this.frame);
    const holder = new THREE.Group();
    const floor = -(f.height + this.ring(e.s).floor * 0.4 + 0.9);
    switch (e.look) {
      case 'stalagmite':
        this.stand(holder, e.id % 2 ? 'stalagmite_c' : 'stalagmite_b', (e.high - floor) / (e.id % 2 ? 11 : 7), floor).rotation.y = e.phase;
        return holder;
      case 'stalactite': {
        const top = f.height + 5;
        this.stand(holder, e.id % 2 ? 'stalactite_b' : 'stalactite_c', (top - e.low) / (e.id % 2 ? 11 : 16), top).rotation.y = e.phase;
        return holder;
      }
      case 'pillar': {
        const o = this.stand(holder, e.id % 2 ? 'pillar_a' : 'pillar_b', 1, floor - 1);
        // Above the highest place where somebody can be, also where the floor lies deep.
        o.scale.set((e.radius / 2.1) * 1.07, (f.height + 11 - floor) / 28, (e.radius / 2.1) * 1.07);
        o.rotation.y = e.phase;
        return holder;
      }
      case 'stone': {
        // A boulder in the current, or one that falls.
        const o = this.stand(holder, 'rock_c', 1, floor);
        o.scale.set(e.radius / 1.5, (e.high - floor) / 2.8, e.radius / 1.1);
        o.rotation.y = (e.phase - Math.PI) * 0.12;
        return holder;
      }
      case 'crystal':
        if (e.kind === 'fall') {
          // A slim, upright one: it must stand where it hurts.
          const o = this.stand(holder, 'crystal_b', (e.high - floor) / 5.5, floor, '#ff7a4a');
          o.scale.x = o.scale.z = e.radius / 1.5;
          o.rotation.y = e.phase;
        } else this.stand(holder, 'crystal_b', e.radius / 1.7, e.kind === 'ball' ? -e.radius : floor, '#c56bff').rotation.y = e.phase;
        return holder;
      default: {
        // A stone rib across the tunnel.
        const o = this.stand(holder, 'stalactite_c', 1, 0);
        const long = f.width * 2 + 8;
        o.scale.set(e.radius / 1.7, long / 16, e.radius / 1.7);
        o.rotation.z = Math.PI / 2;
        o.position.x = -long / 2;
        return holder;
      }
    }
  }
}

const one = new THREE.Vector3();
const two = new THREE.Vector3();
/** Gives two vertices the same normal. */
function melt(a: THREE.BufferAttribute, i: number, b: THREE.BufferAttribute, k: number): void {
  one.fromBufferAttribute(a, i).add(two.fromBufferAttribute(b, k)).normalize();
  a.setXYZ(i, one.x, one.y, one.z);
  b.setXYZ(k, one.x, one.y, one.z);
}

/** Places for `put`: upright, or growing out of the rock in direction `out`. */
export const standing = (p: THREE.Vector3, turn: number) => (size: number) => transform(p.x, p.y, p.z, turn, size);
export const growing = (p: THREE.Vector3, out: THREE.Vector3, turn: number) => (size: number) => transformAlong(p.x, p.y, p.z, out, turn, size);
