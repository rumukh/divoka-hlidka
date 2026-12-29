import { COURSE, type CourseId } from '../round/course';
import type { ColleagueId } from '../round/crew';
import type { PostFeat } from '../round/feats';
import { POST_LOOKS, type PostItem } from '../round/looks';
import type { PostModeId } from '../round/modes';
import { measurePost } from '../round/progress';
import { type Stamp, stampAt } from '../round/stamps';
import { type Part, type PartId, PARTS, partOf, ROUND_IDS, type RoundId } from '../round/types';
import { ROUNDS } from '../round/rounds';
import { PAGE_READ } from '../learn/learner';
import { type Page, POST_PAGES } from '../learn/pages';
import type { LearnEvent } from '../learn/types';
import { doneRounds, forSale, nextRound, ownsPost, type PostNews, type PostPause, roundOpen, stampsLeft } from '../save/post';
import { hasCzech, type Pilot } from '../save/save';
import { measure } from '../game/progress';
import { type Rise, rises } from './journey';
import { waitingRound } from './post-plan';

/**
 * How the journey of the postwoman goes on: where the big button of the title leads, which corners of world 2 are there by now and have
 * something new, and in which order good news is told. No screen, no sound, no clock: everything here can be tested.
 */

/** Rounds that can be walked: open, and written. */
export const walkable = (pilot: Pilot, id: RoundId): boolean => ROUNDS[id] !== undefined && roundOpen(pilot, id);

/** The round to suggest next, or null when all are done. */
export function nextWalk(pilot: Pilot): RoundId | null {
  const next = nextRound(pilot);
  return next && walkable(pilot, next) ? next : null;
}

export type PostOnward = { to: 'pause'; pause: PostPause } | { to: 'round'; round: RoundId } | { to: 'map' };

/** Where the big button of the title leads: on with a round that was broken off, to the next one, or to the map. */
export function onwardPost(pilot: Pilot): PostOnward {
  const pause = waitingRound(pilot);
  if (pause) return { to: 'pause', pause };
  const round = nextWalk(pilot);
  return round ? { to: 'round', round } : { to: 'map' };
}

/** How a round stands on the map. */
export type RoundState = 'closed' | 'open' | 'done';
export const stateOf = (pilot: Pilot, id: RoundId): RoundState => ((pilot.post.rounds[id]?.medal ?? 0) > 0 ? 'done' : roundOpen(pilot, id) ? 'open' : 'closed');

/** The round before it, which has to be finished first. */
export const openerOf = (id: RoundId): RoundId | null => ROUND_IDS[ROUND_IDS.indexOf(id) - 1] ?? null;

export const partIndex = (id: RoundId): number => PARTS.findIndex((part) => part.id === partOf(id));
/** The part in which the journey goes on; the last one when everything is delivered. */
export const partNow = (pilot: Pilot): Part => PARTS.find((part) => part.rounds.some((id) => stateOf(pilot, id) !== 'done')) ?? (PARTS.at(-1) as Part);

/** Everything has been delivered, down to the very last letter. */
export const allDelivered = (pilot: Pilot): boolean => stateOf(pilot, 'eve') === 'done';

// ------------------------------------------------------------------------------ what is new

/** Things that are marked until somebody has looked at them. */
export type PostKind = 'mate' | 'stamp' | 'feat' | 'item' | 'place' | 'letter' | 'told';

const mark = (kind: PostKind, id: string): string => `${kind}:${id}`;
export const isFresh = ({ post }: Pilot, kind: PostKind, id: string): boolean => !post.seen.includes(mark(kind, id));

/** Remembers that these things have been looked at. */
export function lookedAt(pilot: Pilot, kind: PostKind, ...ids: readonly string[]): void {
  for (const id of ids) if (isFresh(pilot, kind, id)) pilot.post.seen.push(mark(kind, id));
}

const STARS = 'stars:';
const starsSeen = ({ post }: Pilot): number => Number(post.seen.find((s) => s.startsWith(STARS))?.slice(STARS.length) ?? 0);

export function starsLookedAt(pilot: Pilot): void {
  pilot.post.seen = [...pilot.post.seen.filter((s) => !s.startsWith(STARS)), `${STARS}${measure(pilot, 'stars')}`];
}

