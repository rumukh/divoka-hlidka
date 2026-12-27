import { describe, expect, it } from 'vitest';

import { addNews, affordable, breakOff, cards, chaptersDone, corners, isNew, looked, newGoods, noNews, onSale, onward, rises, standing, starsLooked, waiting } from '../../src/app/journey';
import { FixedTasks } from '../../src/dev/fixed-tasks';
import { ALBUM } from '../../src/game/album';
import { Bot } from '../../src/game/bot';
import { FEATS } from '../../src/game/feats';
import { Flight, type Snapshot, STEP } from '../../src/game/flight';
import { LEVELS } from '../../src/game/levels';
import { LOOK_ITEMS, type LookItem } from '../../src/game/looks';
import { type FlightEvent, LEVEL_IDS, type LevelId, LIBRARY } from '../../src/game/types';
import { emptyLearnState, PAGES, SKILLS, subjectOf } from '../../src/learn';
import { type LevelProgress, newPilot, type Pilot } from '../../src/save/save';

const DONE: LevelProgress = { plays: 1, best: 5000, medal: 2, gems: 0, badges: [], secret: false, modes: [], air: 200 };

/** A pilot who has finished the first `count` flights. */
function after(count: number, more: Partial<LevelProgress> = {}): Pilot {
  const pilot = newPilot('Blesk');
  for (const id of LEVEL_IDS.slice(0, count)) pilot.levels[id] = { ...DONE, ...more };
  return pilot;
}

/** Every Czech topic: with all of them switched off there is no library. */
const CZECH = SKILLS.filter((id) => subjectOf(id) === 'czech');

/** Flies a level with the bot and collects every moment at which it could be broken off. */
function pauses(id: LevelId): { at: Snapshot; event: FlightEvent; answers: number }[] {
  const flight = new Flight(LEVELS[id], new FixedTasks(), 'pause');
  const bot = new Bot(flight, { think: 0.2, explore: true });
  const out: { at: Snapshot; event: FlightEvent; answers: number }[] = [];
  for (let i = 0; i < 60 * 900 && !flight.finished; i++) {
    flight.step(bot.next(STEP));
    for (const event of flight.events.splice(0)) {
      const at = breakOff(flight, event);
      if (at) out.push({ at, event, answers: flight.answers });
    }
  }
  return out;
}
/** Flown once, outside of the tests, because a busy computer needs a while for it. */
const all = pauses('rapids');

describe('the big button of the title', () => {
  it('goes on: first a flight that was broken off, then the next one, then the map', () => {
    expect(onward(newPilot('Blesk'))).toEqual({ to: 'flight', level: 'cave' });
    const pilot = after(2);
    pilot.flown = 'czech';
    expect(onward(pilot)).toEqual({ to: 'flight', level: 'rapids' });
    pilot.pause = { level: 'rapids', mode: 'normal', at: (all[0] as (typeof all)[number]).at };
    expect(onward(pilot)).toEqual({ to: 'pause', pause: pilot.pause });
    const through = after(16);
    for (const id of LIBRARY.levels) through.levels[id] = { ...DONE };
    expect(onward(through)).toEqual({ to: 'map' });
  });

  it('takes maths and Czech in turns, as long as both have something new', () => {
    const next = (pilot: Pilot): string => {
      const { to, level } = onward(pilot) as { to: string; level?: LevelId };
      return level ?? to;
    };
    const pilot = after(2);
    expect(next(pilot)).toBe('books');
    pilot.levels.books = { ...DONE };
    pilot.flown = 'czech';
    expect(next(pilot)).toBe('rapids');
    pilot.levels.rapids = { ...DONE };
    pilot.flown = 'maths';
    expect(next(pilot)).toBe('ink');
    // Whoever is through with one subject goes on with the other.
    const world = after(16);
    world.flown = 'czech';
    expect(next(world)).toBe('books');
    const library = after(1);
    for (const id of LIBRARY.levels) library.levels[id] = { ...DONE };
    expect(next(library)).toBe('grove');
    // Parents have switched Czech off.
    pilot.settings.disabled = CZECH;
    expect(next(pilot)).toBe('mine');
  });

  it('finds the first gap of a pilot from the time of four flights', () => {
    const pilot = newPilot('Blesk');
    for (const id of ['cave', 'pond', 'town', 'storm'] as const) pilot.levels[id] = { ...DONE };
    pilot.flown = 'czech';
    expect(onward(pilot)).toEqual({ to: 'flight', level: 'grove' });
  });
});

