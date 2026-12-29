import { describe, expect, it, vi } from 'vitest';
import { Random } from '../../src/core/rng';
import { SKILL_INFO, skillsWith } from '../../src/learn/curriculum';
import { Learner, REVIEW_DAYS, emptyLearnState, isMastered } from '../../src/learn/learner';
import { lessonFor } from '../../src/learn/lessons';
import { SKILLS } from '../../src/learn/types';
import type { LearnEvent, LearnSettings, LearnState, Mechanic, SkillId, Task, TaskRequest } from '../../src/learn/types';

vi.setConfig({ testTimeout: 60_000 });

const FREE: LearnSettings = { disabled: [], maxTier: 3 };
const learnerOn = (day: number, state?: LearnState, settings = FREE, seed = 'learner'): Learner => new Learner(state, settings, new Random(`${seed} ${day}`), day);

type Outcome = 'right' | 'wrong' | 'hint';
const report = (learner: Learner, task: Task, outcome: Outcome): LearnEvent[] =>
  learner.report({ task, firstTry: outcome === 'right', hintUsed: outcome !== 'right', wrong: outcome === 'wrong' ? 1 : 0, ms: 5000 });

const pick = (...skills: SkillId[]): TaskRequest => ({ skills, mechanic: 'pick' });
/** Plays one skill over and over; "+" is right at once, "-" wrong, "?" right with a hint. */
function play(learner: Learner, skill: SkillId, outcomes: string): LearnEvent[][] {
  return [...outcomes].map((mark) => report(learner, learner.next(pick(skill)), mark === '+' ? 'right' : mark === '-' ? 'wrong' : 'hint'));
}
const tierOf = (learner: Learner, skill: SkillId): number => learner.state.skills[skill]?.tier ?? 1;

