import { describe, expect, it } from 'vitest';

import { Random } from '../../src/core/rng';
import { FixedTasks } from '../../src/dev/fixed-tasks';
import { Flight, isHalfway } from '../../src/game/flight';
import { LEVELS } from '../../src/game/levels';
import { type LevelDef, NO_INPUT } from '../../src/game/types';
import { GENERATORS, SKILL_INFO } from '../../src/learn';
import type { Task } from '../../src/learn/types';

const draw = (skill: keyof typeof GENERATORS, tier: 1 | 2 | 3, mechanic: 'lock' | 'pick', count = 60): Task[] => Array.from({ length: count }, (_, k) => GENERATORS[skill](tier, mechanic, new Random(`half-${skill}-${tier}-${k}`)));

describe('an answer that stops after the first step', () => {
  it('is recognised in all kinds of two-step tasks', () => {
    const steps: readonly [keyof typeof GENERATORS, 1 | 2 | 3, RegExp][] = [
      ['story.steps', 1, /První krok: .*?= (\d+)/],
      ['story.steps', 2, /První krok: .*?= (\d+)/],
      ['compare.which', 3, /= (\d+)/],
      ['unknown.think', 3, /to bylo .*?= (\d+)/],
      ['calc.order', 1, /= (\d+)/],
      ['calc.order', 2, /V závorce (?:je|jsou) (\d+)/],
    ];
    for (const [skill, tier, first] of steps) {
      let looked = 0;
      for (const task of draw(skill, tier, 'lock')) {
        const result = first.exec(task.hints[1]?.text.cs.replace(/\s/g, ' ') ?? '')?.[1];
        if (task.mechanic !== 'lock' || !result) continue;
        looked++;
        expect(isHalfway(task, result), `${task.prompt.cs}: ${result}`).toBe(true);
        expect(isHalfway(task, `${result}7`)).toBe(false);
      }
      expect(looked, `${skill} ${tier}`).toBeGreaterThan(30);
    }
  });

  it('is never seen in a number that only stands in the task', () => {
    for (const [skill, info] of Object.entries(SKILL_INFO)) {
      for (const tier of [1, 2, 3] as const) {
        if (!info.mechanics[tier].includes('lock')) continue;
        for (const task of draw(skill as keyof typeof GENERATORS, tier, 'lock', 40)) {
          const hint = (task.hints[1]?.text.cs ?? '').replace(/\s/g, ' ');
          for (const number of `${task.story?.cs ?? ''} ${task.prompt.cs}`.match(/\d+/g) ?? []) {
            if (!isHalfway(task, number)) continue;
            // Then the hint names it as a result as well, by chance: 12 − 6 = 6.
            expect(hint, `${task.prompt.cs}: ${number}`).toMatch(new RegExp(`(= |závorce (je|jsou) |ubíráš |je to )${number}`, 'i'));
          }
        }
      }
    }
  });

  it('brings the second hint at once, because the first one asks for this very number', () => {
    const task = draw('story.steps', 1, 'lock', 1)[0] as Task;
    if (task.mechanic !== 'lock') throw new Error('no lock');
    const first = Number(/= (\d+)/.exec((task.hints[1]?.text.cs ?? '').replace(/\s/g, ' '))?.[1]);
    const level: LevelDef = { ...(LEVELS.cave as LevelDef), sections: [{ zone: 'home', length: 300, challenges: [{ mechanic: 'lock', skills: ['story.steps'] }] }] };
    const hintAfter = (value: number): number | undefined => {
      const flight = new Flight(level, Object.assign(new FixedTasks(), { next: () => task }), 'half');
      while (flight.challenge?.phase !== 'think') flight.step(NO_INPUT);
      flight.events.length = 0;
      flight.typed(value);
      const hint = flight.events.find((e) => e.type === 'hint');
      return hint?.type === 'hint' ? hint.index : undefined;
    };
    expect(hintAfter(first)).toBe(1);
    expect(hintAfter(task.answer + 1)).toBe(0);
  });
});
