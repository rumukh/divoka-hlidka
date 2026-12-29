import type { ModelGroup } from '../../assets';
import type { RoundDef, RoundId } from '../../../round/types';
import type { RoundContext, RoundScenery } from '../scenery';

/** The sceneries of world 2, each loaded only when its round is walked. */

export type RoundSceneryMaker = (context: RoundContext) => RoundScenery;

const MAKERS: Partial<Record<RoundId, () => Promise<RoundSceneryMaker>>> = {
  oak: async () => {
    const { OakScenery } = await import('./oak');
    return (c) => new OakScenery(c);
  },
};

/** Groups of models that a scenery needs, and surfaces that are not loaded with the rest. */
const NEEDS: Partial<Record<RoundId, { models: readonly ModelGroup[]; tiles: readonly string[] }>> = {
  oak: { models: ['trees', 'pond', 'town', 'cave'], tiles: ['litter'] },
};

const sceneOf = (def: RoundDef): RoundId => def.scenery ?? (def.id as RoundId);

export const needsOf = (def: RoundDef): { models: readonly ModelGroup[]; tiles: readonly string[] } => NEEDS[sceneOf(def)] ?? { models: ['trees'], tiles: ['litter'] };

export async function roundSceneryFor(def: RoundDef): Promise<RoundSceneryMaker> {
  const make = MAKERS[sceneOf(def)] ?? MAKERS.oak;
  return (make as () => Promise<RoundSceneryMaker>)();
}
