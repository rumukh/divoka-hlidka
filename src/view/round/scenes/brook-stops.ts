import * as THREE from 'three';

import { flip } from '../houses';
import { group } from '../pieces';
import { board, bough, cushion, disc, join, mottled, part, skin, tone, turned, type Vec } from '../shapes';
import { banner, den, flags, lamppost, type Site, stand, writing } from './brook-build';
import { cabin } from './brook-dam';
import { cord, lashing, Timber, TIMBER } from './brook-kit';

/** A little scene of his own for everybody who gets a letter in the gorge. They stand beside the answers, on the right. */

const paint = (color: string, amount = 0.14) => (_i: number, _a: number, p: THREE.Vector3, out: THREE.Color): THREE.Color => mottled(out, tone(color), p, amount, 1.6);

/** Two sticks with a strip of cloth between them, and a word on it. */
function sign(text: string, wide: number, high: number, color: string, ink = '#4a2a18'): THREE.Group {
  const timber = new Timber();
  for (const side of [-1, 1]) timber.add([side * wide, -0.3, 0], [side * wide * 1.02, high + 0.5, 0], 0.09, { seed: side, sides: 7 });
  const g = timber.build();
  g.add(part(board([0, high, 0], [wide * 2 - 0.1, 0.72, 0.08], tone(color), { bevel: 0.03 }), 'wood'));
  const words = writing(text, 0.56, ink);
  words.position.set(0, high, 0.06);
  g.add(words);
  return g;
}

/** A round road sign with a number. */
function limit(text: string): THREE.Group {
  const timber = new Timber();
  timber.add([0, -0.3, 0], [0.03, 2.3, 0], 0.09, { sides: 7 });
  const g = timber.build();
  const turn = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 2.35, 0.1);
  g.add(part(join([turned([0, 0, 0], [[-0.06, 0.001], [-0.06, 0.78], [0.04, 0.78], [0.06, 0.56], [0.03, 0.001]], (i, _a, _p, out) => out.copy(tone(i < 3 ? '#d8342c' : '#fbf6ea')), { sides: 28 }).applyMatrix4(turn), turned([0, 0, 0], [[0.05, 0.001], [0.052, 0.57]], (_i, _a, _p, out) => out.copy(tone('#fbf6ea')), { sides: 28 }).applyMatrix4(turn)]), 'skin'));
  const words = writing(text, 1, '#241c1c');
  words.position.set(0, 2.35, 0.19);
  g.add(words);
  return g;
}

/** Expres began his journey in the morning: the start is still right behind him. */
function snail(site: Site, s: number): void {
  stand(site, sign('START', 1.5, 1.5, '#f0e2c0'), s + 3.6, 8.2, { turn: -0.35 });
  stand(site, limit('1'), s + 9, 9.4, { turn: -0.3 });
  // His track shines on the moss.
  const track = part(join([bough([[0, 0, 0], [0.5, 0.02, -0.3], [1.3, 0, 0.1], [2.2, 0.02, -0.1]], () => 0.07, (_t, _a, _p, out) => out.copy(tone('#b9cdb4')), { sides: 5, rows: 14, rough: 0, flat: 0.8 })]), 'crystal');
  stand(site, group(track), s + 1.6, 6.2, { turn: -0.2 });
}

