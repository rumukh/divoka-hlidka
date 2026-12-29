import type { Sound } from '../audio/sound';
import type { ColleagueId } from '../round/crew';
import type { DailyRound } from '../round/daily';
import type { PostLook } from '../round/looks';
import type { PostModeId } from '../round/modes';
import type { RoundDef, RoundId, RoundResult } from '../round/types';
import type { LearnEvent, SkillId, Text } from '../learn/types';
import type { Learner } from '../learn';
import type { PostBooking, PostNews } from '../save/post';
import type { Pilot, SaveStore } from '../save/save';
import type { StoryPage } from '../ui/screens';
import type { Room } from '../view/round/post-home';
import type { Stage } from '../view/stage';
import type { Input } from './input';
import type { Speaker } from './speaker';

/**
 * The seam between the two halves of world 2 in the app. The game (`game.ts`) opens screens, plays sounds and walks rounds; the post
 * office (`post-office.ts`) knows all menus of world 2 and what comes after what.
 */

/** What the menus of world 2 need from the game around them. */
export interface PostHost {
  readonly stage: Stage;
  readonly sound: Sound;
  readonly speaker: Speaker;
  readonly saves: SaveStore;
  readonly input: Input;
  /** The player who is chosen now. */
  readonly pilot: Pilot;
  /** Shows a screen (null = none). `back`: what Escape does. `covers`: it has a picture of its own, and nothing behind it is drawn. */
  open(screen: HTMLElement | null, back?: (() => void) | null, covers?: boolean): void;
  /** The scene behind the menus of world 2; null while a round is running. */
  readonly home: PostScene | null;
  skillName(id: SkillId): string;
  /** Reads a text aloud, or null where the browser has no voice for it. `czech`: for texts that are always Czech. */
  reader(czech?: boolean): ((text: Text) => void) | null;
  learner(pilot: Pilot): Learner;
  /** Lines of the story as pages, and the screen that tells them. */
  pages(name: string, picture?: string): (StoryPage & { id: string })[];
  story(pages: readonly (StoryPage & { id: string })[], done: () => void): void;
  launchRound(id: RoundId, options?: { mode?: PostModeId; resume?: boolean }): Promise<void>;
  launchDaily(): Promise<void>;
  /** Out of a finished round, back to the home scene and then to `where`. */
  leaveRound(where: () => void): void;
  /** After a while a rest is suggested. */
  maybeRest(go: () => void): void;
  openSettings(back: () => void): void;
  /** Through the gate for parents to their page. */
  openParents(back: () => void): void;
  openPilots(): void;
  /** To the title of the other world. */
  toWorld(world: 1 | 2): void;
}

/** The scene behind the menus: the postwoman at home in the old oak. */
export interface PostScene {
  /** `room`: the part of the picture that is free for her, if she has to fit into it. */
  show(view: 'title' | 'wardrobe' | 'crew' | 'far', room?: () => Room): void;
  /** Another look, or somebody else. `celebrate`: with sparks in the shape of the trail. */
  setLook(look: PostLook, who: ColleagueId, celebrate?: boolean): void;
  /** Leaves her place in the picture empty. */
  hide(hidden: boolean): void;
  /** Turns her back to us, for bags and tails. */
  face(turned: boolean): void;
  cheer(): void;
  /** Somebody has touched the picture at this place (-1 to 1). Was it her? */
  poke(x: number, y: number): boolean;
}

/** A round that is over and has been booked. */
export interface FinishedRound {
  round: RoundDef;
  mode: PostModeId;
  daily: DailyRound | null;
  result: RoundResult;
  /** What it has brought: a round of the map, or the daily mail. */
  booking: PostBooking | null;
  mail: { nuts: number; record: boolean; row: number } | null;
  news: PostNews;
  /** What the learning core had to say on the way. */
  learned: LearnEvent[];
}
