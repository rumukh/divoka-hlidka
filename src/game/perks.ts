/**
 * What a bat can do: every number that differs between the bats of the patrol or grows at the flight
 * school. 1 always means "as usual".
 */
export interface Perks {
  /** Cruising speed. */
  speed: number;
  agility: number;
  /** Radius of the body that can be hit, in units. */
  body: number;
  /** Length of a dash, and the pause between two of them. */
  dash: number;
  dashWait: number;
  /** How long turbo lasts, and how fast it charges. */
  turbo: number;
  charge: number;
  /** Reach of the echo, and how long it stuns. */
  echo: number;
  stun: number;
  /** Reach within which stardust comes flying. */
  magnet: number;
  /** Time until a combo is lost. */
  combo: number;
  /** Blows that do no harm. They come back with every solved task. */
  shields: number;
  /** A dash sends drops back to where they came from. */
  reflect: boolean;
  /** A dash bursts crystals, rocks and wood. */
  crush: boolean;
  /** With turbo everything in the way bursts. */
  comet: boolean;
  /** Feels hidden things without an echo. */
  sense: boolean;
}

export const PLAIN: Readonly<Perks> = {
  speed: 1,
  agility: 1,
  body: 0.5,
  dash: 1,
  dashWait: 1,
  turbo: 1,
  charge: 1,
  echo: 1,
  stun: 1,
  magnet: 1,
  combo: 1,
  shields: 0,
  reflect: false,
  crush: false,
  comet: false,
  sense: false,
};

/** Puts several sources together: factors multiply, shields add up, abilities stay. */
export function combine(...parts: readonly Partial<Perks>[]): Perks {
  const out: Perks = { ...PLAIN };
  for (const part of parts) {
    for (const key of ['speed', 'agility', 'dash', 'dashWait', 'turbo', 'charge', 'echo', 'stun', 'magnet', 'combo'] as const) out[key] *= part[key] ?? 1;
    if (part.body !== undefined) out.body = Math.min(out.body, part.body);
    out.shields += part.shields ?? 0;
    for (const key of ['reflect', 'crush', 'comet', 'sense'] as const) out[key] ||= part[key] ?? false;
  }
  return out;
}
