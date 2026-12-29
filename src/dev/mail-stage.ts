import * as THREE from 'three';
import '@fontsource-variable/baloo-2/index.css';

import { Random } from '../core/rng';
import type { TaskSource } from '../game/types';
import { GENERATORS, type Lesson, type Mechanic, type SkillId, SKILL_INFO, type Task, type Tier } from '../learn';
import { DEFAULT_POST_LOOK } from '../round/looks';
import { Round, STEP } from '../round/round';
import { block, cones, cover, letter, part, side, stamp, stop, trail, trunk } from '../round/rounds/kit';
import { type FolkId, type RoundDef, STAND_STILL, type Stretch, type Thing, type WalkInput } from '../round/types';
import { cardEdge } from '../ui/layout';
import { Assets } from '../view/assets';
import { Flash, Sparks } from '../view/effects';
import { G } from '../view/globals';
import type { Post } from '../view/post';
import { Answers, type Season } from '../view/round/answers';
import { DaySky, MORNING } from '../view/round/day';
import { Eye } from '../view/round/eye';
import { Folk, type FolkPose } from '../view/round/folk';
import { AUTUMN, Pieces } from '../view/round/pieces';
import { GOLDEN, type RoundMood } from '../view/round/scenery';
import { Squirrel, STANDING } from '../view/round/squirrel';
import { Traps } from '../view/round/traps';
import { Treats } from '../view/round/treats';
import { Scatter } from '../view/scatter';
import { blendMood } from '../view/scenery';
import { dress, MoonShadow, surface, useClimate } from '../view/surface';

/** Development only: the things of the post in World 2, alone and at work, in every light. See studio.ts. */

export interface MailStage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  post: Post;
  updates: ((dt: number) => void)[];
  q: URLSearchParams;
}

// ---------------------------------------------------------------------------------- light and ground

/**
 * `golden` is the morning of the first rounds: the sun stands ahead of her, and whatever looks at her lies in its own shade.
 * In `sun` it shines from the side onto the answers.
 */
const LIGHTS: Readonly<Record<string, RoundMood>> = {
  golden: GOLDEN,
  sun: { ...GOLDEN, sun: [118, 36] },
  shade: { ...GOLDEN, moonPower: 0.05, ambientTop: '#8296d2', ambientBottom: '#5a5470', hazeLow: '#c4b8b4', hazeMoon: '#6a6470', exposure: 0.92 },
  dusk: { ...GOLDEN, ambientTop: '#4a5aa8', ambientBottom: '#3a2c4a', moon: '#ff9a62', moonPower: 0.45, hazeLow: '#a8604c', hazeHigh: '#2b3a7a', hazeMoon: '#c4683a', exposure: 1.02, sun: [-64, 12], sky: { ...MORNING, zenith: '#141f5c', middle: '#33459a', horizon: '#ff9e6b', sun: '#ff9a5a', cloud: '#e08a7a', shade: '#3a3f86', near: '#2c3260', far: '#5a5490', stars: 0.6 } },
  night: { ...GOLDEN, ambientTop: '#33479a', ambientBottom: '#141537', moon: '#a9c2ff', moonPower: 1.15, hazeLow: '#1f3278', hazeHigh: '#0c1440', hazeMoon: '#4a64b0', exposure: 1.08, sun: [150, 40], sky: { ...MORNING, zenith: '#070a26', middle: '#141d5c', horizon: '#33479c', sun: '#cfe0ff', sunSize: 0, cloud: '#3a4a90', shade: '#101844', near: '#0c1438', far: '#1c2a66', stars: 1 } },
  snow: { ...GOLDEN, ambientTop: '#a4c8ff', ambientBottom: '#8a9cc8', moon: '#ffeccc', moonPower: 1.35, hazeLow: '#cfe2fb', hazeHigh: '#7fb4f0', hazeMoon: '#e8d8b8', exposure: 0.84, sun: [52, 30], sky: { ...MORNING, zenith: '#2f86e0', middle: '#7fc0f8', horizon: '#eaf4ff', near: '#a8bcd8', far: '#c4d8f0', rocky: 1, hills: 0.16 } },
};

