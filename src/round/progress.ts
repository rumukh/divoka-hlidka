import { PAGE_READ } from '../learn/learner';
import { POST_PAGES } from '../learn/pages';
import type { Pilot } from '../save/save';
import { POST_BADGES } from './badges';
import { PARTS, ROUND_IDS, type RoundId } from './types';

/** One way to measure everything that has been done in world 2. Colleagues, feats and things in the wardrobe ask here. */

/** Counted from round to round and stored. */
export const POST_TALLIES = ['rounds', 'letters', 'nuts', 'glided', 'climbed', 'dizzy', 'unseen', 'sprung', 'freed', 'near', 'races', 'escapes', 'answers', 'firstTry', 'streak', 'combo', 'farthest', 'days', 'clean'] as const;
export type PostTally = (typeof POST_TALLIES)[number];

/** Tallies that keep the best value instead of a sum. */
export const POST_BEST: ReadonlySet<PostTally> = new Set(['streak', 'combo', 'farthest']);

export type PostMeasure = PostTally | 'done' | 'parts' | 'stamps' | 'hollows' | 'badges' | 'platinum' | 'gold' | 'express' | 'night' | 'mirror' | 'pages' | `round:${RoundId}` | `hollow:${RoundId}`;

export interface PostGoal {
  what: PostMeasure;
  goal: number;
}

export function measurePost({ post, learn }: Pilot, what: PostMeasure): number {
  if (what.startsWith('round:')) return (post.rounds[what.slice(6) as RoundId]?.medal ?? 0) > 0 ? 1 : 0;
  if (what.startsWith('hollow:')) return post.rounds[what.slice(7) as RoundId]?.hollow ? 1 : 0;
  const all = ROUND_IDS.flatMap((id) => post.rounds[id] ?? []);
  switch (what) {
    case 'done':
      return all.filter((r) => r.medal > 0).length;
    case 'parts':
      return PARTS.filter((part) => part.rounds.every((id) => (post.rounds[id]?.medal ?? 0) > 0)).length;
    case 'stamps':
      return all.reduce((sum, r) => sum + r.stamps.length, 0);
    case 'hollows':
      return all.filter((r) => r.hollow).length;
    case 'badges':
      return all.reduce((sum, r) => sum + r.badges.length, 0);
    case 'platinum':
      return all.filter((r) => r.medal === 4).length;
    case 'gold':
      return all.filter((r) => r.medal >= 3).length;
    case 'express':
    case 'night':
    case 'mirror':
      return all.filter((r) => r.modes.includes(what)).length;
    case 'pages':
      return POST_PAGES.filter(({ id }) => (learn?.pages?.[id]?.asked.length ?? 0) >= PAGE_READ).length;
    default:
      return post.tally[what as PostTally] ?? 0;
  }
}

export const reachedPost = (pilot: Pilot, { what, goal }: PostGoal): boolean => measurePost(pilot, what) >= goal;

/** Most that can be had, for "17 of 36". */
export const POST_MOST: Partial<Record<PostMeasure, number>> = {
  done: ROUND_IDS.length,
  parts: PARTS.length,
  stamps: ROUND_IDS.length * 3,
  hollows: ROUND_IDS.length,
  badges: ROUND_IDS.length * POST_BADGES.length,
  pages: POST_PAGES.length,
};
