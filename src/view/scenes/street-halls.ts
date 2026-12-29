import * as THREE from 'three';

import { lightShaft } from '../air';
import { GLSL_HAZE, GLSL_SHARED, shared } from '../globals';
import type { SceneryContext } from '../scenery';
import { transform } from '../scatter';
import { type Face, Room } from './room';
import { type Quarter, StreetScenery } from './street';

/** A hall: a piece of the way with a roof over it. */
export interface Hall {
  zone: string;
  from: number;
  to: number;
}

/** Halls that follow one another without a break. */
export interface Run {
  from: number;
  to: number;
  halls: Hall[];
}

/** Halls are drawn up to this distance. */
const VIEW = 250;

/** The colour of the haze itself, so that nobody sees where it takes over. */
const duskMaterial = (): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    uniforms: shared(),
    vertexShader: 'varying vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * (viewMatrix * p); }',
    fragmentShader: `${GLSL_SHARED}${GLSL_HAZE} varying vec3 vP; void main() { gl_FragColor = vec4(hazeColor(normalize(vP - cameraPosition)), 1.0); }`,
  });

/** A town whose way also leads through halls: what the clock and the castle have in common. */
export abstract class HallScenery extends StreetScenery {
  protected readonly runs: Run[] = [];
  protected readonly rooms: Room[] = [];
  /** Things that are drawn only while the hero is near. */
  protected readonly strips: { mesh: THREE.Object3D; start: number; end: number; far: number }[] = [];
  /** Halls without walls, open to the sky. */
  protected readonly airy: ReadonlySet<string> = new Set();
  /** Closes a long row of halls where they are no longer drawn. Otherwise the night sky would shine in. */
  private readonly dusk = new THREE.Mesh(new THREE.PlaneGeometry(64, 76), duskMaterial());

  constructor(context: SceneryContext, seed: string) {
    super(context, seed);
    this.dusk.visible = false;
    this.dusk.userData.own = true;
    this.group.add(this.dusk);
  }

  /**
   * Finds the halls. `inner`: zones with a roof. `front`: a zone before them whose last part already lies
   * inside, and how much of it. `rest`: what is left of the last hall behind its end. A hall at the very
   * start goes on behind it.
   */
  protected findRuns(inner: ReadonlySet<string>, front: { zone: string; share: number } | null, rest: number): void {
    this.stretches.forEach(({ zone, from, to }, i) => {
      if (!inner.has(zone)) return;
      const before = this.stretches[i - 1];
      let run = this.runs.at(-1);
      if (!run || !before || !inner.has(before.zone)) {
        run = { from: !before ? from - 150 : front && before.zone === front.zone ? before.to - front.share : from + 4, to, halls: [] };
        this.runs.push(run);
      }
      run.halls.push({ zone, from: run.halls.length === 0 ? run.from : from, to });
      run.to = to;
    });
    for (const run of this.runs) {
      const last = run.halls.at(-1) as Hall;
      run.to -= last.to - last.from > 200 ? rest : 5;
      last.to = run.to;
    }
  }

  /** The halls the hero is in, `early` units before he enters them and `late` units after he has left. */
  protected runAt(s: number, early = 0, late = 0): Run | undefined {
    return this.runs.find((run) => s > run.from - early && s < run.to + late);
  }

  /** Light in the hall at this place, or `null` outside. */
  protected hallAt(run: Run, s: number): Quarter {
    const part = run.halls.find((hall) => s < hall.to) ?? (run.halls.at(-1) as Hall);
    return this.stretch((part.from + part.to) / 2).quarter;
  }

  // ------------------------------------------------------------------------------ helpers

  /** Puts a model inside, turned with the way. */
  protected put(model: string, s: number, x: number, y: number, turn = 0, scale: number | [number, number, number] = 1, color?: THREE.Color): void {
    const p = this.at(s, x, y);
    this.indoor.add(model, Math.max(0, s), transform(p.x, p.y, p.z, -this.c.path.heading(s) + turn, scale), color ? { color } : {});
  }

  /** The same outside, where things can be seen from far away. */
  protected set(model: string, s: number, x: number, y: number, turn = 0, scale: number | [number, number, number] = 1, options: { color?: THREE.Color; far?: string; variant?: string } = {}): void {
    const p = this.at(s, x, y);
    this.scatter.add(model, Math.max(0, s), transform(p.x, p.y, p.z, -this.c.path.heading(s) + turn, scale), options);
  }

  /** Something on a wall, its front to the way. */
  protected hang(model: string, s: number, x: number, y: number, scale: number | [number, number, number] = 1): void {
    this.put(model, s, x, y, (-Math.sign(x) * Math.PI) / 2, scale);
  }

  protected room(list: readonly Face[], from: number, to: number, step = 5, variant = ''): Room {
    const room = new Room(this.c.path, list, { from, to, step, chunk: 14, variant });
    this.group.add(room.group);
    this.rooms.push(room);
    return room;
  }

  /** Light that falls in from one side, seen in the dusty air. */
  protected beam(s: number, x: number, y: number, to: readonly [number, number], color: string, power: number, wide = 1.6, long = 30): void {
    const shaft = lightShaft(color, wide, wide * 2.4, long, power);
    shaft.position.copy(this.at(s, x, y));
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), this.at(s + 2, to[0], to[1]).sub(shaft.position).normalize());
    this.stand(shaft, s, 12);
  }

  /** A group that is drawn only from near by: `reach` = its half length along the way, `far` = seen from there. */
  protected stand(node: THREE.Object3D, s: number, reach = 12, far = 240): void {
    this.group.add(node);
    this.strips.push({ mesh: node, start: s - reach, end: s + reach, far });
  }

  /** A holder at a place of the way: X right, Y up, Z towards the hero. */
  protected holder(s: number, x = 0, y = 0): THREE.Group {
    const group = new THREE.Group();
    group.position.copy(this.at(s, x, y));
    group.rotation.y = -this.c.path.heading(s);
    return group;
  }

  /** Shows what is near. Call it in each frame. */
  protected showHalls(s: number): void {
    const back = this.rearView(s, 45);
    for (const room of this.rooms) room.update(s, VIEW, back);
    for (const { mesh, start, end, far } of this.strips) mesh.visible = end > s - back && start < s + far;
    const last = s + VIEW - 3;
    const run = this.runAt(s);
    this.dusk.visible = run !== undefined && last < run.to - 4 && !this.airy.has(this.stretch(s).zone) && !this.airy.has(this.stretch(last).zone);
    if (!this.dusk.visible) return;
    this.dusk.position.copy(this.at(last, 0, 1));
    this.dusk.rotation.y = -this.c.path.heading(last);
  }
}
