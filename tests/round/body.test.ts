import { describe, expect, it } from 'vitest';

import { FixedTasks } from '../../src/dev/fixed-tasks';
import type { ChallengeSpec } from '../../src/game/types';
import { Bot } from '../../src/round/bot';
import { type Danger, gapTo } from '../../src/round/dangers';
import { Round, STEP } from '../../src/round/round';
import { arcs, block, bouncer, climb, cones, cover, deck, foe, glide, hollow, letter, part, side, stamp, steps, stones, stop, trail, trunk } from '../../src/round/rounds/kit';
import { type RoundDef, type RoundEvent, STAND_STILL, type Stretch, type Thing, type WalkInput } from '../../src/round/types';

/** Small places made for one question each: can she do what the scripts rely on, and does the bot find it out by itself? */

const sum: ChallengeSpec = { mechanic: 'pick', skills: ['calc.addsub'] };

const place = (stretches: readonly Stretch[], more: Partial<RoundDef> = {}): RoundDef => ({ id: 'oak', part: 'woods', name: { cs: '', en: '' }, motto: { cs: '', en: '' }, music: '', ambience: '', skills: [], par: 1000, swift: 60, stretches, ...more });
/** Things in the middle of a meadow. */
const meadow = (length: number, ...things: readonly (Thing | readonly Thing[])[]): RoundDef => place([part('meadow', length, { width: 12 }, ...things)]);

const make = (def: RoundDef): Round => new Round(def, new FixedTasks(), 'seed');

/** Does something for some seconds and returns what has happened. */
function act(round: Round, seconds: number, input: Partial<WalkInput> | ((t: number) => Partial<WalkInput>)): RoundEvent[] {
  for (let i = 0; i < Math.round(seconds / STEP); i++) round.step({ ...STAND_STILL, ...(typeof input === 'function' ? input(i * STEP) : input) });
  return round.events.splice(0);
}

/** Lets the bot walk to the end. */
function walk(def: RoundDef, options = {}, most = 200): Round {
  const round = make(def);
  const bot = new Bot(round, options);
  for (let i = 0; i < 60 * most && !round.finished; i++) bot.step();
  return round;
}

