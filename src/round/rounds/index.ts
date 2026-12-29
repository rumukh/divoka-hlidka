import type { RoundDef, RoundId } from '../types';
import { AURORA } from './aurora';
import { BROOK } from './brook';
import { CABLE } from './cable';
import { CAMP } from './camp';
import { CROWNS } from './crowns';
import { EVE } from './eve';
import { LODGE } from './lodge';
import { OAK } from './oak';
import { ROOFS } from './roofs';
import { SNOW } from './snow';
import { SQUARE } from './square';
import { STATION } from './station';

/** All rounds that are finished. */
export const ROUNDS: Partial<Record<RoundId, RoundDef>> = {
  oak: OAK,
  brook: BROOK,
  crowns: CROWNS,
  square: SQUARE,
  roofs: ROOFS,
  station: STATION,
  snow: SNOW,
  cable: CABLE,
  aurora: AURORA,
  camp: CAMP,
  lodge: LODGE,
  eve: EVE,
};
