/**
 * Shared building blocks of the task generators: bilingual texts with correct typography,
 * expressions with a highlighted part, and the step from "a question with one number as the answer"
 * to a task for lanterns, locks or tunnels.
 */

import { NOUNS, glue, num, typo } from '../czech';
import type { Noun } from '../czech';
import type {
  BarsFigure,
  ChainTask,
  Explanation,
  ExprFigure,
  Figure,
  HuntTask,
  Mechanic,
  NumberLineFigure,
  Option,
  PickTask,
  Rng,
  SkillId,
  TableFigure,
  Task,
  Text,
  Tier,
  TunnelTask,
} from '../types';

// ---------------------------------------------------------------------------------------------
// Texts
// ---------------------------------------------------------------------------------------------

/** A text in both languages, with no-break spaces where typography wants them. */
export const t = (cs: string, en: string): Text => ({ cs: typo(cs), en: glue(en) });

/** One step of a hint, a solution or a lesson. */
export function say(cs: string, en: string, figure?: Figure): Explanation {
  return figure ? { text: t(cs, en), figure } : { text: t(cs, en) };
}

/** Joins two texts into one paragraph. */
export const join = (a: Text, b: Text): Text => ({ cs: `${a.cs} ${b.cs}`, en: `${a.en} ${b.en}` });

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** "3 stejné díly", "5 stejných dílů". */
export const EQUAL_PART: Noun = {
  ...NOUNS.part,
  nom: ['stejný díl', 'stejné díly', 'stejných dílů'],
  acc: ['stejný díl', 'stejné díly', 'stejných dílů'],
  en: ['equal part', 'equal parts'],
};

export const chance = (rng: Rng, probability: number): boolean => rng.next() < probability;

/** Picks one of the values with the given relative weights. */
export function weighted<T>(rng: Rng, items: readonly (readonly [T, number])[]): T {
  const total = items.reduce((sum, [, weight]) => sum + weight, 0);
  let at = rng.next() * total;
  for (const [value, weight] of items) {
    at -= weight;
    if (at < 0) return value;
  }
  return (items[items.length - 1] as readonly [T, number])[0];
}

export const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);

export const range = (from: number, to: number, step = 1): number[] =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

// ---------------------------------------------------------------------------------------------
// Expressions and number lines
// ---------------------------------------------------------------------------------------------

/** A line of a computation; `marked` is the part to do first. */
export function line(text: string, marked?: string): ExprFigure['lines'][number] {
  if (!marked) return { text: glue(text) };
  const start = text.indexOf(marked);
  if (start < 0) throw new Error(`"${marked}" is not in "${text}"`);
  return { text: glue(text), mark: [start, start + marked.length] };
}

export const expr = (...lines: (string | ExprFigure['lines'][number])[]): ExprFigure => ({
  kind: 'expr',
  lines: lines.map((each) => (typeof each === 'string' ? line(each) : each)),
});

/**
 * A number line with arrows from stop to stop. Only the first stop, round numbers and the values
 * in `show` are labelled, so that the end of the last arrow stays a question.
 */
export function jumpLine(
  stops: readonly number[],
  labels: readonly string[],
  { step = 1, show = [] }: { step?: number; show?: readonly number[] } = {},
): NumberLineFigure {
  const block = step * 5;
  const from = Math.floor(Math.min(...stops) / block) * block;
  const to = Math.max(from + block * 2, Math.ceil(Math.max(...stops) / block) * block);
  const known = [stops[0] as number, ...show];
  const round = range(from, to, step).filter(
    (value) => value % (step * 10) === 0 && known.every((k) => Math.abs(value - k) >= step * 2),
  );
  return {
    kind: 'numberline',
    from,
    to,
    step,
    labels: [...new Set([...round, ...known])].sort((a, b) => a - b),
    jumps: labels.map((label, i) => ({
      from: stops[i] as number,
      to: stops[i + 1] as number,
      ...(label ? { label } : {}),
    })),
  };
}