describe('running and jumping', () => {
  it('runs about 11.5 units in a second and stops quickly', () => {
    const round = make(meadow(200));
    act(round, 1, { y: 1 });
    const before = round.body.s;
    act(round, 1, { y: 1 });
    expect(round.body.s - before).toBeCloseTo(11.5, 1);
    act(round, 0.3, {});
    expect(Math.abs(round.body.vs)).toBeLessThan(0.1);
  });

  it('jumps higher the longer the button is held, but opens her skin only when she falls', () => {
    const high = (hold: number): number => {
      const round = make(meadow(200));
      let top = 0;
      for (let i = 0; i < 90; i++) {
        round.step({ ...STAND_STILL, jump: i === 2, hold: i >= 2 && i < 2 + hold * 60 });
        top = Math.max(top, round.body.y);
      }
      return top;
    };
    expect(high(0.05)).toBeLessThan(1.7);
    expect(high(0.6)).toBeGreaterThan(3.1);
    expect(high(0.6)).toBeLessThan(3.6);
  });

  it('forgives a jump that comes a moment after an edge or before the ground', () => {
    const late = make(place([part('edge', 80, { width: 12, gaps: [{ from: 20, to: 26, look: 'deep' }] })]));
    while (late.body.s < 20.6) late.step({ ...STAND_STILL, y: 1 });
    expect(late.body.mode).toBe('air');
    late.step({ ...STAND_STILL, y: 1, jump: true, hold: true });
    expect(late.body.vy).toBeGreaterThan(10);
    act(late, 1, { y: 1 });
    expect(late.falls).toBe(0);
    expect(late.body.s).toBeGreaterThan(26);
  });

  it('counts a glide once, also when the button is let go and pressed again on the way', () => {
    const fly = (button: (t: number) => boolean): Round => {
      const round = make(place([part('valley', 260, { width: 12, land: [[4, 0], [8, -40], [260, -40]] })]));
      Object.assign(round.body, { s: 9, y: 0, vs: 10, mode: 'air', on: null });
      act(round, 12, (t) => ({ y: 1, hold: button(t) }));
      return round;
    };
    const calm = fly(() => true);
    const nervous = fly((t) => t % 0.5 > 0.08);
    expect(calm.glided).toBeGreaterThan(60);
    expect(nervous.glided).toBeLessThan(calm.glided * 1.05);
    expect(nervous.points).toBeLessThan(calm.points * 1.6);
  });

  it('pays for the first jumps on a mushroom, not for ever', () => {
    const round = make(meadow(60, bouncer(10, 0, 1, 3, 'mushroom')));
    Object.assign(round.body, { s: 11.5, y: 4, mode: 'air', on: null });
    act(round, 8, {});
    const { points } = round;
    const events = act(round, 12, {});
    expect(events.filter((event) => event.type === 'jump' && event.bounce).length).toBeGreaterThan(5);
    expect(round.points).toBe(points);
  });

  describe('kind hands', () => {
    // A stone in the middle of a deep gap, 4 units long and 4 wide.
    const gap = place([part('gap', 90, { width: 12, gaps: [{ from: 20, to: 60, look: 'deep' }] }, block(40, 0, 0, 4, 4, 'rock'))]);
    const drop = (help: boolean, s: number, x: number, input: Partial<WalkInput> = {}): Round => {
      const round = new Round(gap, new FixedTasks(), 'seed', { help });
      Object.assign(round.body, { s, x, y: 3, vs: 0, vx: 0, vy: 0, mode: 'air', on: null });
      act(round, 1.2, input);
      return round;
    };

    it('carry whoever would miss the edge of a stone by a hair', () => {
      expect(drop(false, 37, 0).falls).toBe(1);
      expect(drop(true, 37, 0).body.mode).toBe('ground');
      expect(drop(true, 40, 2.9).body.mode).toBe('ground');
      // Too far away is too far away.
      expect(drop(true, 35.8, 0).falls).toBe(1);
    });

    it('never pull against what the player wants', () => {
      expect(drop(true, 37, 0, { y: -1 }).falls).toBe(1);
      const away = drop(true, 40, 2.6, { x: 1 });
      expect(away.falls).toBe(1);
    });

    it('wait a little longer for a late jump', () => {
      for (const help of [false, true]) {
        const round = new Round(gap, new FixedTasks(), 'seed', { help });
        while (round.body.mode === 'ground') round.step({ ...STAND_STILL, y: 1 });
        act(round, 0.16, { y: 1 });
        round.step({ ...STAND_STILL, y: 1, jump: true, hold: true });
        expect(round.body.vy > 10).toBe(help);
      }
    });

    it('keep her in the middle of a narrow beam', () => {
      const beam = place([part('beam', 90, { width: 12, gaps: [{ from: 10, to: 70, look: 'deep' }] }, block(39, 0, 0, 60, 1.2, 'beam'))]);
      for (const help of [false, true]) {
        const round = new Round(beam, new FixedTasks(), 'seed', { help });
        Object.assign(round.body, { s: 14, x: 0.7 });
        act(round, 1, { y: 1 });
        if (help) expect(Math.abs(round.body.x)).toBeLessThan(0.1);
        else expect(round.body.x).toBeCloseTo(0.7, 1);
      }
    });
  });

  it('never slips below the ground when she flies against a steep slope', () => {
    for (let i = 0; i < 24; i++) {
      const round = make(place([part('cliff', 120, { width: 12, land: [[40, 0], [52, -36], [120, -36]] })]));
      Object.assign(round.body, { s: 50, y: -10 - i * 0.35, mode: 'air', vs: -11, vy: -24 });
      act(round, 1.5, { y: -1 });
      expect(round.body.y).toBeGreaterThan(round.land.ground(round.body.s) - 0.3);
    }
  });

  it('comes back to where she stood when she falls into a gap, and loses only a few nuts', () => {
    const round = make(place([part('edge', 80, { width: 12, gaps: [{ from: 20, to: 40, look: 'water' }] })]));
    round.nuts = 20;
    const events = act(round, 4, (t) => ({ y: t < 2.4 ? 1 : 0 }));
    expect(events.some((e) => e.type === 'fall')).toBe(true);
    expect(events.some((e) => e.type === 'back')).toBe(true);
    expect(round.body.s).toBeGreaterThan(12);
    expect(round.body.s).toBeLessThan(20);
    expect(round.nuts).toBeGreaterThan(10);
  });

  it('is thrown up by a mushroom', () => {
    const round = make(meadow(100, bouncer(20, 0, 0.5, 7, 'mushroom')));
    let top = 0;
    act(round, 1.2, { y: 1 });
    for (let i = 0; i < 240; i++) {
      const s = round.body.s;
      round.step({ ...STAND_STILL, y: s < 20 ? 0.6 : 0 });
      top = Math.max(top, round.body.y);
    }
    expect(top).toBeGreaterThan(7);
  });
});

