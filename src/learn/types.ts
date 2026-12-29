/**
 * The learning contract: what the game asks for and what a task looks like.
 *
 * Everything in `src/learn` is pure and deterministic (no DOM, no three.js, no clock, no
 * Math.random): the caller passes a seeded generator and the current day.
 */

export type Lang = 'cs' | 'en';

/** Every text the child can see exists in both languages. Czech is the original. */
export interface Text {
  cs: string;
  en: string;
}

/** Maths and Czech count for themselves: who is quick at sums must not be rushed through spelling. */
export const SUBJECTS = ['maths', 'czech'] as const;
export type SubjectId = (typeof SUBJECTS)[number];

export const STRANDS = [
  'calc',
  'number',
  'written',
  'unknown',
  'compare',
  'parts',
  'story',
  'pattern',
  'units',
  'geometry',
  'data',
  'spell',
  'words',
  'grammar',
  'read',
] as const;
export type StrandId = (typeof STRANDS)[number];

export const SKILLS = [
  'calc.addsub',
  'calc.muldiv',
  'calc.order',
  'number.place',
  'number.compare',
  'number.round',
  'written.add',
  'written.times',
  'written.divide',
  'unknown.box',
  'unknown.think',
  'compare.more',
  'compare.times',
  'compare.which',
  'parts.picture',
  'parts.of',
  'story.steps',
  'story.share',
  'story.price',
  'pattern.sequence',
  'pattern.figure',
  'units.time',
  'units.length',
  'units.mass',
  'units.plan',
  'geometry.shapes',
  'geometry.symmetry',
  'geometry.grid',
  'geometry.cubes',
  'geometry.line',
  'geometry.perimeter',
  'geometry.lines',
  'data.chart',
  'spell.first',
  'spell.second',
  'spell.letters',
  'spell.capitals',
  'words.family',
  'words.meaning',
  'grammar.kinds',
  'grammar.noun',
  'grammar.verb',
  'grammar.sentence',
  'read.facts',
  'read.whole',
] as const;
export type SkillId = (typeof SKILLS)[number];

export type Tier = 1 | 2 | 3;

/** How a task is played (docs/design.md, "Challenges"). */
export type Mechanic = 'pick' | 'gates' | 'tunnel' | 'chain' | 'hunt' | 'lock';

// ---------------------------------------------------------------------------------------------
// Figures: structured pictures. `src/ui/figure.ts` draws them as SVG, for the task card and for
// lanterns and gates in the 3D scene.
// ---------------------------------------------------------------------------------------------

/** A tape diagram (úsečkové schéma): one row per quantity, segments drawn to scale of `size`. */
export interface BarsFigure {
  kind: 'bars';
  rows: {
    label?: Text;
    /** `size` is the relative width; `label` is written inside ("6", "?"). */
    segments: { size: number; label?: string; tone?: 'a' | 'b' | 'muted' | 'ask' }[];
    /** Written behind a bracket over the entire row. */
    total?: string;
  }[];
}

/** Groups of little creatures or lights to count. */
export interface DotsFigure {
  kind: 'dots';
  icon: 'mosquito' | 'firefly' | 'star' | 'frog' | 'fish' | 'lantern' | 'coin' | 'letter' | 'nut';
  /** Number of items in each group; groups are drawn separately, in rows of at most five. */
  groups: number[];
  /** How many items (counted from the end, over all groups) are crossed out. */
  crossed?: number;
  /** Draws a frame around each group. */
  boxed?: boolean;
}

export interface NumberLineFigure {
  kind: 'numberline';
  from: number;
  to: number;
  /** Distance of two neighbouring ticks. */
  step: number;
  /** Values printed under their ticks. */
  labels: number[];
  /** Tick marked by an arrow with a question mark (or with `markLabel`). */
  mark?: number;
  markLabel?: string;
  /** A number anywhere on the line, also between two ticks: an arrow with its value. */
  spot?: number;
  /** Drawn in less width, so that its few numbers are larger. */
  narrow?: boolean;
  /** Curved arrows above the line, e.g. "+ 7". */
  jumps?: { from: number; to: number; label?: string }[];
}

export interface ClockFigure {
  kind: 'clock';
  /** 0 to 23; drawn on a 12-hour dial. */
  hour: number;
  minute: number;
  /** A second dial to the right, with an arrow between them (elapsed time). */
  to?: { hour: number; minute: number };
}

