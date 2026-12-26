import { DEFAULT_LOOK, type HeroLook, LOOK_ITEMS } from '../game/looks';
import type { FlightResult, LevelId } from '../game/types';
import { LEVEL_IDS } from '../game/types';
import type { Lang, LearnState, SkillId, Tier } from '../learn/types';

/**
 * Saved games. They stay in this browser (localStorage, one key for all pilots); parents can export
 * and import them as a file. The key belongs to this game alone, because several games share the
 * address rumukh.github.io.
 */

const KEY = 'divoka-hlidka/v1';

export interface Settings {
  lang: Lang;
  music: number;
  sfx: number;
  voice: number;
  quality: 'auto' | 'low' | 'medium' | 'high' | 'ultra';
  /** Calm camera, no flashes. */
  gentle: boolean;
  /** Read tasks aloud by themselves. */
  autoRead: boolean;
  /** May use the browser's natural online voices for reading. */
  onlineVoice: boolean;
  /** Skills not taught at school yet. */
  disabled: SkillId[];
  maxTier: Tier;
  /** Minutes of play after which a rest is suggested; 0 = never. */
  rest: number;
}

export interface LevelProgress {
  plays: number;
  best: number;
  medal: 0 | 1 | 2 | 3 | 4;
  gems: number;
}

export interface DayLog {
  day: number;
  seconds: number;
  answers: number;
  firstTry: number;
}

export interface Pilot {
  id: string;
  name: string;
  created: number;
  look: HeroLook;
  owned: string[];
  dust: number;
  levels: Partial<Record<LevelId, LevelProgress>>;
  learn: LearnState | null;
  settings: Settings;
  seen: string[];
  days: DayLog[];
}

export interface SaveFile {
  version: 1;
  current: string | null;
  pilots: Pilot[];
}

export const DEFAULT_SETTINGS: Settings = {
  lang: 'cs',
  music: 0.6,
  sfx: 0.85,
  voice: 1,
  quality: 'auto',
  gentle: false,
  autoRead: false,
  onlineVoice: true,
  disabled: [],
  maxTier: 3,
  rest: 25,
};

export const today = (): number => {
  const d = new Date();
  return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
};

const itemKey = (slot: string, id: string): string => `${slot}:${id}`;

