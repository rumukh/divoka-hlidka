import type { FolkId } from '../../round/types';
import { doze, frisk, type Manner, type Moment, peer, rejoice, shrugOff, stand, waveHello } from './folk-acts';
import { leap, rise, span, wave } from './folk-moves';

/** The habits of the folk of the town. */

// ------------------------------------------------------------------------------------- the baker

/** Both hands at the tray. */
function atTray({ g, t }: Moment): void {
  for (const [hand, s] of [[g.left, 1], [g.right, -1]] as const) {
    hand.at.set(s * 0.77, -0.14 + 0.012 * wave(t, 1.5), 0.96);
    hand.turn.set(-1.5, s * -0.12, 0);
    hand.steady = 1;
    hand.elbow.set(s, -0.55, -0.25);
  }
}

const pekarka: Manner = {
  group: 'folktown',
  tall: 3.2,
  body: {
    trunk: [-0.3, 0.02, 0.84, 1.0, 0.78],
    loose: [['hat', 160, 0.25]],
    breath: [0.27, 0.02],
    brisk: 0.8,
    letter: 1.05,
  },
  front: [0.06, 0.98, 0.33],
  high: [0.95, 0.95, 0.2],
  rest: atTray,
  moods: {
    wait(m) {
      const { g, t } = m;
      stand(m, 1.3);
      atTray(m);
      const c = t % 13;
      // How good they smell! Her nose goes from pretzel to pretzel.
      const sniff = span(c, 1.2, 1.8, 4.2, 4.8);
      g.nod = (0.24 - 0.03 * wave(t, 15)) * sniff;
      g.shake = 0.3 * wave(c, 1.6) * sniff;
      g.lids = 0.85 * sniff;
      g.lean = 0.07 * sniff;
      g.attention = 1 - sniff;
      g.smile = 0.5 * span(c, 2, 2.6, 6, 6.8);
      // With the back of her hand over the forehead. More flour.
      const wipe = span(c, 7.4, 8.0, 9.2, 9.8);
      g.right.at.lerp(FOREHEAD, wipe);
      g.right.at.x -= 0.09 * wave(c, 6) * wipe;
      g.right.turn.x -= 1.1 * wipe;
      g.tip += 0.1 * wipe;
      g.lids = Math.max(g.lids, 0.7 * wipe);
      g.puff = 0.02 * span(c, 9.6, 9.9, 10.4, 11);
      g.jaw = 0.3 * span(c, 9.7, 10, 10.5, 11);
    },
    greet(m) {
      const { g, t } = m;
      stand(m, 0.6);
      atTray(m);
      // Come in, take one: the tray goes to the guest.
      const offer = span(t, 0.15, 0.6, 1.5, 2.1);
      g.lean = 0.16 * offer;
      g.tip = 0.14 * offer;
      g.smile = 0.8 * span(t, 0.1, 0.5, 1.8, 2.6);
      g.jaw = 0.55 * span(t, 0.3, 0.5, 1.6, 2) * (0.65 + 0.35 * wave(t, 13));
      g.brow = offer;
      g.hop = 0.04 * Math.abs(wave(t, 8)) * span(t, 0, 0.1, 0.7, 0.8);
    },
    curious(m) {
      atTray(m);
      peer(m, 0.8);
    },
    happy(m) {
      rejoice(m, { high: 0.24, jumps: 3, long: 0.5, spin: 1 });
      m.g.squash *= 1.4;
      m.g.tears = rise(m.t, 2.2, 3);
    },
    sorry(m) {
      atTray(m);
      shrugOff(m, 0.7);
      // The tray stays level.
      for (const [hand, s] of [[m.g.left, 1], [m.g.right, -1]] as const) {
        hand.at.set(s * 0.77, -0.1, 0.96);
        hand.turn.set(-1.5, s * -0.12, 0);
      }
    },
    sleep(m) {
      atTray(m);
      doze(m, 0.34);
    },
  },
};
const FOREHEAD = { x: -0.3, y: 1.06, z: 0.52 };

// ----------------------------------------------------------------------------- the chimney sweep

/** The brush over her left shoulder, the right hand at the rope on her hip. */
function onRoof({ g, t }: Moment): void {
  g.left.at.set(0.31, 0.04 + 0.01 * wave(t, 1.8), 0.34);
  g.left.turn.set(-1.5, 0.25, 0);
  g.left.steady = 1;
  g.left.elbow.set(1, -0.6, -0.1);
  g.right.at.set(-0.4, -0.28, 0.12);
  g.right.turn.set(-0.5, 0.8, 0.4);
  g.right.elbow.set(-1, 0.1, -0.35);
}

