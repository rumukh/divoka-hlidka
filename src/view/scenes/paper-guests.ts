import * as THREE from 'three';

import type { Flight } from '../../game/flight';
import type { FlightEvent } from '../../game/types';
import { type Page, pageOf } from '../../learn';
import { untitled } from '../labels';
import { type Kind, piece, pictured } from './paper-kit';
import type { Land } from './paper-land';
import { sheet, trace } from './paper-print';
import { tree } from './paper-props';
import { bat, circle, crescent, DEER, DEER_LEG, FOX, FOX_LEG, type Line, moved, PEG } from './paper-shapes';
import { DEEP } from './paper-things';

/** Who comes along for a while: the page of the Book of Nights that somebody has hung up like washing, and animals that run beside the way. */

const SERIF = "Georgia, 'Noto Serif', 'Times New Roman', serif";
const { clamp, damp, smoothstep } = THREE.MathUtils;

// ------------------------------------------------------------------------------- the page

/** Size of the page, and how much larger and smaller it is on the line and in flight. */
const [WIDE, TALL] = [11, 10];
const [LARGE, SMALL] = [2.2, 0.56];
const [PX, PY] = [1100, 1000];
/**
 * Where it hangs: so far behind the beginning of its questions, to the right of the way, its middle a little below it.
 * There the camera sees it beside the answers, and not in front of them.
 */
const LINE = { ahead: 84, x: 30, y: -4.4, half: 14.5 } as const;

/** Sets a page as a printer would. Before the task has chosen one, nobody can read it from so far away. `healed`: it has its title back. */
function typeset(pen: CanvasRenderingContext2D, page?: Page, healed = true): void {
  pen.fillStyle = '#fbf0d4';
  pen.fillRect(0, 0, PX, PY);
  pen.strokeStyle = '#b8925c';
  pen.lineWidth = 7;
  pen.strokeRect(34, 34, PX - 68, PY - 68);
  pen.lineWidth = 2.5;
  pen.strokeRect(50, 50, PX - 100, PY - 100);
  pen.fillStyle = '#a8486a';
  for (const [x, line] of [[150, crescent(3)], [PX - 150, bat(8)]] as const) (trace(pen, line, x, 122, 12), pen.fill());
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  const title = page?.title.cs ?? 'Kniha nocí';
  let size = 74;
  do pen.font = `bold ${size}px ${SERIF}`;
  while (pen.measureText(title).width > PX - 420 && (size -= 4) > 30);
  pen.fillStyle = '#3a2440';
  if (healed) pen.fillText(title, PX / 2, 146);
  else untitled(pen, PX / 2, 150, 78);
  pen.fillStyle = '#b8925c';
  pen.fillRect(PX / 2 - 170, 176, 340, 4);
  const [left, top, wide, high] = [92, 214, PX - 184, PY - 320];
  pen.fillStyle = '#33283c';
  pen.textAlign = 'left';
  if (page) {
    // The largest letters with which everything fits.
    let lines: string[] = [];
    for (size = 70; size > 30; size -= 3) {
      pen.font = `${size}px ${SERIF}`;
      lines = [''];
      for (const word of page.text.join(' ').split(' ')) {
        const longer = `${lines.at(-1) as string}${lines.at(-1) ? ' ' : ''}${word}`;
        if (pen.measureText(longer).width > wide) lines.push(word);
        else lines[lines.length - 1] = longer;
      }
      if (lines.length * size * 1.3 <= high) break;
    }
    lines.forEach((line, i) => pen.fillText(line, left, top + size + i * size * 1.3));
  } else for (let i = 0; i < 8; i++) for (let x = 0; x < (i === 7 ? wide * 0.55 : wide - 40); x += 96 + ((i * 37 + x) % 60)) pen.fillRect(left + x, top + 34 + i * 82, 70 + ((i * 53 + x) % 44), 26);
  pen.textAlign = 'center';
  pen.fillStyle = '#8a6a50';
  pen.font = `italic 34px ${SERIF}`;
  pen.fillText('— Kniha nocí —', PX / 2, PY - 72);
}

/** A part of the way with questions about a page. `hangs`: it hangs on a line there before it flies along. */
interface Reading {
  from: number;
  to: number;
  hangs: boolean;
}

