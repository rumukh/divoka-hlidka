import type { FolkId } from '../../round/types';
import { doze, type Manner, type Moment, peer, rejoice, shrugOff, stand, waveHello } from './folk-acts';
import { type Body, leap, rise, span, wave } from './folk-moves';

/** The habits of the folk of the forest. */

// ------------------------------------------------------------------------------- the postmaster

/** The stamp stands upright in his right hand, the left one lies on his bag. */
function onDuty({ g, t }: Moment): void {
  g.right.at.set(-0.5, -0.1, 0.5);
  g.right.turn.set(-1.0, 0.25, 0);
  g.right.steady = 1;
  g.left.at.set(0.6, -0.1, 0.5 + 0.01 * wave(t, 1.3));
  g.left.turn.set(0.1, 0.4, -0.3);
}

const razitko: Manner = {
  group: 'folkwoods',
  tall: 2.0,
  size: 1.07,
  body: {
    trunk: [-0.12, 0.04, 0.68, 0.7, 0.62],
    loose: [['ear_l', 260, 0.35], ['ear_r', 260, 0.35], ['tail', 60, 0.9], ['bag', 60, 0.35]],
    breath: [0.26, 0.02],
    brisk: 0.85,
  },
  front: [0.06, 0.82, 0.3],
  extra: (body) => {
    const slid = body.value('one');
    body.set('glasses', 0.16 * slid, 0, 0, 0, -0.045 * slid, 0.05 * slid);
  },
  rest: onDuty,
  moods: {
    wait(m) {
      const { g, t } = m;
      stand(m);
      onDuty(m);
      const c = t % 13;
      // The glasses slide down until he pushes them up again.
      const slide = rise(c, 0, 5.2) * (1 - rise(c, 6.0, 6.3));
      g.one = slide;
      const push = span(c, 5.2, 5.8, 6.4, 6.9);
      g.left.at.lerp(SPECTACLES, push);
      g.left.turn.set(-0.6 * push + 0.1, 0.4, -0.3);
      g.nod += 0.12 * slide - 0.16 * push;
      g.lids = 0.2 * slide;
      // Two stamps on something that only he sees. Order must be.
      for (const at of [9.0, 9.9]) {
        const up = span(c, at, at + 0.34, at + 0.42, at + 0.52);
        const hit = span(c, at + 0.42, at + 0.54, at + 0.62, at + 0.9);
        g.right.at.y += 0.42 * up - 0.12 * hit;
        g.right.at.z += 0.12 * up + 0.08 * hit;
        g.lean += 0.12 * hit - 0.05 * up;
        g.squash += 0.05 * hit;
        g.nod += 0.2 * hit;
        g.smile += 0.35 * hit;
      }
      const plate = span(c, 8.6, 9.0, 10.6, 11.2);
      g.left.at.lerp(PLATE, plate);
      g.left.turn.z += 1.4 * plate;
      g.nod += 0.22 * plate;
      g.attention = 1 - 0.8 * plate;
    },
    greet(m) {
      const { g, t } = m;
      stand(m, 0.6);
      onDuty(m);
      // He touches his eyeshade and bows.
      const touch = span(t, 0.05, 0.42, 1.0, 1.5);
      const bow = span(t, 0.35, 0.75, 1.0, 1.5);
      g.left.at.lerp(BRIM, touch);
      g.left.turn.set(-0.7 * touch, 0.4, -0.5 * touch);
      g.bow = 0.3 * bow;
      g.nod = 0.2 * bow;
      g.smile = 0.75 * span(t, 0.1, 0.5, 1.8, 2.6);
      g.brow = 0.6 * touch;
      g.jaw = 0.4 * span(t, 0.9, 1.1, 1.9, 2.2) * (0.6 + 0.4 * wave(t, 14));
    },
    curious(m) {
      const { g, t } = m;
      onDuty(m);
      peer(m);
      // One look over the glasses, one through them.
      const over = 0.5 + 0.5 * wave(t, 1.5, -1.5);
      g.one = over;
      g.nod = 0.16 * over - 0.14 * (1 - over);
      g.left.at.lerp(SPECTACLES, rise(t, 0.1, 0.5) * (1 - 0.3 * over));
      g.left.turn.set(-0.6, 0.4, -0.3);
    },
    happy(m) {
      rejoice(m, { high: 0.3 });
      m.g.squash *= 1.3;
    },
    sorry(m) {
      onDuty(m);
      shrugOff(m);
      m.g.right.steady = 0.6;
      m.g.one = 0.7;
    },
    sleep(m) {
      onDuty(m);
      doze(m);
      m.g.one = 1;
    },
  },
};

// -------------------------------------------------------------------------------- the hedgehog

/** The basket on his right arm, the left hand on his bag. */
function shopping({ g, t }: Moment): void {
  g.right.at.set(-0.37, 0.0, 0.34);
  g.right.turn.set(0, 0.2, 0);
  g.left.at.set(0.36, -0.1, 0.3 + 0.012 * wave(t, 1.7));
}

