import type { TaskSource } from '../game/types';
import type { Text } from '../learn/types';
import { Bot, rivalOf } from '../round/bot';
import type { WeatherId } from '../round/daily';
import { POST_MODES, type PostTrialId } from '../round/modes';
import { Round } from '../round/round';
import { ROUNDS } from '../round/rounds';
import type { RoundId } from '../round/types';
import { bookDaily, bookRound, doneRounds, postLookOf, postPerksOf, settlePost } from '../save/post';
import '../ui/post-hud.css';
import { clearLabels } from '../view/labels';
import type { Assets } from '../view/assets';
import { PostHome } from '../view/round/post-home';
import { needsOf, roundSceneryFor } from '../view/round/scenes';
import { RoundShow } from '../view/round/show';
import { icon } from '../ui/dom';
import { postFace, postName } from '../ui/round-cast';
import { roundCover, type RoundCover } from '../ui/round-cover';
import type { RoundHudHooks } from '../ui/round-hud';
import { postIcon } from '../ui/round-icons';
import { w } from '../ui/round-words';
import { lang, tr } from '../ui/strings';
import type { Game } from './game';
import type { PostHost } from './post-host';
import { PostOffice } from './post-office';
import { planDaily, planRound, type PostPlan } from './post-plan';
import { PostRun } from './post-run';
import { tune } from './post-tunes';
import { learnPostLines } from './speaker';

/**
 * World 2 inside of the game: the scene behind its menus, and one round after another. It is loaded only when somebody goes there; the
 * browser, the screens and the saved game stay with `game.ts`.
 */

const MODE_SIGNS: Readonly<Record<PostTrialId, string>> = { express: 'express', night: 'lantern', mirror: 'mirror' };
const WEATHER_SIGNS: Readonly<Record<WeatherId, string>> = { gold: 'sun', wind: 'wind', night: 'lantern', hurry: 'express', patrol: 'eye', mirror: 'mirror' };
const NOTHING: Text = { cs: '', en: '' };

/** The way of a rival is worked out before the race. Whoever runs it then has nothing to solve. */
const NO_TASKS: TaskSource = {
  next: ({ skills }) => ({ mechanic: 'lock', skill: skills[0] ?? 'calc.addsub', tier: 1, key: '', prompt: NOTHING, hints: [], solution: { text: NOTHING }, answer: 0 }),
  lessonDue: () => undefined,
  markTaught: () => undefined,
  report: () => [],
};

export class PostWorld implements PostHost {
  readonly office: PostOffice;
  /** Shown on screens that are too narrow. */
  readonly upright = w('upright');
  run: PostRun | null = null;
  home: PostHome | null = null;
  /** A round is being built behind its cover. */
  busy = false;

  constructor(private readonly game: Game) {
    this.home = this.settleIn();
    this.office = new PostOffice(this);
    void game.sound.preload('post');
  }

  /** What has to be there before the menus of this world can be shown. */
  static async load(assets: Assets): Promise<void> {
    await Promise.all([PostHome.load(assets), learnPostLines()]);
  }

  // -------------------------------------------------------------- what the menus need from the game

  get stage(): PostHost['stage'] {
    return this.game.stage;
  }
  get sound(): PostHost['sound'] {
    return this.game.sound;
  }
  get speaker(): PostHost['speaker'] {
    return this.game.speaker;
  }
  get saves(): PostHost['saves'] {
    return this.game.saves;
  }
  get input(): PostHost['input'] {
    return this.game.input;
  }
  get pilot(): PostHost['pilot'] {
    return this.game.pilot;
  }
  readonly open: PostHost['open'] = (screen, back, covers) => this.game.open(screen, back, covers);
  readonly skillName: PostHost['skillName'] = (id) => this.game.skillName(id);
  readonly reader: PostHost['reader'] = (czech) => this.game.readerIn(czech ? 'cs' : lang());
  readonly learner: PostHost['learner'] = (pilot) => this.game.learner(pilot);
  readonly pages: PostHost['pages'] = (name, picture) => this.game.pages(name, picture);
  readonly openSettings: PostHost['openSettings'] = (back) => this.game.openSettings(back);
  readonly openParents: PostHost['openParents'] = (back) => this.game.askParents(back);
  readonly openPilots: PostHost['openPilots'] = () => this.game.openPilots();
  readonly toWorld: PostHost['toWorld'] = (world) => this.game.toWorld(world);