const number = (q: URLSearchParams, name: string, fallback: number): number => Number(q.get(name) ?? fallback);

/** The light of World 2, and a sky that fits. */
function daylight({ scene, post, q }: MailStage, haze?: number): void {
  const mood = LIGHTS[q.get('light') ?? 'golden'] ?? GOLDEN;
  blendMood(mood, 1, post);
  Object.assign(post.settings, mood.grade);
  const [right, up] = [number(q, 'sunyaw', mood.sun[0]), number(q, 'sunup', mood.sun[1])].map(THREE.MathUtils.degToRad) as [number, number];
  G.uMoonDir.value.set(Math.sin(right) * Math.cos(up), Math.sin(up), -Math.cos(right) * Math.cos(up)).normalize();
  if (haze !== undefined) G.uHaze.value.set(haze, 0, 0, 0.1);
  scene.clear();
  scene.add(new DaySky(mood.sky ?? MORNING).mesh);
}

/** Meadow, cobbles or snow, with a few trees behind. */
function landscape(assets: Assets, season: Season, shadow: MoonShadow): THREE.Group {
  const group = new THREE.Group();
  const floor = new THREE.PlaneGeometry(170, 170, 60, 60).rotateX(-Math.PI / 2);
  const spot = floor.getAttribute('position');
  const paint = new Float32Array(spot.count * 3);
  const tone = new THREE.Color();
  const [one, two] = { autumn: ['#8a8238', '#a8743c'], town: ['#a8a0a8', '#8c8698'], winter: ['#eef6ff', '#d8e8ff'] }[season] as [string, string];
  const other = new THREE.Color(two);
  for (let i = 0; i < spot.count; i++) {
    const n = 0.5 + 0.5 * Math.sin(spot.getX(i) * 0.31 + 2 * Math.sin(spot.getZ(i) * 0.17));
    tone.set(one).lerp(other, n).toArray(paint, i * 3);
  }
  floor.setAttribute('color', new THREE.BufferAttribute(paint, 3));
  floor.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(Array.from({ length: spot.count }, (_, i) => [spot.getX(i), spot.getZ(i)]).flat()), 2));
  group.add(new THREE.Mesh(floor, surface({ autumn: 'ground', town: 'cobble', winter: 'cloth' }[season])));
  if (season === 'town') return group;
  for (let i = 0; i < 16; i++) {
    const x = (i % 2 ? 1 : -1) * (11 + ((i * 7.3) % 26));
    const tree = dress(assets.clone(season === 'winter' ? 'spruce_a' : i % 3 ? 'linden_a' : 'birch_a'), `mail${i % 3}`);
    tree.traverse((node) => {
      if (node instanceof THREE.Mesh && node.material.name === 'leaf') node.material.uniforms.uTint.value.set(season === 'winter' ? '#cfe0e8' : (['#ff9c3a', '#ffcf4a', '#ff6a34'][i % 3] as string)).multiplyScalar(1.4);
    });
    tree.position.set(x, 0, -34 - i * 3.2);
    tree.rotation.y = i * 1.7;
    shadow.add(tree);
    group.add(tree);
  }
  return group;
}

// -------------------------------------------------------------------------------------- the models

