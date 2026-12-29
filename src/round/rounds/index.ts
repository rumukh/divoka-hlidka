import type { RoundDef, RoundId } from '../types';
import { OAK } from './oak';

/** All rounds that are finished. */
export const ROUNDS: Partial<Record<RoundId, RoundDef>> = {
  oak: OAK,
};
