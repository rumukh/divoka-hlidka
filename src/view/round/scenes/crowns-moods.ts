import { NIGHT_SKY, type SkyLook } from '../../sky';
import type { DayLook } from '../day';
import type { RoundMood } from '../scenery';

/** The light of one evening: a low golden sun, a red one, violet dusk, and the first stars. */

const GOLD_SKY: DayLook = {
  zenith: '#6260c6',
  middle: '#e08a9c',
  horizon: '#ffa040',
  sun: '#ffdc90',
  sunSize: 0.06,
  cloud: '#ffb27a',
  shade: '#8a66b4',
  clouds: 0.55,
  veil: 0.6,
  near: '#5a4a80',
  far: '#c07a94',
  hills: 0.075,
  rocky: 0.35,
  stars: 0,
};

/** The sun stands low over the clouds, ahead and a little to the right. */
const GOLD: RoundMood = {
  ambientTop: '#8e90d8',
  ambientBottom: '#7c6a68',
  moon: '#ffb860',
  moonPower: 2.05,
  hazeLow: '#d0988e',
  hazeHigh: '#8c86cc',
  hazeMoon: '#ff9c40',
  haze: 0.003,
  mist: 0.004,
  mistHeight: 4,
  mistFall: 0.16,
  exposure: 0.9,
  sun: [16, 15],
  sky: GOLD_SKY,
  grade: { bloom: 0.42, rays: 0.5, saturation: 1.14, contrast: 1.12, vignette: 0.34 },
};

const RED: RoundMood = {
  ...GOLD,
  ambientTop: '#8a86cc',
  ambientBottom: '#66565e',
  moon: '#ff9a56',
  moonPower: 1.75,
  hazeLow: '#c08490',
  hazeHigh: '#7a72c0',
  hazeMoon: '#ff7a38',
  sun: [12, 8],
  grade: { bloom: 0.45, rays: 0.5, saturation: 1.08, contrast: 1.12, vignette: 0.36 },
  sky: { ...GOLD_SKY, zenith: '#4a4ab0', middle: '#c8708e', horizon: '#ff9450', sun: '#ffb060', sunSize: 0.07, cloud: '#ff9a7a', shade: '#7e5aa8', near: '#483c74', far: '#a0648e', stars: 0.15 },
};

/** The sun has gone; only the edge of the sky still glows. */
const VIOLET: RoundMood = {
  ...GOLD,
  ambientTop: '#7484cc',
  ambientBottom: '#4c4a70',
  moon: '#e8a0a0',
  moonPower: 0.95,
  hazeLow: '#7a649c',
  hazeHigh: '#4c50a0',
  hazeMoon: '#e0708a',
  haze: 0.004,
  exposure: 1,
  sun: [10, 12],
  sky: { ...GOLD_SKY, zenith: '#28306e', middle: '#7a5aa0', horizon: '#f0808a', sun: '#ff9a80', sunSize: 0, cloud: '#c07aa0', shade: '#4c4688', near: '#342e5e', far: '#6c5088', clouds: 0.42, stars: 0.7 },
  grade: { bloom: 0.55, rays: 0.3, saturation: 1.1, contrast: 1.1, vignette: 0.38 },
};

/** Stars, and a slim moon ahead. */
export const STARS: SkyLook = { ...NIGHT_SKY, zenith: '#0a1240', middle: '#23307c', horizon: '#6a4e9a', aurora: 0, clouds: 0.3, moonSize: 0.085 };

const NIGHT: RoundMood = {
  ambientTop: '#4a62b4',
  ambientBottom: '#262c5c',
  moon: '#b8ccff',
  moonPower: 1.15,
  hazeLow: '#34489a',
  hazeHigh: '#1a2460',
  hazeMoon: '#7a94e0',
  haze: 0.0036,
  mist: 0.004,
  mistHeight: 4,
  mistFall: 0.16,
  exposure: 1.16,
  sun: [16, 30],
  sky: null,
  night: STARS,
  grade: { bloom: 0.65, rays: 0.25, saturation: 1.14, contrast: 1.06, vignette: 0.4 },
};

/** The moon has come out from behind the clouds, large and low ahead of her. */
export const LEAP: RoundMood = {
  ...NIGHT,
  ambientTop: '#5a78cc',
  ambientBottom: '#2c3668',
  moon: '#cfdcff',
  moonPower: 1.7,
  hazeLow: '#4a62b4',
  hazeHigh: '#223078',
  hazeMoon: '#a8bcff',
  haze: 0.0026,
  mist: 0.0015,
  sun: [5, 14],
  grade: { bloom: 0.6, rays: 0.4, saturation: 1.1, contrast: 1.08, vignette: 0.4 },
};
const MOON: RoundMood = { ...LEAP, sun: [14, 20], moonPower: 1.35 };

/** Inside the trunk: only holes let light in. */
const INSIDE: RoundMood = { ...NIGHT, ambientTop: '#8276b8', ambientBottom: '#6a4a50', moonPower: 0.7, haze: 0.005, hazeLow: '#4a3c74', exposure: 1.24, grade: { ...NIGHT.grade, bloom: 0.7 } };

export const MOODS: { all: RoundMood } & Readonly<Record<string, RoundMood>> = {
  all: GOLD,
  ropes: RED,
  trip: RED,
  owls: VIOLET,
  professor: VIOLET,
  tube: INSIDE,
  inspection: NIGHT,
  marten: NIGHT,
  snapped: NIGHT,
  grandmother: MOON,
  home: MOON,
};