const kominice: Manner = {
  group: 'folktown',
  tall: 3.1,
  body: {
    trunk: [-0.12, 0, 0.32, 0.6, 0.27],
    loose: [['scarf', 60, 0.8], ['bag', 70, 0.4]],
    breath: [0.36, 0.016],
    brisk: 1.25,
  },
  front: [0.12, 0.46, 0.24],
  high: [0.55, 0.95, 0.15],
  extra: (body) => {
    const off = body.value('one');
    body.set('hat', -0.35 * off, 0, 0.25 * off, -0.06 * off, 0.24 * off, 0.12 * off);
  },
  rest: onRoof,
  moods: {
    wait(m) {
      const { g, t } = m;
      stand(m, 1.6);
      onRoof(m);
      const c = t % 12;
      // Which chimney is next? She looks up to the roofs, a hand over her eyes.
      const look = span(c, 1.6, 2.1, 4.6, 5.1);
      g.right.at.lerp(VISOR, look);
      g.right.turn.set(-2.2 * look - 0.5 * (1 - look), 0.6 * look + 0.8 * (1 - look), 0.9 * look + 0.4 * (1 - look));
      g.nod = -0.3 * look;
      g.shake = 0.45 * wave(c - 1.6, 1.4) * look;
      g.attention = 1 - look;
      g.lids = 0.3 * look;
      // Her nose itches: now there is soot on it, too.
      const itch = span(c, 7, 7.4, 8.4, 8.8);
      g.right.at.lerp(NOSE, itch);
      g.right.at.x += 0.03 * wave(c, 17) * itch;
      g.right.turn.x -= 1.5 * itch;
      g.lids = Math.max(g.lids, 0.6 * itch);
      g.tip = 0.12 * itch;
      g.smile = 0.6 * span(c, 8.6, 9, 10.4, 11);
      g.shake += 0.3 * wave(c, 26) * span(c, 8.8, 8.9, 9.1, 9.25);
    },
    greet(m) {
      const { g, t } = m;
      stand(m, 0.6);
      onRoof(m);
      // The hat goes off, and she makes a bow.
      const off = span(t, 0.2, 0.5, 1.4, 1.8);
      g.right.at.lerp(HATBRIM, span(t, 0, 0.25, 1.6, 2));
      g.right.at.y += 0.2 * off;
      g.right.turn.set(-2.4, 0.4, -0.3);
      g.one = off;
      g.bow = 0.24 * span(t, 0.45, 0.75, 1.05, 1.4);
      g.smile = 0.8 * span(t, 0.2, 0.5, 1.8, 2.5);
      g.jaw = 0.4 * span(t, 0.9, 1.1, 1.7, 2);
      g.brow = off;
    },
    curious(m) {
      onRoof(m);
      peer(m);
      m.g.right.at.lerp(CHIN, rise(m.t, 0.1, 0.5));
      m.g.right.turn.set(-2, 0.3, 0);
    },
    happy(m) {
      rejoice(m, { high: 0.55, jumps: 3, long: 0.52 });
      m.g.one = 0.35 * m.g.perk;
    },
    sorry(m) {
      onRoof(m);
      shrugOff(m);
      m.g.left.at.set(0.31, 0.08, 0.34);
      m.g.left.turn.set(-1.5, 0.25, 0);
    },
    sleep(m) {
      onRoof(m);
      doze(m, 0.38);
      m.g.one = 0;
    },
  },
};
const VISOR = { x: -0.17, y: 0.98, z: 0.42 };
const NOSE = { x: -0.06, y: 0.8, z: 0.44 };
const HATBRIM = { x: -0.42, y: 1.12, z: 0.16 };
const CHIN = { x: -0.08, y: 0.5, z: 0.4 };

// ----------------------------------------------------------------------------------- the florist

/** The bunch on her left arm, the right hand at her skirt. */
function withFlowers({ g, t }: Moment): void {
  g.left.at.set(0.27, -0.09 + 0.01 * wave(t, 1.6), 0.33);
  g.left.turn.set(-1.45, 0.2, 0);
  g.left.steady = 1;
  g.left.elbow.set(1, -0.7, -0.2);
  g.right.at.set(-0.37, -0.42, 0.16);
  g.right.turn.set(-0.2, 0.3, -0.35);
}

