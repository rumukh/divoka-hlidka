import type { PathSection } from '../core/path';
import type { ChallengeSpec } from '../game/types';
import type { LearnEvent, SkillId, Text } from '../learn/types';

/**
 * World 2, Letecká pošta: what the script of a round can say, and what the engine tells the rest of the game.
 *
 * A round is a way that turns but never climbs. In way space `s` runs along it, `x` to the right, and `y` is a real
 * height. Everything one can stand on is a block, a trunk or a rope in that straight space, so that running, jumping
 * and the bot stay simple; the pictures bend it to the way.
 */

export type PartId = 'woods' | 'streets' | 'peaks' | 'trackers';

export type RoundId =
  | 'oak' | 'brook' | 'crowns'
  | 'square' | 'roofs' | 'station'
  | 'snow' | 'cable' | 'aurora'
  | 'camp' | 'lodge' | 'eve';

export interface Part {
  id: PartId;
  name: Text;
  rounds: readonly RoundId[];
}

/** The world: four parts with three rounds each. A round opens when the one before it is done. */
export const PARTS: readonly Part[] = [
  { id: 'woods', name: { cs: 'Les po bouři', en: 'The Forest after the Storm' }, rounds: ['oak', 'brook', 'crowns'] },
  { id: 'streets', name: { cs: 'Městečko', en: 'The Town' }, rounds: ['square', 'roofs', 'station'] },
  { id: 'peaks', name: { cs: 'Zimní hory', en: 'The Winter Mountains' }, rounds: ['snow', 'cable', 'aurora'] },
  { id: 'trackers', name: { cs: 'Na stopě lovců', en: 'On the Hunters’ Track' }, rounds: ['camp', 'lodge', 'eve'] },
];
export const ROUND_IDS: readonly RoundId[] = PARTS.flatMap((part) => part.rounds);

export const partOf = (id: RoundId): PartId => (PARTS.find((part) => part.rounds.includes(id)) as Part).id;
export const roundNumber = (id: RoundId): number => ROUND_IDS.indexOf(id) + 1;

/** Who waits for a letter at a stop. The view has a model for each of them. */
export type FolkId =
  | 'razitko' | 'jezek' | 'snek' | 'mysky' | 'bobr' | 'rosnicka' | 'vydra' | 'strakapoud' | 'vyr' | 'zrzka'
  | 'pekarka' | 'kvetinarka' | 'kapelnik' | 'cap' | 'kominice' | 'hvezdar' | 'vypravci'
  | 'zajic' | 'hajny' | 'kamzik' | 'svist' | 'bernardyn' | 'rys'
  | 'stracena' | 'kanka' | 'echo' | 'pytlik' | 'burt' | 'nimrod';

// ---------------------------------------------------------------------------------------------
// Things along the way
// ---------------------------------------------------------------------------------------------

/** A place: distance from the start of the stretch, to the right, height above the ground at the start of the stretch. */
export type Spot = readonly [at: number, x: number, y: number];

/** Swings around its place. `period` is the time there and back in seconds, `phase` 0 to 1. */
export interface Sway {
  s?: number;
  x?: number;
  y?: number;
  period: number;
  phase?: number;
}

/** `on` seconds of every `period`. */
export interface Cycle {
  period: number;
  on: number;
  phase?: number;
}

export type FoeKind = 'nimrod' | 'pytlik' | 'burt' | 'cat';

/**
 * Something to stand on: from `at` over `long`, around `x`, `wide` across, its upper side at `top` and `tall` thick.
 * Everything has a `look`, which the scenery turns into a picture.
 */
