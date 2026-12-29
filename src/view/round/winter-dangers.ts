import * as THREE from 'three';

import type { Danger } from '../../round/dangers';
import type { Round, Way } from '../../round/round';
import type { Assets } from '../assets';
import { dress } from '../surface';
import { ice } from './ice';
import { Powder, Puffs } from './powder';
import { board, bough, boulder, cushion, join, lerp, mottled, part, tone, turned, type Vec } from './shapes';
import type { DangerMaker, SwitchMaker } from './things';
import { icicles } from './winter-pieces';
import { SNOWY } from './winter-trees';

/** What falls, rolls, slides and spurts in winter. */

const SNOW = tone('#ffffff');
const BLUE = tone('#c3d4f4');

const grown = (assets: Assets, model: string, variant = ''): THREE.Object3D => {
  const root = dress(assets.clone(model), variant);
  root.position.set(0, 0, 0);
  return root;
};

/** A few lumps of snow in one. */
function lumps(r: number, seed: number): THREE.BufferGeometry {
  const ball = (x: number, y: number, z: number, s: number, i: number): THREE.BufferGeometry => turned([x, y, z], [[-s, 0.02], [-s * 0.7, s * 0.68], [-s * 0.1, s], [s * 0.5, s * 0.82], [s * 0.86, s * 0.42], [s, 0.02]], (k, _a, p, out) => mottled(out, k < 2 ? BLUE : SNOW, p, 0.05, 1.5), { sides: 12, wobble: 0.24, seed: seed + i * 5 });
  return join([ball(0, 0, 0, r * 0.82, 0), ball(r * 0.5, -r * 0.2, r * 0.25, r * 0.5, 1), ball(-r * 0.48, -r * 0.12, -r * 0.2, r * 0.54, 2), ball(0.1 * r, -r * 0.24, -r * 0.55, r * 0.46, 3), ball(-r * 0.15, r * 0.4, r * 0.3, r * 0.42, 4)]);
}

/** Snow from a branch. It trickles before it comes, and afterwards it lies there as a heap. */
const load: DangerMaker = (d, { random }) => {
  const r = d.size[0];
  const root = new THREE.Group();
  const pile = part(lumps(r, random.range(0, 40)), 'snow');
  root.add(pile);
  const trickle = new Powder({ count: 26, box: [r * 0.5, Math.max(1, d.drop), r * 0.5], size: 0.16, mode: 'fall', speed: 5 });
  trickle.mesh.position.y = -Math.max(1, d.drop) - r;
  root.add(trickle.mesh);
  let down = 0;
  return {
    root,
    update(power, _turn, _now, dt) {
      const landed = d.began >= 0 && power < 2;
      trickle.power = d.began < 0 ? 0.7 : 0;
      down = landed ? Math.min(1, down + dt * 6) : 0;
      pile.scale.set(1 + 0.6 * down, 1 - 0.58 * down, 1 + 0.6 * down);
      pile.position.y = -r * 0.62 * down;
      if (d.began >= 0 && !landed) pile.rotation.x += dt * 1.4;
    },
  };
};

/** A curtain of snow that comes down from a branch again and again. */
const shower: DangerMaker = (d, { random }) => {
  const [deep, wide, high] = d.size;
  const root = new THREE.Group();
  const tall = high * 2 + 3.4;
  const fall = new Powder({ count: Math.round(34 * wide), box: [wide, tall, deep * 0.8], size: 0.62, mode: 'fall', speed: 11 });
  fall.mesh.position.y = -high;
  const trickle = new Powder({ count: Math.round(9 * wide), box: [wide * 0.9, tall, deep * 0.4], size: 0.15, mode: 'fall', speed: 5 });
  trickle.mesh.position.y = -high;
  root.add(fall.mesh, trickle.mesh);
  // Lumps in it: this is what hurts.
  const falling = Array.from({ length: Math.round(wide * 1.1) }, (_, i) => {
    const mesh = part(lumps(random.range(0.4, 0.75), i * 7), 'snow');
    const at = { x: lerp(-wide, wide, (i + 0.5) / Math.round(wide * 1.1)) + random.range(-0.3, 0.3), z: random.range(-0.6, 0.6) * deep, late: random.range(0, 0.3), turn: random.range(-4, 4) };
    root.add(mesh);
    return { mesh, at };
  });
  let t = 9;
  let before = 0;
  return {
    root,
    update(power, _turn, _now, dt) {
      if (power === 2 && before < 2) t = 0;
      before = power;
      t += dt;
      fall.power = THREE.MathUtils.damp(fall.power, power === 2 ? 1 : 0, power === 2 ? 16 : 7, dt);
      trickle.power = power === 2 ? 0 : 0.14 + 0.86 * power;
      for (const { mesh, at } of falling) {
        const since = t - at.late;
        const y = tall - high - 0.5 * 40 * since * since;
        mesh.visible = since > 0 && y > -high - 0.8;
        mesh.position.set(at.x, y, at.z);
        mesh.rotation.set(since * at.turn, 0, since * at.turn * 0.6);
      }
    },
  };
};