/** A square grid with filled cells. Coordinates start in the top left corner. */
export interface GridFigure {
  kind: 'grid';
  width: number;
  height: number;
  /** Filled squares as [x, y]. */
  cells: [number, number][];
  /** Half squares: `corner` is the corner that is filled. */
  halves?: { x: number; y: number; corner: 'tl' | 'tr' | 'bl' | 'br' }[];
  /** Draws the outline of the filled area with unit ticks (perimeter tasks). */
  outline?: boolean;
  /** Draws a dashed vertical axis after this many columns (symmetry tasks). */
  axis?: number;
  /** A second set of cells in another tone. */
  second?: [number, number][];
}

export type ShapeName =
  | 'circle'
  | 'triangle'
  | 'rightTriangle'
  | 'square'
  | 'rectangle'
  | 'rhombus'
  | 'trapezoid'
  | 'pentagon'
  | 'hexagon'
  | 'octagon'
  | 'star'
  | 'heart'
  | 'arrow'
  | 'halfMoon'
  | 'crossShape'
  | 'lShape'
  | 'butterfly'
  | 'lopsided';

export interface ShapeFigure {
  kind: 'shape';
  shape: ShapeName;
  /** Rotation in degrees, clockwise. */
  rotate?: number;
  /** Draws a dashed line of symmetry through the middle (rotated with the shape). */
  axis?: boolean;
  /** Texts next to the sides, clockwise from the top. */
  sides?: string[];
}

/** A cube building: heights[row][column], row 0 is at the back. */
export interface CubesFigure {
  kind: 'cubes';
  heights: number[][];
}

/** A circle or a bar cut into equal parts, some of them filled. */
export interface FractionFigure {
  kind: 'fraction';
  form: 'circle' | 'bar' | 'grid';
  parts: number;
  filled: number;
  /** Parts are NOT equal (a distractor picture). */
  uneven?: boolean;
}

export interface ChartFigure {
  kind: 'chart';
  /** Label of the value axis. */
  unit: Text;
  /** Value step between two grid lines. */
  step: number;
  bars: { label: Text; value: number }[];
}

export interface TableFigure {
  kind: 'table';
  head: Text[];
  rows: (Text | string)[][];
  /** Narrow columns, for the page of a calendar. */
  dense?: boolean;
}

/** The first members of a growing pattern; each member is a set of dots at grid positions. */
export interface PatternFigure {
  kind: 'pattern';
  icon: 'star' | 'firefly' | 'square';
  members: [number, number][][];
  /** Draws a box with a question mark behind the last member. */
  ask?: boolean;
}

/** An expression with the part to compute first highlighted. */
export interface ExprFigure {
  kind: 'expr';
  /** Lines of a computation, written one under another. `mark` is [start, end) in `text`. */
  lines: { text: string; mark?: [number, number] }[];
}

/**
 * Czech words or sentences on a sheet of paper. `_` is an ink blot where a letter is missing, `*word*`
 * is a marked word or the marked part of one.
 */
export interface PaperFigure {
  kind: 'paper';
  lines: string[];
}

/** Digits in a table of places, the ones at the right. */
export interface PlacesFigure {
  kind: 'places';
  /** One number in each row. `□` is a digit that is asked for, a space an empty place. */
  rows: string[];
  /** The place that matters, counted from the right: 0 for the ones. */
  mark?: number;
}

/** Cards with a digit on each, in the order in which they lie there. */
export interface CardsFigure {
  kind: 'cards';
  cards: string[];
}

/** A number laid out: a hundred is a square, a ten a strip and a one a little square. */
export interface BlocksFigure {
  kind: 'blocks';
  hundreds: number;
  tens: number;
  ones: number;
}

/** A calculation on paper, the digits neatly under each other. */
export interface ColumnFigure {
  kind: 'column';
  sign: '+' | '−' | '·';
  /** The numbers above the line. `□` is a missing digit. */
  rows: string[];
  /** Below the line, ending with the ones. A space is a digit that is not written yet. */
  result?: string;
  /** Small digits that are carried, ending with the ones: "11 " has a 1 above the tens and one above the hundreds. */
  carry?: string;
  /** The column to work on, counted from the right: 0 for the ones. */
  mark?: number;
}

/** A division as Czech schools write it: what is left stands below, with the next digit brought down. */
export interface DivisionFigure {
  kind: 'division';
  dividend: number;
  divisor: number;
  /** What is known of the quotient. */
  quotient?: string;
  /** Lines below the dividend. `end` is the digit of the dividend, counted from 0, under which a line ends. */
  steps?: { text: string; end: number }[];
  /** So many digits of the dividend are looked at first. */
  mark?: number;
}

