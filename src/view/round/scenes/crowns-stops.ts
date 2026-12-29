import * as THREE from 'three';

import { group } from '../pieces';
import { board, bough, cushion, disc, join, lerp, mottled, part, skin, tone, turned, type Vec } from '../shapes';
import { banner, type Place, sign, stand, writing } from './brook-build';
import { cord, Timber } from './brook-kit';
import { barkAt } from './crowns-pines';

/** A little scene of his own for everybody who gets a letter in the treetops. They stand on the squares, at the right edge. */

const paint = (color: string, amount = 0.14) => (_i: number, _a: number, p: THREE.Vector3, out: THREE.Color): THREE.Color => mottled(out, tone(color), p, amount, 1.6);
const line = (points: Vec[], r: number, color: string, rows = 8): THREE.BufferGeometry => bough(points, () => r, (_t, _a, _p, out) => out.copy(tone(color)), { sides: 5, rows, rough: 0 });

/** Puts something on the deck. */
function put(place: Place, what: THREE.Object3D, s: number, x: number, turn = -0.4, up = 0): void {
  stand(place, what, s, x, { y: place.land.ground(s) + up, turn });
}

/** Expres set out on Monday. He has marked how far he came each day. */
function snail(place: Place, s: number): void {
  const post = new THREE.Group();
  const tall = 6.2;
  const wave = (y: number): Vec => [Math.sin(y * 0.9) * 0.16, y, Math.cos(y * 1.3) * 0.08];
  const trunk = bough(Array.from({ length: 6 }, (_, i) => wave((i / 5) * tall - 0.3)), (t) => 0.62 - 0.14 * t, (_t, _a, p, out) => barkAt(0.8, p, out, 3), { sides: 14, rows: 26, rough: 0.06, seed: 3 });
  // His silver track winds up around it.
  const track = Array.from({ length: 60 }, (_, i): Vec => {
    const y = 0.15 + (i / 59) * (tall - 1.1);
    const a = 1.2 + y * 1.15 + 0.3 * Math.sin(y * 3);
    const r = 0.66 - 0.022 * y;
    const [x, , z] = wave(y);
    return [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
  });
  post.add(part(trunk, 'bark', 'still'), part(line(track, 0.075, '#dce8e0', 150), 'crystal'), part(disc([wave(tall - 0.3)[0], tall - 0.3, 0], [0, 1, 0], 0.5, tone('#e8c48e'), tone('#9a6c42'), 16), 'wood'));
  ['PO', 'ÚT', 'ST', 'ČT', 'PÁ'].forEach((day, i) => {
    const y = 0.75 + i * 1.02;
    const plate = board([0, y, 0.72], [1.15, 0.6, 0.1], tone(i === 4 ? '#ffd24a' : '#f2e2bc'), { bevel: 0.03, roll: (i % 2 ? 1 : -1) * 0.05 });
    const word = writing(day, 0.5);
    word.position.set(0, y, 0.79);
    word.rotation.z = (i % 2 ? 1 : -1) * 0.05;
    post.add(part(plate, 'wood'), word);
  });
  put(place, post, s + 8.4, 9.7, -0.35);
  put(place, sign('CÍL: NEDĚLE', 2, 1.6, '#f0e2c0'), s + 13, 9.9, -0.4);
}

/** The frog's pond in a knothole, her ladder in a glass, and what the weather will be. */
function pondlet(place: Place, s: number): void {
  const { random } = place;
  const rim: Vec[] = Array.from({ length: 25 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return [Math.cos(a) * 2.1, 0.32 + 0.1 * Math.sin(a * 3), Math.sin(a) * 1.7];
  });
  const water = disc([0, 0.3, 0], [0, 1, 0], 1, tone('#6ac0d8'), tone('#1f5f86'), 28).applyMatrix4(new THREE.Matrix4().makeScale(2, 1, 1.6));
  const reeds: THREE.BufferGeometry[] = [];
  const heads: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 22; i++) {
    const a = random.range(2.6, 5.4);
    const [x, z] = [Math.cos(a) * random.range(1.5, 1.9), Math.sin(a) * random.range(1.2, 1.5)];
    const [tall, lean] = [random.range(1.3, 2.9), random.range(-0.5, 0.5)];
    reeds.push(bough([[x, 0.2, z], [x + lean * 0.3, tall * 0.6, z], [x + lean, tall, z + 0.1]], (t) => 0.075 * (1 - 0.8 * t), (t, _a, _p, out) => out.copy(tone('#5a7a2c')).lerp(tone('#c8c05a'), t), { sides: 4, rows: 5, rough: 0 }));
    if (i % 4 === 0) heads.push(bough([[x + lean * 0.9, tall * 0.92, z], [x + lean, tall + 0.2, z], [x + lean * 1.06, tall + 0.5, z]], () => 0.12, (_t, _a, _p, out) => out.copy(tone('#6a3f24')), { sides: 7, rows: 5, rough: 0 }));
  }
  const pads = [[-0.8, 0.4, 0.55], [0.7, 0.7, 0.4], [0.9, -0.3, 0.5]].map(([x, z, r]) => disc([x as number, 0.35, z as number], [0, 1, 0], r as number, tone('#8fc04a'), tone('#5a8a2e'), 16));
  const flower = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return bough([[-0.8, 0.38, 0.4], [-0.8 + Math.cos(a) * 0.18, 0.56, 0.4 + Math.sin(a) * 0.18], [-0.8 + Math.cos(a) * 0.34, 0.72, 0.4 + Math.sin(a) * 0.34]], (t) => 0.11 * Math.sin(Math.PI * Math.min(0.97, t + 0.1)), (t, _a, _p, out) => out.copy(tone('#ff9ac0')).lerp(tone('#fff4f8'), t), { sides: 5, rows: 5, rough: 0 });
  });
  put(place, group(part(bough(rim, (t) => 0.46 + 0.08 * Math.sin(t * 23), (_t, _a, p, out) => barkAt(0.7, p, out, 5), { sides: 11, rows: 60, rough: 0.1 }), 'bark', 'still'), part(water, 'glass'), part(join([...reeds, ...pads]), 'petal'), part(join(heads), 'cloth'), part(join(flower), 'petal')), s + 8.6, 9.4, -0.3);
  // The barometer of the frogs: a glass with a ladder. The higher one sits, the finer it will be.
  const glass = turned([0, 0, 0], [[0, 0.9], [0.1, 1.12], [2.4, 1.12], [2.9, 0.84], [3.1, 0.92], [3.16, 0.86]], (_i, _a, _p, out) => out.copy(tone('#cfeef4')), { sides: 26 });
  const ladder = new Timber();
  for (const x of [-0.36, 0.36]) ladder.add([x, 0.1, 0.5], [x * 0.8, 3.7, -0.3], 0.07, { seed: x, sides: 6, color: '#c89a64' });
  for (let i = 0; i < 8; i++) ladder.add([-0.36, 0.45 + i * 0.43, 0.42 - i * 0.095], [0.36, 0.45 + i * 0.43, 0.42 - i * 0.095], 0.05, { seed: i, sides: 5, rows: 3, color: '#d8aa70' });
  const jar = ladder.build();
  jar.add(new THREE.Mesh(glass, clearGlass()), part(disc([0, 0.55, 0], [0, 1, 0], 1.06, tone('#6ac0d8'), tone('#3f8fb0'), 22), 'glass'), part(line(Array.from({ length: 21 }, (_, i): Vec => [Math.cos((i / 20) * 6.283) * 0.92, 3.12, Math.sin((i / 20) * 6.283) * 0.92]), 0.06, '#f2fbff', 40), 'skin'));
  put(place, jar, s + 14, 10.2, -0.3);
  put(place, sign('VEČER: TMA', 1.9, 1.7, '#f4ead0', '#24507a'), s + 4.4, 10.6, -0.5);
}

