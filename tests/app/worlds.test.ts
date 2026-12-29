import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { expect, it } from 'vitest';

/** The game starts with world 1. Whatever belongs to world 2 is loaded only by those who go there. */

/**
 * Modules of world 2 that are too heavy for the start. Its lists of badges, looks and colleagues are light and belong to the saved game, and
 * the door to it stands on the title of world 1.
 */
const HEAVY = /^src\/(round\/(round|bot|body|counter|land|foes|dangers)\.|view\/round\/|ui\/(round-|post-(?!door))|app\/(post-(?!host)))/;

/** What a file imports at once: neither types alone, nor what it asks for later. */
function importsOf(file: string): string[] {
  const source = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
  return [...source.matchAll(/^(?:import|export)\s+(?!type\b)(?:([^'";]*?)\s+from\s+)?'([^']+)'/gm)]
    .filter(([, names]) => !names || !/^\{[^}]*\}$/.test(names) || names.slice(1, -1).split(',').some((name) => name.trim() && !name.trim().startsWith('type ')))
    .map(([, , from]) => from as string)
    .filter((from) => from.startsWith('.'))
    .map((from) => normalize(join(dirname(file), from)).replaceAll('\\', '/'))
    .map((path) => [path, `${path}.ts`, `${path}/index.ts`].find((each) => /\.\w+$/.test(each) && existsSync(each)) ?? path);
}

/** Every file that is loaded with one of these, and through whom. */
function graph(from: readonly string[]): Map<string, string> {
  const through = new Map<string, string>(from.map((file) => [file, '']));
  for (const [file] of through) if (file.endsWith('.ts')) for (const next of importsOf(file)) if (!through.has(next)) through.set(next, file);
  return through;
}

it('loads nothing heavy of world 2 at the start', () => {
  const start = graph(['src/main.ts', 'src/app/game.ts']);
  expect(start.size).toBeGreaterThan(80);
  const heavy = [...start].filter(([file]) => HEAVY.test(file)).map(([file, by]) => `${file} (${by})`);
  expect(heavy).toEqual([]);
  expect([...start.keys()].filter((file) => /content\/voice-lines-(?!cave|pond|town|storm|library)/.test(file))).toEqual([]);
});

it('finds them in world 2', () => {
  const world = graph(['src/app/post-world.ts']);
  for (const file of ['src/round/round.ts', 'src/view/round/show.ts', 'src/ui/round-hud.ts']) expect([...world.keys()]).toContain(file);
});
