import * as THREE from 'three';

import type { RoundMood } from './scenery';

/** The night mail: the same places without the sun. What was gold becomes blue, the moon stands where the sun was, and a lantern goes along. */

const NIGHT = { ambientTop: '#33509a', ambientBottom: '#17224a', moon: '#b0c6ff', hazeLow: '#22458c', hazeHigh: '#0c1746', hazeMoon: '#5a7cc4' } as const;
/** How much of its own colour a place keeps. */
const KEEPS = 0.16;

const made = new WeakMap<RoundMood, RoundMood>();

export function nightly(day: RoundMood): RoundMood {
  // A place that is dark anyway stays as it is.
  if (!day.sky) return day;
  let night = made.get(day);
  if (!night) {
    const mix = (key: keyof typeof NIGHT): THREE.Color => new THREE.Color(NIGHT[key]).lerp(new THREE.Color(day[key]).multiplyScalar(0.55), KEEPS);
    night = {
      ...day,
      ambientTop: mix('ambientTop'),
      ambientBottom: mix('ambientBottom'),
      moon: new THREE.Color(NIGHT.moon),
      moonPower: 1.05,
      hazeLow: mix('hazeLow'),
      hazeHigh: mix('hazeHigh'),
      hazeMoon: mix('hazeMoon'),
      haze: Math.max(day.haze, 0.003),
      exposure: 1.14,
      sun: [day.sun[0] * 0.8, Math.max(30, day.sun[1])],
      sky: null,
      grade: { ...day.grade, bloom: 0.62, rays: 0.25, saturation: 1.12, contrast: 1.06, vignette: 0.4 },
    };
    made.set(day, night);
  }
  return night;
}

/** Her lantern: warm light around her. */
export const LANTERN = { color: '#ffb457', power: 2.1 } as const;
