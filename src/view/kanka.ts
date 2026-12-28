import * as THREE from 'three';

import manifest from '../audio/manifest.json';
import type { Foe } from '../game/types';
import { G } from './globals';
import { Ink } from './kanka-ink';

/**
 * The body language that only Captain Kaňka has: hiccups, a drink before every volley, a hand on his belly,
 * and a way of attacking that suits a ball. foes.ts puts him into the flight like the other captains.
 */

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;

/** Full, and when there is nothing left to be proud of: size of the belly across and along, and how high the ink stands in it. */
const FULL = { wide: 1, tall: 1, ink: 0.42 };
const EMPTY = { wide: 0.38, tall: 0.62, ink: -0.72 };

/** What he has to know about the fight. */
interface Situation {
  mode: Foe['mode'];
  t: number;
  recoil: number;
  laugh: number;
  dizzy: number;
  /** How much of the fight he has lost, 0 to 1. */
  spent: number;
  /** Seconds until he spits again, or Infinity. */
  soon: number;
  /** On which side of him the words are during a task, seen by the player. */
  words: 1 | -1;
}

/** Angles of the body that all captains have in common (see `CHANNELS` in foes.ts). */
type Pose = Record<'lean' | 'turn' | 'tilt' | 'headX' | 'headY' | 'headZ' | 'aX' | 'aY' | 'aZ' | 'bX' | 'bY' | 'bZ' | 'legs' | 'lids' | 'brows' | 'anger' | 'dive', number>;

interface Part {
  node: THREE.Object3D;
  at: THREE.Vector3;
}

/** Before a volley he drinks from this many seconds before it until so shortly before it. */
const DRINK = [1.15, 0.2] as const;
/** One idle thing takes so many seconds. */
const IDLE = 3.8;
/** Beaten, he whizzes about for so long. Then he hangs in the air, so long after the blow at least, and needs a moment to fly away. */
const WHIZZ = 1.7;
const HANGS = 7;
const LEAVE = 1.1;
/** The story goes on when the hero comes to the next part of the flight. So long he waits there for his line. */
const PATIENCE = 3;

/** The recorded lines. His body goes with his voice: in some of them it hiccups, after so many seconds. */
const VOICE: Readonly<Record<string, { duration: number; who: string } | undefined>> = manifest.voice;
const HIKS: Readonly<Record<string, number>> = { 'blot.kanka1': 4.8, 'blot.kanka3': 3, 'blot.win': 4.75 };
/** Pause between two lines. */
const BREATH = 0.35;

const PI2 = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

export class Kanka {
  /** How far he has rolled forwards. */
  roll = 0;
  /** He hiccuped just now. Who has shown it sets it back. */
  hiccup = false;
  private readonly ink: Ink;
  private rolling = 0;
  private tuck = 0;
  private drink = 0;
  private sip = 0;
  private open = 0;
  private hop = 0;
  private wait = 2;
  private spent = -1;
  private spentSpeed = 0;
  private squash = 0;
  private squashSpeed = 0;
  private drip = Math.random();
  /** How eagerly he pats his belly, and whether his hand is off it. */
  private patted = 0;
  private lifted = false;
  /** What he says, on the clock of the game, and when everybody will have said everything. */
  private readonly speech: { from: number; to: number; hik: number }[] = [];
  private quiet = 0;
  private talks = false;
  /** When somebody has comforted him, and when he may go. */
  private comfort = Infinity;
  private goes = 0;
  /** He has said his last hik. */
  private last = false;
  private readonly p = new THREE.Vector3();
  private readonly o = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly r = new THREE.Quaternion();

  constructor(private readonly parts: ReadonlyMap<string, Part>) {
    this.ink = new Ink((parts.get('belly') as Part).node as THREE.Mesh);
  }

  private node(name: string): THREE.Object3D {
    return (this.parts.get(name) as Part).node;
  }

