import type { Creature } from '../game/album';
import type { Feat } from '../game/feats';
import type { Flight, Snapshot } from '../game/flight';
import { LEVELS } from '../game/levels';
import { LOOK_ITEMS, type LookItem } from '../game/looks';
import { type ModeId, MODES } from '../game/modes';
import { type Patrol, patrolOf } from '../game/patrol';
import { readPages } from '../game/library';
import { measure, reached } from '../game/progress';
import { type LessonId, SCHOOL } from '../game/school';
import { type ChapterId, CHAPTERS, type FlightEvent, type HeroId, inLibrary, type LevelId, LIBRARY } from '../game/types';
import { type Page, pageOf } from '../learn/pages';
import type { LearnEvent, SkillId, Tier } from '../learn/types';
import { hasCzech, levelOpen, type News, nextInLibrary, nextLevel, owns, patrolOpen, type Pause, type Pilot, stones } from '../save/save';

/**
 * How the journey goes on: where the big button of the title leads, when a flight can be broken off,
 * which corners of the game have something new, and in which order good news is told. No screen, no
 * sound, no clock: everything here can be tested.
 */

const finished = (pilot: Pilot, id: LevelId): boolean => (pilot.levels[id]?.medal ?? 0) > 0;

export const chaptersDone = (pilot: Pilot): ChapterId[] => CHAPTERS.filter((c) => c.levels.every((id) => finished(pilot, id))).map((c) => c.id);

const libraryDone = (pilot: Pilot): boolean => LIBRARY.levels.every((id) => finished(pilot, id));

/** What the library has asked so far: that comes to the patrol, too. For whoever plays in English the patrol stays with numbers. */
const metInLibrary = (pilot: Pilot): SkillId[] =>
  hasCzech(pilot) && pilot.settings.lang === 'cs' ? LIBRARY.levels.filter((id) => finished(pilot, id)).flatMap((id) => LEVELS[id].sections.flatMap((s) => (s.challenges ?? []).flatMap((c) => c.skills))) : [];

export const patrolFor = (pilot: Pilot, night: number): Patrol => patrolOf(night, [...chaptersDone(pilot), ...(libraryDone(pilot) ? [LIBRARY.id] : [])], LEVELS, metInLibrary(pilot));

// ------------------------------------------------------------------------- break and go on

/** The other ways to fly wait until a flight has been finished once. */
export const modeOpen = (pilot: Pilot, id: LevelId, mode: ModeId): boolean => mode === 'normal' || (finished(pilot, id) && MODES.some((m) => m.id === mode));

/**
 * What has to be kept so that the flight can go on later, or null when this is no moment for it. It
 * always goes on at the beginning of a part without a task, with everything won before that part.
 */
export function breakOff(flight: Flight, event: FlightEvent): Snapshot | null {
  if (flight.busy || flight.answers === 0) return null;
  if (event.type === 'challenge' && event.phase === 'end') return flight.snapshot();
  // A snapshot names the part after this one, but this one has not been flown yet.
  if (event.type === 'section') return { ...flight.snapshot(), s: flight.path.starts[event.index] as number };
  return null;
}

/** The flight that was broken off, if it can still go on: scripts change, and another tab may have played. */
export function waiting(pilot: Pilot): Pause | null {
  const { pause } = pilot;
  if (!pause || !levelOpen(pilot, pause.level) || !modeOpen(pilot, pause.level, pause.mode)) return null;
  if (inLibrary(pause.level) && !hasCzech(pilot)) return null;
  const { s } = pause.at;
  let start = 0;
  let fits = false;
  for (const section of LEVELS[pause.level].sections) {
    if (start > 0 && Math.abs(start - s) < 0.5) fits = true;
    start += section.length;
  }
  return fits && s < start - 60 ? pause : null;
}

export type Onward = { to: 'pause'; pause: Pause } | { to: 'flight'; level: LevelId } | { to: 'map' };

