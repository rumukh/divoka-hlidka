import { ALBUM, type Creature } from '../game/album';
import { type BadgeId, BADGES, badgesOf } from '../game/badges';
import { batOf, CREW } from '../game/crew';
import { type Feat, FEATS } from '../game/feats';
import type { Snapshot } from '../game/flight';
import { DEFAULT_LOOK, type HeroLook, LOOK_ITEMS } from '../game/looks';
import { type ModeId, MODES, type TrialId } from '../game/modes';
import { combine, type Perks } from '../game/perks';
import { BEST, measure, reached, TALLIES, type Tally } from '../game/progress';
import { type LessonId, SCHOOL, schoolPerks, spent } from '../game/school';
import type { Chapter, FlightResult, HeroId, LevelDef, LevelId } from '../game/types';
import { ALL_LEVELS, chapterOf, CHAPTERS, inLibrary, LEVEL_IDS, LIBRARY, PLACES } from '../game/types';
import { knownIn, subjectOf } from '../learn/curriculum';
import { SKILLS } from '../learn/types';
import type { Lang, LearnState, SkillId, SubjectId, Tier, WorldNumber } from '../learn/types';
import { newPost, type PostSave, restorePost } from './post';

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
  /** Everything in the air is a little slower. */
  calm: boolean;
}

export interface LevelProgress {
  plays: number;
  best: number;
  medal: 0 | 1 | 2 | 3 | 4;
  gems: number;
  badges: BadgeId[];
  /** The secret passage has been found. */
  secret: boolean;
  /** Finished in these other ways. */
  modes: TrialId[];
  /** Shortest time in the air, in seconds; 0 = none yet. */
  air: number;
}

/** The night patrol: the last night flown, how many nights in a row, and the best result. */
export interface PatrolLog {
  day: number;
  row: number;
  best: number;
}

/** A flight that was broken off and can go on. */
export interface Pause {
  level: LevelId;
  mode: ModeId;
  at: Snapshot;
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
  /** The last world whose skills were in the parents' list when this was saved. */
  knows: WorldNumber;
  seen: string[];
  days: DayLog[];
  /** The bat that flies, and all that have joined. The look above belongs to the player's own bat. */
  bat: HeroId;
  crew: HeroId[];
  looks: Partial<Record<HeroId, HeroLook>>;
  /** Steps taken at the flight school. */
  learned: Partial<Record<LessonId, number>>;
  tally: Partial<Record<Tally, number>>;
  /** Already booked and shown: feats and animals in the album. */
  feats: string[];
  album: string[];
  patrol: PatrolLog;
  pause: Pause | null;
  /** What the last flight was about, so that the other subject can be suggested next. */
  flown: SubjectId;
  /** The world that was played last, and everything about world 2. */
  world: WorldNumber;
  post: PostSave;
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
  calm: false,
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
    knows: 2,
    seen: [],
    days: [],
    bat: 'usak',
    crew: ['usak'],
    looks: {},
    learned: {},
    tally: {},
    feats: [],
    album: [],
    patrol: { day: 0, row: 0, best: 0 },
    pause: null,
    flown: 'maths',
    world: 1,
    post: newPost(),
  };
}

const count = (value: unknown, most = 1e9): number => (typeof value === 'number' && Number.isFinite(value) ? Math.min(most, Math.max(0, Math.floor(value))) : 0);
/** Those of the known words that are in a stored list. */
const known = <T extends string>(all: readonly T[], value: unknown): T[] => (Array.isArray(value) ? all.filter((x) => value.includes(x)) : []);
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const isCzech = (id: SkillId): boolean => subjectOf(id) === 'czech';

/** Whoever has switched off Czech altogether does not want the Czech skills either that came with a later world. */
function restoreSettings(value: unknown, knows: unknown): Settings {
  const settings: Settings = { ...DEFAULT_SETTINGS, ...(isObject(value) ? value : {}) };
  settings.disabled = known(SKILLS, settings.disabled);
  if (knows === 2) return settings;
  const first = SKILLS.filter((id) => isCzech(id) && knownIn(id, 1));
  if (first.every((id) => settings.disabled.includes(id))) settings.disabled = [...settings.disabled, ...SKILLS.filter((id) => isCzech(id) && !knownIn(id, 1))];
  return settings;
}