export function newPilot(name: string, lang: Lang = 'cs'): Pilot {
  return {
    id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`,
    name: name.trim().slice(0, 16),
    created: today(),
    look: { ...DEFAULT_LOOK },
    owned: LOOK_ITEMS.filter((i) => i.price === 0).map((i) => itemKey(i.slot, i.id)),
    dust: 0,
    levels: {},
    learn: null,
    settings: { ...DEFAULT_SETTINGS, lang },
    seen: [],
    days: [],
  };
}

/** Reads a pilot defensively: unknown or damaged parts get their defaults. */
export function restorePilot(value: unknown): Pilot | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Partial<Pilot>;
  if (typeof v.name !== 'string' || typeof v.id !== 'string') return null;
  const base = newPilot(v.name);
  const levels: Pilot['levels'] = {};
  for (const id of LEVEL_IDS) {
    const p = v.levels?.[id];
    if (p && typeof p.best === 'number') levels[id] = { plays: Number(p.plays) || 0, best: p.best, medal: (Math.min(4, Math.max(0, Number(p.medal) || 0)) as LevelProgress['medal']), gems: Math.min(3, Number(p.gems) || 0) };
  }
  const owned = new Set([...base.owned, ...(Array.isArray(v.owned) ? v.owned.filter((x): x is string => typeof x === 'string') : [])]);
  return {
    ...base,
    id: v.id,
    created: Number(v.created) || base.created,
    look: { ...base.look, ...(typeof v.look === 'object' ? v.look : {}) },
    owned: [...owned],
    dust: Math.max(0, Number(v.dust) || 0),
    levels,
    learn: v.learn && typeof v.learn === 'object' && v.learn.version === 1 ? v.learn : null,
    settings: { ...DEFAULT_SETTINGS, ...(typeof v.settings === 'object' ? v.settings : {}) },
    seen: Array.isArray(v.seen) ? v.seen.filter((x): x is string => typeof x === 'string') : [],
    days: Array.isArray(v.days) ? v.days.slice(-120) : [],
  };
}

/** Where cookies are blocked, a browser throws an error at the mere mention of its storage. */
function ownStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

export class SaveStore {
  data: SaveFile;
  /** False when the browser refuses to keep data (private window). */
  persistent = true;

  constructor(private readonly storage: Storage | null = ownStorage()) {
    this.data = { version: 1, current: null, pilots: [] };
    if (!storage) this.persistent = false;
    try {
      const raw = this.storage?.getItem(KEY);
      if (raw) this.data = SaveStore.parse(raw) ?? this.data;
    } catch {
      this.persistent = false;
    }
  }

  static parse(raw: string): SaveFile | null {
    try {
      const value = JSON.parse(raw) as Partial<SaveFile>;
      if (value.version !== 1 || !Array.isArray(value.pilots)) return null;
      const pilots = value.pilots.map(restorePilot).filter((p): p is Pilot => p !== null);
      const current = pilots.some((p) => p.id === value.current) ? (value.current as string) : (pilots[0]?.id ?? null);
      return { version: 1, current, pilots };
    } catch {
      return null;
    }
  }

  get pilot(): Pilot | null {
    return this.data.pilots.find((p) => p.id === this.data.current) ?? null;
  }

  add(pilot: Pilot): void {
    this.data.pilots.push(pilot);
    this.data.current = pilot.id;
    this.save();
  }

  select(id: string): void {
    this.data.current = id;
    this.save();
  }

  remove(id: string): void {
    this.data.pilots = this.data.pilots.filter((p) => p.id !== id);
    if (this.data.current === id) this.data.current = this.data.pilots[0]?.id ?? null;
    this.save();
  }

  save(): void {
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.data));
    } catch {
      this.persistent = false;
    }
  }

  /**
   * Another tab has saved, so its state is the newer one. The player of this tab stays, if he still
   * exists. Returns false when the news is not about us.
   */
  receive({ key, newValue }: { key: string | null; newValue: string | null }): boolean {
    // Without a key, everything was cleared.
    if (key !== null && key !== KEY) return false;
    const data = newValue === null || key === null ? { version: 1 as const, current: null, pilots: [] } : SaveStore.parse(newValue);
    if (!data) return false;
    const { current } = this.data;
    if (data.pilots.some((p) => p.id === current)) data.current = current;
    this.data = data;
    return true;
  }

  export(): string {
    return JSON.stringify({ game: 'divoka-hlidka', ...this.data }, null, 1);
  }

  /** Replaces everything by an exported file. Returns false when the file is not one of ours. */
  import(raw: string): boolean {
    const data = SaveStore.parse(raw);
    if (!data || data.pilots.length === 0) return false;
    this.data = data;
    this.save();
    return true;
  }
}

// ------------------------------------------------------------------------------ progress

export function levelOpen(pilot: Pilot, id: LevelId): boolean {
  const i = LEVEL_IDS.indexOf(id);
  return i === 0 || (pilot.levels[LEVEL_IDS[i - 1] as LevelId]?.medal ?? 0) > 0;
}

/** Light of the moon in the title picture, 0 to 1. */
export function moonlight(pilot: Pilot | null): number {
  if (!pilot) return 0.1;
  let sum = 0.1;
  for (const id of LEVEL_IDS) {
    const p = pilot.levels[id];
    if (p && p.medal > 0) sum += 0.19 + 0.02 * Math.max(0, p.medal - 1) * 0.6;
  }
  return Math.min(1, pilot.levels.storm?.medal ? 1 : sum);
}

/** Books a finished flight; returns the stardust earned. */
export function bookFlight(pilot: Pilot, id: LevelId, result: FlightResult): { dust: number; record: boolean; firstTime: boolean } {
  const old = pilot.levels[id];
  const firstTime = !old || old.medal === 0;
  const record = result.points > (old?.best ?? 0);
  pilot.levels[id] = {
    plays: (old?.plays ?? 0) + 1,
    best: Math.max(old?.best ?? 0, result.points),
    medal: Math.max(old?.medal ?? 0, result.medal) as LevelProgress['medal'],
    gems: Math.max(old?.gems ?? 0, Math.min(3, result.gems)),
  };
  const dust = result.dust + result.medal * 20 + (firstTime ? 60 : 0);
  pilot.dust += dust;
  const day = today();
  let log = pilot.days.at(-1);
  if (!log || log.day !== day) {
    log = { day, seconds: 0, answers: 0, firstTry: 0 };
    pilot.days.push(log);
    if (pilot.days.length > 120) pilot.days.shift();
  }
  log.seconds += Math.round(result.seconds);
  log.answers += result.answers;
  log.firstTry += result.firstTry;
  return { dust, record, firstTime };
}

export function owns(pilot: Pilot, slot: string, id: string): boolean {
  return pilot.owned.includes(itemKey(slot, id));
}

export function give(pilot: Pilot, slot: string, id: string): void {
  const key = itemKey(slot, id);
  if (!pilot.owned.includes(key)) pilot.owned.push(key);
}