const kvetinarka: Manner = {
  group: 'folktown',
  tall: 3.05,
  size: 1.05,
  body: {
    trunk: [-0.1, 0, 0.3, 0.55, 0.26],
    loose: [['hat', 170, 0.3], ['tail', 45, 0.7], ['toy', 120, 0.12]],
    breath: [0.32, 0.015],
  },
  front: [0.1, 0.46, 0.24],
  high: [0.52, 0.98, 0.14],
  extra: (body) => {
    body.set('hat', -0.22 * body.value('one'), 0, 0.1 * body.value('one'), 0, 0.03 * body.value('one'), 0);
  },
  rest: withFlowers,
  moods: {
    wait(m) {
      const { g, t } = m;
      stand(m, 1.4);
      withFlowers(m);
      const c = t % 13;
      // She dips her nose into the flowers and is somewhere else for a moment.
      const smell = span(c, 1.2, 1.9, 4.2, 4.9);
      g.left.at.y += 0.22 * smell;
      g.left.at.x -= 0.12 * smell;
      g.nod = 0.3 * smell;
      g.shake = 0.3 * smell;
      g.tip = -0.16 * smell;
      g.lids = smell;
      g.smile = 0.5 * span(c, 1.8, 2.4, 5.6, 6.4);
      g.puff = 0.02 * span(c, 1.6, 2.6, 2.8, 4.4);
      g.attention = 1 - smell;
      // One of them stands a little crooked.
      const tidy = span(c, 6.6, 7.1, 8.7, 9.2);
      g.right.at.lerp(BLOOM, tidy);
      g.right.at.y += 0.03 * wave(c, 8) * tidy;
      g.right.at.x += 0.02 * wave(c, 5) * tidy;
      g.right.turn.set(-1.7 * tidy - 0.2 * (1 - tidy), 0.5, -0.35 * (1 - tidy));
      g.shake += 0.26 * tidy;
      g.nod += 0.16 * tidy;
      g.attention -= 0.8 * tidy;
      // And the wind wants her hat.
      const gust = span(c, 10.2, 10.5, 11.6, 12);
      g.one = gust * (0.7 + 0.3 * wave(c, 21));
      g.right.at.lerp(STRAW, gust);
      g.right.turn.x -= 2 * gust;
      g.lids = Math.max(g.lids, 0.35 * gust);
    },
    greet(m) {
      const { g, t } = m;
      stand(m, 0.6);
      withFlowers(m);
      // A curtsy, the skirt held to the side.
      const down = span(t, 0.1, 0.5, 0.9, 1.4);
      g.squash = 0.05 * down;
      g.bow = 0.14 * down;
      g.tip = 0.16 * down;
      g.right.at.lerp(SKIRT, down);
      g.right.turn.z -= 0.5 * down;
      g.nod = 0.12 * down;
      g.smile = 0.75 * span(t, 0.2, 0.6, 1.8, 2.6);
      g.jaw = 0.4 * span(t, 0.9, 1.1, 1.8, 2.1) * (0.6 + 0.4 * wave(t, 13));
      g.brow = 1;
    },
    curious(m) {
      withFlowers(m);
      peer(m);
      m.g.right.at.lerp(CHEEK, rise(m.t, 0.1, 0.5));
      m.g.right.turn.set(-2.1, 0.4, 0);
    },
    happy(m) {
      rejoice(m, { high: 0.42, jumps: 3, long: 0.5 });
      m.g.tears = rise(m.t, 2.2, 3);
      m.g.one = 0.5 * m.g.perk;
    },
    sorry(m) {
      withFlowers(m);
      const { left } = m.g;
      const at = left.at.clone();
      shrugOff(m);
      left.at.copy(at);
      left.turn.set(-1.45, 0.2, 0);
    },
    sleep(m) {
      withFlowers(m);
      doze(m, 0.36);
    },
  },
};
const BLOOM = { x: 0.12, y: 0.36, z: 0.62 };
const STRAW = { x: -0.36, y: 1.06, z: 0.3 };
const SKIRT = { x: -0.6, y: -0.46, z: 0.12 };
const CHEEK = { x: -0.12, y: 0.62, z: 0.4 };

// -------------------------------------------------------------------------------- the bandmaster