/** One sees through it, and only its edges shine. */
const clearGlass = (): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vN, vV; void main() { vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }',
    fragmentShader: 'varying vec3 vN, vV; void main() { float k = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vec3(0.75, 0.9, 1.0), 0.05 + 0.6 * k * k * k); }',
  });

/** An old suitcase. */
function suitcase(size: Vec, color: string): THREE.Group {
  const [w, h, d] = size;
  const straps = [-0.3, 0.3].map((x) => board([x * w, h / 2, 0], [0.16, h + 0.06, d + 0.06], tone('#5a3a26'), { bevel: 0.03 }));
  const corners = [-1, 1].flatMap((x) => [0.1, h - 0.1].map((y) => board([x * (w / 2 - 0.12), y, d / 2 + 0.01], [0.3, 0.26, 0.06], tone('#d8b04a'), { bevel: 0.02 })));
  const grip = line([[-0.3, h, 0], [-0.24, h + 0.26, 0], [0.24, h + 0.26, 0], [0.3, h, 0]], 0.06, '#5a3a26', 12);
  return group(part(board([0, h / 2, 0], size, mottled(new THREE.Color(), tone(color), new THREE.Vector3(w, h, d), 0.1), { bevel: 0.1 }), 'skin', 'matt'), part(join([...straps, grip]), 'cloth'), part(join(corners), 'metal'));
}

