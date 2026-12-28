import type { Mood } from '../scenery';
import type { PageLook } from './paper-kit';
import type { Print } from './paper-print';
import type { TreeLook } from './paper-props';
import type { PaperSkyLook } from './paper-sky';

/** Every double page of the book has its own colours: the light, the sky, the page, and the papers that things are cut out of. */

export interface World {
  mood: Mood;
  sky: PaperSkyLook;
  page: PageLook;
  /** Light between the layers. */
  lamp: string;
  grass: readonly string[];
  hills: readonly string[];
  trees: readonly TreeLook[];
  /** Petals, heart and stem. */
  flowers: readonly (readonly [string, string, string])[];
  /** Where the moon stands, seen from the beginning of the world: degrees to the right and upwards. */
  moonAt?: readonly [right: number, up: number];
}

const mood = (over: Partial<Mood>): Mood => ({
  ambientTop: '#4a6a9c', ambientBottom: '#26304c', moon: '#ffeec8', moonPower: 0.85, hazeLow: '#3a8a94', hazeHigh: '#16305c', hazeMoon: '#8a7a50',
  haze: 0.0042, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.08, ...over,
});

const MEADOW: World = {
  mood: mood({ ambientTop: '#4478a0', ambientBottom: '#1f4450', hazeLow: '#3c9a98', hazeHigh: '#174a74' }),
  sky: { tones: ['#f0dca0', '#93cfae', '#3f9ca0', '#256f92', '#184a7c', '#0f2a5c'], moon: '#ffe9b0', clouds: ['#66c0ae', '#2f8a98', '#1b5a80'] },
  page: { tone: '#2c8a78', side: '#1c5a70', print: 'veins', ink: 0.3, size: 3 },
  lamp: '#ffdc98',
  grass: ['#34a386', '#267c80', '#6cc898', '#206880', '#9adcae', '#2c948a'],
  hills: ['#2f8a90', '#4cb49c', '#246a8c', '#6cc8a4', '#349a9c'],
  trees: [
    { crown: '#f08a5c', inner: '#c85a4c', bark: '#7a4a58', print: 'folk' },
    { crown: '#7ed0a0', inner: '#3f9a88', bark: '#6a5068', print: 'veins' },
    { crown: '#ffc45c', inner: '#e08a48', bark: '#7a4a58', print: 'dots' },
    { crown: '#4fb0a8', inner: '#2a7a8c', bark: '#5a4868', print: 'waves' },
    { crown: '#f4a0a8', inner: '#c8647c', bark: '#6a4460', print: 'hemp' },
  ],
  flowers: [['#ff7a5c', '#ffd76a', '#2f8f70'], ['#ffd24a', '#c8643c', '#3a9a78'], ['#ff9ac0', '#fff0b0', '#2a8478'], ['#fff2d8', '#ffb03c', '#2f8f70'], ['#a88af0', '#ffe27a', '#2a8478']],
};

const WOODS: World = {
  ...MEADOW,
  mood: mood({ ambientTop: '#3e4a8c', ambientBottom: '#3a2430', moon: '#ffd8a0', hazeLow: '#b4643c', hazeHigh: '#2a2a60', hazeMoon: '#a06a3c', haze: 0.0046 }),
  sky: { tones: ['#ffdc98', '#f2a45c', '#bc5e4a', '#6c3a58', '#35285a', '#161a44'], moon: '#ffe2a0', clouds: ['#d47c48', '#7c4254', '#352a58'] },
  page: { tone: '#4a3450', side: '#2a2148', print: 'veins', ink: 0.35, size: 2.4 },
  lamp: '#ff9a48',
  grass: ['#1f4a5c', '#2c6a6c', '#17324e', '#4a8a74', '#8a4a44'],
  hills: ['#1f3f5c', '#5a3454', '#28586a', '#8a4a48', '#1a2c50'],
  trees: [
    { crown: '#2f7a78', inner: '#1c4c62', bark: '#e8dcc8', print: 'veins' },
    { crown: '#d8703c', inner: '#8a3c40', bark: '#4a3450', print: 'folk' },
    { crown: '#1f5a6c', inner: '#163a56', bark: '#c8a890', print: 'hatch' },
    { crown: '#e8a040', inner: '#b05c38', bark: '#5a3a48', print: 'veins' },
    { crown: '#3f8f74', inner: '#235c64', bark: '#e8dcc8', print: 'waves' },
  ],
};

