/**
 * Flies all flights with the bot, without pictures, and prints what a script writer wants to know:
 * length, seconds in the air, crashes of a careful pilot and of slow hands, and fitting numbers for
 * `par` and `swift`. At the end: how long one run through the world takes.
 *   node tools/world.mjs [cave,rapids] [--think 20]
 */
import { createServer } from 'vite';

const args = process.argv.slice(2);
const only = args[0] && !args[0].startsWith('--') ? args[0].split(',') : null;
const at = args.indexOf('--think');
/** Seconds a child needs for one task, with reading. */
const think = at >= 0 ? Number(args[at + 1]) : 20;

// Only as a loader for TypeScript: nothing to serve, to watch or to look for.
const server = await createServer({ configFile: false, server: { middlewareMode: true, watch: null, ws: false }, optimizeDeps: { noDiscovery: true, entries: [] }, appType: 'custom', logLevel: 'error' });
const load = (path) => server.ssrLoadModule(path);
const { Flight, STEP } = await load('/src/game/flight.ts');
const { Bot, CHILD } = await load('/src/game/bot.ts');
const { LEVELS } = await load('/src/game/levels/index.ts');
const { FixedTasks } = await load('/src/dev/fixed-tasks.ts');

function fly(level, seed, options) {
  const flight = new Flight(level, new FixedTasks(), seed);
  const bot = new Bot(flight, options);
  for (let i = 0; i < 60 * 1800 && !flight.finished; i++) {
    flight.step(bot.next(STEP));
    flight.events.length = 0;
  }
  return { ...flight.result(), finished: flight.finished, length: flight.path.length };
}
const mean = (list, value) => list.reduce((sum, x) => sum + value(x), 0) / list.length;
const seeds = ['a', 'b', 'c'];
const pad = (value, n) => String(value).padStart(n);

console.log('flight    length tasks   air | careful: crashes  bugs  near pass | child: crashes (each)   bugs medal | par now -> fits   swift now -> fits | secrets');
let air = 0;
let tasks = 0;
for (const [id, level] of Object.entries(LEVELS)) {
  if (only && !only.includes(id)) continue;
  const careful = seeds.map((seed) => fly(level, seed, { think: 20 }));
  const child = [...seeds, 'd'].map((seed) => fly(level, seed, CHILD));
  const explorer = fly(level, 'a', { explore: true });
  const hits = (r) => r.crashes + r.stings;
  const par = Math.floor(Math.min(...careful.map((r) => r.points)) / 0.92 / 50) * 50;
  const swift = Math.round(mean(careful, (r) => r.air));
  air += swift;
  tasks += careful[0].answers;
  console.log(
    `${id.padEnd(9)}${pad(careful[0].length, 6)} ${pad(careful[0].answers, 5)} ${pad(swift, 5)} | ${pad(mean(careful, hits).toFixed(1), 16)} ${pad(Math.round(mean(careful, (r) => (100 * r.bugs) / r.bugsTotal)), 4)}% ${pad(Math.round(mean(careful, (r) => r.near)), 5)} ${pad(Math.round(mean(careful, (r) => r.passes)), 4)} | ${pad(mean(child, hits).toFixed(1), 14)} (${child.map(hits).join(' ')})`.padEnd(108) +
      `${pad(Math.round(mean(child, (r) => (100 * r.bugs) / r.bugsTotal)), 3)}% ${mean(child, (r) => r.medal).toFixed(1)} | ${pad(level.par, 6)} -> ${pad(par, 6)}   ${pad(level.swift, 4)} -> ${pad(swift, 4)} | ${explorer.secrets.length}/${level.secrets?.length ?? 0}${careful.every((r) => r.finished) ? '' : '  NOT FINISHED'}`,
  );
}
console.log(`\nIn the air ${(air / 60).toFixed(0)} min, ${tasks} tasks with ${think} s each ${((tasks * think) / 60).toFixed(0)} min, together ${((air + tasks * think) / 60).toFixed(0)} min without lessons, story and menus.`);
await server.close();
