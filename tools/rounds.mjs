/**
 * Walks all rounds of world 2 with the bot, without pictures, and prints what a script writer wants to know: length, time on the move,
 * blows, nets and falls of a careful runner and of slow hands, what an explorer finds, and fitting numbers for `par` and `swift`.
 *   node tools/rounds.mjs [oak,brook] [--think 20] [--trace careful|child|explorer] [--zone thicket]
 * `--trace` prints the way of that bot four times a second and everything that happens, if wanted only in one part of the round.
 */
import { createServer } from 'vite';

const args = process.argv.slice(2);
const only = args[0] && !args[0].startsWith('--') ? args[0].split(',') : null;
const at = args.indexOf('--think');
/** Seconds a child needs for one task, with reading. */
const think = at >= 0 ? Number(args[at + 1]) : 20;
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const trace = option('--trace');
const onlyZone = option('--zone');

// Only as a loader for TypeScript: nothing to serve, to watch or to look for.
const server = await createServer({ configFile: false, server: { middlewareMode: true, watch: null, ws: false }, optimizeDeps: { noDiscovery: true, entries: [] }, appType: 'custom', logLevel: 'error' });
const load = (path) => server.ssrLoadModule(path);
const { Round, STEP } = await load('/src/round/round.ts');
const { Bot, CHILD, rivalOf } = await load('/src/round/bot.ts');
const { ROUNDS } = await load('/src/round/rounds/index.ts');
const { FixedTasks } = await load('/src/dev/fixed-tasks.ts');

function walk(def, seed, options, loud = false) {
  const round = new Round(def, new FixedTasks(), seed, { rival: rivalOf(def, new FixedTasks()) });
  const bot = new Bot(round, options);
  const zones = [];
  const troubles = [];
  for (let i = 0; i < 60 * 1500 && !round.finished; i++) {
    bot.step();
    for (const event of round.events.splice(0)) {
      if (event.type === 'section') zones.push([event.zone, round.air]);
      if (['fall', 'bump', 'caught'].includes(event.type)) troubles.push(`${event.type} ${event.look ?? event.by} at ${Math.round(round.body.s)} (${round.stretch.zone} ${Math.round(round.body.s - round.path.starts[round.land.stretch(round.body.s)])})`);
      if (loud && (!onlyZone || round.stretch.zone === onlyZone) && ['letter', 'stamp', 'seen', 'caught', 'fall', 'bump', 'stop', 'door', 'signal', 'race', 'chase'].includes(event.type)) console.log(`   ${round.time.toFixed(1)}`, JSON.stringify(event));
    }
    if (loud && i % 15 === 0 && (!onlyZone || round.stretch.zone === onlyZone)) {
      const { body, way } = round;
      const mark = bot.routes[way][bot.next[way]];
      console.log(`${round.time.toFixed(1).padStart(6)} ${round.stretch.zone.padEnd(9)} ${body.mode.padEnd(6)} s ${body.s.toFixed(1)} (${(body.s - round.path.starts[round.land.stretch(body.s)]).toFixed(1)}) x ${body.x.toFixed(1)} y ${body.y.toFixed(1)}  -> ${mark ? `${mark.s.toFixed(1)} ${mark.x.toFixed(1)} ${(mark.y - 0.7).toFixed(1)}` : 'end'}`);
    }
  }
  const { land, items } = round.ways[0];
  const left = items.filter((item) => item.alive && (item.kind === 'letter' || item.kind === 'stamp')).map((item) => `${item.kind} ${land.stretches[land.stretch(item.s)].zone} ${(item.s - land.path.starts[land.stretch(item.s)]).toFixed(0)}`);
  return { ...round.result(), left, finished: round.finished, where: round.body, length: round.ways[0].land.path.length, skipped: bot.skipped, zones, troubles, stamps_all: round.ways[0].items.filter((item) => item.kind === 'stamp').length };
}
/** The same trouble at the same place only once, with its number. */
function grouped(list) {
  const counts = new Map();
  for (const text of list) counts.set(text, (counts.get(text) ?? 0) + 1);
  return [...counts].slice(0, 14).map(([text, n]) => (n > 1 ? `${text} (${n} times)` : text)).join('; ');
}
/** Marks that lie together as one: the first, the last and how many. */
function clusters(marks) {
  const all = [];
  for (const mark of marks) {
    const last = all.at(-1);
    if (last && Math.abs(mark.s - last.at(-1).s) < 8) last.push(mark);
    else all.push([mark]);
  }
  const show = (m) => `${m.s.toFixed(0)}|${m.x.toFixed(1)}|${(m.y - 0.7).toFixed(1)}`;
  return all.slice(0, 16).map((group) => (group.length > 1 ? `${show(group[0])} … ${show(group.at(-1))} (${group.length})` : show(group[0]))).join('   ');
}
/** The nuts have to lie in the order in which one comes to them. */
function backwards(round) {
  const nuts = round.ways[0].items.filter((item) => item.kind === 'nut' && !item.side).sort((a, b) => a.id - b.id);
  return nuts.filter((nut, i) => i > 0 && nut.s < nuts[i - 1].s - 9).map((nut) => `${round.land.stretches[round.land.stretch(nut.s)].zone} ${(nut.s - round.land.path.starts[round.land.stretch(nut.s)]).toFixed(0)}`);
}
const mean = (list, value) => list.reduce((sum, x) => sum + value(x), 0) / list.length;
const pad = (value, n) => String(value).padStart(n);