/** A shape with straight sides, drawn to scale, with lengths beside them. */
export interface PolygonFigure {
  kind: 'polygon';
  /** Corners one after another, clockwise, in units of length; y grows downwards. */
  corners: [number, number][];
  /** `sides[i]` stands beside the side from corner `i` to the next one: "7 cm", "?", or nothing. */
  sides: string[];
  /** Corners with a right angle that is marked. */
  right?: number[];
  /** Sides in another colour. */
  mark?: number[];
}

/** A place on a sheet of 100 by 100; y grows downwards. */
export type Spot = [x: number, y: number];

/** Points, straight lines and circles as drawn with a ruler and compasses. */
export interface LinesFigure {
  kind: 'lines';
  /** A segment ends in both points, a ray begins in `a` and goes on behind `b`, a line goes on at both ends. */
  lines: { type: 'segment' | 'ray' | 'line'; a: Spot; b: Spot; name?: string; tone?: 'a' | 'b' }[];
  /** A point on a line is a short mark across it, any other one a little cross. */
  points?: { at: Spot; name: string }[];
  circles?: { center: Spot; radius: number }[];
  /** Right angles that are marked: the corner, and the direction in degrees from which the arc turns clockwise. */
  right?: { at: Spot; from: number }[];
}

export type Figure =
  | BarsFigure
  | DotsFigure
  | NumberLineFigure
  | ClockFigure
  | GridFigure
  | ShapeFigure
  | CubesFigure
  | FractionFigure
  | ChartFigure
  | TableFigure
  | PatternFigure
  | ExprFigure
  | PaperFigure
  | PlacesFigure
  | CardsFigure
  | BlocksFigure
  | ColumnFigure
  | DivisionFigure
  | PolygonFigure
  | LinesFigure;

// ---------------------------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------------------------

export interface Explanation {
  text: Text;
  figure?: Figure;
  /** Sentences of the page that this is about, counted from 0. */
  look?: number[];
}

interface TaskBase {
  skill: SkillId;
  tier: Tier;
  /** Names the underlying fact, so that the same task does not come back too soon. */
  key: string;
  /**
   * What to do or find, at most about 90 characters. `□` marks a missing number, `_` a missing letter.
   * Multiplication is `·`, division is `:`, minus is `−` (U+2212).
   */
  prompt: Text;
  /** Read aloud instead of the prompt, where the prompt has a gap: "Co chybí ve slově kobyla?" */
  spoken?: Text;
  /** The word that this task is about. The learner brings it back when it went wrong. */
  item?: string;
  /** The page that has to be read first, and which of its questions this is. */
  page?: { id: string; ask: number };
  /** The situation, for word problems: at most about 170 characters, short sentences. */
  story?: Text;
  figure?: Figure;
  /** One or two hints for this exact task, the first one gentle. */
  hints: Explanation[];
  /** The worked solution. */
  solution: Explanation;
}

export interface Option {
  /**
   * Written on the lantern: at most 7 characters, or a word of at most 9. A gate has room for a long name.
   * May be empty when `figure` is given.
   */
  label: string;
  figure?: Figure;
  /** A long answer. It stands on the card, and only its letter (`label`) on the lantern. */
  text?: Text;
  /** The word on this lantern, whole, when the learner should bring it back after a mistake. */
  item?: string;
  /** For wrong options: what the child probably did, phrased kindly. */
  why?: Text;
}

/** `pick`: lanterns with labels. `gates`: big gates, usually with figures. */
export interface PickTask extends TaskBase {
  mechanic: 'pick' | 'gates';
  options: Option[];
  correct: number;
}

/** The prompt is a statement; the child decides whether it is true. */
export interface TunnelTask extends TaskBase {
  mechanic: 'tunnel';
  truth: boolean;
}

/** Rows of three numbers. `given` is already filled in. */
export interface ChainTask extends TaskBase {
  mechanic: 'chain';
  given: number[];
  rows: { options: number[]; correct: number }[];
}

/** Catch every item that fits the prompt. 8 or 9 items, 3 to 5 of them good. */
export interface HuntTask extends TaskBase {
  mechanic: 'hunt';
  items: { label: string; good: boolean; item?: string }[];
}

/** Type the number. */
export interface LockTask extends TaskBase {
  mechanic: 'lock';
  answer: number;
  /** Written behind the input: "Kč", "cm". */
  unit?: string;
}

export type Task = PickTask | TunnelTask | ChainTask | HuntTask | LockTask;

/** A three-step introduction shown before the first task of a new kind. */
export interface Lesson {
  skill: SkillId;
  tier: Tier;
  title: Text;
  /** Two or three steps, each one or two short sentences, spoken by Babička Echo. */
  steps: Explanation[];
}

