import type { DayLook } from '../day';
import type { RoundMood } from '../scenery';

/** Light of the station: the blue hour in the rain, warm halls, a dark shed, and the night outside the train. */

/** Heavy clouds, and a last red stripe behind the hills. */
const RAIN_SKY: DayLook = {
  zenith: '#0f1a4e',
  middle: '#233a80',
  horizon: '#5f78c4',
  sun: '#b8a4d8',
  sunSize: 0,
  cloud: '#5a6cae',
  shade: '#1a2556',
  clouds: 0.78,
  veil: 0.7,
  near: '#1c2750',
  far: '#3a4c8a',
  hills: 0.11,
  rocky: 0,
  stars: 0,
};
/** The clouds open over the mountains, and the first stars come out. */
const SNOW_SKY: DayLook = { ...RAIN_SKY, zenith: '#0e1640', middle: '#1f2f6e', horizon: '#5f6fae', cloud: '#7f8cc0', shade: '#222c5e', clouds: 0.5, veil: 0.4, near: '#2a3564', far: '#7488c4', hills: 0.24, rocky: 1, stars: 0.8 };

const RAIN: RoundMood = {
  ambientTop: '#6d8ae0',
  ambientBottom: '#6a6490',
  moon: '#9ab4ff',
  moonPower: 0.6,
  hazeLow: '#46549a',
  hazeHigh: '#223272',
  hazeMoon: '#6f78b8',
  haze: 0.0034,
  mist: 0.014,
  mistHeight: -1,
  mistFall: 0.22,
  exposure: 1.06,
  sun: [24, 30],
  sky: RAIN_SKY,
  grade: { bloom: 0.62, rays: 0.12, saturation: 1.2, contrast: 1.1, vignette: 0.34 },
};

/** Under a roof with many lamps. */
const HALL: RoundMood = { ...RAIN, ambientTop: '#7a6c92', ambientBottom: '#6a4c42', moon: '#ffc98a', moonPower: 0.42, hazeLow: '#6a5068', hazeHigh: '#43406e', hazeMoon: '#c98a5a', haze: 0.0036, mist: 0.004, exposure: 1.02 };

export const MOODS: { all: RoundMood } & Readonly<Record<string, RoundMood>> = {
  all: RAIN,
  belts: { ...HALL, ambientTop: '#80708e', ambientBottom: '#75503f', haze: 0.0052, exposure: 1.04 },
  hall: HALL,
  buffet: HALL,
  depot: { ...HALL, ambientTop: '#6a6890', ambientBottom: '#8a5844', moon: '#ffa866', moonPower: 0.5, hazeLow: '#5e4450', hazeHigh: '#38345a', hazeMoon: '#d0804a', haze: 0.0056, exposure: 1.1 },
  train: { ...RAIN, haze: 0.0042, mist: 0.01 },
  night: { ...RAIN, ambientTop: '#4a5fae', ambientBottom: '#3a345a', moonPower: 0.62, hazeLow: '#39427c', hazeHigh: '#1c2458', hazeMoon: '#6a5a86', haze: 0.0044, mist: 0.008, exposure: 1.12 },
  mailcar: { ...RAIN, ambientTop: '#4a5fae', ambientBottom: '#4a3a52', moonPower: 0.62, hazeLow: '#39427c', hazeHigh: '#1c2458', hazeMoon: '#6a5a86', haze: 0.0042, mist: 0.006, exposure: 1.1 },
  engine: { ...RAIN, ambientTop: '#5f7ac8', ambientBottom: '#4a4a78', moon: '#b8ccff', moonPower: 0.8, hazeLow: '#4a60a4', hazeHigh: '#1f2c68', hazeMoon: '#8aa0dc', haze: 0.0036, mist: 0.004, exposure: 1.1, sun: [-20, 34], sky: SNOW_SKY },
};