let air = 0;
let tasks = 0;
for (const [id, def] of Object.entries(ROUNDS)) {
  if (only && !only.includes(id)) continue;
  if (trace) {
    walk(def, 'a', trace === 'child' ? CHILD : { think: 1, explore: trace === 'explorer' }, true);
    continue;
  }
  const back = backwards(new Round(def, new FixedTasks(), 'a'));
  if (back.length > 0) console.log(`\nThe trail goes back at: ${back.join(', ')}`);
  const careful = ['a', 'b'].map((seed) => walk(def, seed, { think }));
  const child = ['a', 'b', 'c'].map((seed) => walk(def, seed, CHILD));
  const explorer = walk(def, 'a', { explore: true, think: 1 });
  const par = Math.floor(Math.min(...careful.map((r) => r.points)) / 0.92 / 50) * 50;
  const swift = Math.round(mean(careful, (r) => r.air));
  air += swift;
  tasks += careful[0].answers;
  const hits = (r) => `${r.bumps}/${r.caught}/${r.falls}`;
  console.log(`\n${id}: ${Math.round(careful[0].length)} units, ${careful[0].answers} tasks, ${swift} s on the move${careful.every((r) => r.finished) ? '' : `  NOT FINISHED at ${careful.map((r) => r.where.s.toFixed(0))}`}`);
  console.log(`  bumps/nets/falls  careful ${careful.map(hits).join(' ')}   child ${child.map(hits).join(' ')}   medals of the child ${child.map((r) => r.medal).join(' ')}`);
  console.log(`  par ${def.par} -> ${par}   swift ${def.swift} -> ${swift}   glided ${careful[0].glided} (farthest ${careful[0].farthest}), climbed ${careful[0].climbed}`);
  console.log(`  explorer: letters ${explorer.letters}/${explorer.lettersAll}, stamps ${explorer.stamps}/${explorer.stamps_all}, hollows ${explorer.secrets.length}/${def.secrets?.length ?? 0}${explorer.finished ? '' : '  NOT FINISHED'}${explorer.left.length > 0 ? `  left behind: ${explorer.left.join(', ')}` : ''}`);
  for (const [who, r] of [['careful', careful[0]], ['explorer', explorer]]) if (r.skipped.length > 0) console.log(`  marks ${who} could not reach: ${clusters(r.skipped)}`);
  if (careful[0].troubles.length > 0) console.log(`  careful: ${grouped(careful[0].troubles)}`);
  console.log(`  child: ${grouped(child[0].troubles) || 'nothing'}`);
  console.log(`  parts: ${careful[0].zones.map(([zone, t], i, all) => `${zone} ${Math.round((all[i + 1]?.[1] ?? careful[0].air) - t)}`).join(', ')}`);
}
console.log(`\nOn the move ${(air / 60).toFixed(0)} min, ${tasks} tasks with ${think} s each ${((tasks * think) / 60).toFixed(0)} min, together ${((air + tasks * think) / 60).toFixed(0)} min without lessons, story and menus.`);
await server.close();