/** A ball of snow with all kinds of things in it that it has met on its way. It gets bigger if the script says so. */
export function snowball(r: number, seed: number, variant = ''): THREE.Group {
  const root = new THREE.Group();
  const sides = r > 3 ? 40 : 22;
  const rows = r > 3 ? 22 : 12;
  const outline = Array.from({ length: rows }, (_, i): [number, number] => {
    const a = lerp(-Math.PI / 2 + 0.03, Math.PI / 2 - 0.03, i / (rows - 1));
    return [Math.sin(a) * r, Math.cos(a) * r];
  });
  root.add(part(turned([0, 0, 0], outline, (_i, _a, p, out) => mottled(out, SNOW, p, 0.07, 2.4 / r), { sides, wobble: 0.1, seed }), 'snow', variant));
  const twigs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + seed;
    const up = -0.9 + (i / 9) * 1.8;
    const w = Math.sqrt(1 - up * up);
    const n: Vec = [Math.cos(a) * w, up, Math.sin(a) * w];
    const end = (f: number, s = 0): Vec => [n[0] * r * f + s * n[2] * r, n[1] * r * f, n[2] * r * f - s * n[0] * r];
    twigs.push(bough([end(0.9), end(1.08, 0.03), end(1.2, 0.09)], (t) => r * 0.035 * (1 - 0.7 * t), (_t, _b, _p, out) => out.copy(tone('#5f4432')), { sides: 5, rows: 5 }));
    if (i % 3 === 0) twigs.push(turned(end(1.0), [[-r * 0.09, 0.01], [0, r * 0.07], [r * 0.11, 0.01]], (_i, _b, _p, out) => out.copy(tone('#8a5a34')), { sides: 7 }));
  }
  root.add(part(join(twigs), 'bark', 'still'));
  return root;
}

/** How far a ball has turned that grows while it rolls. */
const rolled = (d: Danger, gone: number): number => {
  const r = d.size[0];
  const grow = d.run?.grow;
  if (grow === undefined || grow >= 1) return gone / r;
  const whole = Math.hypot(d.run?.s ?? 0, d.run?.x ?? 0);
  return (whole / (r * (1 - grow))) * Math.log((grow + ((1 - grow) * gone) / whole) / grow);
};

const rolling: DangerMaker = (d, { random }) => {
  const r = d.size[0];
  const root = new THREE.Group();
  const ball = snowball(r, random.range(0, 30));
  const { s = 0, x = 0 } = d.run ?? { s: 1 };
  const n = Math.hypot(s, x) || 1;
  const axis = new THREE.Vector3(-(s / n), 0, -(x / n));
  const dust = new Powder({ count: 16, box: [r * 0.8, r * 0.7, r * 0.8], size: r * 0.5, mode: 'cloud', speed: 9 });
  dust.mesh.position.set((-x / n) * r * 0.9, -r, (s / n) * r * 0.9);
  root.add(ball, dust.mesh);
  dust.power = 0.6;
  return { root, update: (_power, turn) => void ball.quaternion.setFromAxisAngle(axis, rolled(d, turn)) };
};

