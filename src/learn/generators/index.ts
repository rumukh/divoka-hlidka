/** One generator for each skill. */

import type { Generator, SkillId } from '../types';
import { addsub } from './calc-addsub';
import { muldiv } from './calc-muldiv';
import { order } from './calc-order';
import { more } from './compare-more';
import { timesMore } from './compare-times';
import { which } from './compare-which';
import { chart } from './data-chart';
import { cubes } from './geometry-cubes';
import { grid } from './geometry-grid';
import { numberLine } from './geometry-line';
import { shapes } from './geometry-shapes';
import { symmetry } from './geometry-symmetry';
import { partOf } from './parts-of';
import { picture } from './parts-picture';
import { figurePattern } from './pattern-figure';
import { kinds } from './kinds';
import { sequence } from './pattern-sequence';
import { facts, whole } from './read';
import { first, letters, second } from './spell';
import { share } from './story-share';
import { steps } from './story-steps';
import { length } from './units-length';
import { mass } from './units-mass';
import { time } from './units-time';
import { box } from './unknown-box';
import { think } from './unknown-think';
import { family, meaning } from './words';

export const GENERATORS: Record<SkillId, Generator> = {
  'calc.addsub': addsub,
  'calc.muldiv': muldiv,
  'calc.order': order,
  'unknown.box': box,
  'unknown.think': think,
  'compare.more': more,
  'compare.times': timesMore,
  'compare.which': which,
  'parts.picture': picture,
  'parts.of': partOf,
  'story.steps': steps,
  'story.share': share,
  'pattern.sequence': sequence,
  'pattern.figure': figurePattern,
  'units.time': time,
  'units.length': length,
  'units.mass': mass,
  'geometry.shapes': shapes,
  'geometry.symmetry': symmetry,
  'geometry.grid': grid,
  'geometry.cubes': cubes,
  'geometry.line': numberLine,
  'data.chart': chart,
  'spell.first': first,
  'spell.second': second,
  'spell.letters': letters,
  'words.family': family,
  'words.meaning': meaning,
  'grammar.kinds': kinds,
  'read.facts': facts,
  'read.whole': whole,
};