  /** He comes, perhaps in the middle of a fight: then he is as slim as it has made him, from the start. */
  arrive(): void {
    this.spent = -1;
    this.goes = 0;
    this.comfort = Infinity;
    this.last = false;
    // His first words may have begun before he is seen: what he says is not forgotten here.
  }

  /** He is at (x, y) in the flight, so far in front of the hero. `root` stands there and is not turned yet. */
  ride({ position, quaternion }: THREE.Object3D, x: number, y: number, ahead: number): void {
    const { flown, from, frame } = this.ink;
    flown.set(x, y, -ahead);
    from.copy(position);
    frame.copy(quaternion);
  }

  /** A line of the story begins, or waits until the one before it is over. */
  hear(line: string): void {
    const voice = VOICE[line];
    if (!voice) return;
    const from = Math.max(G.uTime.value, this.quiet);
    this.quiet = from + voice.duration + BREATH;
    if (voice.who === 'kanka') this.speech.push({ from, to: from + voice.duration, hik: from + (HIKS[line] ?? Infinity) });
    if (line === 'blot.win') this.goes = this.quiet + 0.4;
    // "Nobody has to be ashamed of that." He looks up, and goes when he has heard that they will begin with A.
    if (line === 'blot.free') {
      this.comfort = from + 1.4;
      this.goes = this.quiet - 0.6;
    }
  }

  /**
   * Seconds after the last blow at which he flies away, asked `t` seconds after it: not before he has said what he
   * has to say. `early`: the hero is still in the part of the last task, and the story has not gone on yet.
   */
  stay(t: number, early: boolean): number {
    const now = G.uTime.value;
    this.goes = Math.max(this.goes, now - t + HANGS, early ? now + PATIENCE : 0);
    return t + this.goes - now;
  }

  dispose(): void {
    this.ink.dispose();
  }

  /** The ball trembles, and everything in it is stirred up. */
  jolt(power: number): void {
    this.squashSpeed += 3.4 * power;
    this.ink.shake(power);
  }

  private hik(power = 1): void {
    this.hop = 1;
    this.hiccup = true;
    this.wait = 2.4 + Math.random() * 3.4;
    this.jolt(0.55 * power);
  }

