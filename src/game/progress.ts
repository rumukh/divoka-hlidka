import type { LevelProgress, Pilot } from '../save/save';
import { BADGES } from './badges';
import { ALL_LETTERS, letters, readPages } from './library';
import { ALL_LEVELS, CHAPTERS, LEVEL_IDS, type LevelId } from './types';
import { PAGES } from '../learn/pages';

/**
 * One way to measure everything a player has done. Quests of the crew, feats, the album and things in
 * the wardrobe all ask here.
 */

/** Counted from flight to flight and stored. */
export const TALLIES = ['flights', 'bugs', 'gold', 'near', 'passes', 'formations', 'parries', 'smashed', 'races', 'escapes', 'foes', 'answers', 'firstTry', 'streak', 'combo', 'nights', 'clean'] as const;
export type Tally = (typeof TALLIES)[number];

/** Tallies that keep the best value instead of a sum. */
export const BEST: ReadonlySet<Tally> = new Set(['streak', 'combo']);

export type Measure = Tally | 'levels' | 'chapters' | 'stones' | 'secrets' | 'passages' | 'badges' | 'platinum' | 'gold3' | 'wild' | 'dark' | 'mirror' | 'stars' | 'skills' | 'letters' | 'pages' | LevelMeasure;
/** A single flight: finished, or its secret passage found. */
export type LevelMeasure = `level:${LevelId}` | `secret:${LevelId}`;

export interface Goal {
  what: Measure;
  goal: number;
}

/** Over the flights of the world. The library counts for itself: its letters and its pages. */
const over = (pilot: Pilot, count: (p: LevelProgress, id: LevelId) => number, flights: readonly LevelId[] = LEVEL_IDS): number => flights.reduce((sum, id) => sum + (pilot.levels[id] ? count(pilot.levels[id], id) : 0), 0);

export function measure(pilot: Pilot, what: Measure): number {
  if (what.startsWith('level:')) return (pilot.levels[what.slice(6) as LevelId]?.medal ?? 0) > 0 ? 1 : 0;
  if (what.startsWith('secret:')) return pilot.levels[what.slice(7) as LevelId]?.secret ? 1 : 0;
  switch (what) {
    case 'levels':
      return over(pilot, (p) => (p.medal > 0 ? 1 : 0));
    case 'chapters':
      return CHAPTERS.filter((c) => c.levels.every((id) => (pilot.levels[id]?.medal ?? 0) > 0)).length;
    case 'stones':
      return over(pilot, (p) => p.gems);
    case 'secrets':
      return over(pilot, (p) => (p.secret ? 1 : 0));
    case 'badges':
      return over(pilot, (p) => p.badges.length);
    // How well somebody flies counts wherever he flies.
    case 'passages':
      return over(pilot, (p) => (p.secret ? 1 : 0), ALL_LEVELS);
    case 'platinum':
      return over(pilot, (p) => (p.medal === 4 ? 1 : 0), ALL_LEVELS);
    case 'gold3':
      return over(pilot, (p) => (p.medal >= 3 ? 1 : 0), ALL_LEVELS);
    case 'wild':
    case 'dark':
    case 'mirror':
      return over(pilot, (p) => (p.modes.includes(what) ? 1 : 0), ALL_LEVELS);
    case 'stars':
      return Object.values(pilot.learn?.skills ?? {}).reduce((sum, s) => sum + s.stars[1] + s.stars[2] + s.stars[3], 0);
    case 'skills':
      return Object.values(pilot.learn?.skills ?? {}).filter((s) => s.stars[3] === 3).length;
    case 'letters':
      return letters(pilot);
    case 'pages':
      return readPages(pilot).length;
    default:
      return pilot.tally[what as Tally] ?? 0;
  }
}

export const reached = (pilot: Pilot, { what, goal }: Goal): boolean => measure(pilot, what) >= goal;

/** Most that can be had, for "17 of 48". */
export const MOST: Partial<Record<Measure, number>> = {
  levels: LEVEL_IDS.length,
  chapters: CHAPTERS.length,
  stones: LEVEL_IDS.length * 3,
  secrets: LEVEL_IDS.length,
  badges: LEVEL_IDS.length * BADGES.length,
  letters: ALL_LETTERS,
  pages: PAGES.length,
};