const jezek: Manner = {
  group: 'folkwoods',
  tall: 1.38,
  body: {
    trunk: [-0.08, 0.05, 0.4, 0.46, 0.42],
    loose: [['ear_l', 300, 0.5], ['ear_r', 300, 0.5], ['toy', 70, 1.1], ['scarf', 60, 0.9], ['bag', 80, 0.4]],
    plumb: ['toy'],
    breath: [0.42, 0.024],
    brisk: 1.2,
    letter: 0.72,
  },
  front: [-0.02, 0.52, 0.2],
  high: [0.52, 0.56, 0.12],
  rest: shopping,
  moods: {
    wait(m) {
      const { g, t } = m;
      stand(m);
      shopping(m);
      const c = t % 11;
      // He sniffs the air: somebody is coming.
      const sniff = span(c, 1.6, 2.0, 3.6, 4.0);
      g.nod = (-0.24 - 0.045 * wave(t, 19)) * sniff;
      g.shake = 0.22 * wave(t, 2.2) * sniff;
      g.lids = 0.25 * sniff;
      // Are all the apples still there? One, two, three.
      const count = span(c, 5.6, 6.1, 8.2, 8.7);
      g.shake -= 0.55 * count;
      g.nod += (0.34 + 0.07 * wave(c - 6.1, 9)) * count;
      g.attention = 1 - count;
      g.right.at.y += 0.05 * count;
      g.left.at.lerp(COUNTING, count);
      g.left.at.y += 0.03 * wave(c - 6.1, 9) * count;
      g.left.turn.set(-0.8 * count, 0, 0);
      // A shiver runs through all his spines.
      g.puff = 0.03 * span(c, 9.4, 9.5, 9.8, 10.1) * wave(t, 40);
      g.smile = 0.4 * span(c, 8.6, 9.0, 10.2, 10.8);
    },
    greet(m) {
      const { g, t } = m;
      stand(m, 0.6);
      shopping(m);
      waveHello(m, HELLO, 0.07);
      g.hop = 0.07 * Math.abs(wave(t, 9)) * span(t, 0, 0.1, 0.65, 0.7);
    },
    curious(m) {
      shopping(m);
      peer(m);
      m.g.nod = -0.06 * wave(m.t, 17) * span(m.t % 2.4, 0, 0.2, 1, 1.3);
      m.g.left.at.lerp(CHIN, rise(m.t, 0.1, 0.5));
      m.g.left.turn.set(-1.4, 0, 0);
    },
    happy(m) {
      rejoice(m, { high: 0.42, jumps: 3, long: 0.44 });
      m.g.tears = rise(m.t, 2.2, 3);
    },
    sorry(m) {
      shopping(m);
      shrugOff(m);
      m.g.right.at.lerp(BASKET, 0.6);
    },
    sleep(m) {
      shopping(m);
      doze(m, 0.36);
    },
  },
};
const COUNTING = { x: 0.02, y: 0.08, z: 0.52 };
const HELLO = { x: 0.52, y: 0.42, z: 0.2 };
const CHIN = { x: 0.14, y: 0.22, z: 0.42 };
const BASKET = { x: -0.42, y: 0.02, z: 0.36 };

// ---------------------------------------------------------------------------------- the beaver

/** Plans in his right arm, the ruler in his left hand. */
function onSite({ g, t }: Moment): void {
  g.right.at.set(-0.42, -0.02, 0.42);
  g.right.turn.set(-1.1, 0.2, 0);
  g.right.steady = 1;
  g.left.at.set(0.6, -0.12 + 0.012 * wave(t, 1.6), 0.3);
  g.left.turn.set(-1.1, -0.2, 0);
  g.left.steady = 1;
  // A beaver shows his teeth.
  g.jaw = 0.34 + 0.05 * wave(t, 0.7);
}

const bobr: Manner = {
  group: 'folkwoods',
  tall: 1.66,
  body: {
    trunk: [-0.12, 0.03, 0.54, 0.58, 0.52],
    loose: [['ear_l', 280, 0.4], ['ear_r', 280, 0.4], ['tail', 50, 0.25], ['hat', 240, 0.12]],
    breath: [0.33, 0.022],
    letter: 0.85,
  },
  front: [-0.02, 0.62, 0.24],
  high: [0.62, 0.62, 0.14],
  extra: (body) => {
    const tail = body.rig.joint('tail').node;
    tail.rotation.z -= 0.5 * body.value('one');
  },
  rest: onSite,
  moods: {
    wait(m) {
      const { g, t } = m;
      stand(m);
      onSite(m);
      const c = t % 12;
      // He measures her with his thumb, one eye closed, as builders do.
      const aim = span(c, 1.5, 1.9, 3.9, 4.3);
      g.left.at.lerp(AIMED, aim);
      g.left.turn.z -= 0.9 * aim;
      g.tip = 0.16 * aim;
      g.lids = 0.45 * aim;
      g.sad = -0.4 * aim;
      // The number is written down in his head: he nods and counts.
      const reckon = span(c, 4.4, 4.8, 6.6, 7);
      g.away.set(0.6 * reckon, 1.6 * reckon);
      g.nod = (-0.14 + 0.06 * wave(c, 10)) * reckon;
      g.jaw = 0.2 * reckon * (0.5 + 0.5 * wave(c, 10));
      // And the tail beats on the ground: work begins.
      const beats = span(c, 8.4, 8.6, 10, 10.2);
      g.one = beats * Math.max(0, wave(c - 8.4, 11));
      g.squash = 0.03 * g.one;
      g.smile = 0.5 * beats;
    },
    greet(m) {
      const { g, t } = m;
      stand(m, 0.6);
      onSite(m);
      // Two fingers at the helmet.
      const up = span(t, 0.05, 0.4, 1.2, 1.7);
      g.left.at.lerp(HELMET, up);
      g.left.steady = 1 - up;
      g.left.turn.set(-1.1 + 0.6 * up, -0.2 + 0.5 * up, 0);
      g.nod = 0.14 * span(t, 0.4, 0.6, 0.8, 1.1);
      g.smile = 0.8 * span(t, 0.1, 0.5, 1.6, 2.3);
      g.jaw = 0.4 * span(t, 0.8, 1, 1.8, 2.1) * (0.6 + 0.4 * wave(t, 14));
      g.one = Math.max(0, wave(t, 11)) * span(t, 1, 1.1, 2, 2.2);
      g.brow = up;
    },
    curious(m) {
      const { g, t } = m;
      onSite(m);
      peer(m);
      g.left.at.lerp(AIMED, rise(t, 0.1, 0.5));
      g.left.turn.z = -1.2 * rise(t, 0.1, 0.5);
    },
    happy(m) {
      rejoice(m, { high: 0.36, jumps: 3, long: 0.46 });
      m.g.one = Math.max(0, wave(m.t, 12)) * rise(m.t, 1.8, 2.2);
    },
    sorry(m) {
      onSite(m);
      shrugOff(m, 0.8);
      m.g.left.steady = m.g.right.steady = 0.7;
    },
    sleep(m) {
      onSite(m);
      doze(m);
    },
  },
};
const AIMED = { x: 0.52, y: 0.16, z: 0.56 };
const HELMET = { x: 0.36, y: 0.78, z: 0.3 };

