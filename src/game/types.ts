import type { PathSection } from '../core/path';
import type { Page } from '../learn/pages';
import type { Figure, LearnEvent, Lesson, Mechanic, SkillId, Task, TaskRequest, TaskResult, Text, Tier } from '../learn/types';

export type ChapterId = 'cave' | 'pond' | 'town' | 'storm' | 'library';

export type LevelId =
  | 'cave' | 'grove' | 'rapids' | 'mine'
  | 'pond' | 'reeds' | 'mill' | 'deep'
  | 'town' | 'market' | 'clock' | 'castle'
  | 'isles' | 'thunder' | 'fleet' | 'storm'
  | 'books' | 'ink' | 'paper' | 'blot';

export interface Chapter {
  id: ChapterId;
  name: Text;
  /** For small places. */
  short?: Text;
  levels: readonly LevelId[];
}

/** The world: four chapters, four flights in each. A flight opens when the one before it is done. */
export const CHAPTERS: readonly Chapter[] = [
  { id: 'cave', name: { cs: 'Jeskyně', en: 'The Caves' }, levels: ['cave', 'grove', 'rapids', 'mine'] },
  { id: 'pond', name: { cs: 'Rybník', en: 'The Pond' }, levels: ['pond', 'reeds', 'mill', 'deep'] },
  { id: 'town', name: { cs: 'Městečko', en: 'The Town' }, levels: ['town', 'market', 'clock', 'castle'] },
  { id: 'storm', name: { cs: 'Bouře', en: 'The Storm' }, levels: ['isles', 'thunder', 'fleet', 'storm'] },
];
/** The flights of the world. The moon, the moonstones and every goal count these and no others. */
export const LEVEL_IDS: readonly LevelId[] = CHAPTERS.flatMap((c) => c.levels);

/** The Night Library, where Czech lives. It lies beside the way through the world and counts for itself. */
export const LIBRARY: Chapter = { id: 'library', name: { cs: 'Noční knihovna', en: 'The Night Library' }, short: { cs: 'Knihovna', en: 'Library' }, levels: ['books', 'ink', 'paper', 'blot'] };

/** Everything on the map. */
export const PLACES: readonly Chapter[] = [...CHAPTERS, LIBRARY];
export const ALL_LEVELS: readonly LevelId[] = PLACES.flatMap((c) => c.levels);

export const chapterOf = (id: LevelId): ChapterId => (PLACES.find((c) => c.levels.includes(id)) as Chapter).id;
export const inLibrary = (id: LevelId | 'patrol'): boolean => LIBRARY.levels.some((each) => each === id);
/** The number of a flight on the map. The library counts for itself. */
export const numberOf = (id: LevelId): number => (inLibrary(id) ? LIBRARY.levels : LEVEL_IDS).indexOf(id) + 1;

export interface ChallengeSpec {
  mechanic: Mechanic;
  /** Other ways to ask, when the parents left nothing that can be asked like this. */
  or?: readonly Mechanic[];
  skills: readonly SkillId[];
  /** Prefer something due for review. */
  review?: boolean;
  maxTier?: Tier;
  /** Belongs to a fight: solving it hits the boss. */
  boss?: boolean;
  /** The last blow of the duel. */
  final?: boolean;
  /** A golden lantern in a secret passage: worth more. */
  gold?: boolean;
}

/** Things that do not keep still: they swing around their place. `period` is the time there and back in seconds. */
export interface Motion {
  x?: number;
  y?: number;
  period: number;
  /** Part of the period by which it is ahead, 0 to 1. */
  phase?: number;
}

/** An opening in a wall, with its half width and half height. */
export interface Hole {
  x: number;
  y: number;
  w: number;
  h: number;
  /** An oval instead of a rectangle. */
  round?: boolean;
}

/**
 * Things along the way. `at` is the distance from the start of the section in units; x and y are
 * path space. Obstacles carry a `look`, which the scenery turns into a model.
 */