/** The baton in his right hand, the left one on his belt. */
function onParade({ g }: Moment): void {
  g.right.at.set(-0.72, -0.08, 0.52);
  g.right.turn.set(-1.35, -0.2, 0);
  g.right.steady = 1;
  g.right.elbow.set(-1, -0.6, -0.2);
  g.left.at.set(0.6, -0.42, 0.3);
  g.left.turn.set(-0.6, -0.9, -0.4);
  g.left.elbow.set(1, 0.1, -0.4);
}

/** One bar in four: down, in, out, up. */
function conduct({ g, t }: Moment, k: number): void {
  const beat = (t * 1.9) % 4;
  const [a, b] = [BARS[Math.floor(beat)], BARS[(Math.floor(beat) + 1) % 4]] as readonly [readonly [number, number], readonly [number, number]];
  const f = beat % 1;
  const e = f * f * (3 - 2 * f);
  g.right.at.x += (a[0] + (b[0] - a[0]) * e) * k;
  g.right.at.y += (a[1] + (b[1] - a[1]) * e + 0.12 * Math.sin(f * Math.PI)) * k;
  g.right.turn.z += 0.5 * wave(t * 1.9, Math.PI / 2) * k;
  g.nod += 0.09 * Math.cos(f * Math.PI * 2) * k;
  g.squash += 0.018 * Math.cos(f * Math.PI * 2) * k;
  g.footL = 0.05 * Math.max(0, Math.cos(f * Math.PI * 2)) * k;
}
const BARS = [[0, -0.1], [0.24, 0.02], [-0.2, 0.05], [0, 0.42]] as const;

const kapelnik: Manner = {
  group: 'folktown',
  tall: 3.35,
  size: 0.97,
  body: {
    trunk: [-0.3, 0.02, 0.68, 0.9, 0.68],
    loose: [['plume', 60, 0.7], ['whisk_l', 240, 0.6], ['whisk_r', 240, 0.6]],
    breath: [0.26, 0.02],
    brisk: 0.9,
    letter: 1.05,
  },
  front: [0.12, 0.92, 0.3],
  high: [0.86, 1.0, 0.18],
  extra: (body) => {
    // The moustache goes up when he is glad.
    const up = 0.3 * body.value('one') + 0.22 * body.value('smile') + 0.1 * body.value('jaw');
    for (const [name, s] of [['whisk_l', 1], ['whisk_r', -1]] as const) body.rig.joint(name).node.rotation.z += s * up;
  },
  rest: onParade,
  moods: {
    wait(m) {
      const { g, t } = m;
      stand(m, 0.8);
      onParade(m);
      const c = t % 14;
      // The band plays only in his head, but there it plays well.
      const plays = span(c, 1, 1.5, 7.4, 7.9);
      conduct(m, plays);
      g.lids = 0.9 * span(c, 3.4, 3.9, 6.6, 7.1);
      g.smile = 0.35 * plays;
      g.attention = 1 - 0.6 * plays;
      g.shake = 0.12 * wave(t, 1.5) * plays;
      // He twirls the end of his moustache.
      const twirl = span(c, 9, 9.5, 11.6, 12.1);
      g.left.at.lerp(WHISKER, twirl);
      g.left.at.x += 0.025 * wave(c, 9) * twirl;
      g.left.at.y += 0.025 * wave(c, 9, 1.57) * twirl;
      g.left.turn.set(-2.1 * twirl - 0.6 * (1 - twirl), -0.9 * (1 - twirl), -0.4 * (1 - twirl));
      g.left.elbow.set(1, 0.1 - 0.6 * twirl, -0.4);
      g.one = twirl * (0.6 + 0.4 * wave(c, 9));
      g.brow = twirl;
      g.puff = 0.03 * span(c, 12, 12.4, 13, 13.6);
    },
    greet(m) {
      const { g, t } = m;
      onParade(m);
      // A salute, heels together, chest out.
      const up = span(t, 0.1, 0.35, 1.3, 1.7);
      g.left.at.lerp(PEAK, up);
      g.left.turn.set(-2.5 * up - 0.6 * (1 - up), -0.9 * (1 - up) + 0.3 * up, 1.0 * up - 0.4 * (1 - up));
      g.left.elbow.set(1, 0.1, 0);
      g.puff = 0.04 * up;
      g.lean = -0.06 * up;
      g.hop = 0.05 * leap(t, 0.1, 0.22);
      g.one = up;
      g.smile = 0.6 * span(t, 1, 1.4, 2, 2.6);
      g.jaw = 0.5 * span(t, 1.2, 1.4, 1.9, 2.2);
      g.brow = up;
    },
    curious(m) {
      onParade(m);
      peer(m, 0.7);
      m.g.left.at.lerp(WHISKER, rise(m.t, 0.1, 0.5));
      m.g.left.turn.set(-2.1, 0, 0);
      m.g.one = 0.5 + 0.5 * wave(m.t, 5);
    },
    happy(m) {
      rejoice(m, { high: 0.24, jumps: 4, long: 0.44 });
      m.g.squash *= 1.4;
      m.g.one = 1;
    },
    sorry(m) {
      onParade(m);
      shrugOff(m, 0.9);
      m.g.right.steady = 0.8;
      m.g.one = -0.8 * rise(m.t, 0, 0.4);
    },
    sleep(m) {
      onParade(m);
      doze(m, 0.32);
      // He snores, and the moustache flutters.
      m.g.one = 0.4 * Math.max(0, wave(m.t, 2.1)) * wave(m.t, 30);
    },
  },
};
const WHISKER = { x: 0.36, y: 0.84, z: 0.62 };
const PEAK = { x: 0.42, y: 1.16, z: 0.42 };

