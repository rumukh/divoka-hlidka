import { describe, expect, it } from 'vitest';

import { FlightPath } from '../../src/core/path';
import { FixedTasks } from '../../src/dev/fixed-tasks';
import { Bot, type BotOptions } from '../../src/game/bot';
import { Flight, type FlightOptions, STEP } from '../../src/game/flight';
import { LEVELS } from '../../src/game/levels';
import { mirrored, setUp } from '../../src/game/modes';
import { gapTo, jetAt } from '../../src/game/obstacles';
import { patrolOf } from '../../src/game/patrol';
import { type SkillId, subjectOf } from '../../src/learn';
import { combine, PLAIN } from '../../src/game/perks';
import { type Entity, type FlightEvent, type FlightInput, type HeroId, type LevelDef, NO_INPUT, type Section, type Spawn } from '../../src/game/types';

/** A level with nothing in it but what a test wants to see. */
const range = (spawn: Spawn[], more: Partial<Section> = {}, rest: Section[] = [], secrets: LevelDef['secrets'] = []): LevelDef => ({
  ...LEVELS.cave,
  sections: [{ zone: 'home', length: 400, width: 9, height: 5, spawn, ...more }, ...rest],
  secrets,
});

const start = (level: LevelDef, options: FlightOptions = {}): Flight => new Flight(level, new FixedTasks(), 'range', options);

/** Flies until the hero has come to `to`; `steer` decides every step. */
function fly(flight: Flight, to: number, steer: (f: Flight) => Partial<FlightInput> = () => ({})): FlightEvent[] {
  const events: FlightEvent[] = [];
  for (let i = 0; i < 60 * 90 && flight.s < to && !flight.finished; i++) {
    flight.step({ ...NO_INPUT, ...steer(flight) });
    events.push(...flight.events.splice(0));
  }
  return events;
}
const types = (events: FlightEvent[]): string[] => events.map((e) => e.type);
const towards = (f: Flight, x: number, y: number): Partial<FlightInput> => ({ x: (x - f.x) * 0.6, y: (y - f.y) * 0.6 });

function play(level: LevelDef, bot: BotOptions = {}, options: FlightOptions = {}, seed = 'range'): { flight: Flight; events: FlightEvent[] } {
  const flight = new Flight(level, new FixedTasks(), seed, options);
  const pilot = new Bot(flight, bot);
  const events: FlightEvent[] = [];
  for (let i = 0; i < 60 * 60 * 15 && !flight.finished; i++) {
    flight.step(pilot.next(STEP));
    events.push(...flight.events.splice(0));
  }
  return { flight, events };
}

describe('walls', () => {
  const wall: Spawn = { kind: 'wall', at: 100, look: 'rock', holes: [{ x: 4, y: 1, w: 2, h: 2 }] };

  it('let the hero through their opening and count a clean pass', () => {
    const flight = start(range([wall]));
    expect(types(fly(flight, 120, (f) => towards(f, 4, 1)))).toContain('pass');
    expect(flight.crashes).toBe(0);
  });

  it('stop him everywhere else, but never hold him', () => {
    const flight = start(range([wall]));
    const events = fly(flight, 130);
    expect(flight.crashes).toBe(1);
    expect(types(events).filter((x) => x === 'crash' || x === 'smash')).toEqual(['crash', 'smash']);
  });

  it('burst under a dash when they are brittle, and under turbo in any case', () => {
    const near = (f: Flight): boolean => f.s > 92 && f.s < 98;
    const brittle = start(range([{ ...wall, brittle: true } as Spawn]));
    fly(brittle, 130, (f) => ({ dash: near(f) }));
    expect([brittle.crashes, brittle.smashed]).toEqual([0, 1]);
    const solid = start(range([wall]));
    fly(solid, 130, (f) => ({ dash: near(f) }));
    expect([solid.crashes, solid.smashed]).toEqual([1, 0]);
    const turbo = start(range([wall]));
    turbo.charge = 1;
    fly(turbo, 130, (f) => ({ turbo: f.s > 60 }));
    expect([turbo.crashes, turbo.smashed]).toEqual([0, 1]);
  });
});