/** Every thing of the post, each as large as its place allows. */
export async function mailSheet(stage: MailStage): Promise<void> {
  const { scene, camera, q } = stage;
  const assets = new Assets();
  await assets.loadCore();
  const all = await assets.group('mail');
  daylight(stage, 0);
  const names = q.get('only')?.split(',') ?? [...all.keys()];
  const columns = number(q, 'columns', Math.ceil(Math.sqrt((names.length * innerWidth) / innerHeight)));
  const rows = Math.ceil(names.length / columns);
  const wide = innerWidth / columns / (innerHeight / rows);
  camera.fov = 14;
  camera.updateProjectionMatrix();
  camera.position.set(0, 0, rows / 2 / Math.tan(THREE.MathUtils.degToRad(7)));
  camera.lookAt(0, 0, 0);
  const box = new THREE.Box3();
  const middle = new THREE.Vector3();
  const size = new THREE.Vector3();
  names.forEach((name, i) => {
    const model = dress(assets.clone(name));
    model.traverse((node) => {
      if (node.name.endsWith('_snow') && node !== model) node.visible = q.has('snowy');
    });
    model.position.set(0, 0, 0);
    box.setFromObject(model);
    box.getCenter(middle);
    box.getSize(size);
    model.position.copy(middle).negate();
    const holder = new THREE.Group();
    holder.add(model);
    holder.scale.setScalar((number(q, 'fill', 0.9) * Math.min(wide, 1)) / Math.max(size.x, size.y, size.z * 0.8));
    holder.position.set(((i % columns) - (columns - 1) / 2) * wide, (rows - 1) / 2 - Math.floor(i / columns), 0);
    holder.rotation.set(THREE.MathUtils.degToRad(number(q, 'pitch', 8)), THREE.MathUtils.degToRad(-number(q, 'yaw', 25)), 0);
    scene.add(holder);
    const text = document.createElement('div');
    text.textContent = name.replace('mail_', '');
    text.style.cssText = `position:absolute;color:#fff;font:12px sans-serif;text-shadow:0 0 3px #000;left:${((i % columns) / columns) * 100 + 0.4}%;top:${(Math.floor(i / columns) / rows) * 100 + 0.4}%`;
    document.body.append(text);
  });
}

// -------------------------------------------------------------------------------- a task at a stop

/** What is asked when the address does not say it. */
const SAMPLES: Readonly<Record<Mechanic, readonly [SkillId, Tier]>> = {
  pick: ['calc.addsub', 2],
  gates: ['geometry.shapes', 2],
  tunnel: ['units.mass', 2],
  chain: ['pattern.sequence', 2],
  hunt: ['grammar.kinds', 2],
  lock: ['calc.muldiv', 2],
};

/** Everything that is written on the answers of a task. */
function writings(task: Task): string[] {
  if (task.mechanic === 'pick' || task.mechanic === 'gates') return task.options.map((o) => o.label);
  if (task.mechanic === 'chain') return task.rows.flatMap((row) => row.options.map(String));
  return task.mechanic === 'hunt' ? task.items.map((item) => item.label) : [];
}

/** One task again and again: from the generators, with a certain seed, or the one with the longest words of many. */
class Samples implements TaskSource {
  constructor(private readonly q: URLSearchParams) {}

  next({ mechanic }: { mechanic: Mechanic }): Task {
    const { q } = this;
    const [skill, tier] = [(q.get('skill') ?? SAMPLES[mechanic][0]) as SkillId, number(q, 'tier', SAMPLES[mechanic][1]) as Tier];
    if (!SKILL_INFO[skill].mechanics[tier].includes(mechanic)) throw new Error(`${skill} is not asked with ${mechanic}, only with ${SKILL_INFO[skill].mechanics[tier].join()}`);
    const make = (seed: number): Task => GENERATORS[skill](tier, mechanic, new Random(`mail ${seed}`), { world: 2 });
    if (!q.has('long')) return make(number(q, 'seed', 1));
    const length = (task: Task): number => Math.max(...writings(task).map((text) => text.length));
    return Array.from({ length: 300 }, (_, i) => make(i)).reduce((best, task) => (length(task) > length(best) ? task : best));
  }

  lessonDue(): Lesson | undefined {
    return undefined;
  }
  markTaught(): void {}
  report(): [] {
    return [];
  }
}

