import type { LevelDef, Section } from '../types';
import { action, bugs, door, gem, helix, rings, slalom, task, trail } from './kit';
import { LIBRARY_SECRETS, LIBRARY_TASKS } from './kit-library';

const TASKS = LIBRARY_TASKS.blot;

/** Provisional: a way with a little of everything, until the real one is built. */
const part = (i: number): Section =>
  action(
    'roofs',
    560,
    { width: 11, height: 6, turn: i % 2 ? 40 : -40, rise: i % 2 ? 4 : -4 },
    slalom(60, 4, 38, { look: 'chimney', radius: 1.5, top: 2.6, x: 3, lane: 3.8 }),
    bugs('circle', 113, 6, 0, 0.2, 2.3),
    bugs('vee', 200, 7, 1, 0.4, 2.2),
    ...(i < 3 ? [gem(230, i % 2 ? 6 : -6, 2)] : []),
    ...(i === 3 ? [door(260, 4, 0)] : []),
    trail([[222, 0, 0], [294, -3.6, 0.4], [366, 0, 0]]),
    bugs('snake', 262, 9, 0, 1, 3.6),
    rings([[330, 0, 0]]),
    helix(420, 14, 3.2),
    bugs('wave', 460, 11, 0, 0, 4.4),
  );

export const BLOT: LevelDef = {
  id: 'blot',
  chapter: 'library',
  name: { cs: 'Kaňkovo doupě', en: 'Kaňka’s Den' },
  motto: { cs: 'Tady končí každé ukradené písmeno.', en: 'This is where every stolen letter ends up.' },
  music: 'library',
  par: 18000,
  swift: 999,
  ambience: 'amb_town',
  skills: ['spell.second', 'spell.letters', 'grammar.kinds', 'read.facts', 'read.whole'],
  start: { x: 0, y: 58, z: 0 },
  sections: [
    part(0),
    task('roofs', TASKS[0]),
    part(1),
    task('roofs', TASKS[1]),
    part(2),
    task('roofs', TASKS[2]),
    part(3),
    task('roofs', [TASKS[3], TASKS[4]]),
    part(4),
    task('roofs', TASKS[5]),
    part(5),
    task('roofs', TASKS[6]),
    part(6),
    task('roofs', TASKS[7]),
    part(7),
    task('roofs', TASKS[8]),
    action('roofs', 260, { width: 11, height: 6 }, rings([[60, 0, 0], [140, 0, 0]]), helix(80, 20, 3)),
  ],
  secrets: [{ theme: 'cellar', sections: [action('burrow', 260, { width: 8, height: 5 }, helix(40, 20, 3)), task('burrow', LIBRARY_SECRETS.blot), action('burrow', 200, { width: 8, height: 5 }, helix(40, 14, 3))] }],
};