export type Tone = 'a' | 'b' | 'muted' | 'ask';

/** One segment of a tape diagram; without a label it shows its size. */
export const piece = (size: number, tone: Tone = 'a', label = num(size)): BarsFigure['rows'][number]['segments'][number] => ({
  size,
  label,
  tone,
});

/** The segment that is asked for. */
export const asked = (size: number, label = '?'): ReturnType<typeof piece> => piece(size, 'ask', label);

export type BarRow = BarsFigure['rows'][number];

/** One row of a tape diagram. */
export const row = (segments: BarRow['segments'], total?: string, label?: Text): BarRow => ({
  ...(label ? { label } : {}),
  segments,
  ...(total === undefined ? {} : { total }),
});

export const bars = (...rows: BarRow[]): BarsFigure => ({ kind: 'bars', rows });

/** Equal segments: `same(3, 6)` are three sixes. */
export const same = (times: number, size: number, tone: Tone = 'a', label = num(size)): BarRow['segments'] =>
  Array.from({ length: times }, () => piece(size, tone, label));

export const tableOf = (head: readonly (readonly [string, string])[], rows: TableFigure['rows']): TableFigure => ({
  kind: 'table',
  head: head.map(([cs, en]) => t(cs, en)),
  rows,
});

/** Only some lines of a table. */
export const someRows = (figure: TableFigure, which: readonly number[]): TableFigure => ({ ...figure, rows: figure.rows.filter((_, i) => which.includes(i)) });

// ---------------------------------------------------------------------------------------------
// Questions with one number as the answer
// ---------------------------------------------------------------------------------------------

/** A wrong answer a child really gives, and what leads to it. */
export interface Slip {
  value: number;
  why: Text;
}

export const slip = (value: number, cs: string, en: string): Slip => ({ value, why: t(cs, en) });

export interface Problem {
  /** Names the underlying fact; the skill is added in front of it. */
  key: string;
  prompt: Text;
  story?: Text;
  figure?: Figure;
  /** The picture of a statement, when it has to show the number that is claimed. */
  shown?: (value: number) => Figure;
  answer: number;
  /** Written behind the numbers on lanterns and behind the input of a lock. */
  unit?: string;
  /** Replaces the number on the lantern, for example with a time of day. */
  label?: (value: number) => string;
  /** Typical wrong answers, the most telling ones first. */
  slips: readonly (Slip | false | null | undefined)[];
  /** The statement for tunnels: "Vlnka chytila 17 komárů." */
  claim: (value: number) => Text;
  hints: Explanation[];
  solution: Explanation;
  /** Offsets of near misses that fill up the options; by default they follow the size. */
  near?: readonly number[];
  /** Smallest and largest value that still make sense as an option; without them 1 and no limit. */
  min?: number;
  max?: number;
}

const NEAR_ONES = t('Těsně vedle. Přepočítej to ještě jednou, pomalu.', 'Very close. Count it once more, slowly.');
const NEAR_TENS = t('Jednotky sedí. Přepočítej ještě desítky.', 'The ones are right. Check the tens again.');
const NEAR_ROUND = t('Skoro. Projdi si ten výpočet ještě jednou.', 'Almost. Go through the sum once more.');

function nearMisses(problem: Problem): Slip[] {
  const { answer } = problem;
  const offsets =
    problem.near ??
    (answer >= 100 && answer % 10 === 0
      ? [10, -10, 20, -20, 100, -100]
      : answer >= 20
        ? [1, -1, 10, -10, 2, -2]
        : [1, -1, 2, -2, 3, -3]);
  return offsets.map((offset) => ({
    value: answer + offset,
    why: Math.abs(offset) < 5 ? NEAR_ONES : Math.abs(offset) === 10 && answer >= 20 && answer < 100 ? NEAR_TENS : NEAR_ROUND,
  }));
}

