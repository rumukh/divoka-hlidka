import type { ColleagueId } from './squirrel';

/** What tells the postwoman and her colleagues apart besides their parts in squirrel.glb. */
export interface Build {
  /** Size of the whole animal. */
  size: number;
  /** Length of the hair, and how close it lies (0 to 1). */
  hair: number;
  sleek: number;
  /** 1 = the tail is drawn like a feather, with barbs on both sides of a dark rib. */
  feather: number;
  /**
   * Tail: how much higher it is carried and how much more every piece bends up, in degrees; how far it swings to her side
   * while she stands, and how far already from its root (radians).
   */
  tail: { up: number; bend: number; side: number; out: number };
  /** How much the ears swing, how far apart they stand (degrees from upright), and how far the lids hang down at rest. */
  ears: number;
  apart: number;
  lids: number;
  /** Where hats and things for the neck sit, compared with the first of them: up, forward, size. */
  hat: readonly [up: number, forward: number, size: number];
  neck: readonly [up: number, forward: number, size: number];
  /** Has no skin to glide on, but an umbrella. */
  umbrella: boolean;
}

const vlocka: Build = { size: 1, hair: 1, sleek: 0.35, feather: 1, tail: { up: 0, bend: 0, side: 1, out: 0 }, ears: 1, apart: 32, lids: 0, hat: [0, 0, 1], neck: [0, 0, 1], umbrella: false };

export const BUILDS: Record<ColleagueId, Build> = {
  vlocka,
  assapan: { ...vlocka, size: 0.86, feather: 0, tail: { up: -6, bend: 4, side: 1.4, out: 0.55 }, ears: 1.1, apart: 26 },
  vakoveverka: { ...vlocka, size: 0.92, hair: 0.9, sleek: 0.4, feather: 0, tail: { up: -14, bend: 4, side: 1.5, out: 0.5 }, ears: 1.25, apart: 48 },
  poletucha: { ...vlocka, size: 1.3, hair: 1.05, feather: 0, tail: { up: 8, bend: 8, side: 1.2, out: 0.8 }, ears: 0.7, apart: 34, lids: 0.06 },
  zrzka: { ...vlocka, size: 1.04, hair: 1.1, sleek: 0.3, feather: 0, tail: { up: 20, bend: 10, side: 0.9, out: 0.85 }, ears: 1.2, apart: 15, lids: 0.1, umbrella: true },
};
