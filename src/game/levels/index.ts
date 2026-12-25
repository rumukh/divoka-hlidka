import type { LevelDef, LevelId } from '../types';
import { CAVE } from './cave';
import { POND } from './pond';
import { STORM } from './storm';
import { TOWN } from './town';

export const LEVELS: Partial<Record<LevelId, LevelDef>> = { cave: CAVE, pond: POND, town: TOWN, storm: STORM };
