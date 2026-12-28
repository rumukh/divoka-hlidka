import { describe, expect, it } from 'vitest';

import { FlightPath } from '../../src/core/path';
import { FixedTasks } from '../../src/dev/fixed-tasks';
import { Bot, type BotOptions } from '../../src/game/bot';
import { Flight, HOVER, STEP } from '../../src/game/flight';
import { LEVELS } from '../../src/game/levels';
import { type Entity, type FlightEvent, LEVEL_IDS, type LevelDef, type LevelId, NO_INPUT, type Option } from '../../src/game/types';
import { SKILLS } from '../../src/learn/types';
import { LINES } from '../../src/app/speaker';

/** `hints`: asks for a hint before every answer. */
function play(level: LevelDef, options: BotOptions = {}, seed = 'test', hints = false): { flight: Flight; events: FlightEvent[]; tasks: FixedTasks } {
  const tasks = new FixedTasks();
  const flight = new Flight(level, tasks, seed);
  const bot = new Bot(flight, options);
  const events: FlightEvent[] = [];
  for (let i = 0; i < 60 * 60 * 15 && !flight.finished; i++) {
    if (hints && flight.challenge?.phase === 'think' && flight.challenge.hints === 0) flight.hint();
    flight.step(bot.next(STEP));
    events.push(...flight.events.splice(0));
  }
  return { flight, events, tasks };
}

const challengesOf = (level: LevelDef): number => level.sections.reduce((n, s) => n + (s.challenges?.length ?? 0), 0);

describe.each(LEVEL_IDS)('level %s', (id: LevelId) => {
  const level = LEVELS[id] as LevelDef;

  it('gives platinum to a careful pilot who knows everything, however slowly', () => {
    for (const seed of ['a', 'b', 'c']) {
      const { flight, tasks } = play(level, { think: 20 }, seed);
      expect(flight.finished).toBe(true);
      const result = flight.result();
      expect(result.answers).toBe(challengesOf(level));
      expect(tasks.reports).toBe(result.answers);
      expect(result.firstTry).toBe(result.answers);
      expect(result.medal, seed).toBe(4);
    }
  });

  it('gives gold to a child who asks for a hint every time', () => {
    const result = play(level, { think: 3 }, 'hints', true).flight.result();
    expect(result.firstTry).toBe(0);
    expect(result.medal).toBe(3);
  });

  it('can be finished by a child who crashes and answers wrong every time', () => {
    const { flight } = play(level, { accuracy: 0, care: 0 });
    expect(flight.finished).toBe(true);
    const result = flight.result();
    expect(result.answers).toBe(challengesOf(level));
    expect(result.firstTry).toBe(0);
    expect(result.medal).toBe(1);
  });

  it('flies through even when nobody touches the controls', () => {
    const tasks = new FixedTasks();
    const flight = new Flight(level, tasks, 'idle');
    const bot = new Bot(flight, { think: 0.5 });
    for (let i = 0; i < 60 * 60 * 15 && !flight.finished; i++) {
      flight.step(flight.challenge ? bot.next(STEP) : NO_INPUT);
      flight.events.length = 0;
    }
    expect(flight.finished).toBe(true);
  });

  it('lasts between three and eight minutes with some thinking time', () => {
    const { flight } = play(level, { think: 7 });
    expect(flight.time).toBeGreaterThan(150);
    expect(flight.time).toBeLessThan(480);
  });

  it('refers only to existing skills, voice lines and moonstones', () => {
    let gems = 0;
    for (const section of [level.sections, ...(level.secrets ?? []).map((s) => s.sections)].flat()) {
      for (const line of [section.say ?? [], section.how ?? [], (section.lines ?? []).map((l) => l.line)].flat(2)) expect(LINES.has(line), line).toBe(true);
      for (const c of section.challenges ?? []) for (const skill of c.skills) expect(SKILLS).toContain(skill);
      gems += (section.spawn ?? []).filter((s) => s.kind === 'gem').length;
    }
    expect(gems).toBe(3);
    for (const skill of level.skills) expect(SKILLS).toContain(skill);
  });

  it('keeps everything the player should catch inside the corridor and out of the challenges', () => {
    const flight = new Flight(level, new FixedTasks(), 'geometry');
    const busy = level.sections.flatMap((s, i) => (s.challenges?.length ? [[flight.path.starts[i] as number, (flight.path.starts[i] as number) + s.length]] : [])) as [number, number][];
    for (const e of flight.entities) {
      if (e.kind === 'dust' || e.kind === 'gem' || e.kind === 'ring') {
        const f = flight.path.frame(e.s);
        const what = `${e.kind} at ${Math.round(e.s)} (${e.x.toFixed(1)}, ${e.y.toFixed(1)}) in ${f.width.toFixed(1)} x ${f.height.toFixed(1)}`;
        expect(Math.abs(e.x) - e.radius, what).toBeLessThan(f.width);
        expect(Math.abs(e.y) - e.radius, what).toBeLessThan(f.height);
      }
      if (e.kind === 'post' || e.kind === 'fall' || e.kind === 'ball' || e.kind === 'beam') {
        expect(busy.some(([a, b]) => e.s > a && e.s < b), `obstacle at ${Math.round(e.s)}`).toBe(false);
      }
    }
  });

  it('leaves a way around every obstacle', () => {
    const { flight } = play(level);
    expect(flight.result().crashes).toBeLessThanOrEqual(4);
  });
});