  /** The pose he wants to be in at this moment. `t` runs on for ever. */
  pose(w: Pose, m: Situation, t: number): void {
    const beat = (speed: number, lag = 0): number => Math.sin(t * speed + lag);
    const now = G.uTime.value;
    this.sip = 0;
    this.open = 0;
    this.patted = 0;
    this.talks = this.speech.some(({ from, to }) => now >= from && now < to);
    switch (m.mode) {
      case 'wait':
      case 'guard': {
        const p = (t / IDLE) % 4;
        // Whoever speaks does not fall asleep: he pats what he speaks of.
        const what = this.talks ? 0 : Math.floor(p);
        const k = p - Math.floor(p);
        const on = this.talks ? 1 : smoothstep(k, 0, 0.12) * smoothstep(1 - k, 0, 0.12);
        w.lean = 0.02 + 0.04 * beat(1.3);
        w.tilt = 0.07 * beat(1.05);
        w.headY = 0.1 * beat(0.8);
        w.headZ = 0.06 * beat(1.2);
        w.brows = 0.3;
        w.aX = 0.1 * beat(1.7);
        w.legs = 0.12 * beat(1.4);
        if (what === 0) {
          // The roundest belly in the world has to be patted.
          this.patted = on;
          w.headX = 0.3 * on;
          w.headZ = lerp(w.headZ, 0.14 * beat(3.1), on);
          w.lids = 0.25 * on;
          w.brows = 0.3 + 0.8 * on;
          w.lean -= 0.12 * on;
        } else if (what === 1 && m.mode === 'guard') {
          // A glance at the words. They tell him nothing, so he looks away quickly and whistles.
          const peek = smoothstep(k, 0.04, 0.16) * smoothstep(k, 0.56, 0.48);
          const away = smoothstep(k, 0.52, 0.62) * smoothstep(1 - k, 0, 0.1);
          w.headY = m.words * (0.75 * peek - 0.7 * away);
          w.turn = m.words * (0.25 * peek - 0.2 * away);
          w.headZ = -m.words * 0.32 * smoothstep(k, 0.22, 0.34) * peek;
          w.headX = 0.08 * peek - 0.34 * away;
          w.lids = 0.3 * peek - 0.3 * away;
          w.anger = 0.7 * peek;
          w.brows = 0.3 + 1.1 * away;
          w.lean += 0.12 * peek - 0.1 * away;
          w.tilt = lerp(w.tilt, 0.12 * beat(5), away);
          this.open = 0.75 * away;
          w.bX = -0.5 * away;
        } else if (what === 1) {
          // Cheers!
          w.aX = -0.75 * on + 0.12 * beat(9) * on;
          w.aZ = -0.25 * on;
          w.headX = -0.15 * on;
          w.headZ = 0.14 * on;
          w.brows = 0.3 + 0.7 * on;
          this.open = 0.35 * on;
        } else if (what === 2) this.sip = on;
        else {
          // He nods off, until a hiccup wakes him.
          const doze = smoothstep(k, 0.05, 0.4) * smoothstep(k, 0.86, 0.82);
          w.headX = 0.42 * doze + 0.04 * beat(2) * doze;
          w.headY *= 1 - doze;
          w.lids = 1.05 * doze;
          w.tilt = lerp(w.tilt, 0.2, doze);
          w.aX = 0.2 * doze;
          w.brows = 0.3 - 0.3 * doze;
          this.open = 0.25 * doze;
          this.wait = Math.max(this.wait, k < 0.84 ? 0.05 : 0);
          if (k > 0.84 && k < 0.9 && this.hop <= 0 && this.wait < 2) this.hik(1.3);
          if (k > 0.86) w.lids = -0.35 * on;
        }
        break;
      }
      case 'attack': {
        const full = this.drink;
        w.lean = 0.06 - 0.12 * full + 0.22 * m.recoil;
        w.tilt = 0.1 * beat(1.4) * (1 - full);
        w.headX = -0.32 + 0.24 * m.recoil;
        w.headY = 0.12 * beat(1.2);
        w.brows = 0.5 + 0.6 * full;
        w.anger = 0.35 * (1 - full);
        // His eyes close with delight while he drinks, and screw up when he splutters.
        w.lids = 0.85 * full + 0.75 * m.recoil;
        w.legs = 0.22 * beat(1.9) - 0.4 * m.recoil + 0.3 * full;
        w.aX = -0.15 + 0.1 * beat(2.3) + 0.3 * m.recoil;
        w.bX = -0.12 * beat(2) - 0.3 * m.recoil;
        w.bZ = 0.2 * m.recoil;
        this.open = m.recoil;
        break;
      }
      case 'aim':
      case 'charge':
        // Rolled up, boots pulled in. His face comes round with every turn, and he is not sure that he likes it.
        w.dive = 1;
        w.headX = 0.12;
        w.lids = -0.35;
        w.legs = -1.35;
        w.brows = 1.2;
        w.anger = -0.3;
        this.open = 0.9;
        w.tilt = m.mode === 'aim' ? 0.05 * beat(38) : 0.07 * beat(9);
        break;
      case 'hurt': {
        const k = Math.max(0, 1 - m.t / 1.5);
        w.lean = -0.45 * k;
        w.tilt = 0.4 * Math.sin(m.t * 14) * k;
        w.headX = -0.3 * k;
        w.headZ = 0.35 * Math.sin(m.t * 9) * k;
        w.brows = 1.7 * k;
        w.anger = -0.9 * k;
        w.lids = -0.4 * k;
        w.legs = 0.8 * Math.sin(m.t * 19) * k;
        w.aX = -1.5 * k + 0.4 * beat(15) * k;
        w.bX = -1.5 * k - 0.4 * beat(15) * k;
        w.bZ = 0.5 * k;
        w.aZ = -0.5 * k;
        this.open = 1.2 * k;
        break;
      }
      case 'beaten': {
        const flying = smoothstep(WHIZZ - m.t, 0, 0.4);
        const glad = smoothstep(now - this.comfort, 0, 0.8);
        const three = (wild: number, sad: number, happy: number): number => lerp(lerp(sad, wild, flying), happy, glad);
        w.lean = three(-0.2, 0.1, -0.1);
        w.tilt = three(0, 0.12 * beat(1.6), 0.1 * beat(4.2));
        // Will somebody really teach him? He nods, and nods.
        w.headX = three(-0.3, 0.36 + 0.05 * beat(1.3), -0.06 + 0.2 * beat(9));
        w.headY = three(0, 0.22 * beat(1.9), 0);
        w.headZ = three(0, 0.2 * beat(2.6), 0.08 * beat(4.2));
        w.brows = three(1.8, 1.8, 1.1);
        w.anger = three(-1.1, -1.1, -0.5);
        w.lids = three(-0.4, 0.18, -0.3);
        w.legs = three(0.7 * beat(17), 0.12 * beat(2.2), 0.45 * beat(11));
        w.aX = three(-1.4 + 0.6 * beat(15), 0.35 + 0.05 * beat(1.7), -0.9 + 0.2 * beat(9));
        w.bX = three(-1.4 + 0.6 * beat(15, 2), 0.35 + 0.05 * beat(1.7, 1), -0.9 + 0.2 * beat(9, 0.5));
        w.aZ = three(-0.5, 0.42, 0.25);
        w.bZ = three(0.5, -0.42, -0.25);
        this.open = three(1.2, -0.6, 0.12);
        break;
      }
    }
    if (!this.talks) return;
    w.headX += 0.06 * beat(7.3);
    w.headZ += 0.06 * beat(4.1);
    w.brows += 0.25 * beat(5.2);
  }