/** The doctor treats a birch. */
function clinic(site: Site, s: number): void {
  const bark = tone('#f0e8da');
  const tree = group(
    part(bough([[0, -0.4, 0], [0.12, 3, 0], [-0.1, 6.4, 0.1], [0.3, 9, 0]], (t) => 0.62 - 0.2 * t, (t, a, p, out) => mottled(out, bark, p, 0.1, 1).lerp(tone('#3c3430'), Math.max(0, Math.sin(t * 60 + a * 2) * Math.sin(a * 3 + t * 20) - 0.72) * 3), { sides: 14, rows: 40, rough: 0.05 }), 'bark', 'still'),
    // A clean bandage with a bow.
    part(join([
      ...[0, 1, 2, 3, 4].map((i) => turned([0.09 - i * 0.012, 2.1 + i * 0.27, 0.01], [[-0.16, 0.6], [-0.1, 0.68], [0.1, 0.68], [0.16, 0.6]], paint('#fbf8f0', 0.05), { sides: 16 }).applyMatrix4(new THREE.Matrix4().makeRotationZ((i % 2 ? 1 : -1) * 0.05))),
      ...[-1, 1].map((x) => bough([[0.05, 2.8, 0.72], [x * 0.5, 3.15, 0.8], [x * 0.55, 2.7, 0.78], [0.05, 2.8, 0.72]], () => 0.08, (_t, _a, _p, out) => out.copy(tone('#fbf8f0')), { sides: 6, rows: 16, rough: 0, flat: 0.4 })),
    ]), 'cloth'),
  );
  stand(site, tree, s + 13, -13.4, { turn: 0.4 });
  // His plate has a heart, and the waiting patients sit on a bench.
  const plate = sign('ORDINUJI', 1.75, 2, '#fbf6ea', '#2c6e52');
  const heart = part(flip(skin(3, 28, (i, k, out) => {
    const a = (k / 28) * Math.PI * 2;
    const r = [0.001, 0.6, 1][i] as number;
    out.set(0.034 * 16 * Math.sin(a) ** 3 * r, 0.034 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * r, 0.14 * (1 - r * r));
  }, (_i, _k, p, out) => mottled(out, tone('#d8343a'), p, 0.1, 2))), 'skin');
  heart.position.set(0, 2.95, 0.02);
  plate.add(heart);
  stand(site, plate, s + 6.6, -10.4, { turn: 0.35 });
  const bench = new Timber().plank([0, 0.62, 0], [3.2, 0.18, 0.8], TIMBER).add([-1.1, -0.2, 0], [-1.1, 0.55, 0], 0.2).add([1.1, -0.2, 0], [1.1, 0.55, 0], 0.2);
  stand(site, bench.build(), s + 9.4, -13.6, { turn: 0.9 });
}

/** A pumpkin with ribs. */
function pumpkin(r: number, color: string): THREE.BufferGeometry[] {
  return [
    skin(7, 24, (i, k, out) => {
      const a = (k / 24) * Math.PI * 2;
      const t = i / 6;
      const rib = 1 - 0.12 * Math.abs(Math.sin(a * 4));
      const w = r * Math.sin(Math.max(0.03, t) * Math.PI * 0.96) ** 0.7 * rib;
      out.set(Math.cos(a) * w, r * 0.86 + r * 0.78 * Math.cos(t * Math.PI) - 0.12 * r * (1 - t) ** 4, Math.sin(a) * w);
    }, (_i, k, p, out) => mottled(out, tone(color), p, 0.14, 1.4).multiplyScalar(0.86 + 0.16 * Math.abs(Math.cos((k / 24) * Math.PI * 8)))),
    bough([[0, r * 1.45, 0], [0.05, r * 1.75, 0.04], [0.22 * r, r * 1.95, 0]], (t) => 0.13 * r * (1.2 - 0.4 * t), (_t, _a, _p, out) => out.copy(tone('#7a8a3a')), { sides: 7, rows: 6 }),
  ];
}

/** Bodlík's garden: pumpkins, and the heap of leaves in which he will sleep all winter. */
function garden(site: Site, s: number): void {
  const { random } = site;
  const patch: THREE.BufferGeometry[] = [];
  const spots = [[-2.4, 0.4, 0.62], [-1.1, -0.7, 0.86], [0.5, 0.5, 0.7], [1.9, -0.5, 0.95], [3, 0.7, 0.55], [0.2, -1.6, 0.6]] as const;
  for (const [x, z, r] of spots) patch.push(...pumpkin(r, random.pick(['#e8842a', '#f0962c', '#d86a24'])).map((g) => g.translate(x, 0, z)));
  const beds = [cushion(4, 2.2, random, tone('#5a4430'), { thick: 0.16, square: 5 })];
  stand(site, group(part(join(patch), 'skin'), part(join(beds), 'rock')), s + 6.4, 14.8, { turn: -0.5 });
  const heap = turned([0, 0, 0], [[-0.2, 2.5], [0.5, 2.2], [1.3, 1.5], [1.9, 0.8], [2.2, 0.2], [2.24, 0.001]], (_i, a, p, out) => mottled(out, tone(random.pick(['#c8622a', '#d88a34', '#b84a26', '#e0a63c'])), p, 0.26, 2).multiplyScalar(0.9 + 0.1 * Math.sin(a * 9)), { sides: 22, wobble: 0.24 });
  const door = part(join([disc([0, 0.75, 2.2], [0, 0.25, 1], 0.72, tone('#8d5a34'), tone('#6a4226'), 18)]), 'wood');
  const rim = part(bough(Array.from({ length: 15 }, (_, i): Vec => { const a = (i / 14) * Math.PI * 2; return [Math.cos(a) * 0.76, 0.75 + Math.sin(a) * 0.76, 2.24 - Math.sin(a) * 0.18]; }), () => 0.1, (_t, _a, p, out) => mottled(out, tone('#a87a4c'), p), { sides: 6, rows: 28 }), 'bark', 'still');
  stand(site, group(part(heap, 'moss'), door, rim), s + 13, 13, { turn: -0.5 });
  for (let i = 0; i < 34; i++) {
    const a = random.range(0, 6.28);
    const far = random.range(0.4, 3.6);
    site.put(random.pick(['brook leaf 0', 'brook leaf 1']), s + 13 + Math.cos(a) * far, 13 + Math.sin(a) * far, random.range(0.7, 1), { y: Math.max(0.06, 2.3 - far * 0.95), tilt: random.range(-0.5, 0.5), lean: random.range(-0.5, 0.5), color: random.pick(['#d88a34', '#c8622a', '#e8b84a', '#b84a26']), small: true });
  }
  stand(site, sign('BUDIT V BŘEZNU', 2.3, 1.5, '#e8d2a0'), s + 10.4, 10.6, { turn: -0.45 });
}