describe('the flight', () => {
  const level = LEVELS.cave as LevelDef;

  it('is the same every time for the same seed', () => {
    const a = play(level, { accuracy: 0.6 }, 'same').flight;
    const b = play(level, { accuracy: 0.6 }, 'same').flight;
    expect(a.result()).toEqual(b.result());
    expect(a.time).toBe(b.time);
  });

  it('never passes a task before it is answered, however long that takes', () => {
    const flight = new Flight(level, new FixedTasks(), 'slow');
    const bot = new Bot(flight, { think: 0.2 });
    while (!flight.challenge) flight.step(bot.next(STEP));
    const { limit } = flight.challenge;
    for (let i = 0; i < 60 * 180; i++) flight.step(NO_INPUT);
    expect(flight.challenge).not.toBeNull();
    expect(flight.s).toBeLessThanOrEqual(limit + 0.5);
    expect(flight.challenge?.wrong).toBe(0);
  });

  it('aims at each answer from a place below it, and at the one under the pointer when there is one', () => {
    const flight = new Flight(LEVELS.cave as LevelDef, new FixedTasks(), 'aim');
    const bot = new Bot(flight, { think: 1e9 });
    while (flight.challenge?.phase !== 'think') flight.step(bot.next(STEP));
    const { challenge } = flight;
    const last = challenge.options.length - 1;
    const steer = (x: number): number => {
      for (let i = 0; i < 150; i++) flight.step({ ...NO_INPUT, x });
      return challenge.target;
    };
    expect(steer(-1)).toBe(0);
    expect(steer(1)).toBe(last);
    flight.pointed = 0;
    expect(steer(1)).toBe(0);
    flight.pointed = -1;
    expect(steer(1)).toBe(last);
  });

  it('keeps the hero below the answers of a swarm, while pushes move the aim from one to the next', () => {
    const flight = new Flight(level, new FixedTasks(), 'swarm');
    const bot = new Bot(flight, { think: 0.1 });
    while (flight.challenge?.task.mechanic !== 'hunt') flight.step(bot.next(STEP));
    flight.step({ ...NO_INPUT, echo: true });
    const { challenge } = flight;
    while (challenge.phase !== 'think') flight.step(NO_INPUT);
    for (let i = 0; i < 60; i++) flight.step(NO_INPUT);
    const lowest = Math.min(...challenge.options.map((o) => o.y));
    const push = (x: number, y: number): { x: number; y: number } => {
      const from = challenge.options[challenge.target] as Option;
      for (let i = 0; i < 6; i++) flight.step({ ...NO_INPUT, x, y });
      for (let i = 0; i < 6; i++) flight.step(NO_INPUT);
      const to = challenge.options[challenge.target] as Option;
      return { x: to.x - from.x, y: to.y - from.y };
    };
    expect(push(1, 0).x).toBeGreaterThan(3);
    expect(push(-1, 0).x).toBeLessThan(-3);
    expect(push(0, 1).y).toBeGreaterThan(1);
    expect(push(0, -1).y).toBeLessThan(-1);
    for (let i = 0; i < 200; i++) {
      flight.step({ ...NO_INPUT, x: 1, y: 1 });
      expect(flight.y).toBeLessThan(Math.max(lowest + 2, HOVER + 0.5));
    }
  });

  it('lets a pendulum hit where it hangs at that moment, not where it hangs at rest', () => {
    const attic: LevelDef = {
      ...(LEVELS.town as LevelDef),
      sections: [{ zone: 'clock', length: 200, width: 10, height: 6, spawn: [{ kind: 'post', at: 60, x: 0, radius: 1.5, bottom: -1.5, look: 'pendulum' }] }],
    };
    const outcomes = new Set<boolean>();
    for (let k = 0; k < 14; k++) {
      const flight = new Flight(attic, new FixedTasks(), 'swing');
      flight.time = k * 0.31;
      const e = flight.entities.find((x) => x.look === 'pendulum') as Entity;
      let nearest = Infinity;
      while (flight.s < e.s + 4) {
        flight.step(NO_INPUT);
        if (Math.abs(e.s - flight.s) <= e.radius + 0.6) nearest = Math.min(nearest, Math.abs(e.x - flight.x));
      }
      const hit = flight.result().crashes > 0;
      expect(hit, `start ${k}`).toBe(nearest <= e.radius + 0.5);
      outcomes.add(hit);
    }
    expect(outcomes.size).toBe(2);
  });

  it('shows a hint after the first miss and the solution after the second', () => {
    const flight = new Flight(level, new FixedTasks(), 'wrong');
    const bot = new Bot(flight, { think: 0.2 });
    while (flight.challenge?.phase !== 'think') flight.step(bot.next(STEP));
    const seen: string[] = [];
    const wrong = (): void => {
      const c = flight.challenge;
      if (!c) throw new Error('no challenge');
      flight.strike(c.options.findIndex((o) => !o.good && !o.gone));
      do {
        flight.step(NO_INPUT);
        seen.push(...flight.events.splice(0).map((e) => e.type));
      } while (flight.challenge?.phase !== 'think');
    };
    wrong();
    expect(seen).toContain('hint');
    expect(seen).not.toContain('solution');
    wrong();
    expect(seen).toContain('solution');
    expect(flight.challenge?.solved).toBe(true);
  });

  it('lets a push count from the lantern that was just struck, and later from the one with the ring', () => {
    const neighbour = (all: readonly Option[], from: Option, dx: number, dy: number): Option | undefined =>
      all
        .filter((o) => !o.gone && o !== from)
        .map((o) => ({ o, along: (o.x - from.x) * dx + (o.y - from.y) * dy, aside: Math.abs(dx ? o.y - from.y : o.x - from.x) }))
        .filter(({ along }) => along >= 1)
        .sort((a, b) => a.along + a.aside * 2 - b.along - b.aside * 2)[0]?.o;
    const swarm = (): { flight: Flight; c: NonNullable<Flight['challenge']> } => {
      const flight = new Flight(level, new FixedTasks(), 'push');
      const bot = new Bot(flight, { think: 0.2 });
      while (flight.challenge?.task.mechanic !== 'hunt' || flight.challenge.phase !== 'think') flight.step(bot.next(STEP));
      flight.echoWait = 0;
      flight.step({ ...NO_INPUT, echo: true });
      for (let n = 0; n < 40; n++) flight.step(NO_INPUT);
      return { flight, c: flight.challenge };
    };
    const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
    let looked = 0;
    for (let index = 0; index < 9; index++) {
      for (const [x, y] of directions) {
        for (const wait of [0, 9, 18, 27, 45]) {
          const { flight, c } = swarm();
          const from = c.options[index] as Option;
          const wanted = neighbour(c.options, from, x, y);
          if (!wanted) continue;
          flight.strike(index);
          for (let n = 0; n < wait; n++) flight.step(NO_INPUT);
          for (let n = 0; n < 3; n++) flight.step({ ...NO_INPUT, x, y });
          for (let n = 0; n < 100; n++) flight.step(NO_INPUT);
          expect(c.options[c.target]?.label, `${from.label}, push ${x},${y} after ${wait} steps`).toBe(wanted.label);
          looked++;
        }
      }
    }
    expect(looked).toBeGreaterThan(80);
    const { flight, c } = swarm();
    flight.strike(c.options.findIndex((o) => o.good));
    for (let n = 0; n < 150; n++) flight.step(NO_INPUT);
    const ring = c.options[c.target] as Option;
    const [x, y] = directions.find(([dx, dy]) => neighbour(c.options, ring, dx, dy)) as readonly [number, number];
    const wanted = neighbour(c.options, ring, x, y);
    for (let n = 0; n < 3; n++) flight.step({ ...NO_INPUT, x, y });
    expect(c.options[c.target]?.label).toBe(wanted?.label);
  });

  it('takes the next number at once after a wrong one', () => {
    const flight = new Flight({ ...level, sections: [{ zone: 'home', length: 300, challenges: [{ mechanic: 'lock', skills: ['unknown.think'] }] }] }, new FixedTasks(), 'again');
    while (flight.challenge?.phase !== 'think') flight.step(NO_INPUT);
    const c = flight.challenge;
    if (c.task.mechanic !== 'lock') throw new Error('no lock');
    flight.typed(c.task.answer + 1);
    for (let n = 0; n < 5; n++) flight.step(NO_INPUT);
    expect(c.phase).toBe('wrong');
    flight.typed(c.task.answer);
    expect(c.phase).toBe('right');
    expect(c.wrong).toBe(1);
  });

  it('keeps the hero in his place when a typed number is wrong', () => {
    const flight = new Flight({ ...level, sections: [{ zone: 'home', length: 300, challenges: [{ mechanic: 'lock', skills: ['unknown.think'] }] }] }, new FixedTasks(), 'typed');
    while (flight.challenge?.phase !== 'think') flight.step(NO_INPUT);
    for (let n = 0; n < 120; n++) flight.step(NO_INPUT);
    flight.typed(-1);
    expect(flight.challenge.phase).toBe('wrong');
    for (let n = 0; n < 30; n++) {
      flight.step(NO_INPUT);
      expect(flight.lunge).toBe(0);
    }
  });

  it('lets the fog of a hunt be read only after an echo', () => {
    const flight = new Flight(level, new FixedTasks(), 'fog');
    const bot = new Bot(flight, { think: 0.2 });
    while (flight.challenge?.task.mechanic !== 'hunt' || flight.challenge.phase !== 'think') flight.step(bot.next(STEP));
    expect(flight.challenge.revealed).toBe(false);
    flight.strike(0);
    expect(flight.challenge.phase).toBe('think');
    flight.echoWait = 0;
    flight.step({ ...NO_INPUT, echo: true });
    expect(flight.challenge.revealed).toBe(true);
    flight.strike(0);
    expect(flight.challenge.phase).toBe('strike');
  });

  it('keeps the armoured mosquitoes off with a dash and suffers a sting without it', () => {
    const run = (dash: boolean): FlightEvent[] => {
      const flight = new Flight({ ...level, sections: [{ zone: 'home', length: 400, spawn: [{ kind: 'bugs', pattern: 'line', at: 60, count: 1, armored: true }] }] }, new FixedTasks(), 'armor');
      for (const e of flight.entities) e.swing = 0;
      const events: FlightEvent[] = [];
      while (flight.s < 90) {
        const near = Math.abs(60 - flight.s) < 7;
        flight.step({ ...NO_INPUT, dash: dash && near });
        events.push(...flight.events.splice(0));
      }
      return events;
    };
    expect(run(true).some((e) => e.type === 'catch' && e.armored)).toBe(true);
    expect(run(false).some((e) => e.type === 'sting')).toBe(true);
  });
});

describe('the path', () => {
  it('ends a rise level and at the promised height', () => {
    const path = new FlightPath([{ length: 100 }, { length: 200, rise: 30 }, { length: 100 }]);
    expect(path.frame(0).py).toBeCloseTo(0, 5);
    expect(path.frame(300).py).toBeGreaterThan(28);
    expect(path.frame(300).py).toBeLessThan(31);
    expect(path.frame(399).ty).toBeCloseTo(0, 3);
  });

  it('turns to the right for positive angles and keeps its axes at right angles', () => {
    const path = new FlightPath([{ length: 200, turn: 90, climb: 12 }]);
    const f = path.frame(199);
    expect(f.tx).toBeGreaterThan(0.9);
    expect(f.tx * f.rx + f.ty * f.ry + f.tz * f.rz).toBeCloseTo(0, 6);
    expect(f.tx * f.ux + f.ty * f.uy + f.tz * f.uz).toBeCloseTo(0, 6);
    expect(f.uy).toBeGreaterThan(0.9);
  });
});