// --------------------------------------------------------------------------------- the astronomer

/** The telescope in his right arm, the left hand on his beard. */
function atNight({ g, t }: Moment): void {
  g.right.at.set(-0.36, -0.12 + 0.01 * wave(t, 1.5), 0.42);
  g.right.turn.set(-1.25, 0.35, 0);
  g.right.steady = 1;
  g.right.elbow.set(-1, -0.6, -0.3);
  g.left.at.set(0.5, -0.36, 0.26);
  g.left.turn.set(-0.4, -0.2, 0);
}

const hvezdar: Manner = {
  group: 'folktown',
  tall: 3.1,
  size: 1.07,
  body: {
    trunk: [-0.2, 0, 0.46, 0.8, 0.42],
    loose: [['scarf', 50, 0.7], ['bag', 50, 0.9]],
    breath: [0.26, 0.018],
    brisk: 0.85,
  },
  front: [0.08, 0.66, 0.26],
  high: [0.7, 1.05, 0.2],
  extra: (body) => {
    const slid = body.value('one');
    body.set('glasses', 0.14 * slid, 0, 0, 0, -0.05 * slid, 0.045 * slid);
  },
  rest: atNight,
  moods: {
    wait(m) {
      const { g, t } = m;
      stand(m);
      atNight(m);
      const c = t % 14;
      // There! He points at the sky and forgets everything else.
      const sees = span(c, 1.4, 1.9, 5.2, 5.8);
      g.left.at.lerp(HEAVEN, sees);
      g.left.turn.set(-2.75 * sees - 0.4 * (1 - sees), -0.2, -0.25 * sees);
      g.left.at.x += 0.03 * wave(c, 6) * sees;
      g.nod = -0.36 * sees;
      g.shake = 0.3 * sees;
      g.lean = -0.08 * sees;
      g.away.set(1.2 * sees, 3 * sees);
      g.attention = 1 - sees;
      g.wide = g.brow = sees;
      g.jaw = 0.6 * sees * (0.7 + 0.3 * wave(t, 8));
      // Then he thinks about it, a hand in his beard.
      const thinks = span(c, 7.2, 7.8, 11, 11.6);
      g.left.at.lerp(BEARD, thinks);
      g.left.at.y += 0.05 * wave(c, 3.6) * thinks;
      g.left.turn.set(-1.9 * thinks - 0.4 * (1 - thinks), 0.3 * thinks - 0.2 * (1 - thinks), 0);
      g.nod += 0.07 * wave(c, 3.6) * thinks + 0.06 * thinks;
      g.lids = 0.35 * thinks;
      g.tip = 0.12 * thinks;
      g.one = 0.8 * thinks;
    },
    greet(m) {
      const { g, t } = m;
      stand(m, 0.6);
      atNight(m);
      waveHello(m, { x: 0.68, y: 0.72, z: 0.24 }, 0.12);
      g.one = 0.8 * span(t, 0, 0.3, 0.8, 1.2);
      g.jaw *= 1.3;
    },
    curious(m) {
      const { g, t } = m;
      atNight(m);
      peer(m);
      // Over the glasses first, then through them.
      const over = 0.5 + 0.5 * wave(t, 1.5, -1.5);
      g.one = over;
      g.nod = 0.14 * over - 0.12 * (1 - over);
      g.left.at.lerp(RIM, rise(t, 0.1, 0.5));
      g.left.turn.set(-2.1, 0.2, 0);
    },
    happy(m) {
      rejoice(m, { high: 0.3, jumps: 2, long: 0.56 });
      m.g.tears = rise(m.t, 1.8, 2.6);
    },
    sorry(m) {
      atNight(m);
      shrugOff(m);
      m.g.right.steady = 0.8;
      m.g.one = 0.8;
    },
    sleep(m) {
      atNight(m);
      doze(m, 0.4);
      m.g.one = 1;
    },
  },
};
const HEAVEN = { x: 0.62, y: 1.12, z: 0.3 };
const BEARD = { x: 0.08, y: 0.32, z: 0.5 };
const RIM = { x: 0.24, y: 0.9, z: 0.46 };

