import * as THREE from 'three';

import type { Flight } from '../../game/flight';
import { G } from '../globals';
import { place } from '../place';
import { transform } from '../scatter';
import { dress } from '../surface';
import { Copies } from './copies';
import type { Site } from './ink-banks';
import { INKS, LACQUER, match, WHITE } from './ink-kit';
import { melt, whole } from './ink-melt';
import { glassy, lively, polish } from './ink-print';
import { build } from './town-kit';

/**
 * Small people by the river whom nobody has to catch. An angler sits on a cork among the quills; he has a letter on his
 * hook and loses it every time. Workers have their lunch on a pen high above the way, side by side, like the builders
 * on a famous old photograph.
 */

const { damp, lerp, smoothstep } = THREE.MathUtils;

/** Where the angler sits, counted from the beginning of the quills. The reeds leave the view of him free: so far before him, and so far behind. */
export const ANGLER = { at: 262, x: -20, before: 46, behind: 10 } as const;
/** His hands, and from there to the tip of his rod. */
const HANDS = new THREE.Vector3(0.4, 3.1, 1.5);
const ROD = new THREE.Vector3(0, 4.6, 4.9);
/** Seconds from the bite until the letter comes out of the ink, and until it falls back. */
const CATCH = { out: 0.55, back: 2.1, high: 7 } as const;

/** The pen of the workers, counted from the beginning of the bridges: its point, how high it lies, and its size. */
const LUNCH = { at: 38, x: 27, y: 10.5, size: 1.2 } as const;
/** Where they sit on it, and where their bottles stand, in units of the pen. */
const SEATS = [-19.6, -23.3, -28.2, -31.7, -36.2] as const;
const DRINKS = [-25.8, -34] as const;

interface Angler {
  s: number;
  root: THREE.Group;
  rod: THREE.Object3D;
  line: THREE.Object3D;
  float: THREE.Object3D;
  letter: THREE.Object3D;
  /** Seconds since the bite; -1 = he is still waiting. */
  since: number;
}

export class Folk {
  private readonly bugs: Copies;
  private readonly anglers: Angler[] = [];
  private readonly lunches: number[] = [];
  /** How frightened the workers are. */
  private fright = 0;
  private readonly seat = new THREE.Object3D();
  private readonly tip = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();

  constructor(
    private readonly site: Site,
    group: THREE.Group,
    private readonly plunge: (position: THREE.Vector3, size: number, now: number) => void,
  ) {
    const { level, path, assets } = site;
    level.sections.forEach((section, i) => {
      if (section.challenges) return;
      const from = path.starts[i] as number;
      if (section.zone === 'quills') this.anglers.push(this.angler(from + ANGLER.at));
      else if (section.zone === 'nibs') this.lunch(from + LUNCH.at);
    });
    this.bugs = Copies.actors(assets, 'mosquito', this.anglers.length + this.lunches.length * SEATS.length);
    group.add(this.bugs.group);
  }

  private angler(s: number): Angler {
    const { site } = this;
    const root = new THREE.Group();
    const cork = whole(build((bench) => bench('skin').lathe([0, 0, 0], [0, 1, 0], [[-1.4, 2.1], [1, 2.6], [1.4, 2.4], [1.42, 0.01]], 18, (_t, i) => CORK[i > 1 ? 1 : 0] as THREE.Color)), polish());
    const rod = whole(build((bench) => match(bench('skin'), [0, 0, 0], [ROD.x, ROD.y, ROD.z], 0.2)), polish());
    const line = whole(build((bench) => bench('skin').beam([0, 0, 0], [0, -1, 0], 0.05, 0.05, WHITE, 0.01)), polish());
    const float = whole(build((bench) => {
      const skin = bench('skin');
      skin.lathe([0, 0, 0], [0, 1, 0], [[-0.6, 0.02], [-0.45, 0.4], [0, 0.62]], 14, WHITE);
      skin.lathe([0, 0, 0], [0, 1, 0], [[0, 0.62], [0.45, 0.4], [0.7, 0.08], [1.4, 0.05], [1.42, 0.01]], 14, LACQUER[0] as THREE.Color);
    }), polish());
    const letter = dress(site.assets.clone(melt(site.assets, 'letter_a', lively())), lively());
    letter.scale.setScalar(0.72);
    rod.position.copy(HANDS);
    root.add(cork, rod, line, float, letter);
    place(root, site.path, s, ANGLER.x, 0);
    root.position.y = site.ink(s);
    // Seen from the side, so that everybody understands what he is doing.
    root.rotateY(1.2);
    site.stand(root, s, s, 240);
    return { s, root, rod, line, float, letter, since: -1 };
  }

