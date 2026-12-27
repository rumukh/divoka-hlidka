import type { Frame } from '../core/path';
import type { Entity } from '../game/types';
import type { Assets } from './assets';
import { boards, crystal, planks, rock } from './wall-cave';
import { type Look, WallKit, type WallModel, type WallStyle } from './wall-kit';
import { reeds, web } from './wall-pond';
import { cloud, hull } from './wall-storm';
import { brass, facade, gate, laundry } from './wall-town';

export type { WallModel, WallStyle } from './wall-kit';

/**
 * Walls with openings, one builder for each look. All of them reach well beyond the flight corridor, show
 * exactly the openings that let the hero through, and are made of parts that fly apart when they burst.
 * Own coordinates: X right, Y up, Z towards the player; the middle of the corridor is the origin.
 */
const LOOKS: Readonly<Record<string, Look>> = { rock, planks, boards, web, reeds, facade, laundry, brass, gate, cloud, hull, crystal };

export const WALL_LOOKS = Object.keys(LOOKS);

/** A wall for an entity. Unknown looks become rock in caves and planks elsewhere. */
export function makeWall(e: Entity, f: Frame, style: WallStyle, assets: Assets): WallModel {
  const kit = new WallKit(e, f, style, assets);
  (LOOKS[e.look] ?? (style.cave ? rock : planks))(kit);
  return kit;
}