export type Spawn =
  | { kind: 'dust'; pattern: 'line' | 'wave' | 'arc' | 'helix' | 'ring'; at: number; count: number; gap?: number; x?: number; y?: number; amp?: number; to?: readonly [number, number] }
  /** `gun`: spits drops at the hero. `gold`: a single one that flees and has to be caught with a dash. */
  | { kind: 'bugs'; pattern: 'line' | 'vee' | 'circle' | 'cloud' | 'wave' | 'snake'; at: number; count: number; x?: number; y?: number; size?: number; armored?: boolean; gun?: boolean; gold?: boolean }
  | { kind: 'ring'; at: number; x?: number; y?: number; move?: Motion }
  | { kind: 'gem'; at: number; x: number; y: number; hidden?: boolean }
  | { kind: 'post'; at: number; x: number; radius: number; bottom?: number; top?: number; look: string; move?: Motion }
  | { kind: 'beam'; at: number; y: number; radius: number; left?: number; right?: number; look: string; move?: Motion }
  /**
   * `rush`: comes towards the hero with this speed as soon as he is near. `cross`: waits at its own x
   * and y until the hero is `ahead` units away, then flies to the place given there in `time` seconds,
   * up to `high` units above the straight line.
   */
  | { kind: 'ball'; at: number; x: number; y: number; radius: number; look: string; move?: Motion; rush?: number; cross?: { x: number; y?: number; time: number; high?: number; ahead?: number } }
  | { kind: 'fall'; at: number; x: number; radius: number; top: number; look: string }
  /** Closes the whole corridor except for its holes. `brittle`: a dash bursts it. */
  | { kind: 'wall'; at: number; holes: readonly Hole[]; look: string; x?: number; y?: number; move?: Motion; brittle?: boolean }
  /** A ring that hurts: fly through its middle or around it. */
  | { kind: 'hoop'; at: number; x: number; y: number; radius: number; thick: number; look: string; move?: Motion }
  /** Arms that turn around a centre; `speed` in turns per second, negative = clockwise. */
  | { kind: 'rotor'; at: number; x: number; y: number; arms: number; long: number; radius: number; speed: number; look: string; phase?: number; move?: Motion }
  /** Bursts out again and again: `on` seconds of every `period`, after a warning. `from`: where it comes from. */
  | { kind: 'jet'; at: number; x?: number; y?: number; radius: number; period: number; on: number; phase?: number; from?: 'floor' | 'roof' | 'left' | 'right'; reach?: number; look: string }
  /** Way into a secret passage of this level. Seen only after an echo. `needs`: what opens it. */
  | { kind: 'door'; at: number; x: number; y: number; secret: number; needs?: 'dash' | 'turbo' };

/** How a boss attacks while he flies in front of the hero. `at` = distance from the start of the section. */
export interface Attack {
  at: number;
  /**
   * aim: `count` shots at the hero, one after another. fan: a row of shots with gaps. curtain: a full
   * row with one opening. spiral: shots that turn outwards. charge: he comes himself.
   */
  kind: 'aim' | 'fan' | 'curtain' | 'spiral' | 'charge';
  count?: number;
}

export type FoeId = 'bodec' | 'splouch' | 'kudla' | 'komarula' | 'kanka';

export type HeroId = 'usak' | 'vlnka' | 'vrapek' | 'rezek' | 'fousek' | 'siska' | 'tlapka' | 'luna';

export interface Section extends PathSection {
  /** Scenery of this part of the level. */
  zone: string;
  /** Voice line at the start. A lesson waits until it is over. */
  say?: string | readonly string[];
  /** Voice line that explains the task. It comes when there is a question to answer: after the lesson, if there is one. */
  how?: string | readonly string[];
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
  /** Pushes the hero, in units per second; `gust` = share that comes and goes, `period` seconds. */
  wind?: { x?: number; y?: number; gust?: number; period?: number };
  /** A boss flies in front of the hero and attacks. */
  foe?: { who: FoeId; attacks?: readonly Attack[] };
  /** Something comes from behind. `gap` = distance at the start; at `pace` 1 it is as fast as the hero. */
  chase?: { look: string; gap: number; pace: number };
  /** A race from the start of this section: against whom, and over how many sections. */
  race?: { who: HeroId; sections: number; pace: number };
}

export type Tip = 'steer' | 'dash' | 'echo' | 'turbo';

export interface Secret {
  /** Colours of the passage. */
  theme: 'crystal' | 'grotto' | 'cellar' | 'cloud';
  sections: readonly Section[];
}

export interface LevelDef {
  id: LevelId | 'patrol';
  chapter: ChapterId;
  /** The flight whose scenery is used, when it is not its own. */
  scenery?: LevelId;
  name: Text;
  /** One line under the name. */
  motto: Text;
  music: string;
  ambience: string;
  sections: readonly Section[];
  secrets?: readonly Secret[];
  /** Skills practised here, for the level card. */
  skills: readonly SkillId[];
  /**
   * Points of a careful pilot who answers everything right but takes his time. Medals are shares of
   * it. Measured with the bot (tests/game/flight.test.ts fails when it no longer fits).
   */
  par: number;
  /** Seconds in the air (without tasks) for the badge of the quick ones. */
  swift: number;
  start?: { x: number; y: number; z: number };
}