/** The weather station: a windsock, a ladder for the forecaster, and what it is going to be like. */
function weather(site: Site, s: number): void {
  const timber = new Timber();
  const ropes: THREE.BufferGeometry[] = [];
  // A white box on legs with slats, as meteorologists have it, and her ladder.
  for (const x of [-1, 1]) for (const z of [-0.7, 0.7]) timber.add([x * 1.1, -0.3, z * 1.1], [x * 0.95, 2.2, z], 0.11, { seed: x + z, sides: 7, color: '#c8b896' });
  for (let i = 0; i < 6; i++) timber.plank([0, 2.36 + i * 0.27, 0.8], [2.1, 0.2, 0.1], '#f4f0e4', { tilt: 0.5 }).plank([-1.02, 2.36 + i * 0.27, 0], [0.1, 0.2, 1.7], '#f4f0e4').plank([1.02, 2.36 + i * 0.27, 0], [0.1, 0.2, 1.7], '#f4f0e4');
  timber.plank([0, 4.02, 0], [2.6, 0.18, 2.2], '#7a9c3a', { roll: 0.08 });
  for (const x of [-0.42, 0.42]) timber.add([x - 0.2, -0.2, 2.5], [x, 3.4, 1], 0.08, { seed: x, sides: 6, color: '#b98a58' });
  for (let i = 0; i < 7; i++) timber.add([-0.55 + i * 0.012, 0.35 + i * 0.44, 2.27 - i * 0.2], [0.4 + i * 0.012, 0.35 + i * 0.44, 2.27 - i * 0.2], 0.06, { seed: i, sides: 6, color: '#c89a64' });
  timber.add([3, -0.4, -0.6], [3.05, 6.2, -0.6], 0.13, { seed: 8, color: '#d8c8a8' });
  const g = timber.build();
  // The windsock.
  const stripes = skin(9, 14, (i, k, out) => {
    const a = (k / 14) * Math.PI * 2;
    const r = 0.52 - i * 0.034;
    out.set(3.1 + i * 0.3, 5.9 + Math.sin(a) * r - 0.012 * i * i, -0.6 + Math.cos(a) * r);
  }, (i, _k, _p, out) => out.copy(tone(i % 2 ? '#fbf6ea' : '#e8542c')), true);
  g.add(part(join([stripes]), 'cloth'), part(join([...ropes, lashing([3.05, 5.9, -0.6], 0.17, 3)]), 'cloth'));
  stand(site, g, s + 8, 12.4, { turn: -0.4 });
  // Three pictures: sun, cloud and rain. An arrow points at one of them.
  const table = new Timber().add([-1.7, -0.3, 0], [-1.7, 1.9, 0], 0.1).add([1.7, -0.3, 0], [1.7, 1.9, 0], 0.1).plank([0, 1.5, 0], [3.9, 1.35, 0.12], '#e8d6a8').build();
  const ball = (x: number, y: number, r: number, color: string): THREE.BufferGeometry => disc([x, y, 0.09], [0, 0, 1], r, tone(color), tone(color), 16);
  const rays = Array.from({ length: 8 }, (_, i) => board([-1.2 + Math.cos(i * 0.785) * 0.46, 1.55 + Math.sin(i * 0.785) * 0.46, 0.08], [0.2, 0.07, 0.04], tone('#f0a020'), { roll: i * 0.785, bevel: 0.01 }));
  const cloud = (x: number, y: number, color: string): THREE.BufferGeometry[] => [ball(x - 0.24, y, 0.2, color), ball(x, y + 0.1, 0.27, color), ball(x + 0.26, y, 0.19, color)];
  const drops = [-0.24, 0, 0.24].map((x) => board([1.2 + x, 1.22, 0.08], [0.06, 0.24, 0.04], tone('#3a7ac8'), { roll: 0.2, bevel: 0.01 }));
  table.add(part(join([ball(-1.2, 1.55, 0.3, '#f8b830'), ...rays, ...cloud(0, 1.5, '#8fb0c8'), ...cloud(1.2, 1.62, '#6f8494'), ...drops, board([-1.2, 0.98, 0.1], [0.34, 0.16, 0.05], tone('#d8343a'), { bevel: 0.02 })]), 'skin'));
  stand(site, table, s + 15, 10.6, { turn: -0.35 });
}

