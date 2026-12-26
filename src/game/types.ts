import type { PathSection } from '../core/path';
import type { Figure, LearnEvent, Lesson, Mechanic, SkillId, Task, TaskRequest, TaskResult, Text, Tier } from '../learn/types';

export type LevelId = 'cave' | 'pond' | 'town' | 'storm';
export const LEVEL_IDS: readonly LevelId[] = ['cave', 'pond', 'town', 'storm'];

export interface ChallengeSpec {
  mechanic: Mechanic;
  skills: readonly SkillId[];
  /** Prefer something due for review. */
  review?: boolean;
  maxTier?: Tier;
  /** Belongs to the fight with Komárula: solving it hits her. */
  boss?: boolean;
  /** The last blow of the duel. */
  final?: boolean;
}

/**
 * Things along the way. `at` is the distance from the start of the section in units; x and y are
 * path space. Obstacles carry a `look`, which the scenery turns into a model.
 */
export type Spawn =
  | { kind: 'dust'; pattern: 'line' | 'wave' | 'arc' | 'helix' | 'ring'; at: number; count: number; gap?: number; x?: number; y?: number; amp?: number; to?: [number, number] }
  | { kind: 'bugs'; pattern: 'line' | 'vee' | 'circle' | 'cloud' | 'wave'; at: number; count: number; x?: number; y?: number; size?: number; armored?: boolean }
  | { kind: 'ring'; at: number; x?: number; y?: number }
  | { kind: 'gem'; at: number; x: number; y: number; hidden?: boolean }
  | { kind: 'post'; at: number; x: number; radius: number; bottom?: number; top?: number; look: string }
  | { kind: 'beam'; at: number; y: number; radius: number; left?: number; right?: number; look: string }
  | { kind: 'ball'; at: number; x: number; y: number; radius: number; look: string }
  | { kind: 'fall'; at: number; x: number; radius: number; top: number; look: string };

export interface Section extends PathSection {
  /** Scenery of this part of the level. */
  zone: string;
  /** Voice line at the start. */
  say?: string | readonly string[];
  /** Voice lines later in the section. */
  lines?: readonly { at: number; line: string }[];
  /** Control tips shown at the start. */
  tip?: Tip;
  spawn?: readonly Spawn[];
  challenges?: readonly ChallengeSpec[];
  /** Named moments for the scenery (a leaping fish, falling crystals). */
  cues?: readonly { at: number; cue: string }[];
  /** Cruising speed factor. */
  speed?: number;
}

export type Tip = 'steer' | 'dash' | 'echo' | 'turbo';

export interface LevelDef {
  id: LevelId;
  name: Text;
  /** One line under the name. */
  motto: Text;
  music: string;
  ambience: string;
  sections: readonly Section[];
  /** Skills practised here, for the level card. */
  skills: readonly SkillId[];
  /**
   * Points of a careful pilot who answers everything right but takes his time. Medals are shares of
   * it. Measured with the bot (tests/game/flight.test.ts fails when it no longer fits).
   */
  par: number;
  start?: { x: number; y: number; z: number };
}

export interface Entity {
  id: number;
  kind: 'dust' | 'bug' | 'ring' | 'gem' | 'post' | 'beam' | 'ball' | 'fall';
  s: number;
  x: number;
  y: number;
  radius: number;
  alive: boolean;
  /** Bugs: place in the formation and swing. */
  baseX: number;
  baseY: number;
  phase: number;
  swing: number;
  armored: boolean;
  stunned: number;
  hidden: boolean;
  /** Obstacles. */
  low: number;
  high: number;
  look: string;
  /** Falling things: 0 = waiting, up to 1 = landed. */
  fallen: number;
  /** Being pulled towards the hero. */
  pulled: boolean;
}

export interface Option {
  label: string;
  figure?: Figure;
  good: boolean;
  x: number;
  y: number;
  gone: boolean;
  why?: Text;
}

export type ChallengePhase = 'enter' | 'think' | 'strike' | 'right' | 'wrong' | 'done';

export interface Challenge {
  id: number;
  spec: ChallengeSpec;
  task: Task;
  lesson: Lesson | undefined;
  phase: ChallengePhase;
  /** Seconds in the current phase. */
  t: number;
  options: Option[];
  /** Distance of the options in front of the hero. */
  distance: number;
  /** Path position of things that stand still (gates, rows, the lock); -1 when they fly along. */
  anchor: number;
  /** Lanterns can be read (a swarm in the fog must be revealed by echo first). */
  revealed: boolean;
  /** Option the hero is aiming at, or -1. */
  target: number;
  /** Row of a chain. */
  row: number;
  wrong: number;
  /** Hints shown so far. */
  hints: number;
  /** The worked solution is visible and the right option glows. */
  solved: boolean;
  thinkMs: number;
  /** Path position where hovering ends (never passed before the answer). */
  limit: number;
  /** The last wrong option, for its explanation. */
  lastWrong: number;
  /** The last wrong answer was the result of the first step: right so far, only not finished. */
  halfway: boolean;
  /** Everything had to be caught (hunt): caught so far. */
  caught: number;
}

export interface FlightInput {
  /** Steering, -1 to 1; x to the right, y up. */
  x: number;
  y: number;
  dash: boolean;
  echo: boolean;
  turbo: boolean;
}

export const NO_INPUT: FlightInput = { x: 0, y: 0, dash: false, echo: false, turbo: false };

export type FlightEvent =
  | { type: 'section'; index: number; zone: string }
  | { type: 'say'; line: string }
  | { type: 'tip'; tip: Tip }
  | { type: 'cue'; cue: string }
  | { type: 'dust'; id: number; run: number }
  | { type: 'catch'; id: number; armored: boolean; combo: number; points: number }
  | { type: 'combo'; level: number }
  | { type: 'comboLost' }
  | { type: 'sting'; id: number }
  | { type: 'crash'; id: number; look: string }
  | { type: 'smash'; id: number; look: string }
  | { type: 'ring'; id: number }
  | { type: 'gem'; id: number; count: number }
  | { type: 'reveal'; id: number }
  | { type: 'stun'; count: number }
  | { type: 'dash' }
  | { type: 'echo' }
  | { type: 'turbo'; on: boolean }
  | { type: 'charged' }
  | { type: 'fall'; id: number; landed: boolean }
  | { type: 'challenge'; phase: 'start' | 'row' | 'end' }
  | { type: 'target'; index: number }
  | { type: 'answer'; correct: boolean; index: number; last: boolean; points: number; streak: number }
  | { type: 'hint'; index: number }
  | { type: 'solution' }
  | { type: 'learn'; event: LearnEvent }
  | { type: 'finish' };

/** What the flight needs from the learning core. */
export interface TaskSource {
  next(request: TaskRequest): Task;
  lessonDue(task: Task): Lesson | undefined;
  markTaught(lesson: Lesson): void;
  report(result: TaskResult): LearnEvent[];
}

export interface FlightResult {
  points: number;
  /** Highest score a careful pilot can expect; medals are fractions of it. */
  par: number;
  medal: 1 | 2 | 3 | 4;
  dust: number;
  bugs: number;
  bugsTotal: number;
  gems: number;
  answers: number;
  firstTry: number;
  bestCombo: number;
  crashes: number;
  seconds: number;
}
