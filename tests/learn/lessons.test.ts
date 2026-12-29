import { describe, expect, it } from 'vitest';
import { SKILL_INFO, STAR_MAP, STRAND_INFO, skillsOf, skillsWith, strandOf } from '../../src/learn/curriculum';
import { LESSONS, lessonFor } from '../../src/learn/lessons';
import { SKILLS, STRANDS } from '../../src/learn/types';
import type { Mechanic, SkillId, Tier } from '../../src/learn/types';
import { checkEquations, checkFigure, checkText } from './checks';
import { numbers, plain } from './truth';

const TIERS: readonly Tier[] = [1, 2, 3];
/** The maths of world 2 brings something new at every tier. */
const POST_SKILLS: readonly SkillId[] = [
  'number.place', 'number.compare', 'number.round', 'written.add', 'written.times', 'written.divide', 'geometry.perimeter', 'geometry.lines', 'units.plan', 'story.price',
];
const id = ({ skill, tier }: { skill: SkillId; tier: Tier }): string => `${skill} ${tier}`;

describe('lessons', () => {
  it('introduce every skill, and every tier at most once', () => {
    for (const skill of SKILLS) expect(lessonFor(skill, 1), skill).toBeDefined();
    expect(new Set(LESSONS.map(id)).size).toBe(LESSONS.length);
    for (const lesson of LESSONS) expect(lessonFor(lesson.skill, lesson.tier)).toBe(lesson);
  });

  it('introduce the ideas that are new at higher tiers', () => {
    const needed: [SkillId, Tier][] = [
      ['calc.addsub', 2], ['calc.order', 2], ['unknown.box', 2], ['unknown.think', 3], ['compare.more', 2], ['compare.times', 2], ['compare.which', 3], ['parts.picture', 2],
      ['story.steps', 3], ['story.share', 2], ['pattern.sequence', 3], ['units.time', 2], ['units.time', 3], ['units.length', 3], ['units.mass', 3], ['geometry.shapes', 3],
      ['geometry.grid', 2], ['geometry.grid', 3], ['geometry.cubes', 2], ['geometry.cubes', 3], ['geometry.line', 2],
      ...POST_SKILLS.flatMap((skill): [SkillId, Tier][] => [[skill, 2], [skill, 3]]),
    ];
    for (const [skill, tier] of needed) expect(lessonFor(skill, tier), `${skill} ${tier}`).toBeDefined();
  });

  it.each(LESSONS.map((lesson) => [id(lesson), lesson] as const))('%s is short, illustrated and correct', (_, lesson) => {
    checkText(lesson.title);
    expect(lesson.title.cs.length).toBeLessThanOrEqual(40);
    expect(lesson.steps.length).toBeGreaterThanOrEqual(2);
    expect(lesson.steps.length).toBeLessThanOrEqual(3);
    for (const step of lesson.steps) {
      checkText(step.text);
      checkEquations(step);
      expect(step.text.cs.length).toBeLessThanOrEqual(120);
      // One or two short sentences.
      expect((plain(step.text.cs).match(/[.?!…](?=\s|$|“)/g) ?? []).length).toBeLessThanOrEqual(3);
      expect(step.figure).toBeDefined();
      if (step.figure) checkFigure(step.figure);
    }
  });

  it('say the same numbers in both languages', () => {
    for (const { steps } of LESSONS) {
      for (const { text } of steps) {
        const [cs, en] = [numbers(text.cs), numbers(text.en)].map((list) => [...new Set(list)].sort((a, b) => a - b));
        for (const n of cs as number[]) if (n > 12) expect(en, text.cs).toContain(n);
      }
    }
  });
});

describe('curriculum', () => {
  it('describes every skill in both languages', () => {
    for (const skill of SKILLS) {
      const info = SKILL_INFO[skill];
      expect(info.id).toBe(skill);
      expect(skill.startsWith(`${info.strand}.`)).toBe(true);
      expect(info.name.cs.length).toBeLessThanOrEqual(30);
      for (const text of [info.name, info.exam, ...TIERS.map((tier) => info.goals[tier])]) {
        expect(text.cs).not.toBe('');
        expect(text.en).not.toBe('');
        expect(text.cs).not.toMatch(/["'—]|(?:^|\s)[kszvouiaKSZVOUIA] /);
      }
      for (const tier of TIERS) {
        expect(info.goals[tier].cs).toMatch(/^\p{Lu}.*\.“?$/u);
        expect(info.mechanics[tier].length).toBeGreaterThan(0);
      }
      expect(info.grade[1]).toBeLessThanOrEqual(3);
      expect(info.grade[3]).toBeGreaterThanOrEqual(info.grade[1]);
    }
    expect(new Set(SKILLS.map((skill) => SKILL_INFO[skill].name.cs)).size).toBe(SKILLS.length);
  });

  it('offers the mechanics of the design', () => {
    const wanted: Record<Mechanic, number> = { pick: 20, gates: 4, tunnel: 13, chain: 2, hunt: 3, lock: 19 };
    for (const [mechanic, howMany] of Object.entries(wanted)) expect(skillsWith(mechanic as Mechanic), mechanic).toHaveLength(howMany);
  });

  it('puts every skill into one constellation', () => {
    expect(STAR_MAP.flatMap(({ skills }) => skills.map((skill) => skill.id))).toEqual([...SKILLS]);
    for (const strand of STRANDS) {
      expect(STRAND_INFO[strand].nickname.cs).not.toBe('');
      for (const skill of skillsOf(strand)) expect(strandOf(skill)).toBe(strand);
    }
  });
});