// ------------------------------------------------------------------------------ the station master

/** The disc hangs down in his left hand, the whistle waits in the right one. */
function onPlatform({ g, t }: Moment): void {
  g.left.at.set(0.42, -0.24 + 0.008 * wave(t, 1.6), 0.4);
  g.left.turn.set(-1.35, -0.15, 0);
  g.left.steady = 1;
  g.left.elbow.set(1, -0.7, -0.2);
  g.right.at.set(-0.24, -0.1, 0.36);
  g.right.turn.set(-1.6, 0.6, 0);
  g.right.steady = 1;
  g.right.elbow.set(-1, -0.6, -0.2);
}

/** The whistle in his mouth: he blows. */
function blow({ g, t }: Moment, k: number): void {
  g.right.at.lerp(WHISTLE, k);
  g.right.turn.x -= 0.6 * k;
  g.puff += 0.035 * k;
  g.nod -= 0.1 * k;
  g.lids = Math.max(g.lids, 0.55 * k);
  g.brow += k;
  g.shake += 0.02 * wave(t, 60) * k;
}

const vypravci: Manner = {
  group: 'folktown',
  tall: 3.45,
  body: {
    trunk: [-0.2, 0, 0.36, 0.7, 0.32],
    loose: [['bag', 70, 0.4]],
    breath: [0.28, 0.014],
  },
  front: [0.12, 0.52, 0.25],
  high: [0.58, 1.05, 0.16],
  rest: onPlatform,
  moods: {
    wait(m) {
      const { g, t } = m;
      stand(m, 0.4);
      onPlatform(m);
      const c = t % 13;
      // Is the line free? To the left, to the right, like a machine.
      const line = span(c, 1, 1.2, 4.2, 4.5);
      g.shake = 0.85 * (span(c, 1, 1.25, 2.3, 2.55) - span(c, 2.7, 2.95, 4, 4.3));
      g.twist = 0.25 * g.shake;
      g.attention = 1 - line;
      g.lean = -0.04;
      // A whistle, the disc up, and down again.
      blow(m, span(c, 5.4, 5.8, 7.2, 7.6));
      const disc = span(c, 6, 6.3, 8.4, 8.9);
      g.left.at.lerp(GO, disc);
      g.footL = 0.06 * leap(c, 9, 0.2) + 0.06 * leap(c, 9.3, 0.2);
      g.smile = 0.5 * span(c, 8.6, 9, 10.6, 11.2);
    },
    greet(m) {
      const { g, t } = m;
      onPlatform(m);
      blow(m, span(t, 0.02, 0.2, 0.55, 0.75));
      const go = span(t, 0.35, 0.6, 1.4, 1.8);
      g.left.at.lerp(GO, go);
      g.left.turn.y += 0.5 * wave(t, 9) * go;
      g.bow = 0.16 * span(t, 0.8, 1.1, 1.3, 1.7);
      g.smile = 0.7 * span(t, 0.7, 1, 1.9, 2.6);
      g.jaw = 0.4 * span(t, 1.1, 1.3, 1.9, 2.2);
      g.brow = go;
    },
    curious(m) {
      onPlatform(m);
      peer(m, 0.9);
    },
    happy(m) {
      rejoice(m, { high: 0.32, jumps: 3, long: 0.5 });
      m.g.tears = rise(m.t, 2.4, 3.2);
    },
    sorry(m) {
      onPlatform(m);
      const { left } = m.g;
      const at = left.at.clone();
      shrugOff(m);
      left.at.copy(at);
      left.turn.set(-1.35, -0.15, 0);
      m.g.right.steady = 0.6;
    },
    sleep(m) {
      onPlatform(m);
      doze(m, 0.34);
    },
  },
};
const WHISTLE = { x: -0.06, y: 0.56, z: 0.46 };
const GO = { x: 0.66, y: 0.42, z: 0.4 };