describe('stars and tiers', () => {
  it('gives a strong child tier 2 after two right answers and tier 3 after four', () => {
    const learner = learnerOn(1);
    expect(play(learner, 'compare.more', '++')).toEqual([
      [{ type: 'star', skill: 'compare.more', tier: 1, stars: 1 }],
      [
        { type: 'star', skill: 'compare.more', tier: 1, stars: 3 },
        { type: 'tierUp', skill: 'compare.more', tier: 2 },
      ],
    ]);
    play(learner, 'compare.more', '+');
    expect(tierOf(learner, 'compare.more')).toBe(2);
    play(learner, 'compare.more', '+');
    expect(tierOf(learner, 'compare.more')).toBe(3);
    // The last tier wants three, and there is nothing above it.
    expect(play(learner, 'compare.more', '+++').flat().map((event) => event.type)).toEqual(['star', 'star', 'star']);
    expect(learner.state.skills['compare.more']).toMatchObject({ tier: 3, stars: { 1: 3, 2: 3, 3: 3 } });
  });

  it('forgives a slip', () => {
    const learner = learnerOn(1);
    play(learner, 'calc.order', '+-++');
    expect(tierOf(learner, 'calc.order')).toBe(1);
    play(learner, 'calc.order', '+');
    expect(tierOf(learner, 'calc.order')).toBe(2);
  });

  it('needs more evidence from a child who often misses', () => {
    expect(isMastered([true, true], true, false, 1)).toBe(true);
    expect(isMastered([true, true, true], false, false, 1)).toBe(false);
    expect(isMastered([true, true, true], true, true, 1)).toBe(false);
    expect(isMastered([true, false, true, true, true, true, true, true], false, false, 1)).toBe(true);
  });

  it('wants more evidence at the last tier', () => {
    expect(isMastered([true, true], true, false, 3)).toBe(false);
    expect(isMastered([true, true, true], true, false, 3)).toBe(true);
    expect(isMastered([false, true, true, true], true, false, 3)).toBe(false);
    expect(isMastered([true, true, false, true, true, true], true, false, 3)).toBe(true);
  });

  it('steps down silently after two misses in a row, and keeps the stars', () => {
    const learner = learnerOn(1);
    play(learner, 'unknown.box', '+++');
    const lesson = lessonFor('unknown.box', 2);
    expect(lesson).toBeDefined();
    learner.markTaught(lesson!);
    expect(play(learner, 'unknown.box', '--')).toEqual([[], [{ type: 'tierDown', skill: 'unknown.box', tier: 1 }]]);
    expect(learner.state.skills['unknown.box']).toMatchObject({ tier: 1, stars: { 1: 3, 2: 1, 3: 0 }, recent: [], misses: 0 });
    // Coming back takes longer than the first time, and the lesson is offered again.
    play(learner, 'unknown.box', '+++');
    expect(tierOf(learner, 'unknown.box')).toBe(1);
    play(learner, 'unknown.box', '++');
    expect(tierOf(learner, 'unknown.box')).toBe(2);
    expect(learner.lessonDue(learner.next(pick('unknown.box')))).toBe(lesson);
  });

  it('does not count asking for a hint as a miss, and never leaves tier 1 downwards', () => {
    const learner = learnerOn(1);
    play(learner, 'unknown.box', '+++');
    play(learner, 'unknown.box', '-?-?');
    expect(tierOf(learner, 'unknown.box')).toBe(2);
    const weak = learnerOn(1);
    play(weak, 'unknown.box', '------');
    expect(tierOf(weak, 'unknown.box')).toBe(1);
  });

  it('moves no stars with tasks below the current tier', () => {
    const learner = learnerOn(1);
    play(learner, 'calc.addsub', '+++');
    const before = learner.state.skills['calc.addsub'];
    const task = learner.next({ ...pick('calc.addsub'), maxTier: 1 });
    expect(task.tier).toBe(1);
    expect(report(learner, task, 'wrong')).toEqual([]);
    expect(report(learner, learner.next({ ...pick('calc.addsub'), maxTier: 1 }), 'wrong')).toEqual([]);
    expect(learner.state.skills['calc.addsub']).toMatchObject({ tier: 2, stars: before?.stars, attempts: 5 });
  });

  it('stops at the tier the parents allow', () => {
    const learner = learnerOn(1, undefined, { disabled: [], maxTier: 1 });
    expect(play(learner, 'calc.addsub', '+++++').flat().map((event) => event.type)).toEqual(['star', 'star']);
    expect(tierOf(learner, 'calc.addsub')).toBe(1);
    // Later they allow more: the next proof is enough.
    const later = learnerOn(2, learner.state);
    play(later, 'calc.addsub', '+');
    expect(tierOf(later, 'calc.addsub')).toBe(2);
  });

  it('remembers how fast right answers come', () => {
    const learner = learnerOn(1);
    for (const ms of [4000, 8000]) learner.report({ task: learner.next(pick('calc.addsub')), firstTry: true, hintUsed: false, wrong: 0, ms });
    learner.report({ task: learner.next(pick('calc.addsub')), firstTry: false, hintUsed: true, wrong: 2, ms: 90_000 });
    expect(learner.state.skills['calc.addsub']).toMatchObject({ pace: 6000, attempts: 3, firstTry: 2 });
  });
});

describe('lessons', () => {
  it('come once before the first task of a new kind', () => {
    const learner = learnerOn(1);
    const task = learner.next(pick('story.steps'));
    const lesson = learner.lessonDue(task);
    expect(lesson).toBe(lessonFor('story.steps', 1));
    learner.markTaught(lesson!);
    expect(learner.lessonDue(task)).toBeUndefined();
    expect(learnerOn(5, learner.state).lessonDue(task)).toBeUndefined();
    play(learner, 'story.steps', '+++');
    expect(learner.lessonDue(learner.next(pick('story.steps')))).toBe(lessonFor('story.steps', 2));
  });

  it('come again when the first tier does not go well', () => {
    const learner = learnerOn(1);
    learner.markTaught(lessonFor('story.steps', 1)!);
    play(learner, 'story.steps', '--');
    expect(learner.lessonDue(learner.next(pick('story.steps')))).toBeUndefined();
    play(learner, 'story.steps', '-');
    expect(learner.lessonDue(learner.next(pick('story.steps')))).toBeDefined();
  });

  it('are not needed where a tier brings nothing new', () => {
    const learner = learnerOn(1);
    play(learner, 'units.mass', '+++');
    expect(lessonFor('units.mass', 2)).toBeUndefined();
    expect(learner.lessonDue(learner.next(pick('units.mass')))).toBeUndefined();
  });
});