/** The outline of a fish, about 2.6 units long, looking to the left. */
function fish(size: number, color: string, belly: string): THREE.BufferGeometry {
  return skin(4, 26, (i, n, out) => {
    const a = (n / 26) * Math.PI * 2;
    const share = [0.001, 0.5, 0.85, 1][i] as number;
    const tail = Math.cos(a) > 0.8 ? 1 + (Math.cos(a) - 0.8) * 3.4 : 1;
    const r = share * size;
    out.set(Math.cos(a) * 1.15 * r * tail, Math.sin(a) * 0.46 * r * (tail > 1 ? 1.9 : 1), 0.1 * size * (1 - share));
  }, (_i, _n, p, out) => mottled(out, tone(p.y < -0.05 * size ? belly : color), p, 0.16, 2));
}

/** The otter has caught a fish. It was at least THIS big. */
function hut(site: Site, s: number): void {
  const { random } = site;
  const frame = new Timber();
  for (const x of [-2.6, 2.6]) for (const z of [-1, 1]) frame.add([x, -0.3, z * 0.9], [x, 3.1, 0], 0.12, { seed: x + z, sides: 7 });
  frame.add([-3.1, 3, 0], [3.1, 3.05, 0], 0.13, { seed: 2 });
  const g = frame.build();
  const small: THREE.BufferGeometry[] = [];
  const lines: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const x = -2 + i * 0.8;
    const long = random.range(0.7, 1);
    lines.push(cord([x, 3, 0], [x, 3 - long, 0], 0, 0.025));
    small.push(flip(fish(0.36, random.pick(['#8fa8b4', '#a8b8b0', '#9a9a78']), '#e8e4d0').applyMatrix4(new THREE.Matrix4().makeRotationZ(-Math.PI / 2).setPosition(x, 2.6 - long, 0))));
  }
  g.add(part(join(lines), 'cloth'), part(join(small), 'metal'));
  stand(site, g, s + 6, 13.4, { turn: -0.5 });
  // The proof: a drawing by the fisherwoman.
  const easel = new Timber().add([-2.9, -0.3, 0.2], [-2.75, 3.1, 0], 0.11).add([2.9, -0.3, 0.2], [2.75, 3.1, 0], 0.11).plank([0, 1.75, 0], [5.5, 2.1, 0.14], '#f2e6c8').build();
  const drawn = part(flip(fish(1.7, '#4a8ab8', '#a8d0dc')), 'skin');
  drawn.position.set(0.1, 1.75, 0.1);
  drawn.scale.z = 0.3;
  easel.add(drawn, part(join([disc([-1.25, 1.95, 0.27], [0, 0, 1], 0.12, tone('#1c1c28'), tone('#1c1c28'), 12)]), 'skin'));
  stand(site, easel, s + 13, 10.8, { turn: -0.4 });
  site.put('boat', s + 9, -14.5, 0.9, { turn: site.towards(s, 0.5), y: 0.05 });
}