  /**
   * Everything about him that the others do not have, after the common pose is set. `size`: units of the
   * world for one of the model.
   */
  move(dt: number, m: Situation, model: THREE.Object3D, gone: (part: string) => boolean): void {
    const t = G.uTime.value;
    const now = m.mode;
    const lost = now === 'beaten' ? 1 : m.spent;
    const ball = now === 'aim' || now === 'charge';
    if (this.spent === -1) {
      this.spent = lost;
      this.spentSpeed = 0;
      this.ink.settle(1 - lost);
    }

    // Hiccups come when they like, except in the middle of something. In his lines they come when his voice has them.
    this.wait = Math.max(this.wait - dt, this.talks ? 0.8 : -1);
    if (this.wait < 0 && this.hop <= 0 && !ball && now !== 'hurt' && this.drink < 0.2 && m.recoil < 0.1) {
      if (now !== 'beaten') this.hik();
      else if (!this.last && this.goes - t < 1.8) {
        // The last one, if nobody lets him speak.
        this.hik(0.5);
        this.last = true;
      }
    }
    const [voice] = this.speech;
    if (voice && t >= voice.hik) {
      voice.hik = Infinity;
      if (!ball && now !== 'hurt') this.hik(now === 'beaten' ? 0.6 : 1);
      this.last = now === 'beaten';
    }
    if (voice && t >= voice.to) this.speech.shift();
    this.hop = Math.max(0, this.hop - dt / 0.42);

    // The belly: smaller after every hit, larger after every drink, and never quite still.
    this.spentSpeed += ((lost - this.spent) * 80 - this.spentSpeed * 8) * dt;
    this.spent = clamp(this.spent + this.spentSpeed * dt, -0.05, 1.08);
    this.squashSpeed += (-this.squash * 210 - this.squashSpeed * 7) * dt;
    this.squash = clamp(this.squash + this.squashSpeed * dt, -0.16, 0.16);
    const { spent } = this;
    const thirsty = now === 'attack' && m.soon < DRINK[0] && m.soon > DRINK[1];
    this.drink = damp(this.drink, thirsty ? 1 : this.sip * 0.9, 7, dt);
    const gulp = this.drink * (0.5 + 0.5 * Math.sin(t * 15));
    const puff = 0.012 * Math.sin(t * 1.6) + 0.06 * this.drink + 0.02 * gulp - 0.035 * m.recoil + 0.04 * Math.abs(Math.sin(t * 20)) * m.laugh;
    const { squash } = this;
    const wide = lerp(FULL.wide, EMPTY.wide, spent) * (1 + puff + 0.5 * squash);
    const tall = lerp(FULL.tall, EMPTY.tall, spent) * (1 + 0.6 * puff - squash);
    const belly = this.node('belly');
    belly.scale.set(wide, tall, wide);

    // What lies on it and hangs on it goes along.
    const coat = this.node('coat');
    const cut = Math.max(lerp(1, 0.6, spent), wide);
    coat.scale.set(cut, 1, cut);
    const cord = this.node('cord');
    cord.scale.copy(coat.scale);
    // The last button leaves with the first hit.
    cord.visible = lost <= 0;
    this.node('napkin').rotation.x = 0.55 * spent + 0.25 * squash;
    this.shift('legs', 0, (1 - tall) * 2.04, 0);
    this.node('legs').scale.set(lerp(1, 0.72, spent), 1, lerp(1, 0.9, spent));
    for (const [name, side] of [['arm_a', -1], ['arm_b', 1]] as const) this.shift(name, -side * 0.27 * spent, 0, 0);
    for (const name of ['wing_l', 'wing_r', 'wing2_l', 'wing2_r']) this.shift(name, 0, 0, 0.42 * spent);

    // Rolled up. The faster he turns, the more he is only a ball.
    this.tuck = damp(this.tuck, ball ? 1 : 0, ball ? 13 : 8, dt);
    const { tuck } = this;
    this.rolling = now === 'aim' ? 17 * smoothstep(m.t, 0.1, 0.8) ** 2 : now === 'charge' ? damp(this.rolling, 18, 8, dt) : 0;
    if (ball) this.roll += this.rolling * dt;
    else this.roll = damp(this.roll, Math.round(this.roll / PI2) * PI2, 8, dt);
    const head = this.node('head');
    head.position.y -= 0.34 * tuck;
    head.position.z += 0.16 * tuck;
    head.scale.setScalar(1 - 0.16 * tuck);
    this.node('tail').scale.setScalar(1 - 0.45 * tuck);
    if (!gone('pot')) this.node('pot').scale.setScalar(1 - 0.4 * tuck);
    for (const name of ['wing_l', 'wing_r', 'wing2_l', 'wing2_r']) this.node(name).scale.setScalar(1 - 0.55 * tuck);
    this.node('legs').position.y += 0.3 * tuck;
    if (!gone('helmet')) {
      const hat = this.node('helmet');
      hat.rotation.x += 0.05 * Math.sin(t * 2.1) + 0.12 * this.hop;
      hat.rotation.z += 0.05 * Math.sin(t * 1.4) + 0.1 * m.dizzy * Math.sin(t * 7);
      hat.position.y += 0.2 * Math.sin(Math.PI * this.hop) - 0.1 * tuck;
      hat.scale.set(1, 1 - 0.3 * tuck, 1);
      this.node('plume').rotation.set(-0.12 * Math.sin(t * 2.3) - 0.5 * tuck, 0, -0.08 * Math.sin(t * 1.9) - 0.35 * tuck - 0.3 * this.hop);
    }

    // A mouth between a grin and an O.
    const { open } = this;
    const wow = clamp(Math.max(open, this.hop > 0.35 ? 1 : 0), 0, 1.2);
    const mouth = this.node('mouth');
    const small = clamp(-open, 0, 1);
    // He speaks: it opens and closes, never quite evenly.
    const word = this.talks && this.hop <= 0 ? 0.55 + 0.75 * (0.5 + 0.5 * Math.sin(t * 21 + 2 * Math.sin(t * 5.3))) : 1;
    mouth.scale.set(damp(mouth.scale.x, 1 - 0.45 * wow - 0.5 * small, 18, dt), damp(mouth.scale.y, (1 + 0.75 * wow + 0.45 * m.laugh - 0.35 * small * word) * word, this.talks ? 32 : 18, dt), 1);

    this.nib(dt, t);
    if (!gone('pot')) this.drinking(gulp);
    this.resting(spent, tuck, t);
    if (tuck > 0.01) this.hugging(tuck);

    // The whole body jumps and is stretched and squeezed by it.
    const jump = Math.sin(Math.PI * this.hop);
    model.position.y += jump * 0.22 * model.scale.y;
    model.scale.y *= 1 + 0.07 * Math.sin(PI2 * this.hop);
    this.o.set(0, 0, 1).applyQuaternion((model.parent as THREE.Object3D).quaternion);
    this.ink.update(dt, lerp(FULL.ink, EMPTY.ink, spent) + 0.1 * this.drink + 0.03 * gulp, 1 - spent, Math.max(this.drink, this.hop * 0.7, m.recoil * 0.6), Math.atan2(this.o.x, this.o.z));
  }

