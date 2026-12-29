import * as THREE from 'three';

import type { Assets } from '../assets';
import { materialName } from '../surface';
import { Burt, type BurtWish } from './burt';
import { clamp, damp, during, type FoePose, lerp, put, smoothstep, stand, TAU, towards, v3 } from './foes-kit';
import { foeMaterial } from './foes-looks';
import type { BodyWish, HandWish, PoleWish } from './foes-men';
import { Folk, type FolkPose, type Guest } from './folk';
import { Nimrod } from './nimrod';
import { Pytlik } from './pytlik';

/**
 * The hunters as those who get a letter: Buřt the first one of his life, Pytlík one that gives him courage, and on Christmas Eve Nimrod,
 * to whom nobody has ever written. They have the bodies from the chase, but no nets, and they act what no foe has to act.
 */

// ------------------------------------------------------------------------------------------------- the letter

const PAPER = { wide: 0.25, high: 0.32, lines: 7 } as const;
let paper: THREE.BufferGeometry | null = null;

/** A sheet of paper that has been folded once, written on the side of the reader. */
function paperShape(): THREE.BufferGeometry {
  if (paper) return paper;
  const { wide, high, lines } = PAPER;
  const at: number[] = [];
  const tone: number[] = [];
  const index: number[] = [];
  const ink = new THREE.Color('#3a4a86');
  const cream = new THREE.Color('#ddd0b6');
  const strip = (x0: number, x1: number, y0: number, y1: number, rows: number, lift: number, color: THREE.Color): void => {
    const first = at.length / 3;
    for (let i = 0; i <= rows; i++) {
      const y = lerp(y0, y1, i / rows);
      // It bends back at the top and at the fold.
      const z = 0.05 * (y / high) ** 2 - 0.012 * Math.exp(-((y / 0.03) ** 2)) - lift;
      for (const x of [x0, x1]) {
        at.push(x, y, z);
        const { r, g, b } = color;
        const shade = 0.86 + 0.14 * Math.min(1, Math.abs(y) / 0.05);
        tone.push(r * shade, g * shade, b * shade);
      }
    }
    for (let i = 0; i < rows; i++) {
      const a = first + i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  strip(-wide, wide, -high, high, 16, 0, cream);
  for (let i = 0; i < lines; i++) {
    const y = high * (0.76 - (i * 1.5) / (lines - 1));
    const x = wide * (i === 0 ? 0.1 : i === lines - 1 ? 0.35 : -0.62 - 0.16 * Math.sin(i * 2.3));
    strip(-wide * 0.8, -x, y - 0.007, y + 0.007, 1, 0.003, ink);
  }
  paper = new THREE.BufferGeometry();
  paper.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  paper.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3));
  paper.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((at.length / 3) * 2), 2));
  paper.setIndex(index);
  paper.computeVertexNormals();
  paper.userData.shared = true;
  return paper;
}

/** The envelope with its seal, and the sheet that comes out of it. */
class Mail {
  readonly root = new THREE.Group();
  private readonly sheet = new THREE.Mesh(paperShape(), foeMaterial('paper'));
  private size = 0;

  constructor(assets: Assets) {
    const cover = assets.clone('folk_letter');
    this.root.add(cover, this.sheet);
    this.root.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const kind = materialName(node.material);
      node.material = foeMaterial(kind === 'cloth' ? 'paper' : kind);
      node.frustumCulled = false;
    });
    this.root.visible = false;
  }

  /** `out`: how far the sheet looks out of the envelope. */
  show(dt: number, there: boolean, out = 0): void {
    this.size = damp(this.size, there ? 1 : 0, there ? 11 : 15, dt);
    const { size, root, sheet } = this;
    root.visible = size > 0.02;
    root.scale.setScalar(size * (1 + 0.5 * Math.sin(Math.PI * size)));
    sheet.visible = out > 0.01;
    sheet.position.set(0, lerp(-0.1, SHEET, out), -0.035);
    sheet.scale.y = lerp(0.55, 1, out);
  }
}
/** Middle of the sheet above the middle of the envelope. */
const SHEET = 0.27;

const P = v3();
const Q = new THREE.Quaternion();
const R = new THREE.Quaternion();
const S = v3();
const E = new THREE.Euler();
const M = new THREE.Matrix4();

/** Turns something from the space of the letter into that of the body. */
const withLetter = (pole: PoleWish): THREE.Quaternion => Q.setFromEuler(E.set(pole.tilt, pole.roll, pole.lean, 'XZY'));

/** A hand takes the letter at a place: `x` to its own side and `y` up from the middle. The fingers lie on its front, the thumb behind it. */
function take(hand: HandWish, side: number, pole: PoleWish, x: number, y: number, up = 0.55): void {
  const q = withLetter(pole);
  hand.on = pole.on;
  hand.at.set(side * x, y, 0.07).applyQuaternion(q).add(pole.at);
  hand.fingers.set(-side, up, 0).applyQuaternion(q);
  hand.palm.set(-side * 0.15, 0, -1).applyQuaternion(q);
  hand.bend.set(side, -0.85, -0.15);
  hand.set = 1;
  hand.fist = 0.3;
}

/** Eyes that go along the lines of a letter: where they are on the sheet. */
function reading(s: number, line: number): { x: number; y: number } {
  const at = s / line;
  const along = smoothstep(at % 1, 0.06, 0.9);
  return { x: lerp(1, -1, along) * PAPER.wide * 0.9, y: PAPER.high * (0.8 - 1.5 * ((Math.floor(at) % 6) / 5)) };
}

const LOOKING: FoePose = { mode: 'look', t: 0, speed: 0, look: 0 };
const WAITING: FolkPose = { mood: 'wait', t: 0 };
const AHEAD = v3(0, 1.4, 7);

/** A scene with a letter, for a man: where he holds it and where he looks. */
class Scene {
  told = WAITING;
  readonly pose: FoePose = { ...LOOKING };
  readonly mail: Mail;
  /** Whether he has the letter, and how far it is out of its envelope. */
  letter = false;
  out = 0;
  private readonly eyes = v3();

  /** `neck`: how much of a nod is done by the neck. */
  constructor(
    assets: Assets,
    private readonly pole: PoleWish,
    private readonly head: THREE.Vector3,
    private readonly neck: number,
  ) {
    this.mail = new Mail(assets);
  }