describe('reviews', () => {
  const due = (learner: Learner): number | undefined => learner.state.skills['calc.addsub']?.due;
  const practise = (day: number, state: LearnState | undefined, outcome: Outcome): Learner => {
    const learner = learnerOn(day, state);
    report(learner, learner.next(pick('calc.addsub')), outcome);
    return learner;
  };

  it('come back after 1, 3, 7 and 16 days, and after a failure from the start', () => {
    let day = 10;
    let state: LearnState | undefined;
    for (const interval of [...REVIEW_DAYS, 16]) {
      const learner = practise(day, state, 'right');
      expect(due(learner)).toBe(day + interval);
      state = learner.state;
      day += interval;
    }
    const failed = practise(day, state, 'wrong');
    expect(due(failed)).toBe(day + 1);
    expect(due(practise(day + 1, failed.state, 'right'))).toBe(day + 1 + 3);
  });

  it('do not get longer by practising twice on one day', () => {
    const first = practise(10, undefined, 'right');
    const again = practise(10, first.state, 'right');
    expect(due(again)).toBe(11);
    expect(due(practise(11, again.state, 'right'))).toBe(14);
  });

  it('go first when the level asks for them', () => {
    const learner = learnerOn(1);
    report(learner, learner.next(pick('calc.addsub')), 'right');
    report(learner, learner.next(pick('calc.muldiv')), 'right');
    const request = pick('calc.addsub', 'story.steps', 'unknown.box');
    for (let i = 0; i < 20; i++) {
      expect(learnerOn(2, learner.state, FREE, `a${i}`).next({ ...request, review: true }).skill).toBe('calc.addsub');
      expect(learnerOn(1, learner.state, FREE, `b${i}`).next({ ...request, review: true }).skill).not.toBe('calc.addsub');
      expect(learnerOn(2, learner.state, FREE, `c${i}`).next(request).skill).not.toBe('calc.addsub');
    }
  });
});

