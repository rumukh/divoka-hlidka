import { type CountryLook } from './country';
import type { DayLook } from './day';
import { AUTUMN, type Season } from './pieces';
import type { RoundMood } from './scenery';

/**
 * Winter, for all rounds in the snow: colours of plants and things, the ground, and light. A round takes what it needs and changes what is
 * its own: `{ ...FROST, sun: [40, 20] }`. With `climate: { snow: true }` snow lies on everything that faces up; the texture 'snow' has to stand
 * in `NEEDS.tiles`.
 */

/** Moss sleeps under the snow, bushes are bare or dark green with frost on them. */
export const WINTER: Season = {
  ...AUTUMN,
  moss: '#8c9a72',
  leaves: ['#7f9488', '#6f8a78', '#8f9a86', '#a08a62', '#7a8f94'],
  dry: true,
  bark: '#6e5a4c',
  wood: '#b88f64',
  rock: '#a18f82',
};

/** Snow everywhere, a trodden way a little darker than the rest, rock where it is steep. */
export const SNOWFIELD: CountryLook = {
  ground: ['snow', 'snow', 'rock'],
  way: '#dfe8fa',
  beside: '#ffffff',
  cliff: '#b4937c',
  path: 0.5,
  wind: 0.35,
  water: { deep: '#0a2f55', shallow: '#2f7fb0', foam: '#ffffff', scale: 0.06, waves: 0.4, flow: 0.12 },
};

/** Clear cold air over white mountains. */
export const FROST_SKY: DayLook = {
  zenith: '#0c4ab2',
  middle: '#327edc',
  horizon: '#a4c6f0',
  sun: '#fff4dc',
  sunSize: 0.04,
  cloud: '#e6eefc',
  shade: '#8fb0e0',
  clouds: 0.26,
  veil: 0.26,
  near: '#4f6fa6',
  far: '#86a8da',
  hills: 0.07,
  rocky: 0,
  stars: 0,
};

/** A sunny morning in the frost: warm light, long blue shadows. */
export const FROST: RoundMood = {
  ambientTop: '#5371c4',
  ambientBottom: '#6a7dbc',
  moon: '#ffd89c',
  moonPower: 1.46,
  hazeLow: '#92b5ea',
  hazeHigh: '#4a88d6',
  hazeMoon: '#352e22',
  haze: 0.0016,
  mist: 0.006,
  mistHeight: -3,
  mistFall: 0.25,
  exposure: 1.2,
  sun: [34, 24],
  sky: FROST_SKY,
  grade: { bloom: 0.22, rays: 0.35, saturation: 1.16, contrast: 1.12, vignette: 0.26 },
};

/** High up: the light is harder, the sky deeper, and one can see far. */
export const PEAKS: RoundMood = {
  ...FROST,
  ambientTop: '#567acc',
  ambientBottom: '#7f96d2',
  moon: '#ffe0b0',
  moonPower: 1.5,
  hazeLow: '#b8d2fb',
  hazeHigh: '#4a8ce0',
  hazeMoon: '#1e1c18',
  haze: 0.0009,
  mist: 0.003,
  mistFall: 0.5,
  exposure: 1.14,
  sun: [30, 27],
  sky: { ...FROST_SKY, zenith: '#0a46b4', middle: '#2f86e6', horizon: '#b8d6fa', clouds: 0.12, veil: 0.34, hills: 0 },
};

/** The blue hour after sunset. Lamps and fires are the brightest things now. */
export const DUSK: RoundMood = {
  ...FROST,
  ambientTop: '#5f7ad2',
  ambientBottom: '#4b5596',
  moon: '#b8c6ff',
  moonPower: 0.75,
  hazeLow: '#6b7cc6',
  hazeHigh: '#2c3f96',
  hazeMoon: '#8f9ae0',
  haze: 0.0036,
  mist: 0.016,
  exposure: 1.12,
  sun: [40, 26],
  sky: { ...FROST_SKY, zenith: '#14246c', middle: '#3d56b4', horizon: '#c79ac8', sun: '#e6e2ff', sunSize: 0, cloud: '#9a9ad8', shade: '#3a478f', near: '#3c4c8c', far: '#6a7cc0', clouds: 0.3, stars: 0.8 },
  grade: { bloom: 0.6, rays: 0.15, saturation: 1.15, contrast: 1.06, vignette: 0.38 },
};
