import { beforeEach, describe, expect, it } from 'vitest';

import { ALBUM } from '../../src/game/album';
import { FEATS } from '../../src/game/feats';
import { LEVELS } from '../../src/game/levels';
import { measure, MOST } from '../../src/game/progress';
import { SCHOOL } from '../../src/game/school';
import { ALL_LEVELS, type FlightResult, LEVEL_IDS, type LevelId, LIBRARY } from '../../src/game/types';
import { emptyLearnState, PAGES, SKILLS, subjectOf } from '../../src/learn';
import { BADGE_DUST, bookFlight, bookPatrol, dress, give, landsOf, learn, levelOpen, lookOf, moonlight, newPilot, nextInLibrary, nextLevel, owns, patrolOpen, perksOf, restorePilot, SaveStore, settle, stones } from '../../src/save/save';

class FakeStorage {
  readonly map = new Map<string, string>();
  full = false;
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.full) throw new Error('quota');
    this.map.set(key, value);
  }
}

const result = (more: Partial<FlightResult> = {}): FlightResult => ({
  points: 1000, par: 2000, medal: 2, dust: 80, bugs: 30, bugsTotal: 50, gems: 1, answers: 6, firstTry: 4, bestCombo: 12, crashes: 2, stings: 1, seconds: 240, air: 150,
  secrets: [], near: 0, passes: 0, formations: 0, parries: 0, gold: 0, smashed: 0, races: 0, escapes: 0, foes: 0, ...more,
});

describe('saved games', () => {
  let storage: FakeStorage;
  beforeEach(() => {
    storage = new FakeStorage();
  });
  const open = (): SaveStore => new SaveStore(storage as unknown as Storage);

  it('come back after a restart, under a key of their own', () => {
    const first = open();
    first.add(newPilot('Blesk'));
    if (first.pilot) first.pilot.dust = 42;
    first.save();
    expect([...storage.map.keys()]).toEqual(['divoka-hlidka/v1']);
    expect(open().pilot?.name).toBe('Blesk');
    expect(open().pilot?.dust).toBe(42);
  });

  it('survive damaged data without losing the healthy pilots', () => {
    const first = open();
    first.add(newPilot('Ušanka'));
    const raw = JSON.parse(storage.map.get('divoka-hlidka/v1') as string);
    raw.pilots.push({ broken: true }, null);
    raw.pilots[0].dust = 'nonsense';
    raw.pilots[0].levels = { cave: { best: 500, medal: 9, gems: 7 }, nowhere: { best: 1 } };
    storage.map.set('divoka-hlidka/v1', JSON.stringify(raw));
    const again = open();
    expect(again.data.pilots).toHaveLength(1);
    expect(again.pilot?.dust).toBe(0);
    expect(again.pilot?.levels.cave).toEqual({ plays: 0, best: 500, medal: 4, gems: 3, badges: [], secret: false, modes: [], air: 0 });
    storage.map.set('divoka-hlidka/v1', '{oops');
    expect(open().data.pilots).toEqual([]);
  });

  it('can be exported and imported, and refuse foreign files', () => {
    const a = open();
    a.add(newPilot('Blesk'));
    const text = a.export();
    storage.map.clear();
    const b = open();
    expect(b.import('{"hello":1}')).toBe(false);
    expect(b.import(text)).toBe(true);
    expect(b.pilot?.name).toBe('Blesk');
  });

  it('are not wiped out by a second tab that still has the old state', () => {
    const first = open();
    first.add(newPilot('Blesk'));
    const second = open();
    if (second.pilot) second.pilot.dust = 500;
    second.add(newPilot('Ušanka'));
    // The browser tells all other tabs.
    const news = { key: 'divoka-hlidka/v1', newValue: storage.map.get('divoka-hlidka/v1') as string };
    expect(first.receive(news)).toBe(true);
    expect(first.pilot?.name, 'everyone keeps his player').toBe('Blesk');
    first.save();
    const saved = open();
    expect(saved.data.pilots.map((p) => `${p.name} ${p.dust}`)).toEqual(['Blesk 500', 'Ušanka 0']);

    expect(first.receive({ key: 'something else', newValue: '{}' })).toBe(false);
    expect(first.receive({ key: 'divoka-hlidka/v1', newValue: '{oops' })).toBe(false);
    expect(first.pilot?.dust).toBe(500);
    expect(first.receive({ key: null, newValue: null })).toBe(true);
    expect(first.pilot).toBeNull();
  });

  it('go on without storage', () => {
    storage.full = true;
    const store = open();
    store.add(newPilot('Blesk'));
    expect(store.persistent).toBe(false);
    expect(store.pilot?.name).toBe('Blesk');
  });

  it('go on where the browser forbids even to ask for its storage', () => {
    const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get: () => {
        throw new Error('blocked');
      },
    });
    try {
      const store = new SaveStore();
      store.add(newPilot('Blesk'));
      expect(store.persistent).toBe(false);
      expect(store.pilot?.name).toBe('Blesk');
    } finally {
      if (before) Object.defineProperty(globalThis, 'localStorage', before);
      else Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });

  it('fill in settings that older saves do not know', () => {
    const old = { ...newPilot('Blesk'), settings: { lang: 'en' }, look: { fur: 'lilac' } };
    const pilot = restorePilot(JSON.parse(JSON.stringify(old)));
    expect(pilot?.settings.lang).toBe('en');
    expect(pilot?.settings.rest).toBe(25);
    expect(pilot?.look).toMatchObject({ fur: 'lilac', wings: 'dusk' });
  });

  it('open a save from the time of four flights: everything flown stays open, and the new flights wait', () => {
    const old = newPilot('Blesk');
    for (const id of ['cave', 'pond', 'town', 'storm'] as const) old.levels[id] = { plays: 1, best: 6000, medal: 3, gems: 2 } as never;
    const raw = JSON.parse(JSON.stringify(old));
    for (const key of ['bat', 'crew', 'looks', 'learned', 'tally', 'feats', 'album', 'patrol', 'pause']) delete raw[key];
    const pilot = restorePilot(raw);
    if (!pilot) throw new Error('lost');
    expect(LEVEL_IDS.filter((id) => levelOpen(pilot, id))).toEqual(['cave', 'grove', 'pond', 'reeds', 'town', 'market', 'storm']);
    expect(nextLevel(pilot)).toBe('grove');
    expect(moonlight(pilot)).toBe(1);
    expect(pilot).toMatchObject({ bat: 'usak', crew: ['usak'], learned: {}, pause: null });
    expect(stones(pilot)).toBe(8);
  });

  it('do not believe a file that promises too much', () => {
    const pilot = restorePilot({ ...newPilot('Blesk'), bat: 'luna', crew: ['nobody'], learned: { dash: 99, flying: 3 }, feats: ['first', 'nonsense'], album: 'all', tally: { bugs: -5, gold: 2.7 }, pause: { level: 'nowhere', at: {} } });
    expect(pilot).toMatchObject({ bat: 'usak', crew: ['usak'], learned: { dash: 3 }, feats: ['first'], album: [], tally: { gold: 2 }, pause: null });
  });
});