/**
 * Is the difference of two numbers a believable wrong answer to "how many together"? For 26 + 27 it
 * would be 1, and nobody falls for that.
 */
export const farApart = (a: number, b: number): boolean => Math.abs(a - b) >= Math.min(a, b) / 2;

/** Slips that can stand as options: whole, positive, different from the answer and each other. */
export function usableSlips(problem: Problem): Slip[] {
  const seen = new Set([problem.answer]);
  const usable: Slip[] = [];
  for (const each of problem.slips) {
    if (!each || !Number.isInteger(each.value) || each.value < (problem.min ?? 1) || seen.has(each.value)) continue;
    if (problem.max !== undefined && each.value > problem.max) continue;
    seen.add(each.value);
    usable.push(each);
  }
  return usable;
}

/** All ways to take `size` of the items. */
function subsets<T>(items: readonly T[], size: number): T[][] {
  if (size === 0) return [[]];
  return items.flatMap((item, i) => subsets(items.slice(i + 1), size - 1).map((rest) => [item, ...rest]));
}

/**
 * Chooses wrong answers so that the right one is as often the smallest as the middle and the
 * largest: size must not give it away. Among equals the more telling slips win.
 */
export function chooseSlips(rng: Rng, problem: Problem, howMany: number): Slip[] {
  const slips = usableSlips(problem).slice(0, 7);
  const taken = new Set([problem.answer, ...slips.map((s) => s.value)]);
  const fillers = nearMisses(problem).filter(
    (each) => each.value >= (problem.min ?? 1) && !taken.has(each.value) && (problem.max === undefined || each.value <= problem.max),
  );
  const candidates = [
    ...slips.map((each, i) => ({ each, cost: i, real: true })),
    ...fillers.map((each, i) => ({ each, cost: 7 + i, real: false })),
  ];
  const wantedBelow = rng.int(0, howMany);
  let best: Slip[] | undefined;
  let bestCost = Infinity;
  for (const set of subsets(candidates, howMany)) {
    const below = set.filter(({ each }) => each.value < problem.answer).length;
    const cost =
      sum(set.map((c) => c.cost)) +
      Math.abs(below - wantedBelow) * 9 +
      (set.some((c) => c.real) ? 0 : 4) +
      rng.next() * 3;
    if (cost < bestCost) {
      bestCost = cost;
      best = set.map((c) => c.each);
    }
  }
  if (!best) throw new Error(`not enough wrong answers for ${problem.key}`);
  return best;
}

export const labelOf = (problem: Problem, value: number): string => {
  if (problem.label) return problem.label(value);
  return glue(problem.unit ? `${num(value)} ${problem.unit}` : num(value));
};

/** Mixes the right option with the wrong ones. */
export function shuffleOptions(
  rng: Rng,
  right: Option,
  wrong: readonly Option[],
): { options: Option[]; correct: number } {
  const options = rng.shuffle([right, ...wrong]);
  return { options, correct: options.indexOf(right) };
}

const IS_TRUE = t('Správně je ANO.', 'The answer is YES.');
const IS_FALSE = t('Správně je NE.', 'The answer is NO.');

/** Tells which tunnel is right. */
export const verdict = (solution: Explanation, truth: boolean): Explanation => ({
  ...solution,
  text: join(solution.text, truth ? IS_TRUE : IS_FALSE),
});

export const keyOf = (skill: SkillId, key: string): string => `${skill}|${key}`;

/** Lanterns at tier 3 sometimes come in fours, one step closer to the five offers of the exam. */
export const optionCount = (tier: Tier, rng: Rng): number => (tier === 3 && chance(rng, 0.35) ? 4 : 3);

