import type { FolkId } from '../../round/types';
import { doze, frisk, type Manner, type Moment, peer, rejoice, shrugOff, stand, waveHello } from './folk-acts';
import { type Body, leap, rise, span, wave } from './folk-moves';

/** The habits of the folk of the mountains. */

// ------------------------------------------------------------------------------- on four legs

/** The letter hangs out of the mouth at one side. */
function inMouth({ g, who }: Moment, jaw = 0.2): void {
  g.mail.at.set(who.front[2], who.front[0], who.front[1]);
  g.mail.turn.set(-0.08, 0.2, -0.16);
  g.jaw = jaw;
}

/** The tail wags with `wag`, the neck goes down with `three`. `pace` and `wide`: how quick and how far the tail goes. */
const onFour = (pace: number, wide: number) => (body: Body, time: number): void => {
  const wag = body.value('wag');
  body.set('tail', -0.35 * wag, wide * Math.sin((time + body.beat) * pace) * (0.12 + wag), 0);
  body.set('neck', 0.75 * body.value('three'), 0, 0);
};

/** "That was not it", without hands: the head to one side, and once from left to right. */
function shakeHead({ g, t }: Moment, k = 1): void {
  const up = rise(t, 0, 0.35) * k;
  g.tip = -0.28 * up - 0.03 * wave(t, 1.6);
  g.shake = 0.26 * wave(t, 5) * span(t, 0.3, 0.6, 1.3, 1.7);
  g.sad = 0.6 * up;
  g.brow = 0.8 * up;
  g.nod = 0.08 * up;
}

/** Those on four legs sleep with a low head. */
function nap(m: Moment, low: number): void {
  doze(m, 0.2);
  m.g.three = low * rise(m.t, 0.2, 1.6);
}

// ------------------------------------------------------------------------------------- the chamois

const kamzik: Manner = {
  group: 'folkpeaks',
  tall: 2.4,
  cast: [{ model: 'kamzik', at: [0, 0], turn: -0.6 }],
  body: {
    loose: [['ear_l', 240, 0.5], ['ear_r', 240, 0.5], ['bag', 60, 0.9], ['hat', 260, 0.12]],
    breath: [0.4, 0.016],
    brisk: 1.3,
    letter: 0.8,
    neck: 1.3,
  },
  front: [-0.17, 0.6, 0.25],
  mail: 'head',
  extra: onFour(13, 0.35),
  moods: {
    wait(m) {
      const { g, t } = m;
      const c = t % 13;
      g.x = 0.012 * wave(t, 0.9);
      g.tilt = 0.02 * wave(t, 0.7);
      // The peaks! His head goes up, and he looks at them as if they were his.
      const proud = span(c, 1.2, 1.7, 4.4, 5);
      g.three = -0.3 * proud;
      g.nod = -0.18 * proud;
      g.shake = 0.5 * wave(c - 1.2, 1.1) * proud;
      g.attention = 1 - proud;
      g.smile = 0.3 * proud;
      // One hoof scratches on the stone.
      const paws = span(c, 6, 6.2, 8, 8.2);
      g.footL = 0.16 * Math.max(0, wave(c - 6, 7)) * paws;
      g.nod += 0.16 * paws;
      // He chews on a stalk that is not there any more.
      const chews = span(c, 8.8, 9.1, 12, 12.4);
      g.jaw = 0.22 * Math.max(0, wave(c, 9)) * chews;
      g.tip = 0.05 * wave(c, 4.5) * chews;
      g.wag = span(c, 10, 10.1, 10.7, 10.8);
    },
    greet(m) {
      const { g, t } = m;
      // Up on the hind legs, as chamois do, and a bow with the hat.
      const up = span(t, 0.1, 0.4, 0.7, 1);
      g.lean = -0.42 * up;
      g.footL = 0.3 * up;
      g.footR = 0.22 * up;
      const bow = span(t, 1.05, 1.35, 1.6, 2.1);
      g.three = 0.45 * bow;
      g.lean += 0.1 * bow;
      g.nod = 0.2 * bow;
      g.smile = 0.7 * span(t, 0.9, 1.3, 2, 2.7);
      g.wag = 1;
      g.perk = 1;
      g.brow = 1;
    },
    curious(m) {
      const { g, t } = m;
      peer(m);
      g.three = 0.18 * rise(t, 0, 0.4);
      g.lean = 0.06;
    },
    happy(m) {
      frisk(m, { high: 0.62, jumps: 4, long: 0.5, buck: 0.2 });
      inMouth(m);
    },
    sorry(m) {
      shakeHead(m);
      m.g.footR = 0.12 * leap(m.t, 1.5, 0.3);
    },
    sleep(m) {
      nap(m, 0.3);
    },
  },
};