/** The storks are packing. It is a long way. */
function storks(place: Place, s: number): void {
  const big = suitcase([2.2, 1.5, 0.8], '#b8543a');
  const words = writing('AFRIKA', 0.42, '#fff4d8');
  words.position.set(0, 0.76, 0.46);
  big.add(words);
  put(place, big, s + 4.6, 12.1, -0.5, 0.02);
  put(place, suitcase([1.6, 1.1, 0.7], '#3f7a8a'), s + 6.4, 12.3, -0.9, 0.02);
  put(place, suitcase([1.3, 0.8, 0.6], '#c8963c'), s + 4.7, 12, -0.2, 1.62);
  // Signposts: home is where they are, and the other home is far away.
  const post = new Timber().add([0, -0.3, 0], [0.1, 4.8, 0], 0.17, { seed: 4, color: '#8a5a3c' });
  const g = post.build();
  for (const [text, y, turn, color] of [['AFRIKA 6 000 km', 4.2, 0.12, '#f4d48a'], ['BABIČKA 2 km', 3.35, -0.35, '#f2e6c8'], ['SEVER – ZIMA!', 2.5, 0.3, '#cfe4f0']] as const) {
    const wide = 0.34 * text.length * 0.86;
    const arm = new THREE.Group();
    arm.add(part(board([wide * 0.42, 0, 0], [wide, 0.66, 0.12], tone(color), { bevel: 0.03 }), 'wood'));
    const word = writing(text, 0.46);
    word.position.set(wide * 0.42, 0, 0.08);
    arm.add(word);
    arm.position.set(-wide * 0.3, y, 0.16);
    arm.rotation.y = turn;
    g.add(arm);
  }
  put(place, g, s + 7, -12.2, 0.4);
  // What storks bring now and then.
  const hook = new Timber().add([0, -0.3, 0], [0, 4.4, 0], 0.16, { seed: 6, color: '#8a5a3c' }).add([0, 4.2, 0], [1.5, 4.5, 0], 0.11, { seed: 7, color: '#8a5a3c' }).build();
  const cloth = turned([1.4, 1.7, 0], [[-0.05, 0.05], [0.05, 0.6], [0.45, 0.86], [0.9, 0.7], [1.4, 0.24], [1.7, 0.1], [2, 0.3], [2.1, 0.02]], (_i, a, p, out) => mottled(out, tone('#fbf6ee'), p, 0.05).multiplyScalar(0.94 + 0.06 * Math.sin(a * 8)), { sides: 18, wobble: 0.1 });
  hook.add(part(cloth, 'cloth'), part(join([cord([1.4, 3.6, 0], [1.4, 4.45, 0], 0, 0.05), line([[1.12, 3.42, 0.1], [1.4, 3.5, 0.2], [1.68, 3.42, 0.1]], 0.07, '#8ac0e8')]), 'cloth'));
  put(place, hook, s + 9.5, 12.2, -0.4);
}