/** Turns a question into a task for lanterns (`pick`), a number lock or two tunnels. */
export function pose(
  skill: SkillId,
  tier: Tier,
  mechanic: Mechanic,
  rng: Rng,
  problem: Problem,
): Task {
  const base = {
    skill,
    tier,
    key: keyOf(skill, problem.key),
    ...(problem.story ? { story: problem.story } : {}),
    ...(problem.figure ? { figure: problem.figure } : {}),
    hints: problem.hints,
  };
  if (mechanic === 'lock') {
    return {
      ...base,
      mechanic,
      prompt: problem.prompt,
      answer: problem.answer,
      ...(problem.unit ? { unit: problem.unit } : {}),
      solution: problem.solution,
    };
  }
  if (mechanic === 'tunnel') {
    const truth = chance(rng, 0.5);
    const shown = truth ? problem.answer : tunnelSlip(rng, problem);
    return {
      ...base,
      ...(problem.shown ? { figure: problem.shown(shown) } : {}),
      mechanic,
      prompt: problem.claim(shown),
      truth,
      solution: verdict(problem.solution, truth),
    };
  }
  if (mechanic === 'pick') {
    const wrong = chooseSlips(rng, problem, optionCount(tier, rng) - 1);
    const task: PickTask = {
      ...base,
      mechanic,
      prompt: problem.prompt,
      ...shuffleOptions(
        rng,
        { label: labelOf(problem, problem.answer) },
        wrong.map(({ value, why }) => ({ label: labelOf(problem, value), why })),
      ),
      solution: problem.solution,
    };
    return task;
  }
  return unsupported(skill, mechanic);
}

/** The false number of a tunnel: usually a real slip, now and then a near miss. */
function tunnelSlip(rng: Rng, problem: Problem): number {
  const slips = usableSlips(problem).slice(0, 4);
  if (slips.length > 0 && chance(rng, 0.8)) {
    return weighted(rng, slips.map((each, i) => [each.value, 4 - i] as const));
  }
  return (chooseSlips(rng, problem, 1)[0] as Slip).value;
}

export function unsupported(skill: SkillId, mechanic: Mechanic): never {
  throw new Error(`${skill} cannot be played as "${mechanic}"`);
}

// ---------------------------------------------------------------------------------------------
// Questions whose answers are more than numbers
// ---------------------------------------------------------------------------------------------

type Told = Pick<PickTask, 'key' | 'prompt' | 'story' | 'figure' | 'hints' | 'solution'>;

export interface Choice extends Told {
  right: Option;
  /** The most telling ones first; only as many as there are lanterns are taken. */
  wrong: readonly Option[];
}

/** Names, days, times or pictures to choose from. A long answer stands on the card, and only its letter on the lantern. */
export function offer(skill: SkillId, tier: Tier, mechanic: 'pick' | 'gates', rng: Rng, { key, right, wrong, ...told }: Choice): PickTask {
  const { options, correct } = shuffleOptions(rng, right, wrong.slice(0, optionCount(tier, rng) - 1));
  return { skill, tier, mechanic, key: keyOf(skill, key), ...told, options: options.map((option, i) => (option.text ? { ...option, label: 'ABCD'[i] as string } : option)), correct };
}

/** A question with a name, a time or a day as the answer. */
export interface Named extends Told {
  /** The statement for tunnels: "Vlak do Dubiny jede v 8:05." */
  claim: (label: string) => Text;
  right: string;
  /** The most telling ones first; what comes twice is left out. */
  wrong: readonly { label: string; why: Text }[];
}

/** Turns it into lanterns or tunnels. */
export function poseNamed(skill: SkillId, tier: Tier, mechanic: Mechanic, rng: Rng, { claim, right, wrong, ...told }: Named): Task {
  const others = wrong.filter(({ label }, i) => label !== right && wrong.findIndex((each) => each.label === label) === i);
  if (mechanic === 'pick') return offer(skill, tier, mechanic, rng, { ...told, right: { label: right }, wrong: others });
  if (mechanic !== 'tunnel') return unsupported(skill, mechanic);
  const truth = chance(rng, 0.5);
  const said = truth ? right : weighted(rng, others.slice(0, 3).map(({ label }, i) => [label, 3 - i] as const));
  return state(skill, tier, { ...told, prompt: claim(said), truth });
}

