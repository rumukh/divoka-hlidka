/**
 * Which task comes next and what the child has learned. Pure and deterministic: the random source
 * and the day number come from outside, the state is plain data that can be stored as JSON.
 */

import { supports } from './curriculum';
import { GENERATORS } from './generators';
import { lessonFor } from './lessons';
import { SKILLS } from './types';
import type { LearnEvent, LearnSettings, LearnState, Lesson, Mechanic, Rng, SkillId, SkillState, Task, TaskRequest, TaskResult, Tier } from './types';

/** Days until a skill comes back after it went well for the first, second, third… time. */
export const REVIEW_DAYS = [1, 3, 7, 16] as const;

const STARS = 3;
/** Results remembered at the current tier. */
const RECENT = 8;
const HISTORY = 40;
/** Attempts to find a task that has not come up lately. */
const FRESH_TRIES = 20;
/** After so many skills in which the last answer went wrong no new one is opened. */
const SHAKY_LIMIT = 3;
/** Thinking times outside these limits say nothing (a lucky dash, a phone call). */
const PACE_MS = [500, 120_000] as const;

export const emptyLearnState = (): LearnState => ({ version: 1, skills: {}, history: [] });

const newSkill = (): SkillState => ({
  tier: 1,
  stars: { 1: 0, 2: 0, 3: 0 },
  recent: [],
  misses: 0,
  attempts: 0,
  firstTry: 0,
  pace: 0,
  last: -1,
  due: 0,
  box: 0,
  taught: [],
});

export type SkillStatus = 'new' | 'learning' | 'mastered' | 'review';

/** One skill as the star map and the parents' page show it. */
export interface SkillView {
  skill: SkillId;
  status: SkillStatus;
  tier: Tier;
  stars: Record<Tier, number>;
  attempts: number;
  /** Share of answers that were right at once, 0 to 1; undefined before the first answer. */
  firstTryRate: number | undefined;
  /** Mean thinking time of right answers in ms; undefined while there is none. */
  pace: number | undefined;
  /** Day of the next planned review; undefined for a new skill. */
  due: number | undefined;
  disabled: boolean;
}

export class Learner {
  private current: LearnState;
  private readonly settings: LearnSettings;
  private readonly rng: Rng;
  private readonly day: number;

  constructor(state: LearnState | undefined, settings: LearnSettings, rng: Rng, day: number) {
    this.current = restore(state);
    this.settings = settings;
    this.rng = rng;
    this.day = day;
  }

  /** Plain data for storage. Every change makes a new object. */
  get state(): LearnState {
    return this.current;
  }

  next(request: TaskRequest): Task {
    const candidates = this.candidates(request);
    const skill = this.choose(candidates, request.review === true);
    const tier = this.tierFor(skill, request) as Tier;
    const task = this.freshTask(skill, tier, request.mechanic);
    this.current = { ...this.current, history: [...this.current.history, task.key].slice(-HISTORY) };
    return task;
  }

  /** The introduction to be shown before this task, if the child has not seen it yet. */
  lessonDue(task: Task): Lesson | undefined {
    const lesson = lessonFor(task.skill, task.tier);
    return lesson && !this.skill(task.skill).taught.includes(task.tier) ? lesson : undefined;
  }

  markTaught(lesson: Lesson): void {
    const { taught } = this.skill(lesson.skill);
    if (!taught.includes(lesson.tier)) this.update(lesson.skill, { taught: [...taught, lesson.tier].sort() });
  }

  report({ task, firstTry, wrong, ms }: TaskResult): LearnEvent[] {
    const id = task.skill;
    const before = this.skill(id);
    const attempts = before.attempts + 1;
    const right = before.firstTry + (firstTry ? 1 : 0);
    this.update(id, {
      attempts,
      firstTry: right,
      pace: firstTry ? meanPace(before.pace, ms, right) : before.pace,
      last: this.day,
      ...this.planReview(before, firstTry),
    });
    // A task from a lower tier, asked for by the level, is practice: it moves no stars.
    if (task.tier !== before.tier) return [];
    return firstTry ? this.succeed(id) : this.stumble(id, wrong > 0);
  }

  view(): SkillView[] {
    return SKILLS.map((id) => {
      const skill = this.skill(id);
      return {
        skill: id,
        status: this.status(skill),
        tier: skill.tier,
        stars: { ...skill.stars },
        attempts: skill.attempts,
        firstTryRate: skill.attempts > 0 ? skill.firstTry / skill.attempts : undefined,
        pace: skill.pace > 0 ? skill.pace : undefined,
        due: skill.attempts > 0 ? skill.due : undefined,
        disabled: this.settings.disabled.includes(id),
      };
    });
  }

  // -------------------------------------------------------------------------------------------
  // Choosing
  // -------------------------------------------------------------------------------------------