// ----------------------------------------------------------------------------------- the otter

/** One hand holds the pole of the net, the other one is on the hip. */
function ashore({ g, t }: Moment): void {
  g.left.at.set(0.46, 0.13 + 0.012 * wave(t, 1.6), 0.38);
  g.left.turn.set(-1.9, 0.5, 0.5);
  g.left.elbow.set(1, -0.8, -0.2);
  g.right.at.set(-0.33, -0.18, 0.12);
  g.right.turn.set(-0.5, 0.9, 0.5);
  g.right.elbow.set(-1, 0.05, -0.35);
}

const vydra: Manner = {
  group: 'folkwoods',
  tall: 1.76,
  body: {
    trunk: [-0.1, 0.02, 0.38, 0.56, 0.36],
    loose: [['ear_l', 280, 0.4], ['ear_r', 280, 0.4], ['tail', 40, 0.35], ['tail2', 34, 0.6], ['hat', 200, 0.12], ['toy', 60, 0.12]],
    breath: [0.38, 0.02],
    brisk: 1.15,
    letter: 0.8,
  },
  front: [0.0, 0.52, 0.22],
  high: [0.62, 0.66, 0.12],
  rest: ashore,
  moods: {
    wait(m) {
      const { g, t } = m;
      stand(m, 1.5);
      ashore(m);
      const c = t % 11;
      // She rubs her whiskers dry with the free hand.
      const rub = span(c, 1.8, 2.2, 4.2, 4.6);
      g.right.at.lerp(CHEEK, rub);
      g.right.at.y += 0.035 * wave(c, 12) * rub;
      g.right.at.z += 0.02 * wave(c, 12, 1.5) * rub;
      g.right.turn.set(-2.2 * rub - 0.5 * (1 - rub), 0.9 * (1 - rub), 0.5 * (1 - rub));
      g.right.elbow.set(-1, -0.6 * rub, -0.35);
      g.lids = 0.75 * rub;
      g.tip = -0.18 * rub + 0.06 * wave(c, 12) * rub;
      // Then she shakes off the last drops, from the nose to the tail.
      const shake = span(c, 6.8, 7, 7.7, 8);
      g.shake = 0.42 * wave(c, 34) * shake;
      g.twist = 0.2 * wave(c, 34, -1) * shake;
      g.lids = Math.max(g.lids, shake);
      g.smile = 0.7 * span(c, 8, 8.2, 9.4, 9.9);
      g.lean = -0.05 + 0.03 * wave(t, 0.8);
    },
    greet(m) {
      const { g, t } = m;
      stand(m, 0.6);
      ashore(m);
      // A sailor's greeting, with a wink.
      const up = span(t, 0.05, 0.35, 1.2, 1.6);
      g.right.at.lerp(CAP, up);
      g.right.turn.set(-0.5 - 0.6 * up, 0.9 - 1.5 * up, 0.5 + 0.2 * up);
      g.right.elbow.set(-1, 0.05 + 0.3 * up, -0.2);
      g.smile = 0.6 * span(t, 0.1, 0.4, 1.7, 2.3);
      g.jaw = 0.55 * span(t, 0.2, 0.4, 1.5, 1.9) * (0.75 + 0.25 * wave(t, 14));
      g.tip = 0.16 * up;
      g.lean = -0.1 * up;
    },
    curious(m) {
      const { g, t } = m;
      ashore(m);
      peer(m);
      g.right.at.lerp(BROW, rise(t, 0.1, 0.45));
      g.right.turn.set(-0.3, -0.9, 0.5);
      g.right.elbow.set(-1, 0.4, -0.2);
    },
    happy(m) {
      rejoice(m, { high: 0.5, jumps: 2, long: 0.56, spin: 2 });
    },
    sorry(m) {
      ashore(m);
      shrugOff(m);
      ashoreLeft(m, 0.75);
    },
    sleep(m) {
      ashore(m);
      doze(m);
    },
  },
};
/** She does not let go of the pole. */
function ashoreLeft({ g }: Moment, k: number): void {
  g.left.at.lerp(POLE, k);
  g.left.turn.set(-1.9 * k, 0.5 * k, 0.5);
}
const POLE = { x: 0.46, y: 0.13, z: 0.38 };
const CHEEK = { x: -0.18, y: 0.52, z: 0.36 };
const CAP = { x: -0.3, y: 0.76, z: 0.16 };
const BROW = { x: -0.2, y: 0.74, z: 0.34 };

