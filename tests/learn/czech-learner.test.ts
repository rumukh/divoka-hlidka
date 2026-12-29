import { describe, expect, it } from 'vitest';

import { Random } from '../../src/core/rng';
import { SKILL_INFO, knownIn, skillsWith, subjectOf } from '../../src/learn/curriculum';
import { Learner, PAGE_READ, WORD_DAYS } from '../../src/learn/learner';
import { PAGES, POST_PAGES } from '../../src/learn/pages';
import { SKILLS } from '../../src/learn/types';
import type { LearnSettings, LearnState, Mechanic, SkillId, Task, TaskRequest, Tier } from '../../src/learn/types';

/** What the learner needed for Czech and never for maths: subjects, words that come back, and pages. */

const FREE: LearnSettings = { disabled: [], maxTier: 3 };
const CZECH = SKILLS.filter((id) => subjectOf(id) === 'czech');
const MATHS = SKILLS.filter((id) => subjectOf(id) === 'maths');
const learnerOn = (day: number, state?: LearnState, settings = FREE, seed = 'czech'): Learner => new Learner(state, settings, new Random(`${seed} ${day}`), day);
const answer = (learner: Learner, task: Task, right: boolean, missed?: string[]) => learner.report({ task, firstTry: right, hintUsed: false, wrong: right ? 0 : 1, ms: 5000, ...(missed ? { missed } : {}) });
const pick = (...skills: SkillId[]): TaskRequest => ({ skills, mechanic: 'pick' });
const play = (learner: Learner, request: TaskRequest, howMany: number, right = true): Task[] =>
  Array.from({ length: howMany }, () => {
    const task = learner.next(request);
    answer(learner, task, right);
    return task;
  });

describe('two subjects', () => {
  it('do not judge each other: quick at sums is not quick at spelling', () => {
    const learner = learnerOn(1);
    play(learner, pick('calc.addsub', 'calc.muldiv', 'story.steps'), 30);
    // Czech goes badly, so its tiers want long evidence…
    play(learner, pick('words.meaning', 'grammar.kinds'), 8, false);
    play(learner, pick('words.family'), 6);
    expect(learner.state.skills['words.family']?.tier).toBe(1);
    // …while a new topic in maths still goes up after two right answers.
    play(learner, pick('unknown.box'), 2);
    expect(learner.state.skills['unknown.box']?.tier).toBe(2);
  });

  it('never take each other’s place', () => {
    for (let i = 0; i < 20; i++) {
      const noMaths = learnerOn(1, undefined, { disabled: [...MATHS], maxTier: 3 }, `a${i}`);
      expect(subjectOf(noMaths.next(pick('calc.muldiv')).skill)).toBe('maths');
      const noCzech = learnerOn(1, undefined, { disabled: [...CZECH], maxTier: 3 }, `b${i}`);
      expect(subjectOf(noCzech.next({ skills: ['spell.first'], mechanic: 'hunt' }).skill)).toBe('czech');
      const some = learnerOn(1, undefined, { disabled: ['spell.first'], maxTier: 3 }, `c${i}`).next({ skills: ['spell.first'], mechanic: 'hunt' });
      expect([some.mechanic, subjectOf(some.skill), some.skill === 'spell.first']).toEqual(['hunt', 'czech', false]);
    }
  });

  it('ask in another way when nothing that is left can be asked as planned', () => {
    const onlyReading: LearnSettings = { disabled: CZECH.filter((id) => !id.startsWith('read.')), maxTier: 3 };
    const task = learnerOn(1, undefined, onlyReading).next({ skills: ['spell.first'], mechanic: 'hunt', or: ['pick', 'tunnel'] });
    expect(task.skill.startsWith('read.')).toBe(true);
    expect(task.mechanic).toBe('pick');
  });

  it('remember their own last tasks', () => {
    const learner = learnerOn(1);
    const maths = play(learner, pick('calc.addsub', 'calc.muldiv', 'story.steps'), 50).map(({ key }) => key);
    const czech = play(learner, pick('spell.first', 'words.meaning', 'grammar.kinds'), 50).map(({ key }) => key);
    const { history } = learner.state;
    expect(history.filter((key) => maths.includes(key))).toEqual(maths.slice(-40));
    expect(history.filter((key) => czech.includes(key))).toEqual(czech.slice(-40));
    expect(learnerOn(2, JSON.parse(JSON.stringify(learner.state)) as LearnState).state).toEqual(learner.state);
  });
});

