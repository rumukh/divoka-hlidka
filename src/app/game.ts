import * as THREE from 'three';

import { Sound } from '../audio/sound';
import { patiently } from '../core/patience';
import { Random } from '../core/rng';
import { Flight, type Snapshot, STEP } from '../game/flight';
import { LEVELS } from '../game/levels';
import { heard } from '../game/library';
import { CALM, type ModeId, MODES, type Setup, setUp } from '../game/modes';
import type { Patrol } from '../game/patrol';
import { measure } from '../game/progress';
import { chapterOf, type FlightEvent, type FlightInput, type HeroId, inLibrary, type LevelId, PLACES } from '../game/types';
import { emptyLearnState, Learner, SKILL_INFO, SKILLS, subjectOf, toSpeech } from '../learn';
import type { Lang, LearnEvent, SkillId, SubjectId, Task, Text } from '../learn/types';
import { bookFlight, bookPatrol, hasCzech, learn, levelOpen, lookOf, moonlight, newPilot, type News, patrolOpen, perksOf, type Pilot, SaveStore, settle, today } from '../save/save';
import { albumScreen } from '../ui/album';
import { bookScreen } from '../ui/book';
import { briefingScreen, OMEN_SIGNS, patrolScreen } from '../ui/briefing';
import { head, NAMES } from '../ui/cast';
import { loadAgain, uprightNote } from '../ui/cover';
import { crewScreen } from '../ui/crew';
import { choosable, h, icon, moveFocus } from '../ui/dom';
import { modeIcon } from '../ui/drawings';
import { featsScreen } from '../ui/feats';
import { Hud } from '../ui/hud';
import { mapScreen } from '../ui/map';
import { type CardHooks, newsScreen, resultsScreen } from '../ui/results';
import { schoolScreen } from '../ui/school';
import { loadPictures, newPilotScreen, parentGate, parentsScreen, pauseScreen, pilotsScreen, restScreen, settingsScreen, type SkillView, starMapScreen, type StoryPage, storyScreen, titleScreen } from '../ui/screens';
import { lang, setLang, t, tr } from '../ui/strings';
import { wardrobeScreen } from '../ui/wardrobe';
import { Home } from '../view/home';
import { clearLabels } from '../view/labels';
import { modelsOf, sceneryFor } from '../view/scenes';
import { Show } from '../view/show';
import { type QualityLevel, Stage } from '../view/stage';
import { cardLevel, cardName, recalledGear, rememberGear } from './card';
import { type Action, type Device, Input } from './input';
import { addNews, breakOff, cards, type Corner, corners, goodsKey, isNew, looked, modeOpen, newGoods, nextFlight, noNews, onward, patrolFor, type Standing, standing, starsLooked, waiting } from './journey';
import { firstGear, type Gear, GEARS, Pace, Pulse } from './pace';
import type { PostOffice } from './post-office';
import type { PostWorld } from './post-world';
import { Soundtrack } from './soundtrack';
import { LINES, PATIENCE, Speaker } from './speaker';

/** Everything between the browser and the parts of the game: screens, flights, saving. */

/** What is about to be flown: a flight of the map or the patrol of a night. */
interface Plan extends Setup {
  id: LevelId | 'patrol';
  mode: ModeId;
  patrol: Patrol | null;
  /** Where it goes on, if it was broken off. */
  from: Snapshot | null;
}

interface Run extends Plan {
  flight: Flight;
  show: Show;
  hud: Hud;
  track: Soundtrack;
  learner: Learner;
  /** The night in which it began. */
  night: number;
  /** What the learning core had to say, what has been won on the way, and how things stood before. */
  learned: LearnEvent[];
  news: News;
  before: Standing;
  /** Most tasks in a row solved at the first try. */
  streak: number;
  lesson: { next(): void } | null;
  /** The question still has to be read aloud, because she wants all of them read. */
  unread: boolean;
  /** Seconds since the end of the flight. */
  over: number;
  /** The result has been counted. */
  booked: boolean;
  clock: number;
}

export class Game {
  readonly stage: Stage;
  readonly sound = new Sound();
  readonly input: Input;
  readonly saves = new SaveStore();
  readonly speaker = new Speaker(this.sound);
  readonly ui: HTMLElement;
  private home: Home | null = null;
  private run: Run | null = null;
  /** World 2, while the player is there. It is loaded only then. */
  private post: PostWorld | null = null;
  private screen: HTMLElement | null = null;
  private back: (() => void) | null = null;
  private paused = false;
  private last = 0;
  private playedSince = performance.now();
  /** How much this computer can draw in time. */
  private readonly card = cardName();
  private readonly pace = new Pace(recalledGear(this.card) ?? firstGear(cardLevel(this.card)));
  private readonly pulse = new Pulse();
  /** Other programs have kept the page from running since the last picture. */
  private held = false;
  private storyNext: (() => void) | null = null;
  /** From this moment on a page covers the whole picture, and nothing behind it has to be drawn. */
  private covered = Infinity;
  /** Another tab has saved, and this one does not show it yet. */
  stale = false;
  private busy = false;
  /** Won, but not told yet: by a flight that was left early, or by an old save. */
  private untold = noNews();