describe('breaking a flight off', () => {
  it('is possible after every task and at the start of every part without one, but not before the first task', () => {
    expect(all.length).toBeGreaterThan(12);
    expect(all[0]?.event).toEqual({ type: 'challenge', phase: 'end' });
    expect(Math.min(...all.map((p) => p.answers))).toBe(1);
    const starts = new Set(new Flight(LEVELS.rapids, new FixedTasks(), 'x').path.starts);
    for (const { at } of all) expect(starts.has(at.s), `s = ${at.s}`).toBe(true);
  });

  it('skips no part: whoever leaves in the middle of one starts it again', () => {
    const begun = all.find((p) => p.event.type === 'section') as (typeof all)[number];
    const again = new Flight(LEVELS.rapids, new FixedTasks(), 'pause', { from: begun.at });
    again.step({ x: 0, y: 0, dash: false, echo: false, turbo: false });
    const index = (begun.event as Extract<FlightEvent, { type: 'section' }>).index;
    expect(again.events).toContainEqual({ type: 'section', index, zone: LEVELS.rapids.sections[index]?.zone });
    expect(again.answers).toBe(begun.answers);
  });

  it('offers to go on only while the flight is still the same and may be flown', () => {
    const pilot = after(2);
    const { at } = all[3] as (typeof all)[number];
    pilot.pause = { level: 'rapids', mode: 'normal', at };
    expect(waiting(pilot)).toBe(pilot.pause);
    // The script has another length now.
    pilot.pause = { level: 'rapids', mode: 'normal', at: { ...at, s: at.s + 7 } };
    expect(waiting(pilot)).toBeNull();
    pilot.pause = { level: 'rapids', mode: 'normal', at: { ...at, s: Number.NaN } };
    expect(waiting(pilot)).toBeNull();
    // Another way to fly before the first finish, and one that nobody knows.
    pilot.pause = { level: 'rapids', mode: 'wild', at };
    expect(waiting(pilot)).toBeNull();
    pilot.levels.rapids = { ...DONE };
    expect(waiting(pilot)).toBe(pilot.pause);
    pilot.pause = { level: 'rapids', mode: 'backwards' as never, at };
    expect(waiting(pilot)).toBeNull();
    // A flight that is closed for this player.
    pilot.pause = { level: 'castle', mode: 'normal', at };
    expect(waiting(pilot)).toBeNull();
    // A Czech flight of a player whose parents have switched Czech off.
    pilot.pause = { level: 'books', mode: 'normal', at: { ...at, s: LEVELS.books.sections[0]?.length as number } };
    expect(waiting(pilot)).toBe(pilot.pause);
    pilot.settings.disabled = CZECH;
    expect(waiting(pilot)).toBeNull();
  });
});

describe('the corners of the title', () => {
  const names = (pilot: Pilot): string => [...corners(pilot, 100).keys()].join(' ');
  const dots = (pilot: Pilot): string => [...corners(pilot, 100)].filter(([, dot]) => dot).map(([name]) => name).join(' ');

  it('are two for a newcomer, and the others come when they first matter', () => {
    expect(names(newPilot('Blesk'))).toBe('wardrobe stars');
    const one = after(1);
    expect(names(one)).toBe('map wardrobe stars');
    one.levels.cave = { ...DONE, gems: 2 };
    one.feats = ['first'];
    expect(names(one)).toBe('map school wardrobe feats stars');
    expect(names(after(2))).toBe('map crew wardrobe stars');
    const chapter = after(4);
    chapter.album = ['mlok'];
    chapter.crew.push('vlnka');
    expect(names(chapter)).toBe('map patrol crew wardrobe album stars');
  });

  it('have a dot while something new waits there, until somebody has looked', () => {
    const pilot = after(4);
    pilot.crew.push('vlnka');
    pilot.album = ['mlok'];
    pilot.feats = ['first'];
    expect(dots(pilot)).toBe('patrol crew album feats');
    looked(pilot, 'place', 'crew');
    expect(dots(pilot)).toContain('crew');
    looked(pilot, 'bat', 'vlnka');
    looked(pilot, 'animal', 'mlok');
    looked(pilot, 'feat', 'first');
    pilot.patrol = { day: 100, row: 1, best: 1 };
    expect(dots(pilot)).toBe('');
    pilot.album.push('plch');
    expect(dots(pilot)).toBe('album');
    expect(isNew(pilot, 'animal', 'plch')).toBe(true);
    expect(isNew(pilot, 'animal', 'mlok')).toBe(false);
  });

  it('have the Kniha nocí as soon as a page is whole', () => {
    const pilot = after(2);
    const [first, second] = PAGES.map(({ id }) => id) as [string, string];
    // One question alone does not make a page whole.
    pilot.learn = { ...emptyLearnState(), pages: { [first]: { day: 1, asked: [0] } } };
    expect(names(pilot)).not.toContain('pages');
    pilot.learn = { ...emptyLearnState(), pages: { [first]: { day: 1, asked: [0, 4] }, [second]: { day: 1, asked: [1, 3] } } };
    expect(names(pilot)).toContain('pages');
    looked(pilot, 'page', first);
    expect(dots(pilot)).toContain('pages');
    looked(pilot, 'page', second);
    expect(dots(pilot)).not.toContain('pages');
    pilot.settings.disabled = CZECH;
    expect(names(pilot)).not.toContain('pages');
  });

  it('show by a dot what stones and stardust can pay for', () => {
    const pilot = after(1);
    pilot.levels.cave = { ...DONE, gems: 1 };
    expect(affordable(pilot)).toEqual(['magnet']);
    expect(dots(pilot)).toBe('school');
    pilot.learned.magnet = 1;
    expect(dots(pilot)).toBe('');
    pilot.dust = 1e6;
    expect(dots(pilot)).toBe('wardrobe');
    looked(pilot, 'item', ...newGoods(pilot).map((i) => `${i.slot}:${i.id}`));
    expect(dots(pilot)).toBe('');
  });

  it('show by a dot that stars have been lit since the last visit', () => {
    const pilot = after(1);
    pilot.learn = { ...emptyLearnState(), skills: { 'calc.addsub': { tier: 1, stars: { 1: 2, 2: 0, 3: 0 }, recent: [], misses: 0, attempts: 2, firstTry: 2, pace: 0, last: 1, due: 1, box: 0, taught: [] } } };
    expect(dots(pilot)).toBe('stars');
    starsLooked(pilot);
    starsLooked(pilot);
    expect(dots(pilot)).toBe('');
    expect(pilot.seen.filter((s) => s.startsWith('stars:'))).toEqual(['stars:2']);
  });
});