// ----------------------------------------------------------------------------------- the St Bernard

/** He pants, and the tongue goes with it. */
function pant({ g, t }: Moment, k = 1): void {
  g.jaw = (0.42 + 0.12 * wave(t, 13)) * k;
  g.puff = 0.008 * wave(t, 13) * k;
}

const bernardyn: Manner = {
  group: 'folkpeaks',
  tall: 2.15,
  size: 1.07,
  cast: [{ model: 'bernardyn', at: [0, 0], turn: -0.6 }],
  body: {
    loose: [['ear_l', 130, 0.7], ['ear_r', 130, 0.7], ['tongue', 90, 0.7], ['bag', 80, 0.5], ['tail2', 60, 0.8]],
    breath: [0.3, 0.018],
    brisk: 0.85,
    neck: 1.3,
  },
  front: [-0.14, 0.84, 0.33],
  mail: 'head',
  extra: onFour(9, 0.6),
  rest: pant,
  moods: {
    wait(m) {
      const { g, t } = m;
      const c = t % 12;
      pant(m);
      g.wag = 0.45;
      g.x = 0.015 * wave(t, 0.8);
      // A sound from the mountains: he shuts his mouth and listens.
      const hears = span(c, 2.4, 2.6, 5.4, 5.8);
      g.jaw *= 1 - hears;
      g.wag *= 1 - hears;
      g.shake = 0.75 * hears;
      g.tip = -0.2 * span(c, 3.6, 3.9, 5.2, 5.6);
      g.perk = hears;
      g.brow = hears;
      g.attention = 1 - hears;
      g.three = -0.12 * hears;
      // It was only a marmot. A good shake from nose to tail.
      const shakes = span(c, 7.4, 7.6, 8.5, 8.8);
      g.shake += 0.4 * wave(c, 27) * shakes;
      g.twist = 0.14 * wave(c, 27, -1) * shakes;
      g.tilt = 0.06 * wave(c, 27, -2) * shakes;
      g.lids = shakes;
      g.smile = 0.6 * span(c, 8.8, 9.1, 11, 11.5);
      g.wag += 0.4 * span(c, 8.8, 9.1, 11, 11.5);
    },
    greet(m) {
      const { g, t } = m;
      pant(m, span(t, 1.4, 1.6, 9, 10));
      // Two barks, then the front goes down: come and play!
      for (const at of [0.12, 0.5]) {
        const bark = span(t, at, at + 0.07, at + 0.12, at + 0.24);
        g.jaw = Math.max(g.jaw, bark);
        g.nod -= 0.26 * bark;
        g.hop += 0.06 * leap(t, at, 0.22);
      }
      const play = span(t, 0.85, 1.15, 1.7, 2.2);
      g.lean = 0.24 * play;
      g.three = -0.3 * play;
      g.smile = 0.7 * span(t, 0.8, 1.1, 2.2, 3);
      g.wag = 1;
      g.brow = 1;
    },
    curious(m) {
      const { g, t } = m;
      peer(m);
      g.lean = 0.05;
      g.three = 0.14 * rise(t, 0, 0.4);
      g.nod = 0.05 * wave(t, 18) * span(t % 2.2, 0.2, 0.4, 1.2, 1.5);
      g.wag = 0.4;
    },
    happy(m) {
      frisk(m, { high: 0.3, jumps: 4, long: 0.52, buck: 0.1 });
      inMouth(m, 0.3);
    },
    sorry(m) {
      shakeHead(m);
      m.g.wag = 0.12;
    },
    sleep(m) {
      nap(m, 0.42);
    },
  },
};