  story(pages: Parameters<PostHost['story']>[0], done: () => void): void {
    this.game.story(
      pages,
      () => {
        done();
        // The story had music of its own. Whatever comes next may have some, too.
        if (!this.run && !this.busy) this.music();
      },
      { music: tune('post_story'), nameOf: postName },
    );
  }

  maybeRest(go: () => void): void {
    this.game.maybeRest(go, { line: 'post-rest.1', home: () => this.goHome(), face: () => postFace('razitko'), more: w('restMore') });
  }

  // ------------------------------------------------------------------------------- at home

  private settleIn(): PostHome {
    const { stage, pilot } = this.game;
    const home = new PostHome(stage, postLookOf(pilot), pilot.post.who, doneRounds(pilot).length);
    home.update(0.016);
    return home;
  }

  /** Music and sounds behind the menus. */
  music(): void {
    this.sound.playMusic(tune('post_title'));
    void this.sound.loop('amb_woods', 1.2, 1.5);
  }

  /** Another player, or another look. */
  adopt(): void {
    const { pilot } = this.game;
    this.home?.setLook(postLookOf(pilot), pilot.post.who, false);
  }

  /** One picture. Returns false when nothing has moved, so that the time does not count for the speed of this computer. */
  frame(dt: number, now: number): boolean {
    const { run, home, game } = this;
    if (run) {
      if (!run.paused) {
        game.stage.tick(dt);
        run.frame(dt, now);
      }
      if (this.run === run) run.show.render();
      return !run.paused;
    }
    if (!home || this.busy) return false;
    const { pointer } = game.input;
    game.stage.tick(dt);
    home.look(pointer.x, pointer.y);
    home.update(dt);
    home.render();
    return true;
  }

  /** Nothing may be missed while nobody can look. */
  hold(): void {
    this.run?.hold();
  }

  // ------------------------------------------------------------------------------- rounds

  async launchRound(id: RoundId, options: Parameters<PostHost['launchRound']>[1] = {}): Promise<void> {
    const { pilot } = this;
    const plan = this.busy ? null : planRound(pilot, id, options);
    if (!plan) return;
    // Whoever starts anew does not want to go on later from the old place.
    if (!plan.from && pilot.post.pause?.round === id) pilot.post.pause = null;
    await this.depart(plan);
  }

  async launchDaily(): Promise<void> {
    const plan = this.busy ? null : planDaily(this.pilot);
    if (plan) await this.depart(plan);
  }

  private async depart(plan: PostPlan): Promise<void> {
    const { game, sound } = this;
    const { def, mode, daily } = plan;
    this.busy = true;
    game.equip();
    game.speaker.stop();
    sound.stopLoops();
    sound.playMusic(null, 0.8);
    sound.preloadMusic(tune(def.music));
    const trial = POST_MODES.find((m) => m.id === mode);
    const cover = roundCover(def.name, daily ? { cs: `${daily.weather.name.cs}. ${def.motto.cs}`, en: `${daily.weather.name.en}. ${def.motto.en}` } : trial ? { cs: `${trial.name.cs}. ${trial.text.cs}`, en: `${trial.name.en}. ${trial.text.en}` } : def.motto);
    game.open(null);
    game.ui.append(cover.root);
    try {
      await this.prepare(plan, cover);
    } catch (error) {
      console.error(error);
      cover.fail();
      game.open(cover.root);
    }
  }