// --------------------------------------------------------------------------- the tree frog lady

/** The barometer in her left hand, where she can read it. */
function forecast({ g, t }: Moment): void {
  g.left.at.set(0.2, -0.2 + 0.01 * wave(t, 1.8), 0.34);
  g.left.turn.set(-1.15, -0.25, 0);
  g.left.steady = 1;
  g.right.at.set(-0.3, -0.1, 0.18);
  g.right.turn.set(-0.4, 0.4, -0.2);
}

const rosnicka: Manner = {
  group: 'folkwoods',
  tall: 1.36,
  body: {
    trunk: [-0.1, 0.02, 0.27, 0.34, 0.25],
    loose: [['hat', 220, 0.2], ['scarf', 60, 0.9], ['bag', 80, 0.5]],
    breath: [0.5, 0.03],
    brisk: 1.3,
    letter: 0.68,
  },
  front: [-0.03, 0.4, 0.18],
  high: [0.42, 0.5, 0.1],
  rest: forecast,
  moods: {
    wait(m) {
      const { g, t } = m;
      stand(m, 1.2);
      forecast(m);
      const c = t % 11;
      // She taps on the glass, twice, and does not believe it.
      const tap = span(c, 1.4, 1.7, 3.2, 3.6);
      g.right.at.lerp(GLASS, tap);
      g.right.at.z += 0.05 * Math.max(0, wave(c, 15)) * tap;
      g.right.turn.set(-1.5 * tap - 0.4 * (1 - tap), 0.7 * tap + 0.4 * (1 - tap), -0.2);
      g.nod = 0.22 * tap;
      g.shake = -0.18 * tap;
      g.attention = 1 - 0.8 * tap;
      g.brow = 0.6 * tap;
      // Up to the sky: a drop? The hand is held out for it.
      const sky = span(c, 5, 5.4, 7.6, 8);
      g.nod -= 0.42 * sky;
      g.away.set(0, 3 * sky);
      g.right.at.lerp(RAIN, sky);
      g.right.turn.z -= 1.3 * sky;
      g.jaw = 0.2 * sky;
      // She croaks: the throat swells.
      const croak = span(c, 8.6, 8.8, 10, 10.2) * Math.max(0, wave(c - 8.6, 9));
      g.puff = 0.07 * croak;
      g.jaw += 0.35 * croak;
      g.reach = 0.03 * croak;
    },
    greet(m) {
      const { g, t } = m;
      forecast(m);
      // A curtsy, and one of her best jumps.
      const down = span(t, 0.1, 0.45, 0.7, 1);
      g.squash = 0.16 * down;
      g.bow = 0.26 * down;
      g.right.at.lerp(COAT, down);
      g.tip = 0.2 * down;
      g.hop = 0.45 * leap(t, 1.08, 0.5);
      g.jaw = 0.6 * span(t, 0.9, 1.1, 1.8, 2.2);
      g.smile = 0.8 * span(t, 0.2, 0.5, 1.8, 2.4);
      g.brow = 1;
    },
    curious(m) {
      const { g, t } = m;
      forecast(m);
      peer(m);
      // First at the letter, then at the barometer.
      const reads = wave(t, 1.8) < -0.2 ? 1 : 0;
      g.nod = 0.25 * reads;
      g.attention = 1 - 0.6 * reads;
      g.right.at.lerp(GLASS, 0.7);
    },
    happy(m) {
      // Nobody jumps higher.
      rejoice(m, { high: 0.85, jumps: 3, long: 0.58 });
      m.g.tears = rise(m.t, 2.4, 3.2);
    },
    sorry(m) {
      forecast(m);
      shrugOff(m, 0.9);
      m.g.left.steady = 0.8;
    },
    sleep(m) {
      forecast(m);
      doze(m, 0.34);
    },
  },
};
const GLASS = { x: 0.04, y: -0.06, z: 0.42 };
const RAIN = { x: -0.38, y: 0.12, z: 0.3 };
const COAT = { x: -0.42, y: -0.2, z: 0.12 };

const SPECTACLES = { x: 0.2, y: 0.62, z: 0.78 };
const BRIM = { x: 0.36, y: 0.98, z: 0.52 };
const PLATE = { x: -0.12, y: -0.02, z: 0.7 };

// ----------------------------------------------------------------------------------- the snail

/**
 * His eyes are at the ends of the feelers, and they do all the acting: `one` draws them in, `two` lets the left one hang with a heavy
 * lid, and they always lag behind a little. He has no brows; instead the lids open wide and the feelers stretch.
 */