// ---------------------------------------------------------------------------------------- the lynx

const rys: Manner = {
  group: 'folkpeaks',
  tall: 1.8,
  cast: [{ model: 'rys', at: [0, 0], turn: -0.6 }],
  body: {
    loose: [['ear_l', 300, 0.4], ['ear_r', 300, 0.4], ['scarf', 60, 0.8]],
    breath: [0.36, 0.018],
    brisk: 1.2,
    letter: 0.74,
    neck: 1.3,
  },
  front: [-0.08, 0.52, 0.24],
  mail: 'head',
  extra: onFour(5, 0.7),
  moods: {
    wait(m) {
      const { g, t } = m;
      const c = t % 14;
      g.x = 0.012 * wave(t, 0.8);
      g.wag = 0.25 + 0.75 * span(t % 3.7, 0, 0.1, 0.5, 0.7);
      // A cat has to stretch: the front down, the claws out, and a yawn.
      const long = span(c, 1.6, 2.4, 4.4, 5.1);
      g.lean = 0.26 * long;
      g.three = -0.25 * long;
      g.footL = -0.03 * long;
      g.jaw = 0.95 * span(c, 2.6, 3.2, 3.9, 4.4);
      g.lids = Math.max(0.5 * long, span(c, 2.5, 3.1, 4, 4.6));
      g.nod = -0.14 * long;
      g.attention = 1 - 0.7 * long;
      // Something moves in the snow.
      const hunts = span(c, 7.4, 7.6, 10.2, 10.6);
      g.wide = hunts;
      g.perk = hunts;
      g.squash = 0.05 * hunts;
      g.shake = 0.55 * hunts;
      g.nod += 0.12 * hunts;
      g.twist = 0.05 * wave(c, 9) * span(c, 9, 9.2, 10, 10.2);
      g.attention -= hunts * 0.8;
      // Slow blinking is how cats smile.
      g.lids = Math.max(g.lids, span(c, 11.4, 11.9, 12.4, 13));
      g.smile = 0.3 * span(c, 11.4, 11.9, 13, 13.6);
    },
    greet(m) {
      const { g, t } = m;
      // He rubs his cheek on the air in front of her.
      const rub = span(t, 0.1, 0.5, 1.6, 2.1);
      g.tip = 0.34 * wave(t, 4.2, -0.4) * rub;
      g.shake = 0.24 * wave(t, 4.2, 0.6) * rub;
      g.lean = 0.08 * rub;
      g.three = 0.1 * rub;
      g.lids = 0.9 * span(t, 0.4, 0.7, 1.3, 1.7);
      g.smile = 0.6 * span(t, 0.8, 1.2, 2.2, 2.9);
      g.wag = 1;
      g.jaw = 0.35 * span(t, 1.7, 1.85, 2.1, 2.4);
    },
    curious(m) {
      const { g, t } = m;
      peer(m);
      g.lean = 0.08;
      g.three = 0.16 * rise(t, 0, 0.4);
      // One paw asks whether it is alive.
      g.footR = 0.22 * span(t % 2.6, 1, 1.2, 1.4, 1.6);
    },
    happy(m) {
      frisk(m, { high: 0.66, jumps: 3, long: 0.58, buck: 0.22 });
      inMouth(m);
    },
    sorry(m) {
      shakeHead(m);
      m.g.perk = -0.8 * rise(m.t, 0, 0.3);
      m.g.wag = 0.1;
    },
    sleep(m) {
      nap(m, 0.38);
    },
  },
};

// ----------------------------------------------------------------------------------------- the cow