/** The doctor's surgery: his chart, a picture of what is inside a pine, and a stool for the patients. */
function doctor(place: Place, s: number): void {
  const chart = new Timber().add([-1.35, -0.3, 0.25], [-1.1, 4.2, 0], 0.11).add([1.35, -0.3, 0.25], [1.1, 4.2, 0], 0.11).plank([0, 2.5, 0], [2.7, 3.2, 0.12], '#fbf6ea').build();
  [['D', 3.55, 0.95], ['A T', 2.62, 0.72], ['E L', 1.86, 0.52], ['ťuk ťuk', 1.28, 0.34]].forEach(([text, y, size]) => {
    const word = writing(text as string, size as number, '#1c2230');
    word.position.set(0, y as number, 0.08);
    chart.add(word);
  });
  put(place, chart, s + 7.2, 9.4, -0.45);
  // On a lamp box: a picture of a pine from inside. A worm is to be seen, too.
  const box = new Timber().add([-1.5, -0.3, 0.2], [-1.4, 1.2, 0], 0.12).add([1.5, -0.3, 0.2], [1.4, 1.2, 0], 0.12).plank([0, 2.5, -0.06], [3.5, 3, 0.2], '#6a7a86').build();
  box.add(part(board([0, 2.5, 0.06], [3.2, 2.7, 0.06], tone('#1c3a66'), { bevel: 0.02 }), 'cap'));
  const bones: THREE.BufferGeometry[] = [line([[0, 1.3, 0.12], [0.06, 2.4, 0.12], [-0.04, 3.7, 0.12]], 0.13, '#bfe8ff')];
  for (let i = 0; i < 9; i++) {
    const [y, side] = [1.75 + i * 0.21, i % 2 ? 1 : -1];
    const long = 1.25 - i * 0.09;
    bones.push(line([[0, y, 0.12], [side * long * 0.5, y + 0.12, 0.12], [side * long, y + 0.34, 0.12]], 0.05, '#a8dcff', 6));
  }
  bones.push(line(Array.from({ length: 12 }, (_, i): Vec => [-0.1 + 0.09 * Math.sin(i * 1.3), 2.05 + i * 0.06, 0.2]), 0.055, '#ff8a6a', 20));
  box.add(part(join(bones), 'crystal'));
  put(place, box, s + 13.6, 10, -0.4);
  place.lamp(place.point(s + 12.8, 9.2, place.land.ground(s) + 2.6), 5, 0.4);
  // Stools made of slices of a trunk, and his bag.
  for (const [at, x, high] of [[4.2, 9.8, 0.75], [10.2, 10.4, 0.6], [6, -10.4, 0.8]] as const) put(place, group(part(turned([0, 0, 0], [[-0.1, 0.62], [high * 0.5, 0.56], [high, 0.6]], (_i, _a, p, out) => barkAt(0.6, p, out), { sides: 14, wobble: 0.06 }), 'bark', 'still'), part(disc([0, high, 0], [0, 1, 0], 0.6, tone('#ecca94'), tone('#a8784a'), 16), 'wood')), s + at, x);
  const bag = group(part(board([0, 0.5, 0], [1.3, 0.95, 0.7], tone('#5a3426'), { bevel: 0.14 }), 'skin', 'matt'), part(join([board([0, 0.52, 0.36], [0.44, 0.13, 0.05], tone('#fff6ea'), { bevel: 0.01 }), board([0, 0.52, 0.36], [0.13, 0.44, 0.05], tone('#fff6ea'), { bevel: 0.01 }), line([[-0.26, 0.96, 0], [-0.2, 1.24, 0], [0.2, 1.24, 0], [0.26, 0.96, 0]], 0.055, '#3a2018', 12)]), 'cloth'));
  put(place, bag, s + 4.2, 9.8, -0.6, 0.76);
}