function stalks(body: Body, time: number): void {
  const t = time + body.beat;
  const inside = body.value('one');
  const up = body.value('brow') * (1 - inside);
  for (const [name, s] of [['l', 1], ['r', -1]] as const) {
    const droop = s > 0 ? body.value('two') : 0;
    const x = 0.035 * Math.sin(t * 1.7 + s) - 0.3 * body.value('tilt') + 0.015 * s * inside;
    body.set(`tip_${name}`, 0.5 * droop, 0, -s * 0.3 * droop, x + s * 0.09 * droop, 0.05 * up - 0.15 * inside - 0.17 * droop + 0.03 * Math.sin(t * 2.3 + s * 2) - 0.25 * body.value('squash'), 0.02 * Math.sin(t * 1.9 - s) - 0.25 * body.value('lean') + 0.02 * inside);
  }
  body.rig.joint('lid_l').node.rotation.x += 0.62 * body.value('two') - 0.2 * up;
  body.rig.joint('lid_r').node.rotation.x -= 0.2 * up;
  body.set('goggles', -0.5 * body.value('three'), 0, 0, 0, 0.05 * body.value('three'), 0);
}

const snek: Manner = {
  group: 'folkwoods',
  tall: 1.12,
  // He stands a little sideways: his shell is the best of him.
  cast: [{ model: 'snek', at: [0, 0], turn: -0.62 }],
  body: { loose: [['shell', 120, 0.12], ['bag', 80, 0.5]], breath: [0.36, 0.02], letter: 0.62, neck: 1.25 },
  front: [-0.1, 0.4, 0],
  mail: 'head',
  extra: stalks,
  moods: {
    wait(m) {
      const { g, t } = m;
      const c = t % 13;
      // A racer has to warm up: to the left, to the right…
      const bends = span(c, 0.8, 1.2, 4.6, 5);
      g.tilt = 0.34 * wave(c - 0.8, 3.3) * bends;
      g.twist = 0.12 * wave(c - 0.8, 3.3) * bends;
      // …then ten press-ups, well, three.
      const press = span(c, 5.6, 5.9, 8.9, 9.2);
      g.bow = (0.3 - 0.3 * Math.cos((c - 5.9) * 6.28)) * press;
      g.squash = 0.1 * g.bow;
      g.lids = 0.35 * press * g.bow * 2;
      g.jaw = 0.4 * span(c, 9.2, 9.4, 10.6, 11) * (0.6 + 0.4 * wave(t, 9));
      g.puff = 0.03 * span(c, 9.2, 9.4, 10.6, 11) * wave(t, 9);
      // Goggles straight, and a look at the track.
      g.three = span(c, 11, 11.2, 11.7, 12);
      g.lean = -0.06 + 0.03 * wave(t, 1.1);
    },
    greet(m) {
      const { g, t } = m;
      // Off like a rocket, as far as a snail can, and back.
      const start = span(t, 0.05, 0.3, 0.42, 0.5);
      const dash = span(t, 0.45, 0.62, 1.5, 2.2);
      g.lean = -0.4 * start + 0.24 * span(t, 0.45, 0.55, 0.9, 1.2);
      g.z = -0.1 * start + 0.42 * dash;
      g.three = start;
      g.jaw = 0.8 * span(t, 0.45, 0.6, 1.5, 2);
      g.smile = 0.6 * span(t, 0.7, 0.9, 1.9, 2.4);
      g.tip = 0.2 * wave(t, 5) * dash;
      g.brow = 1;
    },
    curious(m) {
      const { g, t } = m;
      const on = rise(t, 0, 0.4);
      g.lean = 0.3 * on;
      g.reach = 0.05 * on;
      g.tip = 0.24 * on * (wave(t, 1.3) > 0 ? 1 : -1);
      g.wide = 0.6 * on;
      g.brow = on;
      g.two = 0.5 * on * Math.max(0, wave(t, 1.3));
    },
    happy(m) {
      const { g, t } = m;
      // A lap of honour, sideways like a racing car, then he strokes the letter with his cheek.
      const lap = rise(t, 0.35, 0.6) * (1 - rise(t, 2.05, 2.4));
      const a = smooth(rise(t, 0.4, 2.3)) * Math.PI * 4;
      g.letter = 1;
      g.x = 0.5 * Math.sin(a) * lap;
      g.z = 0.4 * (1 - Math.cos(a)) * lap * 0.7;
      g.spin = a;
      g.tilt = 0.26 * lap;
      g.jaw = 0.9 * (1 - rise(t, 2.2, 2.7)) * rise(t, 0, 0.2) + 0.2;
      g.three = Math.abs(wave(t, 9)) * lap;
      const calm = rise(t, 2.3, 2.8);
      g.smile = calm;
      g.tip = 0.22 * wave(t, 2.4) * calm;
      g.nod = 0.14 * calm;
      g.tilt += 0.12 * wave(t, 2.4, -0.5) * calm;
      g.tears = rise(t, 3, 3.6);
      g.hop = 0.16 * leap(t, 0.12, 0.3);
    },
    sorry(m) {
      const { g, t } = m;
      const up = rise(t, 0, 0.35);
      g.two = 0.9 * up * (1 - 0.5 * rise(t, 1.8, 2.4));
      g.tip = -0.24 * up;
      g.shake = 0.18 * wave(t, 5) * span(t, 0.3, 0.6, 1.2, 1.6);
      g.sad = 0.4 * up;
      g.squash = 0.06 * up;
    },
    sleep(m) {
      doze(m, 0.2);
      const { g, t } = m;
      // Nearly at home.
      g.one = rise(t, 0.4, 1.6);
      g.bow = 0.22 * rise(t, 0.4, 1.6);
      g.squash += 0.14 * rise(t, 0.4, 1.6);
    },
  },
};
const smooth = (k: number): number => k * k * (3 - 2 * k);

