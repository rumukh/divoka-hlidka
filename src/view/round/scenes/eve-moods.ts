import { NIGHT_SKY, type SkyLook } from '../../sky';
import type { RoundMood } from '../scenery';

/** Light on Christmas Eve: blue snow, an indigo sky full of stars, and the warm light of all the windows. */

const SKY: SkyLook = { ...NIGHT_SKY, zenith: '#080c34', middle: '#1a2578', horizon: '#4a4fae', milky: '#5f5cd0', aurora: 0, stars: 1.25, clouds: 0.62, moonSize: 0.08 };

const EVE: RoundMood = {
  ambientTop: '#4056b2',
  ambientBottom: '#7c5a6c',
  moon: '#b8c6ff',
  moonPower: 0.5,
  hazeLow: '#4d4b9e',
  hazeHigh: '#1e2a7a',
  hazeMoon: '#6c6cc0',
  haze: 0.0015,
  mist: 0.0025,
  mistHeight: -6,
  mistFall: 0.2,
  exposure: 0.98,
  sun: [-40, 38],
  sky: null,
  night: SKY,
  grade: { bloom: 0.66, rays: 0.12, saturation: 1.18, contrast: 1.07, vignette: 0.36 },
};

export const MOODS: { all: RoundMood } & Readonly<Record<string, RoundMood>> = {
  all: EVE,
  // A yard with only a few lamps, and the lanes in which the machine hunts her.
  yard: { ...EVE, ambientTop: '#384da6', ambientBottom: '#624e6c', exposure: 0.94 },
  escape: { ...EVE, ambientBottom: '#84586a', grade: { ...EVE.grade, contrast: 1.1 } },
  alley: { ...EVE, ambientBottom: '#84586a', grade: { ...EVE.grade, contrast: 1.1 } },
  // The lights of the tree on everything around it.
  tree: { ...EVE, ambientTop: '#4a5ab4', ambientBottom: '#a06e66', exposure: 1.02 },
  flight: { ...EVE, ambientTop: '#4a5ab4', ambientBottom: '#96686a', exposure: 1.02 },
  // At the edge of the square nobody has put up any lights.
  letter: { ...EVE, ambientTop: '#33479c', ambientBottom: '#5c4a6c', moonPower: 0.4, exposure: 0.92, grade: { ...EVE.grade, vignette: 0.46 } },
};