/** The next flight to suggest. Maths and Czech take turns, as long as both have something new. */
export const nextFlight = (pilot: Pilot): LevelId | null => (pilot.flown === 'czech' ? (nextLevel(pilot) ?? nextInLibrary(pilot)) : (nextInLibrary(pilot) ?? nextLevel(pilot)));

/** Where the big button of the title leads. */
export function onward(pilot: Pilot): Onward {
  const pause = waiting(pilot);
  if (pause) return { to: 'pause', pause };
  const level = nextFlight(pilot);
  return level ? { to: 'flight', level } : { to: 'map' };
}

// ------------------------------------------------------------------------------ what is new

/** Things that are marked until somebody has looked at them. */
export type Kind = 'bat' | 'animal' | 'feat' | 'item' | 'place' | 'page';

const mark = (kind: Kind, id: string): string => `${kind}:${id}`;
export const isNew = (pilot: Pilot, kind: Kind, id: string): boolean => !pilot.seen.includes(mark(kind, id));

/** Remembers that these things have been looked at. */
export function looked(pilot: Pilot, kind: Kind, ...ids: readonly string[]): void {
  for (const id of ids) if (isNew(pilot, kind, id)) pilot.seen.push(mark(kind, id));
}

const STARS = 'stars:';
const starsSeen = (pilot: Pilot): number => Number(pilot.seen.find((s) => s.startsWith(STARS))?.slice(STARS.length) ?? 0);

export function starsLooked(pilot: Pilot): void {
  pilot.seen = [...pilot.seen.filter((s) => !s.startsWith(STARS)), `${STARS}${measure(pilot, 'stars')}`];
}

/** Is an item sold by now? Some wait for a flight, for stars or for a goal. */
export function onSale(pilot: Pilot, { needs }: LookItem): boolean {
  if (!needs) return true;
  if ('what' in needs) return reached(pilot, needs);
  if ('stars' in needs) return measure(pilot, 'stars') >= needs.stars;
  return (pilot.levels[needs.level as LevelId]?.medal ?? 0) >= (needs.medal ?? 1);
}

export const goodsKey = (item: LookItem): string => `${item.slot}:${item.id}`;

/** What could be bought right now and has not been looked at. */
export const newGoods = (pilot: Pilot): LookItem[] =>
  LOOK_ITEMS.filter((i) => !owns(pilot, i.slot, i.id) && i.price <= pilot.dust && onSale(pilot, i) && isNew(pilot, 'item', goodsKey(i)));

/** Lessons of the flight school whose next step the stones that are left would pay for. */
export function affordable(pilot: Pilot): LessonId[] {
  const purse = stones(pilot);
  return SCHOOL.filter((lesson) => (lesson.steps[pilot.learned[lesson.id] ?? 0]?.price ?? Infinity) <= purse).map((lesson) => lesson.id);
}

/** The corners of the game that can be reached from the title. */
export type Corner = 'map' | 'patrol' | 'crew' | 'school' | 'wardrobe' | 'album' | 'pages' | 'feats' | 'stars';

/**
 * Which corners are there by now, and whether something new waits in them. A new player sees two of them;
 * each of the others appears when it first matters.
 */
export function corners(pilot: Pilot, night: number): Map<Corner, boolean> {
  const out = new Map<Corner, boolean>();
  const flown = measure(pilot, 'levels');
  const others = pilot.crew.filter((id) => id !== 'usak');
  if (flown > 0) out.set('map', false);
  if (patrolOpen(pilot)) out.set('patrol', pilot.patrol.day !== night);
  if (flown > 1 || others.length > 0) out.set('crew', isNew(pilot, 'place', 'crew') || others.some((id) => isNew(pilot, 'bat', id)));
  if (measure(pilot, 'stones') > 0) out.set('school', affordable(pilot).length > 0);
  out.set('wardrobe', newGoods(pilot).length > 0);
  if (pilot.album.length > 0) out.set('album', pilot.album.some((id) => isNew(pilot, 'animal', id)));
  const pages = readPages(pilot);
  if (pages.length > 0 && hasCzech(pilot)) out.set('pages', pages.some((id) => isNew(pilot, 'page', id)));
  if (pilot.feats.length > 0) out.set('feats', pilot.feats.some((id) => isNew(pilot, 'feat', id)));
  out.set('stars', measure(pilot, 'stars') > starsSeen(pilot));
  return out;
}