const stracena: Manner = {
  group: 'folkpeaks',
  tall: 3.0,
  cast: [{ model: 'stracena', at: [0, 0], turn: -0.6 }],
  body: {
    loose: [['ear_l', 90, 0.6], ['ear_r', 90, 0.6], ['bag', 40, 0.9], ['tail2', 40, 0.9]],
    breath: [0.24, 0.014],
    brisk: 0.75,
    letter: 1.15,
    neck: 1.3,
  },
  front: [-0.4, 0.98, 0.42],
  mail: 'head',
  extra(body, time) {
    onFour(2.6, 0.8)(body, time);
    // She grinds from side to side.
    const chew = body.value('one');
    const jaw = body.rig.joint('jaw').node;
    jaw.rotation.y = 0.12 * chew * Math.sin(time * 5.2);
    jaw.position.x = body.rig.joint('jaw').at.x + 0.035 * chew * Math.sin(time * 5.2);
  },
  moods: {
    wait(m) {
      const { g, t } = m;
      const c = t % 14;
      g.x = 0.02 * wave(t, 0.7);
      g.wag = 0.3 + 0.7 * span(t % 4.3, 0, 0.3, 1.2, 1.6);
      const chews = span(c, 0.2, 0.6, 7.6, 8);
      g.one = chews;
      g.jaw = (0.1 + 0.1 * wave(t, 10.4)) * chews;
      g.lids = 0.3 * chews;
      // A fly. An ear is enough, then she needs the whole head.
      const fly = span(c, 8.6, 8.7, 9.3, 9.5);
      g.perk = 1.6 * wave(c, 22) * fly;
      const shakes = span(c, 9.9, 10.1, 10.9, 11.2);
      g.shake = 0.32 * wave(c, 17) * shakes;
      g.tip = 0.14 * wave(c, 17, 1) * shakes;
      g.lids = Math.max(g.lids, shakes);
      g.smile = 0.6 * span(c, 11.3, 11.8, 13.2, 13.8);
    },
    greet(m) {
      const { g, t } = m;
      // Moo!
      const moo = span(t, 0.15, 0.45, 1.3, 1.7);
      g.three = -0.3 * moo;
      g.nod = -0.32 * moo;
      g.jaw = 0.85 * moo;
      g.lids = 0.7 * moo;
      g.puff = 0.012 * span(t, 0, 0.2, 0.3, 1.4);
      g.smile = 0.75 * span(t, 1.5, 1.9, 2.6, 3.4);
      g.brow = 1;
      g.wag = 1;
      g.attention = 1 - 0.7 * moo;
    },
    curious(m) {
      const { g, t } = m;
      peer(m);
      g.lean = 0.03;
      g.three = 0.2 * rise(t, 0, 0.5);
      g.perk = 0.6;
    },
    happy(m) {
      frisk(m, { high: 0.3, jumps: 4, long: 0.56, buck: 0.09 });
      inMouth(m, 0.16);
      m.g.tears = rise(m.t, 3, 3.8);
    },
    sorry(m) {
      shakeHead(m);
    },
    sleep(m) {
      nap(m, 0.34);
    },
  },
};

// ---------------------------------------------------------------------------------------- the hare

/** He glides to and fro, the free leg in the air, the arms out. */
function glide({ g, t }: Moment, k = 1): void {
  const s = wave(t, 1.35);
  g.x += 0.2 * s * k;
  g.tilt += 0.1 * wave(t, 1.35, 1.57) * k;
  g.footL = 0.13 * Math.max(0, wave(t, 1.35, 1.57)) * k;
  g.footR = 0.13 * Math.max(0, -wave(t, 1.35, 1.57)) * k;
  for (const [hand, side] of [[g.left, 1], [g.right, -1]] as const) {
    hand.at.set(side * 0.3, 0.02 + 0.05 * side * wave(t, 1.35, 1.57) * k, 0.1);
    hand.turn.set(-0.3, side * 0.4, side * 1.0);
    hand.elbow.set(side * 0.3, -1, -0.3);
  }
}