describe('climbing and gliding', () => {
  const tree = meadow(120, trunk(20, 0, 0.9, 14, 'birch'));

  it('runs up a trunk as soon as she runs into it, and stands on its top', () => {
    const round = make(tree);
    const events = act(round, 5, (t) => ({ y: round.body.y < 14 || t < 1 ? 1 : 0 }));
    expect(events.some((e) => e.type === 'climb' && e.on)).toBe(true);
    expect(round.body.y).toBeCloseTo(14, 1);
    expect(round.body.on?.kind).toBe('trunk');
  });

  it('glides about three and a half units for each unit of height', () => {
    const round = make(meadow(200, trunk(20, 0, 0.9, 14, 'birch')));
    act(round, 5, () => ({ y: round.body.y < 14 ? 1 : 0 }));
    const from = round.body.s;
    round.step({ ...STAND_STILL, y: 1, jump: true, hold: true });
    const events = act(round, 9, { y: 1, hold: true });
    const landed = events.find((e) => e.type === 'land');
    expect(landed).toBeDefined();
    const glided = round.farthest;
    expect(glided).toBeGreaterThan(36);
    expect(glided).toBeLessThan(62);
    expect(round.body.s).toBeGreaterThan(from + 36);
  });

  it('jumps off a trunk to where the child points', () => {
    const round = make(tree);
    act(round, 2.6, { y: 1 });
    expect(round.body.mode).toBe('climb');
    const x = round.body.x;
    round.step({ ...STAND_STILL, x: 1, jump: true, hold: true });
    act(round, 0.4, { x: 1 });
    expect(round.body.x).toBeGreaterThan(x + 3);
  });

  it('is not slowed down at the edge of a gap that she reaches a little too low', () => {
    const round = make(place([part('gap', 160, { width: 12, gaps: [{ from: 20, to: 60, look: 'deep' }] })]));
    Object.assign(round.body, { s: 59.9, y: -0.5, mode: 'air', vs: 11, vy: -4 });
    act(round, 0.4, { y: 1 });
    expect(round.body.s).toBeGreaterThan(63.6);
  });

  it('rides a water wheel to its top, and the bot does so without being told', () => {
    const [at, hub, radius] = [30, 9, 8];
    const paddles = Array.from({ length: 14 }, (_, i) => block(at, 0, hub, 2.8, 4, 'paddle', { thin: true, wheel: { radius, period: 14, phase: i / 14 } }));
    const way = trail(...[215, 245, 275, 305, 330, 352].map((a): [number, number, number] => [at + Math.sin((a * Math.PI) / 180) * radius, 0, hub + Math.cos((a * Math.PI) / 180) * radius]));
    const def = meadow(120, trail([4, 0, 0], [22, 0, 0]), paddles, way, trail([40, 0, 14], [60, 0, 0], [110, 0, 0]));
    const round = make(def);
    const bot = new Bot(round);
    let top = 0;
    for (let i = 0; i < 60 * 60 && !round.finished; i++) {
      bot.step();
      if (round.body.mode === 'ground') top = Math.max(top, round.body.y);
    }
    expect(round.finished).toBe(true);
    expect(top).toBeGreaterThan(hub + radius - 1);
    expect(bot.skipped).toEqual([]);
  });

  it('is carried up by rising air', () => {
    const round = make(meadow(200, trunk(20, 0, 0.9, 8, 'birch'), { kind: 'draft', at: 30, long: 14, x: 0, wide: 10, y: 0, tall: 20, lift: 6, look: 'warm' }));
    act(round, 4, () => ({ y: round.body.y < 8 ? 1 : 0 }));
    let top = 0;
    round.step({ ...STAND_STILL, y: 1, jump: true, hold: true });
    for (let i = 0; i < 240; i++) {
      round.step({ ...STAND_STILL, y: round.body.s < 36 ? 1 : 0, x: round.body.s < 36 ? 0 : Math.sin(i / 20), hold: true });
      top = Math.max(top, round.body.y);
    }
    expect(top).toBeGreaterThan(13);
  });

  it('is not carried by air that still sleeps, only after its signal', () => {
    const round = make(meadow(120, { kind: 'switch', at: 20, x: 0, y: 0.6, signal: 'wake', look: 'bell', touch: true }, { kind: 'draft', at: 26, long: 12, x: 0, wide: 10, y: 0, tall: 16, lift: 8, look: 'aurora', signal: 'wake' }));
    const lift = (): number => round.around.lift(32, 0, 3, round.clock);
    expect(lift()).toBe(0);
    const events = act(round, 1.8, { y: 1 });
    expect(events.some((e) => e.type === 'signal')).toBe(true);
    expect(lift()).toBe(8);
  });
});