export interface Statement extends Told {
  truth: boolean;
}

/** A sentence that is true or not. */
export const state = (skill: SkillId, tier: Tier, { key, solution, ...told }: Statement): TunnelTask => ({
  skill,
  tier,
  mechanic: 'tunnel',
  key: keyOf(skill, key),
  ...told,
  solution: verdict(solution, told.truth),
});

// ---------------------------------------------------------------------------------------------
// Swarms and rows
// ---------------------------------------------------------------------------------------------

export interface HuntPlan {
  key: string;
  prompt: Text;
  /** Labels that fit the prompt; 3 to 5 of them are used. */
  good: readonly string[];
  bad: readonly string[];
  /** Those of the good ones that have to be in the swarm: words that come back. */
  must?: readonly string[];
  /** Hints and the solution get the labels that made it into the swarm. */
  hints: (good: string[], bad: string[]) => Explanation[];
  solution: (good: string[]) => Explanation;
}

/** A swarm of 8 or 9 items, 3 to 5 of them good. */
export function hunt(skill: SkillId, tier: Tier, rng: Rng, plan: HuntPlan): HuntTask {
  const goodLabels = [...new Set(plan.good)];
  const badLabels = [...new Set(plan.bad)].filter((label) => !goodLabels.includes(label));
  const size = rng.int(8, 9);
  const wanted = Math.max(
    size - badLabels.length,
    Math.min(rng.int(3, 5), goodLabels.length),
  );
  const must = goodLabels.filter((label) => plan.must?.includes(label));
  const good = [...must, ...rng.shuffle(goodLabels.filter((label) => !must.includes(label)))].slice(0, wanted);
  const bad = rng.shuffle(badLabels).slice(0, size - good.length);
  if (good.length < 3 || good.length > 5 || good.length + bad.length < 8) {
    throw new Error(`the swarm "${plan.key}" has ${good.length} good and ${bad.length} bad items`);
  }
  return {
    skill,
    tier,
    mechanic: 'hunt',
    key: keyOf(skill, plan.key),
    prompt: plan.prompt,
    items: rng.shuffle([
      ...good.map((label) => ({ label: glue(label), good: true })),
      ...bad.map((label) => ({ label: glue(label), good: false })),
    ]),
    hints: plan.hints(good, bad),
    solution: plan.solution(good),
  };
}

export interface ChainPlan {
  key: string;
  prompt: Text;
  given: [number, number, number];
  /** The members that follow. */
  next: readonly number[];
  /** Typical wrong continuations for the row with the given index, the best ones first. */
  wrong: (row: number, right: number, previous: number) => readonly number[];
  hints: Explanation[];
  solution: Explanation;
}

/** Rows of three numbers; the right one comes at a random place and is not always the middle one. */
export function chain(skill: SkillId, tier: Tier, rng: Rng, plan: ChainPlan): ChainTask {
  let previous = plan.given[2];
  const rows = plan.next.map((right, row) => {
    const wrong = plan
      .wrong(row, right, previous)
      .concat([right + 1, right - 1, right + 2, right - 2])
      .filter((value, i, all) => value > 0 && value !== right && value !== previous && all.indexOf(value) === i)
      .slice(0, 5);
    const below = wrong.filter((value) => value < right);
    const above = wrong.filter((value) => value > right);
    const wantBelow = Math.max(2 - above.length, Math.min(below.length, rng.int(0, 2)));
    const options = rng.shuffle([right, ...below.slice(0, wantBelow), ...above.slice(0, 2 - wantBelow)]);
    previous = right;
    return { options, correct: options.indexOf(right) };
  });
  return {
    skill,
    tier,
    mechanic: 'chain',
    key: keyOf(skill, plan.key),
    prompt: plan.prompt,
    given: plan.given,
    rows,
    hints: plan.hints,
    solution: plan.solution,
  };
}
