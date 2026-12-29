import { fbm, smooth } from '../../../core/noise';
import type { RoundContext } from '../scenery';
import { lerp } from '../shapes';

/** The country of round 7: where its parts lie, and how high the ground is beside the way. */

export interface Zone {
  from: number;
  to: number;
}
export type SnowZone = 'edge' | 'feeder' | 'tracks' | 'cache' | 'loads' | 'surgery' | 'gorge' | 'lynx' | 'lake' | 'rink' | 'snowmen' | 'bedroom' | 'ridge' | 'marmot' | 'sledge' | 'snowball' | 'landing' | 'cabin';
export type SnowPlaces = Record<SnowZone, Zone>;

/** 1 inside of a part of the way, 0 far from it. */
export const within = (s: number, { from, to }: Zone, before = 20, after = before): number => smooth(from - before, from + before, s) * (1 - smooth(to - after, to + after, s));

/** Parts of the same name count as one. */
export function snowPlaces({ def, land }: RoundContext): SnowPlaces {
  const all: Partial<SnowPlaces> = {};
  def.stretches.forEach(({ zone, length }, i) => {
    const from = land.path.starts[i] as number;
    all[zone as SnowZone] = { from: all[zone as SnowZone]?.from ?? from, to: from + length };
  });
  return all as SnowPlaces;
}

/** Islands in the lake: distance from its beginning, to the right, radius. */
const ISLANDS = [[120, -64, 34], [205, 58, 30], [260, -92, 40], [56, 74, 24], [330, -50, 26]] as const;
/** Those in the lower lake, from its beginning. */
const LOWER = [[250, 128, 30], [350, 150, 36], [440, 108, 22], [560, 142, 34], [640, 88, 20]] as const;

export interface SnowCountry {
  /** Where there is ice instead of ground, and the height of the ice. */
  lake: Zone & { level: number };
  shore: Zone & { level: number };
  hills(s: number, out: number, side: -1 | 1): number;
}

export function snowCountry(c: RoundContext, at: SnowPlaces): SnowCountry {
  const { land } = c;
  const ravine: Zone = { from: at.gorge.from + 30, to: at.gorge.from + 152 };
  const lake = { from: at.lake.from + 26, to: at.rink.to + 6, level: land.ground(at.lake.from + 100) };
  const shore = { from: at.ridge.to - 60, to: land.path.length + 170, level: land.ground(at.landing.to) - 1.7 };
  const hills = (s: number, out: number, side: -1 | 1): number => {
    const bank = 0.55 * smooth(0, 3, out) + smooth(4, 16, out);
    const roll = (fbm(s * 0.012, side * 9, out * 0.014, 3) + 0.35) * 15 * smooth(8, 90, out);
    let y = bank + roll + smooth(60, 190, out) * 14;
    // Walls of rock on both sides of the gorge.
    const gorge = within(s, ravine, 14, 3);
    y = lerp(y, 19 * smooth(0.3, 6, out) + 1.5 * fbm(s * 0.09, side * 3, out * 0.1, 3) * smooth(2, 8, out) + roll * 0.4, gorge);
    // The lake reaches far to both sides, and islands lie in it.
    const wet = within(s, lake, 12, 8);
    if (wet > 0) {
      const far = (side < 0 ? 128 : 84) + 26 * fbm(s * 0.014, side * 5, 1, 3);
      let bed = -1.6 + smooth(far, far + 30, out) * (9 + roll * 0.7);
      for (const [ds, dx, r] of ISLANDS) if (Math.sign(dx) === side) bed = Math.max(bed, 6.4 * (1 - Math.hypot(s - lake.from - ds, (out + 18 - Math.abs(dx)) * 1.2) / r) - 1);
      y = lerp(y, bed, wet);
    }
    // Up the mountain: a wall on the left, a wide view on the right.
    const down = land.country(s) - shore.level;
    const climb = within(s, { from: at.ridge.from + 50, to: at.marmot.to }, 26);
    const view = side > 0 ? -Math.min(down + 6, 16 * smooth(1, 26, out) + 0.62 * Math.max(0, out - 16)) : 4 * smooth(0.6, 5, out) + 20 * smooth(6, 60, out) + roll;
    y = lerp(y, view, climb);
    // Down again: the slope goes on to the right until it meets the lower lake.
    const slope = within(s, { from: at.sledge.from, to: at.snowball.to }, 26, 30);
    const fall = side > 0 ? 0.8 * smooth(0, 3, out) - (down + 5) * smooth(9, 74, out) : 1.2 * smooth(0, 4, out) + 11 * smooth(5, 50, out) + roll;
    y = lerp(y, fall, slope);
    const end = smooth(at.landing.from - 30, at.landing.from + 30, s);
    if (side < 0) return y;
    y = lerp(y, 0.9 * smooth(0, 3, out) - (down + 4) * smooth(5, 22, out), end);
    if (out > 45) for (const [ds, x, r] of LOWER) y = Math.max(y, 7 * (1 - Math.hypot(s - shore.from - ds, (out + 9 - x) * 1.2) / r) - 1 - down);
    return y;
  };
  return { lake, shore, hills };
}
