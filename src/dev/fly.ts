/**
 * Development only: a bot flies a level to a place and the picture is drawn there.
 * fly.html?level=cave&s=600               position in units
 * fly.html?level=cave&challenge=2&t=1.5   1.5 s into the second challenge
 * fly.html?level=rapids&way=1&s=120       a place in the first secret passage
 * fly.html?level=gallery&show=wall.web&far=45   one look from so far away (see gallery.ts)
 * Extra: quality, fur, wings, hat, neck, bat, live, echo (seconds since an echo), jump (goes there at once,
 * without flying), gentle, dark, mirror, wild, explore (the bot looks for passages), child (it has slow
 * hands), plain (the simple scenery of the gallery)
 */
import { Bot, CHILD } from '../game/bot';
import { Flight, STEP } from '../game/flight';
import { LEVELS } from '../game/levels';
import { DEFAULT_LOOK } from '../game/looks';
import { type ModeId, setUp } from '../game/modes';
import { gapTo, jetAt } from '../game/obstacles';
import { combine } from '../game/perks';
import type { HeroId, LevelDef, LevelId } from '../game/types';
import { modelsOf, sceneryFor } from '../view/scenes';
import { Show } from '../view/show';
import { type QualityLevel, Stage } from '../view/stage';
import { FixedTasks } from './fixed-tasks';
import { GALLERY, PlainScenery, PLACES } from './gallery';

const q = new URLSearchParams(location.search);
const num = (name: string, fallback: number): number => Number(q.get(name) ?? fallback);
const id = q.get('level') ?? 'cave';
const gallery = id === 'gallery';
const mode: ModeId = q.has('mirror') ? 'mirror' : q.has('dark') ? 'dark' : q.has('wild') ? 'wild' : 'normal';
const { level, pace, dark } = setUp(gallery ? GALLERY : (LEVELS[id as LevelId] as LevelDef), mode, q.has('gentle'));
const plain = gallery || q.has('plain');
const stage = new Stage(document.getElementById('c') as HTMLCanvasElement, (q.get('quality') ?? 'high') as QualityLevel, true);
stage.resize(innerWidth, innerHeight);
const missing: string[] = [];
const groups = new Set([...modelsOf(level), ...(plain ? (['cave', 'trees', 'pond', 'town', 'storm', 'hazards'] as const) : [])]);
await Promise.all([
  stage.loadCore(),
  ...[...groups].map((g) =>
    stage.assets.group(g).catch(() => {
      missing.push(g);
    }),
  ),
]);
if (missing.length) console.warn('missing models', missing.join());

const scenery = plain ? (context: ConstructorParameters<typeof PlainScenery>[0]) => new PlainScenery(context) : await sceneryFor(level);

/** Shield and echo of the later game, for pictures: shields=2. */
const perks = combine({ shields: num('shields', 0) });

function build(): { flight: Flight; show: Show } {
  const flight = new Flight(level, new FixedTasks(), 'preview', { pace, perks });
  const began = performance.now();
  const show = new Show(stage, flight, level, {
    look: { ...DEFAULT_LOOK, fur: q.get('fur') ?? DEFAULT_LOOK.fur, wings: q.get('wings') ?? DEFAULT_LOOK.wings, hat: q.get('hat'), neck: q.get('neck') },
    lang: () => 'cs',
    scenery,
    gentle: q.has('gentle'),
    dark,
    ...(q.has('bat') ? { bat: q.get('bat') as HeroId } : {}),
  });
  console.info(`scene built in ${Math.round(performance.now() - began)} ms`);
  return { flight, show };
}
let { flight, show } = build();
stage.sky.phase = num('phase', 0.35);

const options = q.has('child') ? CHILD : { think: 0.3 };
let pilot = new Bot(flight, { ...options, explore: q.has('explore') || q.has('way') });
const waits = new Bot(flight, { think: 9999 });
let frames = 0;

/** One step of the flight and of the picture. */
function step(steer = true): void {
  flight.step(steer ? pilot.next(STEP) : { x: 0, y: 0, dash: false, echo: false, turbo: false });
  stage.tick(STEP);
  for (const e of flight.events.splice(0)) show.handle(e);
  show.update(STEP, 0);
  frames++;
}