  begin(told: FolkPose): FoePose {
    this.told = told;
    this.pose.t = told.t;
    this.pose.gaze = undefined;
    this.letter = false;
    this.out = 0;
    return this.pose;
  }

  place(at: THREE.Vector3, turn: THREE.Quaternion): void {
    this.mail.root.position.copy(at);
    this.mail.root.quaternion.copy(turn);
  }

  /** The letter is what he carries now, at a place before his chest. */
  lay(x: number, y: number, z: number, tilt: number, roll: number, lean: number): void {
    const { pole } = this;
    pole.on = 'chest';
    pole.at.set(x, y, z);
    pole.tilt = tilt;
    pole.roll = roll;
    pole.lean = lean;
  }

  /** Turns head and neck towards a place and looks there. */
  regard(w: BodyWish, place: THREE.Vector3, much = 1): void {
    const { yaw, pitch } = towards(this.head, place);
    const down = clamp(pitch, -0.5, 1) * much;
    w.headY += clamp(yaw, -1, 1) * 0.75 * much;
    w.neckX += this.neck * down;
    w.headX += 0.42 * down;
    this.pose.gaze = this.eyes.copy(place);
  }

  /** Looks at her, only with his eyes if `much` is 0. */
  regardHer(w: BodyWish, much = 1): void {
    this.regard(w, this.told.gaze ?? AHEAD, much);
  }

  /** Reads what is written there, or only the address. */
  read(w: BodyWish, s: number, line: number): void {
    const { x, y } = this.out > 0.5 ? reading(s, line) : { x: 0, y: -SHEET };
    this.regard(w, P.copy(this.mail.root.position).add(S.set(x, y + SHEET, 0)));
    w.headY += x * 0.35;
  }
}

// ---------------------------------------------------------------------------------------------------- Nimrod

/** Where his hat goes when he takes it off: before his chest, and under his arm. */
const BEFORE = { at: v3(-0.24, 2.2, 0.3), turn: new THREE.Euler(1.35, 1.25, 0) };
const UNDER = { at: v3(-0.37, 2.2, 0.06), turn: new THREE.Euler(0.25, 0.2, 1.75) };
const UP = v3(0, 1, 0);

class NimrodAtHome extends Nimrod {
  private readonly scene: Scene;
  private readonly tear = new THREE.Mesh(DROP, foeMaterial('glass'));
  /** What becomes of the hat: 0 = it sits on his head. */
  private off = 0;
  private hatWish: { off: boolean; at: THREE.Vector3; turn: THREE.Euler } = { off: false, ...BEFORE };
  private readonly hatAt = v3();
  private readonly hatTurn = new THREE.Quaternion();
  private tremble = 0;
  private drop = -1;
  /** 1 = the right hand has the hat. */
  private grasp = 0;
  private takes = false;

  constructor(assets: Assets) {
    super(assets);
    this.scene = new Scene(assets, this.pole, this.head, 0.3);
    this.rig.node('head').add(this.tear);
    this.root.add(this.scene.mail.root);
  }

  tell(dt: number, told: FolkPose): void {
    const { scene } = this;
    this.grasp = this.takes ? Math.min(1, this.grasp + dt * 6) : 0;
    this.takes = false;
    this.update(dt, scene.begin(told));
    scene.mail.show(dt, scene.letter, scene.out);
  }

  /** The letter is what he carries instead of the net. */
  protected override placePole(at: THREE.Vector3, turn: THREE.Quaternion): void {
    this.scene.place(at, turn);
  }

  protected override wish(_pose: FoePose, w: BodyWish, t: number): void {
    const { mood, t: s } = this.scene.told;
    this.glance.set(0, 0);
    this.tremble = 0;
    this.drop = -1;
    this.hatWish.off = false;
    this.scene.lay(0.16, 2.5, 0.5, 0.4, 0, -0.1);
    this.hands.forEach((hand, i) => this.behind(hand, i ? -1 : 1));
    this.feet[0].yaw = 0.16;
    this.feet[1].yaw = -0.16;
    this.rate = 8;
    this.handRate = 9;
    w.tash = 0.1;
    switch (mood) {
      case 'greet':
        this.surprised(w, s, t);
        break;
      case 'curious':
        this.spies(w, s, t);
        break;
      case 'happy':
        this.isTouched(w, s, t);
        break;
      case 'sorry':
        this.comforts(w, s, t);
        break;
      default:
        this.pretends(w, s, t);
    }
    // It does not fly back on his head by itself.
    if (this.off && !this.hatWish.off) this.takesHat();
  }

  /** The right hand at the brim. The hat turns in it on the way, so that the feather does not get into the letter. */
  private takesHat(): void {
    const [, right] = this.hands;
    const turned = -BEFORE.turn.y * aside(this.off);
    right.on = 'hat';
    right.at.set(-0.43, 3.7, 0).applyAxisAngle(UP, turned);
    right.bend.set(-1, -0.5, 0.1);
    right.fingers.set(1, 0.1, 0.1).applyAxisAngle(UP, turned);
    right.palm.set(0, -1, 0);
    right.set = 1;
    right.fist = 0.35;
    right.rate = 18 + 220 * this.grasp ** 2;
    this.takes = true;
  }

  /** Hands behind his back, like an inspector. */
  private behind(hand: HandWish, side: number): void {
    hand.on = 'chest';
    hand.at.set(side * 0.09, 1.98 + 0.03 * side, -0.27);
    hand.bend.set(side, 0, -0.45);
    hand.fingers.set(-side, -0.25, -0.1);
    hand.palm.set(0, 0.1, -side);
    hand.set = 1;
    hand.fist = 0.5;
  }