describe('choosing the next task', () => {
  const answerAll = (learner: Learner, request: TaskRequest, howMany: number): Task[] =>
    Array.from({ length: howMany }, () => {
      const task = learner.next(request);
      report(learner, task, 'right');
      return task;
    });

  it('gives what was asked for', () => {
    for (const mechanic of ['pick', 'gates', 'tunnel', 'chain', 'hunt', 'lock'] as Mechanic[]) {
      const learner = learnerOn(1);
      for (const task of answerAll(learner, { skills: skillsWith(mechanic), mechanic }, 60)) {
        expect(task.mechanic).toBe(mechanic);
        expect(SKILL_INFO[task.skill].mechanics[task.tier]).toContain(mechanic);
      }
    }
  });

  it('takes turns: unseen skills first, then the one that has waited longest', () => {
    const learner = learnerOn(1);
    const skills: SkillId[] = ['calc.addsub', 'calc.muldiv', 'unknown.box', 'story.steps'];
    const seen = answerAll(learner, pick(...skills), 12).map((task) => task.skill);
    expect(new Set(seen.slice(0, 4)).size).toBe(4);
    expect(seen.slice(4, 8)).toEqual(seen.slice(0, 4));
    expect(seen.slice(8)).toEqual(seen.slice(0, 4));
  });

  it('does not pile new skills on top of shaky ones', () => {
    const learner = learnerOn(1);
    const skills: SkillId[] = ['calc.addsub', 'calc.muldiv', 'unknown.box', 'story.steps', 'story.share', 'parts.of'];
    const seen = new Set<SkillId>();
    for (let i = 0; i < 12; i++) {
      const task = learner.next(pick(...skills));
      seen.add(task.skill);
      report(learner, task, 'wrong');
    }
    expect(seen.size).toBe(3);
  });

  it('avoids the skill of the task before, even across requests', () => {
    const learner = learnerOn(1);
    let previous: SkillId | undefined;
    for (let i = 0; i < 80; i++) {
      const task = learner.next({ skills: i % 2 ? ['calc.addsub', 'calc.muldiv'] : ['calc.muldiv', 'compare.which'], mechanic: 'tunnel' });
      expect(task.skill).not.toBe(previous);
      report(learner, task, i % 3 ? 'right' : 'wrong');
      previous = task.skill;
    }
    // Without an alternative the same skill comes again.
    expect(learner.next({ skills: [previous!], mechanic: 'tunnel' }).skill).toBe(previous);
  });

  it('respects the limits of the level and of the parents', () => {
    const learner = learnerOn(1);
    play(learner, 'calc.addsub', '++++++');
    expect(tierOf(learner, 'calc.addsub')).toBe(3);
    expect(learner.next(pick('calc.addsub')).tier).toBe(3);
    expect(learner.next({ ...pick('calc.addsub'), maxTier: 2 }).tier).toBe(2);
    expect(learnerOn(1, learner.state, { disabled: [], maxTier: 1 }).next({ ...pick('calc.addsub'), maxTier: 2 }).tier).toBe(1);
  });

  it('skips skills that are switched off, and copes when all of them are', () => {
    const off: LearnSettings = { disabled: ['calc.addsub', 'calc.muldiv'], maxTier: 3 };
    for (let i = 0; i < 30; i++) {
      const learner = learnerOn(1, undefined, off, String(i));
      expect(learner.next(pick('calc.addsub', 'unknown.box')).skill).toBe('unknown.box');
      const other = learner.next(pick('calc.addsub', 'calc.muldiv'));
      expect(off.disabled).not.toContain(other.skill);
      expect(other.mechanic).toBe('pick');
      // Nothing else can be played as a chain: better a switched-off skill than none.
      const all: LearnSettings = { disabled: [...SKILLS], maxTier: 3 };
      expect(learnerOn(1, undefined, all, String(i)).next({ skills: ['calc.muldiv'], mechanic: 'chain' }).skill).toBe('calc.muldiv');
    }
  });

  it('falls back when a skill cannot be played that way', () => {
    const task = learnerOn(1).next({ skills: ['parts.picture'], mechanic: 'lock' });
    expect(task.mechanic).toBe('lock');
    expect(task.skill).not.toBe('parts.picture');
  });

  it('does not repeat a task for a long time', () => {
    const learner = learnerOn(1);
    const keys: string[] = [];
    for (let i = 0; i < 200; i++) {
      const task = learner.next(pick('calc.addsub', 'calc.muldiv', 'story.steps'));
      expect(keys.slice(-40)).not.toContain(task.key);
      keys.push(task.key);
      report(learner, task, 'right');
    }
    expect(learner.state.history).toHaveLength(40);
    expect(learner.state.history).toEqual(keys.slice(-40));
  });
});