const zajic: Manner = {
  group: 'folkpeaks',
  tall: 1.5,
  body: {
    trunk: [0, 0.01, 0.17, 0.26, 0.16],
    loose: [['ear_l', 110, 0.9], ['ear_r', 110, 0.9], ['scarf', 50, 1], ['tail', 200, 0.4]],
    breath: [0.5, 0.022],
    brisk: 1.5,
    letter: 0.62,
  },
  front: [0.04, 0.27, 0.12],
  high: [0.24, 0.42, 0.08],
  rest: glide,
  moods: {
    wait(m) {
      const { g, t } = m;
      const c = t % 12;
      // Skating looks easy, until the ice decides otherwise.
      const slips = span(c, 5, 5.1, 6.6, 7);
      glide(m, 1 - slips);
      g.tilt += 0.3 * wave(c, 13) * slips;
      g.lean = 0.2 * wave(c, 11, 1) * slips;
      g.footL += 0.16 * Math.max(0, wave(c, 13)) * slips;
      g.footR += 0.16 * Math.max(0, -wave(c, 13)) * slips;
      g.left.at.lerp({ x: 0.26, y: 0.2 + 0.1 * wave(c, 19), z: 0.08 }, slips);
      g.right.at.lerp({ x: -0.26, y: 0.2 - 0.1 * wave(c, 19), z: 0.08 }, slips);
      g.wide = slips;
      g.perk = slips;
      g.jaw = 0.5 * slips;
      g.attention = 1 - slips;
      // Nobody has seen that.
      const wipes = span(c, 7.2, 7.6, 8.8, 9.2);
      g.right.at.lerp(HARE_BROW, wipes);
      g.right.at.x += 0.04 * wave(c, 8) * wipes;
      g.right.turn.set(-2.1 * wipes, 0, 0);
      g.lids = 0.8 * span(c, 7.4, 7.7, 8.4, 8.8);
      g.smile = 0.6 * span(c, 8.4, 8.8, 10.6, 11.2);
    },
    greet(m) {
      const { g, t } = m;
      // A pirouette, then he waves.
      const turn = rise(t, 0.12, 0.95);
      g.spin = -Math.PI * 4 * turn * turn * (3 - 2 * turn);
      const thin = span(t, 0.1, 0.25, 0.8, 1);
      for (const [hand, side] of [[g.left, 1], [g.right, -1]] as const) {
        hand.at.lerp({ x: side * 0.05, y: 0.02, z: 0.2 }, thin);
        hand.turn.set(-1.4 * thin, 0, 0);
      }
      g.footR = 0.14 * thin;
      g.squash = -0.05 * thin;
      const later = { ...m, t: t - 0.95 };
      if (later.t > 0) waveHello(later, { x: 0.25, y: 0.3, z: 0.1 }, 0.05);
      g.perk = 1;
    },
    curious(m) {
      glide(m, 0.3);
      peer(m);
      m.g.left.at.lerp(HARE_CHIN, rise(m.t, 0.1, 0.4));
      m.g.left.turn.set(-1.7, 0, 0);
    },
    happy(m) {
      rejoice(m, { high: 0.62, jumps: 3, long: 0.52, spin: 2 });
      m.g.tears = rise(m.t, 2.4, 3.1);
    },
    sorry(m) {
      shrugOff(m);
      m.g.perk = -0.9 * rise(m.t, 0, 0.3);
    },
    sleep(m) {
      doze(m, 0.34);
      m.g.perk = -0.6 * rise(m.t, 0, 1);
    },
  },
};
const HARE_BROW = { x: -0.06, y: 0.56, z: 0.22 };
const HARE_CHIN = { x: 0.06, y: 0.24, z: 0.26 };

// -------------------------------------------------------------------------------------- the marmot

/** The lantern in his left hand, the other one on his belly. */
function byCandle({ g, t }: Moment): void {
  g.left.at.set(0.46, 0.0 + 0.01 * wave(t, 1.2), 0.36);
  g.left.turn.set(-0.9, 0.2, 0);
  g.left.elbow.set(1, -0.7, -0.2);
  g.right.at.set(-0.2, -0.16, 0.44);
  g.right.turn.set(-0.9, 0.9, 0);
  g.right.elbow.set(-1, -0.5, -0.1);
}