/** A round without scenery: the rules, the camera and the heroine of the game on a plain meadow. */
class Bench {
  readonly round: Round;
  readonly assets = new Assets();
  readonly sparks = new Sparks(1500);
  readonly flash = new Flash();
  readonly eye = new Eye(true);
  readonly season: Season;
  readonly shadow = new MoonShadow(2048, 34);
  /** What she does in the next steps. */
  input: WalkInput = STAND_STILL;
  /** Whatever is looked at moves in here, once for each step. */
  readonly parts: { update(dt: number): void }[] = [];
  onEvent: (event: Round['events'][number]) => void = () => undefined;
  /** She hangs in a net. */
  lift = 0;
  private she: Squirrel | null = null;
  private readonly focus = new THREE.Vector3();

  constructor(
    private readonly stage: MailStage,
    stretches: readonly Stretch[],
  ) {
    this.season = (stage.q.get('season') ?? 'autumn') as Season;
    useClimate({ clear: true, snow: this.season === 'winter', wet: stage.q.has('wet') });
    const text = { cs: '', en: '' };
    const def: RoundDef = { id: 'oak', part: 'woods', name: text, motto: text, music: '', ambience: '', stretches, skills: [], par: 1, swift: 1 };
    this.round = new Round(def, new Samples(stage.q), 'mail');
    this.eye.intro = 0;
  }

  async load(): Promise<void> {
    const { assets, stage } = this;
    const letters = document.fonts.load("800 100px 'Baloo 2 Variable'", 'Ččěřšžýáíé 0123');
    await Promise.all([assets.loadCore(), assets.group('mail'), assets.group('trees'), letters]);
    await assets.group('squirrel').catch(() => console.warn('no squirrel yet'));
    daylight(stage);
    stage.scene.add(landscape(assets, this.season, this.shadow), this.sparks.mesh, this.flash.mesh);
    // What one can stand on or climb, if there is any.
    const plants = new Scatter(assets, 30, 120, 120);
    const pieces = new Pieces(this.round.land, {}, assets, AUTUMN, this.shadow, plants);
    plants.build();
    plants.update(0);
    stage.scene.add(pieces.group, plants.group);
    if (!assets.has('#squirrel')) return;
    this.she = new Squirrel(assets.scene('squirrel'), { look: DEFAULT_POST_LOOK, shells: 24 });
    this.she.root.traverse((node) => {
      if (node instanceof THREE.Mesh && node.name === 'shadow') this.shadow.casters.add(node);
    });
    stage.scene.add(this.she.root);
  }

  step(): void {
    const { round, stage, she } = this;
    const { camera, scene, renderer } = stage;
    round.step(this.input);
    for (const event of round.events.splice(0)) this.onEvent(event);
    const { body, path } = round;
    path.point(body.s, body.x, body.y, this.focus);
    G.uHeroPos.value.copy(this.focus);
    if (she) {
      she.root.position.copy(this.focus).y += this.lift;
      she.root.rotation.y = Math.PI - path.heading(body.s) - body.face;
      const speed = Math.hypot(body.vs, body.vx) / 11.5;
      she.update(STEP, { ...STANDING, mode: round.held > 0 ? 'caught' : body.mode === 'ground' ? (speed > 0.05 ? 'run' : 'stand') : body.mode, speed: Math.min(1, speed), joy: round.joy, hurt: round.hurt, hide: round.hidden ? 1 : 0, calm: this.eye.focus });
    }
    this.eye.update(STEP, round, camera, body.s, body.x, body.y, () => 0);
    for (const part of this.parts) part.update(STEP);
    this.flash.update(STEP);
    scene.updateMatrixWorld();
    this.shadow.render(renderer, scene, this.focus.setZ(this.focus.z - 8));
  }

  /** On by so many seconds, and draws. */
  go(seconds: number): void {
    for (let t = 0; t < seconds - 1e-6; t += STEP) {
      G.uTime.value += STEP;
      this.step();
    }
    this.stage.post.render(this.stage.scene, this.stage.camera);
  }
}

