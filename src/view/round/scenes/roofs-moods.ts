import type { DayLook } from '../day';
import type { RoundMood } from '../scenery';

/** Light over the roofs: the blue hour, from the last glow of the sunset to a night full of stars, and the lamplight of the attic. */

const SKY: DayLook = {
  zenith: '#17277e',
  middle: '#4c48ae',
  horizon: '#ff9466',
  sun: '#ffb27a',
  sunSize: 0,
  cloud: '#dc86ae',
  shade: '#4a3f98',
  clouds: 0.74,
  veil: 0.12,
  near: '#3c3a7c',
  far: '#5c509a',
  hills: 0.075,
  rocky: 0,
  stars: 0.5,
};

const BLUE: RoundMood = {
  ambientTop: '#5462b0',
  ambientBottom: '#b06c40',
  moon: '#ffc49a',
  moonPower: 0.86,
  hazeLow: '#5a529e',
  hazeHigh: '#4650aa',
  hazeMoon: '#d88084',
  haze: 0.0021,
  mist: 0.0035,
  mistHeight: 1,
  mistFall: 0.16,
  exposure: 1,
  sun: [-138, 30],
  sky: SKY,
  grade: { bloom: 0.66, rays: 0.2, saturation: 1.1, contrast: 1.1, vignette: 0.36 },
};

/** Later: the orange is only a narrow band, and more stars have come out. */
const LATER: RoundMood = {
  ...BLUE,
  ambientTop: '#4e5cac',
  ambientBottom: '#a8643e',
  moon: '#f0c8b4',
  moonPower: 0.78,
  hazeLow: '#4c4a94',
  hazeHigh: '#3c469c',
  hazeMoon: '#b8768c',
  exposure: 1.04,
  sky: { ...SKY, zenith: '#101f6c', middle: '#3c3c96', horizon: '#ee8674', cloud: '#a874b0', shade: '#3c3688', near: '#32336e', far: '#4a4690', stars: 0.8 },
};

/** Night has come, with the town shining below. */
const NIGHT: RoundMood = {
  ...LATER,
  ambientTop: '#4858aa',
  ambientBottom: '#a4603c',
  moon: '#d8d0ec',
  moonPower: 0.8,
  hazeLow: '#40428c',
  hazeHigh: '#303c92',
  hazeMoon: '#7a78c0',
  haze: 0.0018,
  exposure: 1.08,
  sky: { ...SKY, zenith: '#0b1658', middle: '#2c3284', horizon: '#b86a88', cloud: '#7460a6', shade: '#2e2c78', clouds: 0.55, near: '#2a2d66', far: '#3e4088', stars: 1 },
};

/** Under the roof: old wood in the light of a few lanterns, and blue light through the hatches. */
const ATTIC: RoundMood = {
  ...BLUE,
  ambientTop: '#a88672',
  ambientBottom: '#b87c50',
  moon: '#a8b8ff',
  moonPower: 0.55,
  hazeLow: '#8a6244',
  hazeHigh: '#6e5248',
  hazeMoon: '#a87848',
  haze: 0.0058,
  mist: 0,
  exposure: 1.2,
  grade: { bloom: 0.6, rays: 0.3, saturation: 1.12, contrast: 1.08, vignette: 0.42 },
};

export const MOODS: { all: RoundMood } & Readonly<Record<string, RoundMood>> = {
  all: BLUE,
  granny: ATTIC,
  attic: ATTIC,
  stargazer: LATER,
  lantern: LATER,
  professor: LATER,
  doves: LATER,
  belfry: LATER,
  race: NIGHT,
  nave: NIGHT,
  spire: NIGHT,
  gallery: NIGHT,
  home: NIGHT,
};