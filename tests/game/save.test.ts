import { beforeEach, describe, expect, it } from 'vitest';

import { bookFlight, give, levelOpen, moonlight, newPilot, owns, restorePilot, SaveStore } from '../../src/save/save';
import type { FlightResult } from '../../src/game/types';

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
  points: 1000, par: 2000, medal: 2, dust: 80, bugs: 30, bugsTotal: 50, gems: 1, answers: 6, firstTry: 4, bestCombo: 12, crashes: 2, seconds: 240, ...more,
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
    expect(again.pilot?.levels.cave).toEqual({ plays: 0, best: 500, medal: 4, gems: 3 });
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
});

describe('progress', () => {
  it('opens a level after the one before has been finished with any medal', () => {
    const pilot = newPilot('Blesk');
    expect(levelOpen(pilot, 'cave')).toBe(true);
    expect(levelOpen(pilot, 'pond')).toBe(false);
    bookFlight(pilot, 'cave', result({ medal: 1 }));
    expect(levelOpen(pilot, 'pond')).toBe(true);
    expect(levelOpen(pilot, 'town')).toBe(false);
  });

  it('keeps the best of all flights and lets the moon grow', () => {
    const pilot = newPilot('Blesk');
    const dark = moonlight(pilot);
    const first = bookFlight(pilot, 'cave', result({ medal: 3, points: 1500, gems: 2 }));
    expect(first).toMatchObject({ record: true, firstTime: true });
    const second = bookFlight(pilot, 'cave', result({ medal: 1, points: 700, gems: 3 }));
    expect(second).toMatchObject({ record: false, firstTime: false });
    expect(pilot.levels.cave).toEqual({ plays: 2, best: 1500, medal: 3, gems: 3 });
    expect(pilot.dust).toBe(first.dust + second.dust);
    expect(moonlight(pilot)).toBeGreaterThan(dark);
    expect(pilot.days).toHaveLength(1);
    expect(pilot.days[0]).toMatchObject({ answers: 12, firstTry: 8 });
    for (const id of ['pond', 'town', 'storm'] as const) bookFlight(pilot, id, result());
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
});
