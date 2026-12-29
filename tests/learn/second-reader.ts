/** The answers of the second reader, who has not seen ours: see tools/czech/blind.mjs. */

import { readFileSync } from 'node:fs';

interface Reader {
  /** Which version of a page was read. */
  versions: Record<string, string>;
  answers: Record<string, string | string[]>;
}
export const READER = JSON.parse(readFileSync(new URL('second-reader.json', import.meta.url), 'utf8')) as Reader;

export const knows = (id: string): boolean => id in READER.answers;
export function reader(id: string): string | string[] {
  const answer = READER.answers[id];
  if (answer === undefined) throw new Error(`the second reader has not answered "${id}": run tools/czech/blind.mjs`);
  return answer;
}
/** Answers that are one word or one line. */
export const readerSays = (id: string): string => reader(id) as string;
/** All answers of one kind, such as `forms/…`. */
export const readerOn = (kind: string): [name: string, answer: string | string[]][] => Object.entries(READER.answers).flatMap(([id, answer]) => (id.startsWith(`${kind}/`) ? [[id.slice(kind.length + 1), answer] as [string, string | string[]]] : []));