/** Reads a pilot defensively: unknown or damaged parts get their defaults. */
export function restorePilot(value: unknown): Pilot | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Partial<Pilot>;
  if (typeof v.name !== 'string' || typeof v.id !== 'string') return null;
  const base = newPilot(v.name);
  const levels: Pilot['levels'] = {};
  for (const id of ALL_LEVELS) {
    const p = v.levels?.[id];
    if (p && typeof p.best === 'number') {
      levels[id] = {
        plays: count(p.plays),
        best: p.best,
        medal: count(p.medal, 4) as LevelProgress['medal'],
        gems: count(p.gems, 3),
        badges: known(BADGES.map((b) => b.id), p.badges),
        secret: p.secret === true,
        modes: known(MODES.map((m) => m.id), p.modes),
        air: count(p.air),
      };
    }
  }
  const bats = CREW.map((b) => b.id);
  const crew = known(bats, v.crew);
  if (!crew.includes('usak')) crew.unshift('usak');
  const looks: Pilot['looks'] = {};
  if (isObject(v.looks)) for (const id of bats) if (isObject(v.looks[id])) looks[id] = { ...natural(id), ...(v.looks[id] as Partial<HeroLook>) };
  const learned: Pilot['learned'] = {};
  if (isObject(v.learned)) for (const { id, steps } of SCHOOL) if (count(v.learned[id])) learned[id] = count(v.learned[id], steps.length);
  const tally: Pilot['tally'] = {};
  if (isObject(v.tally)) for (const key of TALLIES) if (count(v.tally[key])) tally[key] = count(v.tally[key]);
  const pause = isObject(v.pause) && isObject(v.pause.at) && ALL_LEVELS.includes(v.pause.level as LevelId) ? (v.pause as unknown as Pause) : null;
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
    settings: restoreSettings(v.settings, v.knows),
    seen: Array.isArray(v.seen) ? v.seen.filter((x): x is string => typeof x === 'string') : [],
    days: Array.isArray(v.days) ? v.days.slice(-120) : [],
    bat: crew.includes(v.bat as HeroId) ? (v.bat as HeroId) : 'usak',
    crew,
    looks,
    learned,
    tally,
    feats: known(FEATS.map((f) => f.id), v.feats),
    album: known(ALBUM.map((c) => c.id), v.album),
    patrol: { day: count(v.patrol?.day), row: count(v.patrol?.row), best: count(v.patrol?.best) },
    pause,
    flown: v.flown === 'czech' ? 'czech' : 'maths',
    world: v.world === 2 ? 2 : 1,
    post: restorePost(v.post),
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

const done = (pilot: Pilot, id: LevelId): boolean => (pilot.levels[id]?.medal ?? 0) > 0;

/** The flight that opens this one; null for the very first. The library opens after the first flight of the world. */
export function opener(id: LevelId): LevelId | null {
  const way = inLibrary(id) ? LIBRARY.levels : LEVEL_IDS;
  const i = way.indexOf(id);
  return i > 0 ? (way[i - 1] as LevelId) : inLibrary(id) ? (LEVEL_IDS[0] as LevelId) : null;
}

/** A flight opens when the one before it is done. Whoever has flown it before may do so again. */
export function levelOpen(pilot: Pilot, id: LevelId): boolean {
  const before = opener(id);
  return before === null || done(pilot, id) || done(pilot, before);
}

/** The flight of the world to go on with: the first one that is open and not done. */
export const nextLevel = (pilot: Pilot): LevelId | null => LEVEL_IDS.find((id) => levelOpen(pilot, id) && !done(pilot, id)) ?? null;

/** Parents can switch off Czech altogether. Then there is no library. */
export const hasCzech = (pilot: Pilot, world: WorldNumber = 1): boolean => SKILLS.some((id) => isCzech(id) && knownIn(id, world) && !pilot.settings.disabled.includes(id));