describe('things that move', () => {
  it('a rotor hits where its arms are at that moment', () => {
    const outcomes = new Set<boolean>();
    for (let k = 0; k < 12; k++) {
      const flight = start(range([{ kind: 'rotor', at: 100, x: 0, y: 0, arms: 2, long: 7, radius: 0.8, speed: 0.1, phase: k / 24, look: 'sail' }]));
      const e = flight.entities[0] as Entity;
      let nearest = Infinity;
      fly(flight, 106, (f) => {
        if (Math.abs(e.s - f.s) < e.radius * 0.6 + 0.6) nearest = Math.min(nearest, gapTo(e, f.x, f.y, f.now, 0.5));
        return towards(f, 4, 0);
      });
      expect(flight.crashes > 0, `phase ${k}`).toBe(nearest <= 0.5);
      outcomes.add(flight.crashes > 0);
    }
    expect(outcomes.size).toBe(2);
  });

  it('a jet warns before it bursts out and is harmless while it rests', () => {
    const jet = (phase: number): Flight => start(range([{ kind: 'jet', at: 100, radius: 2, period: 60, on: 30, phase, look: 'geyser' }]));
    const on = jet(0);
    fly(on, 110);
    expect(on.crashes).toBe(1);
    const off = jet(0.5);
    fly(off, 110);
    expect(off.crashes).toBe(0);
    const e = off.entities[0] as Entity;
    const waking = Array.from({ length: 600 }, (_, i) => jetAt(e, i * 0.1));
    expect(Math.max(...waking.filter((v) => v < 2))).toBeGreaterThan(0.85);
  });

  it('a rushing log comes to meet him, a crossing cart comes from the side; both are announced', () => {
    const log = start(range([{ kind: 'ball', at: 200, x: 0, y: 0, radius: 2, look: 'log', rush: 15 }]));
    const events = fly(log, 190);
    expect(types(events)).toContain('warn');
    expect(log.crashes).toBe(1);
    const cart = start(range([{ kind: 'ball', at: 150, x: 14, y: 0, radius: 2, look: 'cart', cross: { x: -14, time: 5, ahead: 60 } }]));
    let [first, last] = [NaN, NaN];
    fly(cart, 146, (f) => {
      const e = f.entities[0] as Entity;
      if (Number.isNaN(first)) first = e.x;
      last = e.x;
      return {};
    });
    expect(first).toBe(14);
    expect(last).toBeLessThan(4);
  });

  it('teeth can be passed while they are open, and not while they are shut', () => {
    const teeth = (phase: number): Flight =>
      start(
        range([
          { kind: 'post', at: 100, x: 0, radius: 2.2, top: -3, look: 'piston', move: { y: 2.6, period: 1000, phase } },
          { kind: 'post', at: 100, x: 0, radius: 2.2, bottom: 3, look: 'piston', move: { y: -2.6, period: 1000, phase } },
        ]),
      );
    const open = teeth(0.75);
    fly(open, 110);
    expect(open.crashes).toBe(0);
    const shut = teeth(0.25);
    fly(shut, 110);
    expect(shut.crashes).toBe(1);
  });

  it('wind pushes the hero, and he can hold against it', () => {
    const idle = start(range([], { wind: { x: 6 } }));
    fly(idle, 60);
    expect(idle.x).toBeGreaterThan(5);
    const firm = start(range([], { wind: { x: 6 } }));
    fly(firm, 60, (f) => towards(f, 0, 0));
    expect(Math.abs(firm.x)).toBeLessThan(1.5);
  });
});