/** The mice are on a trip. There is cheese for all, and somebody has to look at the sunset through the telescope first. */
function trip(place: Place, s: number): void {
  const { random } = place;
  const g = new THREE.Group();
  const [w, d] = [2.5, 1.9];
  const cloth = new THREE.PlaneGeometry(w * 2, d * 2, 14, 10).rotateX(-Math.PI / 2);
  const at = cloth.getAttribute('position');
  const colors = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const [x, z] = [at.getX(i), at.getZ(i)];
    at.setY(i, 0.05 + 0.035 * Math.sin(x * 3 + z * 2));
    const [a, b] = [Math.round((x + w) / (w / 7)) % 2, Math.round((z + d) / (d / 5)) % 2];
    tone(a && b ? '#d8443a' : a || b ? '#f0a090' : '#fff6ea').toArray(colors, i * 3);
  }
  cloth.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  cloth.computeVertexNormals();
  g.add(part(cloth, 'cloth'));
  // Cheese with a slice missing, cups, a basket.
  const cheese = skin(5, 22, (i, k, out) => {
    const a = 0.5 + (k / 22) * Math.PI * 2 * 0.86;
    const r = [0.001, 0.95, 1, 1, 0.95][i] as number;
    out.set(Math.cos(a) * r * 0.85, [0.72, 0.72, 0.62, 0.16, 0.08][i] as number, Math.sin(a) * r * 0.85);
  }, (i, _k, p, out) => mottled(out, tone(i < 2 ? '#ffe08a' : '#f2b83c'), p, 0.08, 3), true);
  g.add(part(join([cheese]), 'skin', 'matt'));
  const cups: THREE.BufferGeometry[] = [];
  for (const [x, z, color] of [[-1.6, 0.8, '#5a9ad8'], [-1.2, -0.9, '#e88a3c'], [1.5, 0.9, '#6fbf5a'], [1.7, -0.7, '#e85a8a'], [0.3, 1.3, '#ffd24a']] as const) cups.push(turned([x, 0.06, z], [[0, 0.001], [0, 0.16], [0.34, 0.22], [0.34, 0.18], [0.1, 0.13]], (_i, _a, _p, out) => out.copy(tone(color)), { sides: 12 }));
  g.add(part(join(cups), 'skin'));
  put(place, g, s + 8.4, 9, -0.35);
  // A telescope on three legs.
  const legs = new Timber();
  for (const a of [0.5, 2.6, 4.7]) legs.add([Math.cos(a) * 0.95, -0.1, Math.sin(a) * 0.95], [0, 1.9, 0], 0.075, { seed: a, sides: 6, color: '#a8744c' });
  const tubes = legs.build();
  tubes.add(part(join([[-1, 0.17, '#c8963c'], [-0.2, 0.22, '#8a4a34'], [0.75, 0.28, '#8a4a34']].map(([z, r, color], i) => turned([0, 0, 0], [[0, 0.02], [0, r as number], [i < 2 ? 0.95 : 0.8, (r as number) * 1.05], [i < 2 ? 0.95 : 0.8, 0.02]], (_j, _a, _p, out) => out.copy(tone(color as string)), { sides: 14 }).applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI / 2 + 0.16).setPosition(0, 2 + ((z as number) + 0.2) * 0.16, -(z as number))))), 'gold'));
  put(place, tubes, s + 4.6, 10.4, -0.35);
  // Rucksacks in a row along the railing: each has the same, and none is the same.
  const sacks: THREE.BufferGeometry[] = [];
  const straps: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 1.15;
    const color = random.pick(['#4a8ac8', '#e8703a', '#6aa84a', '#c84a7a', '#e8b83a', '#7a5ac0']);
    sacks.push(turned([x, 0, 0], [[0, 0.02], [0.02, 0.4], [0.4, 0.46], [0.75, 0.38], [0.92, 0.18], [0.96, 0.02]], paint(color, 0.08), { sides: 14, wobble: 0.06, wideX: 1, wideZ: 0.8, seed: i }), turned([x, 0.1, 0.32], [[0, 0.02], [0.02, 0.22], [0.26, 0.24], [0.34, 0.02]], paint(color, 0.08), { sides: 10, wideZ: 0.6 }));
    straps.push(line([[x - 0.16, 0.9, 0.05], [x, 1.08, 0], [x + 0.16, 0.9, 0.05]], 0.045, '#4a3426'), board([x, 0.62, 0.36], [0.4, 0.09, 0.06], tone('#f0d08a'), { bevel: 0.01 }));
  }
  put(place, group(part(join(sacks), 'cloth'), part(join(straps), 'cloth')), s + 9.5, -10.6, 1.35);
  banner({ ...place, height: (at_) => place.land.ground(at_) }, 'ŠKOLNÍ VÝLET', s + 24, 5.2, 11.2);
}

/** A book, lying. */
const book = (at: Vec, size: Vec, color: string, turn: number): THREE.BufferGeometry[] => [board(at, size, tone(color), { turn, bevel: 0.04 }), board([at[0], at[1], at[2]], [size[0] * 0.94, size[1] * 0.7, size[2] * 1.02], tone('#f6ecd2'), { turn, bevel: 0.01 })];