describe('good news', () => {
  it('sells an item after a flight, after stars or after a goal', () => {
    const pilot = after(1);
    const item = (needs?: LookItem['needs']): LookItem => ({ id: 'x', slot: 'hat', name: { cs: '', en: '' }, price: 1, ...(needs ? { needs } : {}) });
    expect(onSale(pilot, item())).toBe(true);
    expect([onSale(pilot, item({ level: 'cave' })), onSale(pilot, item({ level: 'cave', medal: 3 })), onSale(pilot, item({ level: 'pond' }))]).toEqual([true, false, false]);
    expect([onSale(pilot, item({ stars: 0 })), onSale(pilot, item({ stars: 1 }))]).toEqual([true, false]);
    expect([onSale(pilot, item({ what: 'levels', goal: 1 })), onSale(pilot, item({ what: 'levels', goal: 2 }))]).toEqual([true, false]);
  });

  it('comes one after another, the greatest first', () => {
    const pilot = after(3);
    const before = standing(pilot);
    pilot.levels.mine = { ...DONE, gems: 3, medal: 3 };
    const animal = ALBUM[0] as (typeof ALBUM)[number];
    const news = addNews({ bats: ['vlnka'], feats: FEATS.slice(0, 5), creatures: [] }, { ...noNews(), creatures: [animal] });
    const list = cards(pilot, news, before, [
      { type: 'star', skill: 'calc.addsub', tier: 1, stars: 1 },
      { type: 'star', skill: 'calc.muldiv', tier: 1, stars: 3 },
      { type: 'tierUp', skill: 'calc.muldiv', tier: 2 },
      { type: 'tierDown', skill: 'story.steps', tier: 1 },
      { type: 'star', skill: 'calc.addsub', tier: 1, stars: 2 },
    ]);
    // What the flight through the mine unlocks in the wardrobe is up to the lists of the wardrobe.
    const goods = LOOK_ITEMS.some((i) => i.needs && 'level' in i.needs && i.needs.level === 'mine') ? ['goods'] : [];
    expect(list.map((c) => c.kind)).toEqual(['bat', 'animal', 'feats', 'feats', ...goods, 'skills', 'school']);
    expect(list.at(-2)).toEqual({ kind: 'skills', rises: [{ skill: 'calc.muldiv', tier: 2, stars: 0, up: true }, { skill: 'calc.addsub', tier: 1, stars: 2, up: false }] });
  });

  it('is silent when nothing has changed', () => {
    const pilot = after(3, { gems: 3 });
    expect(cards(pilot, noNews(), standing(pilot), [])).toEqual([]);
    expect(rises([{ type: 'tierDown', skill: 'calc.order', tier: 1 }])).toEqual([]);
  });

  it('knows which chapters are complete', () => {
    expect(chaptersDone(after(3))).toEqual([]);
    expect(chaptersDone(after(9))).toEqual(['cave', 'pond']);
  });
});