export type EntityKind = 'dust' | 'bug' | 'ring' | 'gem' | 'post' | 'beam' | 'ball' | 'fall' | 'wall' | 'hoop' | 'rotor' | 'jet' | 'door';

export interface Entity {
  id: number;
  kind: EntityKind;
  s: number;
  x: number;
  y: number;
  radius: number;
  alive: boolean;
  /** Bugs: place in the formation and swing. Moving obstacles: the middle of their movement. */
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
  move: Motion | null;
  /** Crossing and rushing balls: the moment at which they started, or -1. */
  began: number;
  rush: number;
  cross: { x: number; y: number; time: number; high: number; ahead: number } | null;
  holes: readonly Hole[];
  brittle: boolean;
  /** Rotors: number, length and speed of the arms. Hoops: `long` is the radius of the ring. */
  arms: number;
  long: number;
  spin: number;
  /** Jets: when they are on. `flat` = they come from a side. */
  cycle: { period: number; on: number; phase: number } | null;
  flat: boolean;
  /** Bugs that belong together; catching all of them earns something. */
  group: number;
  gun: boolean;
  /** Shooters: seconds until the next drop. */
  reload: number;
  gold: boolean;
  /** Doors: number of the secret passage, and what opens them. */
  secret: number;
  needs: 'dash' | 'turbo' | null;
  /** The hero is past it. */
  passed: boolean;
}

/** A drop on its way. `mine`: sent back by the hero. */
export interface Shot {
  id: number;
  s: number;
  x: number;
  y: number;
  /** Speed along the path (negative = towards the hero) and across it. */
  vs: number;
  vx: number;
  vy: number;
  radius: number;
  mine: boolean;
  alive: boolean;
  age: number;
}

/** The boss in front of the hero. */
export interface Foe {
  who: FoeId;
  /** Distance in front of the hero, and place in the corridor. */
  ahead: number;
  x: number;
  y: number;
  hits: number;
  /** Tasks that have to be solved to beat him. */
  lives: number;
  mode: 'wait' | 'attack' | 'aim' | 'charge' | 'guard' | 'hurt' | 'beaten';
  /** Seconds in this mode. */
  t: number;
}

/** Another bat that flies the same way. */
export interface Rival {
  who: HeroId;
  s: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  /** Where the race starts and ends. */
  from: number;
  to: number;
  pace: number;
  state: 'race' | 'won' | 'lost';
}

export interface Chaser {
  look: string;
  /** Distance behind the hero. */
  gap: number;
  start: number;
  pace: number;
  caught: number;
}

export interface Option {
  label: string;
  figure?: Figure;
  /** The long answer behind a letter; it stands on the card. */
  text?: Text;
  /** The word on it, for the learner. */
  item?: string;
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
  /** A page that has to be read before the question is asked. */
  reading: Page | undefined;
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
  /** Words that went wrong: caught by mistake, or not found before the solution was shown. */
  missed: Set<string>;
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
  /** Flew very close past something, or cleanly through an opening. */
  | { type: 'near'; id: number }
  | { type: 'pass'; id: number }
  /** A shield took the blow, or has come back. */
  | { type: 'shield'; left: number; lost: boolean }
  | { type: 'formation'; id: number; count: number; points: number }
  | { type: 'gold'; id: number; caught: boolean }
  | { type: 'shot'; id: number }
  | { type: 'parry'; id: number; back: boolean }
  /** Something starts to move towards the hero or across his way. */
  | { type: 'warn'; id: number }
  | { type: 'jet'; id: number }
  | { type: 'door'; secret: number; phase: 'enter' | 'leave' }
  | { type: 'foe'; who: FoeId; phase: 'enter' | 'attack' | 'charge' | 'parried' | 'hit' | 'down' }
  | { type: 'race'; who: HeroId; phase: 'start' | 'won' | 'lost' }
  | { type: 'chase'; look: string; phase: 'start' | 'caught' | 'end'; clean: boolean }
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
  stings: number;
  seconds: number;
  /** Seconds without the tasks. */
  air: number;
  /** Secret passages found, by their numbers. */
  secrets: number[];
  /** Close passes, clean passes through openings, complete swarms, drops sent away. */
  near: number;
  passes: number;
  formations: number;
  parries: number;
  gold: number;
  smashed: number;
  /** Races won, chases without being caught, bosses beaten. */
  races: number;
  escapes: number;
  foes: number;
  /** The page of the Kniha nocí that was read on the way. */
  page?: string;
}