  /** Letters? He does not care for letters. Not at all. And nobody writes to him anyway. */
  private pretends(w: BodyWish, s: number, t: number): void {
    const round = t % 12;
    const peeps = during(round, 3.4, 5.4, 0.3);
    const whistles = during(round, 5.5, 7.4, 0.2);
    const alone = during(round, 7.6, 11.6, 0.9);
    const sigh = during(round, 9.6, 11, 0.6);
    const proud = 1 - alone;
    const rock = Math.sin(t * 2.2) * proud * (1 - peeps);
    w.lean = -0.07 * proud + 0.05 * rock + 0.06 * alone;
    w.curl = -0.12 * proud + 0.22 * alone - 0.14 * sigh;
    w.fore = 0.05 * rock;
    w.bounce += 0.05 * Math.max(0, rock) + 0.025 * sigh;
    w.neckX = -0.05 * proud + 0.26 * alone - 0.1 * sigh;
    w.headX = -0.2 * proud + 0.36 * alone - 0.12 * sigh;
    w.headY = (0.5 + 0.15 * Math.sin(t * 0.5)) * proud - 0.12 * peeps + 0.12 * whistles;
    w.headZ = 0.05 * Math.sin(t * 0.9) + 0.1 * alone;
    w.browL = lerp(0.6, 0.2, alone) + 0.5 * whistles;
    w.browR = lerp(0.6, 0.2, alone) + 0.7 * peeps;
    w.angry = -1 * alone;
    w.lids = 0.4 * proud - 0.26 * peeps + 0.34 * alone;
    w.low = 0.1;
    w.grin = -0.2 * proud - 0.75 * alone;
    w.open = 0.32 * whistles * (0.65 + 0.35 * Math.sin(t * 6.1)) + 0.14 * sigh;
    w.wide = -1.5 * whistles;
    w.tash = 0.3 * proud - 0.45 * alone + 0.25 * sigh;
    this.glance.set(0.3 * proud, -0.06 * proud + 0.3 * alone);
    // From the corner of his eye.
    if (peeps > 0.4) this.scene.regardHer(w, 0);
    // The tip of one boot draws something on the ground.
    const [, right] = this.feet;
    right.move.set(-0.08 + 0.1 * Math.sin(t * 1.7) * alone, 0, (0.24 + 0.05 * Math.cos(t * 1.7)) * alone).multiplyScalar(alone);
    right.heel = 0.55 * alone + 0.3 * Math.max(0, rock);
    right.yaw = -0.16 - 0.2 * Math.sin(t * 1.7) * alone;
    this.feet[0].heel = 0.3 * Math.max(0, rock);
    w.side = 0.07 * alone;
    if (s < 1) this.rate = 5;
  }

  /** A letter? Here? There must be somebody behind him. Me? */
  private surprised(w: BodyWish, s: number, t: number): void {
    const [left, right] = this.hands;
    const start = during(s, -0.1, 0.62, 0.2);
    const behind = during(s, 0.55, 1.2, 0.18);
    const me = smoothstep(s, 1.12, 1.35) * (1 - smoothstep(s, 2.5, 2.8));
    this.rate = 13;
    this.handRate = 13;
    this.hop = 0.09 * Math.sin(Math.PI * clamp(s / 0.26, 0, 1));
    if (behind < 0.5) this.scene.regardHer(w);
    w.lean = -0.14 * start + 0.06 * me;
    w.neckX += 0.12 * me - 0.1 * start;
    w.headY += 1.15 * behind;
    w.twist = 0.5 * behind;
    w.headZ = 0.17 * me;
    w.headX += 0.08 * behind;
    w.browL = 1.45 - 0.3 * behind;
    w.browR = 1.3 - 0.6 * behind;
    w.angry = -0.35 - 0.45 * me;
    w.lids = -0.14 + 0.1 * behind;
    w.open = 0.5 * start + 0.26 * me * (0.6 + 0.4 * Math.sin(t * 9));
    w.wide = -0.7 * start - 0.2;
    w.grin = 0.3 * me;
    w.tash = 0.95 * start + 0.35 * me;
    w.hatUp = 0.05 * start;
    this.glance.set(0.4 * behind, 0);
    if (start > 0.4) {
      for (const [i, hand] of [left, right].entries()) {
        const side = i ? -1 : 1;
        hand.at.set(side * 0.62, 2.2, 0.16);
        hand.bend.set(side * 0.6, -0.6, -1);
        hand.fingers.set(side * 0.7, 0.45, 0.5);
        hand.palm.set(0, -0.3, 1);
        hand.fist = 0;
      }
      return;
    }
    if (me < 0.4 && s < 2.4) return;
    if (s > 2.55) {
      this.tidies(w, t);
      return;
    }
    // The hand on his chest: "Me?"
    right.at.set(-0.13, 2.36, 0.33);
    right.bend.set(-1, -0.5, 0.1);
    right.fingers.set(0.75, 0.75, -0.1);
    right.palm.set(0.1, 0, -1);
    right.fist = 0.12;
  }

  /** Whoever is written to has to look his best: he puts his tie straight. */
  private tidies(w: BodyWish, t: number): void {
    for (const [i, hand] of this.hands.entries()) {
      const side = i ? -1 : 1;
      hand.at.set(side * 0.12 + 0.012 * Math.sin(t * 13), 2.5, 0.31);
      hand.bend.set(side, -0.75, 0);
      hand.fingers.set(-side * 0.55, 0.85, 0);
      hand.palm.set(-side * 0.5, 0, -1);
      hand.fist = 0.6;
    }
    w.neckX -= 0.1;
    w.headX -= 0.12;
    w.headY += 0.05 * Math.sin(t * 6.5);
    w.headZ = 0.06 * Math.sin(t * 6.5);
    w.grin = 0.5;
    w.tash = 0.4;
  }

  /** What is she doing there? He would never ask. His neck gets longer and longer. */
  private spies(w: BodyWish, s: number, t: number): void {
    const [left] = this.hands;
    const round = s % 9;
    const thinks = during(round, 4.6, 7.8, 0.4);
    const tall = during(round, 1.8, 4, 0.4);
    const reach = smoothstep(s, 0, 0.6);
    w.lean = 0.24 * reach - 0.12 * tall - 0.1 * thinks;
    w.curl = 0.08 * reach;
    this.scene.regardHer(w);
    w.neckX += 0.3 * reach - 0.3 * tall;
    w.headX -= 0.34 * reach - 0.26 * tall;
    w.headZ = 0.17 * Math.sin(t * 0.95);
    w.bounce += 0.09 * tall;
    for (const foot of this.feet) foot.heel = 0.45 * tall;
    w.browL = 1.05 - 0.4 * thinks;
    w.browR = 0.7 + 0.3 * tall;
    w.angry = -0.25;
    w.lids = -0.03 + 0.14 * thinks;
    w.low = 0.14;
    w.grin = 0.35;
    w.tash = 0.3 + 0.12 * Math.sin(t * 2.3);
    if (thinks < 0.3) return;
    const a = t * 6;
    left.on = 'head';
    left.at.set(0.47 + 0.018 * Math.cos(a), 3.17 + 0.018 * Math.sin(a), 0.24);
    left.bend.set(1, -0.9, 0);
    left.fingers.set(-0.45, 0.9, -0.1);
    left.palm.set(-0.5, -0.2, -0.8);
    left.fist = 0.5;
    w.curlL = 0.4 + 0.2 * Math.sin(a);
  }

