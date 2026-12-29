import { patiently } from '../../../core/patience';
import type { ModelGroup } from '../../assets';
import type { RoundDef, RoundId } from '../../../round/types';
import { folkGroup } from '../folk';
import { hollowNeeds } from '../inside';
import type { RoundContext, RoundScenery } from '../scenery';

/** The sceneries of world 2, each loaded only when its round is walked. */

export type RoundSceneryMaker = (context: RoundContext) => RoundScenery;

const MAKERS: Partial<Record<RoundId, () => Promise<RoundSceneryMaker>>> = {
  oak: async () => {
    const { OakScenery } = await import('./oak');
    return (c) => new OakScenery(c);
  },
  square: async () => {
    const { SquareScenery } = await import('./square');
    return (c) => new SquareScenery(c);
  },
  roofs: async () => {
    const { RoofScenery } = await import('./roofs');
    return (c) => new RoofScenery(c);
  },
  brook: async () => {
    const { BrookScenery } = await import('./brook');
    return (c) => new BrookScenery(c);
  },
  crowns: async () => {
    const { CrownsScenery } = await import('./crowns');
    return (c) => new CrownsScenery(c);
  },
  snow: async () => {
    const { SnowScenery } = await import('./snow');
    return (c) => new SnowScenery(c);
  },
  cable: async () => {
    const { CableScenery } = await import('./cable');
    return (c) => new CableScenery(c);
  },
  station: async () => {
    const { StationScenery } = await import('./station');
    return (c) => new StationScenery(c);
  },
  aurora: async () => {
    const { AuroraScenery } = await import('./aurora');
    return (c) => new AuroraScenery(c);
  },
  camp: async () => {
    const { CampScenery } = await import('./camp');
    return (c) => new CampScenery(c);
  },
  lodge: async () => {
    const { LodgeScenery } = await import('./lodge');
    return (c) => new LodgeScenery(c);
  },
  eve: async () => {
    const { EveScenery } = await import('./eve');
    return (c) => new EveScenery(c);
  },
};

export interface Needs {
  models: readonly ModelGroup[];
  /** Surfaces that are not loaded with the rest. */
  tiles: readonly string[];
}

/** What a scenery needs besides the plants and those who appear in the script. */
const NEEDS: Partial<Record<RoundId, Needs>> = {
  oak: { models: ['pond', 'town', 'cave'], tiles: ['litter'] },
  square: { models: ['town', 'isles'], tiles: ['paving'] },
  roofs: { models: ['town', 'isles'], tiles: ['paving'] },
  brook: { models: ['pond'], tiles: ['litter'] },
  crowns: { models: [], tiles: ['litter'] },
  snow: { models: ['pond', 'town', 'cave'], tiles: ['snow', 'litter'] },
  cable: { models: ['pond', 'town', 'cave', 'hunters'], tiles: ['snow', 'litter'] },
  station: { models: ['town', 'hazards'], tiles: ['gravel', 'paving', 'brick', 'litter'] },
  aurora: { models: ['pond', 'town', 'cave'], tiles: ['snow', 'litter'] },
  camp: { models: ['pond', 'town', 'cave', 'hunters'], tiles: ['snow', 'litter'] },
  lodge: { models: ['town', 'hunters'], tiles: ['parquet', 'paving', 'snow', 'litter'] },
  eve: { models: ['town', 'isles', 'hunters', 'mail'], tiles: ['snow', 'paving', 'litter'] },
};

const sceneOf = (def: RoundDef): RoundId => def.scenery ?? (def.id as RoundId);

/** Everything that has to be loaded before a round can be shown. */
export function needsOf(def: RoundDef): Needs {
  const own = NEEDS[sceneOf(def)] ?? { models: [], tiles: ['litter'] };
  const models = new Set<ModelGroup>(['squirrel', 'mail', 'trees', 'folkwoods', ...own.models]);
  const tiles = new Set(own.tiles);
  for (const { theme } of def.secrets ?? []) {
    const needs = hollowNeeds(theme);
    for (const group of needs.models) models.add(group);
    for (const name of needs.tiles) tiles.add(name);
  }
  for (const { things = [], stop, owl, chase } of [...def.stretches, ...(def.secrets ?? []).flatMap((secret) => secret.stretches)]) {
    if (owl || chase) models.add('beasts');
    for (const thing of things) if (thing.kind === 'foe') models.add(thing.who === 'cat' ? 'beasts' : 'hunters');
    const group = stop && folkGroup(stop.who);
    if (group) models.add(group);
  }
  return { models: [...models], tiles: [...tiles] };
}

export const roundSceneryFor = (def: RoundDef): Promise<RoundSceneryMaker> => patiently((MAKERS[sceneOf(def)] ?? MAKERS.oak) as () => Promise<RoundSceneryMaker>);