/** The professor has a clock that is always right, and nearly all books. */
function professor(place: Place, s: number): void {
  const { random } = place;
  const clock = new Timber().plank([0, 2.4, 0], [1.5, 4.9, 0.9], '#8a4f30').plank([0, 0.2, 0], [1.9, 0.5, 1.2], '#6e3c24').plank([0, 4.95, 0], [2, 0.3, 1.25], '#6e3c24').build();
  clock.add(part(join([disc([0, 3.95, 0.47], [0, 0, 1], 0.62, tone('#fffaf0'), tone('#f2e2c0'), 26)]), 'cap'));
  const hands: THREE.BufferGeometry[] = [line([[0, 3.95, 0.52], [-0.12, 4.12, 0.52], [-0.24, 4.28, 0.52]], 0.035, '#241a1c', 4), line([[0, 3.95, 0.52], [0, 4.22, 0.52], [0, 4.46, 0.52]], 0.028, '#241a1c', 4)];
  for (let i = 0; i < 12; i++) hands.push(board([Math.sin((i / 12) * 6.283) * 0.53, 3.95 + Math.cos((i / 12) * 6.283) * 0.53, 0.49], [0.05, i % 3 ? 0.08 : 0.15, 0.03], tone('#241a1c'), { roll: -(i / 12) * 6.283, bevel: 0.005 }));
  clock.add(part(join(hands), 'skin'), part(board([0, 1.75, 0.44], [0.86, 2.5, 0.06], tone('#2a1a1c'), { bevel: 0.03 }), 'glass'));
  const gold = part(join([line([[0, 2.9, 0.5], [0.06, 2, 0.5], [0.12, 1.2, 0.5]], 0.035, '#ffd24a', 4), disc([0.13, 1.05, 0.51], [0, 0, 1], 0.27, tone('#ffe27a'), tone('#e0a42a'), 20)]), 'gold');
  clock.add(gold);
  put(place, clock, s + 6.4, 11, -0.6);
  // Stacks of books, and one that lies open on a stand.
  const books: THREE.BufferGeometry[] = [];
  const tones = ['#a83a34', '#3a6a8a', '#4a7a4a', '#8a5a9a', '#c8843a', '#5a4a3a'];
  for (const [x, z, count] of [[0, 0, 8], [1.5, 0.5, 5], [-1.3, 0.6, 3], [0.6, 1.4, 2]] as const) {
    let y = 0;
    for (let i = 0; i < count; i++) {
      const thick = random.range(0.18, 0.34);
      books.push(...book([x + random.range(-0.08, 0.08), y + thick / 2, z], [random.range(0.9, 1.25), thick, random.range(0.7, 0.9)], random.pick(tones), random.range(-0.4, 0.4)));
      y += thick;
    }
  }
  put(place, group(part(join(books), 'skin', 'matt')), s + 2.6, 11, -0.7);
  // The board: the Great Bear, with a remark.
  const slate = new Timber().add([-1.9, -0.3, 0.3], [-1.6, 3.9, 0], 0.12).add([1.9, -0.3, 0.3], [1.6, 3.9, 0], 0.12).plank([0, 2.4, 0], [4.1, 2.6, 0.12], '#8a5c34').build();
  slate.add(part(board([0, 2.4, 0.05], [3.8, 2.3, 0.1], tone('#1f2a4a'), { bevel: 0.02 }), 'skin'));
  const stars: readonly (readonly [number, number])[] = [[-1.5, 3], [-0.95, 3.12], [-0.5, 2.92], [0.02, 2.72], [0.14, 2.18], [0.92, 2.14], [1, 2.76]];
  const chalk = stars.map(([x, y]) => disc([x, y, 0.13], [0, 0, 1], 0.1, tone('#fff6c8'), tone('#ffe48a'), 10));
  const lines: THREE.BufferGeometry[] = [];
  for (let i = 0; i < stars.length; i++) {
    const [a, b] = [stars[i], stars[i + 1] ?? stars[3]] as [readonly [number, number], readonly [number, number]];
    lines.push(line([[a[0], a[1], 0.12], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.12], [b[0], b[1], 0.12]], 0.02, '#cfdcff', 3));
  }
  slate.add(part(join(chalk), 'window'), part(join(lines), 'skin'));
  const words = writing('MEDVĚD', 0.42, '#f4f4ff');
  words.position.set(-0.6, 1.62, 0.13);
  slate.add(words);
  put(place, slate, s + 6, -10.6, 0.6);
}