describe('fine flying', () => {
  it('pays for passing very close', () => {
    const post: Spawn = { kind: 'post', at: 100, x: 3, radius: 1.5, look: 'pillar' };
    const near = start(range([post]));
    fly(near, 110, (f) => towards(f, 0.3, 0));
    expect([near.near, near.crashes]).toEqual([1, 0]);
    const far = start(range([post]));
    fly(far, 110, (f) => towards(f, -4, 0));
    expect(far.near).toBe(0);
  });

  it('pays for catching a whole swarm, but not for a part of it', () => {
    const bugs: Spawn = { kind: 'bugs', pattern: 'snake', at: 80, count: 6, size: 0.4 };
    const all = start(range([bugs]));
    const events = fly(all, 130);
    expect(all.bugs).toBe(6);
    expect(events.filter((e) => e.type === 'formation')).toHaveLength(1);
    const some = start(range([bugs]));
    fly(some, 130, (f) => (f.s > 92 ? towards(f, 8, 4) : {}));
    expect(some.bugs).toBeLessThan(6);
    expect(some.formations).toBe(0);
  });

  it('a golden mosquito keeps ahead of a lazy pilot and is caught by a determined one', () => {
    const level = range([{ kind: 'bugs', pattern: 'line', at: 80, count: 1, gold: true }], { length: 900 });
    const lazy = start(level);
    const gone = fly(lazy, 850);
    expect(gone.some((e) => e.type === 'gold' && !e.caught)).toBe(true);
    const keen = start(level);
    fly(keen, 850, (f) => {
      const e = f.entities[0] as Entity;
      return e.alive ? { ...towards(f, e.x, e.y), dash: e.s - f.s < 7 && Math.hypot(e.x - f.x, e.y - f.y) < 1.6 } : {};
    });
    expect(keen.gold).toBe(1);
  });
});

describe('shields', () => {
  it('take the first blow and come back with a solved task', () => {
    const level = range(
      [
        { kind: 'post', at: 90, x: 0, radius: 3, look: 'pillar' },
        { kind: 'post', at: 190, x: 0, radius: 3, look: 'pillar' },
      ],
      { length: 220 },
      [{ zone: 'home', length: 200, challenges: [{ mechanic: 'pick', skills: ['calc.addsub'] }] }],
    );
    const flight = start(level, { perks: combine({ shields: 1 }) });
    fly(flight, 120);
    expect([flight.crashes, flight.shields]).toEqual([0, 0]);
    fly(flight, 215);
    expect(flight.crashes).toBe(1);
    const bot = new Bot(flight, { think: 0.2 });
    while (flight.answers === 0) flight.step(bot.next(STEP));
    expect(flight.shields).toBe(1);
  });
});

