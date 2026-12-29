/**
 * Which task comes next and what the child has learned. Pure and deterministic: the random source
 * and the day number come from outside, the state is plain data that can be stored as JSON.
 */

import { knownIn, SKILL_INFO, strandOf, subjectOf, supports } from './curriculum';
import { GENERATORS } from './generators';
import { lessonFor } from './lessons';
import { ALL_PAGES, pageOf, pagesOf } from './pages';
import type { Page } from './pages';
import { SKILLS } from './types';
import type { ItemState, LearnEvent, LearnSettings, LearnState, Lesson, Mechanic, PageState, Rng, SkillId, SkillState, SubjectId, Task, TaskRequest, TaskResult, Tier, Wish, WorldNumber } from './types';

/** Days until a skill comes back after it went well for the first, second, third… time. */
export const REVIEW_DAYS = [1, 3, 7, 16] as const;
/** The same for a single word that went wrong. After the last of these it is known and forgotten. */
export const WORD_DAYS = [1, 3, 7] as const;
/** After so many questions a page counts as read. */
export const PAGE_READ = 2;

const STARS = 3;
/** Results remembered at the current tier. */
const RECENT = 8;
const HISTORY = 40;
/** More words than this from one skill are not brought back: they would be a mountain. */
const MOUNTAIN = 24;
/** Attempts to find a task that has not come up lately. */
const FRESH_TRIES = 20;
/** A skill that is growing comes back after so many other tasks at the earliest. */
const PAUSE = 4;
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
  /** Questions about pages that came up since the learner sat down, as "page|number". */
  private readonly sitting = new Set<string>();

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
    const { mechanic, candidates } = this.candidates(request);
    const skill = this.choose(candidates, request, mechanic);
    const tier = this.tierFor(skill, mechanic, request) as Tier;
    const task = strandOf(skill) === 'read' ? this.question(skill, tier, mechanic, request) : this.freshTask(skill, tier, mechanic, request.world);
    this.current = { ...this.current, history: lately([...this.current.history, task.key], subjectOf(skill)) };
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

  report({ task, firstTry, wrong, ms, missed }: TaskResult): LearnEvent[] {
    const id = task.skill;
    if (SKILL_INFO[id].words) this.remember(task, firstTry, missed ?? []);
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
    if (task.tier < before.tier) return [];
    if (task.tier > before.tier && !firstTry) {
      // A harder one comes when a page is too hard for the second question on it. That is no step down, but
      // it ends the run: without that, two lucky guesses with any number of wrong answers between were enough.
      this.update(id, { recent: [...before.recent, false].slice(-RECENT) });
      return [];
    }
    return firstTry ? this.succeed(id) : this.stumble(id, wrong > 0);
  }

  /** Words that went wrong and will come back, the most urgent ones first. */
  comingBack(): { skill: SkillId; word: string; due: number }[] {
    return Object.entries(this.current.items ?? {})
      .map(([key, { due }]) => ({ skill: key.split('|')[0] as SkillId, word: key.slice(key.indexOf('|') + 1), due }))
      .sort((a, b) => a.due - b.due);
  }

  /** Pages of the Kniha nocí, or letters of world 2, that she has read, in the order of the book. */
  readPages(world: WorldNumber = 1): Page[] {
    return pagesOf(world).filter(({ id }) => (this.current.pages?.[id]?.asked.length ?? 0) >= PAGE_READ);
  }

  view(): SkillView[] {
    return SKILLS.map((id) => {
      const skill = this.skill(id);
      return {
        skill: id,
        status: this.status(id),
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
  private tierFor(skill: SkillId, mechanic: Mechanic, { maxTier = 3 }: TaskRequest): Tier | undefined {
    const wanted = Math.min(this.skill(skill).tier, maxTier, this.settings.maxTier);
    const nearest = [wanted, wanted - 1, wanted - 2, wanted + 1, wanted + 2].filter((tier): tier is Tier => tier >= 1 && tier <= 3);
    return nearest.find((tier) => supports(skill, mechanic, tier));
  }

  /** Skills to choose from, and how they are played: what was asked for, else something near it. */
  private candidates(request: TaskRequest): { mechanic: Mechanic; candidates: SkillId[] } {
    const enabled = (skill: SkillId): boolean => !this.settings.disabled.includes(skill);
    const wanted = [...new Set(request.skills)];
    const subjects = new Set(wanted.map(subjectOf));
    const own = SKILLS.filter((skill) => subjects.has(subjectOf(skill)) && knownIn(skill, request.world ?? 1));
    for (const pool of [wanted.filter(enabled), own.filter(enabled), wanted, own]) {
      for (const mechanic of [request.mechanic, ...(request.or ?? [])]) {
        const candidates = pool.filter((skill) => this.tierFor(skill, mechanic, request) !== undefined);
        if (candidates.length > 0) return { mechanic, candidates };
      }
    }
    throw new Error(`no skill can be played as "${request.mechanic}"`);
  }

  private choose(candidates: readonly SkillId[], request: TaskRequest, mechanic: Mechanic): SkillId {
    const previous = this.lastSeen(1);
    const others = candidates.filter((skill) => skill !== previous);
    const pool = this.rng.shuffle(others.length > 0 ? others : candidates);

    if (request.review) {
      const due = pool.flatMap((skill) => {
        const { attempts, due: own } = this.skill(skill);
        const word = this.dueWords(skill, mechanic, this.tierFor(skill, mechanic, request) as Tier)[0];
        return attempts > 0 && (own <= this.day || word) ? [{ skill, day: Math.min(own, word?.due ?? Infinity) }] : [];
      });
      if (due.length > 0) return first(due, ({ day }) => day).skill;
    }
    const met = pool.filter((skill) => this.skill(skill).attempts > 0);
    const unseen = pool.filter((skill) => this.skill(skill).attempts === 0);
    const shaky = candidates.filter((skill) => this.skill(skill).tier === 1 && this.skill(skill).recent.at(-1) === false);
    if (unseen.length > 0 && (shaky.length < SHAKY_LIMIT || met.length === 0)) {
      // A new skill that was asked for but never answered waits until the others have had a turn.
      return first(unseen, (skill) => this.turn(skill));
    }
    const growing = met.filter((skill) => this.isGrowing(skill, request.world));
    return first(growing.length > 0 ? growing : met, (skill) => this.turn(skill));
  }

  /**
   * Is this something that world 2 brings and that is not mastered yet? Then it goes before what the child has known since world 1: that was
   * practised longer ago and would win every time. Not twice within a few tasks, though.
   */
  private isGrowing(skill: SkillId, world: WorldNumber = 1): boolean {
    if (world === 1 || SKILL_INFO[skill].world !== world || this.skill(skill).stars[this.settings.maxTier] === STARS) return false;
    return !this.current.history.slice(-PAUSE).some((key) => key.startsWith(`${skill}|`));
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

  private freshTask(skill: SkillId, tier: Tier, mechanic: Mechanic, world: WorldNumber = 1): Task {
    const items = this.dueWords(skill, mechanic, tier).map(({ word }) => word);
    const wish: Wish = { ...(items.length > 0 ? { items } : {}), ...(world > 1 ? { world } : {}) };
    let best: Task | undefined;
    let bestAge = Infinity;
    for (let i = 0; i < FRESH_TRIES && bestAge >= 0; i++) {
      const task = GENERATORS[skill](tier, mechanic, this.rng, wish);
      // A word that has to come back does so, even if it was asked yesterday.
      const age = wordsIn(task).some((word) => items.includes(word)) ? -1 : this.current.history.lastIndexOf(task.key);
      if (age < bestAge) [best, bestAge] = [task, age];
    }
    return best as Task;
  }

  /** A question about a page: the one that lies open, as long as it has anything to ask, or another one. */
  private question(skill: SkillId, tier: Tier, mechanic: Mechanic, { page: open, maxTier = 3, world = 1 }: TaskRequest): Task {
    const asks = (page: Page): number[] => page.asks.flatMap((ask, i) => (ask.skill === skill && ask.mechanic === mechanic ? [i] : []));
    const lying = open === undefined ? undefined : pageOf(open);
    const page = lying && asks(lying).some((i) => !this.sitting.has(`${lying.id}|${i}`)) ? lying : this.choosePage(world, tier, Math.min(maxTier, this.settings.maxTier), (each) => asks(each).some((i) => !this.page(each.id).asked.includes(i)), lying);
    const { asked } = this.page(page.id);
    const task = GENERATORS[skill](page.tier, mechanic, this.rng, { page: page.id, asked, ...(world > 1 ? { world } : {}) });
    const ask = task.page?.ask as number;
    this.sitting.add(`${page.id}|${ask}`);
    this.current = { ...this.current, pages: { ...this.current.pages, [page.id]: { day: this.day, asked: [...asked.filter((i) => i !== ask), ask] } } };
    return task;
  }

  /**
   * The next page: one that was broken off, also an easier one from before the last step up, then an unread one
   * of the right tier, then an easier one. When she knows them all, the oldest one comes back with its other
   * questions before anything harder is opened.
   */
  private choosePage(world: WorldNumber, tier: Tier, highest: number, left: (page: Page) => boolean, not?: Page): Page {
    const pages = pagesOf(world).filter((page) => page !== not);
    const read = (page: Page): number => this.page(page.id).asked.length;
    const unread = (of: number): Page | undefined => pages.find((page) => page.tier === of && read(page) === 0);
    const fits = pages.filter((page) => page.tier === tier);
    const broken = (page: Page): boolean => read(page) > 0 && read(page) < PAGE_READ && left(page);
    const oldest = (some: readonly Page[]): Page | undefined => (some.length > 0 ? first(some, (page) => this.page(page.id).day) : undefined);
    return (
      fits.find(broken) ??
      pages.find((page) => page.tier < tier && broken(page)) ??
      unread(tier) ??
      unread(tier - 1) ??
      unread(tier - 2) ??
      oldest(fits.filter(left)) ??
      (tier < highest ? unread(tier + 1) : undefined) ??
      (oldest(fits) as Page)
    );
  }
  private page(id: string): PageState {
    return this.current.pages?.[id] ?? { day: -1, asked: [] };
  }

  // -------------------------------------------------------------------------------------------
  // Single words
  // -------------------------------------------------------------------------------------------

  /**
   * Words of this skill that should come back today, the most urgent ones first; for a certain way of asking
   * only those that can be asked like that. An opposite does not fit into a swarm, and as long as it waits for
   * another way it must not call for its skill again and again.
   */
  private dueWords(skill: SkillId, mechanic?: Mechanic, tier: Tier = 1): { word: string; due: number }[] {
    if (!SKILL_INFO[skill].words) return [];
    const due = this.comingBack().filter((item) => item.skill === skill && item.due <= this.day);
    // The generator takes a word that has to come back whenever it can, so it is asked whether it can.
    return mechanic ? due.filter(({ word }) => wordsIn(GENERATORS[skill](tier, mechanic, this.rng, { items: [word] })).includes(word)) : due;
  }

  /** Keeps what went wrong, and lets go of what has been right often enough. */
  private remember(task: Task, firstTry: boolean, missed: readonly string[]): void {
    const { skill, tier } = task;
    const items = { ...this.current.items };
    const key = (word: string): string => `${skill}|${word}`;
    if (firstTry) {
      for (const word of wordsIn(task)) {
        const item = items[key(word)];
        if (!item || item.due > this.day) continue;
        const box = item.box + 1;
        if (box < WORD_DAYS.length) items[key(word)] = { box, due: this.day + (WORD_DAYS[box] as number) };
        else delete items[key(word)];
      }
      if (tier >= this.skill(skill).tier) this.update(skill, { right: [...new Set([...(this.skill(skill).right ?? []), ...wordsIn(task)])].slice(-(SKILL_INFO[skill].words as number)) });
    } else {
      for (const word of missed.length > 0 || !task.item ? missed : [task.item]) {
        delete items[key(word)];
        items[key(word)] = { box: 0, due: this.day + WORD_DAYS[0] };
      }
      const mine = Object.keys(items).filter((each) => each.startsWith(key('')));
      for (const old of mine.slice(0, Math.max(0, mine.length - MOUNTAIN))) delete items[old];
    }
    if (Object.keys(items).length > 0) this.current = { ...this.current, items };
    else {
      const { items: _none, ...rest } = this.current;
      this.current = rest;
    }
  }

  // -------------------------------------------------------------------------------------------
  // Judging
  // -------------------------------------------------------------------------------------------

  private succeed(id: SkillId): LearnEvent[] {
    const { tier, stars, recent, right = [] } = this.skill(id);
    const results = [...recent, true].slice(-RECENT);
    const again = stars[tier] === STARS;
    const mastered = isMastered(results, this.isStrong(subjectOf(id)), again, tier) && right.length >= (SKILL_INFO[id].words ?? 0);
    const lit = mastered ? STARS : Math.max(stars[tier], results.slice(-3).filter(Boolean).length >= 2 ? 2 : 1);
    this.update(id, { recent: results, misses: 0, stars: { ...stars, [tier]: lit } });

    const events: LearnEvent[] = lit > stars[tier] ? [{ type: 'star', skill: id, tier, stars: lit }] : [];
    if (mastered && tier < this.settings.maxTier) {
      const up = (tier + 1) as Tier;
      this.update(id, { tier: up, recent: [], misses: 0, ...afresh(id) });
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
      this.update(id, { tier: down, recent: [], misses: 0, taught: taught.filter((t) => t !== tier), ...afresh(id) });
      return [{ type: 'tierDown', skill: id, tier: down }];
    }
    if (tier === 1 && inARow >= 3) this.update(id, { misses: 0, taught: taught.filter((t) => t !== 1) });
    return [];
  }

  /** Has the child been answering well in this subject? Too few answers count in the child's favour. */
  private isStrong(subject: SubjectId): boolean {
    const met = SKILLS.filter((id) => subjectOf(id) === subject).map((id) => this.skill(id));
    const attempts = met.reduce((n, skill) => n + skill.attempts, 0);
    const right = met.reduce((n, skill) => n + skill.firstTry, 0);
    return attempts < 6 || right / attempts >= 0.7;
  }

  private isDue(id: SkillId): boolean {
    const { attempts, due } = this.skill(id);
    return attempts > 0 && (due <= this.day || this.dueWords(id).length > 0);
  }

  private planReview({ attempts, due, box }: SkillState, success: boolean): Pick<SkillState, 'due' | 'box'> {
    if (!success) return { box: 0, due: this.day + REVIEW_DAYS[0] };
    // Practice ahead of time keeps the interval, a passed review makes it longer.
    const next = attempts > 0 && due <= this.day ? Math.min(box + 1, REVIEW_DAYS.length - 1) : box;
    return { box: next, due: this.day + (REVIEW_DAYS[next] as number) };
  }

  private status(id: SkillId): SkillStatus {
    const skill = this.skill(id);
    if (skill.attempts === 0) return 'new';
    if (skill.stars[1] === STARS && this.isDue(id)) return 'review';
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

/** A new tier wants new proof, also from the words. */
const afresh = (id: SkillId): Partial<SkillState> => (SKILL_INFO[id].words ? { right: [] } : {});

/** The words that a right answer to this task has shown. */
function wordsIn(task: Task): string[] {
  const found = [task.item];
  if (task.mechanic === 'pick' || task.mechanic === 'gates') found.push(task.options[task.correct]?.item);
  if (task.mechanic === 'hunt') found.push(...task.items.map((each) => (each.good ? each.item : undefined)));
  return [...new Set(found)].filter((word) => word !== undefined);
}

/** Forgets the oldest task of a subject when it has too many. The other subject keeps its own. */
function lately(history: readonly string[], subject: SubjectId): string[] {
  const mine = history.filter((key) => subjectOfKey(key) === subject);
  if (mine.length <= HISTORY) return [...history];
  const oldest = history.findIndex((key) => subjectOfKey(key) === subject);
  return history.filter((_, i) => i !== oldest);
}

const CZECH = new Set<string>(SKILLS.filter((id) => subjectOf(id) === 'czech'));
const subjectOfKey = (key: string): SubjectId => (CZECH.has(key.split('|')[0] as string) ? 'czech' : 'maths');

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
      ...(SKILL_INFO[id].words ? { right: list(from.right, isText).slice(-(SKILL_INFO[id].words as number)) } : {}),
    };
  }

  const items: Record<string, ItemState> = {};
  for (const [key, item] of Object.entries(stored.items ?? {})) {
    if (!SKILL_INFO[key.split('|')[0] as SkillId]?.words || !/\|./.test(key)) continue;
    items[key] = { box: whole(item?.box, 0, WORD_DAYS.length - 1, 0), due: whole(item?.due, 0, 1e6, 0) };
  }
  const pages: Record<string, PageState> = {};
  for (const { id, asks } of ALL_PAGES) {
    const page = stored.pages?.[id];
    if (page) pages[id] = { day: whole(page.day, -1, 1e6, -1), asked: [...new Set(list(page.asked, (item): item is number => typeof item === 'number' && item in asks))] };
  }

  const history = list(stored.history, isText);
  for (const subject of ['maths', 'czech'] as const) {
    let extra = history.filter((key) => subjectOfKey(key) === subject).length - HISTORY;
    while (extra-- > 0) history.splice(history.findIndex((key) => subjectOfKey(key) === subject), 1);
  }
  return {
    version: 1,
    skills,
    history,
    ...(Object.keys(items).length > 0 ? { items } : {}),
    ...(Object.keys(pages).length > 0 ? { pages } : {}),
  };
}

const isText = (item: unknown): item is string => typeof item === 'string';