describe('progress', () => {
  it('opens a level after the one before has been finished with any medal', () => {
    const pilot = newPilot('Blesk');
    expect(levelOpen(pilot, 'cave')).toBe(true);
    expect(levelOpen(pilot, 'grove')).toBe(false);
    bookFlight(pilot, LEVELS.cave, result({ medal: 1 }));
    expect(levelOpen(pilot, 'grove')).toBe(true);
    expect(levelOpen(pilot, 'rapids')).toBe(false);
  });

  it('keeps the best of all flights and lets the moon grow', () => {
    const pilot = newPilot('Blesk');
    const dark = moonlight(pilot);
    const first = bookFlight(pilot, LEVELS.cave, result({ medal: 3, points: 1500, gems: 2 }));
    expect(first).toMatchObject({ record: true, firstTime: true });
    const second = bookFlight(pilot, LEVELS.cave, result({ medal: 1, points: 700, gems: 3, air: 140 }));
    expect(second).toMatchObject({ record: false, firstTime: false });
    expect(pilot.levels.cave).toMatchObject({ plays: 2, best: 1500, medal: 3, gems: 3, secret: false, modes: [], air: 140 });
    expect(pilot.dust).toBe(first.dust + second.dust);
    expect(moonlight(pilot)).toBeGreaterThan(dark);
    expect(pilot.days).toHaveLength(1);
    expect(pilot.days[0]).toMatchObject({ answers: 12, firstTry: 8 });
    for (const id of LEVEL_IDS.slice(1)) bookFlight(pilot, LEVELS[id], result());
    expect(moonlight(pilot)).toBe(1);
  });

  it('remembers what was bought', () => {
    const pilot = newPilot('Blesk');
    expect(owns(pilot, 'fur', 'chestnut')).toBe(true);
    expect(owns(pilot, 'hat', 'bow')).toBe(false);
    give(pilot, 'hat', 'bow');
    give(pilot, 'hat', 'bow');
    expect(pilot.owned.filter((x) => x === 'hat:bow')).toHaveLength(1);
  });

  it('gives a badge once, whenever it is earned', () => {
    const pilot = newPilot('Blesk');
    const slow = { air: 5000 };
    expect(bookFlight(pilot, LEVELS.cave, result({ ...slow, firstTry: 5, bugs: 20 })).newBadges).toEqual(['sums']);
    const second = bookFlight(pilot, LEVELS.cave, result({ ...slow, firstTry: 6, crashes: 0, stings: 0, bugs: 45, dust: 0, medal: 1 }));
    expect(second.badges).toEqual(['sums', 'clean', 'hunter']);
    expect(second.newBadges).toEqual(['clean', 'hunter']);
    expect(second.dust).toBe(20 + 2 * BADGE_DUST);
    expect(pilot.levels.cave?.badges).toEqual(['sums', 'clean', 'hunter']);
  });

  it('lets bats join, books feats and fills the album when their time has come, and only once', () => {
    const pilot = newPilot('Blesk');
    expect(settle(pilot)).toEqual({ bats: [], feats: [], creatures: [] });
    for (const id of ['cave', 'grove', 'rapids', 'mine'] as LevelId[]) bookFlight(pilot, LEVELS[id], result({ secrets: [0], gold: id === 'mine' ? 1 : 0 }));
    const before = pilot.dust;
    const news = settle(pilot);
    expect(news.bats).toEqual(['vlnka', 'vrapek']);
    expect(news.creatures.map((c) => c.id)).toEqual(['mlok', 'plch', 'rak', 'jezevec', 'kobylka']);
    expect(news.feats.map((f) => f.id)).toEqual(['first', 'cave', 'gold1', 'secret1']);
    expect(pilot.dust - before).toBe(news.feats.reduce((sum, f) => sum + f.dust, 0));
    expect(settle(pilot)).toEqual({ bats: [], feats: [], creatures: [] });
    expect(owns(pilot, 'fur', 'vlnka')).toBe(true);
    expect(owns(pilot, 'fur', 'luna')).toBe(false);
  });

  it('sells lessons of the flight school for moonstones, one step after another', () => {
    const pilot = newPilot('Blesk');
    expect(learn(pilot, 'dash')).toBe(false);
    for (const id of LEVEL_IDS) bookFlight(pilot, LEVELS[id], result({ gems: 3 }));
    expect(stones(pilot)).toBe(48);
    expect(learn(pilot, 'dash')).toBe(true);
    expect(stones(pilot)).toBe(46);
    expect(perksOf(pilot)).toMatchObject({ dash: 1.3, reflect: false, shields: 0, echo: 1.4 });
    for (const { id, steps } of SCHOOL) for (const _ of steps) learn(pilot, id);
    // All stones of the world are enough for all lessons, and nothing is left over.
    expect(stones(pilot)).toBe(0);
    expect(perksOf(pilot)).toMatchObject({ dash: 1.5, reflect: true, crush: true, comet: true, sense: true, shields: 2 });
    expect(perksOf(pilot, 'fousek').shields).toBe(3);
  });

  it('keeps a look for every bat', () => {
    const pilot = newPilot('Blesk');
    pilot.crew.push('vlnka');
    expect(lookOf(pilot, 'vlnka')).toMatchObject({ fur: 'vlnka', hat: null });
    dress(pilot, { ...lookOf(pilot, 'vlnka'), hat: 'bow' }, 'vlnka');
    expect(lookOf(pilot, 'vlnka').hat).toBe('bow');
    expect(lookOf(pilot).hat).toBeNull();
    expect(restorePilot(JSON.parse(JSON.stringify(pilot)))?.looks.vlnka?.hat).toBe('bow');
  });

  it('marks a flight that was finished in another way, and pays for it once', () => {
    const pilot = newPilot('Blesk');
    bookFlight(pilot, LEVELS.cave, result());
    expect(bookFlight(pilot, LEVELS.cave, result(), 'wild').trial).toBe('wild');
    expect(bookFlight(pilot, LEVELS.cave, result(), 'wild').trial).toBeNull();
    expect(pilot.levels.cave?.modes).toEqual(['wild']);
  });

  it('counts nights in a row on patrol', () => {
    const pilot = newPilot('Blesk');
    expect(patrolOpen(pilot)).toBe(false);
    for (const id of ['cave', 'grove', 'rapids', 'mine'] as LevelId[]) bookFlight(pilot, LEVELS[id], result());
    expect(patrolOpen(pilot)).toBe(true);
    expect(bookPatrol(pilot, 100, result({ dust: 0 }))).toMatchObject({ row: 1, dust: 90, record: true });
    expect(bookPatrol(pilot, 100, result({ dust: 0 }))).toMatchObject({ row: 1, dust: 0, record: false });
    expect(bookPatrol(pilot, 101, result({ dust: 0 }))).toMatchObject({ row: 2 });
    expect(bookPatrol(pilot, 104, result({ dust: 0 }))).toMatchObject({ row: 1 });
    expect(pilot.tally.nights).toBe(3);
  });

  it('promises only feats that can be reached', () => {
    const pilot = newPilot('Blesk');
    for (const id of ALL_LEVELS) {
      for (const mode of ['normal', 'wild', 'dark', 'mirror'] as const) {
        bookFlight(pilot, LEVELS[id], result({ medal: 4, gems: 3, secrets: [0], firstTry: 6, crashes: 0, stings: 0, bugs: 100, bugsTotal: 100, air: 0, gold: 1, races: 1, escapes: 1, near: 5, passes: 5, formations: 3, parries: 3, smashed: 3, bestCombo: 70 }), mode, 20);
      }
    }
    for (let night = 1; night <= 15; night++) bookPatrol(pilot, night, result());
    pilot.learn = { ...emptyLearnState(), pages: Object.fromEntries(PAGES.map(({ id }) => [id, { day: 1, asked: [0, 1] }])) };
    const missing = (settle(pilot), FEATS.filter((f) => !pilot.feats.includes(f.id)).map((f) => f.id));
    // This one is about learning, not about flying.
    expect(missing).toEqual(['skills']);
    expect(pilot.crew).toHaveLength(7);
    expect(pilot.album).toHaveLength(ALBUM.length);
  });

  it('counts the library for itself: it changes neither the moon nor the stones, and no goal gets harder', () => {
    const pilot = newPilot('Blesk');
    bookFlight(pilot, LEVELS.cave, result({ gems: 1 }));
    const before = { moon: moonlight(pilot), stones: stones(pilot), next: nextLevel(pilot) };
    for (const id of LIBRARY.levels) bookFlight(pilot, LEVELS[id], result({ medal: 4, gems: 3, secrets: [0] }), 'wild');
    expect({ moon: moonlight(pilot), stones: stones(pilot), next: nextLevel(pilot) }).toEqual(before);
    for (const what of ['levels', 'chapters', 'stones', 'secrets', 'badges'] as const) expect(MOST[what], what).toBe({ levels: 16, chapters: 4, stones: 48, secrets: 16, badges: 80 }[what]);
    expect(measure(pilot, 'levels')).toBe(1);
    expect(measure(pilot, 'letters')).toBe(12);
    // How well somebody flies counts everywhere.
    expect([measure(pilot, 'wild'), measure(pilot, 'platinum'), measure(pilot, 'passages')]).toEqual([4, 4, 4]);
    expect(pilot.flown).toBe('czech');
    expect(settle(pilot).creatures.map((c) => c.id)).toEqual(['stirek', 'rybenka', 'srsen', 'pokoutnik']);
  });

  it('opens the library after the first flight, and one flight after the other', () => {
    const pilot = newPilot('Blesk');
    expect(levelOpen(pilot, 'books')).toBe(false);
    bookFlight(pilot, LEVELS.cave, result());
    expect([levelOpen(pilot, 'books'), levelOpen(pilot, 'ink')]).toEqual([true, false]);
    bookFlight(pilot, LEVELS.books, result());
    expect([levelOpen(pilot, 'ink'), levelOpen(pilot, 'rapids')]).toEqual([true, false]);
    expect(nextInLibrary(pilot)).toBe('ink');
    expect(landsOf(pilot)[0]?.id).toBe('library');
    // Parents have switched Czech off: no library, but nothing is lost.
    pilot.settings.disabled = SKILLS.filter((id) => subjectOf(id) === 'czech');
    expect(nextInLibrary(pilot)).toBeNull();
    expect(landsOf(pilot).map(({ id }) => id)).toEqual(['cave', 'pond', 'town', 'storm']);
    expect(pilot.levels.books?.medal).toBeGreaterThan(0);
  });
});
