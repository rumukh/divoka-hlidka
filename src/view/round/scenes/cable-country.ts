import { fbm, smooth } from '../../../core/noise';
import type { CountryLook } from '../country';
import type { Place, PeakLook } from '../mountains';
import type { Bank } from '../clouds';
import type { RoundContext } from '../scenery';
import { lerp } from '../shapes';
import { SNOWFIELD } from '../winter';
import { CLOUDS } from './cable-pieces';

/** The country of round 8: a crest high above a sea of clouds, and what rises out of the clouds around it. */

export interface Zone {
  from: number;
  to: number;
}
export type CableZone = 'valley' | 'depot' | 'ride' | 'terrace' | 'wall' | 'crest' | 'chapel' | 'bridge' | 'gale' | 'dome' | 'chairs' | 'halfway' | 'engine' | 'bells' | 'ridge' | 'storm' | 'summit' | 'slope' | 'cliff' | 'leap' | 'hush' | 'rescue';
export type CablePlaces = Record<CableZone, Zone>;

/** 1 inside of a part of the way, 0 far from it. */
export const within = (s: number, { from, to }: Zone, soft = 14): number => smooth(from - soft, from + soft, s) * (1 - smooth(to - soft, to + soft, s));

/** Parts of the same name count as one. */
export function cablePlaces({ def, land }: RoundContext): CablePlaces {
  const all: Partial<CablePlaces> = {};
  def.stretches.forEach(({ zone, length }, i) => {
    const from = land.path.starts[i] as number;
    all[zone as CableZone] = { from: all[zone as CableZone]?.from ?? from, to: from + length };
  });
  return all as CablePlaces;
}

/** Nobody sees the bottom of the clefts: it lies below the clouds. */
const BOTTOM = CLOUDS - 34;
export const HEIGHTS: CountryLook = { ...SNOWFIELD, path: 0.46, cliff: '#a8907f', gorge: true, bed: () => BOTTOM };

/** Where trees grow, 0 to 1: at the beginning and at the end, a few as far up as the terrace. */
export const wooded = (s: number, at: CablePlaces): number => Math.max(1 - smooth(at.depot.from, at.depot.to + 10, s), 0.55 * (1 - smooth(at.terrace.to - 10, at.wall.from + 20, s)), 0.7 * smooth(at.cliff.from + 20, at.leap.to, s), smooth(at.leap.to - 10, at.hush.from + 10, s));

export function cableHills({ land }: RoundContext, at: CablePlaces): (s: number, out: number, side: -1 | 1) => number {
  const valley: Zone = { from: -90, to: at.depot.to + 16 };
  const ledge: Zone = { from: at.wall.from + 8, to: at.wall.from + 92 };
  const field: Zone = { from: at.slope.from + 10, to: at.leap.from - 4 };
  const home: Zone = { from: at.leap.to - 16, to: land.path.length + 260 };
  const hall: Zone = { from: at.engine.from + 6, to: at.engine.from + 137 };
  return (s, out, side) => {
    const deep = land.country(s) - BOTTOM;
    const rough = fbm(s * 0.05, side * 7, out * 0.06, 4);
    // A crest: a few steps of level snow, then rocks that fall down to the clouds.
    let y = 0.5 * smooth(0, 2.5, out) - deep * smooth(3 + 5 * (0.5 + rough), 84, out) ** 0.9 + rough * 9 * smooth(3, 24, out);
    // Beside a cleft the crest is only as wide as it has to be.
    let far = 90;
    for (const hole of land.holes) if (hole.look === 'deep') far = Math.min(far, Math.max(0, hole.from - s, s - hole.to));
    const neck = -deep * smooth(2.4, 30 + 10 * rough, out) ** 0.8 + rough * 6 * smooth(2, 12, out);
    const roll = (fbm(s * 0.013, side * 9, out * 0.015, 3) + 0.4) * 14 * smooth(8, 90, out);
    // The yard below: a wood on the left, a wide view on the right.
    const yard = side < 0 ? 1.1 * smooth(0, 4, out) + 34 * smooth(9, 130, out) + roll : 0.8 * smooth(0, 4, out) - deep * smooth(16, 96, out) + roll * 0.3;
    y = lerp(y, yard, within(s, valley, 18));
    y = lerp(neck, y, smooth(12, 62, far));
    // The wall beside the ledge.
    if (side < 0) y = lerp(y, 25 * smooth(0.2, 5.4, out) + 26 * smooth(5, 60, out) + rough * 5 * smooth(1, 8, out), within(s, ledge, 5 + 44 * smooth(5, 60, out)));
    // Level ground around the engine house.
    y = lerp(y, -deep * smooth(16, 80, out), within(s, hall, 8));
    // A wide field of snow without anything to hold on to.
    y = lerp(y, 1.1 * smooth(2, 12, out) + (side < 0 ? 15 : 8) * smooth(20, 110, out) - (side > 0 ? deep * smooth(96, 178, out) : 0) + roll * 0.5, within(s, field, 14 + 70 * smooth(6, 90, out)));
    const end = side < 0 ? 1.1 * smooth(0, 4, out) + 24 * smooth(8, 110, out) + roll : 0.8 * smooth(0, 4, out) - deep * smooth(24, 120, out) + roll * 0.4;
    return lerp(y, end, within(s, home, 12));
  };
}