export interface BlockSpec {
  at: number;
  long: number;
  x: number;
  wide: number;
  top: number;
  tall?: number;
  look: string;
  /** One can jump and climb through it from below. */
  thin?: boolean;
  /** Its sides can be climbed: ivy, a trellis, rough boards. */
  rough?: boolean;
  /** How much the upper side rises for each unit along the way and to the right: roofs, ramps. */
  lean?: { s?: number; x?: number };
  /** Throws her up with this speed. */
  bounce?: number;
  /** Ice, 0 to 1. */
  slick?: number;
  /** Carries her along, in units per second. */
  belt?: { s?: number; x?: number };
  move?: Sway;
  /**
   * Turns like a wheel around a point below or above it: how far away, how long one turn takes. `flat`: it lies there like a turntable and
   * goes round to the right (1) or to the left (-1).
   */
  wheel?: { radius: number; period: number; phase?: number; flat?: 1 | -1 };
  /** Breaks so many seconds after she has stepped on it, and is back a little later. */
  weak?: number;
  /** Goes there in `time` seconds as soon as the signal has been given. `again`: whoever has fallen off finds it back at its place. */
  call?: { signal: string; s?: number; x?: number; y?: number; time: number; again?: boolean };
}

/**
 * The shape of something that hurts, and how it moves. `ball`: its radius. `box`: half its length along the way, half its
 * width and half its height. `bar`: turns around an upright axis; how long, how thick and how high above `y`. `y` is
 * the middle; left out, a thing lies on the ground.
 */
export interface DangerSpec {
  at: number;
  x: number;
  y?: number;
  look: string;
  shape: 'ball' | 'box' | 'bar';
  size: number | readonly [number, number, number];
  move?: Sway;
  /**
   * Runs from its place by (s, x), again and again, one every `every` seconds. It follows the ground and hops so high. `grow`: it begins
   * with this share of its size and gets bigger all the way, like a snowball. `y`: it rises or falls by so much on its way (a slanting belt).
   */
  run?: { s?: number; x?: number; y?: number; speed: number; every: number; phase?: number; hop?: number; grow?: number };
  /** Rounds per second of a bar. */
  turn?: number;
  /** Bursts out in a rhythm, after a warning. */
  cycle?: Cycle;
  /** Falls down from so high as soon as she is near, and stays there. */
  drop?: number;
}

/**
 * Heights are counted from the ground at the start of the stretch. With `low` they are counted from the ground right below the thing, which
 * is easier on a slope; for a line of nuts below every single nut.
 */
export type Thing = Some & { low?: boolean };

type Some =
  | ({ kind: 'block' } & BlockSpec)
  /** Round and upright, to be climbed. One can stand on top of it. */
  | { kind: 'trunk'; at: number; x: number; radius: number; top: number; bottom?: number; look: string }
  /** A rope, a wire or a washing line to run along, hanging down by `sag` in the middle. */
  | { kind: 'rope'; from: Spot; to: Spot; sag?: number; look: string }
  /**
   * Nuts along a soft line. They show the way, to the child as well as to the bot, in the order of the script. `side`: they lead away
   * from it, to something that lies hidden.
   */
  | { kind: 'nuts'; places: readonly Spot[]; gap?: number; side?: boolean }
  /** A lost letter. `stuck`: out of reach until a cone knocks it down. */
  | { kind: 'letter'; at: number; x: number; y: number; stuck?: boolean }
  /** One of the three rare stamps of a round. */
  | { kind: 'stamp'; at: number; x: number; y: number; stuck?: boolean }
  /** A little heap of cones. */
  | { kind: 'cones'; at: number; x: number; y: number }
  /** Hides her as long as she is inside. */
  | { kind: 'cover'; at: number; long: number; x: number; wide: number; y?: number; tall?: number; look: string }
  /** Air that rises with the speed `lift` and carries a glider. `signal`: it sleeps until this signal has been given. */
  | { kind: 'draft'; at: number; long: number; x: number; wide: number; y: number; tall: number; lift: number; look: string; cycle?: Cycle; signal?: string }
  | ({ kind: 'danger' } & DangerSpec)
  /** A trap of the hunters. Snaps when she comes too near; a cone sets it off from afar. */
  | { kind: 'trap'; at: number; x: number; y?: number; look: 'net' | 'box' }
  /**
   * A hunter, their dog, or a cat. `beat`: the places between which he walks to and fro; with one place he stands there and
   * looks from side to side. `sight`: how far he sees.
   */
  | { kind: 'foe'; who: FoeKind; beat: readonly (readonly [at: number, x: number])[]; y?: number; pace?: number; sight?: number }
  /** Gives a signal when a cone hits it (a bell, a lever, a cage), or when she touches it. `frees`: who sits in it. */
  | { kind: 'switch'; at: number; x: number; y: number; signal: string; look: string; touch?: boolean; frees?: string }
  /** Way into a secret hollow of this round. */
  | { kind: 'hollow'; at: number; x: number; y: number; secret: number };

