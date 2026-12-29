import * as THREE from 'three';

import type { ModelGroup } from '../assets';
import { type Body, type BodyOptions, type Gesture, leap, rise, span, wave } from './folk-moves';

/** What everybody can do. The habits of single people are in folk-woods.ts, folk-town.ts and folk-peaks.ts. */

export type FolkMood = 'wait' | 'greet' | 'curious' | 'happy' | 'sorry' | 'sleep';

/** One moment in a mood. */
export interface Moment {
  g: Gesture;
  /** Seconds in this mood. */
  t: number;
  who: Manner;
  body: Body;
  /** Which of several figures: 0 is the one who gets the letter. */
  i: number;
}
export type Act = (m: Moment) => void;

/** What is special about somebody. */
export interface Manner {
  group: ModelGroup;
  /** Height of the head. */
  tall: number;
  /** How much larger than the model somebody is; all other lengths here are those of the model. */
  size?: number;
  body: BodyOptions;
  /** The figures, where they stand and where they look, if it is not one with the name of the id. */
  cast?: readonly { model: string; at: readonly [x: number, z: number]; turn: number }[];
  /** Where a letter is held: height above the chest, distance, and half the way between the hands. */
  front: readonly [y: number, z: number, wide: number];
  /** Where it is held up in triumph, on his left side. */
  high?: readonly [x: number, y: number, z: number];
  /** What the letter hangs on, if not on the chest. */
  mail?: string;
  /** How he stands with what he holds, if there is anything. */
  rest?: Act;
  moods: Readonly<Record<FolkMood, Act>>;
  /** Parts that only this one has, moved by the channels `one`, `two` and `three`. */
  extra?: (body: Body, time: number) => void;
}

/** The weight goes from one foot to the other. */
export function stand({ g, t }: Moment, much = 1): void {
  const s = wave(t, 0.9) + 0.35 * wave(t, 0.37, 2);
  g.x += 0.025 * s * much;
  g.tilt += 0.035 * s * much;
  g.twist += 0.05 * wave(t, 0.53, 1) * much;
  g.tip -= 0.03 * s * much;
}

/** Hands on both sides of the letter. `at` and `turn` of the letter have to be set before. */
export function hold({ g, who }: Moment, k = 1, wide = who.front[2]): void {
  const { at, turn } = g.mail;
  for (const [hand, s] of [[g.left, 1], [g.right, -1]] as const) {
    v.set(s * wide, -0.02, -0.05).applyEuler(turn).add(at);
    hand.at.lerp(v, k);
    hand.steady = k;
    hand.turn.set(-1.75 + turn.x, s * 0.25 + turn.y, turn.z);
    hand.elbow.set(s, -0.9, -0.2);
  }
}

/** The letter in front of the chest, held out by so much. */
export function present({ g, who }: Moment, out = 0, up = 0): void {
  g.mail.at.set(0, who.front[0] + up, who.front[1] + out);
  g.letter = 1;
}

/** The letter high up in one hand, the other arm thrown out to the side. */
function lift({ g, who, t }: Moment, k: number): void {
  const [x, y, z] = who.high ?? [who.tall * 0.42, who.tall * 0.4, 0.15];
  g.mail.at.lerp(v.set(x, y, z), k);
  g.mail.turn.set(0.05 * k, 0.12 * wave(t, 17) * k, -0.24 * k + 0.12 * wave(t, 13) * k);
  // The hand keeps the edge that it holds: on the way to the middle it would go through the paper.
  v.set(who.front[2] * 0.85, -0.12, -0.05).applyEuler(g.mail.turn).add(g.mail.at);
  g.left.at.lerp(v, k);
  g.left.steady = Math.max(g.left.steady, k);
  g.left.turn.x += (-2.5 - g.left.turn.x) * k;
  g.left.turn.y *= 1 - k;
  g.left.turn.z += (-0.2 - g.left.turn.z) * k;
  g.right.at.lerp(v.set(-x * 1.02, y * 0.35 + 0.08 * wave(t, 12), z + 0.2), k);
  g.right.steady *= 1 - k;
  g.right.turn.set(g.right.turn.x * (1 - k), 0.2 * k, -0.7 * k);
}

