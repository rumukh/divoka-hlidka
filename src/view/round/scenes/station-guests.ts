import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { Round } from '../../../round/round';
import type { FoeKind } from '../../../round/types';
import type { Assets } from '../../assets';
import { type Tone, tones } from '../../mesher';
import { dress, materialName } from '../../surface';
import { Folk } from '../folk';
import { townsman } from '../market-people';
import { type Bench, BRASS, forged, IRON, made, NAVY, pillow, RED, rod } from './station-kit';
import { suitcase } from './station-luggage';
import { type Site, spot } from './station-site';

/** Who turns up at the station in disguise, and who has caught the mail train after all. */

/** What the hunters usually have on their heads, and how big those heads are: radius, and height of the brim. */
const HEADS: Partial<Record<FoeKind, { hat: readonly string[]; r: number; y: number }>> = { nimrod: { hat: ['felt', 'feather'], r: 0.33, y: 3.66 }, pytlik: { hat: ['plaid'], r: 0.47, y: 3.0 } };

/** A red cap with a badge of brass: whoever wears it must be a porter. */
export function porterCap(who: FoeKind, root: THREE.Object3D): void {
  const head = HEADS[who];
  const bone = root.getObjectByName(`${who}_hat`);
  if (!head || !bone) return;
  root.traverse((node) => {
    if (node instanceof THREE.Mesh && head.hat.includes(materialName(node.material))) node.visible = false;
  });
  const { r, y } = head;
  const cap = made((b) => {
    const cloth = b.of('cloth');
    cloth.lathe([0, y - r * 0.12, 0], [0, 1, 0], [[0, r * 1.02], [r * 0.5, r * 1.04], [r * 0.62, r * 1.16], [r * 0.86, r * 1.14], [r * 0.94, r * 0.9], [r * 0.95, 0.01]], 24, tones('#c9302c')[0] as Tone);
    b.of('claw').lathe([0, y, 0], [0, 1, 0], [[-0.02, r * 1.05], [r * 0.24, r * 1.07]], 24, tones('#1d1a26')[0] as Tone);
    // The peak, and the badge above it: a little suitcase.
    const peak = b.of('claw');
    const first = peak.size;
    for (let i = 0; i <= 10; i++) {
      const a = -1.05 + (i / 10) * 2.1;
      for (const [far, up] of [[1.02, 0], [1.56, -0.16]] as const) peak.vertex(Math.sin(a) * r * far, y + up * r, Math.cos(a) * r * far, 0, 1, 0.3, 0, 0, tones('#1d1a26')[0] as Tone);
    }
    for (let i = 0; i < 10; i++) {
      const q = first + i * 2;
      for (const [k, l, m] of [[0, 1, 2], [2, 1, 3], [0, 2, 1], [2, 3, 1]] as const) peak.triangle(q + k, q + l, q + m);
    }
    const badge = b.of('gold');
    pillow(badge, [0, y + r * 0.42, r * 1.1], [r * 0.56, r * 0.36, r * 0.1], r * 0.05, BRASS[1] as Tone, { fine: 1 });
    badge.tube([[-r * 0.1, y + r * 0.6, r * 1.1], [-r * 0.1, y + r * 0.7, r * 1.1], [r * 0.1, y + r * 0.7, r * 1.1], [r * 0.1, y + r * 0.6, r * 1.1]], r * 0.035, 5, BRASS[1] as Tone);
  });
  root.add(cap);
  root.updateMatrixWorld(true);
  bone.attach(cap);
}

/** Leaves of a maple that the rain has stuck to the ground. `kind`: 0 to 2. */
export function fallen(assets: Assets, kind: number): string {
  return forged(assets, `st_leaves${kind}`, (b) => {
    const random = new Random(`leaves${kind}`);
    const m = b.of('cloth');
    const colors = tones('#e8902a', '#d9552b', '#f0b840', '#c8442a', '#e8a33a');
    for (let i = 0; i < 4; i++) {
      const [x, z, r, turn] = [random.range(-1.4, 1.4), random.range(-1.4, 1.4), random.range(0.3, 0.46), random.range(0, 6.28)];
      const tone = colors[random.int(0, 4)] as Tone;
      const first = m.vertex(x, 0.06, z, 0, 1, 0, 0, 0, tone, 0.86);
      // Five points with notches between them, and a stem.
      const n = 22;
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * Math.PI * 2;
        const lobe = Math.abs(Math.cos(a * 2.5));
        const far = r * (0.42 + 0.58 * lobe ** 1.6) * (1 - 0.3 * Math.cos(a / 2) ** 8);
        m.vertex(x + Math.cos(a + turn) * far, 0.05 + 0.05 * lobe, z + Math.sin(a + turn) * far, 0, 1, 0, 0, 0, tone, 0.8 + 0.3 * lobe);
      }
      for (let k = 0; k < n; k++) m.triangle(first, first + 2 + k, first + 1 + k);
      rod(m, [x, 0.06, z], [x + Math.cos(turn) * r * 0.9, 0.05, z + Math.sin(turn) * r * 0.9], 0.018, tone, 4);
    }
  });
}