describe('hunters', () => {
  it('sees her in front of him, grows sure, throws a net and catches her', () => {
    const round = make(meadow(120, foe('nimrod', [40, 0])));
    act(round, 2.2, { y: 1 });
    const events = act(round, 6, {});
    expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(['notice', 'seen', 'net', 'caught', 'free']));
    expect(round.caught).toBe(1);
    expect(round.held).toBe(0);
  });

  it('does not see her in a heap of leaves', () => {
    const round = make(meadow(120, foe('nimrod', [40, 0]), cover(18, 0, 'leaves', 6, 6)));
    act(round, 1.6, () => ({ y: round.body.s < 21 ? 1 : 0 }));
    expect(round.hidden).toBe(true);
    const events = act(round, 6, {});
    expect(events.some((e) => e.type === 'seen' || e.type === 'caught')).toBe(false);
  });

  it('sits down when a cone hits his hat, and the dog brings it back', () => {
    for (const who of ['pytlik', 'burt'] as const) {
      const round = make(meadow(120, foe(who, [30, 0])));
      act(round, 0.5, { y: 1 });
      const events = act(round, 1.4, (t) => ({ throw: t === 0 }));
      expect(events.some((e) => e.type === (who === 'burt' ? 'fetch' : 'dizzy'))).toBe(true);
      expect(round.dizzy).toBe(1);
    }
  });

  it('leaves her alone while she solves a task', () => {
    const round = make(place([part('a', 40, { width: 12 }, foe('burt', [30, 0], [36, 0])), stop('b', 'jezek', sum)]));
    round.body.s = 52;
    act(round, 1, { y: 1 });
    expect(round.challenge).not.toBeNull();
    act(round, 20, {});
    expect(round.caught).toBe(0);
  });
});

describe('dangers', () => {
  it('lets a snowball grow on its way: it reaches her head only at the end', () => {
    const ball = (at: number): number => {
      const round = make(meadow(80, { kind: 'danger', at: 60, x: 0, look: 'snowball', shape: 'ball', size: 2, run: { s: -50, speed: 10, every: 100, grow: 0.25 } }));
      const { land, dangers } = round.current;
      // Two units above the ground, right where it is at this moment.
      return gapTo(dangers[0] as Danger, at / 10, land, 60 - at, 0, 2);
    };
    expect(ball(2)).toBeGreaterThan(0.5);
    expect(ball(48)).toBeLessThan(0);
  });

  it('comes down a slanting belt: half-way it is half as high', () => {
    const { current, land } = make(meadow(80, { kind: 'danger', at: 50, x: 0, y: 11, look: 'suitcase', shape: 'ball', size: 1, run: { s: -20, y: -10, speed: 10, every: 100 } }));
    const [suitcase] = current.dangers as [Danger];
    expect(gapTo(suitcase, 1, land, 40, 0, 5.4)).toBeLessThan(0);
    expect(gapTo(suitcase, 1, land, 40, 0, 10.4)).toBeGreaterThan(2);
  });
});

describe('a cabin that a bell sends over an abyss', () => {
  const cabin = (): Round => {
    const round = make(place([part('gap', 160, { width: 12, gaps: [{ from: 20, to: 100, look: 'deep' }] }, block(26, 0, 0.1, 8, 8, 'cabin', { call: { signal: 'bell', s: 60, time: 6, again: true } }), { kind: 'switch', at: 26, x: 0, y: 0.8, signal: 'bell', look: 'cord', touch: true })]));
    Object.assign(round.body, { s: 26, x: 0, y: 0.1, on: round.land.solids[0] });
    return round;
  };

  it('does not leave her behind when she jumps on it', () => {
    const round = cabin();
    act(round, 3, {});
    const before = round.body.s;
    act(round, 0.3, (t) => ({ jump: t === 0 }));
    expect(round.body.mode).not.toBe('ground');
    // It drives 3 units in this time.
    expect(round.body.s - before).toBeGreaterThan(2);
    act(round, 1.5, {});
    expect(round.body.on).toBe(round.land.solids[0]);
  });

  it('waits for her at its place again after a fall', () => {
    const round = cabin();
    act(round, 3, {});
    const events = act(round, 6, () => ({ x: round.falls ? 0 : 1 }));
    expect(events.some((e) => e.type === 'back')).toBe(true);
    expect(round.land.solids[0]?.called).toBe(-1);
    expect(round.current.switches[0]?.rung).toBe(-1);
  });
});