/** Razítko is roped up, and everything that could fall down is, too. */
function inspection(place: Place, s: number): void {
  const { land } = place;
  const y = land.ground(s);
  const ropes: THREE.BufferGeometry[] = [];
  const me = place.point(s + 3.4, 6.9, y);
  const rope = (from: Vec, to: Vec, sag: number): void => {
    const [a, b] = [place.point(from[0], from[1], y + from[2]).sub(me), place.point(to[0], to[1], y + to[2]).sub(me)];
    ropes.push(cord([a.x, a.y, a.z], [b.x, b.y, b.z], sag, 0.09, '#e85a3a'));
  };
  // From his belly to the railing, and to be sure once more to a trunk.
  rope([s + 3.4, 7.3, 1], [s + 5, 12.1, 1.1], 0.5);
  rope([s + 3.4, 7.3, 1], [s + 1, 12.1, 1.1], 0.6);
  const root = group(part(join(ropes), 'cloth'));
  root.position.copy(me);
  place.still(root, s, s + 8, true);
  // His desk is tied down.
  const desk = new Timber().plank([0, 1.42, 0], [3, 0.16, 1.5], '#a06a3c').plank([0, 1.1, 0.6], [2.7, 0.5, 0.12], '#8a5830');
  for (const x of [-1.25, 1.25]) for (const z of [-0.55, 0.55]) desk.plank([x, 0.65, z], [0.2, 1.5, 0.2], '#7a4c2a');
  const g = desk.build();
  const stamps = [[-0.8, '#c8342c'], [-0.3, '#2c5a9a'], [0.2, '#2c7a4a']].flatMap(([x, color]) => [turned([x as number, 1.5, 0.1], [[0, 0.17], [0.14, 0.17], [0.2, 0.06], [0.42, 0.07], [0.5, 0.13], [0.6, 0.02]], (i, _a, _p, out) => out.copy(tone(i < 2 ? (color as string) : '#8a5a34')), { sides: 12 })]);
  const papers = [0, 1, 2, 3].map((i) => board([0.95 + i * 0.03, 1.53 + i * 0.035, 0.05 - i * 0.04], [0.75, 0.03, 0.95], tone('#fbf6ea'), { turn: i * 0.14, bevel: 0.005 }));
  g.add(part(join([...stamps, ...papers]), 'skin'), part(join([cord([-1.5, 1.5, -0.7], [-1.9, 0, -1.1], 0, 0.06), cord([1.5, 1.5, -0.7], [1.9, 0, -1.1], 0, 0.06), cord([-1.55, 1.52, 0.4], [1.55, 1.52, 0.4], 0, 0.05)]), 'cloth'));
  put(place, g, s + 8, 9.6, -0.5);
  put(place, sign('POZOR, VÝŠKA!', 2.2, 2, '#ffd24a', '#3a1c14'), s + 12.4, 10, -0.4);
  // A red and white tape in front of the railing: nobody shall come too near.
  const tape: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) for (let i = 0; i < 26; i++) {
    const p = place.point(s - 6 + i * 0.95, side * 11.2, y + 1.5 - 0.12 * Math.sin((i % 6) / 6 * Math.PI)).sub(me);
    tape.push(board([p.x, p.y, p.z], [0.05, 0.24, 0.96], tone(i % 2 ? '#e8402c' : '#fff8f0'), { turn: -land.path.heading(s - 6 + i * 0.95), bevel: 0.01 }));
  }
  const ribbon = group(part(join(tape), 'cloth'));
  ribbon.position.copy(me);
  place.still(ribbon, s - 6, s + 19);
}

