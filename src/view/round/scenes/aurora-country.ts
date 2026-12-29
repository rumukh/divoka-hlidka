import { fbm, smooth } from '../../../core/noise';
import type { RoundContext } from '../scenery';
import { lerp } from '../shapes';
import { within, type Zone } from './snow-country';

/** The country of round 9: a lake between mountains, a glacier, a gorge, a deep valley and one peak that stands above everything. */

/** Where every part of the way begins and ends. */
export function zonesOf<Name extends string>({ def, land }: RoundContext): Record<Name, Zone> {
  const all: Record<string, Zone> = {};
  def.stretches.forEach(({ zone, length }, i) => {
    const from = land.path.starts[i] as number;
    all[zone] = { from: all[zone]?.from ?? from, to: from + length };
  });
  return all as Record<Name, Zone>;
}

export type AuroraZone = 'lanterns' | 'shore' | 'lake' | 'rescue' | 'maze' | 'archive' | 'glacier' | 'burrow' | 'icefall' | 'horns' | 'tracks' | 'listener' | 'sky' | 'home' | 'observatory' | 'descent' | 'camp' | 'sack';
export type AuroraPlaces = Record<AuroraZone, Zone>;

/** Where the glacier opens, and where one comes out again. */
export const mouths = (at: AuroraPlaces): { mouth: number; exit: number } => ({ mouth: at.glacier.from + 17, exit: at.glacier.from + 304 });

/** A soft line through a table of places and values. */
export const table = (rows: readonly (readonly [at: number, value: number])[]) => (at: number): number => {
  const i = rows.findIndex(([place]) => place >= at);
  if (i === 0) return (rows[0] as readonly [number, number])[1];
  if (i < 0) return (rows[rows.length - 1] as readonly [number, number])[1];
  const [[a, from], [b, to]] = [rows[i - 1], rows[i]] as [readonly [number, number], readonly [number, number]];
  return lerp(from, to, smooth(a, b, at));
};
/** Half width of the cave at its floor and its height, counted from the mouth. */
export const CAVE_WIDE = table([[0, 14.5], [16, 17], [50, 22], [105, 23], [115, 19], [150, 19], [168, 24], [250, 24], [272, 18], [287, 15]]);
export const CAVE_TALL = table([[0, 11], [20, 17], [51, 25], [60, 27], [103, 19.5], [150, 21], [170, 32], [250, 32], [270, 22], [287, 16]]);

export interface AuroraCountry {
  /** World height of the lake, and of the floor of the valley. */
  lake: Zone & { level: number };
  valley: number;
  hills(s: number, out: number, side: -1 | 1): number;
}

export function auroraCountry(c: RoundContext, at: AuroraPlaces): AuroraCountry {
  const { land } = c;
  const { mouth, exit } = mouths(at);
  const lake = { from: at.lake.from + 40, to: at.lake.from + 232, level: land.ground(at.lake.from + 36) - 1.2 };
  const valley = land.ground(at.home.from);
  // Rim of the basin into which the frozen river falls.
  const rim = land.ground(at.icefall.from + 60);
  const hills = (s: number, out: number, side: -1 | 1): number => {
    const level = land.country(s);
    const roll = (fbm(s * 0.012, side * 9, out * 0.014, 3) + 0.35) * 17 * smooth(8, 90, out);
    const bank = 0.5 * smooth(0, 3, out) + 1.2 * smooth(4, 16, out);
    const crags = fbm(s * 0.05, side * 4, out * 0.05, 4);
    let y = bank + roll + 18 * smooth(60, 190, out);
    // A knoll for the first hut.
    if (side > 0) y += 6.5 * smooth(4, 13, out) * smooth(60, 30, out) * within(s, { from: at.lanterns.from + 44, to: at.lanterns.from + 72 }, 14);
    // Far shores with mountains behind them.
    y = lerp(y, 1.2 * smooth(60, 74, out) + 20 * smooth(70, 150, out) + roll * 0.5, within(s, lake, 12));
    // The labyrinth lies in a hollow.
    y = lerp(y, 5.6 * smooth(1.6, 6, out) + 6 * smooth(8, 34, out) + roll * 0.5, within(s, { from: at.maze.from + 24, to: at.maze.from + 110 }, 9));
    // The mountain through which the glacier has made its way.
    const wall = CAVE_WIDE(s - mouth) - land.width(s) + 0.6;
    y = lerp(y, 1.4 * smooth(1, 6, out) + (25 + 24 * crags) * smooth(wall, wall + 9, out) + 24 * smooth(wall + 8, wall + 60, out), within(s, { from: mouth + 1.5, to: exit - 1.5 }, 3.5));
    const basin = within(s, { from: exit + 6, to: at.icefall.from + 118 }, 12, 10);
    y = lerp(y, (rim - level) * smooth(3, 12, out) + 5 * crags * smooth(3, 12, out) + bank + roll * 0.4, basin);
    // Snowfields under the open sky.
    y = lerp(y, bank * 0.7 + roll * 0.4 + 10 * smooth(60, 190, out), within(s, at.tracks, 20));
    // Deep below the lights.
    y = lerp(y, valley - level + 1.4 * smooth(2, 12, out) + roll * 0.6 + 48 * smooth(66, 180, out), within(s, { from: at.sky.from + 56, to: at.home.from + 70 }, 16));
    // The peak falls away on both sides; the astronomer has a level place on the left. Further down the mountain stays on the left.
    const top = level - valley;
    const place = side < 0 ? 22 * within(s, at.observatory, 16) : 0;
    const steep = -(top - 3) * smooth(4 + place, 84 + place, out) ** 0.85 + 9 * crags * smooth(3 + place, 22 + place, out);
    y = lerp(y, steep, within(s, { from: at.home.from + 86, to: at.descent.from + 4 }, 16));
    const down = side < 0 ? bank * 1.6 + 26 * smooth(8, 70, out) + 8 * crags * smooth(6, 24, out) : steep;
    return lerp(y, down, within(s, { from: at.descent.from + 16, to: at.descent.to - 14 }, 16));
  };
  return { lake, valley, hills };
}