describe('state', () => {
  it('starts empty and survives storage', () => {
    expect(emptyLearnState()).toEqual({ version: 1, skills: {}, history: [] });
    const learner = learnerOn(3);
    play(learner, 'calc.addsub', '++-+?');
    const stored = JSON.parse(JSON.stringify(learner.state)) as LearnState;
    expect(learnerOn(3, stored).state).toEqual(learner.state);
  });

  it('is never changed in place', () => {
    const learner = learnerOn(3);
    play(learner, 'calc.addsub', '++');
    const before = learner.state;
    const copy = structuredClone(before);
    const other = learnerOn(4, before);
    play(other, 'calc.addsub', '+-');
    play(learner, 'calc.addsub', '+');
    expect(before).toEqual(copy);
  });

  it('is deterministic', () => {
    const run = (): unknown => {
      const learner = learnerOn(1);
      return Array.from({ length: 40 }, (_, i) => {
        const task = learner.next(pick('calc.addsub', 'unknown.box', 'story.share'));
        return [task, report(learner, task, i % 4 ? 'right' : 'wrong')];
      });
    };
    expect(run()).toEqual(run());
  });

  it('survives a damaged or foreign save', () => {
    const broken = {
      version: 1,
      skills: { 'calc.addsub': { tier: 9, stars: { 1: 7 }, recent: 'x', attempts: -3, taught: [2, 2, 'a'] }, 'no.skill': {} },
      history: ['calc.addsub|1', 5],
    } as unknown as LearnState;
    const learner = learnerOn(1, broken);
    expect(learner.state.skills['calc.addsub']).toMatchObject({ tier: 3, stars: { 1: 3, 2: 0, 3: 0 }, recent: [], attempts: 0, taught: [2] });
    expect(Object.keys(learner.state.skills)).toEqual(['calc.addsub']);
    expect(learner.state.history).toEqual(['calc.addsub|1']);
    expect(learnerOn(1, { version: 2 } as unknown as LearnState).state).toEqual(emptyLearnState());
  });

  it('is summed up for the star map', () => {
    const learner = learnerOn(1, undefined, { disabled: ['data.chart'], maxTier: 2 });
    play(learner, 'calc.addsub', '++++++');
    play(learner, 'calc.muldiv', '+-');
    play(learner, 'calc.order', '+++');
    const view = learner.view();
    expect(view.map(({ skill }) => skill)).toEqual([...SKILLS]);
    const of = (state: Learner, skill: SkillId) => state.view().find((each) => each.skill === skill);
    expect(of(learner, 'calc.addsub')).toMatchObject({ status: 'mastered', tier: 2, attempts: 6, firstTryRate: 1, pace: 5000, due: 2, disabled: false });
    expect(of(learner, 'calc.muldiv')).toMatchObject({ status: 'learning', tier: 1, firstTryRate: 0.5 });
    expect(of(learner, 'story.steps')).toMatchObject({ status: 'new', attempts: 0, firstTryRate: undefined, pace: undefined, due: undefined });
    expect(of(learner, 'data.chart')?.disabled).toBe(true);
    // Two days later the mastered skill wants to be reviewed.
    expect(of(learnerOn(3, learner.state), 'calc.order')?.status).toBe('review');
    expect(of(learnerOn(3, learner.state), 'calc.muldiv')?.status).toBe('learning');
  });
});

describe('the skills of world 2', () => {
  const both = { skills: ['written.times', 'calc.order'], mechanic: 'lock', world: 2 } as const satisfies TaskRequest;
  const other = { skills: ['unknown.box'], mechanic: 'lock', world: 2 } as const satisfies TaskRequest;

  it('come before what is known since world 1, but not twice within a few tasks', () => {
    const learner = learnerOn(5);
    play(learner, 'calc.order', '+');
    report(learner, learner.next({ skills: ['written.times'], mechanic: 'lock', world: 2 }), 'wrong');
    // Just asked: now it is the turn of the other one.
    expect(report(learner, learner.next(both), 'right') && learner.state.history.at(-1)).toMatch(/^calc\.order/);
    for (let i = 0; i < 4; i++) report(learner, learner.next(other), 'right');
    report(learner, learner.next(both), 'right');
    expect(learner.state.history.at(-1)).toMatch(/^written\.times/);
  });

  it('make room for the others as soon as they are mastered', () => {
    const learner = learnerOn(5);
    play(learner, 'calc.order', '+');
    for (let i = 0; i < 7; i++) report(learner, learner.next({ skills: ['written.times'], mechanic: 'lock', world: 2 }), 'right');
    expect(learner.state.skills['written.times']?.stars[3]).toBe(3);
    report(learner, learner.next(other), 'right');
    const turns = Array.from({ length: 4 }, () => {
      const task = learner.next(both);
      report(learner, task, 'right');
      return task.skill;
    });
    expect(turns).toEqual(['calc.order', 'written.times', 'calc.order', 'written.times']);
  });
});