const KRAFT: World = {
  ...MEADOW,
  mood: mood({ ambientTop: '#6a80a4', ambientBottom: '#5a4234', moon: '#ffe8c8', hazeLow: '#8a7058', hazeHigh: '#2c4258', hazeMoon: '#8a7850', haze: 0.0038 }),
  sky: { tones: ['#f6deb0', '#bcae96', '#6f8c9a', '#3f6880', '#264a62', '#142c46'], moon: '#fff0c8', clouds: ['#b48c5c', '#8a6440', '#58402e'] },
  page: { tone: '#a87e52', side: '#74563c', print: 'board', ink: 0.4, size: 2 },
  lamp: '#ffd090',
  grass: ['#b88a58', '#8a6442', '#d0a470', '#74523a', '#a87848'],
  hills: ['#8f6a46', '#b48858', '#6c4c36', '#a47a4e', '#c89a64'],
  trees: [{ crown: '#c0925c', inner: '#8a6442', bark: '#74523a', print: 'board' }, { crown: '#a4784a', inner: '#74523a', bark: '#8a6442', print: 'hatch' }, { crown: '#d4aa74', inner: '#a47a4e', bark: '#74523a', print: 'words' }],
};

const GARDEN: World = {
  ...MEADOW,
  mood: mood({ ambientTop: '#5c54a8', ambientBottom: '#34284e', moon: '#ffdcc4', hazeLow: '#7048a0', hazeHigh: '#241f5c', hazeMoon: '#8a5a68', haze: 0.0036 }),
  sky: { tones: ['#ffdcb4', '#ee9cac', '#ac68b8', '#6a48a0', '#3f3080', '#221c54'], moon: '#fff0d0', clouds: ['#b078c0', '#6a4aa4', '#382c78'] },
  page: { tone: '#54428e', side: '#342a68', print: 'dots', ink: 0.16, size: 1.4 },
  lamp: '#ffbe80',
  grass: ['#6a9a4c', '#4a7a5c', '#94b858', '#3c5c6c', '#b4cc6a'],
  hills: ['#4e3e8e', '#6c4ca4', '#382f7c', '#8a62b8', '#3f5a70'],
  trees: [{ crown: '#a8cc5c', inner: '#64944c', bark: '#5a3a6a', print: 'veins' }, { crown: '#f0a0c4', inner: '#b8648c', bark: '#5a3a6a', print: 'folk' }, { crown: '#c8b4e8', inner: '#8a6cc0', bark: '#5a3a6a', print: 'dots' }],
};

const CLOUDS: World = {
  ...MEADOW,
  mood: mood({ ambientTop: '#5a72c8', ambientBottom: '#3c3c80', moon: '#ffdcc0', moonPower: 0.68, hazeLow: '#685fb0', hazeHigh: '#243c84', hazeMoon: '#70484c', haze: 0.0029, exposure: 0.9 }),
  sky: { tones: ['#f4d09c', '#f09c84', '#d8708c', '#7c62b4', '#4058ac', '#1e387e'], moon: '#ffeabc', clouds: ['#f0a8a4', '#8a84cc', '#4668b8'] },
  page: { tone: '#2f56a8', side: '#203e80', print: 'waves', ink: 0.34, size: 2.4 },
  lamp: '#ffc898',
  grass: ['#8aa4e4', '#5f7ed0', '#b8c4f0', '#4a68bc', '#e8b4b4'],
  hills: ['#6a80cc', '#9a98d8', '#4e68b8', '#c890b8', '#e8a49c'],
  trees: [{ crown: '#c8d4f4', inner: '#94a8e4', bark: '#6a7ac8', print: 'waves' }],
};

const FAIR: World = {
  ...MEADOW,
  mood: mood({ ambientTop: '#7c4494', ambientBottom: '#42203f', moon: '#ffd8a0', moonPower: 0.72, hazeLow: '#98346e', hazeHigh: '#381858', hazeMoon: '#8a5a30', haze: 0.0036 }),
  sky: { tones: ['#f0c47c', '#f0a050', '#dc5474', '#a83886', '#662a80', '#38195e'], moon: '#eec888', clouds: ['#da4c84', '#8a2e82', '#48206a'], rays: 1 },
  page: { tone: '#7c2c76', side: '#4a1c5e', print: 'stars', ink: 0.22, size: 2 },
  lamp: '#ffc050',
  grass: ['#a83a7c', '#6a2a74', '#d85a7c', '#4a2068', '#e88a5c'],
  hills: ['#6a2a78', '#a03a80', '#4c2070', '#c84c7c', '#7a3488'],
  trees: [{ crown: '#ffb84a', inner: '#e0704a', bark: '#5a2458', print: 'dots' }, { crown: '#4ac0b8', inner: '#2a7a94', bark: '#5a2458', print: 'stars' }, { crown: '#ff8aa0', inner: '#c84878', bark: '#5a2458', print: 'slant' }],
};

