import { postBadgesOf, POST_BADGES, type PostBadgeId } from '../round/badges';
import { COURSE, courseCost, coursePerks, type CourseId, type Learned } from '../round/course';
import { colleague, type ColleagueId, COLLEAGUES } from '../round/crew';
import { POST_FEATS, type PostFeat } from '../round/feats';
import { COLLEAGUE_LOOKS, DEFAULT_POST_LOOK, POST_LOOKS, type PostLook } from '../round/looks';
import { POST_MODES, type PostModeId, type PostTrialId } from '../round/modes';
import { combinePerks, type PostPerks } from '../round/perks';
import { measurePost, POST_BEST, POST_TALLIES, type PostTally, reachedPost } from '../round/progress';
import type { RoundSnapshot } from '../round/round';
import { PARTS, partOf, ROUND_IDS, type RoundDef, type RoundId, type RoundResult } from '../round/types';
import type { DayLog, Pilot } from './save';

/** What is kept about world 2. Nuts are its money, rare stamps pay for the course. */

export interface RoundProgress {
  plays: number;
  best: number;
  medal: 0 | 1 | 2 | 3 | 4;
  /** Which of the three rare stamps have been found, 0 to 2. */
  stamps: number[];
  /** Most letters found at once, and how many there are. */
  letters: number;
  lettersAll: number;
  badges: PostBadgeId[];
  /** The secret hollow has been found. */
  hollow: boolean;
  modes: PostTrialId[];
  /** Shortest time on the move, in seconds; 0 = none yet. */
  air: number;
}

/** A round that was broken off and can go on. */
export interface PostPause {
  round: RoundId;
  mode: PostModeId;
  at: RoundSnapshot;
}

export interface PostSave {
  /** What the child calls the postwoman; empty until she has been asked. */
  name: string;
  /** Who walks, who has joined, and what everybody wears. */
  who: ColleagueId;
  crew: ColleagueId[];
  looks: Partial<Record<ColleagueId, PostLook>>;
  owned: string[];
  nuts: number;
  rounds: Partial<Record<RoundId, RoundProgress>>;
  learned: Learned;
  tally: Partial<Record<PostTally, number>>;
  feats: string[];
  /** Parts of the story that have been told, and things that have been looked at. */
  seen: string[];
  /** The last day on which the daily mail was delivered, how many days in a row, and the best result. */
  daily: { day: number; row: number; best: number };
  pause: PostPause | null;
}

/** The name she has unless the child finds another one. */
export const HER_NAME = 'Vločka';

const key = (slot: string, id: string): string => `${slot}:${id}`;

export const newPost = (): PostSave => ({
  name: '',
  who: 'vlocka',
  crew: ['vlocka'],
  looks: {},
  owned: POST_LOOKS.filter((item) => item.price === 0).map((item) => key(item.slot, item.id)),
  nuts: 0,
  rounds: {},
  learned: {},
  tally: {},
  feats: [],
  seen: [],
  daily: { day: 0, row: 0, best: 0 },
  pause: null,
});

const count = (value: unknown, most = 1e9): number => (typeof value === 'number' && Number.isFinite(value) ? Math.min(most, Math.max(0, Math.floor(value))) : 0);
const known = <T extends string>(all: readonly T[], value: unknown): T[] => (Array.isArray(value) ? all.filter((x) => value.includes(x)) : []);
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const texts = (value: unknown): string[] => (Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : []);

/** Reads the part about world 2 defensively; saves from before it do not have it. */
export function restorePost(value: unknown): PostSave {
  const base = newPost();
  if (!isObject(value)) return base;
  const rounds: PostSave['rounds'] = {};
  if (isObject(value.rounds)) {
    for (const id of ROUND_IDS) {
      const r = value.rounds[id];
      if (!isObject(r) || typeof r.best !== 'number') continue;
      rounds[id] = {
        plays: count(r.plays),
        best: r.best,
        medal: count(r.medal, 4) as RoundProgress['medal'],
        stamps: [0, 1, 2].filter((i) => Array.isArray(r.stamps) && r.stamps.includes(i)),
        letters: count(r.letters),
        lettersAll: count(r.lettersAll),
        badges: known(POST_BADGES.map((b) => b.id), r.badges),
        hollow: r.hollow === true,
        modes: known(POST_MODES.map((m) => m.id), r.modes),
        air: count(r.air),
      };
    }
  }
  const all = COLLEAGUES.map((c) => c.id);
  const crew = known(all, value.crew);
  if (!crew.includes('vlocka')) crew.unshift('vlocka');
  const looks: PostSave['looks'] = {};
  if (isObject(value.looks)) for (const id of all) if (isObject(value.looks[id])) looks[id] = { ...natural(id), ...(value.looks[id] as Partial<PostLook>) };
  const learned: Learned = {};
  if (isObject(value.learned)) for (const { id, steps } of COURSE) if (count(value.learned[id])) learned[id] = count(value.learned[id], steps.length);
  const tally: PostSave['tally'] = {};
  if (isObject(value.tally)) for (const what of POST_TALLIES) if (count(value.tally[what])) tally[what] = count(value.tally[what]);
  const { pause, daily } = value;
  return {
    name: typeof value.name === 'string' ? value.name.slice(0, 16) : '',
    who: crew.includes(value.who as ColleagueId) ? (value.who as ColleagueId) : 'vlocka',
    crew,
    looks,
    owned: [...new Set([...base.owned, ...texts(value.owned)])],
    nuts: count(value.nuts),
    rounds,
    learned,
    tally,
    feats: known(POST_FEATS.map((f) => f.id), value.feats),
    seen: texts(value.seen),
    daily: isObject(daily) ? { day: count(daily.day), row: count(daily.row), best: count(daily.best) } : base.daily,
    pause: isObject(pause) && isObject(pause.at) && ROUND_IDS.includes(pause.round as RoundId) ? (pause as unknown as PostPause) : null,
  };
}