  /** Tier of the next task in this skill; undefined when it cannot be played this way at all. */
  private tierFor(skill: SkillId, { mechanic, maxTier = 3 }: TaskRequest): Tier | undefined {
    const wanted = Math.min(this.skill(skill).tier, maxTier, this.settings.maxTier);
    const nearest = [wanted, wanted - 1, wanted - 2, wanted + 1, wanted + 2].filter((tier): tier is Tier => tier >= 1 && tier <= 3);
    return nearest.find((tier) => supports(skill, mechanic, tier));
  }

  private candidates(request: TaskRequest): SkillId[] {
    const playable = (skill: SkillId): boolean => this.tierFor(skill, request) !== undefined;
    const enabled = (skill: SkillId): boolean => !this.settings.disabled.includes(skill);
    const wanted = [...new Set(request.skills)].filter(playable);
    const choices = [wanted.filter(enabled), SKILLS.filter((skill) => playable(skill) && enabled(skill)), wanted, SKILLS.filter(playable)];
    const found = choices.find((skills) => skills.length > 0);
    if (!found) throw new Error(`no skill can be played as "${request.mechanic}"`);
    return found;
  }

  private choose(candidates: readonly SkillId[], review: boolean): SkillId {
    const previous = this.lastSeen(1);
    const others = candidates.filter((skill) => skill !== previous);
    const pool = this.rng.shuffle(others.length > 0 ? others : candidates);

    if (review) {
      const due = pool.filter((skill) => this.isDue(this.skill(skill)));
      if (due.length > 0) return first(due, (skill) => this.skill(skill).due);
    }
    const met = pool.filter((skill) => this.skill(skill).attempts > 0);
    const unseen = pool.filter((skill) => this.skill(skill).attempts === 0);
    const shaky = candidates.filter((skill) => this.skill(skill).tier === 1 && this.skill(skill).recent.at(-1) === false);
    if (unseen.length > 0 && (shaky.length < SHAKY_LIMIT || met.length === 0)) {
      // A new skill that was asked for but never answered waits until the others have had a turn.
      return first(unseen, (skill) => this.turn(skill));
    }
    return first(met, (skill) => this.turn(skill));
  }

  /** Skill of the n-th last task. */
  private lastSeen(n: number): string | undefined {
    return this.current.history[this.current.history.length - n]?.split('|')[0];
  }

  /** Smaller for skills that were practised longer ago. */
  private turn(skill: SkillId): number {
    const { history } = this.current;
    const at = history.findLastIndex((key) => key.startsWith(`${skill}|`));
    return at >= 0 ? at : this.skill(skill).last - 1_000_000;
  }

  private freshTask(skill: SkillId, tier: Tier, mechanic: Mechanic): Task {
    let best: Task | undefined;
    let bestAge = Infinity;
    for (let i = 0; i < FRESH_TRIES && bestAge >= 0; i++) {
      const task = GENERATORS[skill](tier, mechanic, this.rng);
      const age = this.current.history.lastIndexOf(task.key);
      if (age < bestAge) [best, bestAge] = [task, age];
    }
    return best as Task;
  }

  // -------------------------------------------------------------------------------------------
  // Judging
  // -------------------------------------------------------------------------------------------

  private succeed(id: SkillId): LearnEvent[] {
    const { tier, stars, recent } = this.skill(id);
    const results = [...recent, true].slice(-RECENT);
    const again = stars[tier] === STARS;
    const mastered = isMastered(results, this.isStrong(), again, tier);
    const lit = mastered ? STARS : Math.max(stars[tier], results.slice(-3).filter(Boolean).length >= 2 ? 2 : 1);
    this.update(id, { recent: results, misses: 0, stars: { ...stars, [tier]: lit } });

    const events: LearnEvent[] = lit > stars[tier] ? [{ type: 'star', skill: id, tier, stars: lit }] : [];
    if (mastered && tier < this.settings.maxTier) {
      const up = (tier + 1) as Tier;
      this.update(id, { tier: up, recent: [], misses: 0 });
      events.push({ type: 'tierUp', skill: id, tier: up });
    }
    return events;
  }

  /** An answer that needed a hint or a second try. Only wrong tries count as misses. */
  private stumble(id: SkillId, missed: boolean): LearnEvent[] {
    const { tier, recent, misses, taught } = this.skill(id);
    const inARow = missed ? misses + 1 : 0;
    this.update(id, { recent: [...recent, false].slice(-RECENT), misses: inARow });
    if (tier > 1 && inARow >= 2) {
      const down = (tier - 1) as Tier;
      // When the child comes back up, the lesson is there again.
      this.update(id, { tier: down, recent: [], misses: 0, taught: taught.filter((t) => t !== tier) });
      return [{ type: 'tierDown', skill: id, tier: down }];
    }
    if (tier === 1 && inARow >= 3) this.update(id, { misses: 0, taught: taught.filter((t) => t !== 1) });
    return [];
  }