describe('single words', () => {
  it('have to be right one by one before a tier is done', () => {
    const learner = learnerOn(1);
    const seen = new Set<string>();
    for (let i = 0; i < 40 && (learner.state.skills['spell.first']?.tier ?? 1) === 1; i++) {
      const task = learner.next({ skills: ['spell.first'], mechanic: 'tunnel' });
      answer(learner, task, true);
      seen.add(task.item as string);
    }
    expect(seen.size).toBe(SKILL_INFO['spell.first'].words);
    // A new tier wants new proof.
    expect(learner.state.skills['spell.first']).toMatchObject({ tier: 2, right: [], stars: { 1: 3 } });
  });

  it('count for all that were caught in a swarm', () => {
    const learner = learnerOn(1);
    const task = learner.next({ skills: ['spell.first'], mechanic: 'hunt' });
    answer(learner, task, true);
    const good = task.mechanic === 'hunt' ? task.items.filter((item) => item.good).map((item) => item.item) : [];
    expect(learner.state.skills['spell.first']?.right?.slice().sort()).toEqual(good.slice().sort());
  });

  it('come back after a mistake, on later days, until they stick', () => {
    let day = 10;
    const first = learnerOn(day);
    const task = first.next(pick('spell.first'));
    const word = task.item as string;
    answer(first, task, false, [word]);
    // No skill comes twice in a row, so something else has to be in between.
    const between = (learner: Learner): void => void play(learner, pick('calc.addsub'), 1);
    between(first);
    let { state } = first;
    expect(first.comingBack()).toEqual([{ skill: 'spell.first', word, due: day + 1 }]);
    // Not on the same day.
    expect(play(learnerOn(day, state), pick('spell.first'), 6).map(({ item }) => item)).not.toContain(word);
    for (const [i, wait] of WORD_DAYS.entries()) {
      day += wait;
      const learner = learnerOn(day, state);
      const again = learner.next({ skills: ['words.family', 'spell.first', 'grammar.kinds'], mechanic: 'pick', review: true });
      expect([again.skill, again.item], `review ${i}`).toEqual(['spell.first', word]);
      answer(learner, again, true);
      between(learner);
      ({ state } = learner);
    }
    expect(state.items).toBeUndefined();
  });

  it('start again when they go wrong again, and are asked in every way', () => {
    const items = { 'spell.first|kobyla': { box: 2, due: 5 }, 'spell.first|nabídka': { box: 0, due: 5 }, 'spell.first|byla': { box: 1, due: 5 } };
    const state: LearnState = { version: 1, skills: {}, history: [], items };
    const words = (task: Task): (string | undefined)[] => (task.mechanic === 'hunt' ? task.items.map(({ item }) => item) : [task.item]);
    for (const mechanic of ['pick', 'tunnel', 'hunt'] as Mechanic[]) {
      for (let i = 0; i < 10; i++) {
        const task = learnerOn(5, state, FREE, `${mechanic}${i}`).next({ skills: ['spell.first'], mechanic });
        expect(words(task).some((word) => word === 'kobyla' || word === 'nabídka'), task.key).toBe(true);
      }
    }
    // "byla" sounds like "bila": it comes back in its sentence.
    const sentence = learnerOn(5, { ...state, items: { 'spell.first|byla': { box: 1, due: 5 } } }).next(pick('spell.first'));
    expect(sentence.figure).toEqual({ kind: 'paper', lines: ['Sova b_la celou noc na lovu.'] });
    const learner = learnerOn(5, state);
    answer(learner, learner.next(pick('spell.first')), false, ['kobyla']);
    expect(learner.state.items?.['spell.first|kobyla']).toEqual({ box: 0, due: 6 });
  });

  it('call for their topic only where they can be asked', () => {
    const met = { tier: 2, stars: { 1: 3, 2: 0, 3: 0 }, recent: [], misses: 0, attempts: 5, firstTry: 5, pace: 0, last: 0, due: 9, box: 0, taught: [] } as const;
    const skills = { 'words.meaning': { ...met }, 'words.family': { ...met, due: 5 }, 'grammar.kinds': { ...met } } as unknown as LearnState['skills'];
    const state: LearnState = { version: 1, skills, history: [], items: { 'words.meaning|měkký': { box: 0, due: 3 } } };
    const ask = (mechanic: Mechanic): Task => learnerOn(5, state, FREE, mechanic).next({ skills: ['words.meaning', 'words.family', 'grammar.kinds'], mechanic, review: true });
    // An opposite comes back at any tier, but it does not fit into a swarm: there the topic that is due has its turn.
    for (const mechanic of ['pick', 'gates', 'tunnel'] as Mechanic[]) expect(ask(mechanic)).toMatchObject({ skill: 'words.meaning', item: 'měkký', tier: 2 });
    expect(ask('hunt').skill).toBe('words.family');
  });

  it('do not pile up without end', () => {
    const learner = learnerOn(1);
    for (let i = 0; i < 80; i++) answer(learner, learner.next(pick('spell.second')), false, [`slovo${i}`]);
    const words = learner.comingBack().map(({ word }) => word);
    expect(words).toHaveLength(24);
    expect(words).toContain('slovo79');
    expect(words).not.toContain('slovo0');
  });

  it('survive storage, and rubbish does not', () => {
    const stored = { version: 1, skills: {}, history: [], items: { 'spell.first|kobyla': { box: 9, due: 'x' }, 'calc.addsub|1': { box: 0, due: 1 }, 'no.skill|a': {}, 'spell.first|': {} }, pages: { library: { day: 3, asked: [0, 0, 99, 'x', 4] }, nowhere: { day: 1, asked: [] } } } as unknown as LearnState;
    expect(learnerOn(1, stored).state).toEqual({ version: 1, skills: {}, history: [], items: { 'spell.first|kobyla': { box: 2, due: 0 } }, pages: { library: { day: 3, asked: [0, 4] } } });
  });
});