// ------------------------------------------------------------------------------ what is open

const done = ({ post }: Pilot, id: RoundId): boolean => (post.rounds[id]?.medal ?? 0) > 0;

/** A round opens when the one before it is done; the first one is open from the start. */
export function roundOpen(pilot: Pilot, id: RoundId): boolean {
  const before = ROUND_IDS[ROUND_IDS.indexOf(id) - 1];
  return before === undefined || done(pilot, id) || done(pilot, before);
}

/** The round to go on with, or null when all are done. */
export const nextRound = (pilot: Pilot): RoundId | null => ROUND_IDS.find((id) => !done(pilot, id)) ?? null;

/** Other ways to walk a round open when it is finished. */
export const postModeOpen = (pilot: Pilot, id: RoundId, mode: PostModeId): boolean => mode === 'normal' || done(pilot, id);

export const doneRounds = (pilot: Pilot): RoundId[] => ROUND_IDS.filter((id) => done(pilot, id));

// ------------------------------------------------------------------------------ who, and how

export const calledPost = ({ post }: Pilot, who: ColleagueId = post.who): string => colleague(who).name ?? (post.name || HER_NAME);

const natural = (who: ColleagueId): PostLook => (who === 'vlocka' ? { ...DEFAULT_POST_LOOK } : { ...COLLEAGUE_LOOKS[who] });
export const postLookOf = ({ post }: Pilot, who: ColleagueId = post.who): PostLook => post.looks[who] ?? natural(who);
export function dressPost({ post }: Pilot, look: PostLook, who: ColleagueId = post.who): void {
  post.looks[who] = look;
}

export const ownsPost = ({ post }: Pilot, slot: string, id: string): boolean => post.owned.includes(key(slot, id)) || post.crew.includes(id as ColleagueId);

/** Buys something for the wardrobe. Returns false when that is not possible. */
export function buyPost(pilot: Pilot, slot: string, id: string): boolean {
  const { post } = pilot;
  const item = POST_LOOKS.find((each) => each.slot === slot && each.id === id);
  if (!item || ownsPost(pilot, slot, id) || item.price > post.nuts || !forSale(pilot, item)) return false;
  post.nuts -= item.price;
  post.owned.push(key(slot, id));
  return true;
}

/** Some things are sold only when a certain round has been walked well enough. */
export const forSale = ({ post }: Pilot, { needs }: (typeof POST_LOOKS)[number]): boolean => !needs || (post.rounds[needs.round]?.medal ?? 0) >= (needs.medal ?? 1);

/** Stamps that can still be spent on the course. */
export const stampsLeft = (pilot: Pilot): number => Math.max(0, measurePost(pilot, 'stamps') - courseCost(pilot.post.learned));

/** Takes the next step of the course. Returns false when that is not possible. */
export function studyPost(pilot: Pilot, id: CourseId): boolean {
  const { learned } = pilot.post;
  const step = COURSE.find((c) => c.id === id)?.steps[learned[id] ?? 0];
  if (!step || step.price > stampsLeft(pilot)) return false;
  learned[id] = (learned[id] ?? 0) + 1;
  return true;
}

/** Everything that whoever walks now can do. */
export const postPerksOf = ({ post }: Pilot, who: ColleagueId = post.who): PostPerks => combinePerks(colleague(who).perks, ...coursePerks(post.learned));

// ------------------------------------------------------------------------------ booking

export interface PostNews {
  colleagues: ColleagueId[];
  feats: PostFeat[];
}

/** Books everything that has been reached by now and tells what is new. */
export function settlePost(pilot: Pilot): PostNews {
  const { post } = pilot;
  const news: PostNews = { colleagues: [], feats: [] };
  for (const { id, goal } of COLLEAGUES) {
    if (!goal || post.crew.includes(id) || !reachedPost(pilot, goal)) continue;
    post.crew.push(id);
    news.colleagues.push(id);
  }
  for (const feat of POST_FEATS) {
    if (post.feats.includes(feat.id) || !reachedPost(pilot, feat.goal)) continue;
    post.feats.push(feat.id);
    post.nuts += feat.nuts;
    news.feats.push(feat);
  }
  return news;
}