// --------------------------------------------------------------------------------------- the stork

/** Storks stand on one leg. */
function onOneLeg({ g }: Moment, k = 1): void {
  g.footR = 0.42 * k;
  g.x = 0.07 * k;
  g.tilt = 0.05 * k;
}

/** Head on the back and a clattering beak: this is how storks say everything that matters. */
function clatter({ g, t }: Moment, k: number): void {
  g.nod -= 0.95 * k;
  g.jaw = Math.max(g.jaw, k * (0.35 + 0.35 * wave(t, 34)));
  g.attention *= 1 - k;
  g.two = Math.max(g.two, 0.35 * k);
}

const cap: Manner = {
  group: 'folktown',
  tall: 2.9,
  body: {
    loose: [['crest', 160, 0.6], ['tail', 80, 0.4], ['scarf', 60, 0.8], ['bag', 70, 0.4]],
    breath: [0.34, 0.015],
    letter: 0.95,
  },
  front: [-0.42, 1.0, 0],
  mail: 'head',
  extra: (body, time) => {
    const open = body.value('one');
    const beat = 0.5 * body.value('two') * Math.sin(time * 15);
    for (const [name, s] of [['wing_l', 1], ['wing_r', -1]] as const) body.set(name, 0, -s * 1.25 * open, s * (0.55 * open + beat * open + 0.12 * beat));
  },
  moods: {
    wait(m) {
      const { g, t } = m;
      stand(m, 0.7);
      const c = t % 13;
      onOneLeg(m, span(c, 0.4, 1.1, 7.2, 7.9));
      // She preens the feathers under her wing.
      const preen = span(c, 2, 2.7, 5, 5.6);
      g.shake = 1.05 * preen;
      g.nod = (0.5 + 0.09 * wave(c, 12)) * preen;
      g.one = 0.22 * preen;
      g.lids = 0.7 * preen;
      g.attention = 1 - preen;
      g.jaw = 0.12 * preen * Math.max(0, wave(c, 12));
      clatter(m, 0.8 * span(c, 9, 9.4, 10.6, 11.1));
    },
    greet(m) {
      const { g, t } = m;
      stand(m, 0.4);
      clatter(m, span(t, 0.1, 0.4, 1.2, 1.6));
      g.one = 0.5 * span(t, 0.1, 0.4, 1.2, 1.7);
      g.bow = 0.24 * span(t, 1.5, 1.9, 2.1, 2.6);
      g.smile = 0.6 * span(t, 1.5, 1.8, 2.4, 3);
      g.brow = 1;
    },
    curious(m) {
      const { g, t } = m;
      onOneLeg(m, 0.8 * rise(t, 0, 0.4));
      peer(m);
      g.reach = 0.08 * rise(t, 0, 0.4);
    },
    happy(m) {
      const { g, t } = m;
      frisk(m, { high: 0.45, jumps: 3, long: 0.56 });
      const wild = rise(t, 0.15, 0.4) * (1 - rise(t, 2, 2.6));
      g.one = wild;
      g.two = wild;
      g.jaw = 0;
      g.tears = rise(t, 2.6, 3.4);
    },
    sorry(m) {
      const { g, t } = m;
      stand(m, 0.6);
      const up = rise(t, 0, 0.35);
      g.tip = -0.28 * up;
      g.shake = 0.22 * wave(t, 5) * span(t, 0.3, 0.6, 1.3, 1.7);
      g.sad = 0.55 * up;
      g.one = 0.3 * span(t, 0.05, 0.35, 1.2, 1.7);
      g.brow = 0.6 * up;
    },
    sleep(m) {
      const { g, t } = m;
      doze(m, 0.2);
      onOneLeg(m, rise(t, 0.2, 1));
      // The beak lies on the breast.
      g.nod += 0.5 * rise(t, 0.2, 1.4);
    },
  },
};

export const TOWN: Partial<Record<FolkId, Manner>> = { pekarka, kvetinarka, kapelnik, cap, kominice, hvezdar, vypravci };