/** An icicle as long as she is tall. It breaks when it lands. */
const icicle: DangerMaker = (d, { random }) => {
  const root = new THREE.Group();
  const seed = random.range(0, 30);
  const shape = turned([0, 0, 0], [[-1.7, 0.01], [-1.2, 0.12], [-0.4, 0.26], [0.4, 0.38], [1, 0.5], [1.15, 0.3]], (k, _a, _p, out) => out.setRGB(k > 3 ? 0.7 : 0.05, 1, 0.7), { sides: 9, wobble: 0.26, seed });
  const whole = ice(shape);
  const broken = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const a = i * 1.1;
    const piece = ice(turned([0, 0, 0], [[-0.4, 0.02], [-0.1, 0.16], [0.3, 0.12], [0.4, 0.02]], (_k, _a, _p, out) => out.setRGB(0.1, 1, 0.7), { sides: 6, wobble: 0.3, seed: i }));
    piece.position.set(Math.cos(a) * (0.4 + 0.1 * i), -d.size[0] + 0.12, Math.sin(a) * (0.4 + 0.12 * i));
    piece.rotation.set(1.5, a, i);
    broken.add(piece);
  }
  broken.visible = false;
  root.add(whole, broken);
  return {
    root,
    update(power) {
      const landed = d.began >= 0 && power < 2;
      whole.visible = !landed;
      broken.visible = landed;
    },
  };
};

/** Water that still runs behind the ice spurts out of a hole. */
const spout: DangerMaker = (d, { random }) => {
  const [deep, wide, high] = d.size;
  const root = new THREE.Group();
  // A cornice of snow that sticks to the ice, with icicles below it.
  const lip = new THREE.Group();
  const lumps = [0, 1, 2].map((i) => turned([(i - 1) * wide * 0.62, high * (i === 1 ? 0.12 : 0), -deep + 0.25], [[-0.5, 0.05], [-0.34, wide * 0.5], [0.05, wide * 0.62], [0.42, wide * 0.42], [0.62, 0.02]], (k, _a, p, out) => mottled(out, tone(k < 2 ? '#c3d4f4' : '#ffffff'), p, 0.04, 2), { sides: 13, wobble: 0.24, seed: i * 5, wideZ: 0.9 }));
  lip.add(part(join(lumps), 'snow'));
  const hang = icicles(random, 7, 1, (t) => [(t - 0.5) * wide * 1.9, -0.3, -deep + 0.9 - Math.abs(t - 0.5)]);
  if (hang) lip.add(ice(hang));
  lip.position.y = high * 0.86;
  root.add(lip);
  const jet = new Powder({ count: 80, box: [wide * 0.72, high * 2.2, deep * 0.5], size: 0.8, mode: 'fall', speed: 9 });
  jet.mesh.position.set(0, -high * 1.25, -deep + 0.95);
  const crumbs = new Powder({ count: 26, box: [wide * 0.6, high * 2.2, 0.2], size: 0.17, mode: 'fall', speed: 6 });
  crumbs.mesh.position.copy(jet.mesh.position);
  root.add(jet.mesh, crumbs.mesh);
  return {
    root,
    update(power, _turn, now, dt) {
      jet.power = THREE.MathUtils.damp(jet.power, power === 2 ? 1 : 0, power === 2 ? 20 : 8, dt);
      crumbs.power = Math.min(1, power);
      // It trembles before it lets go.
      lip.position.x = power > 0 && power < 2 ? 0.05 * Math.sin(now * 41) : 0;
    },
  };
};

/** A stone of polished granite with a handle: somebody plays curling. */
const curling: DangerMaker = (d, { random }) => {
  const r = d.size[0];
  const root = new THREE.Group();
  const stone = turned([0, -r, 0], [[0, r * 0.5], [0.06 * r, r * 0.84], [r * 0.4, r * 1.04], [r * 0.62, r * 1.02], [r * 0.95, r * 0.8], [r * 1.02, r * 0.4], [r * 1.03, 0.01]], (k, _a, p, out) => mottled(out, tone(k === 3 ? '#a9b4c6' : '#7c8798'), p, 0.24, 5), { sides: 26 });
  root.add(part(stone, 'claw'));
  const color = tone(random.pick(['#e2432e', '#ffc21a', '#2f7fe0']));
  const handle = [bough([[0, r * 0.02, r * 0.3], [0, r * 0.36, r * 0.28], [0, r * 0.4, -r * 0.1], [0, r * 0.38, -r * 0.5]], () => r * 0.1, (_t, _a, _p, out) => out.copy(color), { sides: 8, rows: 12, rough: 0 }), turned([0, r * 0.02, 0], [[-0.02, r * 0.62], [0.05, r * 0.6], [0.06, 0.01]], (_k, _a, _p, out) => out.copy(color), { sides: 22 })];
  root.add(part(join(handle), 'skin'));
  const spray = new Powder({ count: 10, box: [r, 0.4, r], size: 0.4, mode: 'cloud', speed: 12 });
  spray.mesh.position.y = -r;
  spray.power = 0.35;
  root.add(spray.mesh);
  return { root, update: (_power, _turn, now) => void (root.children[1] as THREE.Object3D).rotation.set(0, now * 0.8, 0) };
};