export interface SkillInfo {
  id: SkillId;
  strand: StrandId;
  /** Short name for the star map. */
  name: Text;
  /** One sentence for parents: what the child can do when the tier is mastered. */
  goals: Record<Tier, Text>;
  /** Class in which Czech schools usually teach each tier. */
  grade: Record<Tier, 2 | 3 | 4 | 5>;
  /** Which kind of exam task it prepares for. */
  exam: Text;
  /** Mechanics the generator supports, for each tier. */
  mechanics: Record<Tier, Mechanic[]>;
  /**
   * For skills made of single facts: how many different words have to be right before a tier is done. One
   * who knows how "kobyla" is spelled need not know "netopýr"; with the rules of maths it is different.
   */
  words?: number;
  /** Taught from world 2 on. World 1 never asks for it, not even when the parents have switched off everything else. */
  world?: 2;
}

/** The worlds in the order in which they teach. */
export type WorldNumber = 1 | 2;

/** Seeded random source; see `src/core/rng.ts`. */
export interface Rng {
  /** Uniform in [0, 1). */
  next(): number;
  /** Integer from min to max, both included. */
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
}

/** What the learner would like to have asked. A generator keeps to it where it can. */
export interface Wish {
  /** Words that went wrong some days ago, the most urgent one first. */
  items?: readonly string[];
  /** The page to ask about, and the questions that have been asked already. */
  page?: string;
  asked?: readonly number[];
  /** Where the story takes place, when it is not world 1: at the post office of world 2. */
  world?: WorldNumber;
}

export type Generator = (tier: Tier, mechanic: Mechanic, rng: Rng, wish?: Wish) => Task;

// ---------------------------------------------------------------------------------------------
// The learner
// ---------------------------------------------------------------------------------------------

export interface SkillState {
  /** Tier the child currently practises. */
  tier: Tier;
  /** Stars lit in the star map: 0 to 3 for each tier. */
  stars: Record<Tier, number>;
  /** Recent first-try results at the current tier, newest last (at most 8). */
  recent: boolean[];
  /** Consecutive failures without help. */
  misses: number;
  attempts: number;
  firstTry: number;
  /** Mean thinking time of correct first tries, ms. */
  pace: number;
  /** Day number of the last practice, and of the next planned review. */
  last: number;
  due: number;
  /** Index into the review intervals. */
  box: number;
  /** Tiers whose lesson has been shown. */
  taught: Tier[];
  /** For skills made of single facts: words that were right at the first try at the current tier. */
  right?: string[];
}

/** A word that went wrong and will come back. */
export interface ItemState {
  /** How often it has been right since then. */
  box: number;
  /** Day on which it comes back. */
  due: number;
}

export interface PageState {
  /** Day on which it was read last. */
  day: number;
  /** Questions that have been asked. */
  asked: number[];
}

/** Whatever is not there was not needed yet: saves from before the Czech tasks have no words and no pages. */
export interface LearnState {
  version: 1;
  skills: Partial<Record<SkillId, SkillState>>;
  /** Keys of the last tasks, newest last (at most 40 for each subject). */
  history: string[];
  /** By "skill|word". */
  items?: Record<string, ItemState>;
  pages?: Record<string, PageState>;
}

export interface LearnSettings {
  /** Skills the parents switched off ("not taught at school yet"). */
  disabled: SkillId[];
  /** Highest tier the game may offer. */
  maxTier: Tier;
}

export interface TaskRequest {
  /**
   * Candidates; the engine picks among them. When none of them is enabled it takes others, but only from
   * the same subject.
   */
  skills: readonly SkillId[];
  mechanic: Mechanic;
  /** Other ways to ask, if the parents left no skill that can be played with `mechanic`. */
  or?: readonly Mechanic[];
  /** Where it is asked. World 1 if left out: it keeps to its own skills and pages. */
  world?: WorldNumber;
  /** The page that lies open. Its other questions come before a new page. */
  page?: string;
  /** Prefer a due review from the candidates when there is one. */
  review?: boolean;
  /** Tiers above this are not offered in this place of the level. */
  maxTier?: Tier;
}

export interface TaskResult {
  task: Task;
  /** Correct on the first try and without a hint. */
  firstTry: boolean;
  hintUsed: boolean;
  /** Number of wrong tries. */
  wrong: number;
  /** Words that went wrong: caught by mistake, or left over when the game showed the solution. */
  missed?: readonly string[];
  /** Thinking time. */
  ms: number;
}

export type LearnEvent =
  | { type: 'star'; skill: SkillId; tier: Tier; stars: number }
  | { type: 'tierUp'; skill: SkillId; tier: Tier }
  | { type: 'tierDown'; skill: SkillId; tier: Tier };