describe('fights', () => {
  const fight = (attacks: NonNullable<Section['foe']>['attacks'], more: FlightOptions = {}): Flight => start(range([], { length: 900, foe: { who: 'bodec', attacks: attacks ?? [] } }), more);

  it('drops hit whoever does nothing, miss whoever moves, and fly back after a dash', () => {
    const idle = fight([{ at: 60, kind: 'aim', count: 3 }]);
    fly(idle, 300);
    expect(idle.stings).toBeGreaterThan(0);
    const quick = fight([{ at: 60, kind: 'aim', count: 3 }]);
    fly(quick, 300, (f) => ({ x: f.s < 60 ? 0 : f.s < 88 ? 1 : -1 }));
    expect(quick.stings).toBe(0);
    const dash = (f: Flight): Partial<FlightInput> => ({ dash: f.duel.shots.some((shot) => !shot.mine && shot.s - f.s < 7) });
    const parry = fight([{ at: 60, kind: 'aim', count: 1 }], { perks: { ...PLAIN, reflect: true } });
    const events = fly(parry, 300, dash);
    expect(parry.parries).toBe(1);
    expect(events).toContainEqual(expect.objectContaining({ type: 'parry', back: true }));
  });

  it('a curtain always leaves an opening within reach', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const level = range([], { length: 1200, width: 11, height: 6, foe: { who: 'kudla', attacks: [80, 200, 320, 440, 560, 680, 800].map((at) => ({ at, kind: 'curtain' as const })) } });
      const { flight } = play(level, {}, {}, seed);
      expect(flight.stings, seed).toBe(0);
    }
  });

  it('a charge can be dodged and be thrown back', () => {
    const idle = fight([{ at: 80, kind: 'charge' }]);
    fly(idle, 500);
    expect(idle.crashes).toBe(1);
    const dodge = fight([{ at: 80, kind: 'charge' }]);
    fly(dodge, 500, (f) => (f.duel.foe?.mode === 'charge' ? { x: 1 } : {}));
    expect(dodge.crashes).toBe(0);
    const brave = fight([{ at: 80, kind: 'charge' }]);
    const events = fly(brave, 500, (f) => ({ dash: f.duel.foe?.mode === 'charge' && f.duel.foe.ahead < 9 }));
    expect(events).toContainEqual(expect.objectContaining({ type: 'foe', phase: 'parried' }));
    expect(brave.crashes).toBe(0);
  });

  it('nothing flies while a task is on, and the last task beats the boss', () => {
    const level = range([], { length: 300, foe: { who: 'bodec', attacks: [{ at: 280, kind: 'spiral' }] } }, [
      { zone: 'home', length: 180, foe: { who: 'bodec' }, challenges: [{ mechanic: 'pick', skills: ['calc.addsub'], boss: true }] },
      { zone: 'home', length: 180, foe: { who: 'bodec' }, challenges: [{ mechanic: 'pick', skills: ['calc.addsub'], boss: true, final: true }] },
      { zone: 'home', length: 300 },
    ]);
    const flight = start(level);
    const bot = new Bot(flight, { think: 2 });
    const phases: string[] = [];
    let flying = 0;
    while (!flight.finished) {
      flight.step(bot.next(STEP));
      for (const e of flight.events.splice(0)) if (e.type === 'foe') phases.push(e.phase);
      if (flight.challenge) flying += flight.duel.shots.length;
    }
    expect(flying).toBe(0);
    expect(phases).toEqual(['enter', 'attack', 'hit', 'down']);
    expect(flight.foes).toBe(1);
    expect(flight.duel.foe).toBeNull();
  });

  it('ordinary shooters can be silenced by an echo', () => {
    const shooter = range([{ kind: 'bugs', pattern: 'line', at: 160, count: 1, x: 6, gun: true }]);
    expect(types(fly(start(shooter), 150))).toContain('shot');
    expect(types(fly(start(shooter), 150, (f) => ({ echo: f.s > 72 })))).not.toContain('shot');
  });
});

describe('races and chases', () => {
  const race = (pace: number): LevelDef => range([], { length: 700, race: { who: 'rezek', sections: 1, pace } }, [{ zone: 'home', length: 300 }]);

  it('are won by the faster bat, and nobody waits for the loser', () => {
    const slow = start(race(0.8));
    expect(fly(slow, 900)).toContainEqual({ type: 'race', who: 'rezek', phase: 'won' });
    expect(slow.races).toBe(1);
    const fast = start(race(1.4));
    expect(fly(fast, 900)).toContainEqual({ type: 'race', who: 'rezek', phase: 'lost' });
    expect(fast.races).toBe(0);
    expect(fast.finished).toBe(false);
  });

  it('whoever keeps going gets away, whoever crashes is caught and flies on', () => {
    const chase = (spawn: Spawn[]): LevelDef => range(spawn, { length: 700, chase: { look: 'flood', gap: 22, pace: 1 } }, [{ zone: 'home', length: 200 }]);
    const clean = start(chase([]));
    const events = fly(clean, 800);
    expect(clean.escapes).toBe(1);
    expect(events).toContainEqual({ type: 'chase', look: 'flood', phase: 'end', clean: true });
    const posts = [100, 150, 200, 250, 300].map((at): Spawn => ({ kind: 'post', at, x: 0, radius: 6, look: 'pillar' }));
    const clumsy = start(chase(posts));
    expect(fly(clumsy, 800)).toContainEqual({ type: 'chase', look: 'flood', phase: 'caught', clean: false });
    expect(clumsy.escapes).toBe(0);
  });
});