/** It comes along from so far before its questions: first beside the way, then close to the hero, on the side without the card. */
const COMES = 96;
const ALONG = new THREE.Vector3(18, 5, 27);
const BESIDE = new THREE.Vector3(9.4, -4, 9);
/** So long after the first question it stays on its line. */
const RESTS = 26;

export class NightPage {
  readonly group = new THREE.Group();
  private readonly drawing: THREE.CanvasTexture;
  private readonly pen = sheet(PX, PY, '#fbf0d4');
  /** The same sheet twice: calm on the line, and beating like wings. */
  private readonly calm: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly beating: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private shown = '';
  /** The page whose last question has been answered. */
  private healed: string | undefined;
  /** Where it is beside the hero: to the right, up, ahead; and its size. */
  private readonly at = new THREE.Vector3();
  private readonly goal = new THREE.Vector3();
  private size = 1;
  private flies = false;

  constructor(
    private readonly land: Land,
    private readonly parts: readonly Reading[],
  ) {
    typeset(this.pen);
    this.drawing = new THREE.CanvasTexture(this.pen.canvas);
    this.drawing.colorSpace = THREE.SRGBColorSpace;
    this.drawing.anisotropy = 8;
    // It lies flat in its own space, so that beating wings go up and down there.
    const g = new THREE.PlaneGeometry(WIDE, TALL, 12, 6).rotateX(-Math.PI / 2);
    const n = g.getAttribute('position').count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    g.setAttribute('aSheet', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [0, 0.9, 0, 0.24]).flat(), 4));
    g.setAttribute('aFold', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4));
    const hung = (kind: Kind): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> => {
      const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(g, pictured(kind, this.drawing, WIDE, TALL));
      mesh.rotation.order = 'YXZ';
      mesh.visible = false;
      this.group.add(mesh);
      return mesh;
    };
    this.calm = hung('still');
    this.beating = hung('wing');
    this.calm.userData.own = true;
    for (const { from, hangs } of parts) if (hangs) this.line(from + LINE.ahead);
  }

  /** Two trees and a line with pegs, and a lamp behind the place where the page hangs. */
  private line(s: number): void {
    const { land } = this;
    const { assets } = land;
    const { x: middle, y: height, half } = LINE;
    for (const side of [-1, 1]) land.put(tree(assets, 'round', side > 0 ? 1 : 3), s + 3, middle + side * (half + 2), { scale: [1.1, 1.3, 1.1], tint: side > 0 ? '#ff9a7c' : '#ffc45c', wide: true, kind: 'near' });
    // Nothing else stands there, or between it and the hero.
    land.keepFree(s - 34, s + 14, 12, middle + half + 9);
    land.keepFree(s - 72, s - 34, 8, 37);
    const high = DEEP + height + (TALL * LARGE) / 2 + 0.5;
    const rope = piece(assets, 'clothesline', 'near', (c) => {
      const y = (x: number): number => high + 0.016 * x * x;
      for (let i = 0; i < 6; i++) { const [a, b] = [(i / 3 - 1) * half, ((i + 1) / 3 - 1) * half]; c.thread([a, y(a), 0], [b, y(b), 0], 0.16, '#fff0d0'); }
      for (const x of [-9.4, 0, 9.4]) for (const z of [0.5, -0.5]) c.cut(moved(PEG, x, y(x) + 0.3, 3.4), { tone: '#e0a05c', print: 'grain', ink: 0.4, at: [0, 0, z], margin: 0.1, thick: 0.5 });
    });
    rope.position.copy(land.spot(s, middle));
    rope.rotation.y = -land.path.heading(s);
    land.keep(rope, s);
    land.light(s + 9, middle, 36, '#ffb45c', 1.6, 0);
    for (const [x, y, size] of [[0, 0, 40], [-8, 5, 22], [9, -4, 20]] as const) land.halo(s + 5, middle + x, DEEP + height + y, size, '#ffb050', 0.3);
  }

  handle(event: FlightEvent, flight: Flight): void {
    if (event.type === 'answer' && event.correct && event.last && flight.challenge?.task.skill === 'read.whole') this.healed = flight.page;
  }

  update(flight: Flight, dt: number, t: number): void {
    const { s } = flight;
    const { land, calm, beating, at, goal } = this;
    const part = this.parts.find(({ from, to, hangs }) => s < to + 70 && s > from - (hangs ? 260 : COMES));
    calm.visible = beating.visible = false;
    if (!part) {
      this.flies = false;
      return;
    }
    const id = flight.challenge?.task.page?.id ?? (this.healed === flight.page ? this.healed : undefined);
    const state = `${id}|${this.healed}`;
    if (id && state !== this.shown) {
      this.shown = state;
      typeset(this.pen, pageOf(id), this.healed === id);
      this.drawing.needsUpdate = true;
    }
    const { from, to, hangs } = part;
    const line = from + LINE.ahead;
    if (hangs && s < from + RESTS) {
      this.flies = false;
      calm.visible = true;
      calm.position.copy(land.spot(line, LINE.x, DEEP + LINE.y));
      calm.rotation.set(Math.PI / 2 + 0.05 * Math.sin(t * 1.3), -land.path.heading(line), 0.012 * Math.sin(t * 0.9));
      calm.scale.setScalar(LARGE);
      return;
    }
    // Off the line, along with the hero, and away when everything has been asked.
    const leaves = s > to;
    goal.copy(leaves ? AWAY : s < from ? ALONG : BESIDE);
    if (!leaves) goal.y += 0.6 * Math.sin(t * 1.1);
    if (!this.flies) {
      this.flies = true;
      const fresh = s < from + RESTS + 8;
      at.copy(goal);
      this.size = SMALL;
      if (fresh && hangs) (at.set(LINE.x, LINE.y, line - s), (this.size = LARGE));
      else if (fresh && s < from) at.copy(FAR);
    }
    const pace = leaves ? 0.9 : 1.6;
    for (const axis of ['x', 'y', 'z'] as const) at[axis] = damp(at[axis], goal[axis], pace, dt);
    this.size = damp(this.size, !leaves && s < from ? 1 : SMALL, 1.5, dt);
    beating.visible = at.z < 118;
    land.path.point(s + at.z, at.x, at.y, beating.position);
    beating.rotation.set(Math.PI / 2 - 0.2 + 0.08 * Math.sin(t * 1.7), -land.path.heading(s + at.z) - 0.16, 0.07 * Math.sin(t * 1.2));
    beating.scale.setScalar(this.size);
  }

  dispose(): void {
    this.drawing.dispose();
    this.calm.material.dispose();
    this.beating.material.dispose();
  }
}
const AWAY = new THREE.Vector3(34, 40, 170);
const FAR = new THREE.Vector3(48, 18, 34);

