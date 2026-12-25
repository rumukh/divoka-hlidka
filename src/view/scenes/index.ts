import type { LevelId } from '../../game/types';
import type { Scenery, SceneryContext } from '../scenery';

/** Sceneries are loaded with their level. */
export async function sceneryOf(id: LevelId): Promise<(context: SceneryContext) => Scenery> {
  switch (id) {
    case 'pond': {
      const { PondScenery } = await import('./pond');
      return (context) => new PondScenery(context);
    }
    case 'town': {
      const { TownScenery } = await import('./town');
      return (context) => new TownScenery(context);
    }
    case 'storm': {
      const { StormScenery } = await import('./storm');
      return (context) => new StormScenery(context);
    }
    default: {
      const { CaveScenery } = await import('./cave');
      return (context) => new CaveScenery(context);
    }
  }
}

/** Groups of models each level needs. */
export const MODELS: Record<LevelId, readonly ('cave' | 'trees' | 'pond' | 'town' | 'storm')[]> = {
  cave: ['cave', 'trees', 'town'],
  pond: ['trees', 'pond', 'cave'],
  town: ['town', 'trees'],
  storm: ['storm'],
};
