import type { Mood } from '../scenery';
import type { PageLook } from './paper-kit';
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
  mood: mood({ ambientTop: '#6a62b0', ambientBottom: '#3c2c58', moon: '#ffe4d0', hazeLow: '#9464b4', hazeHigh: '#2c2868', hazeMoon: '#a07a80', haze: 0.0042 }),
  sky: { tones: ['#ffe2c0', '#f2aab8', '#ba7ac2', '#7a56ae', '#4a3a8e', '#28225e'], moon: '#fff0d0', clouds: ['#c48cce', '#7c5cb2', '#443884'] },
  page: { tone: '#5c4a96', side: '#3a3070', print: 'dots', ink: 0.16, size: 1.4 },
  lamp: '#ffc890',
  grass: ['#6a9a4c', '#4a7a5c', '#94b858', '#3c5c6c', '#b4cc6a'],
  hills: ['#5a489a', '#7c5cb0', '#40388a', '#9a74c4', '#4a6a7c'],
  trees: [{ crown: '#a8cc5c', inner: '#64944c', bark: '#5a3a6a', print: 'veins' }, { crown: '#f0a0c4', inner: '#b8648c', bark: '#5a3a6a', print: 'folk' }, { crown: '#e8dcf4', inner: '#a88cd0', bark: '#5a3a6a', print: 'dots' }],
};

const CLOUDS: World = {
  ...MEADOW,
  mood: mood({ ambientTop: '#7a92dc', ambientBottom: '#5a5a9c', moon: '#fff0e0', moonPower: 0.95, hazeLow: '#a89cdc', hazeHigh: '#3c5cae', hazeMoon: '#a8806c', haze: 0.0036 }),
  sky: { tones: ['#fff2d2', '#ffcab2', '#f29caa', '#9e88ce', '#5e7aca', '#2c4c9e'], moon: '#fff4d8', clouds: ['#ffd2c2', '#a8aae2', '#5c82ce'] },
  page: { tone: '#4066b8', side: '#2a4a90', print: 'waves', ink: 0.3, size: 2.4 },
  lamp: '#ffd8b0',
  grass: ['#c8d4f4', '#94a8e4', '#f0e4f0', '#7a90d8', '#ffd8cc'],
  hills: ['#8aa0e0', '#c0ccf4', '#6a84d0', '#e8d8f0', '#ffc8bc'],
  trees: [{ crown: '#ffffff', inner: '#c8d4f4', bark: '#94a8e4', print: 'waves' }],
};

const FAIR: World = {
  ...MEADOW,
  mood: mood({ ambientTop: '#8a4a9c', ambientBottom: '#4a2448', moon: '#ffe0b0', hazeLow: '#b0407c', hazeHigh: '#401c68', hazeMoon: '#a0703c', haze: 0.004 }),
  sky: { tones: ['#ffe8a4', '#ffb25c', '#ea5c7c', '#b23c8c', '#6c2c86', '#3a1a62'], moon: '#ffeeb0', clouds: ['#da4c84', '#8a2e82', '#48206a'], rays: 1 },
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
  mood: mood({ ambientTop: '#a8b4d8', ambientBottom: '#8a8ca4', moon: '#fff4e0', moonPower: 0.9, hazeLow: '#aab4d0', hazeHigh: '#5a6a98', hazeMoon: '#6a6048', haze: 0.0028, exposure: 1 }),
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

export const WORLDS = {
  shore: SHORE, cover: MEADOW, meadow: MEADOW, woods: WOODS, cut: KRAFT, garden: GARDEN, clouds: CLOUDS, turn: CLOUDS, fair: FAIR, night: NIGHT, leafing: NIGHT, still: NIGHT, blank: BLANK,
} as const satisfies Record<string, World>;
export type Theme = keyof typeof WORLDS;