  /** It does not matter. He of all people knows what it is like to miss. */
  private comforts(w: BodyWish, s: number, t: number): void {
    const [left] = this.hands;
    const shakes = during(s, 0.1, 1.05, 0.2);
    const go = smoothstep(s, 0.95, 1.2);
    this.rate = 10;
    this.handRate = 12;
    this.scene.regardHer(w);
    w.lean = 0.12;
    w.headZ = 0.2 - 0.08 * go;
    w.headY += 0.16 * Math.sin(s * 9) * shakes;
    w.headX += 0.12 * go * Math.max(0, Math.sin((s - 0.95) * 7.5));
    w.browL = w.browR = 0.75;
    w.angry = -1.05;
    w.lids = 0.14;
    w.low = 0.34;
    w.grin = 0.75;
    w.tash = 0.12;
    // An open hand, and then with it: once more!
    const wave = go * Math.sin((s - 0.95) * 7.5);
    left.at.set(0.46 - 0.05 * wave, 2.22 + 0.06 * wave, 0.5 + 0.05 * wave);
    left.bend.set(0.9, -0.8, -0.3);
    left.fingers.set(0.25 - 0.4 * wave, 0.2 + 0.35 * Math.max(0, wave), 1);
    left.palm.set(-0.25, 1, 0.1);
    left.fist = 0.1 + 0.25 * Math.max(0, wave);
    w.open = 0.12 * go * (0.6 + 0.4 * Math.sin(t * 9));
  }

  /** Hats off: somebody has written to him. */
  private isTouched(w: BodyWish, s: number, t: number): void {
    const [left, right] = this.hands;
    const { hatWish, scene } = this;
    scene.letter = s > 0.12;
    const start = during(s, -0.1, 0.6, 0.2);
    const bow = during(s, 0.5, 1.15, 0.25);
    const reads = smoothstep(s, 2.3, 2.7);
    const touched = smoothstep(s, 3.6, 5.2);
    const wipes = during(s, 6, 7.5, 0.3);
    const heart = smoothstep(s, 7.7, 8.3);
    // Later he reads it again and again, and nods to her.
    const round = Math.max(0, s - 9) % 14;
    const again = s > 9 ? during(round, 5, 9.4, 0.5) : 0;
    const nod = s > 9 ? during(round, 1.6, 3.4, 0.6) : 0;
    scene.out = smoothstep(s, 2.3, 2.75);
    this.rate = s < 0.7 ? 14 : 7;

    // The hat: a hand to its brim, off with it, and under his arm when both hands are needed.
    hatWish.off = s > 0.24;
    Object.assign(hatWish, s > 2.15 ? UNDER : BEFORE);
    this.takesHat();
    this.handRate = s < 1 ? 14 : 9;

    const pages = reads * (1 - heart) + again;
    const wide = 0.36;
    if (pages > 0.5) scene.lay(0, 2.5, 0.58, 0.55, 0, 0.02 * Math.sin(t * 1.3));
    else if (s > 7.7) scene.lay(0.04, 2.38, 0.29, -0.1, 0.05, 0.12);
    else scene.lay(0.24, 2.52, 0.56, 0.42, -0.25, -0.1);
    if (wipes > 0.3) scene.lay(-0.1, 2.36, 0.52, 0.35, 0.1, 0.12);
    take(left, 1, this.pole, wide, -0.13);
    if (s > 2.3) take(right, -1, this.pole, wide, -0.13);
    if (s > 7.7 && !again) {
      take(left, 1, this.pole, 0.2, -0.02, 0.2);
      take(right, -1, this.pole, 0.24, -0.1, 0.35);
    }

    w.lean = 0.2 * bow - 0.08 * start + 0.05 * reads;
    w.curl = 0.12 * bow + 0.05 * touched * (1 - heart);
    w.browL = lerp(1.4, 0.9, reads);
    w.browR = lerp(1.25, 0.85, reads);
    w.angry = -0.75 - 0.4 * touched;
    w.lids = -0.1 + 0.12 * reads;
    w.open = 0.42 * start + 0.1 * during(s, 2.6, 6, 0.5);
    w.wide = -0.6 * start - 0.2 * (1 - heart);
    w.grin = 0.5 * smoothstep(s, 0.8, 1.2) - 0.7 * touched * (1 - smoothstep(s, 6.8, 7.8)) + 0.9 * smoothstep(s, 6.8, 7.8);
    w.tash = 0.7 * start + 0.25 - 0.5 * touched * (1 - heart) + 0.15 * heart;
    this.tremble = touched * (1 - smoothstep(s, 7.2, 8));
    if (s > 4.6 && s < 6.5) this.drop = (s - 4.6) / 1.9;

    const looks = during(s, 1.25, 2.15, 0.2) + (s > 7.2 && !again ? 1 : 0);
    if (wipes > 0.4) this.wipes(w, left, s, t);
    else if (looks > 0.5) scene.regardHer(w);
    else scene.read(w, s, 0.85);
    // A breath that is more of a sob.
    const sob = during(s, 5.1, 5.9, 0.2);
    w.bounce += 0.035 * sob;
    w.headX -= 0.3 * sob;
    w.neckX -= 0.12 * sob;
    if (sob > 0.4) {
      scene.pose.gaze = undefined;
      this.glance.set(0.1, -0.22);
      w.lids = 0.3;
    }
    if (heart < 0.5) return;
    // So that is what it is like.
    const sway = Math.sin(t * 1.5);
    w.tilt = 0.045 * sway * (1 - again);
    w.headZ = 0.15 + 0.05 * sway;
    w.headX += 0.28 * nod;
    w.lids = 0.02 + nod;
    w.low = 0.6;
    w.browL = w.browR = 0.85;
    // Nobody has ever seen his teeth before.
    w.open = 0.2;
    w.wide = 0.5;
    w.grin = 1.1;
    w.lean = 0.03 + 0.07 * nod;
  }

