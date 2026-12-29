import * as THREE from 'three';

import type { RideBody, RideMaker } from '../scenery';
import { bough, cushion, join, mottled, part, tone, turned, type Vec } from '../shapes';
import type { DangerMaker, SwitchMaker } from '../things';
import { cobble, cord, ends, lashing, MOSS, rubble, Timber } from './brook-kit';
import { collars, jet } from './brook-water';

/** What swings, falls, shoots and floats in the gorge, and the log that she rides down the flood. */

const TAU = Math.PI * 2;
const { damp } = THREE.MathUtils;

/** A foam collar for something that moves. `down`: where the water runs to, 1 = towards the one who comes. */
function foam(halfX: number, halfZ: number, y: number, power: number, down: 1 | -1, square = 3): THREE.Mesh {
  const mesh = collars([{ at: new THREE.Vector3(0, y, 0), turn: down > 0 ? 0 : Math.PI, halfX, halfZ, square, power }]);
  mesh.frustumCulled = false;
  return mesh;
}

/** How high the middle of these things is above the ground; the script says the same. */
const FOOT = { bramble: 0.7, hammer: 1.3, whirl: 0.6 } as const;

/** How high the beam is from which something hangs. */
export const GALLOWS = 13;

/** A trunk on two ropes that swings across the way. */
const swinglog: DangerMaker = (d, { random }) => {
  const [r, half] = [d.size[0], d.size[1] + 0.3];
  const root = new THREE.Group();
  const seed = random.range(0, 40);
  const log = new THREE.Group();
  const bark = tone('#7a5838');
  log.add(part(bough([[-half, 0, 0], [0, 0.04, 0], [half, 0, 0]], () => r, (_t, _a, p, out) => mottled(out, bark, p, 0.26, 0.8, seed), { sides: 16, rows: 14, seed }), 'bark', 'still'), part(join(ends([-half, 0, 0], [half, 0, 0], r)), 'wood'));
  log.add(part(join([lashing([-half * 0.62, 0, 0], r * 1.03, 3), lashing([half * 0.62, 0, 0], r * 1.03, 3)].map((g) => g.applyMatrix4(new THREE.Matrix4().makeRotationZ(0)))), 'cloth'));
  log.add(part(cushion(0.7, r * 0.6, random, tone(MOSS), { y: r - 0.03, thick: 0.1, lift: (_x, z) => -(z * z) / (r * 1.8) }), 'moss'));
  const ropes = part(join([-0.62, 0.62].map((t) => cord([t * half, 0, 0], [t * half, GALLOWS, 0], 0, 0.075))), 'cloth');
  root.add(log, ropes);
  const { x = 0, period = 4, phase = 0 } = d.move ?? {};
  return {
    root,
    update: (_power, _turn, now) => {
      const off = x * Math.sin((now / period + phase) * TAU);
      const lean = Math.atan2(off, GALLOWS);
      ropes.rotation.z = lean;
      ropes.scale.y = Math.hypot(off, GALLOWS) / GALLOWS;
      log.rotation.set(0.1 * Math.sin(now * 1.7), 0, lean * 0.7);
    },
  };
};

/** Water bursts out of a crack in the wall behind it. */
const spout: DangerMaker = (d, { random }) => {
  const [long, wide, high] = d.size;
  const root = new THREE.Group();
  const water = jet(long * 2.3, Math.max(wide, high) * 0.92);
  water.position.z = -long - 0.15;
  water.scale.set(Math.min(1, wide / high), Math.min(1, high / wide), 1);
  const crack = new THREE.Group();
  crack.position.z = -long - 0.2;
  const stones = [0, 1, 2, 3, 4].map((i) => {
    const a = (i / 5) * TAU + 0.3;
    return rubble([Math.cos(a) * wide * 1.15, Math.sin(a) * high * 1.1 - 0.35, 0], 0.4, 0.34, 0.5, random);
  });
  crack.add(part(join(stones.flatMap((stone) => stone.rock)), 'rock'), part(join(stones.map((stone) => stone.moss)), 'moss'));
  root.add(water, crack);
  let power = 0;
  return {
    root,
    update: (state, _turn, now, dt) => {
      // Before it bursts out it spits a little.
      const goal = state === 2 ? 1 : state > 0 ? 0.14 + 0.1 * Math.max(0, Math.sin(now * 23)) : 0.04;
      power = damp(power, goal, state === 2 ? 16 : 7, dt);
      (water.material as THREE.ShaderMaterial).uniforms.uPower!.value = power;
      crack.position.x = state > 0 && state < 2 ? Math.sin(now * 50) * 0.03 : 0;
    },
  };
};