// ---------------------------------------------------------------------------------------------
// Whole childhoods
// ---------------------------------------------------------------------------------------------

/** A month of play: twelve tasks a day from changing sets of skills, `p` is the chance of a right first try. */
function simulate(p: number, children: number): { toTier2: number[]; tiers: [number, number, number]; downs: number; repeats: number; perDay: number[] } {
  const toTier2: number[] = [];
  const tiers: [number, number, number] = [0, 0, 0];
  const perDay: number[] = [];
  let [downs, repeats] = [0, 0];
  const mechanics: Mechanic[] = ['pick', 'lock', 'tunnel', 'pick', 'hunt', 'gates', 'lock', 'pick', 'chain', 'tunnel', 'lock', 'pick'];
  for (let child = 0; child < children; child++) {
    const rng = new Random(`child ${p} ${child}`);
    let state: LearnState | undefined;
    const answers = new Map<SkillId, number>();
    const risen = new Set<SkillId>();
    for (let day = 1; day <= 30; day++) {
      const learner = new Learner(state, FREE, rng, day);
      let lessons = 0;
      for (const mechanic of mechanics) {
        const known = new Set(learner.state.history);
        const task = learner.next({ skills: rng.shuffle(skillsWith(mechanic)).slice(0, 4), mechanic, review: mechanic === 'pick' });
        if (known.has(task.key)) repeats++;
        const lesson = learner.lessonDue(task);
        if (lesson) {
          lessons++;
          learner.markTaught(lesson);
        }
        tiers[task.tier - 1]!++;
        answers.set(task.skill, (answers.get(task.skill) ?? 0) + 1);
        for (const event of report(learner, task, rng.next() < p ? 'right' : 'wrong')) {
          if (event.type === 'tierDown') downs++;
          if (event.type === 'tierUp' && event.tier === 2 && !risen.has(event.skill)) {
            risen.add(event.skill);
            toTier2.push(answers.get(event.skill) as number);
          }
        }
      }
      perDay.push(lessons);
      state = learner.state;
    }
  }
  return { toTier2, tiers, downs, repeats, perDay };
}
const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

describe('children of different strength', () => {
  it('who know everything rise after two answers and end at the top', () => {
    const { toTier2, tiers, downs, repeats } = simulate(1, 6);
    expect(new Set(toTier2)).toEqual(new Set([2]));
    expect(downs).toBe(0);
    expect(tiers[2]).toBeGreaterThan(tiers[0] * 2);
    expect(repeats).toBe(0);
  });

  it('who get four out of five right need three to four answers', () => {
    const { toTier2, tiers } = simulate(0.8, 40);
    expect(mean(toTier2)).toBeGreaterThan(3);
    expect(mean(toTier2)).toBeLessThan(4.5);
    // Nearly every skill gets there within the month.
    expect(toTier2.length / 40).toBeGreaterThan(18);
    expect(tiers[1] + tiers[2]).toBeGreaterThan(tiers[0]);
  });

  it('who get every other answer right stay in tier 1', () => {
    const { toTier2, tiers } = simulate(0.5, 40);
    expect(tiers[0] / (tiers[0] + tiers[1] + tiers[2])).toBeGreaterThan(0.94);
    expect(toTier2.length / 40).toBeLessThan(5);
  });

  it('are not flooded with lessons', () => {
    for (const p of [1, 0.8, 0.5]) {
      const { perDay } = simulate(p, 10);
      expect(mean(perDay)).toBeLessThan(3.5);
    }
  });
});