// ------------------------------------------------------------------------------- the three mice

/** Paws together in front, as one stands in front of the class. */
function goodPupil({ g, t }: Moment): void {
  for (const [hand, s] of [[g.left, 1], [g.right, -1]] as const) {
    hand.at.set(s * 0.035, -0.045 + 0.004 * wave(t, 2.1), 0.135);
    hand.turn.set(-1, s * 0.6, 0);
    hand.elbow.set(s, -0.7, -0.4);
  }
}

/** Number 0 stands in the middle, 1 on her right hand, 2 on her left. */
const mysky: Manner = {
  group: 'folkwoods',
  tall: 0.84,
  cast: [
    { model: 'mysky_b', at: [0, 0.12], turn: 0 },
    { model: 'mysky_a', at: [-0.36, -0.06], turn: 0.24 },
    { model: 'mysky_c', at: [0.36, -0.04], turn: -0.24 },
  ],
  body: {
    trunk: [-0.02, 0, 0.11, 0.17, 0.1],
    loose: [['ear_l', 220, 0.8], ['ear_r', 220, 0.8], ['tail', 50, 0.9], ['bag', 110, 0.4]],
    breath: [0.62, 0.025],
    brisk: 1.7,
    letter: 0.42,
  },
  front: [0.0, 0.2, 0.09],
  high: [0.17, 0.3, 0.06],
  rest: goodPupil,
  moods: {
    wait(m) {
      const { g, t, i } = m;
      stand(m, 0.5);
      goodPupil(m);
      const c = t % 10;
      // The one on the right pushes, the one in the middle falls against the third, and he pushes back.
      const there = [2.25, 2, 2.5][i] as number;
      const back = [4.35, 4.6, 4.1][i] as number;
      const push = span(c, there, there + 0.14, there + 0.3, there + 0.8);
      const pushed = span(c, back, back + 0.14, back + 0.3, back + 0.8);
      g.x += 0.085 * push - 0.085 * pushed;
      g.tilt += -0.3 * push + 0.3 * pushed;
      if (i === 1) reachOut(g, 1, push);
      if (i === 2) reachOut(g, -1, pushed);
      g.shake = i === 0 ? 0 : (i === 1 ? 0.7 : -0.7) * span(c, 1.5, 1.7, 5, 5.4);
      if (i === 0) g.shake = -0.7 * span(c, 2.5, 2.7, 3.9, 4.1) + 0.7 * span(c, 4.7, 4.9, 5.8, 6);
      g.jaw = 0.55 * Math.abs(wave(t, 13)) * span(c, there + 0.1, there + 0.3, there + 1.2, there + 1.5);
      g.smile = i === 0 ? 0 : 0.7 * span(c, 2.6, 2.9, 5.2, 5.8);
      g.sad = i === 0 ? -0.4 * span(c, 2.5, 2.7, 5.8, 6) : 0;
      g.attention = 1 - span(c, 1.5, 1.7, 5.8, 6.2);
      // Then all of them stand to attention.
      const good = span(c, 6.4, 6.6, 9.2, 9.8);
      g.lean = -0.06 * good;
      g.hop = 0.05 * leap(c, 6.35 + 0.06 * i, 0.2);
    },
    greet(m) {
      const { g, t, i } = m;
      stand(m, 0.4);
      goodPupil(m);
      // "Good morning, postwoman!"
      const lag = [0, 0.12, 0.24][i] as number;
      const up = span(t, 0.1 + lag, 0.35 + lag, 1.5, 1.9);
      const hand = i === 2 ? g.left : g.right;
      const s = i === 2 ? 1 : -1;
      hand.at.lerp({ x: s * 0.16, y: 0.24, z: 0.06 }, up);
      hand.at.x += 0.03 * wave(t, 14, i) * up;
      hand.turn.set(-2.3 * up, 0, s * (0.1 + 0.4 * wave(t, 14, i)) * up);
      g.hop = 0.12 * Math.max(0, wave(t, 11, -i * 1.1)) * span(t, 0, 0.1, 1.2, 1.4);
      g.jaw = 0.7 * Math.abs(wave(t, 9)) * span(t, 0.2, 0.3, 1.5, 1.7);
      g.smile = 0.7 * span(t, 0.3, 0.6, 1.7, 2.3);
      g.brow = 1;
      g.perk = 1;
    },
    curious(m) {
      goodPupil(m);
      peer(m);
      const { g, t, i } = m;
      // Everybody wants to be in front.
      const k = rise(t, 0.05 + 0.1 * i, 0.5 + 0.1 * i);
      g.z = 0.08 * k * (0.5 + 0.5 * wave(t, 3.1, i * 2.1));
      g.x += (i === 0 ? 0 : i === 1 ? 0.07 : -0.07) * k;
      g.hop = 0.06 * Math.max(0, wave(t, 8, i * 2)) * span(t, 0.5, 0.7, 1.6, 1.9);
    },
    happy(m) {
      const { g, t, i } = m;
      if (i === 0) {
        rejoice(m, { high: 0.3, jumps: 3, long: 0.36 });
        g.tears = rise(t, 2, 2.6);
        return;
      }
      // The others jump around her and squeeze themselves to her in the end.
      goodPupil(m);
      const s = i === 1 ? 1 : -1;
      const wild = rise(t, 0.3, 0.5) * (1 - rise(t, 1.9, 2.3));
      g.hop = 0.26 * Math.abs(wave(t, 8.5, i)) * wild;
      g.spin = s * Math.PI * 2 * smooth(rise(t, 0.6, 1.5));
      for (const [hand, side] of [[g.left, 1], [g.right, -1]] as const) {
        hand.at.lerp({ x: side * 0.17, y: 0.2 + 0.05 * wave(t, 17, side), z: 0.05 }, wild);
        hand.turn.set(-2 * wild, 0, side * -0.5 * wild);
      }
      g.jaw = 0.8 * (1 - rise(t, 2, 2.4)) + 0.15;
      g.wide = wild;
      g.perk = 1;
      const close = rise(t, 1.9, 2.4);
      g.x = 0.115 * s * close;
      g.z = 0.06 * close;
      g.tilt = -0.2 * s * close;
      g.shake = 0.5 * s * close;
      g.tip = -0.22 * s * close + 0.1 * wave(t, 2.4) * close;
      g.smile = close;
      reachOut(g, s, close * 0.8);
    },
    sorry(m) {
      goodPupil(m);
      const { g, t, i } = m;
      if (i === 0) shrugOff(m);
      else {
        // They look at each other: was it you?
        const s = i === 1 ? 1 : -1;
        g.shake = 0.75 * s * span(t, 0.2, 0.5, 1.4, 1.8) + 0.25 * wave(t, 8) * span(t, 1.6, 1.8, 2.4, 2.7);
        g.sad = 0.5;
        g.tip = -0.12 * s;
        g.brow = 0.7;
        g.attention = 1 - span(t, 0.2, 0.5, 1.4, 1.8);
      }
    },
    sleep(m) {
      goodPupil(m);
      const { g, t, i } = m;
      doze(m, 0.3);
      const s = i === 0 ? 0 : i === 1 ? 1 : -1;
      const k = rise(t, 0.5, 1.8);
      g.x = 0.08 * s * k;
      g.tilt = -0.2 * s * k;
      g.tip = -0.2 * s * k;
    },
  },
};