describe('pages', () => {
  const FACT: TaskRequest = { skills: ['read.facts'], mechanic: 'tunnel' };
  const WHOLE: TaskRequest = { skills: ['read.whole'], mechanic: 'pick' };
  /** Three questions about one page, as a flight asks them. */
  function read(learner: Learner, right = true): Task[] {
    const first = learner.next(FACT);
    const { id } = first.page as { id: string };
    const rest = [FACT, WHOLE].map((request) => {
      const task = learner.next({ ...request, page: id });
      answer(learner, task, right);
      return task;
    });
    answer(learner, first, right);
    return [first, ...rest];
  }

  it('stay open for several questions, and none is asked twice', () => {
    const tasks = read(learnerOn(1));
    expect(new Set(tasks.map(({ page }) => page?.id)).size).toBe(1);
    expect(new Set(tasks.map(({ page }) => page?.ask)).size).toBe(3);
  });

  it('are new every time, first the easy ones, until all have been read', () => {
    let state: LearnState | undefined;
    const seen: string[] = [];
    for (let day = 1; day <= PAGES.length; day++) {
      const learner = learnerOn(day, state);
      seen.push(read(learner)[0]?.page?.id as string);
      ({ state } = learner);
      expect(learner.readPages()).toHaveLength(day);
    }
    expect(new Set(seen).size).toBe(PAGES.length);
    expect(PAGES.find(({ id }) => id === seen[0])?.tier).toBe(1);
    // Then the one that was read longest ago comes back, with other questions.
    const before = state?.pages;
    const again = read(learnerOn(100, state));
    const id = again[0]?.page?.id as string;
    expect(before?.[id]?.day).toBeLessThan(12);
    expect(before?.[id]?.asked).not.toContain(again[0]?.page?.ask);
  });

  it('that were broken off come first', () => {
    const learner = learnerOn(1);
    const task = learner.next(FACT);
    expect(learner.readPages()).toEqual([]);
    expect(PAGE_READ).toBe(2);
    expect(learnerOn(2, learner.state).next(FACT).page?.id).toBe(task.page?.id);
  });

  it('that were broken off are not lost when the first answer lifts her to the next tier', () => {
    const learner = learnerOn(1);
    answer(learner, learner.next(FACT), true);
    read(learner);
    const page = learnerOn(2, learner.state, { disabled: [], maxTier: 1 });
    const task = page.next(FACT);
    const up = learnerOn(3, { ...page.state, skills: { ...page.state.skills, 'read.facts': { ...page.state.skills['read.facts'], tier: 2 } } } as LearnState);
    const back = up.next(FACT);
    expect(back.page?.id).toBe(task.page?.id);
    expect(back.page?.ask).not.toBe(task.page?.ask);
    expect(up.readPages().map(({ id }) => id)).toContain(task.page?.id);
    // Then the harder ones follow.
    expect(learnerOn(4, up.state).next(FACT).tier).toBe(2);
  });

  it('are opened anew when there is nothing left to ask', () => {
    const only: LearnSettings = { disabled: CZECH.filter((id) => id !== 'read.whole'), maxTier: 3 };
    const learner = learnerOn(1, undefined, only);
    let open: string | undefined;
    const pages: string[] = [];
    for (let i = 0; i < 9; i++) {
      const task = learner.next({ skills: ['spell.first'], mechanic: 'hunt', or: ['pick', 'tunnel'], ...(open ? { page: open } : {}) });
      expect(task.skill).toBe('read.whole');
      open = task.page?.id as string;
      pages.push(`${open}|${task.page?.ask}`);
      answer(learner, task, true);
    }
    expect(new Set(pages).size).toBe(9);
  });

  it('that are too hard for one question do no harm', () => {
    // Facts go well, the whole does not: then a page is chosen for the facts.
    const skill = (tier: Tier) => ({ tier, stars: { 1: 3, 2: 0, 3: 0 }, recent: [], misses: 0, attempts: 5, firstTry: 5, pace: 0, last: 0, due: 9, box: 0, taught: [] });
    const state: LearnState = { version: 1, skills: { 'read.facts': skill(2), 'read.whole': skill(1) }, history: [] };
    const learner = learnerOn(1, state);
    const page = learner.next(FACT).page?.id as string;
    const hard = learner.next({ ...WHOLE, page });
    expect(hard.tier).toBe(2);
    expect(answer(learner, hard, false)).toEqual([]);
    expect(learner.state.skills['read.whole']).toMatchObject({ tier: 1, misses: 0, recent: [false] });
    answer(learner, learner.next({ ...WHOLE, page }), true);
    expect(learner.state.skills['read.whole']).toMatchObject({ tier: 1, recent: [false, true] });
  });

  it('that are too hard are not passed by two lucky guesses', () => {
    const skill = (tier: Tier) => ({ tier, stars: { 1: 0, 2: 0, 3: 0 }, recent: [], misses: 0, attempts: 0, firstTry: 0, pace: 0, last: 0, due: 9, box: 0, taught: [] });
    let state: LearnState = { version: 1, skills: { 'read.facts': skill(2), 'read.whole': skill(1) }, history: [] };
    [true, false, false, false, false, false, true].forEach((right, i) => {
      const learner = learnerOn(100 + 4 * i, state);
      const page = learner.next(FACT).page?.id as string;
      answer(learner, learner.next({ ...WHOLE, page }), right);
      ({ state } = learner);
    });
    expect(state.skills['read.whole']?.tier).toBe(1);
  });
});