/** Massifs far away and pinnacles near by. */
export const PEAKS_NEAR = 4;
export const MASSIFS: readonly PeakLook[] = [
  { radius: 210, tall: 236, seed: 5, summits: 4, steep: 1.5 },
  { radius: 170, tall: 268, seed: 17, summits: 3, steep: 1.7 },
  { radius: 250, tall: 200, seed: 29, summits: 5, steep: 1.3 },
  { radius: 150, tall: 214, seed: 37, summits: 2, steep: 1.8 },
  // Pinnacles that just look out of the clouds.
  { radius: 46, tall: 92, seed: 43, summits: 3, steep: 2, fine: 40 },
  { radius: 34, tall: 118, seed: 51, summits: 2, steep: 2.3, fine: 40 },
];

export function massifs({ land }: RoundContext, random: { range(a: number, b: number): number }): Place[] {
  const { length } = land.path;
  const all: Place[] = [];
  for (let s = -60, i = 0; s < length + 900; s += 150, i++) for (const side of [-1, 1]) {
    all.push({ s: s + random.range(-40, 40), x: side * random.range(330, 560), y: CLOUDS - 26, kind: (i * 2 + (side > 0 ? 1 : 0)) % PEAKS_NEAR, size: random.range(0.85, 1.35), turn: random.range(0, 6.28) });
  }
  for (let s = 60; s < length + 200; s += 105) for (const side of [-1, 1]) {
    if (random.range(0, 1) < 0.3) continue;
    all.push({ s: s + random.range(-30, 30), x: side * random.range(120, 230), y: CLOUDS - 30, kind: PEAKS_NEAR + (random.range(0, 1) < 0.5 ? 0 : 1), size: random.range(0.7, 1.3), turn: random.range(0, 6.28) });
  }
  // Right ahead of the end.
  for (const [ds, x, kind, size] of [[560, -60, 1, 1.5], [640, 220, 0, 1.5], [600, -330, 2, 1.3], [700, 60, 3, 1.7]] as const) all.push({ s: length + ds, x, y: CLOUDS - 26, kind, size, turn: ds });
  return all;
}

/** Clouds around the feet of the rocks and in the clefts. */
export function banks({ land }: RoundContext, places: readonly Place[], random: { range(a: number, b: number): number; pick<T>(some: readonly T[]): T }): Bank[] {
  const { length } = land.path;
  const all: Bank[] = [];
  for (const { s, x, kind, size } of places) {
    if (s > length + 420) continue;
    const near = kind >= PEAKS_NEAR;
    const radius = (MASSIFS[kind] as PeakLook).radius * size * (near ? 0.75 : 0.62);
    for (let i = 0; i < (near ? 4 : 6); i++) {
      const a = random.range(0, 6.28);
      all.push({ s: s + Math.cos(a) * radius, x: x + Math.sin(a) * radius, y: CLOUDS + random.range(5, 14), size: random.range(20, 32) * (near ? 0.85 : 1.6) });
    }
  }
  for (const hole of land.holes) {
    const long = hole.to - hole.from;
    if (long < 14) continue;
    for (let i = 0; i < Math.round(long / 4); i++) all.push({ s: random.range(hole.from, hole.to), x: random.pick([-1, 1]) * random.range(4, 100), y: CLOUDS + random.range(4, 10), size: random.range(14, 26) });
  }
  for (let s = 0; s < length + 300; s += 9) all.push({ s: s + random.range(-8, 8), x: random.pick([-1, 1]) * random.range(60, 300), y: CLOUDS + random.range(4, 11), size: random.range(18, 40) });
  return all;
}