/** What lies on the map. The library is next door to the home cave. */
export const landsOf = (pilot: Pilot): readonly Chapter[] => (hasCzech(pilot) ? [LIBRARY, ...CHAPTERS] : CHAPTERS);

/** The same in the library. */
export const nextInLibrary = (pilot: Pilot): LevelId | null => (hasCzech(pilot) ? (LIBRARY.levels.find((id) => levelOpen(pilot, id) && !done(pilot, id)) ?? null) : null);

/** The night patrol flies as soon as there is a chapter to fly through. */
export const patrolOpen = (pilot: Pilot): boolean => measure(pilot, 'chapters') > 0;

/** Light of the moon in the title picture, 0 to 1. */
export function moonlight(pilot: Pilot | null): number {
  if (!pilot) return 0.1;
  if (done(pilot, 'storm')) return 1;
  const bright = LEVEL_IDS.filter((id) => pilot.levels[id]?.medal === 4).length;
  return Math.min(0.9, 0.1 + 0.05 * measure(pilot, 'levels') + 0.004 * bright);
}

/** Stones that can still be spent at the flight school. */
export const stones = (pilot: Pilot): number => Math.max(0, measure(pilot, 'stones') - spent(pilot.learned));

/** Takes the next step in a lesson of the flight school. Returns false when that is not possible. */
export function learn(pilot: Pilot, id: LessonId): boolean {
  const step = SCHOOL.find((l) => l.id === id)?.steps[pilot.learned[id] ?? 0];
  if (!step || step.price > stones(pilot)) return false;
  pilot.learned[id] = (pilot.learned[id] ?? 0) + 1;
  return true;
}

/** Everything the bat that flies now can do. */
export const perksOf = (pilot: Pilot, bat: HeroId = pilot.bat): Perks => combine(batOf(bat).perks, ...schoolPerks(pilot.learned));

/** How a bat looks by nature. */
const natural = (bat: HeroId): HeroLook => (bat === 'usak' ? { ...DEFAULT_LOOK } : { fur: bat, wings: bat, hat: null, neck: null, trail: 'dust' });

export const lookOf = (pilot: Pilot, bat: HeroId = pilot.bat): HeroLook => (bat === 'usak' ? pilot.look : (pilot.looks[bat] ?? natural(bat)));

export function dress(pilot: Pilot, look: HeroLook, bat: HeroId = pilot.bat): void {
  if (bat === 'usak') pilot.look = look;
  else pilot.looks[bat] = look;
}

/** What a player has won since the last time. */
export interface News {
  bats: HeroId[];
  feats: Feat[];
  creatures: Creature[];
}

/** Books everything that has been reached by now and tells what is new. */
export function settle(pilot: Pilot): News {
  const news: News = { bats: [], feats: [], creatures: [] };
  for (const bat of CREW) {
    if (bat.goal && !pilot.crew.includes(bat.id) && reached(pilot, bat.goal)) {
      pilot.crew.push(bat.id);
      news.bats.push(bat.id);
    }
  }
  for (const feat of FEATS) {
    if (!pilot.feats.includes(feat.id) && reached(pilot, feat.goal)) {
      pilot.feats.push(feat.id);
      pilot.dust += feat.dust;
      news.feats.push(feat);
    }
  }
  for (const creature of ALBUM) {
    if (!pilot.album.includes(creature.id) && reached(pilot, creature.goal)) {
      pilot.album.push(creature.id);
      news.creatures.push(creature);
    }
  }
  return news;
}