const svist: Manner = {
  group: 'folkpeaks',
  tall: 1.5,
  body: {
    trunk: [-0.12, 0.03, 0.42, 0.52, 0.4],
    loose: [['ear_l', 260, 0.4], ['ear_r', 260, 0.4], ['toy', 60, 0.9], ['hat', 200, 0.12], ['tail', 60, 0.4]],
    plumb: ['toy'],
    breath: [0.22, 0.03],
    brisk: 0.9,
    lids: -0.42,
    low: 0.7,
    letter: 0.76,
  },
  front: [0.02, 0.52, 0.2],
  high: [0.44, 0.56, 0.12],
  extra: (body, time) => {
    // The end of the cap goes up with every deep breath.
    const snores = body.value('one');
    body.set('hat2', 0.05 * Math.sin(time * 1.1 + body.beat), 0, 0.12 * Math.sin(time * 0.9 + body.beat) - 0.5 * snores);
  },
  rest: byCandle,
  moods: {
    wait(m) {
      const { g, t } = m;
      stand(m, 0.8);
      byCandle(m);
      const c = t % 13;
      // Do not fall asleep. Do not fall asl…
      const sinks = span(c, 0.6, 4.4, 4.5, 4.65);
      g.nod = 0.5 * sinks ** 2;
      g.lids = Math.min(1, 1.5 * sinks);
      g.lean = 0.1 * sinks;
      g.tilt += 0.1 * sinks;
      g.attention = 1 - sinks;
      g.left.at.y -= 0.12 * sinks;
      const wakes = span(c, 4.55, 4.7, 5.6, 6.4);
      g.lids -= 0.4 * wakes;
      g.wide = wakes;
      g.perk = wakes;
      g.hop = 0.05 * leap(c, 4.55, 0.22);
      g.brow = wakes;
      // A yawn as deep as his burrow.
      const yawn = span(c, 7.6, 8.4, 9.6, 10.2);
      g.jaw = yawn;
      g.lids = Math.max(g.lids, yawn);
      g.nod -= 0.24 * yawn;
      g.puff = 0.03 * yawn;
      g.right.at.lerp(YAWN, span(c, 7.8, 8.5, 9.6, 10.2));
      g.right.turn.x -= 1.1 * yawn;
      g.smile = 0.5 * span(c, 10.3, 10.7, 12, 12.6);
    },
    greet(m) {
      const { g, t } = m;
      stand(m, 0.5);
      byCandle(m);
      // Who is there? He lifts the lantern.
      const up = span(t, 0.05, 0.4, 1.8, 2.4);
      g.left.at.lerp(LIGHT, up);
      g.lids = -0.4 * up;
      g.wide = 0.7 * span(t, 0, 0.2, 0.7, 1);
      g.lean = 0.12 * span(t, 0.2, 0.5, 0.9, 1.2);
      g.smile = 0.8 * span(t, 0.9, 1.3, 2.4, 3.2);
      g.jaw = 0.5 * span(t, 1, 1.2, 1.9, 2.2) * (0.7 + 0.3 * wave(t, 11));
      g.brow = up;
    },
    curious(m) {
      byCandle(m);
      peer(m);
      m.g.left.at.lerp(LIGHT, 0.5 * rise(m.t, 0.1, 0.5));
      m.g.lids = -0.25;
    },
    happy(m) {
      rejoice(m, { high: 0.26, jumps: 2, long: 0.54 });
      const { g, t } = m;
      g.lids = -0.7 * (1 - rise(t, 1.6, 2.4));
      // With such a letter one sleeps best.
      const drowsy = rise(t, 5, 7.5);
      g.nod += 0.24 * drowsy;
      g.lids = Math.max(g.lids, drowsy);
      g.one = drowsy * (0.5 + 0.5 * wave(t, 1.4));
    },
    sorry(m) {
      byCandle(m);
      const { left } = m.g;
      const at = left.at.clone();
      shrugOff(m);
      left.at.copy(at);
      left.turn.set(-0.9, 0.2, 0);
    },
    sleep(m) {
      byCandle(m);
      doze(m, 0.34);
      m.g.one = rise(m.t, 1, 2) * (0.5 + 0.5 * wave(m.t, 1.4));
    },
  },
};
const YAWN = { x: -0.1, y: 0.34, z: 0.5 };
const LIGHT = { x: 0.44, y: 0.42, z: 0.4 };

