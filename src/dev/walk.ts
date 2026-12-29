/**
 * Development only: the bot walks a round to a place and the picture is drawn there.
 * walk.html?round=oak&s=600              position in units
 * walk.html?round=oak&zone=roots&at=40   so far into a part of the round
 * walk.html?round=oak&stop=2&t=1.5       1.5 s into the task at the second stop
 * walk.html?round=oak&way=1              in the first secret hollow
 * Extra: quality, who, live, explore, child, gentle, task (pick, gates, tunnel, chain, hunt, lock), jump (goes there at once, without
 * walking), y (height above the ground there), mode (ground, glide, climb), eye=side|front|top (camera for looking at things)
 */
import { Bot, CHILD, rivalOf } from '../round/bot';
import { Round, STEP } from '../round/round';
import { ROUNDS } from '../round/rounds';
import { type RoundDef, type RoundId, STAND_STILL } from '../round/types';
import { needsOf, roundSceneryFor } from '../view/round/scenes';
import { RoundShow } from '../view/round/show';
import type { ColleagueId } from '../view/round/squirrel';
import { type QualityLevel, Stage } from '../view/stage';
import { FixedTasks } from './fixed-tasks';

const q = new URLSearchParams(location.search);
const num = (name: string, fallback: number): number => Number(q.get(name) ?? fallback);
const def = ROUNDS[(q.get('round') ?? 'oak') as RoundId] as RoundDef;
const stage = new Stage(document.getElementById('c') as HTMLCanvasElement, (q.get('quality') ?? 'high') as QualityLevel, true);
stage.resize(innerWidth, innerHeight);
const needs = needsOf(def);
await Promise.all([
  stage.loadCore(),
  stage.assets.tiles(needs.tiles),
  ...['squirrel', 'mail', 'hunters', 'beasts', 'folkwoods', 'folktown', 'folkpeaks', ...needs.models].map((group) => stage.assets.group(group as Parameters<typeof stage.assets.group>[0]).catch(() => console.warn(`missing models ${group}`))),
]);
if (!stage.assets.has('#squirrel')) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  stage.assets.register('#squirrel', (await new GLTFLoader().loadAsync('/.captures/models/squirrel.glb')).scene);
}
const scenery = await roundSceneryFor(def);

const tasks = new FixedTasks();
const round = new Round(def, tasks, 'preview', { rival: rivalOf(def, new FixedTasks()) });
const began = performance.now();
const show = new RoundShow(stage, round, def, { lang: () => 'cs', scenery, gentle: q.has('gentle'), ...(q.has('who') ? { who: q.get('who') as ColleagueId } : {}) });
console.info(`scene built in ${Math.round(performance.now() - began)} ms`);
if (!q.has('intro')) show.eye.intro = 0;

const bot = new Bot(round, q.has('child') ? CHILD : { think: q.has('live') ? 2.5 : 0.3, explore: q.has('explore') || q.has('way') });
const idle = new Bot(round, { think: 9999 });
let frames = 0;

/** One step of the round and of the picture. */
function step(who: Bot | null = bot): void {
  if (who) who.step();
  else round.step(STAND_STILL);
  stage.tick(STEP);
  for (const event of round.events.splice(0)) show.handle(event);
  show.update(STEP, 0);
  frames++;
}

/** One step without a picture, for the long way to a place. */
function hurry(): void {
  bot.step();
  round.events.length = 0;
  frames++;
}

/** Puts her somewhere at once; nothing on the way there happens. */
function jump(s: number, x = 0, y = 0, mode = 'ground'): void {
  const { body, current, land } = round;
  current.stretch = land.stretch(s) - 1;
  current.stops = current.stops.filter((stop) => stop.s > s);
  Object.assign(body, { s, x, y: land.ground(s) + y, vs: mode === 'glide' ? 12 : 0, vx: 0, vy: 0, mode, on: null });
  if (mode === 'climb') {
    const on = land.near(s).filter((solid) => solid.kind === 'trunk' || solid.rough).sort((a, b) => Math.hypot(a.s - s, a.x - x) - a.halfS - Math.hypot(b.s - s, b.x - x) + b.halfS)[0];
    if (on) Object.assign(body, { on, angle: Math.asin(Math.max(-1, Math.min(1, (x - on.x) / on.halfS))) });
    else body.mode = 'air';
  }
  show.eye.jump();
}

const zone = q.get('zone');
const index = def.stretches.findIndex((stretch) => stretch.zone === zone);
const goal = zone && index >= 0 ? (round.path.starts[index] as number) + num('at', 0) : num('s', q.has('stop') || q.has('way') ? 1e9 : 6);
if (q.has('jump')) {
  jump(goal, num('x', 0), num('y', 0), q.get('mode') ?? 'ground');
  for (let i = 0; i < num('steps', 2); i++) step(null);
} else {
  let into = 0;
  // The pictures begin a little before the place, so that everything has come to rest there.
  const starts = round.ways[0]?.stops.map((stop) => stop.s) ?? [];
  const soon = q.has('stop') ? (starts[num('stop', 1) - 1] as number) - 14 : q.has('way') ? 0 : goal - 26;
  while (frames < 60 * 900 && !round.finished && round.way === 0 && round.body.s < soon) hurry();
  show.eye.jump();
  while (frames < 60 * 900 && !round.finished) {
    const c = round.challenge;
    if (q.has('stop') && c && round.counter.index + 1 === num('stop', 1)) {
      if (into >= num('t', 1.6)) break;
      into += STEP;
      step(idle);
    } else if (q.has('way') && round.way === num('way', 1)) {
      if (round.body.s >= num('s', 20)) break;
      step();
    } else if (round.body.s < goal) step();
    else break;
  }
}

/** Another place for the camera, to look at something. */
function look(): void {
  const from = q.get('eye');
  if (!from) return;
  const { camera } = stage;
  const p = show.hero.root.position;
  const far = num('far', 6);
  const heading = round.path.heading(round.body.s) + (from === 'side' ? Math.PI / 2 : from === 'front' ? 0 : Math.PI);
  camera.clearViewOffset();
  camera.position.set(p.x + Math.sin(heading) * far, p.y + (from === 'top' ? far * 1.6 : num('up', 1.4)), p.z - Math.cos(heading) * far);
  camera.up.set(0, 1, 0);
  camera.lookAt(p.x, p.y + 0.7, p.z);
  camera.updateMatrixWorld();
}
look();
show.render();
show.render();
const { info } = stage.renderer;
console.info(`s=${round.body.s.toFixed(0)} zone=${round.stretch.zone} mode=${round.body.mode} calls=${info.render.calls} triangles=${info.render.triangles} programs=${info.programs?.length}`);

const walk = { stage, round, show, bot, step, jump, look, STEP };
Object.assign(window, { stage, round, show, walk });
if (q.has('live')) {
  let last = performance.now();
  let acc = 0;
  const frame = (now: number): void => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      bot.step();
      for (const event of round.events.splice(0)) show.handle(event);
      acc -= STEP;
    }
    stage.tick(dt);
    show.update(dt, acc / STEP);
    show.render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
(window as unknown as { __ready: boolean }).__ready = true;