describe('secret passages', () => {
  const hidden = (needs?: 'dash'): LevelDef =>
    range([{ kind: 'door', at: 150, x: 3, y: 0, secret: 0, ...(needs ? { needs } : {}) }], { length: 500 }, [], [
      { theme: 'crystal', sections: [{ zone: 'secret', length: 200, spawn: [{ kind: 'bugs', pattern: 'line', at: 60, count: 1 }] }] },
    ]);

  it('open only after an echo, lead away and bring him back to where he left', () => {
    const blind = start(hidden());
    fly(blind, 170, (f) => towards(f, 3, 0));
    expect(blind.secrets).toEqual([]);
    const flight = start(hidden());
    const total = flight.bugsTotal;
    const events = fly(flight, 300, (f) => ({ ...(f.way === 0 ? towards(f, 3, 0) : {}), echo: f.time > 3 && f.time < 3.1 }));
    expect(events.filter((e) => e.type === 'door')).toEqual([
      { type: 'door', secret: 0, phase: 'enter' },
      { type: 'door', secret: 0, phase: 'leave' },
    ]);
    expect([flight.way, flight.secrets, flight.bugsTotal]).toEqual([0, [0], total + 1]);
    expect(flight.path).toBe(flight.ways[0]?.path);
  });

  it('some of them only with a dash', () => {
    const echo = (f: Flight): Partial<FlightInput> => ({ ...towards(f, 3, 0), echo: f.time > 3 && f.time < 3.1 });
    const soft = start(hidden('dash'));
    fly(soft, 170, echo);
    expect(soft.secrets).toEqual([]);
    const hard = start(hidden('dash'));
    for (let i = 0; i < 60 * 20 && hard.way === 0 && hard.s < 170; i++) hard.step({ ...NO_INPUT, ...echo(hard), dash: hard.s > 143 && hard.s < 150 });
    expect(hard.secrets).toEqual([0]);
  });
});

describe('a flight that was broken off', () => {
  it('goes on at the next part with everything won so far', () => {
    const flight = new Flight(LEVELS.rapids, new FixedTasks(), 'pause');
    const bot = new Bot(flight);
    while (flight.answers < 3 || flight.busy) flight.step(bot.next(STEP));
    const at = JSON.parse(JSON.stringify(flight.snapshot()));
    const again = new Flight(LEVELS.rapids, new FixedTasks(), 'pause', { from: at });
    expect(again.s).toBeGreaterThan(flight.s - 1);
    expect([again.answers, again.bugs, again.dust, again.gems]).toEqual([flight.answers, flight.bugs, flight.dust, flight.gems]);
    const events: FlightEvent[] = [];
    const pilot = new Bot(again);
    while (!again.finished) {
      again.step(pilot.next(STEP));
      events.push(...again.events.splice(0));
    }
    expect(again.result().answers).toBe(8);
    // The story goes on, it does not start again.
    expect(events).not.toContainEqual({ type: 'say', line: 'rapids.start' });
  });

  it('starts from the beginning when the snapshot makes no sense', () => {
    for (const s of [-5, 0, 1e6, Number.NaN]) expect(start(LEVELS.rapids, { from: { s, secrets: [], challenges: 0 } as never }).s).toBe(0);
  });
});

