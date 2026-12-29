/**
 * What the postwoman can do: every number that differs between her and her colleagues or grows with the poštovní kurz.
 * 1 always means "as usual".
 */
export interface PostPerks {
  /** Running speed, height of a jump, speed and sinking of a glide, speed on a trunk. */
  run: number;
  jump: number;
  glide: number;
  sink: number;
  climb: number;
  /** From how far away nuts fly to her. */
  magnet: number;
  /** Blows and nets that do no harm, each until the next solved task. */
  shields: number;
  /** Cones she can carry. */
  cones: number;
  /** How fast the express charges and how long it lasts. */
  charge: number;
  express: number;
  /** How long a combo waits for the next good thing. */
  combo: number;
  /** How long hunters need to be sure that they have seen her. */
  quiet: number;
  /** How quickly she gets out of a net. */
  escape: number;
}

export const POSTWOMAN: PostPerks = { run: 1, jump: 1, glide: 1, sink: 1, climb: 1, magnet: 1, shields: 0, cones: 3, charge: 1, express: 1, combo: 1, quiet: 1, escape: 1 };

/** These are numbers of things and add up; everything else multiplies. */
const COUNTED: ReadonlySet<keyof PostPerks> = new Set(['shields', 'cones']);

export function combinePerks(...parts: readonly Partial<PostPerks>[]): PostPerks {
  const out = { ...POSTWOMAN };
  for (const part of parts) for (const [key, value] of Object.entries(part) as [keyof PostPerks, number][]) out[key] = COUNTED.has(key) ? out[key] + value : out[key] * value;
  return out;
}
