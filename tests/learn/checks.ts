/** What every task must look like, whatever it asks. */

import { Random } from '../../src/core/rng';
import { GENERATORS } from '../../src/learn/generators';
import { SKILL_INFO, TIERS, subjectOf } from '../../src/learn/curriculum';
import { from, inNum, toNum, withNum } from '../../src/learn/czech';
import { SKILLS } from '../../src/learn/types';
import type { Explanation, Figure, Mechanic, SkillId, Task, Text, Tier } from '../../src/learn/types';
import { equations, holds, numbers, plain } from './truth';

export interface Combination {
  skill: SkillId;
  tier: Tier;
  mechanic: Mechanic;
}

const ALL: Combination[] = SKILLS.flatMap((skill) => TIERS.flatMap((tier) => SKILL_INFO[skill].mechanics[tier].map((mechanic) => ({ skill, tier, mechanic }))));
/** Everything in maths that can be asked; Czech is checked in czech-tasks.test.ts, by rules of its own. */
export const COMBINATIONS = ALL.filter(({ skill }) => subjectOf(skill) === 'maths');
export const CZECH = ALL.filter(({ skill }) => subjectOf(skill) === 'czech');

/** Plain assertions: `expect` is too slow for some millions of checks. */
export function must(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

/** `howMany` tasks from different seeds. */
export const draw = ({ skill, tier, mechanic }: Combination, howMany: number): Task[] =>
  Array.from({ length: howMany }, (_, i) => GENERATORS[skill](tier, mechanic, new Random(`${skill}/${tier}/${mechanic}/${i}`)));

/** Runs a check over many tasks and shows the task that fails. */
export function each(tasks: readonly Task[], check: (task: Task) => void): void {
  for (const task of tasks) {
    try {
      check(task);
    } catch (error) {
      (error as Error).message += `\n\n${task.skill} ${task.tier} ${task.mechanic} "${task.key}"\n${plain(task.story?.cs ?? '')}\n${plain(task.prompt.cs)}\n${JSON.stringify(task, null, 1).slice(0, 2500)}`;
      throw error;
    }
  }
}

export const explanations = (task: Task): Explanation[] => [...task.hints, task.solution];
export const whys = (task: Task): Text[] => ('options' in task ? task.options.flatMap(({ why }) => (why ? [why] : [])) : []);
export const texts = (task: Task): Text[] => [task.prompt, ...(task.story ? [task.story] : []), ...explanations(task).map(({ text }) => text), ...whys(task)];

// ---------------------------------------------------------------------------------------------
// Texts
// ---------------------------------------------------------------------------------------------

/** A past participle next to "jsi": it would have to know whether the player is a girl or a boy. */
const GENDERED = /\p{L}{2,}la? (?:jsi|sis|ses|bys)(?!\p{L})|(?<!\p{L})(?:jsi|sis|ses|bys) (?:\p{L}+ )?\p{L}{2,}la?(?!\p{L})/u;
/** A one-letter preposition or conjunction at the end of a line. */
const LONELY = /(?:^|[\s(„–])[KkSsVvZzOoUuIiAa] /;
const LOOSE_UNIT = /\d (?:km|cm|mm|m|kg|g|min|h|Kč)(?!\p{L})/u;
/** Long expressions may break behind "=". */
const LOOSE_OPERATOR = /[\d□)] [+−·:=<>] |(?:[+−·]|[ \u00A0]:) [\d□(]/;

/** What no text may contain, and why. */
const FORBIDDEN: readonly [RegExp, string][] = [
  [/undefined|NaN|\[object|\$\{|  /, 'a leftover of the program'],
  [/["'—]|\.\.\./, 'a straight quote, an em dash or three dots'],
  [/\d\s*-\s*\d| - /, 'a hyphen instead of a minus or a dash'],
  [/ [.,!?…]|[,;]\.|[?!]\./, 'wrong punctuation'],
  [LOOSE_UNIT, 'a normal space before a unit'],
  [LOOSE_OPERATOR, 'a normal space inside an expression'],
];
const FORBIDDEN_CZECH: readonly [RegExp, string][] = [
  // The prefix vy- is the only thing that ends in a hyphen.
  [/(?<!(?<!\p{L})[Vv])[A-Za-z]-|“\p{L}/u, 'a hyphen or a wrong quote'],
  [LONELY, 'a one-letter word at the end of a line'],
];

/** "ze 12", "ve 20:30"; "se 9" is left out, because it can be the pronoun ("kolikrát se 9 vejde"). */
const NUMBER_AFTER_PREPOSITION = /(?<!\p{L})([ZzVvKk]e?|[Ss])[ \u00A0](\d{1,3}(?:\u00A0\d{3})*)/gu;
const PREPOSITIONS = { z: from, v: inNum, k: toNum, s: withNum };

const FORBIDDEN_ENGLISH: readonly [RegExp, string][] = [
  [/(?:are|were)[ \u00A0]1[ \u00A0]\p{L}|(?<![\d\u00A0])1\u00A0(?:\p{L}+[ \u00A0])?(?:are|were|fly|go|live|stay|keep)(?!\p{L})/u, 'a plural verb with 1'],
  [/times fewer [^.?!]*? as /, 'as many … than, fewer … as'],
];

export function checkText({ cs, en }: Text): void {
  for (const text of [cs, en]) {
    must(text !== '' && text.trim() === text, `empty or untrimmed: "${text}"`);
    for (const [pattern, what] of FORBIDDEN) must(!pattern.test(text), `${what}: "${text}"`);
  }
  for (const [pattern, what] of FORBIDDEN_CZECH) must(!pattern.test(cs), `${what}: "${cs}"`);
  for (const [pattern, what] of FORBIDDEN_ENGLISH) must(!pattern.test(en), `${what}: "${en}"`);
  must(!GENDERED.test(cs.replace(/\u00A0/g, ' ')), `the player gets a gender: "${cs}"`);
  for (const [found, word, digits] of cs.matchAll(NUMBER_AFTER_PREPOSITION)) {
    const right = PREPOSITIONS[(word as string).charAt(0).toLowerCase() as keyof typeof PREPOSITIONS](Number((digits as string).replace(/\u00A0/g, '')));
    must((word as string).toLowerCase() === right, `"${found}" should be "${right} ${digits}": "${cs}"`);
  }
  const count = (text: string, mark: string): number => text.split(mark).length;
  must(count(cs, '„') === count(cs, '“'), `unpaired quotes: "${cs}"`);
  must(count(en, '“') === count(en, '”'), `unpaired quotes: "${en}"`);
}

const sentences = (text: string): number => (text.match(/[.!?…]+[“”]?(?=\s|$)/g) ?? []).length;

// ---------------------------------------------------------------------------------------------
// Figures
// ---------------------------------------------------------------------------------------------

const whole = (n: number, low: number, high: number, what: string): void => must(Number.isInteger(n) && n >= low && n <= high, `${what}: ${n} is not a whole number from ${low} to ${high}`);
const allDifferent = (items: readonly unknown[], what: string): void => must(new Set(items.map(String)).size === items.length, `${what} repeat: ${items.join(', ')}`);

export function checkFigure(figure: Figure): void {
  switch (figure.kind) {
    case 'bars':
      whole(figure.rows.length, 1, 3, 'rows');
      for (const { segments, total } of figure.rows) {
        whole(segments.length, 1, 12, 'segments');
        for (const { size, label } of segments) must(size > 0 && (label ?? '').length <= 14, `segment ${label} of ${size}`);
        must((total ?? '').length <= 14, `long total ${total}`);
      }
      break;
    case 'dots': {
      const all = figure.groups.reduce((a, b) => a + b, 0);
      whole(figure.groups.length, 1, 12, 'groups');
      whole(all, 1, 40, 'dots');
      whole(figure.crossed ?? 0, 0, all, 'crossed');
      break;
    }
    case 'numberline': {
      const { from, to, step, labels, mark, jumps = [] } = figure;
      must(to > from, 'an empty number line');
      whole((to - from) / step, 1, 60, 'ticks');
      whole(labels.length, 1, 12, 'labels');
      allDifferent(labels, 'labels');
      for (const n of [...labels, ...(mark === undefined ? [] : [mark]), ...jumps.flatMap((jump) => [jump.from, jump.to])]) must(n >= from && n <= to && (n - from) % step === 0, `${n} is not on the line ${from} to ${to} by ${step}`);
      break;
    }
    case 'clock':
      for (const { hour, minute } of [figure, ...(figure.to ? [figure.to] : [])]) {
        whole(hour, 0, 23, 'hour');
        whole(minute / 5, 0, 11, 'minute / 5');
      }
      break;
    case 'grid': {
      const { width, height, cells, halves = [], second = [], axis } = figure;
      whole(width, 1, 10, 'width');
      whole(height, 1, 7, 'height');
      const all = [...cells, ...second, ...halves.map(({ x, y }): [number, number] => [x, y])];
      for (const [x, y] of all) must(Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < width && y < height, `square ${x},${y} outside`);
      allDifferent(all, 'squares');
      if (axis !== undefined) whole(axis, 1, width - 1, 'axis');
      break;
    }
    case 'cubes':
      whole(figure.heights.length, 1, 4, 'rows of cubes');
      for (const row of figure.heights) {
        whole(row.length, 1, 4, 'columns of cubes');
        must(row.length === (figure.heights[0] as number[]).length, 'ragged building');
        for (const height of row) whole(height, 0, 3, 'height');
      }
      break;
    case 'fraction':
      whole(figure.parts, 2, 12, 'parts');
      whole(figure.filled, 0, figure.parts, 'filled');
      break;
    case 'chart':
      whole(figure.bars.length, 3, 5, 'columns');
      for (const { label, value } of figure.bars) {
        whole(value, 1, figure.step * 10, 'value');
        must(label.cs.length <= 8, `long label ${label.cs}`);
      }
      allDifferent(figure.bars.map(({ label }) => label.cs), 'labels');
      break;
    case 'table':
      whole(figure.rows.length, 1, 5, 'rows');
      for (const row of figure.rows) must(row.length === figure.head.length, 'ragged table');
      break;
    case 'pattern':
      whole(figure.members.length, 1, 6, 'members');
      for (const member of figure.members) {
        whole(member.length, 1, 49, 'pieces');
        allDifferent(member, 'pieces');
      }
      break;
    case 'expr':
      whole(figure.lines.length, 1, 5, 'lines');
      for (const { text, mark } of figure.lines) {
        must(!LOOSE_OPERATOR.test(text), `a normal space in "${text}"`);
        // The marked part is a whole piece of the expression.
        if (mark) must(mark[0] < mark[1] && mark[1] <= text.length && /^[(\d□].*[)\d□]$|^\d$/.test(text.slice(...mark)), `mark ${mark.join()} in "${text}"`);
      }
      break;
    case 'shape':
      if (figure.sides) whole(figure.sides.length, 3, 8, 'sides');
      break;
    case 'paper':
      whole(figure.lines.length, 1, 6, 'lines');
      for (const text of figure.lines) must(text.trim() === text && text !== '' && text.split('*').length % 2 === 1, `a line of paper: "${text}"`);
  }
}

/** Everything in an explanation that looks like an equation is true. */
export function checkEquations({ text, figure }: Explanation): void {
  const written = [text.cs, text.en, ...(figure?.kind === 'expr' ? figure.lines.map((row) => row.text) : [])];
  for (const each of written.flatMap(equations)) must(holds(each), `"${each}" is not true`);
}

// ---------------------------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------------------------

/** The largest number a child has to deal with; false statements may go a little beyond. */
function limit(skill: SkillId, tier: Tier): number {
  if (skill === 'units.length' || skill === 'units.mass') return 10_000;
  if (skill === 'units.time') return 400;
  if (skill === 'data.chart' || skill === 'geometry.line') return [100, 1000, 1000][tier - 1] as number;
  return tier === 3 ? 1100 : skill === 'pattern.sequence' ? 200 : 160;
}

export function checkTask(task: Task, { skill, tier, mechanic }: Combination): void {
  must(task.skill === skill && task.tier === tier && task.mechanic === mechanic, 'not what was asked for');
  must(task.key.startsWith(`${skill}|`), `key ${task.key}`);

  texts(task).forEach(checkText);
  const { prompt, story } = task;
  must(prompt.cs.length <= 92, `long prompt: ${prompt.cs.length}`);
  must(/[.?!…]$|[\d□]$/.test(prompt.cs), 'the prompt has no end');
  must((story?.cs ?? '').length <= 170 && sentences(story?.cs ?? '') <= 3, `long story: ${story?.cs.length}`);

  whole(task.hints.length, 1, 2, 'hints');
  for (const explanation of explanations(task)) {
    must(explanation.text.cs.length <= 130, `long explanation: "${explanation.text.cs}"`);
    if (explanation.figure) checkFigure(explanation.figure);
    checkEquations(explanation);
  }
  for (const why of whys(task)) {
    must(why.cs.length <= 110, `long why: "${why.cs}"`);
    checkEquations({ text: why });
  }
  if (task.figure) checkFigure(task.figure);
  for (const n of numbers(`${story?.cs ?? ''} ${prompt.cs}`)) must(n <= limit(skill, tier), `${n} is too much for tier ${tier}`);

  if (task.mechanic === 'pick' || task.mechanic === 'gates') {
    whole(task.options.length, 3, tier === 3 ? 4 : 3, 'options');
    whole(task.correct, 0, task.options.length - 1, 'correct');
    allDifferent(task.options.map((option) => JSON.stringify([option.label, option.figure])), 'options');
    task.options.forEach((option, i) => {
      must(option.label.length <= 7, `long label "${option.label}"`);
      if (option.figure) checkFigure(option.figure);
      else must(option.label !== '' && !/^(?:0$|−|-)/.test(option.label), `label "${option.label}"`);
      must((option.why === undefined) === (i === task.correct), 'every wrong option needs a reason, the right one none');
    });
  }
  if (task.mechanic === 'hunt') {
    whole(task.items.length, 8, 9, 'items');
    whole(task.items.filter(({ good }) => good).length, 3, 5, 'good items');
    allDifferent(task.items.map(({ label }) => label), 'items');
    for (const { label } of task.items) must(label.length <= 7, `long label "${label}"`);
  }
  if (task.mechanic === 'chain') {
    must(task.given.length === 3, 'three numbers are given');
    whole(task.rows.length, 4, 5, 'rows');
    for (const { options, correct } of task.rows) {
      must(options.length === 3, 'three numbers in a row');
      allDifferent(options, 'options');
      for (const n of options) whole(n, 1, limit(skill, tier), 'option');
      whole(correct, 0, 2, 'correct');
    }
  }
  if (task.mechanic === 'lock') whole(task.answer, 1, limit(skill, tier), 'answer');
}