/** Puts the hero somewhere at once; nothing on the way there happens. */
function jump(s: number, x = 0, y = 0): void {
  const way = flight.ways[flight.way] as (typeof flight.ways)[number];
  way.first = 0;
  way.section = Math.max(-1, way.path.section(s) - 1);
  way.queue.length = 0;
  Object.assign(flight, { s, x, y, vx: 0, vy: 0, challenge: null, chaser: null, hurt: 0, safe: 0, boost: 0, turbo: 0 });
}

/** Into a secret passage, as if through its door. */
function enter(secret: number): void {
  const door = (flight.ways[0] as (typeof flight.ways)[number]).entities.find((e) => e.kind === 'door' && e.secret === secret);
  if (!door) {
    console.warn(`no door leads into passage ${secret + 1}`);
    return;
  }
  jump(door.s - 30, door.x, door.y);
  for (let i = 0; i < 40; i++) step(false);
  door.hidden = false;
  door.needs = null;
  flight.s = door.s - 1.2;
  flight.x = door.x;
  flight.y = door.y;
  step(false);
}

if (q.has('way') && flight.ways.length > 1 && num('way', 1) > 0) enter(num('way', 1) - 1);
const shown = q.get('show');
const place = PLACES.find((p) => p.name === shown);
if (shown && !place) console.warn(`no look ${shown}; there are ${PLACES.map((p) => p.name).join(' ')}`);
if (place) {
  jump(place.s - num('far', 45) - 14);
  while (flight.s < place.s - num('far', 45)) step(false);
} else if (q.has('jump')) {
  jump(num('s', 0) - 12);
  while (flight.s < num('s', 0)) step(false);
} else {
  const wantedS = num('s', q.has('challenge') ? 1e9 : 0);
  const wantedChallenge = num('challenge', 0);
  let into = 0;
  while (frames < 60 * 900 && !flight.finished) {
    const c = flight.challenge;
    if (c !== null && c.id === wantedChallenge) {
      if (into >= num('t', 1.6)) break;
      if (!c.revealed && into > 0.4) c.revealed = true;
      into += STEP;
      flight.step(waits.next(STEP));
      stage.tick(STEP);
      for (const e of flight.events.splice(0)) show.handle(e);
      show.update(STEP, 0);
      frames++;
    } else if (flight.s < wantedS) step();
    else break;
  }
}
if (q.has('echo')) {
  flight.echoWait = 0;
  for (let i = 0; i < num('echo', 0.6) / STEP; i++) {
    flight.step({ x: 0, y: 0, dash: false, echo: i === 0, turbo: false });
    stage.tick(STEP);
    for (const e of flight.events.splice(0)) show.handle(e);
    show.update(STEP, 0);
  }
}
show.render();
show.render();
const info = stage.renderer.info;
console.info(`post speed=${stage.post.settings.speed.toFixed(2)} dof=${stage.post.settings.dof.toFixed(2)} focus=${stage.post.settings.focus.toFixed(1)} exposure=${stage.post.settings.exposure.toFixed(2)}`);
console.info(`s=${Math.round(flight.s)} calls=${info.render.calls} triangles=${info.render.triangles} programs=${info.programs?.length}`);

/** For the tools: everything needed to look at places one after another. */
const fly = {
  stage,
  places: PLACES,
  get flight() {
    return flight;
  },
  get show() {
    return show;
  },
  step,
  jump,
  enter,
  jetAt,
  gapTo,
  /** Starts the flight anew, as the game does it. */
  again(): void {
    show.dispose();
    ({ flight, show } = build());
    pilot = new Bot(flight, { ...options, explore: q.has('explore') });
  },
};
Object.assign(window, { stage, flight, show, fly });
if (q.has('live')) {
  let last = performance.now();
  let acc = 0;
  const frame = (now: number): void => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      flight.step(pilot.next(STEP));
      for (const e of flight.events.splice(0)) show.handle(e);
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
