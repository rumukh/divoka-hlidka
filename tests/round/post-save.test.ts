import { describe, expect, it } from 'vitest';

import { FixedTasks } from '../../src/dev/fixed-tasks';
import { Bot } from '../../src/round/bot';
import { COURSE, courseCost } from '../../src/round/course';
import { POST_LOOKS } from '../../src/round/looks';
import { Round } from '../../src/round/round';
import { OAK } from '../../src/round/rounds/oak';
import { STAMPS, stampsOf } from '../../src/round/stamps';
import { ROUND_IDS, type RoundDef, type RoundId, type RoundResult } from '../../src/round/types';
import { bookDaily, bookRound, buyPost, newPost, postLookOf, restorePost, roundOpen, settlePost, stampsLeft, studyPost } from '../../src/save/post';
import { newPilot, restorePilot } from '../../src/save/save';

const RESULT: RoundResult = { points: 6000, par: 8000, medal: 2, nuts: 300, letters: 12, lettersAll: 20, stamps: 1, found: [1], answers: 8, firstTry: 6, bestCombo: 20, bumps: 2, caught: 1, falls: 0, seen: 3, seconds: 400, air: 900, secrets: [], glided: 200, farthest: 40, climbed: 20, dizzy: 1, unseen: 2, sprung: 0, freed: 0, near: 3, races: 0, escapes: 0 };
const round = (id: RoundId): RoundDef => ({ ...OAK, id });

describe('a save and world 2', () => {
  it('is read when it comes from the time before world 2', () => {
    const { post: _post, world: _world, ...old } = JSON.parse(JSON.stringify(newPilot('Viktorka'))) as Record<string, unknown>;
    const pilot = restorePilot(old);
    expect(pilot?.post).toEqual(newPost());
    expect(pilot?.world).toBe(1);
    expect(pilot && roundOpen(pilot, 'oak')).toBe(true);
    expect(pilot && roundOpen(pilot, 'brook')).toBe(false);
  });

  it('is read when parts of it are damaged, and keeps the healthy ones', () => {
    const post = restorePost({ name: 7, who: 'nobody', crew: ['zrzka', 'nobody'], looks: { zrzka: { hat: 'beret' }, nobody: {} }, owned: ['hat:beret', 3], nuts: -5, rounds: { oak: { best: 900, medal: 9, stamps: [2, 2, 5], badges: ['scholar', 'x'], modes: 'night' }, moon: { best: 1 }, brook: null }, learned: { run: 99, fly: 1 }, tally: { letters: 'many', nuts: 12 }, feats: ['first', 'x'], daily: 'today', pause: { round: 'moon', at: {} } });
    expect(post).toMatchObject({ name: '', who: 'vlocka', crew: ['vlocka', 'zrzka'], nuts: 0, learned: { run: 3 }, tally: { nuts: 12 }, feats: ['first'], daily: { day: 0, row: 0, best: 0 }, pause: null });
    expect(post.rounds).toEqual({ oak: { plays: 0, best: 900, medal: 4, stamps: [2], letters: 0, lettersAll: 0, badges: ['scholar'], hollow: false, modes: [], air: 0 } });
    expect(post.owned).toContain('hat:beret');
    expect(post.looks.zrzka).toMatchObject({ hat: 'beret', fur: 'zrzka' });
  });
});