/** Blackberries: sweet, but not to run into. */
const bramble: DangerMaker = (d, { random }) => {
  const r = d.size[0];
  const root = new THREE.Group();
  const canes: THREE.BufferGeometry[] = [];
  const leaves: THREE.BufferGeometry[] = [];
  const berries: THREE.BufferGeometry[] = [];
  const cane = tone('#7a4a4a');
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4;
    const out = r * random.range(0.85, 1.25);
    const top = r * random.range(0.5, 1.15);
    const b = a + random.range(0.6, 1.5);
    const line: Vec[] = [[Math.cos(a) * r * 0.2, -FOOT.bramble, Math.sin(a) * r * 0.2], [Math.cos(a) * out * 0.7, top, Math.sin(a) * out * 0.7], [Math.cos(b) * out * 1.05, top * 0.3, Math.sin(b) * out * 1.05], [Math.cos(b) * out * 1.12, -r * 0.55, Math.sin(b) * out * 1.12]];
    canes.push(bough(line, (t) => 0.085 - 0.045 * t, (_t, _a, p, c) => mottled(c, cane, p, 0.3, 2), { sides: 5, rows: 16, rough: 0, seed: i }));
    const curve = new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(...p)));
    for (let j = 2; j < 15; j++) {
      const p = curve.getPoint(j / 15);
      // Thorns, leaves in threes, and here and there a berry.
      const n = p.clone().setY(p.y * 0.5).normalize();
      canes.push(bough([[p.x, p.y, p.z], [p.x + n.x * 0.09, p.y + 0.05, p.z + n.z * 0.09], [p.x + n.x * 0.19, p.y + 0.03, p.z + n.z * 0.19]], (t) => 0.035 * (1 - t) + 0.003, (_t, _a, _p, c) => c.copy(tone('#c98a6a')), { sides: 4, rows: 3, rough: 0 }));
      if (j % 2) continue;
      const green = tone(random.pick(['#5f8a34', '#7a9c3a', '#b8542a', '#8fa83e']));
      for (const turn of [-0.9, 0, 0.9]) {
        const dir = new THREE.Vector3(n.x, 0.25, n.z).applyAxisAngle(UP, turn).normalize();
        leaves.push(bough([[p.x, p.y, p.z], [p.x + dir.x * 0.2, p.y + dir.y * 0.2 + 0.05, p.z + dir.z * 0.2], [p.x + dir.x * 0.42, p.y + dir.y * 0.3, p.z + dir.z * 0.42]], (t) => 0.13 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05)) + 0.004, (_t, _a, q, c) => mottled(c, green, q, 0.2, 3), { sides: 5, rows: 5, rough: 0 }));
      }
      if (random.next() < 0.3) berries.push(turned([p.x + n.x * 0.12, p.y - 0.2, p.z + n.z * 0.12], [[-0.13, 0.02], [-0.07, 0.11], [0.05, 0.12], [0.12, 0.05]], (_i, _a, _p, c) => c.copy(tone(random.next() < 0.75 ? '#3a1f4a' : '#c8283a')), { sides: 7 }));
    }
  }
  root.add(part(join(canes), 'bark', 'still'), part(join(leaves), 'petal'), part(join(berries), 'skin'));
  return { root };
};

