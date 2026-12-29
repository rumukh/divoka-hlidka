/** Calculating on paper: column by column from the ones, what is carried, and pictures of how far one has come. */

import type { ColumnFigure } from '../types';
import { digitsOf } from './digits';
import { range } from './kit';

export interface Work {
  /** What comes into each place from the one on its right. */
  carry: number[];
  /** The whole value of each column, with what has come in. */
  total: number[];
  /** What is written below the line. */
  digit: number[];
}

/** Every column keeps its ones and hands the rest on to the left. */
export function carrying(columns: readonly number[]): Work {
  const work: Work = { carry: [0], total: [], digit: [] };
  columns.forEach((value, at) => {
    const total = value + (work.carry[at] as number);
    work.total.push(total);
    work.digit.push(total % 10);
    work.carry.push(Math.floor(total / 10));
  });
  return work;
}

const digit = (n: number, at: number): number => digitsOf(n)[at] ?? 0;

export const adding = (...terms: readonly number[]): Work => carrying(range(0, Math.max(...terms.map((n) => String(n).length)) - 1).map((at) => terms.reduce((sum, n) => sum + digit(n, at), 0)));
export const multiplying = (n: number, factor: number): Work => carrying(digitsOf(n).map((each) => each * factor));

/**
 * The way it is taught in Czech schools: one asks "7 a kolik je 13?", and the one that was borrowed is added to the
 * lower digit of the next column.
 */
export function subtracting(a: number, b: number): Work {
  const work: Work = { carry: [0], total: [], digit: [] };
  digitsOf(a).forEach((upper, at) => {
    const lower = digit(b, at) + (work.carry[at] as number);
    work.total.push(upper < lower ? upper + 10 : upper);
    work.digit.push((upper - lower + 10) % 10);
    work.carry.push(upper < lower ? 1 : 0);
  });
  return work;
}

/** "Napiš 4", but "Napiš nulu", because it is read aloud as well. */
export const noted = (n: number): string => (n === 0 ? 'nulu' : String(n));

/** The first place from which something is carried on. */
export const firstCarry = ({ carry }: Work): number => carry.findIndex((each) => each > 0) - 1;

/** A calculation of which only the first \`done\` columns have been worked out, or all of them. */
export function onPaper(sign: ColumnFigure['sign'], rows: readonly number[], work: Work, done?: number, mark?: number): ColumnFigure {
  const size = Math.max(...rows.map((n) => String(n).length));
  const small = range(0, Math.min(size - 1, done ?? size)).reverse().map((at) => work.carry[at] || ' ').join('').trimStart();
  const last = work.carry[work.carry.length - 1] as number;
  const result = done === undefined ? `${sign !== '−' && last ? last : ''}${work.digit.slice().reverse().join('')}`.replace(/^0+(?=\d)/, '') : work.digit.slice(0, done).reverse().join('');
  return { kind: 'column', sign, rows: rows.map(String), ...(result === '' ? {} : { result }), ...(small === '' ? {} : { carry: small }), ...(mark === undefined ? {} : { mark }) };
}

/** Before anything has been worked out. */
export const onlyRows = (sign: ColumnFigure['sign'], rows: readonly number[], result?: number, mark?: number): ColumnFigure => ({
  kind: 'column',
  sign,
  rows: rows.map(String),
  result: result === undefined ? '?' : String(result),
  ...(mark === undefined ? {} : { mark }),
});