/** Hugs the letter with closed eyes and rocks to and fro. */
export function hug(m: Moment, k: number): void {
  const { g, t } = m;
  g.mail.at.z -= 0.1 * k;
  g.mail.turn.set(-0.12 * k, 0.1 * wave(t, 2.4) * k, 0.16 * k);
  hold(m, 1, m.who.front[2] * (1 - 0.45 * k));
  g.left.elbow.set(1, -0.2, 0.1);
  g.right.elbow.set(-1, -0.2, 0.1);
  g.smile = Math.max(g.smile, k);
  g.tilt += 0.14 * wave(t, 2.4) * k;
  g.tip += 0.22 * wave(t, 2.4, -0.5) * k;
  g.nod += 0.12 * k;
  g.shrug += 0.5 * k;
  g.attention *= 1 - 0.6 * k;
}

/**
 * Overjoyed: a gasp, jumps with the letter in the air, one of them with a turn, then a long hug. It can go on for as long as
 * it likes.
 */
export function rejoice(m: Moment, { high = 0.4, jumps = 2, spin = 1, long = 0.52 }: { high?: number; jumps?: number; spin?: number; long?: number } = {}): void {
  const { g, t } = m;
  const start = 0.42;
  const end = start + jumps * long;
  const air = rise(t, 0.25, 0.5) * (1 - rise(t, end - 0.1, end + 0.25));
  present(m, 0.06 * air);
  g.wide = 1 - rise(t, end, end + 0.4);
  g.brow = 1 - 0.5 * rise(t, end, end + 0.4);
  g.perk = air;
  g.jaw = 0.55 + 0.45 * air - 0.35 * rise(t, end + 0.2, end + 0.8);
  // Down before every jump, and down after it.
  for (let i = 0; i < jumps; i++) {
    const at = start + i * long;
    g.hop += leap(t, at, long * 0.86) * high * (i === jumps - 1 ? 1.15 : 1);
    g.squash += 0.16 * span(t, at - 0.16, at - 0.03, at, at + 0.07) - 0.12 * span(t, at, at + 0.1, at + 0.2, at + 0.32);
  }
  g.squash += 0.18 * span(t, end - 0.09, end, end + 0.04, end + 0.3);
  g.spin = -Math.PI * 2 * spin * smooth(rise(t, end - long * 1.02, end - 0.04));
  g.lean = -0.1 * air;
  g.attention = 1 - air * 0.5;
  hold(m);
  if (air > 0) lift(m, air);
  g.tilt -= 0.1 * air * (1 - Math.abs(wave(t, Math.PI / long, -start * (Math.PI / long))));
  const calm = rise(t, end + 0.1, end + 0.5);
  if (calm > 0) hug(m, calm * (1 - 0.75 * span(t % 5.2, 3.6, 4, 4.8, 5.2)));
}
const smooth = (k: number): number => k * k * (3 - 2 * k);

/**
 * Joy without hands: the letter is in the mouth or in the beak. Jumps, a turn, then the head is rocked with closed eyes.
 * `buck`: how much the back end flies up, for those on four legs.
 */
export function frisk({ g, t }: Moment, { high = 0.3, jumps = 3, spin = 1, long = 0.5, buck = 0 }: { high?: number; jumps?: number; spin?: number; long?: number; buck?: number } = {}): void {
  const start = 0.35;
  const end = start + jumps * long;
  g.letter = 1;
  for (let i = 0; i < jumps; i++) {
    const at = start + i * long;
    g.hop += leap(t, at, long * 0.86) * high;
    g.squash += 0.12 * span(t, at - 0.16, at - 0.03, at, at + 0.07) - 0.08 * span(t, at, at + 0.1, at + 0.2, at + 0.32);
    g.roll += buck * (i % 2 ? 1 : -1) * leap(t, at, long * 0.9);
  }
  const wild = rise(t, 0.2, 0.4) * (1 - rise(t, end - 0.1, end + 0.3));
  g.spin = -Math.PI * 2 * spin * smooth(rise(t, end - long * 1.02, end - 0.04));
  g.wide = g.perk = wild;
  g.brow = 1 - 0.5 * rise(t, end, end + 0.4);
  g.wag = 1;
  g.nod = -0.18 * wild;
  g.attention = 1 - 0.5 * wild;
  const calm = rise(t, end + 0.1, end + 0.6) * (1 - 0.75 * span(t % 5.2, 3.6, 4, 4.8, 5.2));
  g.smile = calm;
  g.tip = 0.18 * wave(t, 2.4) * calm + 0.12 * wave(t, 11) * wild;
  g.tilt += 0.06 * wave(t, 2.4, 0.5) * calm;
  g.nod += 0.12 * calm;
}