  /** Something has got into his eye. */
  private wipes(w: BodyWish, hand: HandWish, s: number, t: number): void {
    hand.on = 'head';
    hand.at.set(0.235 + 0.012 * Math.sin(t * 8), 3.45 + 0.02 * Math.sin(t * 8), 0.235);
    hand.bend.set(1, -0.7, 0.1);
    hand.fingers.set(-0.75, 0.6, -0.1);
    hand.palm.set(-0.2, -0.3, -1);
    hand.set = 1;
    hand.fist = 0.75;
    w.headZ = -0.14;
    w.headX = 0.2;
    w.lids = s < 7 ? 1 : 0.45;
    w.low = 0.4;
    this.scene.pose.gaze = undefined;
  }

  protected override loose(dt: number, pose: FoePose, t: number): void {
    super.loose(dt, pose, t);
    const { rig, tremble, tear, drop } = this;
    rig.size('net', 0);
    this.placeHat(dt);
    if (tremble > 0.01) {
      for (const [n, side] of [['l', 1], ['r', -1]] as const) {
        rig.node(`tash1_${n}`).rotation.z += side * 0.05 * tremble * Math.sin(t * 37 + side);
        rig.node(`tash2_${n}`).rotation.z += side * 0.13 * tremble * Math.sin(t * 37 + side * 0.6 - 0.7);
      }
      rig.node('jaw').rotation.x += 0.03 * tremble * Math.sin(t * 31);
    }
    tear.visible = drop > 0;
    if (!tear.visible) return;
    // It grows at the lid, waits, and runs down into the moustache.
    const run = smoothstep(drop, 0.45, 1) ** 1.6;
    tear.scale.setScalar(smoothstep(drop, 0, 0.35) * (1 - smoothstep(drop, 0.92, 1)));
    P.lerpVectors(TEAR[0], TEAR[1], run).z += 0.018 * Math.sin(Math.PI * run);
    tear.position.copy(P);
    tear.scale.y *= 1 + 0.7 * Math.sin(Math.PI * run);
  }

  /** From his head in a wide curve to where his hand holds it. */
  private placeHat(dt: number): void {
    const { rig, hatWish, hatAt, hatTurn } = this;
    const before = this.off;
    if (this.grasp === 1 || (hatWish.off && before > 0)) this.off = clamp(before + dt * (hatWish.off ? 1.9 : -1.7), 0, 1);
    if (!this.off) return;
    this.moved('chest', M);
    P.copy(hatWish.at).applyMatrix4(M);
    R.setFromRotationMatrix(M).multiply(Q.setFromEuler(hatWish.turn));
    const k = before ? 1 - Math.exp(-dt * 8) : 1;
    hatAt.lerp(P, k);
    hatTurn.slerp(R, k);
    rig.frame('hat', M).decompose(P, Q, S);
    const way = aside(this.off);
    const wide = Math.sin(Math.PI * way);
    P.lerp(hatAt, way).add(S.set(-0.4 * wide, 0.3 * Math.sin(Math.PI * this.off ** 0.7), 0.16 * wide));
    put(rig, 'hat', P);
    stand(rig, 'hat', Q.slerp(hatTurn, way));
  }
}
/** A hat goes straight up first, then to the side. */
const aside = (off: number): number => smoothstep(off, 0.2, 1);
const DROP = new THREE.SphereGeometry(0.021, 10, 8);
DROP.setAttribute('color', new THREE.Float32BufferAttribute(new Array(DROP.getAttribute('position').count * 3).fill(0.75), 3));
DROP.userData.shared = true;
/** The way of a tear, from the middle of the head. */
const TEAR = [v3(0.082, 0.315, 0.232), v3(0.118, 0.13, 0.225)] as const;

// ---------------------------------------------------------------------------------------------------- Pytlík

class PytlikAtHome extends Pytlik {
  private readonly scene: Scene;

  constructor(assets: Assets, shells?: number) {
    super(assets, shells);
    this.scene = new Scene(assets, this.pole, this.head, 0.08);
    this.root.add(this.scene.mail.root);
  }

  tell(dt: number, told: FolkPose): void {
    const { scene } = this;
    this.update(dt, scene.begin(told));
    scene.mail.show(dt, scene.letter, scene.out);
  }

  protected override placePole(at: THREE.Vector3, turn: THREE.Quaternion): void {
    this.scene.place(at, turn);
  }

  protected override wish(_pose: FoePose, w: BodyWish, t: number): void {
    const { mood, t: s } = this.scene.told;
    this.glance.set(0, 0);
    // Lantern and sack stand beside him.
    this.lamp = 'ground';
    this.hold([-1.2, 1.16, 0.1], 0.06, 0.05, 9);
    this.held.flat = 0.94;
    this.scene.lay(0, 2.0, 0.92, 0.4, 0, 0);
    this.folded(t);
    this.feet[0].yaw = -0.1;
    this.feet[1].yaw = 0.1;
    this.rate = 8;
    this.handRate = 10;
    w.angry = -0.6;
    switch (mood) {
      case 'greet':
        this.waves(w, s, t);
        break;
      case 'curious':
        this.hopes(w, s, t);
        break;
      case 'happy':
        this.dares(w, s, t);
        break;
      case 'sorry':
        this.comforts(w, s, t);
        break;
      default:
        this.shy(w, t);
    }
  }

  /** Both hands before his belly, and the fingers do not know where to go. */
  private folded(t: number): void {
    this.hands.forEach((hand, i) => {
      const side = i ? -1 : 1;
      hand.on = 'chest';
      hand.at.set(side * 0.2, 1.62 + side * 0.03 + 0.012 * Math.sin(t * 7 + i * 3), 0.84);
      hand.bend.set(side, -0.5, -0.2);
      hand.fingers.set(-side, 0.35 + 0.15 * Math.sin(t * 7 + i * 3), 0.25);
      hand.palm.set(-side * 0.2, 0, -1);
      hand.set = 1;
      hand.fist = 0.5;
    });
  }