/** A merry-go-round on the ice: a wheel on a stake, a long pole, and a sledge at its end. */
const carousel: DangerMaker = (d, { season, random }) => {
  const [half, , high] = d.size;
  const root = new THREE.Group();
  const wood = tone(season.wood);
  const dark = tone('#6b4d36');
  const pole = [bough([[0, 0, half - 0.4], [0.05, 0.05, half * 0.4], [0, 0.04, -half * 0.4], [0, 0, -half + 0.5]], (t) => 0.19 - 0.05 * Math.abs(t - 0.5), (_t, _a, p, out) => mottled(out, wood, p, 0.2, 1), { sides: 9, rows: 20, rough: 0.05 })];
  // The wheel of an old cart lies on the stake.
  const wheel: THREE.BufferGeometry[] = [];
  const rim: Vec[] = Array.from({ length: 17 }, (_, i) => [Math.cos((i / 16) * Math.PI * 2) * 1.15, 0.28, Math.sin((i / 16) * Math.PI * 2) * 1.15]);
  wheel.push(bough(rim, () => 0.11, (_t, _a, p, out) => mottled(out, dark, p, 0.2, 1), { sides: 7, rows: 34, rough: 0.05 }));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    wheel.push(bough([[Math.cos(a) * 0.15, 0.28, Math.sin(a) * 0.15], [Math.cos(a) * 0.6, 0.28, Math.sin(a) * 0.6], [Math.cos(a) * 1.12, 0.28, Math.sin(a) * 1.12]], () => 0.055, (_t, _a, p, out) => mottled(out, wood, p), { sides: 5, rows: 4 }));
  }
  wheel.push(turned([0, 0, 0], [[-1.5, 0.3], [-0.6, 0.24], [0.2, 0.2], [0.62, 0.17], [0.7, 0.02]], (_i, _a, p, out) => mottled(out, dark, p), { sides: 10 }));
  root.add(part(join([...pole, ...wheel]), 'wood'));
  // A small sledge at one end, a lump of snow on a board at the other.
  const sledge: THREE.BufferGeometry[] = [];
  const z = -half + 0.7;
  for (const side of [-1, 1]) sledge.push(bough([[side * 0.42, 0, z - 0.75], [side * 0.42, -0.42, z - 0.7], [side * 0.42, -high - 0.2, z - 0.1], [side * 0.42, -high - 0.2, z + 0.8]], () => 0.055, (_t, _a, _p, out) => out.copy(tone('#c8443a')), { sides: 6, rows: 12, rough: 0 }));
  for (let i = 0; i < 5; i++) sledge.push(board([0, -0.18, z - 0.55 + i * 0.3], [1.04, 0.08, 0.24], mottled(new THREE.Color(), wood, new THREE.Vector3(i * 3, 0, 0), 0.15)));
  root.add(part(join(sledge), 'wood'));
  root.add(part(join([cushion(0.42, 0.5, random, SNOW, { y: -0.12, z, thick: 0.24 }), turned([0, 0.1, half - 0.6], [[-0.6, 0.05], [-0.4, 0.45], [0, 0.52], [0.36, 0.3], [0.44, 0.02]], (_i, _a, p, out) => mottled(out, SNOW, p, 0.05), { sides: 12, wobble: 0.1 })]), 'snow'));
  const flag = [bough([[0, 0.6, 0], [0, 1.4, 0], [0.03, 2.4, 0]], () => 0.035, (_t, _a, _p, out) => out.copy(tone('#fff6e6')), { sides: 5, rows: 5, rough: 0 }), board([0, 2.1, -0.42], [0.03, 0.5, 0.8], tone('#e2432e'), { bevel: 0.01 })];
  root.add(part(join(flag), 'cloth'));
  return { root };
};

/** A young fir beside the track of the sledge. */
const stub: DangerMaker = (d, { assets, random }) => {
  const root = new THREE.Group();
  const fir = grown(assets, random.pick([SNOWY.firC, SNOWY.firC, SNOWY.firB]));
  const size = (d.size[0] / 0.95) * random.range(0.95, 1.12);
  fir.scale.setScalar(size * (fir.name === SNOWY.firB ? 0.78 : 1));
  fir.position.y = -d.size[0] - 0.1;
  fir.rotation.y = random.range(0, 6.28);
  root.add(fir);
  return { root };
};