/** Nuts, letters, stamps and heaps. She stands there, or runs along the way (`run`) and takes what she gets; `throw` = seconds until a cone flies. */
export async function stageTreats(stage: MailStage): Promise<number> {
  const { scene, camera, updates, q } = stage;
  const bench = new Bench(stage, [
    part(
      'meadow',
      130,
      { width: 12 },
      trail([7, 0, 0], [16, -2, 0], [26, 0, 0], [40, 0, 0], [110, 0, 0]),
      side([9, 5, 0], [12, 5.4, 2], [15, 5, 0]),
      letter(11, 8.4, 5.2, true),
      cones(12, 2.6),
      letter(14, -4.6, 4.6, true),
      trunk(14, -6.2, 0.7, 12, 'birch'),
      letter(17, 2.4, 0),
      letter(20, 7.8, 4.4, true),
      stamp(24, -3, 1.4),
      stamp(33, 0, 0),
      block(28, 12, 9, 12, 6, 'rock', { tall: 9 }),
      letter(27, 8.6, 4.8, true),
      letter(64, 3, 0),
    ),
  ]);
  await bench.load();
  const { round, season, shadow } = bench;
  const treats = new Treats(bench.assets, bench.sparks, { season, shadow });
  scene.add(treats.group);
  bench.onEvent = (event) => treats.handle(event);
  const gold = new THREE.Vector3(0.2, 1.4, -21);
  bench.parts.push({
    update(dt) {
      treats.begin(dt, camera);
      treats.addAll(round);
      if (!q.has('run')) treats.add('gold', -1, gold);
      treats.end();
    },
  });
  round.body.s = number(q, 's', 4);
  let t = 0;
  updates.push(() => {
    t += STEP;
    bench.input = { ...STAND_STILL, y: q.has('run') ? 1 : 0, throw: q.has('throw') && Math.abs(t - number(q, 'throw', 1)) < STEP / 2 };
    bench.step();
  });
  Object.assign(window, { mail: { stage, round, treats, bench, go: (seconds: number) => bench.go(seconds) } });
  return number(q, 't', 1.5);
}

const NEAR = 16;
/** What stands on the meadow of the traps, by the name in the address. */
const ROWS: Readonly<Record<string, readonly Thing[]>> = {
  traps: [{ kind: 'trap', at: NEAR, x: -3.4, look: 'net' }, { kind: 'trap', at: NEAR, x: 3.4, look: 'box' }],
  switches: [
    { kind: 'switch', at: NEAR, x: -5.4, y: 2, signal: 'a', look: 'bell' },
    { kind: 'switch', at: NEAR, x: -1.8, y: 2.05, signal: 'b', look: 'lever' },
    { kind: 'switch', at: NEAR, x: 2.2, y: 1.3, signal: 'c', look: 'cage', frees: 'jezek' },
    { kind: 'switch', at: NEAR + 4, x: 7.4, y: 5.2, signal: 'd', look: 'cage', frees: 'jezek' },
  ],
  covers: ['leaves', 'bush', 'hay', 'basket', 'snow', 'barrel', 'flowers'].map((look, i) => cover(i < 4 ? NEAR : NEAR + 7, i < 4 ? i * 5.6 - 8.4 : (i - 4) * 6 - 6, look)),
};

/** Traps, switches or covers (`row`). She stands `s` along the way and `x` beside it, runs (`run`) or throws a cone after `throw` seconds. */
export async function stageTraps(stage: MailStage): Promise<number> {
  const { scene, camera, updates, q } = stage;
  const bench = new Bench(stage, [part('meadow', 130, { width: 14 }, ROWS[q.get('row') ?? 'traps'] ?? [])]);
  await bench.load();
  await bench.assets.group('folkwoods');
  const { round, sparks, season, shadow } = bench;
  const folk: { body: Folk; pose: FolkPose }[] = [];
  const traps = new Traps(bench.assets, round, {
    sparks,
    season,
    shadow,
    captive(who) {
      const body = new Folk(bench.assets, who as FolkId, 14);
      folk.push({ body, pose: { mood: 'wait', t: 0 } });
      return body.root;
    },
  });
  scene.add(traps.group);
  bench.parts.push({
    update(dt) {
      traps.update(dt, camera);
      bench.lift = traps.lift;
      for (const { body, pose } of folk) body.update(dt, { ...pose, t: (pose.t += dt) });
    },
  });
  Object.assign(round.body, { s: number(q, 's', NEAR - 9), x: number(q, 'x', 0) });
  let t = 0;
  updates.push(() => {
    t += STEP;
    bench.input = { ...STAND_STILL, y: q.has('run') ? 1 : 0, throw: q.has('throw') && Math.abs(t - number(q, 'throw', 1)) < STEP / 2 };
    bench.step();
  });
  Object.assign(window, { mail: { stage, round, traps, bench, go: (seconds: number) => bench.go(seconds) } });
  return number(q, 't', 1.5);
}

