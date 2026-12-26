/**
 * Development only: a bot flies a level to a place and the picture is drawn there.
 * fly.html?level=cave&s=600           position in units
 * fly.html?level=cave&challenge=2&t=1.5   1.5 s into the second challenge
 * Extra: quality, fur, wings, hat, live, echo (seconds since an echo)
 */
import { Bot } from '../game/bot';
import { Flight, STEP } from '../game/flight';
import { LEVELS } from '../game/levels';
import { DEFAULT_LOOK } from '../game/looks';
import type { LevelDef, LevelId } from '../game/types';
import { MODELS, sceneryOf } from '../view/scenes';
import { Show } from '../view/show';
import { type QualityLevel, Stage } from '../view/stage';
import { FixedTasks } from './fixed-tasks';

const q = new URLSearchParams(location.search);
const num = (name: string, fallback: number): number => Number(q.get(name) ?? fallback);
const id = (q.get('level') ?? 'cave') as LevelId;
const level = LEVELS[id] as LevelDef;
const stage = new Stage(document.getElementById('c') as HTMLCanvasElement, (q.get('quality') ?? 'high') as QualityLevel, true);
stage.resize(innerWidth, innerHeight);
const missing: string[] = [];
await Promise.all([
  stage.loadCore(),
  ...MODELS[level.chapter].map((g) =>
    stage.assets.group(g).catch(() => {
      missing.push(g);
    }),
  ),
]);
if (missing.length) {
  console.warn('missing models', missing.join());
  const { CylinderGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial } = await import('three');
  const shapes: Record<string, [string, number, number, boolean]> = {
    stalactite_a: ['rock', 7, 1.2, true], stalactite_b: ['rock', 11, 1.5, true], stalactite_c: ['rock', 16, 1.8, true],
    stalagmite_a: ['rock', 4, 1.2, false], stalagmite_b: ['rock', 7, 1.6, false], stalagmite_c: ['rock', 11, 2, false],
    pillar_a: ['rock', 28, 2.2, false], pillar_b: ['rock', 28, 2.2, false],
    crystal_a: ['crystal', 3, 0.8, false], crystal_b: ['crystal', 5.5, 1.1, false], crystal_c: ['crystal', 9, 1.2, false], crystal_d: ['crystal', 1.3, 0.4, false],
    mushroom_a: ['cap', 5.5, 1, false], mushroom_b: ['cap', 3.5, 1, false], rock_a: ['rock', 2, 1.5, false], rock_b: ['rock', 2, 1.5, false], rock_c: ['rock', 2, 1.5, false], rock_d: ['rock', 2, 1.5, false],
    bathouse_a: ['wood', 5, 1.4, true], bathouse_b: ['wood', 5, 1.4, true], bathouse_c: ['wood', 5, 1.4, true], lantern_a: ['glow', 1.2, 0.3, true], ropebridge: ['wood', 0.4, 6, false],
    spruce_lod: ['skin', 26, 4, false], oak_lod: ['skin', 22, 7, false], birch_lod: ['skin', 18, 4, false], linden_lod: ['skin', 16, 5, false], spruce_far: ['skin', 22, 4, false], round_far: ['skin', 16, 5, false],
  };
  for (const [name, [material, height, radius, hang]] of Object.entries(shapes)) {
    if (stage.assets.has(name)) continue;
    const g = new CylinderGeometry(hang ? radius : radius * 0.12, hang ? 0.05 : radius, height, 9, 3);
    g.translate(0, hang ? -height / 2 : height / 2, 0);
    g.setAttribute('color', new Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(0.55), 3));
    const m = new MeshBasicMaterial();
    m.name = material;
    stage.assets.register(name, new Mesh(g, m));
  }
}
const scenery = await sceneryOf(level.chapter);
const flight = new Flight(level, new FixedTasks(), 'preview');
const began = performance.now();
const show = new Show(stage, flight, level, {
  look: { ...DEFAULT_LOOK, fur: q.get('fur') ?? DEFAULT_LOOK.fur, wings: q.get('wings') ?? DEFAULT_LOOK.wings, hat: q.get('hat'), neck: q.get('neck') },
  lang: () => 'cs',
  scenery,
  gentle: false,
});
console.info(`scene built in ${Math.round(performance.now() - began)} ms`);
stage.sky.phase = num('phase', 0.35);
const bot = new Bot(flight, { think: 9999 });
const thinkers = new Bot(flight, { think: 0.3 });
const wantedS = num('s', q.has('challenge') ? 1e9 : 0);
const wantedChallenge = num('challenge', 0);
let into = 0;
let frames = 0;
const advance = (): boolean => {
  const c = flight.challenge;
  const here = c !== null && c.id === wantedChallenge;
  const input = (here ? bot : thinkers).next(STEP);
  flight.step(input);
  stage.tick(STEP);
  for (const e of flight.events.splice(0)) show.handle(e);
  show.update(STEP, 0);
  frames++;
  if (here) {
    if (!c.revealed && into > 0.4) c.revealed = true;
    into += STEP;
    return into < num('t', 1.6);
  }
  return flight.s < wantedS && !flight.finished && frames < 60 * 900;
};
while (advance());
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
Object.assign(window, { stage, flight, show });
if (q.has('live')) {
  let last = performance.now();
  let acc = 0;
  const frame = (now: number): void => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      flight.step(thinkers.next(STEP));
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