// --------------------------------------------------------------------------------- the animals

interface Animal {
  body: Line;
  leg: Line;
  /** Where the legs hang, [x, y], and which part of the gallop each of them is ahead. */
  hips: readonly (readonly [number, number, number])[];
  /** Height of its feet, its size, and how high it leaps. */
  foot: number;
  size: number;
  leap: number;
}

const ANIMALS: Readonly<Record<'fox' | 'deer', Animal>> = {
  fox: { body: FOX, leg: FOX_LEG, hips: [[-2.3, 1.7, 0], [-1.3, 1.7, 0.12], [2.3, 1.7, 0.5], [3.2, 1.7, 0.62]], foot: 0.7, size: 1.25, leap: 3.4 },
  deer: { body: DEER, leg: DEER_LEG, hips: [[-2.7, 4, 0], [-1.7, 4, 0.1], [1.7, 4, 0.46], [2.7, 4, 0.56]], foot: 0, size: 1.12, leap: 4.6 },
};

/** They have to be seen against dark grass, so they shine a little. */
const SHINES = 0.34;
/** Rows of grass stand so far apart, and it leaps over each of them. */
const ROWS = 13;
const LEAD = 37;

/** A figure that folds itself up out of the page when the hero comes, runs beside him for a while and lies down again. */
export class Runner {
  readonly group = new THREE.Group();
  private readonly legs: THREE.Group[];
  private readonly body = new THREE.Group();