// ---------------------------------------------------------------------------------------------
// The script
// ---------------------------------------------------------------------------------------------

/** No ground here. What lies below: water, a deep valley, thorns… `y`: height of the water; 2.5 below the edge if left out. */
export interface Gap {
  from: number;
  to: number;
  left?: number;
  right?: number;
  look: 'water' | 'deep' | 'thorns' | 'rails' | 'street';
  y?: number;
}

/** Somebody waits for a letter, `at` units after the start. No hunter comes here. The answers appear in front of her. */
export interface Stop {
  who: FolkId;
  tasks: readonly ChallengeSpec[];
  at?: number;
}

export type Tip = 'run' | 'jump' | 'glide' | 'climb' | 'throw' | 'hide' | 'express' | 'ride';

export interface Stretch extends Pick<PathSection, 'length' | 'turn' | 'width'> {
  /** Scenery of this part of the way. */
  zone: string;
  /** Heights of the ground, joined by soft lines. It begins at 0: there the stretch before has ended. */
  land?: readonly (readonly [at: number, y: number])[];
  /**
   * The way is not on the ground but on something built (a roof, a bridge, a crown): heights of the country below it, counted like those of
   * `land`. Only for the picture. `deck` says what she walks on there.
   */
  country?: readonly (readonly [at: number, y: number])[];
  deck?: string;
  gaps?: readonly Gap[];
  /** Ice on the ground, 0 to 1. */
  slick?: number;
  things?: readonly Thing[];
  stop?: Stop;
  /** Voice lines: at the start, together with the first question of the stop, and on the way. */
  say?: string | readonly string[];
  how?: string | readonly string[];
  /** `free`: only chatter. It is left out when somebody is speaking, so that what helps comes in time. */
  lines?: readonly { at: number; line: string; free?: boolean }[];
  /** How to do something, shown at the start. */
  tip?: Tip;
  /** Named moments for the scenery. */
  cues?: readonly { at: number; cue: string }[];
  /** Goes on as long as she is here, by the name of its loop: wheels of a train, a fire. `to`: only as far as this place. */
  hum?: string | { loop: string; to: number };
  /** Pushes a glider, and a runner a little. `gust` = share that comes and goes, in `period` seconds. */
  wind?: { s?: number; x?: number; gust?: number; period?: number };
  /** An owl hunts above this part: a shadow every so many seconds. */
  owl?: { every: number };
  /** Something comes from behind. `gap` = distance at the start; at `pace` 1 it is as fast as she runs. */
  chase?: { look: string; gap: number; pace: number };
  /** A race from the start of this stretch over so many of them. */
  race?: { stretches: number; pace: number };
  /** She sits on something that carries her forward by itself: she only steers and jumps. */
  ride?: { look: string; speed: number };
}

export interface Secret {
  /** Colours of the hollow. */
  theme: 'hollow' | 'burrow' | 'attic' | 'ice' | 'cellar';
  stretches: readonly Stretch[];
}

export interface RoundDef {
  id: RoundId | 'daily';
  part: PartId;
  /** The round whose scenery is used, when it is not its own. */
  scenery?: RoundId;
  name: Text;
  /** One line under the name. */
  motto: Text;
  music: string;
  ambience: string;
  stretches: readonly Stretch[];
  secrets?: readonly Secret[];
  /** Skills practised here, for the card of the round. */
  skills: readonly SkillId[];
  /** Points of a careful runner who answers everything right but takes her time. Medals are shares of it. */
  par: number;
  /** Seconds on the move (without tasks) for the badge of the quick ones. */
  swift: number;
}

// ---------------------------------------------------------------------------------------------
// While a round is running
// ---------------------------------------------------------------------------------------------

export interface WalkInput {
  /** -1 to 1: to the right, and forward (or up a trunk). */
  x: number;
  y: number;
  /** Jump was pressed in this step, and whether it is held down. */
  jump: boolean;
  hold: boolean;
  throw: boolean;
  express: boolean;
}

