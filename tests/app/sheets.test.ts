import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * All stylesheets share one space of names. When the number pad got the state `stick`, the rules for the on-screen stick of world 2 made
 * it invisible, and the button that deletes a player had the same trouble with `danger`.
 */

const files = (ending: string): string[] =>
  readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith(ending))
    .map((name) => join('src', name));

/** The selectors of a sheet, one by one, also those inside of `@media`. */
function selectors(path: string): string[] {
  const text = readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@keyframes [\w-]+ \{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
    .replace(/@media[^{]*\{/g, '');
  // A comma inside of `:is(...)` does not part two selectors.
  return [...text.matchAll(/([^{}]+)\{[^{}]*\}/g)].flatMap(([, list]) => (list as string).split(/,(?![^(]*\))/).map((s) => s.trim()));
}

/** Names that the code gives to something: as its first class, and as one more (`tip panel`, `classList.add('on')`). */
function given(paths: readonly string[]): { first: Set<string>; more: Set<string> } {
  const first = new Set<string>();
  const more = new Set<string>();
  const names = (text: string): string[] => text.split(/[^\w-]+/).filter((name) => /^[a-z]/.test(name));
  for (const path of paths) {
    const code = readFileSync(path, 'utf8');
    for (const [, plain, template] of code.matchAll(/class(?:Name)?(?::| =) (?:'([^']*)'|`((?:\$\{[^}]*\}|[^`])*)`)/g)) {
      // Whatever a condition puts at the front is a first class, too: `${small ? 'nook' : 'btn'} dot`.
      const front = /^\$\{([^}]*)\}/.exec(template ?? '')?.[1];
      const all = names(plain ?? (template as string).replace(/\$\{([^}]*)\}/g, (_, inside: string) => [...inside.matchAll(/'([^']*)'/g)].map((m) => ` ${m[1]} `).join('')));
      const heads = front === undefined ? 1 : [...front.matchAll(/'([^']+)'/g)].length;
      all.forEach((name, i) => (i < heads ? first : more).add(name));
    }
    for (const [, list] of code.matchAll(/classList\.\w+\(([^;]*?)\)/g)) for (const [, name] of (list as string).matchAll(/'([a-z][\w-]*)'/g)) more.add(name as string);
  }
  return { first, more };
}

const world2 = (path: string): boolean => /^(post|round)-/.test(basename(path));

describe('the names in the stylesheets', () => {
  it('mean one thing: what stands alone is not a state of something else as well', () => {
    const { first, more } = given(files('.ts'));
    const alone = new Set(files('.css').flatMap(selectors).flatMap((s) => /^\.([\w-]+)$/.exec(s)?.[1] ?? []));
    // These are looks that many things share.
    const shared = new Set(['panel', 'fields', 'loading']);
    expect([...alone].filter((name) => first.has(name) && more.has(name) && !shared.has(name))).toEqual([]);
  });

  it('of world 2 do not reach into world 1', () => {
    const { first, more } = given(files('.ts').filter((path) => !world2(path)));
    const reach = (selector: string): boolean => {
      const names = [...selector.replace(/:not\([^)]*\)/g, '').matchAll(/\.([\w-]+)/g)].map(([, name]) => name as string);
      return names.every((name) => first.has(name) || more.has(name));
    };
    expect(files('.css').filter(world2).flatMap(selectors).filter(reach)).toEqual([]);
  });
});