  constructor(
    private readonly land: Land,
    private readonly kind: keyof typeof ANIMALS,
    private readonly side: 1 | -1,
    /** Where the hero is when it gets up and when it lies down, and where the first row of grass stands. */
    private readonly from: number,
    private readonly to: number,
    private readonly row: number,
  ) {
    const { assets } = land;
    // Its lane: nothing hides it.
    land.keepFree(from + LEAD - 14, to + LEAD + 12, side > 0 ? 5 : -18, side > 0 ? 18 : -5);
    const { body, leg, hips, foot, size } = ANIMALS[kind];
    const fox = kind === 'fox';
    const coat = fox ? '#f07a38' : '#c8865c';
    this.body.add(
      piece(assets, `${kind}_body`, 'still', (c) => {
        c.cut(body, { tone: coat, print: fox ? 'hatch' : 'dots', ink: fox ? 0.4 : 0.34, size: 0.5, margin: 0.16, thick: 0.3, thin: 0.5, glow: SHINES });
        if (fox) {
          c.cut([[-8.9, 3], [-7.4, 1.6], [-6.6, 1.2], [-6.9, 2.4], [-6.4, 3.5], [-7.6, 3.5]], { tone: '#fff4e0', at: [0, 0, 0.22], thick: 0.06, glow: SHINES });
          c.cut([[6.3, 2.92], [5.5, 2.55], [4.7, 2.42], [4.3, 2.9], [5, 3.1]], { tone: '#fff4e0', at: [0, 0, 0.22], thick: 0.06, glow: SHINES });
        } else for (const [x, y, r] of [[-3.6, 4.6, 0.55], [2.9, 6.2, 0.35]] as const) c.cut(circle(x, y, r, 9), { tone: '#f0c8a0', at: [0, 0, 0.22], thick: 0.06, glow: SHINES });
        const [ex, ey] = fox ? [4.35, 3.62] : [4.75, 8.55];
        c.cut(circle(ex, ey, 0.24, 9), { tone: '#1c1220', at: [0, 0, 0.24], thick: 0.06 });
        c.cut(circle(fox ? 6.35 : 5.95, fox ? 2.95 : 8.05, 0.25, 8), { tone: '#1c1220', at: [0, 0, 0.24], thick: 0.06 });
      }),
    );
    this.legs = hips.map(([x, y], i) => {
      const hip = new THREE.Group().add(piece(assets, `${kind}_leg_${i % 2}`, 'still', (c) => c.cut(moved(leg, 0, 0, fox ? 1.1 : 1.05), { tone: i % 2 ? coat : fox ? '#b8502c' : '#9a6044', margin: 0.1, thick: 0.24, thin: 0.5, glow: SHINES * 0.8 })));
      hip.position.set(x, y, i % 2 ? 0.32 : -0.32);
      this.body.add(hip);
      return hip;
    });
    this.body.position.y = foot * size;
    this.body.scale.set(-side * size, size, size);
    this.group.add(this.body);
    this.group.rotation.order = 'YXZ';
    this.group.visible = false;
  }

  update(s: number, t: number): void {
    const { land, group, side, from, to, row } = this;
    const { hips, foot, size, leap } = ANIMALS[this.kind];
    // It waits flat on the page until he is near, and stays behind where it has lain down again.
    const runs = clamp(s, from, to);
    const lead = LEAD + 5 * Math.sin((runs - from) * 0.021);
    const at = runs + lead;
    group.visible = at - s > -26 && s > from - 90;
    if (!group.visible) return;
    const up = s < from ? 0 : s > to ? 1 - (s - to) / 14 : (s - from) / 20;
    const k = clamp(up, 0, 1);
    const risen = smoothstep(k, 0, 0.7) + 0.1 * Math.sin(Math.PI * smoothstep(k, 0.6, 1));
    const moving = s > from + 8 && s < to ? 1 : 0;
    const phase = ((at - row) / ROWS) % 1;
    const high = moving * leap * Math.sin(Math.PI * phase) ** 1.4;
    group.position.copy(land.spot(at, side * (11 + 2.4 * Math.sin((runs - from) * 0.034)), high));
    group.rotation.set(-1.53 * (1 - risen), -land.path.heading(at) - side * 0.62, 0);
    // Nose up at the start of a leap, down at its end.
    this.body.rotation.z = moving * -side * 0.2 * Math.cos(Math.PI * phase);
    this.body.position.y = foot * size + (moving ? 0 : 0.05 * Math.sin(t * 3));
    this.legs.forEach((leg, i) => {
      const ahead = (hips[i] as readonly [number, number, number])[2];
      leg.rotation.z = moving * 0.95 * Math.sin((phase + ahead) * Math.PI * 2);
    });
  }
}
