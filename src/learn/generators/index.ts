/** One generator for each skill. */

import type { Generator, SkillId } from '../types';
import { addsub } from './calc-addsub';
import { muldiv } from './calc-muldiv';
import { order } from './calc-order';
import { capitals } from './capitals';
import { more } from './compare-more';
import { timesMore } from './compare-times';
import { which } from './compare-which';
import { chart } from './data-chart';
import { cubes } from './geometry-cubes';
import { grid } from './geometry-grid';
import { numberLine } from './geometry-line';
import { lines } from './geometry-lines';
import { perimeter } from './geometry-perimeter';
import { shapes } from './geometry-shapes';
import { symmetry } from './geometry-symmetry';
import { nouns } from './nouns';
import { compare } from './number-compare';
import { place } from './number-place';
import { round } from './number-round';
import { partOf } from './parts-of';
import { picture } from './parts-picture';
import { figurePattern } from './pattern-figure';
import { kinds } from './kinds';
import { sequence } from './pattern-sequence';
import { facts, whole } from './read';
import { sentences } from './sentences';
import { first, letters, second } from './spell';
import { price } from './story-price';
import { share } from './story-share';
import { steps } from './story-steps';
import { length } from './units-length';
import { mass } from './units-mass';
import { plan } from './units-plan';
import { time } from './units-time';
import { box } from './unknown-box';
import { think } from './unknown-think';
import { verbs } from './verbs';
import { family, meaning } from './words';
import { columns } from './written-add';
import { quotient } from './written-divide';
import { product } from './written-times';

export const GENERATORS: Record<SkillId, Generator> = {
  'calc.addsub': addsub,
  'calc.muldiv': muldiv,
  'calc.order': order,
  'number.place': place,
  'number.compare': compare,
  'number.round': round,
  'written.add': columns,
  'written.times': product,
  'written.divide': quotient,
  'unknown.box': box,
  'unknown.think': think,
  'compare.more': more,
  'compare.times': timesMore,
  'compare.which': which,
  'parts.picture': picture,
  'parts.of': partOf,
  'story.steps': steps,
  'story.share': share,
  'story.price': price,
  'pattern.sequence': sequence,
  'pattern.figure': figurePattern,
  'units.time': time,
  'units.length': length,
  'units.mass': mass,
  'units.plan': plan,
  'geometry.shapes': shapes,
  'geometry.symmetry': symmetry,
  'geometry.grid': grid,
  'geometry.cubes': cubes,
  'geometry.line': numberLine,
  'geometry.perimeter': perimeter,
  'geometry.lines': lines,
  'data.chart': chart,
  'spell.first': first,
  'spell.second': second,
  'spell.letters': letters,
  'spell.capitals': capitals,
  'words.family': family,
  'words.meaning': meaning,
  'grammar.kinds': kinds,
  'grammar.noun': nouns,
  'grammar.verb': verbs,
  'grammar.sentence': sentences,
  'read.facts': facts,
  'read.whole': whole,
};