/** The first visit: she has neither a name nor heard the story. */
export const named = ({ post }: Pilot): boolean => post.name !== '';
export const heard = ({ post }: Pilot, story: string): boolean => post.seen.includes(story);

/** The rare stamps that have been found, in the order of the album. */
export const foundStamps = ({ post }: Pilot): Stamp[] => ROUND_IDS.flatMap((id) => (post.rounds[id]?.stamps ?? []).map((i) => stampAt(id, i)));

/** The letters without envelopes that have been read. */
export const readLetters = ({ learn }: Pilot): Page[] => POST_PAGES.filter(({ id }) => (learn?.pages?.[id]?.asked.length ?? 0) >= PAGE_READ);

export const wareKey = (item: Pick<PostItem, 'slot' | 'id'>): string => `${item.slot}:${item.id}`;

/** What could be bought right now and has not been looked at. */
export const newWares = (pilot: Pilot): PostItem[] => POST_LOOKS.filter((item) => !ownsPost(pilot, item.slot, item.id) && item.price <= pilot.post.nuts && forSale(pilot, item) && isFresh(pilot, 'item', wareKey(item)));

/** Skills of the course whose next step the stamps that are left would pay for. */
export function teachable(pilot: Pilot): CourseId[] {
  const purse = stampsLeft(pilot);
  return COURSE.filter(({ id, steps }) => (steps[pilot.post.learned[id] ?? 0]?.price ?? Infinity) <= purse).map(({ id }) => id);
}

/** The corners of world 2 that can be reached from its title. */
export type PostCorner = 'map' | 'daily' | 'crew' | 'course' | 'wardrobe' | 'stamps' | 'letters' | 'feats' | 'stars';

/**
 * Which corners are there by now, and whether something new waits in them. At first there are the map and the wardrobe; each of the
 * others appears when it first matters.
 */
export function postCorners(pilot: Pilot, day: number): Map<PostCorner, boolean> {
  const { post } = pilot;
  const out = new Map<PostCorner, boolean>();
  const done = doneRounds(pilot).length;
  const mates = post.crew.filter((id) => id !== 'vlocka');
  out.set('map', false);
  if (done > 0) out.set('daily', post.daily.day !== day);
  if (done > 0 || mates.length > 0) out.set('crew', isFresh(pilot, 'place', 'crew') || mates.some((id) => isFresh(pilot, 'mate', id)));
  const stamps = foundStamps(pilot);
  if (stamps.length > 0) out.set('course', teachable(pilot).length > 0);
  out.set('wardrobe', newWares(pilot).length > 0);
  if (stamps.length > 0) out.set('stamps', stamps.some(({ id }) => isFresh(pilot, 'stamp', id)));
  const letters = readLetters(pilot);
  if (letters.length > 0 && hasCzech(pilot, 2)) out.set('letters', letters.some(({ id }) => isFresh(pilot, 'letter', id)));
  if (post.feats.length > 0) out.set('feats', post.feats.some((id) => isFresh(pilot, 'feat', id)));
  if (measure(pilot, 'stars') > 0 || done > 0) out.set('stars', measure(pilot, 'stars') > starsSeen(pilot));
  return out;
}

// ------------------------------------------------------------------------------- good news

export type PostCard =
  | { kind: 'colleague'; who: ColleagueId }
  | { kind: 'stamp'; stamp: Stamp }
  | { kind: 'letter'; page: Page }
  | { kind: 'feats'; feats: readonly PostFeat[] }
  | { kind: 'goods'; items: readonly PostItem[] }
  | { kind: 'skills'; rises: readonly Rise[] }
  | { kind: 'course'; stamps: number }
  | { kind: 'part'; part: PartId };

/** So many things fit on one card. */
const ON_CARD = 4;
const deal = <T>(list: readonly T[]): T[][] => Array.from({ length: Math.ceil(list.length / ON_CARD) }, (_, i) => list.slice(i * ON_CARD, (i + 1) * ON_CARD));

/** What a round has brought, as far as cards are made of it. */
export interface Brought {
  news: PostNews;
  /** Rare stamps that are new. */
  stamps?: readonly Stamp[];
  /** The letter that was read on the way. */
  letter?: string | undefined;
  learned?: readonly LearnEvent[];
  /** All rounds of this part are finished now. */
  part?: PartId | undefined;
}