  private lunch(s: number): void {
    const { site } = this;
    const { path } = site;
    this.lunches.push(s);
    const { px, py, pz, rx, rz } = path.frame(s);
    const turn = -path.heading(s);
    const at = (x: number, y: number): readonly [number, number, number] => [px + rx * x, py + y, pz + rz * x];
    site.add('nib', s, transform(...at(LUNCH.x, LUNCH.y), turn, LUNCH.size), { variant: polish() });
    for (const [i, u] of DRINKS.entries()) site.add(i ? 'bottle_c' : 'bottle_d', s, transform(...at(LUNCH.x + u * LUNCH.size, LUNCH.y + 2.3), turn + 0.4, 0.42), { variant: glassy(), color: INKS[i ? 2 : 6] });
  }

  update(dt: number, flight: Flight): void {
    const { s } = flight;
    const { bugs } = this;
    bugs.begin();
    for (const one of this.anglers) if (one.s > s - 30 && one.s < s + 240) this.fish(one, dt, s);
    for (const at of this.lunches) if (at > s - 20 && at < s + 260) this.eat(at, dt, s);
    bugs.end();
  }

  /** A bite, a mighty pull, a letter in the air, and it is gone again. */
  private fish(one: Angler, dt: number, s: number): void {
    const { tip, p, m } = this;
    const { root, rod, line, float, letter } = one;
    const now = G.uTime.value;
    if (one.since < 0 && s > one.s - 78 && s < one.s) one.since = 0;
    const before = one.since;
    if (before >= 0) one.since += dt;
    const t = one.since;
    const { out, back, high } = CATCH;
    root.position.y = this.site.ink(one.s) + 0.2 * Math.sin(now * 1.5);
    const pull = t < 0 ? 0 : smoothstep(t, out - 0.2, out + 0.25) * (1 - smoothstep(t, back - 0.5, back)) + 0.25 * Math.exp(-Math.max(0, t - back) * 3) * Math.sin(Math.max(0, t - back) * 16);
    rod.rotation.x = 0.05 * Math.sin(now * 1.1) - 0.55 * pull;
    tip.copy(ROD).applyAxisAngle(X, rod.rotation.x).add(HANDS);
    const flies = t > out && t < back;
    const k = (t - out) / (back - out);
    const y = flies ? high * 4 * k * (1 - k) - 1 : t >= 0 && t <= out ? -0.7 * smoothstep(t, 0, 0.12) : 0.12 * Math.sin(now * 2.3);
    float.position.set(tip.x, y + (flies ? 1.4 : 0), tip.z);
    float.rotation.z = 0.12 * Math.sin(now * 2.9);
    line.position.copy(tip);
    line.scale.y = Math.max(0.1, tip.y - float.position.y - 1.3);
    letter.visible = flies;
    letter.position.set(tip.x, y, tip.z);
    letter.rotation.set(0, 0.5 * Math.sin(now * 21), 0.5 * Math.sin(now * 17));
    // The moment in which it leaves the ink, and the one in which it falls back.
    if ((before >= 0 && before < out && t >= out) || (before < back && t >= back)) this.plunge(p.copy(tip).setY(0).applyMatrix4(root.matrixWorld).setY(this.site.ink(one.s)), 1.7, now);
    root.updateMatrixWorld();
    // Afterwards he shakes his head about it.
    const sad = t > back ? Math.exp(-(t - back) * 0.9) : 0;
    this.bugs.add(m.multiplyMatrices(root.matrixWorld, transform(0, 3.3 + 0.3 * pull, -0.2, 0.5 * sad * Math.sin(now * 9), 4.6, -0.4 - 0.5 * pull, 0.06 * Math.sin(now * 2))));
  }

  /** They swing with the wind and chew. When somebody flies past below them, they jump. */
  private eat(at: number, dt: number, s: number): void {
    const { seat, site } = this;
    const now = G.uTime.value;
    this.fright = damp(this.fright, s > at - 58 && s < at + 6 ? 1 : 0, 6, dt);
    const { fright } = this;
    SEATS.forEach((u, i) => {
      const hop = fright * 1.1 * Math.abs(Math.sin(now * 8 + i * 1.3));
      place(seat, site.path, at, LUNCH.x + u * LUNCH.size, LUNCH.y + 4.3 + hop);
      seat.rotateY((i - 2) * 0.12 + 0.12 * Math.sin(now * 0.9 + i * 2));
      seat.rotateX(lerp(-0.5 + 0.07 * Math.sin(now * 7 + i * 1.9) * Math.max(0, Math.sin(now * 0.8 + i)), 0.3, fright));
      seat.rotateZ(0.06 * Math.sin(now * 1.7 + i) + 0.3 * fright * Math.sin(now * 13 + i * 2));
      seat.scale.setScalar(4.4 - 0.4 * (i % 2));
      seat.updateMatrix();
      this.bugs.add(seat.matrix);
    });
  }

  dispose(): void {
    this.bugs.dispose();
  }
}

const X = new THREE.Vector3(1, 0, 0);
const CORK = [new THREE.Color('#a8744a'), new THREE.Color('#d8a874')] as const;
