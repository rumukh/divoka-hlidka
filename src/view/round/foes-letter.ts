import * as THREE from 'three';

import type { Assets } from '../assets';
import { materialName } from '../surface';
import { clamp, damp, type FoePose, lerp, smoothstep, towards, v3 } from './foes-kit';
import { foeMaterial } from './foes-looks';
import type { BodyWish, HandWish, PoleWish } from './foes-men';
import type { FolkMood, FolkPose } from './folk';

/** What the hunters need when they get a letter: the letter, hands that hold it, eyes that read it. What they feel is in folk-hunters.ts. */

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
export class Mail {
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
const S = v3();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();

/** Turns something from the space of the letter into that of the body. */
const withLetter = (pole: PoleWish): THREE.Quaternion => Q.setFromEuler(E.set(pole.tilt, pole.roll, pole.lean, 'XZY'));

/** A hand takes the letter at a place: `x` to its own side and `y` up from the middle. The fingers lie on its front, the thumb behind it. */
export function take(hand: HandWish, side: number, pole: PoleWish, x: number, y: number, up = 0.55): void {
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

/** `given`: the letter has been handed over. Whoever leaves it out lets them guess. */
export type Told = FolkPose & { given?: boolean };

/** After a right answer they are glad for less than this. If it lasts longer, or begins anew so soon, it must be the letter. */
const GLAD = 2.15;
const SOON = 0.97;

/** What the mood means for them. */
export class Acts {
  mood: FolkMood = 'wait';
  /** Seconds in this act. */
  s = 0;
  /** This is not only joy about an answer: he has his letter. */
  given = false;
  private t = 0;
  private since = 0;

  next({ mood, t, given }: Told): void {
    const again = mood === this.mood;
    const anew = again && t < this.t;
    if (!again) {
      this.given = false;
      this.since = 0;
    } else if (mood === 'happy' && !this.given && (given ?? (anew ? this.t < SOON : t > GLAD))) {
      this.given = true;
      this.since = t;
    } else if (anew) this.since = this.given || mood === 'greet' ? t - this.s : 0;
    this.mood = mood;
    this.t = t;
    this.s = t - this.since;
  }
}

export const LOOKING: FoePose = { mode: 'look', t: 0, speed: 0, look: 0 };
const AHEAD = v3(0, 1.4, 7);

/** A scene with a letter, for a man: where he holds it and where he looks. */
export class Scene {
  readonly acts = new Acts();
  readonly pose: FoePose = { ...LOOKING };
  readonly mail: Mail;
  /** Whether he has the letter, and how far it is out of its envelope. */
  letter = false;
  out = 0;
  private readonly eyes = v3();
  private her = AHEAD;

  /** `neck`: how much of a nod is done by the neck. */
  constructor(
    assets: Assets,
    private readonly pole: PoleWish,
    private readonly head: THREE.Vector3,
    private readonly neck: number,
  ) {
    this.mail = new Mail(assets);
  }

  begin(told: Told): FoePose {
    this.acts.next(told);
    this.her = told.gaze ?? AHEAD;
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
    this.regard(w, this.her, much);
  }

  /** Reads what is written there, or only the address. */
  read(w: BodyWish, s: number, line: number): void {
    const { x, y } = this.out > 0.5 ? reading(s, line) : { x: 0, y: -SHEET };
    this.regard(w, P.copy(this.mail.root.position).add(S.set(x, y + SHEET, 0)));
    w.headY += x * 0.35;
  }
}