const NIGHT: World = {
  ...MEADOW,
  mood: mood({ ambientTop: '#1c2440', ambientBottom: '#0a0c18', moon: '#cfe0ff', moonPower: 0.7, hazeLow: '#182444', hazeHigh: '#080a16', hazeMoon: '#3a4c7c', haze: 0.0044, exposure: 1.12 }),
  sky: { tones: ['#d4e6ff', '#2c3856', '#1a2238', '#111628', '#0a0d1a', '#05060d'], moon: '#f0f6ff', clouds: ['#1a2440', '#0f1526', '#080a14'], stars: 3 },
  page: { tone: '#0d101c', side: '#080910', print: 'plain' },
  lamp: '#8ab8ff',
  grass: ['#0b0d18', '#121626', '#07080f', '#161c30'],
  hills: ['#0a0c16', '#10131f', '#06070d', '#141828'],
  trees: [{ crown: '#0c0e18', inner: '#07080e', bark: '#0a0c14' }],
};

const BLANK: World = {
  ...MEADOW,
  mood: mood({ ambientTop: '#a8b4d8', ambientBottom: '#8a8ca4', moon: '#fff4e0', moonPower: 0.9, hazeLow: '#aab4d0', hazeHigh: '#5a6a98', hazeMoon: '#6a6048', haze: 0.0017, exposure: 0.98 }),
  sky: { tones: ['#fffaf0', '#ece8e0', '#ccd0da', '#a4aec8', '#7a8ab2', '#50629a'], moon: '#fff8e4', clouds: ['#dcdce0', '#b4bcd0', '#8a98ba'] },
  page: { tone: '#dcd8cc', side: '#b8bccc', print: 'plain' },
  lamp: '#fff0d8',
};

const SHORE: World = {
  ...MEADOW,
  mood: mood({ ambientTop: '#4a56a4', ambientBottom: '#2a2848', moon: '#e8e4ff', moonPower: 1, hazeLow: '#3c4498', hazeHigh: '#141a4c', hazeMoon: '#6a6a9c', haze: 0.003 }),
  sky: { tones: ['#fff0c4', '#9a96c8', '#5058a8', '#2e3684', '#1a2060', '#0c1040'], moon: '#fff0c0', clouds: ['#4e56a8', '#2c347c', '#171c50'] },
  page: { tone: '#dcd0b4', side: '#a89c98', print: 'plain' },
};

/** The sheets one flies through on the way to the fair: hardly more than a colour each. */
const between = (tone: string, side: string, print: Print, lamp: string, low: string): World => ({
  ...CLOUDS,
  mood: mood({ ambientTop: '#7a6ac0', ambientBottom: '#54407c', moon: '#ffe8d0', hazeLow: low, hazeHigh: '#3a3486', hazeMoon: '#a0707c', haze: 0.0036 }),
  page: { tone, side, print, ink: 0.24, size: 2.6 },
  lamp,
});

/** A plan on blue paper: what the book looks like before anybody has cut it out. */
const PLAN: World = {
  ...MEADOW,
  mood: mood({ ambientTop: '#4a78d0', ambientBottom: '#20386c', moon: '#dce8ff', moonPower: 0.9, hazeLow: '#2c5cb0', hazeHigh: '#142c68', hazeMoon: '#5a78b0', haze: 0.0036 }),
  sky: { tones: ['#e8f2ff', '#7aa4e0', '#3f6cb8', '#28509a', '#1c3c80', '#142c66'], moon: '#f4f8ff', clouds: ['#4a78c8', '#2c56a0', '#1c3c7c'] },
  page: { tone: '#24539c', side: '#183a78', print: 'plan', ink: 0.7, size: 2.6 },
  lamp: '#bcd8ff',
  grass: ['#2a5cac', '#1f4a90', '#3468bc'],
  hills: ['#2c60b0', '#1f4a92', '#3a70c4', '#245298'],
  trees: [{ crown: '#2f66b8', inner: '#1f4a90', bark: '#24539c', print: 'plan' }, { crown: '#3a74c8', inner: '#24539c', bark: '#24539c', print: 'plan' }, { crown: '#28589e', inner: '#1c4284', bark: '#24539c', print: 'plan' }],
  flowers: [['#4a84d8', '#e8f2ff', '#2f66b8']],
};

export const WORLDS = {
  shore: SHORE, cover: MEADOW, meadow: MEADOW, woods: WOODS, cut: KRAFT, garden: GARDEN, clouds: CLOUDS,
  violet: between('#6f5cc0', '#40388a', 'stars', '#ffb8dc', '#8a78d0'), teal: between('#2f929a', '#1f5a78', 'folk', '#ffe6a0', '#5a9ab0'), rose: between('#cc4f80', '#7a2c6c', 'slant', '#ffbe5c', '#c06a94'),
  fair: FAIR, night: NIGHT, still: PLAN, blank: BLANK,
} as const satisfies Record<string, World>;
export type Theme = keyof typeof WORLDS;