export const STAND_STILL: WalkInput = { x: 0, y: 0, jump: false, hold: false, throw: false, express: false };

/** What a cone has hit. */
export type Hit = 'foe' | 'letter' | 'stamp' | 'switch' | 'trap' | 'nothing';

export type RoundEvent =
  | { type: 'section'; index: number; zone: string }
  | { type: 'say'; line: string; free?: boolean }
  | { type: 'tip'; tip: Tip }
  | { type: 'cue'; cue: string }
  // On the move
  /** `look`: what has thrown her up. */
  | { type: 'jump'; bounce: boolean; look?: string }
  | { type: 'land'; speed: number; far: number }
  | { type: 'glide'; on: boolean }
  | { type: 'climb'; on: boolean }
  /** Fell into water or into the depth, and is back where she stood last. */
  | { type: 'fall'; look: string }
  | { type: 'back' }
  /** She does not get on: the jay shows her the next place of the trail, or carries her there. */
  | { type: 'way' | 'carry'; s: number; x: number; y: number }
  // Taken
  | { type: 'nut'; id: number; run: number }
  | { type: 'letter'; id: number; count: number }
  | { type: 'stamp'; id: number; count: number }
  | { type: 'cones'; id: number }
  | { type: 'combo'; level: number }
  | { type: 'comboLost' }
  | { type: 'charged' }
  | { type: 'express'; on: boolean }
  // Cones
  | { type: 'throw'; id: number }
  | { type: 'hit'; id: number; what: Hit }
  | { type: 'signal'; signal: string; id: number; frees: string | null }
  // Hunters
  | { type: 'notice' | 'seen' | 'lost' | 'dizzy' | 'fetch' | 'unseen'; id: number; who: FoeKind }
  | { type: 'net'; id: number }
  | { type: 'caught'; by: string }
  | { type: 'free' }
  | { type: 'hide'; on: boolean }
  | { type: 'owl'; phase: 'shadow' | 'swoop' | 'missed' | 'caught' }
  | { type: 'snap'; id: number; caught: boolean }
  // Other dangers
  | { type: 'bump'; id: number; look: string }
  | { type: 'shield'; left: number; lost: boolean }
  | { type: 'warn' | 'burst' | 'crack'; id: number }
  | { type: 'drop'; id: number; landed: boolean }
  | { type: 'near'; id: number }
  | { type: 'chase'; look: string; phase: 'start' | 'caught' | 'end'; clean: boolean }
  | { type: 'race'; phase: 'start' | 'won' | 'lost' }
  | { type: 'ride'; on: boolean; look: string }
  | { type: 'door'; secret: number; phase: 'enter' | 'leave' }
  // Stops
  | { type: 'stop'; who: FolkId; phase: 'arrive' | 'leave'; index: number }
  | { type: 'challenge'; phase: 'start' | 'row' | 'end' }
  | { type: 'target'; index: number }
  | { type: 'strike'; index: number }
  | { type: 'answer'; correct: boolean; index: number; last: boolean; points: number; streak: number }
  | { type: 'hint'; index: number }
  | { type: 'solution' }
  | { type: 'learn'; event: LearnEvent }
  | { type: 'finish' };

export interface RoundResult {
  points: number;
  par: number;
  medal: 1 | 2 | 3 | 4;
  nuts: number;
  letters: number;
  lettersAll: number;
  stamps: number;
  /** Which of the three rare stamps she has found, 0 to 2 in the order of the script. */
  found: number[];
  answers: number;
  firstTry: number;
  bestCombo: number;
  /** Blows, nets and falls. */
  bumps: number;
  caught: number;
  falls: number;
  /** How often a hunter has seen her. */
  seen: number;
  seconds: number;
  /** Seconds without the tasks. */
  air: number;
  secrets: number[];
  /** Units glided in all, and at once. */
  glided: number;
  farthest: number;
  /** Units climbed. */
  climbed: number;
  /** Hunters hit by a cone, passed without being seen, traps set off from afar, animals freed. */
  dizzy: number;
  unseen: number;
  sprung: number;
  freed: number;
  near: number;
  races: number;
  escapes: number;
  /** The letter without an envelope that was read on the way. */
  page?: string;
}