  /** Loads and builds a round behind its cover, then lets it begin. */
  private async prepare(plan: PostPlan, cover: RoundCover): Promise<void> {
    const { game } = this;
    const { stage } = game;
    const { def, daily, id } = plan;
    const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
    await wait(60);
    cover.share(0.15);
    const began = performance.now();
    const { models, tiles } = needsOf(def);
    const [scenery] = await Promise.all([roundSceneryFor(def), stage.assets.tiles(tiles), ...models.map((group) => stage.assets.group(group))]);
    cover.share(0.5);
    await wait(30);
    this.leave();
    if (game.stale) game.adopt();
    const { pilot } = game;
    const learner = game.learner(pilot);
    const plays = daily ? pilot.post.daily.day : (pilot.post.rounds[id as RoundId]?.plays ?? 0);
    const round = new Round(def, learner, `${pilot.id}-${id}-${plan.mode}-${plays}-${plan.day}`, { perks: postPerksOf(pilot), pace: plan.pace, from: plan.from, rival: rivalOf(def, NO_TASKS), help: true });
    const show = new RoundShow(stage, round, def, { look: postLookOf(pilot), who: pilot.post.who, lang, scenery, gentle: pilot.settings.gentle, night: plan.night, sound: (s, more) => game.sound.play(s, more) });
    const run = new PostRun(game, { plan, round, show, learner, sign: signOf(plan) }, {
      restart: () => void (daily ? this.launchDaily() : this.launchRound(id as RoundId, { mode: plan.mode })),
      home: () => this.goHome(),
      over: () => this.finish(run),
    });
    cover.share(0.75);
    show.update(0.016, 0);
    await game.compile(show.scene);
    show.render();
    show.render();
    cover.share(1);
    await wait(Math.max(250, 1400 - (performance.now() - began)));
    this.run = run;
    this.busy = false;
    run.start();
    cover.lift();
    if (game.stale && !document.hidden) game.refresh();
  }

  /** What is on the stage goes away. */
  private leave(): void {
    this.run?.dispose();
    this.run = null;
    this.home?.dispose();
    this.home = null;
    clearLabels();
  }

  private finish(run: PostRun): void {
    const { pilot, saves, sound } = this;
    const { plan, round, learner, streak, learned } = run;
    const { def, mode, daily } = plan;
    const result = round.result();
    pilot.learn = learner.state;
    const mail = daily ? bookDaily(pilot, plan.day, result, streak) : null;
    const booking = daily ? null : bookRound(pilot, def, result, plan.day, mode, streak);
    const news = settlePost(pilot);
    saves.save();
    sound.stopLoops();
    sound.setCalm(0);
    run.hud.root.style.opacity = '0';
    this.game.input.flying = false;
    this.office.finished({ round: def, mode, daily, result, booking, mail, news, learned });
  }

  goHome(): void {
    this.leaveRound(() => this.office.openTitle());
  }

  /** Out of a round, back to the scene behind the menus. */
  leaveRound(where: () => void): void {
    const { game, sound } = this;
    game.open(null);
    game.speaker.stop();
    this.leave();
    sound.stopLoops();
    sound.setCalm(0);
    game.equip();
    this.home = this.settleIn();
    this.music();
    where();
  }

  dispose(): void {
    this.leave();
  }
}

/** What is special about this round, at the edge of the picture. */
function signOf({ daily, mode }: PostPlan): RoundHudHooks['sign'] {
  if (daily) return { icon: postIcon(WEATHER_SIGNS[daily.weather.id]), name: tr(daily.weather.name) };
  const trial = POST_MODES.find((m) => m.id === mode);
  return trial ? { icon: trial.id in MODE_SIGNS ? postIcon(MODE_SIGNS[trial.id]) : icon('star'), name: tr(trial.name) } : null;
}

// For the tools, as in `main.ts`.
if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) Object.assign(window, { RoundBot: Bot, ROUNDS });