/** Counts of one flight, added to those of a life. */
function tally(pilot: Pilot, result: FlightResult, streak: number): void {
  const { tally: all } = pilot;
  const add: Partial<Record<Tally, number>> = {
    flights: 1,
    bugs: result.bugs,
    gold: result.gold,
    near: result.near,
    passes: result.passes,
    formations: result.formations,
    parries: result.parries,
    smashed: result.smashed,
    races: result.races,
    escapes: result.escapes,
    foes: result.foes,
    answers: result.answers,
    firstTry: result.firstTry,
    clean: result.crashes + result.stings === 0 ? 1 : 0,
    combo: result.bestCombo,
    streak,
  };
  for (const [key, value] of Object.entries(add) as [Tally, number][]) all[key] = BEST.has(key) ? Math.max(all[key] ?? 0, value) : (all[key] ?? 0) + value;
}

function logDay(pilot: Pilot, result: FlightResult): void {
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
}

/** What a finished flight has brought. */
export interface Booking {
  dust: number;
  record: boolean;
  firstTime: boolean;
  /** Badges earned in this flight, and those of them that are new. */
  badges: BadgeId[];
  newBadges: BadgeId[];
  /** Flown for the first time in this other way. */
  trial: TrialId | null;
  secret: boolean;
  chapter: boolean;
}

/** Stardust for a badge that is new. */
export const BADGE_DUST = 40;

/** Books a finished flight. `streak`: most tasks in a row solved at the first try. */
export function bookFlight(pilot: Pilot, level: LevelDef, result: FlightResult, mode: ModeId = 'normal', streak = 0): Booking {
  const id = level.id as LevelId;
  const old = pilot.levels[id];
  const firstTime = !old || old.medal === 0;
  const record = result.points > (old?.best ?? 0);
  const badges = badgesOf(level, result);
  const newBadges = badges.filter((b) => !old?.badges.includes(b));
  const trial = mode !== 'normal' && !old?.modes.includes(mode) ? mode : null;
  const secret = result.secrets.length > 0 && !old?.secret;
  pilot.levels[id] = {
    plays: (old?.plays ?? 0) + 1,
    best: Math.max(old?.best ?? 0, result.points),
    medal: Math.max(old?.medal ?? 0, result.medal) as LevelProgress['medal'],
    gems: Math.max(old?.gems ?? 0, Math.min(3, result.gems)),
    badges: [...(old?.badges ?? []), ...newBadges],
    secret: (old?.secret ?? false) || result.secrets.length > 0,
    modes: [...(old?.modes ?? []), ...(trial ? [trial] : [])],
    air: old?.air ? Math.min(old.air, result.air) : result.air,
  };
  const dust = result.dust + result.medal * 20 + (firstTime ? 60 : 0) + newBadges.length * BADGE_DUST + (MODES.find((m) => m.id === trial)?.dust ?? 0);
  pilot.dust += dust;
  pilot.pause = null;
  pilot.flown = inLibrary(id) ? 'czech' : 'maths';
  tally(pilot, result, streak);
  logDay(pilot, result);
  const chapter = firstTime && PLACES.find((c) => c.id === chapterOf(id))?.levels.at(-1) === id;
  return { dust, record, firstTime, badges, newBadges, trial, secret, chapter };
}

/** Books a night patrol. Only the first one of a night counts as a night. */
export function bookPatrol(pilot: Pilot, night: number, result: FlightResult, streak = 0): { dust: number; record: boolean; row: number } {
  const { patrol } = pilot;
  const fresh = patrol.day !== night;
  const row = !fresh ? patrol.row : patrol.day === night - 1 ? patrol.row + 1 : 1;
  const record = result.points > patrol.best;
  const dust = result.dust + (fresh ? 80 + 10 * Math.min(7, row) : 0);
  pilot.patrol = { day: night, row, best: Math.max(patrol.best, result.points) };
  pilot.dust += dust;
  tally(pilot, result, streak);
  if (fresh) pilot.tally.nights = (pilot.tally.nights ?? 0) + 1;
  logDay(pilot, result);
  return { dust, record, row };
}

export function owns(pilot: Pilot, slot: string, id: string): boolean {
  return pilot.owned.includes(itemKey(slot, id)) || pilot.crew.includes(id as HeroId);
}

export function give(pilot: Pilot, slot: string, id: string): void {
  const key = itemKey(slot, id);
  if (!pilot.owned.includes(key)) pilot.owned.push(key);
}