import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from 'vitest';

/**
 * `projectionMatrix * viewMatrix * w` multiplies the two matrices first. Far from the origin, at the end of a level, so many digits are
 * lost that way that the writing on a sign flickers with the board behind it.
 */
test('every shader takes a place through one matrix after the other', () => {
  const wrong = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.ts') && /projectionMatrix\s*\*\s*viewMatrix/.test(readFileSync(join('src', file), 'utf8')));
  expect(wrong).toEqual([]);
});