/** A lantern on a short post, for the edges of the wagons. */
export const beacon = (assets: Assets): string =>
  forged(assets, 'st_beacon', (b: Bench) => {
    b.of('gold').lathe([0, -0.5, 0], [0, 1, 0], [[0, 0.2], [0.5, 0.14], [1.5, 0.08]], 9, BRASS[2] as Tone);
    b.of('glow').lathe([0, 1, 0], [0, 1, 0], [[0, 0.2], [0.55, 0.3]], 6, new THREE.Color('#ffc468'));
    b.of('metal').lathe([0, 1.54, 0], [0, 1, 0], [[0, 0.42], [0.26, 0.12], [0.42, 0.02]], 6, IRON[1] as Tone);
    b.of('metal').lathe([0, 0.94, 0], [0, 1, 0], [[0, 0.14], [0.08, 0.26]], 6, IRON[1] as Tone);
  });

/** On the roof of the engine sits the snail who had missed his train, and the driver stands at the very front with his lantern. */
export class Guests {
  readonly group = new THREE.Group();
  private readonly snail: Folk;
  private readonly driver: THREE.Object3D;
  private readonly gaze = new THREE.Vector3();
  private readonly s: number;
  private t = 0;
  private near = false;

  constructor(site: Site, top: number) {
    const { assets, land } = site;
    const { from } = site.zone('engine');
    this.s = from + 53;
    const at = (s: number, x: number, y: number): THREE.Vector3 => spot(land, from + s, x, y, new THREE.Vector3());
    const turn = -land.path.heading(this.s);
    this.snail = new Folk(assets, 'snek', 14);
    this.snail.root.position.copy(at(53, -2.7, top + 1.15));
    this.snail.root.rotation.y = turn + 0.5;
    const trunk = made((b) => suitcase(b, [0, 0.36, 0], [1.1, 0.7, 0.8], RED, new Random('snail'), 0.3));
    trunk.position.copy(at(54.4, -3, top + 1.2));
    trunk.rotation.y = turn;
    this.driver = dress(assets.clone(townsman(assets, 2)));
    this.driver.position.copy(at(114.6, -2, top - 1.2));
    this.driver.rotation.y = turn + Math.PI + 0.5;
    this.driver.add(made((b) => {
      b.of('gold').tube([[0.9, 1.7, 0.5], [0.9, 1.5, 0.5]], 0.05, 6, BRASS[1] as Tone);
      b.of('glow').lathe([0.9, 0.9, 0.5], [0, 1, 0], [[0, 0.16], [0.5, 0.2]], 8, new THREE.Color('#ffc468'));
      b.of('metal').lathe([0.9, 1.4, 0.5], [0, 1, 0], [[0, 0.26], [0.16, 0.06]], 8, NAVY[0] as Tone);
    }));
    this.group.add(this.snail.root, trunk, this.driver);
  }

  update(dt: number, round: Round): void {
    const { body, path } = round;
    this.near = Math.abs(this.s - body.s) < 110;
    this.group.visible = this.near;
    if (!this.near) return;
    this.t += dt;
    path.point(body.s, body.x, body.y + 0.8, this.gaze);
    this.snail.root.worldToLocal(this.gaze);
    this.snail.update(dt, { mood: Math.abs(body.s - this.s) < 26 ? 'greet' : 'curious', t: this.t, gaze: this.gaze });
    this.driver.rotation.z = 0.03 * Math.sin(this.t * 2.3);
  }

  dispose(): void {
    this.snail.dispose();
  }
}