  /** Has the child been answering well in general? Too few answers count in the child's favour. */
  private isStrong(): boolean {
    const met = Object.values(this.current.skills);
    const attempts = met.reduce((n, skill) => n + skill.attempts, 0);
    const right = met.reduce((n, skill) => n + skill.firstTry, 0);
    return attempts < 6 || right / attempts >= 0.7;
  }

  private isDue(skill: SkillState): boolean {
    return skill.attempts > 0 && skill.due <= this.day;
  }

  private planReview({ attempts, due, box }: SkillState, success: boolean): Pick<SkillState, 'due' | 'box'> {
    if (!success) return { box: 0, due: this.day + REVIEW_DAYS[0] };
    // Practice ahead of time keeps the interval, a passed review makes it longer.
    const next = attempts > 0 && due <= this.day ? Math.min(box + 1, REVIEW_DAYS.length - 1) : box;
    return { box: next, due: this.day + (REVIEW_DAYS[next] as number) };
  }

  private status(skill: SkillState): SkillStatus {
    if (skill.attempts === 0) return 'new';
    if (skill.stars[1] === STARS && this.isDue(skill)) return 'review';
    return skill.stars[this.settings.maxTier] === STARS ? 'mastered' : 'learning';
  }

  private skill(id: SkillId): SkillState {
    return this.current.skills[id] ?? newSkill();
  }

  private update(id: SkillId, change: Partial<SkillState>): void {
    this.current = { ...this.current, skills: { ...this.current.skills, [id]: { ...this.skill(id), ...change } } };
  }
}

/** The item with the smallest value; earlier ones win a tie. */
const first = <T>(items: readonly T[], value: (item: T) => number): T => items.reduce((best, item) => (value(item) < value(best) ? item : best));

const inLast = (results: readonly boolean[], n: number): number => (results.length < n ? -1 : results.slice(-n).filter(Boolean).length);

/**
 * Is the tier mastered? A world is played once, so a child who does well in general climbs quickly to
 * what is new for it: two right answers at the start are enough for the first two tiers, three for the
 * last one. Otherwise, and after a step down, the evidence has to be longer.
 */
export function isMastered(results: readonly boolean[], strong: boolean, again: boolean, tier: Tier): boolean {
  if (strong && !again) {
    if (tier < 3) return (results.length === 2 && inLast(results, 2) === 2) || inLast(results, 3) === 3 || inLast(results, 6) >= 5;
    return (results.length === 3 && inLast(results, 3) === 3) || inLast(results, 4) === 4 || inLast(results, 6) >= 5;
  }
  if (strong) return inLast(results, 5) === 5 || inLast(results, 7) >= 6;
  return inLast(results, 7) === 7 || inLast(results, 8) >= 7;
}

const meanPace = (mean: number, ms: number, count: number): number => {
  const time = Math.min(PACE_MS[1], Math.max(PACE_MS[0], ms));
  // The last dozen answers weigh most: children get faster.
  return Math.round(mean + (time - mean) / Math.min(count, 12));
};

/** Takes a stored state apart and keeps only what makes sense. */
function restore(stored: LearnState | undefined): LearnState {
  if (stored?.version !== 1) return emptyLearnState();
  const whole = (value: unknown, low: number, high: number, otherwise: number): number =>
    typeof value === 'number' && Number.isFinite(value) ? Math.min(high, Math.max(low, Math.round(value))) : otherwise;
  const list = <T>(value: unknown, fits: (item: unknown) => item is T): T[] => (Array.isArray(value) ? value.filter(fits) : []);
  const skills: LearnState['skills'] = {};
  for (const id of SKILLS) {
    const from = stored.skills?.[id];
    if (!from) continue;
    const attempts = whole(from.attempts, 0, 1e6, 0);
    skills[id] = {
      tier: whole(from.tier, 1, 3, 1) as Tier,
      stars: { 1: whole(from.stars?.[1], 0, STARS, 0), 2: whole(from.stars?.[2], 0, STARS, 0), 3: whole(from.stars?.[3], 0, STARS, 0) },
      recent: list(from.recent, (item): item is boolean => typeof item === 'boolean').slice(-RECENT),
      misses: whole(from.misses, 0, 9, 0),
      attempts,
      firstTry: whole(from.firstTry, 0, attempts, 0),
      pace: whole(from.pace, 0, PACE_MS[1], 0),
      last: whole(from.last, -1, 1e6, -1),
      due: whole(from.due, 0, 1e6, 0),
      box: whole(from.box, 0, REVIEW_DAYS.length - 1, 0),
      taught: [...new Set(list(from.taught, (item): item is Tier => item === 1 || item === 2 || item === 3))].sort(),
    };
  }
  return { version: 1, skills, history: list(stored.history, (item): item is string => typeof item === 'string').slice(-HISTORY) };
}