/** A hammer as wide as the lane: the water lifts it, and then it comes down. */
const hammer: DangerMaker = (d, { random }) => {
  const half = d.size[1];
  const root = new THREE.Group();
  const frame = new Timber();
  const top = 8.4;
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) frame.add([x * (half + 0.62), -FOOT.hammer - 0.4, z * 0.95], [x * (half + 0.5), top, z * 0.7], 0.26, { seed: x * 3 + z, color: '#6f5038' });
    frame.add([x * (half + 0.55), top - 0.6, -1.6], [x * (half + 0.55), top - 0.6, 1.6], 0.2, { seed: x });
  }
  frame.add([-half - 1.3, top, 0], [half + 1.3, top, 0], 0.36, { seed: 4, color: '#7d5c3e' });
  root.add(frame.build());
  const head = new THREE.Group();
  const r = 1.12;
  const seed = random.range(0, 30);
  const wood = tone('#a87a4c');
  head.add(part(bough([[-half, 0, 0], [0, 0, 0], [half, 0, 0]], () => r, (_t, _a, p, out) => mottled(out, wood, p, 0.2, 0.8, seed), { sides: 18, rows: 14, rough: 0.03, seed }), 'bark', 'still'), part(join(ends([-half, 0, 0], [half, 0, 0], r)), 'wood'));
  const iron: THREE.BufferGeometry[] = [-0.92, -0.45, 0, 0.45, 0.92].map((t) => turned([0, 0, 0], [[-0.2, r * 1.0], [-0.16, r * 1.07], [0.16, r * 1.07], [0.2, r * 1.0]], (_i, _a, p, out) => mottled(out, tone('#7c7a7c'), p, 0.2, 2), { sides: 20 }).applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(t * half, 0, 0)));
  // Red and white stripes: everybody has to see where it comes down.
  const stripes: THREE.BufferGeometry[] = [-0.7, -0.22, 0.22, 0.7].map((t, i) => turned([0, 0, 0], [[-0.34, r * 1.005], [-0.3, r * 1.03], [0.3, r * 1.03], [0.34, r * 1.005]], (_i, _a, p, out) => mottled(out, tone(i % 2 ? '#f0e6d0' : '#c8402c'), p, 0.14, 2), { sides: 20 }).applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(t * half, 0, 0)));
  head.add(part(join(iron), 'metal'), part(join(stripes), 'cloth'));
  const ropes = part(join([-0.8, 0.8].map((t) => cord([t * half, 0, 0], [t * half, 1, 0], 0, 0.07))), 'cloth');
  root.add(head, ropes);
  const UPPER = 5.3;
  let y = UPPER;
  let speed = 0;
  return {
    root,
    update: (state, _turn, now, dt) => {
      if (state === 2 || state > 0.86) {
        speed += 260 * dt;
        y -= speed * dt;
        if (y < 0) {
          y = 0;
          speed = Math.abs(speed) > 6 ? -speed * 0.16 : 0;
        }
      } else {
        speed = 0;
        y = state > 0 ? UPPER + Math.sin(now * 46) * 0.07 : Math.min(UPPER, y + 3.4 * dt);
      }
      head.position.y = y;
      ropes.position.y = y + r * 0.7;
      ropes.scale.y = Math.max(0.1, top - y - r * 0.7);
    },
  };
};

/** Logs that float down the channel, with the mark of the beavers. */
const floatlog: DangerMaker = (d, { random }) => {
  const [r, half] = [d.size[2] + 0.05, d.size[1]];
  const root = new THREE.Group();
  const log = new THREE.Group();
  const seed = random.range(0, 50);
  const bark = tone(random.pick(['#8a6240', '#7a5638', '#96704a']));
  log.add(part(bough([[-half, 0, 0], [0, 0.03, 0], [half, 0, 0]], () => r, (_t, _a, p, out) => mottled(out, bark, p, 0.26, 0.8, seed), { sides: 16, rows: 12, seed }), 'bark', 'still'), part(join(ends([-half, 0, 0], [half, 0, 0], r)), 'wood'));
  log.add(part(join([-0.5, 0.5].map((t) => turned([0, 0, 0], [[-0.17, r], [-0.14, r * 1.03], [0.14, r * 1.03], [0.17, r]], (_i, _a, _p, out) => out.copy(tone('#e8d23a')), { sides: 16 }).applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(t * half, 0, 0)))), 'cloth'));
  root.add(log, foam(half, r * 0.8, -r * 0.82, 0.5, 1, 6));
  return {
    root,
    update: (_power, turn, now) => {
      log.rotation.x = -turn / r / 3;
      log.position.y = 0.07 * Math.sin(now * 3.1 + seed);
      log.rotation.z = 0.03 * Math.sin(now * 2.3 + seed);
    },
  };
};