/** A grey field where the card with the question lies in the game. */
function card(edge: number, aspect: number): void {
  const field = document.createElement('div');
  const wide = Math.min(88, 150 / aspect);
  field.style.cssText = `position:absolute;left:${50 - wide / 2}%;width:${wide}%;top:1.5%;height:${(1 - edge) * 50 - 1.5}%;background:rgba(20,28,80,0.55);border-radius:18px`;
  document.body.append(field);
}

/** A stop with its answers: the rules are those of the game, and so are the camera and her leaps. */
export async function stageAnswers(stage: MailStage): Promise<number> {
  const { scene, camera, updates, q } = stage;
  const mechanic = (q.get('mechanic') ?? 'pick') as Mechanic;
  const bench = new Bench(stage, [stop('meadow', 'razitko', Array.from({ length: number(q, 'tasks', 1) }, () => ({ mechanic, skills: [], ...(q.has('gold') ? { gold: true } : {}) })))]);
  await bench.load();
  const { round, sparks, flash, season, shadow } = bench;
  const { counter } = round;
  const answers = new Answers(
    bench.assets,
    {
      get challenge() {
        return round.challenge;
      },
      get path() {
        return round.path;
      },
      get s() {
        return counter.s;
      },
      get ground() {
        return counter.floor;
      },
    },
    { sparks, flash, lang: () => (q.get('lang') === 'en' ? 'en' : 'cs'), season, shadow },
  );
  scene.add(answers.group);
  bench.onEvent = (event) => answers.handle(event);
  bench.parts.push({ update: (dt) => answers.update(dt, camera) });
  while (!round.challenge) {
    bench.input = { ...STAND_STILL, y: 1 };
    round.step(bench.input);
    round.events.length = 0;
  }
  if (!q.has('bare')) card(cardEdge(round.challenge.task, camera.aspect), camera.aspect);
  // Pictures of figures need a moment until they are decoded.
  answers.update(0, camera);
  await new Promise((done) => setTimeout(done, 500));

  const wanted = number(q, 'aim', -1);
  updates.push(() => {
    const option = round.challenge?.options[wanted];
    bench.input = option ? { ...STAND_STILL, x: THREE.MathUtils.clamp((option.x * 0.57 - round.body.x) * 3, -1, 1) } : STAND_STILL;
    if (option && mechanic === 'hunt') round.pointed = wanted;
    bench.step();
  });
  /** Answers right or wrong, like somebody who plays. */
  const answer = (good: boolean): void => {
    const c = round.challenge;
    if (!c) return;
    if (c.task.mechanic === 'lock') round.typed(c.task.answer + (good ? 0 : 1));
    else round.strike(c.options.findIndex((o) => o.good === good && !o.gone));
  };
  Object.assign(window, { mail: { stage, round, answers, answer, go: (seconds: number) => bench.go(seconds) } });
  const act = q.get('do');
  const wait = number(q, 't', 2);
  if (!act) return wait;
  let t = 0;
  updates.push(() => {
    t += STEP;
    if (Math.abs(t - wait) < STEP / 2) answer(act !== 'wrong');
  });
  // `at` counts from the moment in which she arrives at the answer.
  return wait + (mechanic === 'lock' ? 0 : 0.36) + number(q, 'at', 0.6);
}