  /** He would like to ask whether there is something for him, too. If only he dared. */
  private shy(w: BodyWish, t: number): void {
    const round = t % 9;
    const looks = during(round, 3, 5.2, 0.4);
    const sway = Math.sin(t * 1.25);
    w.side = 0.07 * sway;
    w.tilt = -0.05 * sway;
    w.headX = 0.3 * (1 - looks);
    w.headY = 0.25 * Math.sin(t * 0.7) * (1 - looks);
    w.headZ = 0.12 + 0.05 * sway;
    w.browL = w.browR = 0.5 + 0.4 * looks;
    w.angry = -0.95;
    w.grin = 0.25 + 0.5 * looks;
    w.lids = 0.22 * (1 - looks);
    w.low = 0.15;
    w.curl = 0.06 * (1 - looks);
    this.glance.set(0.2 * Math.sin(t * 0.7), 0.28);
    if (looks > 0.4) this.scene.regardHer(w, 0.8);
    // The toes turn towards each other.
    this.feet[0].yaw = -0.26;
    this.feet[1].yaw = 0.26;
    this.feet[0].heel = 0.24 * Math.max(0, -sway);
    this.feet[1].heel = 0.24 * Math.max(0, sway);
  }

  /** Oh! And then a very small wave. */
  private waves(w: BodyWish, s: number, t: number): void {
    const [left, right] = this.hands;
    const start = during(s, -0.1, 0.6, 0.2);
    const hello = smoothstep(s, 0.55, 0.8) * (1 - smoothstep(s, 2.6, 2.9));
    this.rate = 13;
    this.handRate = 14;
    this.hop = 0.16 * Math.sin(Math.PI * clamp(s / 0.28, 0, 1));
    this.scene.regardHer(w);
    w.lean = -0.1 * start + 0.05 * hello;
    w.browL = 1.3;
    w.browR = 1.1;
    w.lids = -0.12 + 0.18 * hello;
    w.low = 0.35 * hello;
    w.open = 0.55 * start + 0.3 * hello * (0.7 + 0.3 * Math.sin(t * 9));
    w.wide = -0.6 * start + 0.4 * hello;
    w.grin = 1.1 * hello;
    w.headZ = 0.16 * hello;
    // One hand before his mouth, the other one waves near his cheek.
    right.on = 'chest';
    right.at.set(-0.22, 1.98, 0.86);
    right.fingers.set(0.55, 0.85, 0);
    right.palm.set(0.2, 0, -1);
    right.fist = 0.3;
    if (hello < 0.3) {
      left.at.set(0.26, 1.98, 0.86);
      left.fingers.set(-0.55, 0.85, 0);
      left.fist = 0.3;
      return;
    }
    const wag = Math.sin(s * 15);
    left.at.set(0.86, 2.12, 0.62);
    left.bend.set(1, -0.9, -0.2);
    left.fingers.set(0.12 + 0.42 * wag, 1, 0.1);
    left.palm.set(0, 0, 1);
    left.fist = 0.06;
  }

  /** He keeps his thumbs pressed for her: that is how one wishes luck here. */
  private hopes(w: BodyWish, s: number, t: number): void {
    const round = s % 7;
    const peeps = during(round, 4.4, 6.4, 0.3);
    const shake = Math.sin(t * 9) * smoothstep(Math.sin(t * 1.4), 0, 0.4);
    this.handRate = 14;
    this.scene.regardHer(w);
    w.lean = 0.14 - 0.08 * peeps;
    w.bounce += 0.02 * shake;
    w.headZ = 0.13 * Math.sin(t * 1.1);
    w.browL = 1.15;
    w.browR = 1.0;
    w.angry = -0.7;
    w.lids = -0.08;
    w.low = 0.18;
    w.grin = 0.5;
    w.open = 0.1 * Math.max(0, Math.sin(t * 1.4));
    this.hands.forEach((hand, i) => {
      const side = i ? -1 : 1;
      hand.at.set(side * 0.27, 1.98 + 0.05 * shake, 0.82);
      hand.bend.set(side, -0.9, -0.1);
      hand.fingers.set(-side * 0.6, 0.8, 0.1);
      hand.palm.set(-side * 0.25, 0, -1);
      hand.fist = 1;
    });
    // On tiptoe, to see better.
    for (const foot of this.feet) foot.heel = 0.4 * peeps;
    w.bounce += 0.07 * peeps;
  }

  /** Never mind! It happens to him every day. */
  private comforts(w: BodyWish, s: number, t: number): void {
    const [left, right] = this.hands;
    const pats = during(s, 0.05, 1.15, 0.2);
    this.rate = 10;
    this.handRate = 13;
    this.scene.regardHer(w);
    w.headZ = -0.2;
    w.headY += 0.14 * Math.sin(s * 9) * pats;
    w.browL = w.browR = 0.8;
    w.angry = -1.15;
    w.grin = 0.9;
    w.low = 0.35;
    w.lids = 0.12;
    w.lean = 0.08;
    w.open = 0.2 * pats * (0.6 + 0.4 * Math.sin(t * 9));
    if (s > 1.1) {
      // Once more, and he keeps his thumbs pressed.
      this.hopes(w, s, t);
      return;
    }
    for (const [i, hand] of [left, right].entries()) {
      const side = i ? -1 : 1;
      hand.at.set(side * 0.62, 1.86 + 0.07 * Math.sin(s * 11), 0.86);
      hand.bend.set(side, -0.6, -0.3);
      hand.fingers.set(side * 0.2, 0.15, 1);
      hand.palm.set(0, -1, 0.1);
      hand.fist = 0.05;
    }
  }

