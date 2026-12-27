import type { HeroId } from '../game/types';
import type { WingShape } from './wing';

/** What tells the bats of the patrol apart besides their parts in hero.glb: size, wings, coat and manners. */
export interface Build {
  /** Size of the whole bat. */
  size: number;
  /** Outline of the wings, their length and depth, and how far apart the shoulders are. */
  wing: WingShape;
  span: number;
  depth: number;
  shoulder: number;
  /** Length of the hair and strength of its shine. */
  hair: number;
  shine: number;
  /** How close the hair lies: 1 = smooth, nothing of the dark undercoat shows between the tips. */
  sleek: number;
  /** Beats of the wings: small bats are quicker. */
  beat: number;
  /** How far the lids hang down at rest, and the size of the pupils. */
  lids: number;
  pupil: number;
  /** How much the ears swing. */
  ears: number;
  /** Lays the wings around himself while he hovers. */
  cloak: number;
  /** Shines by herself. */
  halo: number;
  /** Where hats sit, compared with the head of the first bat: up, forward, size. */
  hat: readonly [up: number, forward: number, size: number];
  /** The same for things around the neck. */
  neck: readonly [up: number, forward: number, size: number];
}

const usak: Build = {
  size: 1, wing: 'long', span: 1, depth: 1, shoulder: 0.2, hair: 1, shine: 1, sleek: 0, beat: 1, lids: 0, pupil: 0, ears: 1, cloak: 0, halo: 0, hat: [0, 0, 1], neck: [0, 0, 1],
};

export const BUILDS: Record<HeroId, Build> = {
  usak,
  vlnka: { ...usak, size: 0.94, wing: 'broad', span: 0.98, depth: 0.96, pupil: 0.04, ears: 0.5, beat: 1.06, shine: 1.4 },
  vrapek: { ...usak, size: 0.8, wing: 'broad', span: 0.94, depth: 1.04, ears: 0.7, beat: 1.3, cloak: 1, pupil: 0.03 },
  rezek: { ...usak, size: 1.02, wing: 'narrow', span: 1.06, depth: 0.92, shoulder: 0.22, hair: 0.78, shine: 4.5, sleek: 0.75, beat: 1.12, lids: 0.3, pupil: -0.1, ears: 0.35, hat: [-0.045, 0, 1] },
  siska: { ...usak, size: 0.86, span: 0.94, depth: 0.9, shoulder: 0.23, hair: 1.12, beat: 1.25, ears: 0.45, pupil: 0.02, hat: [0.01, 0, 1.12], neck: [-0.03, 0.08, 1.14] },
  fousek: { ...usak, size: 1.14, wing: 'broad', span: 1.08, depth: 1.02, shoulder: 0.27, beat: 0.84, ears: 0.8, lids: 0.12, neck: [-0.02, 0.05, 1.1] },
  tlapka: { ...usak, size: 0.84, span: 0.94, depth: 0.86, beat: 1.4, ears: 0.6, pupil: 0.08 },
  luna: { ...usak, size: 1.02, span: 1.08, depth: 1.04, hair: 1.06, shine: 2.2, beat: 0.92, halo: 1, neck: [-0.03, 0.09, 1.12] },
};