/** A rock that looks out of the snow. */
const reef: DangerMaker = (d, { season, random }) => {
  const r = d.size[0];
  const seed = random.range(0, 40);
  const [wall, cap] = boulder(r * 0.86, r * 0.8, r * 1.9, (_deep, p, out) => mottled(out, tone(season.rock), p, 0.24, 0.8, seed), (p, out) => mottled(out, tone(season.rock), p, 0.2), { square: 2.4, bulge: r * 0.24, rough: r * 0.2, edge: r * 0.4, seed });
  const root = new THREE.Group();
  const stone = part(join([wall, cap]), 'rock');
  stone.position.y = r * 0.9;
  root.add(stone, part(cushion(r * 0.8, r * 0.72, random, SNOW, { y: r * 0.86, thick: 0.2, square: 2.4 }), 'snow'));
  return { root };
};

export const WINTER_DANGERS: Readonly<Record<string, DangerMaker>> = { load, shower, snowball: rolling, icicle, spout, curling, carousel, stub, reef };

/** A branch with so much snow on it that a cone is enough. When it is hit the snow falls and the branch whips up. */
const loaded: SwitchMaker = (_each, { assets, random }) => {
  const root = new THREE.Group();
  const arm = new THREE.Group();
  for (const [turn, size] of [[1.35, 1.15], [1.75, 0.95], [1.05, 0.9]] as const) {
    const twig = grown(assets, SNOWY.bough);
    twig.scale.setScalar(size);
    twig.rotation.y = turn + Math.PI;
    arm.add(twig);
  }
  arm.position.set(4.6, 1.2, 0);
  const pile = part(lumps(1.35, random.range(0, 20)), 'snow');
  pile.scale.set(1.15, 0.8, 1);
  root.add(arm, pile);
  const fall = new Powder({ count: 60, box: [1.2, 6.5, 1], size: 0.6, mode: 'fall', speed: 10 });
  fall.mesh.position.y = -6.4;
  fall.power = 0.08;
  root.add(fall.mesh);
  return {
    root,
    update(since, now, dt) {
      const rung = since >= 0;
      const whip = rung ? 1 - Math.exp(-since * 5) * Math.cos(since * 11) : 0;
      arm.rotation.z = -0.32 + 0.46 * whip + 0.02 * Math.sin(now * 1.4);
      pile.visible = !rung || since < 0.75;
      if (rung) pile.position.y = -20 * since * since;
      else pile.position.y = 0.05 * Math.sin(now * 1.4);
      fall.power = THREE.MathUtils.damp(fall.power, rung ? (since < 1 ? 1 : 0) : 0.08, 8, dt);
    },
  };
};
export const WINTER_SWITCHES: Readonly<Record<string, SwitchMaker>> = { load: loaded };

/** Sees what falls and lets the snow fly up where it lands. */
export class Splashes {
  readonly puffs = new Puffs();
  private readonly falling = new Set<Danger>();
  private readonly v = new THREE.Vector3();

  constructor(
    private readonly way: Way,
    private readonly sound: (id: string, options?: { gain?: number }) => void,
  ) {}

  update(round: Round): void {
    const { way, falling, v, puffs } = this;
    puffs.update();
    for (const d of way.dangers) {
      if (d.drop <= 0) continue;
      if (d.began < 0) {
        falling.delete(d);
        continue;
      }
      const fallen = 0.5 * 44 * (round.clock - d.began) ** 2;
      if (fallen < d.drop) falling.add(d);
      else if (falling.delete(d)) {
        way.land.path.point(d.s, d.x, d.y + (d.low ? way.land.ground(d.s) : 0) + 0.2, v);
        const glass = d.look === 'icicle';
        puffs.burst({ position: v, count: glass ? 10 : 26, size: glass ? 0.4 : 0.8, radius: d.size[0], spread: glass ? 5 : 6, up: glass ? 3 : 4.5, life: glass ? 0.6 : 1.1, gravity: 6 });
        this.sound(glass ? 'ice_break' : 'snow_thud', { gain: 0.8 });
      }
    }
  }

  dispose(): void {
    this.puffs.dispose();
  }
}