  private shift(name: string, x: number, y: number, z: number): void {
    const { node, at } = this.parts.get(name) as Part;
    node.position.set(at.x + x, at.y + y, at.z + z);
  }

  /** At the tip of his nose a drop grows until it falls. */
  private nib(dt: number, t: number): void {
    const { node, at } = this.parts.get('drop') as Part;
    this.drip += dt / 2.7;
    if (this.drip > 1) this.drip -= 1;
    const grown = smoothstep(this.drip, 0.02, 0.62) * (1 - 0.6 * this.drink);
    const falls = Math.max(0, this.drip - 0.82) * 2.7;
    // It hangs straight down, however he holds his head.
    (node.parent as THREE.Object3D).getWorldQuaternion(this.q).invert();
    node.quaternion.copy(this.q);
    this.p.set(0, -16 * falls * falls, 0).applyQuaternion(this.q);
    node.position.copy(at).add(this.p);
    const long = 1 + 0.12 * Math.sin(t * 9) * (1 - grown) + 0.25 * smoothstep(this.drip, 0.7, 0.82);
    node.scale.set(grown / Math.sqrt(long), grown * long, grown / Math.sqrt(long));
    node.visible = grown > 0.02 && falls < 0.46;
  }

  /** The pot comes to his nose, the nib dips into it, and he fills himself like a pen. */
  private drinking(gulp: number): void {
    const { drink } = this;
    const arm = this.parts.get('arm_a') as Part;
    const pot = this.parts.get('pot') as Part;
    if (drink < 0.01) {
      arm.node.scale.setScalar(1);
      return;
    }
    const head = this.node('head');
    head.rotation.x = lerp(head.rotation.x, 0.3 + 0.05 * gulp, drink);
    head.rotation.y *= 1 - drink;
    head.rotation.z *= 1 - drink;
    // Where the tip of the nib is, in the space of the body.
    const nose = this.parts.get('nose') as Part;
    const { p, o, q, r } = this;
    p.copy((this.parts.get('drop') as Part).at).multiply(nose.node.scale).add(nose.at).multiplyScalar(head.scale.x).applyQuaternion(head.quaternion).add(head.position);
    // The pot stands upright below it, and he holds it from his right side.
    q.setFromAxisAngle(UP, 2.8);
    o.set(0.465, 0, 0);
    p.y -= 0.16 - 0.05 * gulp;
    p.sub(o).sub(arm.node.position);
    reach(arm.node, pot.at, p, drink, r);
    pot.node.quaternion.identity().slerp(r.copy(arm.node.quaternion).invert().multiply(q), drink);
  }