/** Grandmother Echo hangs with her head down. So does her living room. */
function grandmother(place: Place, s: number): void {
  const { random, land } = place;
  const room = new THREE.Group();
  // All of this is built the right way up, and then turned over.
  const wood = new Timber().plank([0, 1.15, 0], [2.6, 0.14, 1.6], '#9a6440');
  for (const x of [-1.05, 1.05]) for (const z of [-0.6, 0.6]) wood.plank([x, 0.55, z], [0.15, 1.15, 0.15], '#7a4c30');
  for (const side of [-1, 1]) {
    wood.plank([side * 2.35, 0.68, 0], [0.95, 0.13, 1], '#9a6440').plank([side * 2.78, 1.4, 0], [0.13, 1.4, 1], '#8a5638');
    for (const x of [1.98, 2.74]) for (const z of [-0.4, 0.4]) wood.plank([side * x, 0.32, z], [0.12, 0.66, 0.12], '#7a4c30');
  }
  const set = wood.build();
  const china: THREE.BufferGeometry[] = [turned([0, 1.22, 0], [[0, 0.02], [0, 0.22], [0.2, 0.32], [0.4, 0.24], [0.46, 0.1], [0.56, 0.05], [0.6, 0.001]], (i, _a, _p, out) => out.copy(tone(i % 2 ? '#5a8ad0' : '#fbf6ee')), { sides: 16 }), bough([[0.26, 1.42, 0], [0.5, 1.5, 0], [0.6, 1.7, 0]], (t) => 0.07 - 0.03 * t, (_t, _a, _p, out) => out.copy(tone('#fbf6ee')), { sides: 6, rows: 6, rough: 0 })];
  for (const x of [-0.85, 0.85]) china.push(turned([x, 1.22, 0.25], [[0, 0.001], [0, 0.28], [0.03, 0.3], [0.04, 0.12], [0.2, 0.17], [0.2, 0.13]], (i, _a, _p, out) => out.copy(tone(i < 3 ? '#fbf6ee' : '#5a8ad0')), { sides: 14 }));
  set.add(part(join(china), 'skin'));
  const rug = cushion(3.6, 2.3, random, tone('#a8344a'), { thick: 0.06, square: 4 });
  const inner = cushion(3, 1.7, random, tone('#e0b45a'), { thick: 0.09, square: 4 });
  const middle = cushion(2.6, 1.35, random, tone('#7a2a5a'), { thick: 0.12, square: 4 });
  set.add(part(join([rug, inner, middle]), 'cloth'));
  // A floor lamp with a shade.
  const lamp = new Timber().add([3.7, 0, -1.1], [3.7, 3, -1.1], 0.07, { sides: 6, color: '#6a4a34' }).build();
  lamp.add(part(turned([3.7, 2.7, -1.1], [[0, 0.8], [0.08, 0.78], [0.85, 0.42], [0.86, 0.36]], (i, _a, _p, out) => out.copy(tone('#ffb45a')).multiplyScalar(i < 2 ? 1.1 : 0.8), { sides: 18 }), 'window'));
  set.add(lamp);
  room.add(set);
  room.scale.set(1, -1, 1);
  // Mirrored triangles look inwards: turn them over.
  room.traverse((node) => {
    if (node instanceof THREE.Mesh) node.geometry = turnedOver(node.geometry as THREE.BufferGeometry);
  });
  const high = 6.6;
  const all = new THREE.Group();
  room.position.y = high - 0.12;
  all.add(room);
  // The branch that is her floor.
  const branch = skin(14, 16, (i, k, out) => {
    const t = i / 13;
    const a = (k / 16) * Math.PI * 2;
    const x = lerp(-4.6, 9.5, t);
    const wide = (2.5 - 0.6 * t) * (i === 0 || i === 13 ? 0.02 : 1) * Math.min(1, 0.55 + t * 3);
    out.set(x, high + (Math.sin(a) > 0 ? Math.sin(a) * 1.5 : 0.05 * Math.sin(a)) + 0.1, Math.cos(a) * wide);
  }, (_i, _k, p, out) => barkAt(0.6, p, out, 8));
  all.add(part(branch, 'bark', 'still'));
  // Turned a little towards the visitor, so that one sees the table and the rug.
  const tilted = new THREE.Group();
  all.position.set(0, -high, 0);
  tilted.add(all);
  tilted.rotation.x = -0.3;
  const hangs = new THREE.Group();
  tilted.position.y = high;
  hangs.add(tilted);
  put(place, hangs, s + 12.4, 8.8, -0.3);
  place.lamp(place.point(s + 13, 12.2, land.ground(s) + high - 2.8), 10, 1.2);
  place.lamp(place.point(s + 8.4, 8.4, land.ground(s) + 3.4), 10, 1.3);
  // A photograph of old friends, the right way up for visitors.
  const frame = new Timber().plank([0, 1.6, 0], [2.4, 1.9, 0.14], '#c8963c').build();
  frame.add(part(board([0, 1.6, 0.05], [2, 1.5, 0.1], tone('#2a3a6a'), { bevel: 0.01 }), 'skin'));
  const faces: THREE.BufferGeometry[] = [];
  for (const [x, y, r, color] of [[-0.55, 1.4, 0.3, '#e87a34'], [0.05, 1.5, 0.36, '#8a8a94'], [0.6, 1.36, 0.27, '#a86a4a']] as const) {
    faces.push(disc([x, y, 0.12], [0, 0, 1], r, tone(color), tone(color), 16));
    for (const e of [-1, 1]) faces.push(disc([x + e * r * 0.36, y + 0.06, 0.13], [0, 0, 1], 0.045, tone('#ffffff'), tone('#ffffff'), 8), disc([x + e * r * 0.62, y + r * 0.95, 0.115], [0, 0, 1], r * 0.32, tone(color), tone(color), 10));
  }
  faces.push(disc([0.62, 2.1, 0.115], [0, 0, 1], 0.15, tone('#fff2b8'), tone('#ffe48a'), 14));
  frame.add(part(join(faces), 'cap'));
  const strut = new Timber().add([0, -0.2, -0.9], [0, 2.2, -0.1], 0.08, { sides: 6 }).build();
  frame.add(strut);
  put(place, frame, s + 5, -9.6, 0.6);
}

/** The other side of every triangle. */
function turnedOver(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const copy = g.clone();
  const index = copy.getIndex();
  if (!index) return copy;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, a);
  }
  return copy;
}

/** All of them; `places`: where each stop is. */
export function squares(place: Place, places: readonly number[]): void {
  [snail, pondlet, storks, doctor, trip, professor, inspection, grandmother].forEach((make, i) => {
    const s = places[i];
    if (s !== undefined) make(place, s);
  });
}