/** Razítko has put up his branch office in the ravine. The wind helps him sorting. */
function desk(site: Site, s: number): void {
  const { random } = site;
  const timber = new Timber();
  timber.plank([0, 1.42, 0], [3.4, 0.16, 1.7], '#a06a3c').plank([0, 1.1, 0.7], [3.1, 0.5, 0.12], '#8a5830');
  for (const x of [-1.45, 1.45]) for (const z of [-0.65, 0.65]) timber.plank([x, 0.65, z], [0.22, 1.5, 0.22], '#7a4c2a');
  timber.add([1.9, -0.3, -0.6], [1.95, 4.6, -0.5], 0.1, { sides: 7 });
  const g = timber.build();
  // A large parasol in the colours of the post, against leaves and drops.
  const roof = skin(5, 16, (i, k, out) => {
    const a = (k / 16) * Math.PI * 2;
    const r = 2.5 * (i / 4) * (k % 2 ? 0.96 : 1);
    out.set(1.95 + Math.cos(a) * r, 4.7 - 0.2 * r - 0.05 * r * r, -0.5 + Math.sin(a) * r);
  }, (_i, k, _p, out) => out.copy(tone(Math.floor(k / 2) % 2 ? '#f4e8cc' : '#2c4a8c')));
  g.add(part(roof, 'cloth'));
  stand(site, g, s + 5, 12.6, { turn: -0.6 });
  for (const [model, at, x, y, size] of [['mail_sack', 2.6, 14.4, 0, 1.1], ['mail_sack', 7.6, 15.2, 0, 1.3], ['mail_parcel_a', 8.4, 11.8, 0, 1], ['mail_parcel_b', 8.6, 12, 1.1, 0.8], ['mail_parcel_c', 10.2, 13.2, 0, 1.1], ['mail_board', 13.5, 10.8, 0, 1.2]] as const) site.put(model, s + at, x, size, { y, turn: site.towards(s, random.range(-0.7, 0.1)) });
  for (let i = 0; i < 26; i++) {
    const side = random.pick([-1, 1]);
    site.put(random.pick(['mail_letter', 'mail_letter', 'mail_crumple']), s + random.range(-8, 24), side * random.range(6.5, 15), random.range(0.6, 0.9), { y: 0.12, tilt: random.range(-1.5, -1.1), small: true });
  }
}

/** The mice measure the world. */
function school(site: Site, s: number): void {
  const { random } = site;
  const slate = new Timber().add([-1.9, -0.3, 0.3], [-1.55, 3.4, 0], 0.11).add([1.9, -0.3, 0.3], [1.55, 3.4, 0], 0.11).plank([0, 2.05, 0], [3.8, 2.3, 0.12], '#8a5c34').build();
  slate.add(part(board([0, 2.05, 0.05], [3.5, 2, 0.1], tone('#2c4a3c'), { bevel: 0.02 }), 'skin'));
  const chalk: THREE.BufferGeometry[] = [];
  for (const [a, b] of [[[-1.1, 1.5], [0.9, 1.5]], [[0.9, 1.5], [0.9, 2.6]], [[0.9, 2.6], [-1.1, 2.6]], [[-1.1, 2.6], [-1.1, 1.5]]] as const) chalk.push(bough([[a[0], a[1], 0.12], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.12], [b[0], b[1], 0.12]], () => 0.03, (_t, _a, _p, out) => out.copy(tone('#f8f8f0')), { sides: 5, rows: 6, rough: 0.05 }));
  slate.add(part(join(chalk), 'skin'));
  for (const [text, x, y] of [['8 m', -0.1, 1.24], ['5 m', 1.34, 2.05]] as const) {
    const words = writing(text, 0.44, '#f8f8f0');
    words.position.set(x, y, 0.13);
    slate.add(words);
  }
  stand(site, slate, s + 8.4, 12.8, { turn: -0.5 });
  for (const [at, x] of [[4.6, 11.4], [5.6, 14.2]] as const) stand(site, new Timber().add([-1.2, 0.25, 0], [1.2, 0.27, 0], 0.26, { seed: at }).build(), s + at, x, { turn: -0.5 });
  // Red and white poles with a tape around a bed of flowers: that is a perimeter.
  const [half, deep] = [2.6, 1.8];
  const corners: Vec[] = [[-half, 0, -deep], [half, 0, -deep], [half, 0, deep], [-half, 0, deep]];
  const poles = corners.map(([x, , z]) => turned([x, 0, z], [[-0.2, 0.09], [0.35, 0.09], [0.36, 0.09], [0.8, 0.09], [0.81, 0.09], [1.25, 0.09], [1.3, 0.02]], (i, _a, _p, out) => out.copy(tone(i === 2 || i === 3 ? '#fbf6ea' : '#d8343a')), { sides: 9 }));
  const tape = corners.map((a, i) => { const b = corners[(i + 1) % 4] as Vec; return cord([a[0], 0.95, a[2]], [b[0], 0.95, b[2]], 0.08, 0.05, '#f4d03c'); });
  stand(site, group(part(join(poles), 'skin'), part(join(tape), 'cloth')), s + 15, 12.6, { turn: -0.3 });
  for (let i = 0; i < 16; i++) site.put(random.pick(['bush_a', 'grass_b', 'fern_a']), s + 15 + random.range(-1.5, 1.5), 12.6 + random.range(-2.2, 2.2), random.range(0.3, 0.5), { small: true, color: random.pick(['#e88ab0', '#f0c040', '#a9b558', '#b88ae0']) });
}