/** Driftwood across the flood. */
const drift: DangerMaker = (d, { random }) => {
  const [r, half] = [d.size[0], d.size[1]];
  const root = new THREE.Group();
  const seed = random.range(0, 50);
  const pale = tone('#a08a70');
  const shapes = [bough([[-half - 0.6, -0.15, 0.3], [-half * 0.4, 0.05, -0.12], [half * 0.4, -0.04, 0.14], [half + 0.6, 0.02, -0.2]], (t) => r * (0.98 - 0.22 * t), (_t, _a, p, out) => mottled(out, pale, p, 0.3, 0.8, seed), { sides: 13, rows: 26, rough: 0.12, seed })];
  for (let i = 0; i < 8; i++) {
    const x = (-0.9 + i * 0.25) * half;
    const a = random.range(-0.2, 1.2) * (i % 2 ? 1 : -1);
    const long = random.range(0.6, 1.5);
    shapes.push(bough([[x, 0, 0], [x + 0.2, 0.18, Math.sin(a) * long * 0.6], [x + random.range(-0.4, 0.8), 0.32, Math.sin(a) * long]], (t) => 0.2 * (1 - 0.8 * t) + 0.02, (_t, _a, p, out) => mottled(out, pale, p, 0.3, 1), { sides: 6, rows: 7, seed: i }));
  }
  const log = part(join(shapes), 'bark', 'still');
  root.add(log, foam(half + 0.4, r, -0.46, 1, -1, 6));
  return { root, update: (_power, _turn, now) => void (log.rotation.x = 0.06 * Math.sin(now * 2.7 + seed), (log.position.y = 0.06 * Math.sin(now * 3.7 + seed))) };
};

/** A rock in the flood, white all around. */
const rapidrock: DangerMaker = (d, { random }) => {
  const r = d.size[0];
  const root = new THREE.Group();
  // Its foot stands on the bed, which is dry until the flood comes.
  const { rock, moss } = cobble(r * 0.86, r * 0.92, r * 1.4 + 2, random, { square: 2.2, edge: r * 0.5, bulge: r * 0.24, rough: r * 0.16, sides: 24, drop: r * 0.6, wet: 1 });
  const stone = new THREE.Group();
  stone.add(part(join(rock), 'rock'), part(moss, 'moss'));
  stone.position.y = r * 0.84;
  root.add(stone, foam(r * 1.06, r * 1.06, -r * 0.45 + 0.05, 1.4, -1, 2.2));
  return { root };
};

/** A tree that has fallen across the gorge; one floats through below it. */
const overhang: DangerMaker = (d, { random }) => {
  const half = d.size[1] + 5;
  const root = new THREE.Group();
  const seed = random.range(0, 50);
  const bark = tone('#6e553e');
  const pads: THREE.BufferGeometry[] = [];
  for (let x = -half + 1; x < half - 1; x += random.range(1.4, 2.6)) pads.push(cushion(random.range(0.8, 1.5), 0.5, random, tone(MOSS), { x, y: 0.62, thick: 0.12, lift: (_x, z) => -(z * z) * 0.7 }));
  // Moss hangs down in beards.
  const beards: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) {
    const x = random.range(-half + 1, half - 1);
    const z = random.range(-0.5, 0.5);
    const long = random.range(0.4, 1.1);
    beards.push(bough([[x, -0.3, z], [x + random.range(-0.06, 0.06), -0.5 - long * 0.5, z], [x + random.range(-0.12, 0.12), -0.6 - long, z]], (t) => 0.14 * (1 - t) + 0.01, (_t, _a, p, out) => mottled(out, tone('#7d9434'), p, 0.24, 2), { sides: 5, rows: 6, rough: 0.2, seed: i }));
  }
  root.add(part(bough([[-half, 1.2, 0.4], [-half * 0.4, 0.05, -0.1], [half * 0.4, -0.05, 0.1], [half, 0.9, -0.3]], (t) => 0.62 + 0.16 * (1 - t), (_t, _a, p, out) => mottled(out, bark, p, 0.26, 0.7, seed), { sides: 16, rows: 40, rough: 0.08, seed }), 'bark', 'still'), part(join(pads), 'moss'), part(join(beards), 'moss'));
  return { root };
};

/** A log that turns round and round in a whirl. */
const whirllog: DangerMaker = (d, { random }) => {
  const [half, , r] = d.size;
  const root = new THREE.Group();
  const seed = random.range(0, 50);
  const bark = tone('#7a5a3c');
  const log = new THREE.Group();
  log.add(part(bough([[0, 0, half], [0.06, 0.02, 0], [0, 0, -half]], () => r + 0.05, (_t, _a, p, out) => mottled(out, bark, p, 0.28, 0.8, seed), { sides: 14, rows: 18, rough: 0.07, seed }), 'bark', 'still'), part(join(ends([0, 0, half], [0, 0, -half], r)), 'wood'));
  root.add(log, foam(r * 1.6, half * 0.9, -FOOT.whirl + 0.06, 1.2, 1, 2.4), foam(half * 0.7, half * 0.7, -FOOT.whirl + 0.05, 0.6, -1, 2));
  return { root, update: (_power, _turn, now) => void (log.rotation.z = 0.08 * Math.sin(now * 2.9)) };
};