// ------------------------------------------------------------------------------- good news

/** What only becomes possible through a flight, without being booked anywhere. */
export interface Standing {
  goods: ReadonlySet<string>;
  lessons: number;
  /** Pages of the Kniha nocí that were whole. */
  pages: ReadonlySet<string>;
}

export const standing = (pilot: Pilot): Standing => ({ goods: new Set(LOOK_ITEMS.filter((i) => onSale(pilot, i)).map(goodsKey)), lessons: affordable(pilot).length, pages: new Set(readPages(pilot)) });

/** A skill in which stars were lit or a new level was reached. */
export interface Rise {
  skill: SkillId;
  tier: Tier;
  stars: number;
  up: boolean;
}

/** The last state of every skill that got better. Steps down are never mentioned. */
export function rises(events: readonly LearnEvent[]): Rise[] {
  const out = new Map<SkillId, Rise>();
  for (const e of events) {
    if (e.type === 'tierDown') continue;
    const up = e.type === 'tierUp';
    out.delete(e.skill);
    out.set(e.skill, { skill: e.skill, tier: e.tier, stars: up ? 0 : e.stars, up });
  }
  return [...out.values()].sort((a, b) => Number(b.up) - Number(a.up));
}

export type Card =
  | { kind: 'bat'; bat: HeroId }
  | { kind: 'animal'; creature: Creature }
  | { kind: 'page'; page: Page }
  | { kind: 'feats'; feats: readonly Feat[] }
  | { kind: 'goods'; items: readonly LookItem[] }
  | { kind: 'school'; stones: number }
  | { kind: 'skills'; rises: readonly Rise[] };

/** So many things fit on one card. */
const ON_CARD = 4;

const deal = <T>(list: readonly T[]): T[][] => Array.from({ length: Math.ceil(list.length / ON_CARD) }, (_, i) => list.slice(i * ON_CARD, (i + 1) * ON_CARD));

export const noNews = (): News => ({ bats: [], feats: [], creatures: [] });

export const addNews = (a: News, b: News): News => ({ bats: [...a.bats, ...b.bats], feats: [...a.feats, ...b.feats], creatures: [...a.creatures, ...b.creatures] });

/** The good news after a flight as cards, the greatest first. */
export function cards(pilot: Pilot, news: News, before: Standing, learned: readonly LearnEvent[]): Card[] {
  const items = LOOK_ITEMS.filter((i) => i.needs && !before.goods.has(goodsKey(i)) && onSale(pilot, i) && !owns(pilot, i.slot, i.id));
  const better = rises(learned);
  return [
    ...news.bats.map((bat): Card => ({ kind: 'bat', bat })),
    ...news.creatures.map((creature): Card => ({ kind: 'animal', creature })),
    ...readPages(pilot).flatMap((id): Card[] => (before.pages.has(id) ? [] : [{ kind: 'page', page: pageOf(id) as Page }])),
    ...deal(news.feats).map((feats): Card => ({ kind: 'feats', feats })),
    ...deal(items).map((list): Card => ({ kind: 'goods', items: list })),
    ...(better.length > 0 ? [{ kind: 'skills', rises: better } as const] : []),
    // The last one, because it leads to the school.
    ...(affordable(pilot).length > before.lessons ? [{ kind: 'school', stones: stones(pilot) } as const] : []),
  ];
}
