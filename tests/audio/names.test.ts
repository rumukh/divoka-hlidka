import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, it } from 'vitest';

import manifest from '../../src/audio/manifest.json';

// An unknown name is silent on purpose, so nobody would notice.
it('has every sound that the code asks for by name', () => {
  const have = new Set(Object.keys(manifest.sfx).flatMap((id) => [id, id.replace(/_[a-e]$/, '')]));
  const missing = new Set<string>();
  for (const file of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
    if (!file.endsWith('.ts')) continue;
    // `hero.play` is a gesture, not a sound.
    for (const [, id] of readFileSync(join('src', file), 'utf8').matchAll(/(?:\bsound|(?<!\bhero|\bbody)\.play)\(\s*'([a-z0-9_]+)'/g)) {
      if (!have.has(id as string)) missing.add(`${id} in ${file}`);
    }
  }
  expect([...missing]).toEqual([]);
});