/** The home of the engineer, with his plans. Whatever happens, it was planned. */
function lodge(site: Site, s: number): void {
  const { random, beavers, land } = site;
  const house = cabin(random, { wide: 7, deep: 5, high: 3.6 });
  stand(site, house, s + 17, 17.5, { turn: -0.55, reach: 8 });
  site.lamp(site.point(s + 13.6, 14, land.ground(s) + 2.4), 11);
  stand(site, den(random), s + 6, -15, { turn: 0.6 });
  stand(site, den(random), s + 23, -14, { turn: 0.5 });
  // The plan of the dam. It has been crossed out and corrected a few times.
  const plan = new Timber().add([-1.9, -0.3, 0.2], [-1.6, 3.2, 0], 0.11).add([1.9, -0.3, 0.2], [1.6, 3.2, 0], 0.11).plank([0, 1.95, 0], [4, 2.3, 0.12], '#9a6c40').build();
  plan.add(part(board([0, 1.95, 0.05], [3.7, 2, 0.1], tone('#3a6ca8'), { bevel: 0.02 }), 'skin'));
  const lines: THREE.BufferGeometry[] = [];
  const line = (a: readonly [number, number], b: readonly [number, number], color = '#e8f0f8'): void => void lines.push(bough([[a[0], a[1], 0.12], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.12], [b[0], b[1], 0.12]], () => 0.026, (_t, _a, _p, out) => out.copy(tone(color)), { sides: 5, rows: 5, rough: 0 }));
  for (let i = 0; i < 5; i++) line([-1.3 + i * 0.12, 1.3 + i * 0.26], [1.3 - i * 0.12, 1.32 + i * 0.26]);
  for (const x of [-0.8, 0, 0.8]) line([x, 1.2], [x, 2.5]);
  line([-1.5, 2.75], [1.5, 1.1], '#f06a5a');
  line([-1.5, 1.1], [1.5, 2.75], '#f06a5a');
  plan.add(part(join(lines), 'skin'));
  stand(site, plan, s + 7.5, 12.2, { turn: -0.5 });
  banner(site, 'HRÁZ Č. 3 – ZAČÍNÁME ZÍTRA', s + 40, 5.4, 11);
  flags(site, [s + 13, -9.5, land.ground(s) + 3.4], [s + 24, -10, land.ground(s) + 3.4], 0.6);
  for (const [at, x] of [[13, -9.5], [24, -10], [30, 10.5], [44, -10.5]] as const) lamppost(site, s + at, x, { tall: 3.2 });
  for (const [at, x, turn, size] of [[9, -10.2, 0.8, 0.85], [15.5, -11, 0.9, 0.66], [24, 12.4, -0.8, 0.8], [46, 8.6, -0.7, 0.9], [50, -8.4, 0.7, 0.7]] as const) beavers.add({ s: s + at, at: site.point(s + at, x, land.ground(s + at)), turn: site.towards(s + at, turn), size, waves: 16 });
}

/** All of them; `places`: where each stop is. */
export function homes(site: Site, places: readonly number[]): void {
  [snail, clinic, garden, weather, hut, desk, school, lodge].forEach((make, i) => {
    const s = places[i];
    if (s !== undefined) make(site, s);
  });
}
