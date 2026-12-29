import type { DayLook } from '../day';
import type { RoundMood } from '../scenery';

/** Light over the market: a bright afternoon with the sun behind her, a warmer lane, and an evening with the first lamps. */

const SKY: DayLook = {
  zenith: '#3f8ae0',
  middle: '#8cc6f4',
  horizon: '#ffe3b8',
  sun: '#fff0c4',
  sunSize: 0.045,
  cloud: '#fffaf2',
  shade: '#b4c2e2',
  clouds: 0.62,
  veil: 0.16,
  near: '#a0a486',
  far: '#acbdd2',
  hills: 0.12,
  rocky: 0,
  stars: 0,
};

const AFTERNOON: RoundMood = {
  ambientTop: '#a9c0ea',
  ambientBottom: '#b08a66',
  moon: '#ffd596',
  moonPower: 1.26,
  hazeLow: '#ecc89c',
  hazeHigh: '#a9c8e8',
  hazeMoon: '#f0b468',
  haze: 0.0019,
  mist: 0.004,
  mistHeight: -2,
  mistFall: 0.3,
  exposure: 0.85,
  sun: [-132, 31],
  sky: SKY,
  grade: { bloom: 0.36, rays: 0.3, saturation: 1.16, contrast: 1.1, vignette: 0.26 },
};

/** The sun stands lower: long shadows, and gold on the gables. */
const LATE: RoundMood = {
  ...AFTERNOON,
  ambientTop: '#a2b0e0',
  ambientBottom: '#b48460',
  moon: '#ffc27a',
  moonPower: 1.5,
  hazeLow: '#f2bf8a',
  hazeHigh: '#b0b8dc',
  hazeMoon: '#f6a858',
  sun: [-118, 24],
  sky: { ...SKY, zenith: '#4a7ccc', middle: '#a8c0e8', horizon: '#ffd49a', sun: '#ffe2a4', cloud: '#fff0dc', shade: '#b4acd0', near: '#bda98c', far: '#b9b4cc', clouds: 0.44 },
};

const EVENING: RoundMood = {
  ...AFTERNOON,
  ambientTop: '#8a94d6',
  ambientBottom: '#a8745e',
  moon: '#ffac6a',
  moonPower: 1.12,
  hazeLow: '#f0a878',
  hazeHigh: '#9a90c4',
  hazeMoon: '#ff9a58',
  haze: 0.0024,
  exposure: 0.92,
  sun: [-64, 13],
  sky: { ...SKY, zenith: '#3a549e', middle: '#8f8cc8', horizon: '#ffb478', sun: '#ffcf90', sunSize: 0.055, cloud: '#ffcfa8', shade: '#8f7fb4', clouds: 0.46, veil: 0.4, near: '#7a6a6e', far: '#a494bc', stars: 0.14 },
  grade: { bloom: 0.52, rays: 0.5, saturation: 1.18, contrast: 1.1, vignette: 0.32 },
};

export const MOODS: { all: RoundMood } & Readonly<Record<string, RoundMood>> = { all: AFTERNOON, gloves: LATE, steps: LATE, lane: LATE, bend: LATE, bakery: LATE, evening: EVENING, branch: EVENING };