/** One arm goes out to the neighbour; `s` = 1: to the left. */
function reachOut(g: Moment['g'], s: number, k: number): void {
  const hand = s > 0 ? g.left : g.right;
  hand.at.lerp({ x: s * 0.24, y: 0.02, z: 0.1 }, k);
  hand.turn.set(-1.5 * k, 0, s * 1.2 * k);
}

// ------------------------------------------------------------------------------- the woodpecker

/** One wing on the lapel, the other one ready. */
function atWork({ g, t }: Moment): void {
  g.left.at.set(0.22, -0.18, 0.28);
  g.left.turn.set(-0.6, -0.5, 0);
  g.right.at.set(-0.24, -0.2 + 0.01 * wave(t, 1.7), 0.24);
  g.right.turn.set(-0.5, 0.4, 0);
  // From the front a long beak is only a dot: he looks at people sideways, as birds do.
  g.shake = wave(t, 0.45) > -0.3 ? -0.55 : 0.5;
}

/** He knocks as fast as only a woodpecker can. */
function knock(g: Moment['g'], t: number, k: number): void {
  g.nod += (0.2 + 0.24 * wave(t, 62)) * k;
  g.reach += 0.05 * Math.max(0, wave(t, 62)) * k;
  g.lean += 0.1 * k;
  g.lids = Math.max(g.lids, 0.5 * k);
  g.attention *= 1 - 0.7 * k;
}

const strakapoud: Manner = {
  group: 'folkwoods',
  tall: 1.5,
  body: {
    trunk: [-0.16, 0.02, 0.28, 0.42, 0.27],
    loose: [['crest', 200, 0.4], ['tail', 90, 0.3], ['scarf', 50, 0.7], ['bag', 80, 0.5]],
    breath: [0.42, 0.018],
    brisk: 1.6,
    letter: 0.78,
  },
  front: [-0.1, 0.42, 0.2],
  high: [0.5, 0.5, 0.1],
  rest: atWork,
  moods: {
    wait(m) {
      const { g, t } = m;
      stand(m, 0.8);
      atWork(m);
      const c = t % 12;
      // How is the patient? He listens, a little closer, and nods.
      const listen = span(c, 1.4, 1.8, 3.8, 4.2);
      g.right.at.lerp({ x: -0.06, y: -0.02, z: 0.46 }, listen);
      g.right.turn.x -= 0.9 * listen;
      g.lean = 0.12 * listen;
      g.tip = 0.34 * listen;
      g.lids = 0.4 * listen;
      g.nod = 0.09 * wave(c, 8) * span(c, 3, 3.2, 4, 4.3);
      // Knock, knock: is the wood healthy?
      knock(g, t, span(c, 5.4, 5.6, 6.2, 6.3));
      knock(g, t, span(c, 6.9, 7.1, 7.9, 8));
      g.jaw = 0.5 * span(c, 8.6, 8.8, 10, 10.3) * Math.abs(wave(t, 12));
      g.smile = 0.5 * span(c, 8.4, 8.8, 10.4, 11);
    },
    greet(m) {
      const { g, t } = m;
      atWork(m);
      knock(g, t, span(t, 0.1, 0.2, 0.62, 0.7));
      const bow = span(t, 0.9, 1.2, 1.5, 1.9);
      g.bow = 0.32 * bow;
      g.right.at.lerp({ x: -0.05, y: 0.02, z: 0.32 }, bow);
      g.left.at.lerp({ x: 0.42, y: -0.1, z: 0.05 }, bow);
      g.smile = 0.8 * span(t, 0.8, 1.1, 2, 2.5);
      g.jaw = 0.6 * span(t, 1.6, 1.8, 2.3, 2.6) * Math.abs(wave(t, 11));
    },
    curious(m) {
      const { g, t } = m;
      atWork(m);
      peer(m);
      g.right.at.lerp({ x: -0.06, y: -0.02, z: 0.48 }, rise(t, 0.1, 0.5));
      g.right.turn.x -= 0.9;
    },
    happy(m) {
      const { g, t } = m;
      rejoice(m, { high: 0.42, jumps: 2, long: 0.48 });
      // A drum roll for the sender.
      knock(g, t, 0.6 * span(t, 0.02, 0.08, 0.3, 0.36));
    },
    sorry(m) {
      atWork(m);
      shrugOff(m);
    },
    sleep(m) {
      atWork(m);
      doze(m);
    },
  },
};