describe('booking', () => {
  it('pays once for what is new, keeps the best of all rounds, and opens the next one', () => {
    const pilot = newPilot('Viktorka');
    const first = bookRound(pilot, round('oak'), RESULT, 100);
    expect(first).toMatchObject({ firstTime: true, newStamps: [1], nuts: 300 + 40 + 60, part: false });
    expect(roundOpen(pilot, 'brook')).toBe(true);
    const better = { ...RESULT, points: 7000, medal: 3 as const, letters: 20, found: [0, 1], firstTry: 8, secrets: [0] };
    const second = bookRound(pilot, round('oak'), better, 100, 'night');
    expect(second).toMatchObject({ firstTime: false, record: true, newStamps: [0], newBadges: ['scholar', 'letters'], trial: 'night', hollow: true, nuts: 300 + 60 + 80 + 100 });
    const third = bookRound(pilot, round('oak'), RESULT, 101, 'night');
    expect(third).toMatchObject({ record: false, newStamps: [], newBadges: [], trial: null, hollow: false, nuts: 340 });
    expect(pilot.post.rounds.oak).toMatchObject({ plays: 3, best: 7000, medal: 3, stamps: [0, 1], letters: 20, badges: ['scholar', 'letters'], modes: ['night'], hollow: true });
    expect(pilot.post.nuts).toBe(first.nuts + second.nuts + third.nuts);
    expect(pilot.days.map(({ day, answers }) => [day, answers])).toEqual([[100, 16], [101, 8]]);
  });

  it('notices the end of a part, whoever joins then, and the feats, all of them once', () => {
    const pilot = newPilot('Viktorka');
    const parts = (['oak', 'brook', 'crowns', 'crowns'] as const).map((id) => bookRound(pilot, round(id), RESULT, 100).part);
    expect(parts).toEqual([false, false, true, false]);
    const news = settlePost(pilot);
    expect(news.colleagues).toEqual(['assapan']);
    expect(news.feats.map(({ id }) => id)).toEqual(expect.arrayContaining(['first', 'woods']));
    expect(settlePost(pilot)).toEqual({ colleagues: [], feats: [] });
  });

  it('counts days in a row with the daily mail, and pays the bonus once a day', () => {
    const pilot = newPilot('Viktorka');
    expect(bookDaily(pilot, 200, RESULT)).toMatchObject({ row: 1, nuts: 390 });
    expect(bookDaily(pilot, 200, RESULT)).toMatchObject({ row: 1, nuts: 300, record: false });
    expect(bookDaily(pilot, 201, RESULT)).toMatchObject({ row: 2, nuts: 400 });
    expect(bookDaily(pilot, 205, RESULT)).toMatchObject({ row: 1, nuts: 390 });
    expect(pilot.post.tally.days).toBe(3);
    // It is no round of the map.
    expect(pilot.post.rounds).toEqual({});
  });
});

describe('what can be had for it', () => {
  it('is a course that costs exactly the stamps there are', () => {
    expect(STAMPS).toHaveLength(ROUND_IDS.length * 3);
    for (const id of ROUND_IDS) expect(stampsOf(id).map((stamp) => stamp.id)).toEqual([1, 2, 3].map((n) => `${id}-${n}`));
    const pilot = newPilot('Viktorka');
    for (const id of ROUND_IDS) bookRound(pilot, round(id), { ...RESULT, found: [0, 1, 2] }, 100);
    for (const { id, steps } of COURSE) for (let i = 0; i < steps.length; i++) expect(studyPost(pilot, id)).toBe(true);
    expect(courseCost(pilot.post.learned)).toBe(STAMPS.length);
    expect(stampsLeft(pilot)).toBe(0);
    expect(COURSE.some(({ id }) => studyPost(pilot, id))).toBe(false);
  });

  it('is a wardrobe in which nothing needs more than three rounds, and everything together thirty', () => {
    const walk = new Round(OAK, new FixedTasks(), 'wages');
    const bot = new Bot(walk, { think: 0.1 });
    for (let i = 0; i < 60 * 1500 && !walk.finished; i++) {
      bot.step();
      walk.events.length = 0;
    }
    expect(walk.finished, 'the bot has reached the end of the round').toBe(true);
    const pilot = newPilot('Viktorka');
    bookRound(pilot, OAK, walk.result(), 100);
    // What the same round brings when nothing about it is new any more.
    const wage = bookRound(pilot, OAK, walk.result(), 100).nuts;
    for (const { price } of POST_LOOKS) expect(price).toBeLessThanOrEqual(3 * wage);
    expect(POST_LOOKS.reduce((sum, { price }) => sum + price, 0)).toBeLessThanOrEqual(30 * wage);
  });

  it('is paid with nuts, belongs to everybody, and is not sold twice', () => {
    const pilot = newPilot('Viktorka');
    pilot.post.nuts = 350;
    expect(buyPost(pilot, 'hat', 'straw')).toBe(true);
    expect(pilot.post.nuts).toBe(0);
    expect(buyPost(pilot, 'hat', 'straw')).toBe(false);
    expect(buyPost(pilot, 'hat', 'beret')).toBe(false);
    expect(postLookOf(pilot, 'zrzka').fur).toBe('zrzka');
  });
});