// --------------------------------------------------------------------------------- the gamekeeper

/** The basket in his right hand, the stick in his left one. */
function onPatrol({ g, t }: Moment): void {
  g.right.at.set(-0.76, -0.52 + 0.008 * wave(t, 1.4), 0.26);
  g.right.turn.set(0, 0.2, 0);
  g.left.at.set(0.8, -0.58, 0.34);
  g.left.turn.set(-1.35, -0.15, 0);
  g.left.steady = 1;
  g.left.elbow.set(1, -0.5, -0.4);
}

const hajny: Manner = {
  group: 'folkpeaks',
  tall: 2.9,
  size: 1.08,
  body: {
    trunk: [-0.35, 0.02, 0.6, 0.85, 0.55],
    loose: [['toy', 60, 0.7], ['scarf', 90, 0.4]],
    plumb: ['toy'],
    breath: [0.25, 0.018],
    brisk: 0.85,
  },
  front: [0.04, 0.8, 0.28],
  high: [0.8, 0.95, 0.18],
  rest: onPatrol,
  moods: {
    wait(m) {
      const { g, t } = m;
      stand(m);
      onPatrol(m);
      const c = t % 13;
      // Hush. A deer? He listens with the whole head.
      const hears = span(c, 1.4, 1.9, 5, 5.6);
      g.shake = 0.6 * hears;
      g.tip = -0.18 * hears;
      g.lean = 0.08 * hears;
      g.brow = hears;
      g.attention = 1 - hears;
      g.lids = 0.3 * span(c, 2.6, 3, 4.6, 5);
      g.smile = 0.6 * span(c, 4.6, 5.2, 7.4, 8);
      g.nod = 0.1 * span(c, 5.4, 5.7, 6, 6.4);
      // The stick knocks on the ground: on we go. But where to?
      const knocks = span(c, 8.6, 8.7, 10, 10.1);
      g.left.at.y += 0.09 * Math.max(0, wave(c - 8.6, 9)) * knocks;
      g.nod += 0.05 * wave(c - 8.6, 9) * knocks;
      g.puff = 0.03 * span(c, 10.6, 11, 11.4, 12.2);
      g.jaw = 0.25 * span(c, 11.2, 11.4, 11.9, 12.4);
    },
    greet(m) {
      const { g, t } = m;
      stand(m, 0.6);
      onPatrol(m);
      // The stick goes up: good day!
      const up = span(t, 0.1, 0.45, 1.3, 1.8);
      g.left.at.lerp(HAIL, up);
      g.left.turn.z += 0.16 * wave(t, 8) * up;
      g.smile = 0.85 * span(t, 0.2, 0.6, 1.9, 2.8);
      g.jaw = 0.5 * span(t, 0.4, 0.6, 1.7, 2.1) * (0.65 + 0.35 * wave(t, 12));
      g.bow = 0.14 * span(t, 1.2, 1.5, 1.7, 2.2);
      g.brow = up;
      g.tip = 0.12 * up;
    },
    curious(m) {
      onPatrol(m);
      peer(m, 0.8);
    },
    happy(m) {
      rejoice(m, { high: 0.24, jumps: 3, long: 0.5 });
      m.g.tears = rise(m.t, 2.2, 3);
    },
    sorry(m) {
      onPatrol(m);
      const { left, right } = m.g;
      const [a, b] = [left.at.clone(), right.at.clone()];
      shrugOff(m);
      left.at.copy(a);
      right.at.copy(b);
      left.turn.set(-1.35, -0.15, 0);
      right.turn.set(0, 0.2, 0);
    },
    sleep(m) {
      onPatrol(m);
      doze(m, 0.36);
    },
  },
};
const HAIL = { x: 0.86, y: 0.1, z: 0.4 };

export const PEAKS: Partial<Record<FolkId, Manner>> = { zajic, hajny, kamzik, svist, bernardyn, rys, stracena };