  /** Three hops, a hug, and when he has read it he knows what he is going to do. */
  private dares(w: BodyWish, s: number, t: number): void {
    const [left, right] = this.hands;
    const { scene } = this;
    scene.letter = s > 0.08;
    const hops = 3;
    const long = 0.46;
    const start = 0.3;
    const end = start + hops * long;
    const air = smoothstep(s, 0.18, 0.4) * (1 - smoothstep(s, end - 0.12, end + 0.2));
    const hugs = smoothstep(s, end, end + 0.35);
    const reads = during(s, 4.2, 9.2, 0.4);
    const brave = during(s, 9.4, 11.8, 0.35);
    const round = Math.max(0, s - 12) % 13;
    const click = s > 12 ? during(round, 4, 7.6, 0.35) : 0;
    this.rate = air > 0.3 ? 14 : 8;
    this.handRate = air > 0.3 ? 17 : 10;
    // Down before each jump, up in a curve.
    const leg = ((s - start) % long) / long;
    const jumps = s > start && s < end;
    if (jumps) {
      this.hop = 0.44 * Math.max(0, 4 * leg * (1 - leg)) * (s > end - long ? 1.2 : 1);
      w.down = 0.16 * (1 - smoothstep(leg, 0, 0.18) * (1 - smoothstep(leg, 0.82, 1)));
      this.feet.forEach((foot, i) => {
        foot.heel = 0.7 * Math.sin(Math.PI * leg);
        foot.move.z = -0.16 * Math.sin(Math.PI * leg);
        foot.move.x = (i ? -1 : 1) * 0.1 * Math.sin(Math.PI * leg);
      });
    }
    w.browL = w.browR = 1.1 - 0.3 * hugs;
    w.angry = -0.7 + 0.5 * brave;
    w.grin = 1.3;
    w.open = 0.85 * air;
    w.wide = 0.6;
    w.jaw = 0.4 * air;
    w.lids = -0.1 * air;
    w.tilt = 0.09 * Math.sin((s - start) * (Math.PI / long)) * air;

    if (air > 0.35) {
      // High up with it, and the other arm flies, too.
      const flap = Math.sin(t * 15);
      scene.lay(1.14, 3.22 + 0.03 * flap, 0.42, -0.1, 0.1, -0.24 + 0.12 * flap);
      take(left, 1, this.pole, 0.02, -0.37, 1.6);
      right.on = 'chest';
      right.at.set(-1.2, 2.42 + 0.12 * flap, 0.28);
      right.bend.set(-0.5, -1, -0.3);
      right.fingers.set(-1, 0.6 + 0.4 * flap, 0.1);
      right.palm.set(0, -0.3, 1);
      right.fist = 0;
      w.headX = -0.14;
      w.headZ = -0.1;
      this.scene.regardHer(w, 0.6);
      return;
    }
    if (reads > 0.5) {
      scene.out = 1;
      scene.lay(0, 1.98, 0.98, 0.62, 0, 0.015 * Math.sin(t * 1.3));
      take(left, 1, this.pole, 0.36, -0.13);
      take(right, -1, this.pole, 0.36, -0.13);
      scene.read(w, s, 0.7);
      const glad = smoothstep(s, 7, 8.4);
      w.open = 0.16 + 0.3 * glad * Math.max(0, Math.sin(t * 5));
      w.grin = 0.5 + 0.8 * glad;
      w.lids = 0.02;
      w.low = 0.5 * glad;
      w.browL = w.browR = 0.9;
      return;
    }
    // Pressed to his heart.
    const rock = Math.sin(s * 2.3);
    if (click > 0.3) scene.lay(0.2, 1.93, 0.6, 0.02, 0.12, -0.1);
    else scene.lay(0.05, 2.08, 0.7, -0.2, 0, 0.14 + 0.03 * rock);
    take(left, 1, this.pole, 0.23, -0.06, 0.15);
    take(right, -1, this.pole, 0.24, -0.17, 0.4);
    w.tilt += 0.09 * rock * (1 - brave) * (1 - click);
    w.side = -0.05 * rock * (1 - brave) * (1 - click);
    w.headZ = (0.2 + 0.08 * rock) * (1 - brave) * (1 - click);
    w.headX = 0.12 * (1 - brave);
    w.lids = 0.95 * hugs * (1 - brave) * (1 - click) * (1 - (s > 12 ? during(round, 8, 12.4, 0.4) : 0));
    w.low = 0.6;
    if (s > 9.2) this.scene.regardHer(w, 0.9);
    if (brave > 0.3) {
      // Now he will say it.
      w.curl = -0.12 * brave;
      w.bounce += 0.05 * brave;
      w.headX -= 0.12 * brave;
      w.headX += 0.22 * Math.max(0, Math.sin((s - 9.9) * 8)) * during(s, 9.9, 11.2, 0.2);
      w.grin = 1.1;
      w.low = 0.3;
      right.on = 'chest';
      right.at.set(-0.66, 2.26 + 0.07 * Math.sin((s - 9.9) * 8), 0.66);
      right.bend.set(-0.7, -1, -0.1);
      right.fingers.set(0.1, 1, 0);
      right.palm.set(1, 0, -0.1);
      right.fist = 1;
    }
    if (click > 0.3) this.frames(w, round - 4);
  }

  /** No more nets: he holds up his hands like the frame of a photograph, and she is in it. */
  private frames(w: BodyWish, s: number): void {
    const [left, right] = this.hands;
    const shot = during(s, 1.7, 2.05, 0.08);
    left.on = right.on = 'head';
    left.at.set(0.66, 2.66, 0.72);
    left.bend.set(1, -0.8, 0);
    left.fingers.set(-0.05, 1, 0.05);
    left.palm.set(0, 0, 1);
    left.fist = 0.1;
    right.at.set(-0.66, 3.36, 0.62);
    right.bend.set(-1, -0.4, 0);
    right.fingers.set(1, 0.05, 0.05);
    right.palm.set(0, 0, 1);
    right.fist = 0.1;
    w.wink = 0.95;
    w.lids = 0.05;
    w.low = 0.3;
    w.headZ = 0.12;
    w.grin = 1.3;
    w.bounce -= 0.04 * shot;
    w.headX += 0.12 * shot;
  }
}

// ------------------------------------------------------------------------------------------------------ Buřt

class BurtAtHome extends Burt {
  private readonly mail: Mail;
  private told = WAITING;
  private readonly pose: FoePose = { ...LOOKING };
  private letter = false;
  private round = 0;

  constructor(assets: Assets, shells?: number) {
    super(assets, shells);
    this.mail = new Mail(assets);
    // Between his teeth, a little askew.
    const at = this.rig.rest('cone');
    this.mail.root.position.set(at.x + 0.02, at.y - 0.17, at.z + 0.02);
    this.mail.root.rotation.set(-0.2, 0.1, 0.1);
    this.rig.node('head').add(this.mail.root);
  }