/** Three weeks of play: six Czech tasks and three questions about a page every day. */
describe('a child who does well', () => {
  it('gets through the first tier in a few days and does not meet a word twice', () => {
    const taught = CZECH.filter((id) => knownIn(id, 1));
    let state: LearnState | undefined;
    const rng = new Random('well');
    let repeats = 0;
    for (let day = 1; day <= 21; day++) {
      const learner = new Learner(state, FREE, rng, day);
      let page: string | undefined;
      for (const mechanic of ['pick', 'hunt', 'tunnel', 'tunnel', 'pick', 'gates'] as Mechanic[]) {
        const known = new Set(learner.state.history);
        const task = learner.next({ skills: skillsWith(mechanic, 1, 'czech').filter((id) => !id.startsWith('read.')), mechanic });
        if (known.has(task.key)) repeats++;
        answer(learner, task, true);
      }
      for (const request of [{ skills: ['read.facts'], mechanic: 'tunnel' }, { skills: ['read.facts'], mechanic: 'pick' }, { skills: ['read.whole'], mechanic: 'pick' }] as TaskRequest[]) {
        const task = learner.next({ ...request, ...(page ? { page } : {}) });
        page = task.page?.id;
        answer(learner, task, true);
      }
      ({ state } = learner);
      if (day === 7) expect(taught.filter((id) => (state?.skills[id]?.stars[1] ?? 0) === 3).length).toBeGreaterThanOrEqual(6);
    }
    expect(repeats).toBe(0);
    expect(taught.every((id) => (state?.skills[id]?.tier ?? 1) === 3)).toBe(true);
  });

  it('learns what is new in world 2 and reads only letters there', () => {
    const fresh = CZECH.filter((id) => !knownIn(id, 1));
    let state: LearnState | undefined;
    const rng = new Random('post');
    let repeats = 0;
    const read = new Set<string>();
    for (let day = 1; day <= 21; day++) {
      const learner = new Learner(state, FREE, rng, day);
      for (const mechanic of ['pick', 'hunt', 'tunnel', 'gates', 'pick', 'tunnel'] as Mechanic[]) {
        const known = new Set(learner.state.history);
        const task = learner.next({ skills: skillsWith(mechanic, 1, 'czech', 2).filter((id) => fresh.includes(id)), mechanic, world: 2 });
        if (known.has(task.key)) repeats++;
        answer(learner, task, true);
      }
      const task = learner.next({ skills: ['read.whole'], mechanic: 'pick', world: 2 });
      read.add(task.page?.id as string);
      answer(learner, task, true);
      ({ state } = learner);
    }
    expect(repeats).toBe(0);
    expect(fresh.map((id) => state?.skills[id]?.tier)).toEqual(fresh.map(() => 3));
    expect([...read].every((id) => POST_PAGES.some((page) => page.id === id))).toBe(true);
    expect(read.size).toBeGreaterThan(8);
  });
});