function tally({ post }: Pilot, r: RoundResult, streak: number): void {
  const add: Partial<Record<PostTally, number>> = {
    rounds: 1,
    letters: r.letters,
    nuts: r.nuts,
    glided: r.glided,
    climbed: r.climbed,
    dizzy: r.dizzy,
    unseen: r.unseen,
    sprung: r.sprung,
    freed: r.freed,
    near: r.near,
    races: r.races,
    escapes: r.escapes,
    answers: r.answers,
    firstTry: r.firstTry,
    clean: r.bumps + r.caught + r.falls === 0 ? 1 : 0,
    combo: r.bestCombo,
    farthest: r.farthest,
    streak,
  };
  for (const [what, value] of Object.entries(add) as [PostTally, number][]) post.tally[what] = POST_BEST.has(what) ? Math.max(post.tally[what] ?? 0, value) : (post.tally[what] ?? 0) + value;
}

/** The diary of days is the same for both worlds. */
function logDay({ days }: Pilot, day: number, r: RoundResult): void {
  let log = days.at(-1) as DayLog | undefined;
  if (!log || log.day !== day) {
    log = { day, seconds: 0, answers: 0, firstTry: 0 };
    days.push(log);
    if (days.length > 120) days.shift();
  }
  log.seconds += Math.round(r.seconds);
  log.answers += r.answers;
  log.firstTry += r.firstTry;
}

/** What a finished round has brought. */
export interface PostBooking {
  nuts: number;
  record: boolean;
  firstTime: boolean;
  badges: PostBadgeId[];
  newBadges: PostBadgeId[];
  /** Rare stamps that were not in the album before. */
  newStamps: number[];
  trial: PostTrialId | null;
  hollow: boolean;
  /** The last round of a part has been finished for the first time. */
  part: boolean;
}

/** Nuts for a badge that is new. */
export const POST_BADGE_NUTS = 40;

/** Books a finished round. `streak`: most tasks in a row solved at the first try. */
export function bookRound(pilot: Pilot, round: RoundDef, result: RoundResult, day: number, mode: PostModeId = 'normal', streak = 0): PostBooking {
  const { post } = pilot;
  const id = round.id as RoundId;
  const old = post.rounds[id];
  const firstTime = !old || old.medal === 0;
  const badges = postBadgesOf(round, result);
  const newBadges = badges.filter((b) => !old?.badges.includes(b));
  const newStamps = result.found.filter((i) => !old?.stamps.includes(i));
  const trial = mode !== 'normal' && !old?.modes.includes(mode) ? mode : null;
  const hollow = result.secrets.length > 0 && !old?.hollow;
  post.rounds[id] = {
    plays: (old?.plays ?? 0) + 1,
    best: Math.max(old?.best ?? 0, result.points),
    medal: Math.max(old?.medal ?? 0, result.medal) as RoundProgress['medal'],
    stamps: [...(old?.stamps ?? []), ...newStamps].sort(),
    letters: Math.max(old?.letters ?? 0, result.letters),
    lettersAll: result.lettersAll,
    badges: [...(old?.badges ?? []), ...newBadges],
    hollow: (old?.hollow ?? false) || result.secrets.length > 0,
    modes: [...(old?.modes ?? []), ...(trial ? [trial] : [])],
    air: old?.air ? Math.min(old.air, Math.round(result.air)) : Math.round(result.air),
  };
  const nuts = result.nuts + result.medal * 20 + (firstTime ? 60 : 0) + newBadges.length * POST_BADGE_NUTS + (POST_MODES.find((m) => m.id === trial)?.nuts ?? 0);
  post.nuts += nuts;
  post.pause = null;
  tally(pilot, result, streak);
  logDay(pilot, day, result);
  const part = firstTime && PARTS.find((p) => p.id === partOf(id))?.rounds.at(-1) === id;
  return { nuts, record: result.points > (old?.best ?? 0), firstTime, badges, newBadges, newStamps, trial, hollow, part };
}

/** Books the daily mail. Only the first one of a day counts as a day. */
export function bookDaily(pilot: Pilot, day: number, result: RoundResult, streak = 0): { nuts: number; record: boolean; row: number } {
  const { post } = pilot;
  const { daily } = post;
  const fresh = daily.day !== day;
  const row = !fresh ? daily.row : daily.day === day - 1 ? daily.row + 1 : 1;
  const record = result.points > daily.best;
  const nuts = result.nuts + (fresh ? 80 + 10 * Math.min(7, row) : 0);
  post.daily = { day, row, best: Math.max(daily.best, result.points) };
  post.nuts += nuts;
  tally(pilot, result, streak);
  if (fresh) post.tally.days = (post.tally.days ?? 0) + 1;
  logDay(pilot, day, result);
  return { nuts, record, row };
}
