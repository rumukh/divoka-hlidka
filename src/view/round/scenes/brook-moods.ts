import { MORNING } from '../day';
import { GOLDEN, type RoundMood } from '../scenery';

/** Light along the gorge: a golden rim, green shade, mist at the waterfalls, and evening gold at the lake. */

/** Green shade, and warm light that falls in from ahead. */
const SHADE: RoundMood = {
  ambientTop: '#a6c4c4',
  ambientBottom: '#66774a',
  moon: '#ffd591',
  moonPower: 1.5,
  hazeLow: '#c9c99c',
  hazeHigh: '#94bfbc',
  hazeMoon: '#f0ac50',
  haze: 0.0034,
  mist: 0.008,
  mistHeight: -2.5,
  mistFall: 0.3,
  exposure: 0.88,
  sun: [24, 38],
  sky: { ...MORNING, zenith: '#5aa6e0', middle: '#a9d6ea', horizon: '#ffe9bd', hills: 0.16 },
  grade: { bloom: 0.45, rays: 0.55, saturation: 1.24, contrast: 1.12, vignette: 0.32 },
};

/** Spray hangs in the air. */
const SPRAY: RoundMood = { ...SHADE, haze: 0.0052, mist: 0.016, hazeLow: '#c4d6c0', hazeHigh: '#a4cdcc', sun: [30, 44] };

/** Deep and dark green, with the light far above. */
const DEEP: RoundMood = { ...SHADE, ambientTop: '#8fb4ae', moonPower: 1.3, haze: 0.0044, mist: 0.012, hazeLow: '#a8bd8c', sun: [34, 52], grade: { ...SHADE.grade, contrast: 1.16 } };

/** At the dams the sun comes in from ahead, low and golden. */
const GLOW: RoundMood = { ...SHADE, ambientTop: '#a9c0c8', ambientBottom: '#7d7448', moon: '#ffca80', moonPower: 1.65, hazeLow: '#f0cf92', hazeHigh: '#b4c8bc', hazeMoon: '#ffb04a', haze: 0.0046, sun: [16, 27], sky: { ...MORNING, zenith: '#5c9fd8', middle: '#bcd6dc', horizon: '#ffdf9e', hills: 0.16 }, grade: { bloom: 0.5, rays: 0.62, saturation: 1.26, contrast: 1.12, vignette: 0.32 } };

/** Far below there is no mist: she has to see where she will land. */
const CLEAR = { mist: 0.002, mistHeight: -26 };

/** Wild and clear: one has to see far ahead. */
const WILD: RoundMood = { ...GLOW, ...CLEAR, haze: 0.0028, hazeLow: '#e8d8ac', ambientTop: '#a8c8d4' };

const EVENING: RoundMood = { ...GOLDEN, moon: '#ffc474', moonPower: 1.6, hazeLow: '#f2c488', hazeMoon: '#ffa844', mist: 0.004, sun: [22, 21] };

export const MOODS: { all: RoundMood } & Readonly<Record<string, RoundMood>> = {
  all: SHADE,
  rim: GOLDEN,
  falls: SPRAY,
  hut: SPRAY,
  slide: DEEP,
  ravine: DEEP,
  desk: DEEP,
  works: GLOW,
  school: GLOW,
  dam: GLOW,
  lake: { ...GLOW, haze: 0.003, mist: 0.004 },
  flood: WILD,
  leap: { ...EVENING, ...CLEAR },
  lodge: EVENING,
  end: EVENING,
};