  constructor(root: HTMLElement) {
    const canvas = h('canvas', { id: 'view' });
    this.ui = h('div', { id: 'ui' });
    root.append(canvas, this.ui);
    setLang(this.saves.pilot?.settings.lang ?? 'cs');
    root.append(uprightNote());
    this.stage = new Stage(canvas, this.chosen ?? (GEARS[this.pace.gear] as Gear).level);
    this.adjust();
    this.stage.resize(innerWidth, innerHeight);
    this.input = new Input(canvas);
    this.input.onAction = (action, device) => {
      // For the browser a button of a gamepad is as good as a click, but it sends no event for it.
      if (device === 'gamepad' && navigator.userActivation?.hasBeenActive !== false) this.sound.unlock();
      return this.action(action, device);
    };
    this.input.onTap = (x, y) => this.tap(x, y);
    this.input.onLost = () => this.hold();
    this.input.onDevice = (device) => {
      root.dataset.device = device;
      this.run?.hud.keys(device);
      this.post?.run?.hud.keys(device);
    };
    this.speaker.onLine = (who, text, seconds) => (this.run?.hud ?? this.post?.run?.hud.board)?.say(who, text, seconds);
    addEventListener('resize', () => {
      this.stage.resize(innerWidth, innerHeight);
      if (innerWidth > innerHeight * 0.95) return;
      // The page asks to turn the screen; meanwhile nothing is missed.
      root.querySelector('.upright')?.replaceWith(uprightNote(this.post?.upright));
      this.hold();
    });
    addEventListener('pointerdown', () => this.sound.unlock(), true);
    addEventListener('keydown', () => this.sound.unlock(), true);
    addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.hold();
        this.sound.suspend(true);
      } else {
        this.sound.suspend(false);
        if (this.stale) this.refresh();
      }
    });
    // The game is open twice: going on with the old state would wipe out what was achieved in the other tab.
    addEventListener('storage', (e) => {
      if (!this.saves.receive(e)) return;
      this.stale = true;
      if (!document.hidden) this.refresh();
    });
    // Brought back by the browser as it was left, without the news from other tabs.
    addEventListener('pageshow', (e) => {
      if (e.persisted) location.reload();
    });
    addEventListener('contextmenu', (e) => e.preventDefault());
    this.applyVolumes();
  }

  get pilot(): Pilot {
    const p = this.saves.pilot;
    if (!p) throw new Error('No pilot');
    return p;
  }

  private applyVolumes(): void {
    const s = this.saves.pilot?.settings;
    this.sound.setVolumes({ music: s?.music ?? 0.6, sfx: s?.sfx ?? 0.85, voice: s?.voice ?? 1 });
  }

  // --------------------------------------------------------------------------- quality

  /** The quality chosen in the settings, or null when the game finds the best one by itself. */
  private get chosen(): QualityLevel | null {
    const asked = this.saves.pilot?.settings.quality ?? 'auto';
    return asked === 'auto' ? null : asked;
  }

  /** For the scene on the screen. */
  private adjust(): void {
    const { chosen } = this;
    const { level, scale } = GEARS[this.pace.gear] as Gear;
    this.stage.lighten(chosen ?? level, chosen ? 1 : scale);
  }

  /** Before a new scene is built. */
  equip(): void {
    const { chosen } = this;
    if (chosen) {
      this.stage.setQuality(chosen);
      return;
    }
    const { level, scale } = this.pace.build();
    this.stage.setQuality(level, scale);
  }

  /** `gap`: milliseconds since the last picture. */
  private watchSpeed(gap: number): void {
    if (this.chosen || document.hidden || gap > 1500) this.pace.rest();
    else if (this.pace.picture(gap, this.held)) {
      this.adjust();
      rememberGear(this.card, this.pace.gear);
    }
  }

  // ------------------------------------------------------------------------------ start

  async start(loading: HTMLElement): Promise<void> {
    const bar = loading.querySelector<HTMLElement>('.bar i');
    let share = 0;
    this.stage.assets.onProgress = (value) => {
      share = Math.max(share, value * 0.94);
      if (bar) bar.style.width = `${share * 100}%`;
    };
    const world = this.saves.pilot?.world ?? 1;
    const [settle] = await Promise.all([this.pack(world), this.stage.loadCore(), this.fonts()]);
    await settle();
    if (bar) bar.style.width = '100%';
    this.stage.assets.onProgress = null;
    this.last = performance.now();
    requestAnimationFrame(this.frame);
    setInterval(() => this.pulse.beat(performance.now()), 10);
    void this.sound.preload();
    // Browsers look for their voices only when somebody asks. By the first task they have to be there.
    Sound.readingVoice(lang(), true);
    this.homeMusic();
    loading.classList.add('gone');
    setTimeout(() => loading.remove(), 800);
    if (this.saves.data.pilots.length === 0) this.openNewPilot(true);
    else {
      this.adopt();
      this.openTitle(true);
    }
    this.lookAhead();
  }

  /** Loads what the scene behind the menus of a world is made of. What comes back puts it on the stage. */
  private async pack(world: 1 | 2): Promise<() => Promise<void>> {
    const { assets } = this.stage;
    if (world === 2) {
      const { PostWorld } = await patiently(() => import('./post-world'));
      await PostWorld.load(assets);
      return async () => {
        const post = new PostWorld(this);
        this.post = post;
        if (!post.home) return;
        await this.compile(post.home.scene);
        post.home.render();
      };
    }
    await Promise.all([assets.group('trees'), assets.group('town')]);
    return async () => {
      this.home = this.settleIn();
      await this.compile(this.home.scene);
      this.home.render();
    };
  }

  /** To the title of a world, which is remembered for the next time. */
  toWorld(world: 1 | 2): void {
    const { pilot } = this;
    pilot.world = world;
    this.saves.save();
    void this.travel(world, this.toTitle);
  }

  /** Puts the scene of a world behind the menus and takes the other one away. */
  private async travel(world: 1 | 2, then: () => void): Promise<void> {
    if (this.busy) return;
    if (world === (this.post ? 2 : 1)) {
      then();
      return;
    }
    this.busy = true;
    const bar = h('i');
    const cover = h('div', { class: 'screen loading' }, h('h2', { style: { fontSize: '3.2rem', color: 'var(--gold)' } }, t(world === 2 ? 'worldPost' : 'world')), h('div', { class: 'bar' }, bar));
    this.open(null);
    this.ui.append(cover);
    this.speaker.stop();
    this.sound.stopLoops();
    this.sound.playMusic(null, 0.8);
    this.stage.assets.onProgress = (value) => (bar.style.width = `${value * 90}%`);
    try {
      const settle = await this.pack(world);
      this.home?.dispose();
      this.home = null;
      this.post?.dispose();
      this.post = null;
      this.equip();
      await settle();
    } catch (error) {
      console.error(error);
      bar.parentElement?.replaceWith(loadAgain());
      this.open(cover);
      return;
    }
    this.stage.assets.onProgress = null;
    this.busy = false;
    cover.classList.add('gone');
    setTimeout(() => cover.remove(), 750);
    this.homeMusic();
    then();
  }

  private homeMusic(): void {
    if (this.post) {
      this.post.music();
      return;
    }
    this.sound.playMusic('title');
    void this.sound.loop('amb_night', 1.5);
  }

  /** The scene behind the menus, with the bat that flies now. */
  private settleIn(): Home {
    const { pilot } = this.saves;
    const home = pilot ? new Home(this.stage, lookOf(pilot), pilot.bat) : new Home(this.stage, newPilot('').look);
    home.wantPhase = moonlight(pilot);
    home.update(0.016);
    return home;
  }

  /** Only what will be seen next is loaded ahead: the story, the faces, the landscape of the present chapter. */
  private lookAhead(): void {
    if (this.post) return;
    const { pilot } = this.saves;
    const next = pilot && measure(pilot, 'levels') > 0 ? (nextFlight(pilot) ?? 'storm') : null;
    const chapter = PLACES.find((c) => next && c.levels.includes(next));
    loadPictures([
      ...(pilot?.seen.includes('intro') ? [] : this.pages('intro').map((p) => p.picture)),
      ...['echo', 'jiskra', 'kapitan', 'komarula'].map((who) => `face-${who}`),
      ...(chapter ? [`chapter-${chapter.id}`, ...chapter.levels.map((id) => `level-${id}`)] : []),
    ]);
  }

  private async fonts(): Promise<void> {
    const sample = 'ěščřžýáíéúůďťň 0123456789';
    await Promise.all([document.fonts.load("800 100px 'Baloo 2 Variable'", sample), document.fonts.load("700 20px 'Nunito Variable'", sample)]).catch(() => undefined);
  }

  /** Compiles all shaders of a scene before it is shown. */
  async compile(scene: THREE.Scene): Promise<void> {
    const { renderer, camera } = this.stage;
    try {
      await Promise.all([renderer.compileAsync(scene, camera), this.stage.quality.shadows ? this.stage.shadow.warm(renderer) : null]);
    } catch {
      renderer.compile(scene, camera);
    }
  }

  // ------------------------------------------------------------------------------ frame

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    this.held = this.pulse.begin(performance.now());
    this.draw(now);
    this.pulse.end(performance.now());
  };

  private draw(now: number): void {
    const gap = now - this.last;
    const dt = Math.min(0.1, Math.max(0, gap / 1000));
    this.last = now;
    this.input.poll();
    if (now > this.covered) {
      this.pace.rest();
      return;
    }
    const { run, post } = this;
    if (post) {
      if (post.frame(dt, now)) this.watchSpeed(gap);
      else this.pace.rest();
      return;
    }
    if (run) {
      if (!this.paused) {
        this.stage.tick(dt);
        this.fly(run, dt, now);
        this.watchSpeed(gap);
      } else this.pace.rest();
      if (this.run) run.show.render();
      return;
    }
    if (this.home && !this.busy) {
      this.stage.tick(dt);
      this.home.look(this.input.pointer.x, this.input.pointer.y);
      this.home.update(dt);
      this.home.render();
      this.watchSpeed(gap);
    } else this.pace.rest();
  }

  private fly(run: Run, dt: number, now: number): void {
    const { flight, show, hud, track } = run;
    const open = run.lesson !== null;
    run.clock += dt;
    let first = true;
    // With the mouse, the ring marks what a click would strike.
    flight.pointed = flight.challenge && this.input.device === 'mouse' && this.input.pointer.active ? this.answerAt(run, this.input.pointer.x, this.input.pointer.y) : -1;
    while (run.clock >= STEP) {
      run.clock -= STEP;
      if (open) continue;
      const f = flight.path.frame(flight.s);
      const steer = this.input.steer({ x: flight.x / Math.max(1, f.width), y: flight.y / Math.max(1, f.height) }, show.shift);
      const input: FlightInput = {
        x: steer.x,
        y: steer.y,
        dash: first && this.input.take('dash'),
        echo: first && this.input.take('echo'),
        turbo: first && this.input.take('turbo'),
      };
      first = false;
      flight.step(input);
      for (const event of flight.events.splice(0)) this.event(run, event);
      if (this.run !== run) return;
    }
    const c = flight.challenge;
    // Whoever is speaking finishes first. Only what is said about the page itself may go on while she reads.
    const quiet = !this.speaker.busy || (!c?.lesson && /\.(page|whole)$/.test(this.speaker.line ?? ''));
    if (c && (c.lesson || c.reading) && !run.lesson && c.t > 0.5 && (quiet || c.t > PATIENCE)) {
      const { lesson, reading } = c;
      if (!quiet) {
        this.speaker.stop();
        hud.hushSpeech();
      }
      this.sound.play(lesson ? 'ui_open' : 'book_open');
      this.input.flying = false;
      const done = (): void => {
        run.lesson = null;
        this.input.flying = true;
        this.input.clear();
        // She has read it, so nobody has to tell her to take her time any more.
        this.speaker.stop();
        hud.hushSpeech();
        if (lesson) flight.lessonSeen();
        else flight.pageRead();
        this.sound.play(lesson ? 'ui_ok' : 'leaf');
      };
      // First what is new about such tasks, then the page itself.
      if (!lesson) this.speaker.chat('page.', 1, 0);
      run.lesson = lesson ? hud.openLesson(lesson, done) : hud.openPage(reading as NonNullable<typeof reading>, done);
    }
    // Reading aloud takes its turn as well.
    if (run.unread && c?.phase === 'think' && !this.speaker.busy) {
      run.unread = false;
      this.readTask();
    }
    show.edge = hud.edge;
    show.aside = hud.aside;
    show.cover = hud.cover;
    show.update(dt, run.clock / STEP);
    hud.update(now);
    track.update();
    if (show.hero.stroke && !c) this.sound.play('flap', { gain: 0.16, rate: 0.94 + Math.random() * 0.12 });
    if (flight.finished) {
      run.over += dt;
      // Whoever has the last word finishes it.
      if (run.over > (this.speaker.busy ? PATIENCE : 1.5) && !run.booked) this.finish(run);
    }
  }

  private event(run: Run, event: FlightEvent): void {
    const { pilot } = this;
    if (event.type === 'say' && !heard(event.line, pilot.settings.disabled)) return;
    run.show.handle(event);
    run.hud.handle(event);
    run.track.event(event);
    switch (event.type) {
      case 'challenge':
        if (event.phase === 'start') run.unread = pilot.settings.autoRead;
        // The last strike must not become a dash.
        if (event.phase === 'end') {
          this.input.take('dash');
          // Words that went wrong and pages that were read are kept, even if she leaves now.
          pilot.learn = run.learner.state;
          this.saves.save();
        }
        break;
      case 'answer':
        run.unread = false;
        run.streak = Math.max(run.streak, event.streak);
        break;
      case 'learn':
        run.learned.push(event.event);
        pilot.learn = run.learner.state;
        run.news = addNews(run.news, settle(pilot));
        this.saves.save();
        break;
      default:
        break;
    }
    const at = run.patrol ? null : breakOff(run.flight, event);
    if (at) {
      pilot.pause = { level: run.id as LevelId, mode: run.mode, at };
      this.saves.save();
    }
  }

  /** What the voice says. The page itself is not read aloud before the answer: reading it is the exercise. */
  private spoken(task: Task): Text {
    const make = (code: 'cs' | 'en'): string => {
      const answers = task.mechanic === 'pick' ? task.options.flatMap(({ label, text }) => (text ? [`${label}: ${text[code]}`] : [])) : [];
      return toSpeech([task.story?.[code], (task.spoken ?? task.prompt)[code], ...answers].filter(Boolean).join(' '), code);
    };
    return { cs: make('cs'), en: make('en') };
  }

  private readTask(): void {
    const c = this.run?.flight.challenge;
    if (!c || this.paused) return;
    this.run?.hud.hushSpeech();
    this.speakTask(c.task);
  }

  speakTask(task: Task): void {
    this.speaker.stop();
    this.sound.read(tr(this.spoken(task)), lang(), this.pilot.settings.onlineVoice);
  }

  readonly readText = (text: Text, code = lang()): void => {
    this.speaker.stop();
    this.sound.read(toSpeech(text[code], code), code, this.pilot.settings.onlineVoice);
  };

  /** Menus offer to read aloud only where the browser has a voice for it. */
  readerIn(code: Lang = lang()): ((text: Text) => void) | null {
    return Sound.readingVoice(code, this.pilot.settings.onlineVoice) ? (text) => this.readText(text, code) : null;
  }
  private get reader(): ((text: Text) => void) | null {
    return this.readerIn();
  }

  // ------------------------------------------------------------------------------ input

  /** Returns true when a menu, a page or the number pad took the press, so that the flight must not get it. */
  private action(action: Action, device: Device): boolean {
    const { run } = this;
    if (this.storyNext && (action === 'dash' || action === 'confirm')) {
      this.goOn(action, device, this.storyNext);
      return true;
    }
    const taken = this.post?.run?.action(action, device) ?? null;
    if (taken !== null) return taken;
    if (run?.lesson) {
      const page = run.hud.root.querySelector<HTMLElement>('.lesson');
      if (page && (action === 'left' || action === 'right')) moveFocus(page, action);
      else this.goOn(action, device, run.lesson.next);
      return true;
    }
    if (run && !this.paused && !run.flight.finished) {
      if (device === 'gamepad' && run.hud.typePad(action)) return true;
      if (action === 'pause') this.pause();
      else if (action === 'hint') {
        this.input.take('hint');
        run.flight.hint();
      } else if (action === 'read') {
        this.input.take('read');
        this.readTask();
      } else {
        const index = (['one', 'two', 'three', 'four'] as const).indexOf(action as 'one');
        if (index >= 0 && run.flight.challenge?.task.mechanic !== 'lock') run.flight.strike(index);
      }
      return false;
    }
    // Whoever knows the last words by heart goes straight on to the results.
    if (run && run.over > 1.5 && !run.booked && (action === 'dash' || action === 'confirm')) this.speaker.stop();
    if (!this.screen) return false;
    if (action === 'left' || action === 'right' || action === 'up' || action === 'down') {
      const now = document.activeElement;
      // The keyboard does this by itself.
      if (now instanceof HTMLInputElement && now.type === 'range' && (action === 'left' || action === 'right')) {
        now.valueAsNumber += action === 'left' ? -0.1 : 0.1;
        now.dispatchEvent(new Event('input'));
      } else moveFocus(this.screen, action);
      this.sound.play('ui_move', { gain: 0.6 });
    } else if (action === 'confirm' || (action === 'dash' && device === 'keyboard' && !(document.activeElement instanceof HTMLButtonElement))) this.push(this.screen);
    else if (action === 'pause' || action === 'back') this.back?.();
    this.input.clear();
    return true;
  }

  /** Presses the chosen button. Many screens draw their buttons anew after that, and the choice must not get lost. */
  private push(screen: HTMLElement): void {
    const first = (): HTMLElement | null => screen.querySelector<HTMLElement>('[data-first]');
    const now = document.activeElement;
    if (!(now instanceof HTMLElement) || !screen.contains(now)) {
      first()?.click();
      return;
    }
    // Nobody writes with a gamepad: on to the next thing.
    if (now instanceof HTMLInputElement && now.type === 'text') {
      moveFocus(screen, 'down');
      return;
    }
    const place = choosable(screen).indexOf(now);
    now.click();
    if (this.screen === screen && !screen.contains(document.activeElement)) (choosable(screen)[place] ?? first())?.focus();
  }

  /**
   * The next page of a story or a lesson. The browser itself presses a focused button when the space
   * bar is released; one press must never turn two pages.
   */
  goOn(action: Action, device: Device, next: () => void): void {
    const button = document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
    if (device === 'gamepad' && action === 'confirm') {
      if (button) button.click();
      else next();
    } else if (device === 'keyboard' && action === 'dash' && !button) next();
    this.input.take('dash');
  }

  /** A click or tap into the picture strikes the lantern that was hit. */
  private tap(x: number, y: number): void {
    this.post?.run?.tap(x, y);
    const { run } = this;
    const c = run?.flight.challenge;
    if (!run || !c || this.paused || run.lesson || c.phase !== 'think' || !c.revealed) return;
    const best = this.answerAt(run, x, y, 0.3);
    if (best >= 0) {
      run.flight.strike(best);
      this.input.take('dash');
    } else if (this.input.device === 'touch') this.input.take('dash');
  }

  /** The answer nearest to a point of the screen, or -1 when all are farther than `reach`. */
  private answerAt(run: Run, x: number, y: number, reach = Infinity): number {
    const { camera } = this.stage;
    let best = -1;
    let distance = reach;
    run.flight.challenge?.options.forEach((o, i) => {
      if (o.gone) return;
      const p = run.show.actors.optionPosition(i, point);
      if (!p) return;
      p.project(camera);
      const d = Math.hypot((p.x - x) * camera.aspect, p.y - y);
      if (d < distance) {
        distance = d;
        best = i;
      }
    });
    return best;
  }

  // ---------------------------------------------------------------------------- screens

  /** `covers`: the screen has a picture of its own, and nothing behind it can be seen. */
  open(screen: HTMLElement | null, back: (() => void) | null = null, covers = false): void {
    this.screen?.remove();
    this.screen = screen;
    this.back = back;
    this.input.flying = false;
    this.covered = covers ? performance.now() + 700 : Infinity;
    if (!screen) return;
    this.ui.append(screen);
    screen.addEventListener('click', (e) => {
      const button = (e.target as HTMLElement).closest('button');
      if (!button) return;
      if (button.getAttribute('aria-disabled') === 'true') this.sound.play('lock_no', { gain: 0.5 });
      else this.sound.play(button.hasAttribute('data-back') ? 'ui_back' : 'ui_ok', { gain: 0.8 });
    });
    screen.dispatchEvent(new Event('open'));
    const { device } = this.input;
    // With a gamepad there is no pointer: something has to be chosen from the start.
    const first = screen.querySelector<HTMLElement>('[data-first]') ?? (device === 'gamepad' ? choosable(screen)[0] : null);
    if (device !== 'touch') first?.focus({ preventScroll: true });
    this.input.clear();
  }

  readonly skillName = (id: SkillId): string => tr(SKILL_INFO[id].name);

  /** Everything around the title leads back to it. */
  private readonly toTitle = (): void => this.openTitle();

  /** The menus of world 2 (null while the player is in world 1). */
  get office(): PostOffice | null {
    return this.post?.office ?? null;
  }

  openTitle(greet = false): void {
    if (this.stale) this.adopt();
    if (this.pilot.world !== (this.post ? 2 : 1)) {
      void this.travel(this.pilot.world, () => this.openTitle(greet));
      return;
    }
    if (this.post) {
      this.post.office.openTitle(greet);
      return;
    }
    if (this.tell(this.toTitle)) return;
    const { pilot } = this;
    this.home?.show('title');
    this.home?.hide(false);
    if (this.home) this.home.wantPhase = moonlight(pilot);
    const next = onward(pilot);
    const nameOf = (id: LevelId): string => tr(LEVELS[id].name);
    const view = {
      label: t(next.to === 'pause' ? 'goOn' : 'fly'),
      where: next.to === 'pause' ? nameOf(next.pause.level) : next.to === 'flight' ? nameOf(next.level) : t('levels'),
      corners: corners(pilot, today()),
    };
    this.open(
      titleScreen(pilot, view, {
        go: () => {
          if (next.to === 'pause') void this.launch(next.pause.level, { mode: next.pause.mode, resume: true });
          else if (next.to === 'flight') void this.launch(next.level);
          else this.openMap();
        },
        to: (corner) => this.visit(corner),
        settings: () => this.openSettings(this.toTitle),
        parents: () => this.askParents(),
        pilots: () => this.openPilots(),
        world: () => this.toWorld(2),
      }),
    );
    if (greet && pilot.days.length > 0) {
      // The browser lets the voice out after the first click.
      addEventListener('pointerdown', () => setTimeout(() => !this.run && this.speaker.chat('hello.', 1, 0), 500), { once: true });
    }
  }

  private visit(corner: Corner): void {
    switch (corner) {
      case 'map':
        this.openMap();
        break;
      case 'patrol':
        this.openPatrol(this.toTitle);
        break;
      case 'crew':
        this.openCrew();
        break;
      case 'school':
        this.openSchool();
        break;
      case 'wardrobe':
        this.openWardrobe();
        break;
      case 'album':
        this.openAlbum();
        break;
      case 'pages':
        this.openBook();
        break;
      case 'feats':
        this.openFeats();
        break;
      case 'stars':
        this.openStars();
        break;
    }
  }

  /** Good news that nobody has heard yet. Returns false when there is none. */
  private tell(then: () => void): boolean {
    const { pilot, untold } = this;
    this.untold = noNews();
    const list = cards(pilot, untold, standing(pilot), []);
    if (list.length === 0) return false;
    this.home?.show('far');
    const screen = newsScreen(list, this.cardHooks(), then);
    this.open(screen, () => screen.querySelector<HTMLElement>('[data-more]')?.click());
    return true;
  }

  private cardHooks(): CardHooks {
    return {
      pilot: this.pilot,
      skillName: this.skillName,
      sound: (id: string, options?: { gain?: number; rate?: number }) => this.sound.play(id, options),
      say: (id: string) => {
        this.speaker.stop();
        this.speaker.say(id);
      },
      chat: (prefix: string) => this.speaker.chat(prefix, 1, 0),
      read: this.reader,
      pick: (bat: HeroId) => this.pick(bat),
      school: () => this.openSchool(),
    };
  }

  /** This bat flies from now on. */
  private pick(bat: HeroId): void {
    const { pilot } = this;
    if (pilot.bat === bat || !pilot.crew.includes(bat)) return;
    pilot.bat = bat;
    this.saves.save();
    this.home?.setLook(lookOf(pilot), bat);
  }

  openPilots(): void {
    this.open(
      pilotsScreen(this.saves.data.pilots, this.saves.data.current, (id) => {
        this.saves.select(id);
        this.adopt();
        this.openTitle();
      }, () => this.openNewPilot(false), this.toTitle),
      this.toTitle,
    );
  }

  /** Settings and looks of the chosen pilot take effect. */
  adopt(): void {
    const { pilot } = this;
    this.stale = false;
    setLang(pilot.settings.lang);
    this.applyVolumes();
    this.adjust();
    this.home?.setLook(lookOf(pilot), pilot.bat, false);
    if (this.home) this.home.wantPhase = moonlight(pilot);
    this.post?.adopt();
    // An older save may have earned more than was known in its time.
    const news = settle(pilot);
    if (news.bats.length + news.feats.length + news.creatures.length === 0) return;
    this.untold = addNews(this.untold, news);
    this.saves.save();
  }

  /** Back to the title, with what another tab has saved. */
  refresh(): void {
    if (!this.saves.pilot) {
      location.reload();
      return;
    }
    // A story or a level that is just loading goes on; the flight after it takes the new data.
    if (this.busy || this.post?.busy || this.storyNext) return;
    if (this.run) this.goHome();
    else if (this.post?.run) this.post.goHome();
    else if (this.home || this.post) this.openTitle();
  }

  private openNewPilot(first: boolean): void {
    // Everybody begins in world 1.
    if (this.post) {
      void this.travel(1, () => this.openNewPilot(first));
      return;
    }
    const base = newPilot('').look;
    this.home?.show('title');
    this.home?.setLook(base, 'usak', false);
    const back = first ? null : (): void => {
      this.adopt();
      this.openPilots();
    };
    this.open(
      newPilotScreen(
        (fur) => this.home?.setLook({ ...base, fur }, 'usak'),
        (name, fur) => {
          const pilot = newPilot(name, lang());
          pilot.look.fur = fur;
          this.saves.add(pilot);
          this.adopt();
          this.story(this.pages('intro'), () => {
            pilot.seen.push('intro');
            this.saves.save();
            void this.launch('cave');
          });
        },
        back,
      ),
      back,
    );
    // The panel stands on the right, so the hero moves to the left.
    this.home?.show('wardrobe');
  }

  /** `at`: the flight to stand at, for those who come back from it. */
  private openMap(at?: LevelId): void {
    const { pilot } = this;
    const night = today();
    this.home?.show('far');
    this.open(
      mapScreen(pilot, { patrol: patrolOpen(pilot) ? patrolFor(pilot, night) : null, fresh: pilot.patrol.day !== night, waits: waiting(pilot)?.level ?? null, next: nextFlight(pilot), at }, {
        open: (id) => this.openBriefing(id),
        patrol: () => this.openPatrol(() => this.openMap()),
        back: this.toTitle,
      }),
      this.toTitle,
      true,
    );
  }

  private openBriefing(id: LevelId): void {
    const { pilot } = this;
    const back = (): void => this.openMap(id);
    const pause = waiting(pilot);
    this.open(
      briefingScreen(pilot, id, pause?.level === id ? pause : null, this.skillName, {
        fly: (mode, resume) => void this.launch(id, { mode, resume }),
        pick: (bat) => this.pick(bat),
        sound: (s) => this.sound.play(s),
        back,
      }),
      back,
      true,
    );
  }

  private openPatrol(back: () => void): void {
    const { pilot } = this;
    const night = today();
    this.home?.show('far');
    this.open(
      patrolScreen(pilot, patrolFor(pilot, night), night, {
        fly: () => void this.guard(),
        pick: (bat) => this.pick(bat),
        sound: (s) => this.sound.play(s),
        back,
      }),
      back,
      true,
    );
  }

  private openCrew(at?: HeroId): void {
    const { pilot } = this;
    const back = (): void => {
      this.home?.setLook(lookOf(pilot), pilot.bat, false);
      this.openTitle();
    };
    looked(pilot, 'place', 'crew');
    this.home?.show('crew');
    this.open(
      crewScreen(
        pilot,
        {
          show: (bat) => {
            this.home?.hide(bat === null);
            if (bat) this.home?.setLook(lookOf(pilot, bat), bat, false);
          },
          pick: (bat) => {
            this.pick(bat);
            this.sound.play('equip');
            this.home?.cheer();
          },
          dress: (bat) => this.openWardrobe(bat, () => this.openCrew(bat)),
          isNew: (bat) => bat !== 'usak' && isNew(pilot, 'bat', bat),
          looked: (bat) => looked(pilot, 'bat', bat),
          read: this.reader,
          back,
        },
        at,
      ),
      back,
    );
    this.saves.save();
  }

  private openSchool(back: () => void = this.toTitle): void {
    const { pilot } = this;
    this.home?.show('far');
    this.open(
      schoolScreen(pilot, {
        learn: (id) => {
          if (!learn(pilot, id)) return false;
          this.saves.save();
          this.sound.play('learn');
          this.speaker.stop();
          this.speaker.say('school.2');
          return true;
        },
        read: this.reader,
        sound: (s) => this.sound.play(s),
        back,
      }),
      back,
    );
    if (!isNew(pilot, 'place', 'school')) return;
    looked(pilot, 'place', 'school');
    this.saves.save();
    this.speaker.stop();
    this.speaker.say('school.1');
  }

  private openWardrobe(bat: HeroId = this.pilot.bat, then: () => void = this.toTitle): void {
    const { pilot } = this;
    const back = (): void => {
      this.home?.setLook(lookOf(pilot), pilot.bat, false);
      this.saves.save();
      then();
    };
    const fresh = newGoods(pilot).map(goodsKey);
    looked(pilot, 'item', ...fresh);
    this.home?.show('wardrobe');
    this.home?.hide(false);
    this.home?.setLook(lookOf(pilot, bat), bat, false);
    this.open(
      wardrobeScreen(pilot, bat, {
        preview: (look, who, turned) => {
          this.home?.setLook(look, who);
          this.home?.face(turned);
        },
        save: () => this.saves.save(),
        sound: (id) => this.sound.play(id),
        bought: () => this.speaker.chat('shop.wear', 0.8, 2),
        fresh: new Set(fresh),
        back,
      }),
      back,
    );
    this.saves.save();
  }

  private openAlbum(): void {
    const { pilot } = this;
    this.home?.show('far');
    this.open(
      albumScreen(pilot, {
        isNew: (id) => isNew(pilot, 'animal', id),
        looked: (id) => {
          looked(pilot, 'animal', id);
          this.saves.save();
        },
        read: this.reader,
        back: this.toTitle,
      }),
      this.toTitle,
    );
  }

  private openBook(): void {
    const { pilot } = this;
    this.home?.show('far');
    this.open(
      bookScreen(pilot, {
        isNew: (id) => isNew(pilot, 'page', id),
        looked: (id) => {
          looked(pilot, 'page', id);
          this.saves.save();
        },
        sound: (s) => this.sound.play(s, { gain: 0.8 }),
        // The pages are Czech, whatever the language of the game is.
        read: Sound.readingVoice('cs', pilot.settings.onlineVoice)
          ? (text) => {
              this.speaker.stop();
              this.sound.read(toSpeech(text, 'cs'), 'cs', pilot.settings.onlineVoice);
            }
          : null,
        back: this.toTitle,
      }),
      this.toTitle,
    );
  }

  private openFeats(): void {
    const { pilot } = this;
    this.home?.show('far');
    this.open(featsScreen(pilot, (id) => isNew(pilot, 'feat', id), this.toTitle), this.toTitle);
    looked(pilot, 'feat', ...pilot.feats);
    this.saves.save();
  }

  private views(): SkillView[] {
    const learner = this.learner(this.pilot);
    const byId = new Map(learner.view().map((v) => [v.skill, v]));
    return SKILLS.map((id) => {
      const v = byId.get(id);
      return {
        id,
        name: SKILL_INFO[id].name,
        strand: SKILL_INFO[id].strand,
        tier: v?.tier ?? 1,
        stars: v?.stars ?? { 1: 0, 2: 0, 3: 0 },
        attempts: v?.attempts ?? 0,
        firstTryRate: v?.firstTryRate ?? 0,
        pace: v?.pace ?? 0,
        status: v?.status ?? 'new',
      };
    });
  }

  private openStars(): void {
    this.home?.show('far');
    const { pilot } = this;
    // The sky of the last flight comes first. Without Czech there is only the one with numbers.
    const skills = this.views().filter(({ id }) => subjectOf(id) === 'maths' || hasCzech(pilot));
    const first: SubjectId = hasCzech(pilot) ? pilot.flown : 'maths';
    this.open(starMapScreen(skills, first, this.toTitle), this.toTitle);
    starsLooked(this.pilot);
    this.saves.save();
  }

  /** Whatever is behind the menus steps back. */
  private stepBack(): void {
    (this.post?.home ?? this.home)?.show('far');
  }

  openSettings(back: () => void): void {
    const { settings } = this.pilot;
    this.stepBack();
    const online = Sound.readingVoice(settings.lang, true);
    this.open(
      settingsScreen(
        settings,
        (key) => {
          if (key === 'music' || key === 'sfx' || key === 'voice') this.applyVolumes();
          if (key === 'lang') {
            setLang(settings.lang);
            this.openSettings(back);
          }
          if (key === 'quality') this.adjust();
          this.saves.save();
        },
        back,
        online === null ? 'none' : online.localService ? 'local' : 'online',
      ),
      back,
    );
  }

  /** The page for parents, behind a gate that children do not open. */
  askParents(back = this.toTitle): void {
    this.open(parentGate(() => this.openParents(back), back), back);
  }

  private openParents(back = this.toTitle): void {
    this.stepBack();
    const skills = this.views().map((v) => ({ ...v, goal: SKILL_INFO[v.id].goals[v.tier], exam: SKILL_INFO[v.id].exam, grade: SKILL_INFO[v.id].grade[v.tier] }));
    this.open(
      parentsScreen(this.pilot, this.saves.persistent, {
        skills,
        coming: this.learner(this.pilot).comingBack().map(({ word, due }) => ({ word, days: due - today() })),
        changed: () => this.saves.save(),
        exportSave: () => this.saves.export(),
        importSave: (text) => {
          const good = this.saves.import(text);
          if (good) this.adopt();
          return good;
        },
        remove: () => {
          this.saves.remove(this.pilot.id);
          if (this.saves.data.pilots.length === 0) this.openNewPilot(true);
          else {
            this.adopt();
            this.openTitle();
          }
        },
        back,
      }),
      back,
    );
  }

  // ------------------------------------------------------------------------------ story

  /** All lines that begin like this, each with its own picture or all with the same one. */
  pages(name: string, picture?: string): (StoryPage & { id: string })[] {
    return [...LINES.values()].filter((l) => l.id.startsWith(`${name}.`)).map((l) => ({ picture: picture ?? `story-${l.id.replace('.', '-')}`, who: l.who, text: { cs: l.cs, en: l.en }, id: l.id }));
  }

  story(pages: readonly (StoryPage & { id: string })[], done: () => void, { music = 'story', nameOf = (who: string): string => tr(NAMES[who] ?? { cs: '', en: '' }) } = {}): void {
    this.sound.playMusic(music);
    this.sound.stopLoops();
    this.speaker.stop();
    const finish = (): void => {
      this.storyNext = null;
      this.sound.hush();
      this.saves.save();
      this.open(null);
      done();
    };
    const story = storyScreen(
      pages,
      nameOf,
      async (i) => {
        await this.sound.say((pages[i] as { id: string }).id);
      },
      (id) => this.sound.play(id),
      finish,
    );
    this.open(story.root, finish, true);
    this.storyNext = story.next;
  }

  // ----------------------------------------------------------------------------- flight

  learner(pilot: Pilot): Learner {
    const { disabled, maxTier } = pilot.settings;
    return new Learner(pilot.learn ?? emptyLearnState(), { disabled, maxTier }, new Random(`${pilot.id}-${Date.now()}`), today());
  }

  /** Starts a flight of the map. `resume`: goes on where it was broken off, if that still fits. */
  async launch(id: LevelId, { mode = 'normal', resume = false }: { mode?: ModeId; resume?: boolean } = {}): Promise<void> {
    if (this.busy || !levelOpen(this.pilot, id) || !modeOpen(this.pilot, id, mode)) return;
    const { pilot } = this;
    // The library has a beginning of its own, told before the first flight into it.
    const beginning = inLibrary(id) && !pilot.seen.includes('library') ? this.pages('library') : [];
    if (beginning.length > 0) {
      pilot.seen.push('library');
      this.story(beginning, () => void this.launch(id, { mode, resume }));
      return;
    }
    const pause = resume ? waiting(pilot) : null;
    const from = pause?.level === id && pause.mode === mode ? pause.at : null;
    // Whoever starts anew does not want to go on later from the old place.
    if (!from && pilot.pause?.level === id) pilot.pause = null;
    await this.depart({ id, mode, patrol: null, from, ...setUp(LEVELS[id], mode, pilot.settings.calm, pilot.bat) });
  }

  /** Starts the patrol of this night. */
  async guard(): Promise<void> {
    const { pilot } = this;
    if (this.busy || !patrolOpen(pilot)) return;
    const patrol = patrolFor(pilot, today());
    await this.depart({ id: 'patrol', mode: 'normal', patrol, from: null, level: patrol.level, pace: patrol.pace * (pilot.settings.calm ? CALM : 1), dark: patrol.dark });
  }

  private async depart(plan: Plan): Promise<void> {
    const { level, mode } = plan;
    this.busy = true;
    this.equip();
    this.speaker.stop();
    this.sound.stopLoops();
    this.sound.playMusic(null, 0.8);
    this.sound.preloadMusic(level.music);
    if (inLibrary(level.scenery ?? level.id)) void this.sound.preload('library');
    const trial = MODES.find((m) => m.id === mode);
    const cover = h(
      'div',
      { class: 'screen loading' },
      h(
        'div',
        { style: { textAlign: 'center' } },
        h('h2', { style: { fontSize: '3.2rem', color: 'var(--gold)' } }, tr(level.name)),
        h('p', { style: { fontSize: '1.4rem', marginTop: '0.8rem' } }, plan.patrol ? `${tr(plan.patrol.omen.name)}. ${tr(level.motto)}` : trial ? `${tr(trial.name)}. ${tr(trial.text)}` : tr(level.motto)),
      ),
      h('div', { class: 'bar' }, h('i')),
    );
    this.open(null);
    this.ui.append(cover);
    try {
      await this.prepare(plan, cover);
    } catch (error) {
      console.error(error);
      cover.querySelector('.bar')?.replaceWith(loadAgain());
      this.open(cover);
    }
  }

  /** Loads and builds a level behind its cover, then lets the flight begin. */
  private async prepare(plan: Plan, cover: HTMLElement): Promise<void> {
    const { id, level, pace, dark, from, patrol } = plan;
    const bar = cover.querySelector<HTMLElement>('i') as HTMLElement;
    const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
    await pause(60);
    bar.style.width = '18%';
    const began = performance.now();
    const [scenery] = await Promise.all([sceneryFor(level), ...modelsOf(level).map((g) => this.stage.assets.group(g))]);
    bar.style.width = '55%';
    await pause(30);
    this.disposeRun();
    this.home?.dispose();
    this.home = null;
    if (this.stale) this.adopt();
    const { pilot } = this;
    const night = today();
    const learner = this.learner(pilot);
    const plays = id === 'patrol' ? pilot.patrol.day : (pilot.levels[id]?.plays ?? 0);
    const flight = new Flight(level, learner, `${pilot.id}-${id}-${plan.mode}-${plays}-${night}`, { perks: perksOf(pilot), pace, from });
    const options = { look: lookOf(pilot), bat: pilot.bat, own: lookOf(pilot, 'usak'), dark, lang, scenery, gentle: pilot.settings.gentle, sound: (s: string, more?: { gain?: number; rate?: number }) => this.sound.play(s, more) };
    const show = new Show(this.stage, flight, level, options);
    this.stage.sky.phase = moonlight(pilot);
    const trial = MODES.find((m) => m.id === plan.mode);
    const hud = new Hud(
      flight,
      {
        input: this.input,
        readTask: () => this.readTask(),
        readText: this.readText,
        canRead: () => this.reader !== null,
        skillName: this.skillName,
        sound: (s) => this.sound.play(s),
        head: (who) => head(pilot, who === 'hero' ? pilot.bat : (flight.rival?.who ?? 'rezek')),
        called: (who) => (who === 'usak' ? pilot.name : tr(NAMES[who] ?? { cs: '', en: '' })),
        sign: patrol ? { icon: icon(OMEN_SIGNS[patrol.omen.id]), name: tr(patrol.omen.name) } : trial ? { icon: modeIcon(trial.id), name: tr(trial.name) } : null,
      },
      () => this.pause(),
    );
    const track = new Soundtrack(this.sound, this.speaker, flight, level);
    bar.style.width = '75%';
    show.update(0.016, 0);
    await this.compile(show.scene);
    show.render();
    show.render();
    bar.style.width = '100%';
    await pause(Math.max(250, 1300 - (performance.now() - began)));
    const run: Run = { ...plan, flight, show, hud, track, learner, night, learned: [], news: noNews(), before: standing(pilot), streak: flight.streak, lesson: null, unread: false, over: 0, booked: false, clock: 0 };
    this.run = run;
    this.paused = false;
    this.busy = false;
    this.ui.append(hud.root);
    this.input.clear();
    this.input.flying = true;
    (document.activeElement as HTMLElement | null)?.blur();
    track.start();
    void this.sound.loop(level.ambience, 1.5, 1.5);
    this.sound.setCalm(0);
    this.last = performance.now();
    cover.classList.add('gone');
    setTimeout(() => cover.remove(), 750);
    this.welcome(run);
    if (this.stale && !document.hidden) this.refresh();
    // What comes after the last flight of a chapter should be there in time.
    if (id === 'storm') loadPictures(this.pages('outro').map((p) => p.picture));
    else if (id !== 'patrol' && PLACES.some((c) => c.levels.at(-1) === id)) loadPictures([`story-chapter-${chapterOf(id)}`]);
  }

  /** The first words of a flight that is not flown as usual. */
  private welcome({ patrol, from, mode }: Run): void {
    if (patrol) {
      this.speaker.say('patrol.1');
      this.speaker.say('patrol.2');
    } else if (from) {
      this.sound.play('resume');
      this.speaker.say('resume.1');
    } else if (mode !== 'normal') {
      this.sound.play('mode');
      this.speaker.say(`mode.${mode}`);
    }
  }

  private disposeRun(): void {
    if (!this.run) return;
    this.run.hud.dispose();
    this.run.show.dispose();
    clearLabels();
    this.run = null;
  }

  /** Nobody can play at the moment: nothing may be missed. */
  private hold(): void {
    if (this.run && !this.run.flight.finished) this.pause();
    this.post?.hold();
  }

  private pause(): void {
    const { run } = this;
    if (!run || this.paused || run.lesson) return;
    this.paused = true;
    this.speaker.stop();
    run.track.hush();
    this.sound.play('ui_open');
    const resume = (): void => {
      this.open(null);
      this.paused = false;
      this.input.flying = true;
      this.input.clear();
      this.last = performance.now();
      run.track.start();
    };
    const kept = !run.patrol && this.pilot.pause?.level === run.id;
    const show = (): void =>
      this.open(
        pauseScreen(kept, {
          resume,
          restart: () => {
            this.paused = false;
            void (run.patrol ? this.guard() : this.launch(run.id as LevelId, { mode: run.mode }));
          },
          settings: () => this.openSettings(show),
          home: () => this.goHome(),
        }),
        resume,
      );
    show();
  }

  /** Out of a flight, to the title or to `where`. */
  private goHome(where: () => void = this.toTitle): void {
    // Whoever leaves early has still won what was won on the way.
    if (this.run && !this.run.booked) this.untold = addNews(this.untold, this.run.news);
    this.open(null);
    this.speaker.stop();
    this.disposeRun();
    this.paused = false;
    this.input.flying = false;
    this.sound.stopLoops();
    this.sound.setCalm(0);
    this.equip();
    this.home = this.settleIn();
    this.homeMusic();
    where();
  }

  private finish(run: Run): void {
    run.booked = true;
    const { pilot } = this;
    const { flight, patrol, level, mode } = run;
    const result = flight.result();
    pilot.learn = run.learner.state;
    const night = patrol ? bookPatrol(pilot, run.night, result, run.streak) : null;
    const booked = patrol ? null : bookFlight(pilot, level, result, mode, run.streak);
    const news = addNews(run.news, settle(pilot));
    this.saves.save();
    this.speaker.stop();
    this.sound.stopLoops();
    this.sound.setCalm(0);
    run.hud.hushSpeech();
    const next = nextFlight(pilot);
    const chapter = booked?.chapter && run.id !== 'storm' ? chapterOf(run.id as LevelId) : null;
    let told = false;
    /** The end of a chapter is told once, whatever comes next. */
    const leave = (go: () => void) => (): void => {
      if (!chapter || told) {
        go();
        return;
      }
      told = true;
      this.story(this.pages(`chapter.${chapter}`, `story-chapter-${chapter}`), go);
    };
    const home = leave(() => this.goHome());
    const show = (seen = false): void => {
      const screen = resultsScreen(
        {
          name: level.name,
          result,
          dust: booked?.dust ?? night?.dust ?? 0,
          record: booked ? booked.record && !booked.firstTime : (night?.record ?? false),
          cards: cards(pilot, news, run.before, run.learned),
          // The library has nothing to do with the moon.
          moon: booked?.firstTime && run.id !== 'patrol' && !inLibrary(run.id) ? t(run.id === 'storm' ? 'moonFull' : 'moonGrows') : null,
          ...(booked ? { flight: { level: run.id as LevelId, mode, badges: booked.badges, newBadges: booked.newBadges, trial: booked.trial !== null, secret: booked.secret, stones: result.gems } } : {}),
          ...(patrol && night ? { night: { omen: patrol.omen.name, sign: OMEN_SIGNS[patrol.omen.id], row: night.row } } : {}),
        },
        {
          ...this.cardHooks(),
          school: () => this.openSchool(() => show(true)),
          next: next ? leave(() => this.maybeRest(() => void this.launch(next))) : null,
          map: leave(() => this.goHome(() => this.openMap())),
          again: leave(() => this.maybeRest(() => void (patrol ? this.guard() : this.launch(run.id as LevelId, { mode })))),
          home,
        },
        seen,
      );
      this.open(screen, () => {
        const more = screen.querySelector<HTMLElement>('[data-more]');
        if (more) more.click();
        else home();
      });
      run.hud.root.style.opacity = '0';
    };
    if (run.id === 'storm' && booked?.firstTime) {
      run.hud.root.style.opacity = '0';
      this.story(this.pages('outro'), () => {
        this.sound.playMusic('victory');
        show();
      });
    } else show();
  }

  /** After a while Babička Echo suggests a rest, or somebody else in the other world. */
  maybeRest(go: () => void, { line: id = 'rest.1', home = (): void => this.goHome(), face = undefined as (() => HTMLElement) | undefined, more = undefined as string | undefined } = {}): void {
    const { rest } = this.pilot.settings;
    if (rest === 0 || performance.now() - this.playedSince < rest * 60000) {
      go();
      return;
    }
    this.playedSince = performance.now();
    const line = LINES.get(id) ?? (LINES.get('rest.1') as { cs: string; en: string });
    this.speaker.stop();
    void this.sound.say(id);
    this.open(restScreen({ cs: line.cs, en: line.en }, home, go, face?.(), more), go);
  }
}
const point = new THREE.Vector3();