// --------------------------------------------------------------------------------- the eagle owl

/** The book under his right wing. */
function lecture({ g, t }: Moment): void {
  g.right.at.set(-0.4, -0.2, 0.5);
  g.right.turn.set(-1, 0.35, 0);
  g.right.steady = 1;
  g.left.at.set(0.55, -0.26 + 0.01 * wave(t, 1.3), 0.26);
}

const vyr: Manner = {
  group: 'folkwoods',
  tall: 1.95,
  body: {
    trunk: [-0.18, 0.03, 0.56, 0.72, 0.5],
    loose: [['ear_l', 200, 0.4], ['ear_r', 200, 0.4], ['tassel', 26, 1.6], ['tail', 80, 0.2], ['bag', 70, 0.3]],
    breath: [0.24, 0.02],
    brisk: 0.85,
    lids: -0.72,
    letter: 1.05,
  },
  front: [-0.1, 0.72, 0.28],
  high: [0.85, 0.62, 0.15],
  extra: (body) => {
    const lifted = body.value('one');
    body.set('hat', -0.35 * lifted, 0, 0.25 * lifted, 0.05 * lifted, 0.24 * lifted, 0);
  },
  rest: lecture,
  moods: {
    wait(m) {
      const { g, t } = m;
      stand(m, 0.7);
      lecture(m);
      const c = t % 14;
      // What is behind him? He does not have to turn round for that.
      const round = span(c, 2, 3.1, 4.6, 5);
      g.shake = 2.75 * round;
      g.attention = 1 - span(c, 1.8, 2.1, 4.9, 5.2);
      // And then the head lies on its side, as owls do when they think.
      const side = span(c, 6.4, 7, 8.6, 9);
      g.tip = 0.85 * side;
      g.wide = 0.5 * side;
      // A raised finger: this is important.
      const point = span(c, 9.8, 10.2, 12, 12.4);
      g.left.at.lerp({ x: 0.55, y: 0.46, z: 0.42 }, point);
      g.left.at.y += 0.05 * wave(c, 7) * point;
      g.left.turn.set(-2.5 * point, 0, 0.2 * point);
      g.jaw = 0.7 * point * Math.abs(wave(t, 8));
      g.nod += 0.08 * wave(c, 7) * point;
      g.lids = 0.25 * (1 - side) * (1 - point);
    },
    greet(m) {
      const { g, t } = m;
      stand(m, 0.5);
      lecture(m);
      // He lifts his hat.
      const up = span(t, 0.1, 0.55, 1.3, 1.8);
      g.left.at.lerp({ x: 0.34, y: 0.86, z: 0.3 }, up);
      g.left.turn.set(-2.3 * up, 0, -0.4 * up);
      g.one = span(t, 0.45, 0.7, 1.2, 1.55);
      g.bow = 0.22 * span(t, 0.55, 0.85, 1.1, 1.5);
      g.smile = 0.6 * span(t, 0.3, 0.6, 1.8, 2.5);
      g.jaw = 0.5 * span(t, 1.4, 1.6, 2.2, 2.4) * Math.abs(wave(t, 9));
    },
    curious(m) {
      const { g, t } = m;
      lecture(m);
      peer(m);
      // Round to one side, and round to the other.
      g.tip = 0.75 * wave(t, 1.6) * rise(t, 0, 0.4);
      g.wide = 0.8;
    },
    happy(m) {
      const { g, t } = m;
      rejoice(m, { high: 0.26, jumps: 2, long: 0.54, spin: 0 });
      // Too dignified to spin: only his head does it.
      g.shake = Math.PI * 2 * smooth(rise(t, 0.45, 1.5));
      g.puff = 0.07 * rise(t, 0.1, 0.4) * (1 - rise(t, 1.6, 2.2));
      g.one = Math.abs(wave(t, 9)) * span(t, 0.4, 0.5, 1.4, 1.6);
      g.tears = rise(t, 2.6, 3.4);
    },
    sorry(m) {
      const { g } = m;
      lecture(m);
      shrugOff(m, 0.8);
      g.right.steady = 1;
      g.tip *= 1.6;
    },
    sleep(m) {
      lecture(m);
      doze(m, 0.3);
    },
  },
};

export const WOODS: Partial<Record<FolkId, Manner>> = { razitko, jezek, snek, mysky, bobr, rosnicka, vydra, strakapoud, vyr };
