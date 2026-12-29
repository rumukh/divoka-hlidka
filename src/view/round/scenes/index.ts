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
};

export interface Needs {
  models: readonly ModelGroup[];
  /** Surfaces that are not loaded with the rest. */
  tiles: readonly string[];
}

/** What a scenery needs besides the plants and those who appear in the script. */
const NEEDS: Partial<Record<RoundId, Needs>> = {
  oak: { models: ['pond', 'town', 'cave'], tiles: ['litter'] },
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

export async function roundSceneryFor(def: RoundDef): Promise<RoundSceneryMaker> {
  const make = MAKERS[sceneOf(def)] ?? MAKERS.oak;
  return (make as () => Promise<RoundSceneryMaker>)();
}