describe('other ways to fly', () => {
  it('a mirrored flight is the same flight seen in a mirror', () => {
    const level = mirrored(LEVELS.rapids);
    const flight = new Flight(level, new FixedTasks(), 'mirror');
    const original = new Flight(LEVELS.rapids, new FixedTasks(), 'mirror');
    const s = 900;
    expect(flight.path.frame(s).px).toBeCloseTo(-original.path.frame(s).px, 6);
    expect(mirrored(level)).toEqual(LEVELS.rapids);
    // Obstacles are in the same places, only on the other side.
    for (const [i, e] of original.entities.entries()) {
      const twin = flight.entities[i] as Entity;
      if (e.kind === 'dust' || e.kind === 'bug') continue;
      const gap = gapTo(e, 2, 1, 12.3, 0.5);
      if (e.kind === 'fall' || Number.isFinite(gap)) expect(gapTo(twin, -2, 1, 12.3, 0.5), `${e.kind} at ${e.s}`).toBeCloseTo(gap, 6);
    }
    expect(play(level).flight.crashes).toBeLessThanOrEqual(3);
  });

  it('nobody races against himself', () => {
    const rivals = (bat: HeroId): string[] => setUp(LEVELS.castle, 'normal', false, bat).level.sections.flatMap((s) => (s.race ? [s.race.who] : []));
    expect(rivals('usak')).toEqual(['rezek']);
    expect(rivals('rezek')).toEqual(['usak']);
    expect(rivals('luna')).toEqual(['rezek']);
  });

  it('a wild flight takes less time in the air', () => {
    const plain = play(LEVELS.rapids).flight;
    const wild = play(LEVELS.rapids, {}, { pace: 1.17 }).flight;
    expect(wild.air).toBeLessThan(plain.air * 0.92);
    expect(wild.crashes).toBeLessThanOrEqual(4);
  });

  it('the night patrol is the same all night, another one the next night, and can always be flown', () => {
    expect(patrolOf(20001, ['cave', 'pond'], LEVELS)).toEqual(patrolOf(20001, ['cave', 'pond'], LEVELS));
    const omens = new Set<string>();
    for (let night = 20000; night < 20012; night++) {
      const patrol = patrolOf(night, ['cave', 'pond', 'town', 'storm'], LEVELS);
      omens.add(patrol.omen.id);
      const { flight } = play(patrol.level, {}, { pace: patrol.pace });
      expect(flight.finished, `night ${night}`).toBe(true);
      expect(flight.answers).toBe(6);
      expect(flight.crashes + flight.stings, `night ${night}`).toBeLessThanOrEqual(5);
    }
    expect(omens.size).toBeGreaterThan(3);
  });

  it('the way of a night patrol never leads back into itself, whatever parts it is made of', () => {
    for (let night = 20000; night < 20040; night++) {
      const { level } = patrolOf(night, ['cave', 'pond', 'town', 'storm', 'library'], LEVELS, ['spell.first', 'read.facts']);
      const path = new FlightPath(level.sections, level.start);
      const points = Array.from({ length: Math.floor(path.length / 20) }, (_, i) => ({ ...path.frame(i * 20) }));
      let nearest = Infinity;
      points.forEach((a, i) => points.slice(i + 12).forEach((b) => (nearest = Math.min(nearest, Math.hypot(a.px - b.px, a.pz - b.pz)))));
      expect(nearest, `night ${night}`).toBeGreaterThan(60);
    }
  });

  it('half of the night patrol is Czech once the library has been visited, and every other night there is a page to read', () => {
    const met: SkillId[] = ['spell.first', 'spell.letters', 'words.family', 'words.meaning', 'grammar.kinds', 'read.facts', 'read.whole'];
    const maths = new Set<string>();
    const pages: boolean[] = [];
    for (let night = 20000; night < 20012; night++) {
      const { level, pace } = patrolOf(night, ['cave', 'pond', 'town', 'storm'], LEVELS, met);
      const asked = level.sections.flatMap((s) => s.challenges ?? []);
      const czech = asked.filter((c) => c.skills.every((id) => subjectOf(id) === 'czech'));
      const sums = asked.filter((c) => c.skills.every((id) => subjectOf(id) === 'maths'));
      expect([czech.length, sums.length], `night ${night}`).toEqual([3, 3]);
      // Nothing that she has not met in the library.
      expect(czech.flatMap((c) => c.skills)).not.toContain('spell.second');
      for (const c of asked) expect(c.skills.length).toBeGreaterThan(0);
      sums.forEach((c) => maths.add(c.mechanic));
      // Both questions about a page come one after the other.
      const reading = level.sections.map((s) => (s.challenges ?? []).filter((c) => c.skills[0]?.startsWith('read.')).length).filter((n) => n > 0);
      expect(reading).toEqual(night % 2 === 0 ? [2] : []);
      pages.push(reading.length > 0);
      expect(play(level, {}, { pace }).flight.answers).toBe(6);
    }
    expect(pages.filter(Boolean)).toHaveLength(6);
    // Maths keeps every way to answer, spread over the nights.
    expect([...maths].sort()).toEqual(['gates', 'hunt', 'lock', 'pick', 'tunnel']);
  });
});