  /** Rolled up he keeps everything close to him, the pot most of all. */
  private hugging(tuck: number): void {
    for (const [name, side] of [['arm_a', -1], ['arm_b', 1]] as const) {
      const arm = (this.parts.get(name) as Part).node;
      const { scale } = this.node('belly');
      this.p.set(side * 0.62 * scale.x, -0.62, 1.0 * scale.z).sub(arm.position);
      reach(arm, side < 0 ? (this.parts.get('pot') as Part).at : HAND, this.p, tuck, this.r);
    }
  }

  /** The left hand lies on the belly, wherever that is just now. */
  private resting(spent: number, tuck: number, t: number): void {
    const arm = this.parts.get('arm_b') as Part;
    const rest = (1 - smoothstep(spent, 0.45, 0.8)) * (1 - tuck) * clamp(1 - Math.abs(arm.node.rotation.x) * 1.6, 0, 1);
    arm.node.scale.setScalar(1);
    if (rest < 0.01) return;
    const belly = this.node('belly');
    const { p, r } = this;
    p.copy(HAND).add(arm.at).sub(belly.position).multiply(belly.scale).add(belly.position);
    // Four pats, and the ink feels every one of them.
    const pat = Math.sin(t * 8.5);
    const off = this.patted * Math.max(0, pat);
    p.x += 0.16 * off;
    p.y += 0.12 * off;
    p.z += 0.2 * off;
    if (this.patted > 0.6 && pat < 0 && this.lifted) this.jolt(0.16);
    this.lifted = pat >= 0;
    p.sub(arm.node.position);
    reach(arm.node, HAND, p, rest, r);
  }
}