describe('the country below something built', () => {
  it('stays down there behind the end of the way', () => {
    const { land } = make(place([part('terrace', 60, { width: 12, country: [[0, -20]], deck: 'terrace' }, trail([3, 0, 0], [50, 0, 0]))])).ways[0] as Round['ways'][number];
    const end = land.path.length;
    expect(land.country(end - 5)).toBeCloseTo(-20);
    expect(land.country(end)).toBeCloseTo(-20);
    expect(land.ground(end)).toBeCloseTo(0);
  });
});

describe('a turntable', () => {
  it('takes her along, to the right or to the left', () => {
    for (const flat of [1, -1] as const) {
      const round = make(meadow(120, block(40, 0, 1, 4, 4, 'table', { wheel: { radius: 8, period: 8, flat } })));
      Object.assign(round.body, { s: 48, x: 0, y: 1, on: round.land.solids[0] });
      act(round, 2, {});
      expect(round.body.s).toBeCloseTo(40, 0);
      expect(round.body.x).toBeCloseTo(8 * flat, 0);
      expect(round.body.y).toBeCloseTo(1, 2);
    }
  });
});

describe('the bot', () => {
  it('finds its way over stones, up trees, through the air and through a task', () => {
    const round = walk(
      place([
        part(
          'course',
          190,
          { width: 12, gaps: [{ from: 24, to: 50, look: 'water' }] },
          trail([4, 0, 0], [20, 0, 0]),
          stones([[28, 1, 0.2], [34, -1.5, 0.6], [40, 1, 1], [46, 0, 0.4]], 2.8, 'stone'),
          trail([53, 0, 0], [58, 0, 0]),
          steps(64, 4, { far: 5, high: 1.6, swing: 1.2, look: 'stump' }),
          block(88, 0, 6.4, 8, 6, 'rock', { tall: 8 }),
          trail(...arcs([[82, 0, 6.4], [88, 0, 6.4]])),
          trunk(100, 0, 0.9, 16, 'birch'),
          trail([93, 0, 6], [98, 0, 0.5]),
          climb(100, 0, 0.9, 0, 16),
          trail([100, 0, 16]),
          glide([102, 0, 16], [148, 0, 0]),
          trail([150, 0, 0], [186, 0, 0]),
        ),
        stop('end', 'jezek', sum),
      ]),
    );
    expect(round.finished).toBe(true);
    expect(round.falls).toBe(0);
    expect(round.answers).toBe(1);
  });

  it('reaches what lies beside the way when it is told to look around', () => {
    const def = place(
      [
        part(
          'meadow',
          110,
          { width: 14 },
          trail([4, 0, 0], [30, 0, 0]),
          side([30, 4, 0], [34, 7, 0]),
          trunk(38, 8, 0.8, 9, 'birch'),
          deck(40, 8, 9, 5, 4, 'nest'),
          side([36.6, 8, 0.6], [36.6, 8, 7.6], [40, 8, 9]),
          stamp(41, 8, 9),
          letter(52, -5, 7, true),
          cones(48, 0),
          side([46, 4, 0], [60, 0, 0], [68, -7, 0], [70, -8, 0]),
          hollow(70, -8, 0),
          trail([34, 0, 0], [106, 0, 0]),
        ),
      ],
      { secrets: [{ theme: 'hollow', stretches: [part('inside', 40, { width: 6 }, trail([3, 0, 0], [36, 0, 0]), letter(20, 0, 0))] }] },
    );
    const round = walk(def, { explore: true });
    expect(round.finished).toBe(true);
    expect(round.stamps).toBe(1);
    expect(round.letters).toBe(2);
    expect(round.secrets).toEqual([0]);
  });
});
