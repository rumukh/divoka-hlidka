import { pageOf } from '../learn/pages';
import type { Task, TaskResult } from '../learn/types';
import type { Challenge, ChallengeSpec, Option, TaskSource } from './types';

/**
 * What happens to a task, whoever solves it and wherever: how it begins, when it is done, what an answer is worth, when a
 * hint or the solution comes, and what the learning core gets to know. No movement and no pictures.
 */

/** A number lock takes numbers at once, also while the hero still shakes his head about the last one. */
export const TYPING: ReadonlySet<Challenge['phase']> = new Set(['enter', 'think', 'wrong']);

/** Is the wrong answer `given` the number from which the second hint goes on? Then the first step is done. */
export function isHalfway(task: Task, given: string): boolean {
  if (task.mechanic !== 'pick' && task.mechanic !== 'lock') return false;
  // Some of the spaces do not break lines, and those in 1 000 belong to the number.
  const joined = (text: string): string => text.replace(/\s/g, ' ').replace(/(\d) (?=\d{3}(?!\d))/g, '$1');
  const number = /^\d+/.exec(joined(given))?.[0];
  if (number === undefined) return false;
  // How the hints name a result on the way: "6 · 5 = 30", "V závorce je 10", "Dohromady ubíráš 40", "Je to 130 cm".
  const named = `(?:=|V závorce (?:je|jsou)|ubíráš) ?${number}(?!\\d)|je to ${number} (?:cm|m|km|g|kg|Kč|min)`;
  return new RegExp(named, 'i').test(joined(task.hints[1]?.text.cs ?? ''));
}

/** The page that lies open, for tasks that ask about the same one. */
export interface Desk {
  page: string | undefined;
  /** It was read some time ago, so it is shown again before the next question. */
  closed: boolean;
}

/** Asks the learning core for a task. The task says how it is played: it may be another way than was planned. */
export function ask(source: TaskSource, spec: ChallengeSpec, desk: Desk, id: number, world?: 2): Challenge {
  const { page } = desk;
  const task = source.next({
    skills: spec.skills,
    mechanic: spec.mechanic,
    ...(spec.or === undefined ? {} : { or: spec.or }),
    ...(spec.review === undefined ? {} : { review: spec.review }),
    ...(spec.maxTier === undefined ? {} : { maxTier: spec.maxTier }),
    ...(page === undefined ? {} : { page }),
    ...(world === undefined ? {} : { world }),
  });
  const lesson = source.lessonDue(task);
  const reading = task.page && (desk.closed || task.page.id !== page) ? pageOf(task.page.id) : undefined;
  if (task.page) {
    desk.page = task.page.id;
    desk.closed = false;
  }
  return {
    id,
    spec,
    task,
    lesson,
    reading,
    phase: 'enter',
    t: 0,
    options: [],
    distance: 0,
    anchor: -1,
    revealed: task.mechanic !== 'hunt',
    target: -1,
    row: 0,
    wrong: 0,
    hints: 0,
    solved: false,
    thinkMs: 0,
    limit: 0,
    lastWrong: -1,
    halfway: false,
    caught: 0,
    missed: new Set(),
  };
}

/** One answer that can be struck. */
export const answer = (label: string, good: boolean, x: number, y: number, more: Partial<Option> = {}): Option => ({ label, good, x, y, gone: false, ...more });

/** Whatever else is written or drawn on an answer. */
export const extras = (o: Partial<Option>): Partial<Option> => ({
  ...(o.figure ? { figure: o.figure } : {}),
  ...(o.text ? { text: o.text } : {}),
  ...(o.why ? { why: o.why } : {}),
  ...(o.item ? { item: o.item } : {}),
});

/** Books a right answer. True when the whole task is done with it. */
export function right(c: Challenge, index: number): boolean {
  if (index >= 0) (c.options[index] as Option).gone = true;
  c.caught++;
  if (c.task.mechanic === 'chain') return c.row >= c.task.rows.length - 1;
  if (c.task.mechanic === 'hunt') return !c.options.some((o) => o.good && !o.gone);
  return true;
}

/** Points for a task that is done. */
export function worth(c: Challenge): number {
  const quick = c.thinkMs < 7000 ? 100 : c.thinkMs < 14000 ? 50 : 0;
  return (c.solved ? 60 : c.wrong > 0 ? 130 : c.hints > 0 ? 200 : 300 + quick) * (c.spec.gold ? 1.5 : 1);
}

/** What the learning core gets to know about it. */
export const resultOf = (c: Challenge): TaskResult => ({
  task: c.task,
  firstTry: c.wrong === 0 && c.hints === 0,
  hintUsed: c.hints > 0,
  wrong: c.wrong,
  ms: Math.round(c.thinkMs),
  ...(c.missed.size > 0 ? { missed: [...c.missed] } : {}),
});

/** Books a wrong answer and says what comes now. */
export function wrong(c: Challenge, index: number, given = c.options[index]?.label ?? ''): 'solution' | 'hint' | null {
  c.wrong++;
  c.lastWrong = index;
  c.halfway = isHalfway(c.task, given);
  if (index >= 0) (c.options[index] as Option).gone = true;
  const word = c.options[index]?.item;
  if (word) c.missed.add(word);
  // Of a swarm only the words that went wrong come back, of everything else the one that was asked for.
  if (c.task.mechanic !== 'hunt' && c.task.item) c.missed.add(c.task.item);
  const left = c.options.filter((o) => !o.gone).length;
  const enough = c.task.mechanic === 'hunt' ? c.wrong >= 3 : c.task.mechanic === 'chain' ? left <= 1 : c.wrong >= 2 || (c.options.length > 0 && left <= 1);
  if (enough && !c.solved) {
    if (c.task.mechanic === 'chain') return null;
    c.solved = true;
    for (const o of c.options) if (o.good && !o.gone && o.item) c.missed.add(o.item);
    return 'solution';
  }
  if (c.hints >= c.task.hints.length) return null;
  // Who has done the first step needs the second hint: the first one asks for the number just given.
  c.hints = c.halfway ? 2 : c.hints + 1;
  return 'hint';
}

/** Shows the next hint. Returns false when there is none left. */
export function hint(c: Challenge | null): boolean {
  if (!c || c.phase !== 'think' || c.solved || c.hints >= c.task.hints.length) return false;
  c.hints++;
  return true;
}

/** Medal for a share of the points of a careful player, and for how much was known. */
export function medalFor(points: number, par: number, answers: number, firstTry: number, helped: number): 1 | 2 | 3 | 4 {
  const share = points / par;
  // Asking for a hint is a good habit: such answers still count for more than half.
  const known = answers > 0 ? (firstTry + 0.6 * helped) / answers : 0;
  return share >= 0.9 && known >= 0.85 ? 4 : share >= 0.72 && known >= 0.6 ? 3 : share >= 0.5 && known >= 0.3 ? 2 : 1;
}