/** The answer was right, but the letter is still to come: yes! Two hops and a nod; whatever he holds stays in his hands. */
export function cheer(m: Moment): void {
  const { g, who, i } = m;
  who.rest?.(m);
  const t = m.t - 0.09 * i;
  const glad = span(t, 0, 0.15, 1.5, 2.1);
  for (const at of [0.12, 0.5]) {
    g.hop += who.tall * 0.075 * leap(t, at, 0.3);
    g.squash += 0.1 * span(t, at - 0.12, at - 0.03, at, at + 0.06);
  }
  g.squash += 0.1 * span(t, 0.76, 0.82, 0.86, 1.05);
  g.nod += 0.2 * Math.max(0, wave(t - 0.9, 8)) * span(t, 0.85, 1, 1.7, 1.9);
  g.smile = Math.max(g.smile, 0.85 * span(t, 0.6, 0.9, 1.6, 2.1));
  g.jaw = Math.max(g.jaw, 0.75 * span(t, 0.05, 0.2, 0.9, 1.4));
  g.shrug += 0.4 * glad;
  g.brow = g.perk = g.wag = glad;
}

/** Waves with the left hand and says something nice. `at`: where the hand is then. */
export function waveHello({ g, t }: Moment, at: { x: number; y: number; z: number }, wide = 0.08): void {
  const up = span(t, 0, 0.3, 1.5, 2);
  g.left.at.lerp(at, up);
  g.left.at.x += wide * wave(t, 13) * up;
  g.left.steady *= 1 - up;
  g.left.turn.set(-2.4 * up, 0, (0.1 + 0.4 * wave(t, 13)) * up);
  g.smile = 0.8 * span(t, 0.1, 0.4, 1.6, 2.2);
  g.jaw = 0.5 * span(t, 0.1, 0.3, 1.4, 1.8) * (0.7 + 0.3 * wave(t, 15));
  g.tip = 0.12 * up;
  g.brow = up;
  g.perk = up;
}

/** "That was not it": head to one side, shoulders up, hands open, and a friendly look. */
export function shrugOff(m: Moment, k = 1): void {
  const { g, t, who } = m;
  const up = span(t, 0, 0.28, 1.5, 2.1) * k;
  g.tip = -0.24 * (0.45 * k + 0.55 * up) - 0.03 * wave(t, 1.6);
  g.shake = 0.12 * wave(t, 5.2) * span(t, 0.2, 0.5, 1.1, 1.5);
  g.shrug = up;
  g.sad = 0.55 * rise(t, 0, 0.3);
  g.brow = 0.8 * up;
  g.nod = 0.06;
  g.jaw = 0.25 * span(t, 0.3, 0.5, 1.2, 1.6);
  g.lean = 0.05;
  for (const [hand, s] of [[g.left, 1], [g.right, -1]] as const) {
    v.copy(hand.at).setX(s * (Math.abs(hand.at.x) + who.tall * 0.03)).setY(who.front[0] - who.tall * 0.02).setZ(who.front[1] * 0.75);
    hand.at.lerp(v, up);
    hand.turn.set(-0.5 * up, s * 0.6 * up, s * 1.25 * up);
  }
}

/** Fast asleep on his feet: the head sinks until it nearly falls. */
export function doze({ g, t }: Moment, deep = 0.42): void {
  const fall = (t * 0.17) % 1;
  const k = rise(t, 0, 1.4);
  const sink = fall < 0.86 ? fall / 0.86 : 1 - rise(fall, 0.86, 0.93);
  g.lids = k;
  g.nod = k * (0.16 + deep * sink ** 1.6);
  g.tip = 0.14 * k * sink;
  g.lean = 0.06 * k + 0.06 * sink * k;
  g.squash = 0.03 * k;
  g.attention = 1 - k;
  g.jaw = 0.12 * k * (0.5 + 0.5 * wave(t, 2));
  g.puff = 0.02 * k * wave(t, 2);
}

/** A look as if to say: what have we here? */
export function peer({ g, t }: Moment, k = 1): void {
  const on = rise(t, 0, 0.35) * k;
  g.lean = 0.22 * on;
  g.reach = 0.03 * on;
  g.tip = 0.2 * on * (wave(t, 0.9) > 0 ? 1 : -1);
  g.brow = on;
  g.wide = 0.6 * on;
  g.perk = on;
  g.jaw = 0.12 * on;
}

const v = new THREE.Vector3();