export const HAZARDS: Readonly<Record<string, DangerMaker>> = { swinglog, spout, bramble, hammer, floatlog, drift, rapidrock, overhang, whirllog };

/** A rope with a handle: whoever pulls it lets the water onto the wheel of the lift. */
const pull: SwitchMaker = () => {
  const root = new THREE.Group();
  const swing = new THREE.Group();
  swing.position.y = 11;
  const handle = part(join([turned([0, 0, 0], [[-0.16, 0.05], [-0.12, 0.15], [0.12, 0.15], [0.16, 0.05]], (_i, _a, _p, out) => out.copy(tone('#e2a03c')), { sides: 12 }).applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2).scale(new THREE.Vector3(1, 3.4, 1)))]), 'skin');
  const bow = part(join([-1, 1].map((x) => bough([[0, 0.2, 0], [x * 0.28, 0.42, 0.04], [x * 0.5, 0.12, 0.02], [x * 0.24, 0.12, 0], [0, 0.2, 0]], () => 0.055, (_t, _a, _p, out) => out.copy(tone('#d8343a')), { sides: 5, rows: 14, rough: 0 }))), 'cloth');
  const rope = part(cord([0, 0, 0], [0, 11, 0], 0, 0.06), 'cloth');
  const low = new THREE.Group();
  low.position.y = -11;
  low.add(handle, bow, rope);
  swing.add(low);
  root.add(swing);
  return {
    root,
    update: (since, now) => {
      swing.rotation.z = since < 0 ? 0.035 * Math.sin(now * 1.5) : 0.05 * Math.exp(-since * 2) * Math.sin(since * 9);
      low.position.y = -11 - (since < 0 ? 0 : 0.7 * Math.sin(Math.min(1, since / 0.35) * Math.PI)) + Math.max(0, since - 0.35) * 7;
      root.visible = since < 1.6;
    },
  };
};

export const SWITCHES: Readonly<Record<string, SwitchMaker>> = { pull };

/** Her log in the flood. */
export const rideLog: RideMaker = (): RideBody => {
  const root = new THREE.Group();
  const log = new THREE.Group();
  const [r, half] = [0.74, 2.5];
  const bark = tone('#8a5f3c');
  log.add(part(bough([[0, 0, half], [0.03, 0.02, 0], [0, 0.05, -half]], (t) => r * (1.02 - 0.08 * t), (_t, _a, p, out) => mottled(out, bark, p, 0.28, 0.8, 3), { sides: 18, rows: 20, rough: 0.05, seed: 3 }), 'bark', 'still'), part(join(ends([0, 0, half], [0, 0.05, -half], r, r * 0.94)), 'wood'));
  log.add(part(join([lashing([0, 0, 0], r * 1.04, 3), lashing([0, 0, 0], r * 1.04, 3)].map((g, i) => g.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0, i ? -1.3 : 1.5)))), 'cloth'));
  // The stump of a branch in front to hold on to, with a leaf for a flag.
  log.add(part(bough([[0.1, 0.5, -1.5], [0.12, 1, -1.62], [0.02, 1.5, -1.6]], (t) => 0.13 - 0.05 * t, (_t, _a, p, out) => mottled(out, bark, p), { sides: 7, rows: 7 }), 'bark', 'still'));
  log.position.y = 0.32;
  const wake = foam(r * 0.95, half * 0.96, 0.1, 1.5, 1, 3);
  root.add(log, wake);
  let time = 0;
  return {
    root,
    seat: 1.02,
    leaps: true,
    update(dt, { steer, air }) {
      time += dt;
      log.rotation.set(air ? 0 : 0.05 * Math.sin(time * 5.3), 0, -steer * 0.22 + (air ? 0 : 0.05 * Math.sin(time * 3.9)));
      log.position.y = 0.32 + (air ? 0 : 0.07 * Math.sin(time * 6.1));
      wake.visible = !air;
    },
  };
};

const UP = new THREE.Vector3(0, 1, 0);