/** Where his left hand lies, from the shoulder. */
const HAND = new THREE.Vector3(0.041, -0.339, 0.754);
const one = new THREE.Vector3();
const two = new THREE.Vector3();

/** Turns and stretches an arm so far (`k`) that its point `grip` comes to `goal`; both are counted from the shoulder. */
function reach(arm: THREE.Object3D, grip: THREE.Vector3, goal: THREE.Vector3, k: number, q: THREE.Quaternion): void {
  q.setFromUnitVectors(one.copy(grip).normalize(), two.copy(goal).normalize());
  arm.quaternion.slerp(q, k);
  arm.scale.setScalar(lerp(1, clamp(goal.length() / grip.length(), 0.75, 1.55), k));
}

/**
 * Where a beaten captain is, counted like the engine does: first a balloon without its string, then a sad little
 * mosquito, and `stay` seconds after the last blow he flies away.
 */
export function farewell(t: number, stay: number, from: { ahead: number; x: number; y: number }): { ahead: number; x: number; y: number; turn: number; size: number; over: boolean } {
  const calm = smoothstep(t, WHIZZ - 0.7, WHIZZ + 0.3);
  const wild = smoothstep(t, 0, 0.25) * (1 - calm);
  const near = smoothstep(t, 0.2, WHIZZ);
  const a = 1 + t * 8.5;
  const k = clamp((t - stay) / LEAVE, 0, 1);
  return {
    ahead: lerp(from.ahead, 21, near) + 70 * k * k,
    x: lerp(from.x, 4.4, near) + Math.cos(a) * 8 * wild + 5 * k,
    y: lerp(from.y, 1.6, near) + Math.sin(a * 1.37) * 5 * wild + 9 * k * k + 0.35 * Math.sin(t * 2.2) * calm,
    // Twice head over heels, then upright.
    turn: -4 * Math.PI * smoothstep(t, 0, WHIZZ),
    size: 1 - smoothstep(k, 0.7, 1),
    over: k >= 1,
  };
}