/**
 * The good news as cards, the greatest first. What only becomes possible (things in the wardrobe that waited for a round) is told once:
 * `tellOnce` remembers it.
 */
export function postCards(pilot: Pilot, { news, stamps = [], letter, learned = [], part }: Brought): PostCard[] {
  const page = letter ? readLetters(pilot).find(({ id }) => id === letter) : undefined;
  const goods = unlocked(pilot);
  const better = rises(learned);
  return [
    ...news.colleagues.map((who): PostCard => ({ kind: 'colleague', who })),
    ...stamps.map((stamp): PostCard => ({ kind: 'stamp', stamp })),
    ...(page && isFresh(pilot, 'told', page.id) ? [{ kind: 'letter', page } as const] : []),
    ...deal(news.feats).map((feats): PostCard => ({ kind: 'feats', feats })),
    ...deal(goods).map((items): PostCard => ({ kind: 'goods', items })),
    ...(better.length > 0 ? [{ kind: 'skills', rises: better } as const] : []),
    // It leads to the course.
    ...(stamps.length > 0 && teachable(pilot).length > 0 ? [{ kind: 'course', stamps: stampsLeft(pilot) } as const] : []),
    // The last one, because the story goes on after it.
    ...(part ? [{ kind: 'part', part } as const] : []),
  ];
}

/** Things in the wardrobe that waited for a round, are sold now, and have not been announced. */
const unlocked = (pilot: Pilot): PostItem[] => POST_LOOKS.filter((item) => item.needs && forSale(pilot, item) && !ownsPost(pilot, item.slot, item.id) && isFresh(pilot, 'told', wareKey(item)));

/** What is on these cards does not have to be announced again. */
export function tellOnce(pilot: Pilot, cards: readonly PostCard[]): void {
  for (const card of cards) {
    if (card.kind === 'goods') lookedAt(pilot, 'told', ...card.items.map(wareKey));
    else if (card.kind === 'letter') lookedAt(pilot, 'told', card.page.id);
  }
}

/** The feats in the order in which they are shown: new ones, then those that are nearly done, then the old ones. */
export function feastOrder(pilot: Pilot, feats: readonly PostFeat[]): PostFeat[] {
  const share = (feat: PostFeat): number => Math.min(1, measurePost(pilot, feat.goal.what) / feat.goal.goal);
  const rank = (feat: PostFeat): number => (pilot.post.feats.includes(feat.id) ? (isFresh(pilot, 'feat', feat.id) ? 0 : 2) : 1);
  // Without Czech no letter is ever read.
  const possible = (feat: PostFeat): boolean => feat.goal.what !== 'pages' || hasCzech(pilot, 2) || pilot.post.feats.includes(feat.id);
  return feats.filter(possible).sort((a, b) => rank(a) - rank(b) || share(b) - share(a));
}

// ------------------------------------------------------------------------------ the daily mail

/** Nuts that the first daily mail of a day brings on top, on the n-th day in a row. */
export const rowBonus = (row: number): number => 80 + 10 * Math.min(7, row);

/** On which day in a row the mail of today is or would be. */
export function rowToday({ post: { daily } }: Pilot, day: number): { row: number; done: boolean } {
  if (daily.day === day) return { row: daily.row, done: true };
  return { row: daily.day === day - 1 ? daily.row + 1 : 1, done: false };
}

export type PostStory = 'post-intro' | 'post-outro' | `post-part.${string}`;

/** The story that has to be told next, or null: how it all began, and the end of every part that is finished. */
export function storyDue(pilot: Pilot): PostStory | null {
  if (!heard(pilot, 'post-intro')) return 'post-intro';
  for (const { id, rounds } of PARTS) {
    if (rounds.some((round) => stateOf(pilot, round) !== 'done')) continue;
    const story = id === 'trackers' ? 'post-outro' : (`post-part.${id}` as const);
    if (!heard(pilot, story)) return story;
  }
  return null;
}

/** The ways to walk a round that this player may choose. */
export const modesFor = (pilot: Pilot, id: RoundId): PostModeId[] => (stateOf(pilot, id) === 'done' ? ['normal', 'express', 'night', 'mirror'] : ['normal']);