  tell(dt: number, told: FolkPose): void {
    this.told = told;
    this.pose.t = told.t;
    this.pose.gaze = told.mood === 'sleep' ? undefined : told.gaze;
    this.pose.mode = told.mood === 'sleep' ? 'sleep' : 'look';
    this.root.rotation.y = this.round;
    this.root.updateWorldMatrix(true, false);
    this.update(dt, this.pose);
    this.mail.show(dt, this.letter);
  }

  protected override wish(pose: FoePose, w: BurtWish, t: number): void {
    const { mood, t: s } = this.told;
    const beat = (speed: number, lag = 0): number => Math.sin(t * speed + lag);
    this.letter = false;
    this.round = 0;
    if (mood === 'sleep') {
      super.wish(pose, w, t);
      return;
    }
    w.sit = 1;
    w.wag = 0.7;
    w.smile = 0.5;
    w.neckX = -0.2;
    w.headX = -0.1;
    if (mood === 'happy') {
      this.rejoices(w, s, t);
      return;
    }
    // His head goes from one side to the other, the ears follow.
    const tilt = Math.sin(s * 2.4) > 0 ? 1 : -1;
    if (mood === 'greet') {
      const start = during(s, -0.1, 0.5, 0.15);
      w.ears = 0.9;
      w.brows = 1.1;
      w.worry = 0.5;
      w.lids = -0.12;
      w.jaw = 0.12 + 0.2 * smoothstep(s, 0.5, 0.9);
      w.tongue = 0.5 * smoothstep(s, 0.6, 1);
      w.smile = 0.2 + 0.8 * smoothstep(s, 0.5, 1);
      w.headZ = s < 0.45 ? 0 : s < 1.15 ? 0.36 : -0.36;
      w.neckX = -0.3 - 0.1 * start;
      w.wag = 0.4 + 1.1 * smoothstep(s, 0.5, 1);
      this.hop = 0.05 * Math.sin(Math.PI * clamp(s / 0.24, 0, 1));
      return;
    }
    if (mood === 'curious') {
      w.headZ = 0.32 * tilt;
      w.ears = 0.6;
      w.brows = 0.9 + 0.3 * beat(1.3);
      w.worry = 0.3;
      w.lids = -0.08;
      w.wag = 0.9;
      w.jaw = 0.16 + 0.04 * beat(8);
      w.tongue = 0.5;
      w.smile = 0.7;
      return;
    }
    if (mood === 'sorry') {
      // A paw for her. It does not matter.
      const paw = smoothstep(s, 0.1, 0.35);
      w.headZ = 0.3;
      w.neckX = -0.12;
      w.brows = 0.9;
      w.worry = 1.1;
      w.ears = 0.05;
      w.smile = 0.9;
      w.jaw = 0.12;
      w.tongue = 0.3;
      w.wag = 0.9;
      w.give = paw * (0.9 + 0.14 * Math.sin(s * 9));
      w.lids = 0.1;
      return;
    }
    // Everybody gets letters. Dogs do not. He sighs, and looks after whoever comes.
    const sad = during(t % 9, 3.5, 7.6, 0.9);
    w.neckX = lerp(-0.2, 0.32, sad);
    w.headX = lerp(-0.06, 0.1, sad);
    w.headY = 0.3 * beat(0.6) * (1 - sad);
    w.headZ = 0.14 * beat(0.45) + 0.1 * sad;
    w.ears = 0.1 - 0.2 * sad;
    w.brows = 0.6 + 0.2 * sad;
    w.worry = 0.6 + 0.5 * sad;
    w.lids = 0.05 + 0.3 * sad;
    w.smile = 0.3 - 0.8 * sad;
    w.wag = 0.22;
    w.arch = 0.03 * beat(1.4);
    if (sad > 0.4) pose.gaze = undefined;
  }

  /** The first letter of his life. The whole dog wags. */
  private rejoices(w: BurtWish, s: number, t: number): void {
    this.letter = s > 0.05;
    // Jumps, two rounds after his own tail, more jumps; later he shows it around, and begins again.
    const loop = s < 7 ? s : 3.4 + ((s - 7) % 9);
    const spins = s < 7 ? smoothstep(loop, 0.95, 2.35) * 2 : smoothstep(loop, 8.6, 9.6);
    const calm = smoothstep(loop, 3.2, 3.8) * (1 - smoothstep(loop, 8.2, 8.5));
    const up = during(loop, 0.05, 1.0, 0.12) + during(loop, 2.4, 3.3, 0.12);
    this.round = spins * TAU;
    const beat = Math.abs(Math.sin(loop * 7.4));
    this.hop = 0.3 * beat * up;
    const whole = Math.sin(t * 13);
    w.sit = calm;
    w.sway = 0.26 * whole * (1 - 0.6 * calm);
    w.whirl = 1;
    w.wag = 1.4;
    w.tail = 0.7;
    w.bow = -0.22 * up * Math.cos(loop * 14.8);
    w.neckX = -0.36 + 0.26 * calm;
    w.headX = -0.1 - 0.12 * up + 0.12 * calm;
    w.headZ = 0.16 * Math.sin(t * 3.1) * calm - 0.1 * whole * (1 - calm);
    w.headY = 0.24 * Math.sin(t * 1.6) * calm;
    w.ears = 0.3 + 0.5 * up;
    w.brows = 1.1;
    w.worry = 0.4 * calm;
    w.lids = 0.12 + 0.2 * calm;
    w.low = 0.5;
    w.smile = 1.1;
    w.jaw = 0.2;
    if (spins > 0.02 && spins < 1.98 && spins !== 1) this.pose.gaze = undefined;
  }
}

/** How a body that listens to moods becomes a guest. */
const guest = (body: { root: THREE.Object3D; tell(dt: number, told: FolkPose): void; dispose(): void }): Guest => ({
  root: body.root,
  update: (dt, told) => body.tell(dt, told),
  dispose: () => body.dispose(),
});

/** The three hunters come to the people who get letters. */
export function lendHunters(): void {
  Folk.lend('nimrod', (assets) => guest(new NimrodAtHome(assets)), { tall: 4, group: 'hunters' });
  Folk.lend('pytlik', (assets, shells) => guest(new PytlikAtHome(assets, shells)), { tall: 3.4, group: 'hunters' });
  Folk.lend('burt', (assets, shells) => guest(new BurtAtHome(assets, shells)), { tall: 1.3, group: 'hunters' });
}
