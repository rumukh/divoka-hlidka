import type { LevelDef, LevelId } from '../types';
import { CASTLE } from './castle';
import { CAVE } from './cave';
import { CLOCK } from './clock';
import { DEEP } from './deep';
import { FLEET } from './fleet';
import { GROVE } from './grove';
import { ISLES } from './isles';
import { MARKET } from './market';
import { MILL } from './mill';
import { MINE } from './mine';
import { POND } from './pond';
import { RAPIDS } from './rapids';
import { REEDS } from './reeds';
import { STORM } from './storm';
import { THUNDER } from './thunder';
import { TOWN } from './town';

export const LEVELS: Record<LevelId, LevelDef> = {
  cave: CAVE,
  grove: GROVE,
  rapids: RAPIDS,
  mine: MINE,
  pond: POND,
  reeds: REEDS,
  mill: MILL,
  deep: DEEP,
  town: TOWN,
  market: MARKET,
  clock: CLOCK,
  castle: CASTLE,
  isles: ISLES,
  thunder: THUNDER,
  fleet: FLEET,
  storm: STORM,
};
