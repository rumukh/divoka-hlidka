import * as THREE from 'three';

import { pentatonic, semitones, Sound } from '../audio/sound';
import { Flight, STEP } from '../game/flight';
import { LEVELS } from '../game/levels';
import type { HeroLook } from '../game/looks';
import { LOOK_ITEMS } from '../game/looks';
import type { FlightEvent, FlightInput, LevelDef, LevelId } from '../game/types';
import { LEVEL_IDS } from '../game/types';
import { emptyLearnState, Learner, SKILL_INFO, SKILLS, toSpeech } from '../learn';
import type { LearnEvent, SkillId, Task, Text } from '../learn/types';
import { Random } from '../core/rng';
import { bookFlight, levelOpen, moonlight, newPilot, type Pilot, SaveStore, today } from '../save/save';
import { url } from '../view/assets';
import { Home } from '../view/home';
import { MODELS, sceneryOf } from '../view/scenes';
import { Show } from '../view/show';
import { type QualityLevel, Stage } from '../view/stage';
import { choosable, h, moveFocus } from '../ui/dom';
import { Hud } from '../ui/hud';
import {
  learnNews,
  levelsScreen,
  loadAgain,
  loadPictures,
  newPilotScreen,
  parentGate,
  parentsScreen,
  pauseScreen,
  pilotsScreen,
  resultsScreen,
  restScreen,
  settingsScreen,
  type SkillView,
  starMapScreen,
  storyScreen,
  titleScreen,
  uprightNote,
  wardrobeScreen,
} from '../ui/screens';
import { lang, setLang, t, tr } from '../ui/strings';
import { cardLevel, cardName, recalledGear, rememberGear } from './card';
import { type Action, type Device, Input } from './input';
import { firstGear, type Gear, GEARS, Pace } from './pace';
import { LINES, Speaker } from './speaker';

/** Everything between the browser and the parts of the game: screens, flights, sounds, saving. */

const face = (who: string): string => url(`img/face-${who}.webp`);
const NAMES: Record<string, Text> = {
  echo: { cs: 'Babička Echo', en: 'Grandma Echo' },
  jiskra: { cs: 'Jiskra', en: 'Jiskra' },
  komarula: { cs: 'Hraběnka Komárula', en: 'Countess Komárula' },
  kapitan: { cs: 'Kapitán', en: 'Captain' },
};

interface Run {
  id: LevelId;
  level: LevelDef;
  flight: Flight;
  show: Show;
  hud: Hud;
  learner: Learner;
  news: LearnEvent[];
  lesson: { next(): void } | null;
  /** Seconds since the end of the flight. */
  over: number;
  /** The result has been counted. */
  booked: boolean;
  clock: number;
  lastTarget: number;
}

export class Game {
  readonly stage: Stage;
  readonly sound = new Sound();
  readonly input: Input;
  readonly saves = new SaveStore();
  private readonly speaker = new Speaker(this.sound);
  private readonly ui: HTMLElement;
  private home: Home | null = null;
  private run: Run | null = null;
  private screen: HTMLElement | null = null;
  private back: (() => void) | null = null;
  private paused = false;
  private last = 0;
  private playedSince = performance.now();
  /** How much this computer can draw in time. */
  private readonly card = cardName();
  private readonly pace = new Pace(recalledGear(this.card) ?? firstGear(cardLevel(this.card)));
  private storyNext: (() => void) | null = null;
  /** From this moment on a story covers the whole picture, and nothing behind it has to be drawn. */
  private covered = Infinity;
  /** Another tab has saved, and this one does not show it yet. */
  private stale = false;
  private busy = false;

  constructor(root: HTMLElement) {
    const canvas = h('canvas', { id: 'view' });
    this.ui = h('div', { id: 'ui' });
    root.append(canvas, this.ui);
    const pilot = this.saves.pilot;
    setLang(pilot?.settings.lang ?? (navigator.language.startsWith('cs') || navigator.language.startsWith('sk') ? 'cs' : 'cs'));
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
    this.input.onDevice = (device) => {
      root.dataset.device = device;
      this.run?.hud.keys(device);
    };
    this.speaker.onLine = (who, text, seconds) => this.run?.hud.say(who, text, seconds);
    addEventListener('resize', () => {
      this.stage.resize(innerWidth, innerHeight);
      if (innerWidth > innerHeight * 0.95) return;
      // The page asks to turn the screen; meanwhile nothing is missed.
      root.querySelector('.upright')?.replaceWith(uprightNote());
      if (this.run && !this.run.flight.finished) this.pause();
    });
    addEventListener('pointerdown', () => this.sound.unlock(), true);
    addEventListener('keydown', () => this.sound.unlock(), true);
    addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (this.run && !this.paused && !this.run.flight.finished) this.pause();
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

  private get pilot(): Pilot {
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
  private equip(): void {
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
    else if (this.pace.picture(gap)) {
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
    const { assets } = this.stage;
    await Promise.all([this.stage.loadCore(), assets.group('trees'), assets.group('town'), this.fonts()]);
    this.home = new Home(this.stage, this.saves.pilot?.look ?? newPilot('').look);
    this.home.wantPhase = moonlight(this.saves.pilot);
    this.home.update(0.016);
    await this.compile(this.home.scene);
    this.home.render();
    if (bar) bar.style.width = '100%';
    this.stage.assets.onProgress = null;
    this.last = performance.now();
    requestAnimationFrame(this.frame);
    void this.sound.preload();
    // Browsers look for their voices only when somebody asks. By the first task they have to be there.
    Sound.readingVoice(lang(), true);
    this.sound.playMusic('title');
    void this.sound.loop('amb_night', 1.5);
    loading.classList.add('gone');
    setTimeout(() => loading.remove(), 800);
    if (this.saves.data.pilots.length === 0) this.openNewPilot(true);
    else this.openTitle(true);
    const intro = this.saves.pilot?.seen.includes('intro') ? [] : this.pages('intro').map((p) => p.picture);
    loadPictures([...intro, ...LEVEL_IDS.map((id) => `level-${id}.webp`), ...['echo', 'jiskra', 'kapitan', 'komarula'].map((who) => `face-${who}.webp`)]);
  }

  private async fonts(): Promise<void> {
    const sample = 'ěščřžýáíéúůďťň 0123456789';
    await Promise.all([document.fonts.load("800 100px 'Baloo 2 Variable'", sample), document.fonts.load("700 20px 'Nunito Variable'", sample)]).catch(() => undefined);
  }

  /** Compiles all shaders of a scene before it is shown. */
  private async compile(scene: THREE.Scene): Promise<void> {
    const { renderer, camera } = this.stage;
    try {
      await renderer.compileAsync(scene, camera);
    } catch {
      renderer.compile(scene, camera);
    }
  }

  // ------------------------------------------------------------------------------ frame

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    const gap = now - this.last;
    const dt = Math.min(0.1, Math.max(0, gap / 1000));
    this.last = now;
    this.input.poll();
    if (now > this.covered) {
      this.pace.rest();
      return;
    }
    const { run } = this;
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
  };

  private fly(run: Run, dt: number, now: number): void {
    const { flight, show, hud } = run;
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
    if (c?.lesson && !run.lesson && c.t > 0.5) {
      const { lesson } = c;
      this.speaker.stop();
      hud.hushSpeech();
      this.sound.play('ui_open');
      this.input.flying = false;
      run.lesson = hud.openLesson(lesson, face('echo'), () => {
        run.lesson = null;
        this.input.flying = true;
        this.input.clear();
        this.sound.hush();
        flight.lessonSeen();
        this.sound.play('ui_ok');
      });
    }
    show.edge = hud.edge;
    show.aside = hud.aside;
    show.update(dt, run.clock / STEP);
    hud.update(now);
    if (show.hero.stroke && !c) this.sound.play('flap', { gain: 0.16, rate: 0.94 + Math.random() * 0.12 });
    if (flight.finished) {
      run.over += dt;
      if (run.over > 1.5 && !run.booked) this.finish(run);
    }
  }

  // ----------------------------------------------------------------------------- events

  private event(run: Run, event: FlightEvent): void {
    const { flight, show, hud } = run;
    const { sound, speaker } = this;
    show.handle(event);
    hud.handle(event);
    const pan = THREE.MathUtils.clamp(flight.x / 12, -0.6, 0.6);
    switch (event.type) {
      case 'say':
        speaker.say(event.line);
        break;
      case 'section':
        // The waterfall is heard before it is seen.
        if (run.id === 'cave') void sound.loop('waterfall', event.zone === 'gate' ? 0.5 : event.zone === 'exit' ? 1.4 : 0, 1.2);
        break;
      case 'dust':
        sound.play('dust', { rate: pentatonic(Math.min(event.run - 1, 19)) * 0.75, gain: 0.5, pan });
        break;
      case 'catch':
        sound.play(['catch_a', 'catch_b', 'catch_c'][event.id % 3] as string, { rate: 0.94 + Math.min(10, event.combo) * 0.025, gain: 0.8, pan });
        break;
      case 'combo':
        sound.play('echo_found', { rate: semitones(event.level * 2 - 4), gain: 0.6 });
        if (event.level >= 3) speaker.chat('combo.', 0.7, 14);
        break;
      case 'sting':
        sound.play('sting');
        speaker.chat('crash.', 0.4, 12);
        break;
      case 'crash':
        sound.play(event.id % 2 ? 'bonk_a' : 'bonk_b');
        speaker.chat('crash.', 0.7, 9);
        break;
      case 'smash':
        sound.play('crystal_break', { gain: 0.8 });
        break;
      case 'ring':
        sound.play('ring', { gain: 0.9 });
        break;
      case 'gem':
        sound.play('gem');
        speaker.chat('gem.', 1, 3);
        break;
      case 'reveal':
        sound.play('echo_found');
        break;
      case 'stun':
        sound.play('stun', { gain: 0.5 });
        break;
      case 'dash':
        sound.play('dash', { gain: 0.8 });
        break;
      case 'echo':
        sound.play('echo', { gain: 0.9 });
        break;
      case 'turbo':
        sound.play(event.on ? 'turbo_on' : 'turbo_off');
        void sound.loop('turbo_loop', event.on ? 0.5 : 0, 0.3);
        if (event.on) speaker.chat('turbo.', 0.8, 8);
        break;
      case 'charged':
        sound.play('hint', { rate: semitones(5), gain: 0.7 });
        break;
      case 'fall':
        sound.play(event.landed ? 'crystal_break' : 'crystal_fall', { gain: event.landed ? 0.9 : 0.55, pan });
        break;
      case 'challenge': {
        const mechanic = flight.challenge?.task.mechanic;
        if (event.phase === 'start') {
          sound.play('slowmo_in', { gain: 0.8 });
          sound.setCalm(1);
          this.hum(run);
          if (mechanic === 'pick') {
            sound.play('captain_in', { delay: 0.35, gain: 0.8 });
            if (!speaker.busy) speaker.chat('cap.in', 0.5, 16);
          } else if (mechanic === 'hunt') sound.play('swarm_in', { delay: 0.2 });
          if (this.pilot.settings.autoRead && !flight.challenge?.lesson) setTimeout(() => this.readTask(), 1400);
        } else if (event.phase === 'end') {
          sound.play('slowmo_out', { gain: 0.8 });
          sound.setCalm(0);
          this.hum(run);
          this.input.take('dash');
        } else sound.play('ui_move');
        break;
      }
      case 'target':
        if (run.lastTarget !== event.index) sound.play('target', { gain: 0.35, rate: semitones(event.index * 2) });
        run.lastTarget = event.index;
        break;
      case 'answer':
        this.answered(run, event);
        break;
      case 'hint':
        sound.play('hint');
        break;
      case 'solution':
        speaker.stop();
        speaker.say('show.1');
        break;
      case 'learn':
        run.news.push(event.event);
        if (event.event.type === 'star') sound.play('star', { delay: 0.5 });
        if (event.event.type === 'tierUp') sound.play('unlock', { delay: 0.6 });
        this.pilot.learn = run.learner.state;
        this.saves.save();
        break;
      case 'cue':
        if (event.cue === 'quake') {
          sound.play('thunder_a', { rate: 0.7, gain: 0.8 });
          sound.play('thunder_b', { rate: 0.6, gain: 0.6, delay: 1.2 });
        } else if (event.cue === 'splash') sound.play('splash_l');
        else if (event.cue === 'bells') for (let i = 0; i < 4; i++) sound.play('bell', { delay: i * 0.9, gain: 0.8, rate: i % 2 ? semitones(-5) : 1 });
        else if (event.cue === 'frogs') for (let i = 0; i < 5; i++) sound.play(i % 2 ? 'frog_a' : 'frog_b', { delay: i * 0.24, pan: i / 2.5 - 1, rate: 0.9 + Math.random() * 0.3 });
        else if (event.cue === 'thunder') sound.play('lightning');
        break;
      case 'finish':
        sound.playMusic('victory', 0.6);
        void sound.loop('turbo_loop', 0);
        break;
      default:
        break;
    }
  }

  private answered(run: Run, event: Extract<FlightEvent, { type: 'answer' }>): void {
    const { sound, speaker } = this;
    const c = run.flight.challenge;
    const mechanic = c?.task.mechanic;
    // Nobody says "a fake lantern" where there is none.
    const unfit = mechanic === 'gates' ? ['wrong.1', 'wrong.2'] : mechanic === 'tunnel' || mechanic === 'lock' ? ['wrong.1', 'wrong.2', 'praise.6'] : [];
    if (event.correct) {
      if (!event.last) {
        sound.play('correct', { gain: 0.7, rate: semitones(Math.min(12, (c?.caught ?? 1) * 2 - 2)) });
        return;
      }
      sound.play('correct_big');
      sound.play('light', { delay: 0.25, gain: 0.8 });
      if (mechanic === 'lock') {
        sound.play('lock_ok');
        sound.play('gate_open', { delay: 0.3 });
      } else if (mechanic === 'gates' || mechanic === 'tunnel') sound.play('ring', { gain: 0.7 });
      else if (mechanic === 'pick') sound.play('captain_out', { delay: 0.1, gain: 0.7 });
      speaker.stop();
      if (c?.spec.boss) return;
      if ([3, 5, 8].includes(event.streak)) speaker.chat(`streak.${event.streak}`, 1, 0);
      else if (mechanic === 'pick' && Math.random() < 0.35) speaker.chat('cap.ouch', 1, 0);
      else speaker.chat('praise.', 0.9, 0, unfit);
    } else {
      sound.play('wrong');
      if (mechanic === 'lock') sound.play('lock_no');
      speaker.stop();
      if (mechanic === 'pick' && Math.random() < 0.4) speaker.chat('cap.ha', 1, 0);
      else speaker.chat('wrong.', 0.9, 0, unfit);
    }
  }

  /** The swarm in the fog hums until it is caught. */
  private hum(run: Run): void {
    void this.sound.loop('buzz', !this.paused && run.flight.challenge?.task.mechanic === 'hunt' ? 0.35 : 0, 0.6);
  }

  private spoken(task: Task): Text {
    const make = (code: 'cs' | 'en'): string => toSpeech([task.story?.[code], task.prompt[code]].filter(Boolean).join(' '), code);
    return { cs: make('cs'), en: make('en') };
  }

  private readTask(): void {
    const c = this.run?.flight.challenge;
    if (!c || this.paused) return;
    this.speaker.stop();
    this.run?.hud.hushSpeech();
    this.sound.read(tr(this.spoken(c.task)), lang(), this.pilot.settings.onlineVoice);
  }

  private readText(text: Text): void {
    this.sound.read(toSpeech(tr(text), lang()), lang(), this.pilot.settings.onlineVoice);
  }

  // ------------------------------------------------------------------------------ input

  /** Returns true when a menu, a page or the number pad took the press, so that the flight must not get it. */
  private action(action: Action, device: Device): boolean {
    const { run } = this;
    if (this.storyNext && (action === 'dash' || action === 'confirm')) {
      this.goOn(action, device, this.storyNext);
      return true;
    }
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
  private goOn(action: Action, device: Device, next: () => void): void {
    const button = document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
    if (device === 'gamepad' && action === 'confirm') {
      if (button) button.click();
      else next();
    } else if (device === 'keyboard' && action === 'dash' && !button) next();
    this.input.take('dash');
  }

  /** A click or tap into the picture strikes the lantern that was hit. */
  private tap(x: number, y: number): void {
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

  private open(screen: HTMLElement | null, back: (() => void) | null = null): void {
    this.screen?.remove();
    this.screen = screen;
    this.back = back;
    this.input.flying = false;
    if (!screen) return;
    this.ui.append(screen);
    screen.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button')) this.sound.play((e.target as HTMLElement).closest('[data-back]') ? 'ui_back' : 'ui_ok', { gain: 0.8 });
    });
    const { device } = this.input;
    // With a gamepad there is no pointer: something has to be chosen from the start.
    const first = screen.querySelector<HTMLElement>('[data-first]') ?? (device === 'gamepad' ? choosable(screen)[0] : null);
    if (device !== 'touch') first?.focus({ preventScroll: true });
    this.input.clear();
  }

  private skillName = (id: SkillId): string => tr(SKILL_INFO[id].name);

  openTitle(greet = false): void {
    if (this.stale) this.adopt();
    this.home?.show('title');
    if (this.home) this.home.wantPhase = moonlight(this.saves.pilot);
    this.open(
      titleScreen(this.pilot, {
        fly: () => this.openLevels(),
        wardrobe: () => this.openWardrobe(),
        stars: () => this.openStars(),
        settings: () => this.openSettings(() => this.openTitle()),
        parents: () => this.open(parentGate(() => this.openParents(), () => this.openTitle()), () => this.openTitle()),
        pilots: () => this.openPilots(),
      }),
    );
    if (greet && this.pilot.days.length > 0) {
      // The browser lets the voice out after the first click.
      addEventListener('pointerdown', () => setTimeout(() => !this.run && this.speaker.chat('hello.', 1, 0), 500), { once: true });
    }
  }

  private openPilots(): void {
    const back = (): void => this.openTitle();
    this.open(
      pilotsScreen(this.saves.data.pilots, this.saves.data.current, (id) => {
        this.saves.select(id);
        this.adopt();
        this.openTitle();
      }, () => this.openNewPilot(false), back),
      back,
    );
  }

  /** Settings and looks of the chosen pilot take effect. */
  private adopt(): void {
    this.stale = false;
    setLang(this.pilot.settings.lang);
    this.applyVolumes();
    this.adjust();
    this.home?.setLook(this.pilot.look, false);
    if (this.home) this.home.wantPhase = moonlight(this.pilot);
  }

  /** Back to the title, with what another tab has saved. */
  private refresh(): void {
    if (!this.saves.pilot) {
      location.reload();
      return;
    }
    // A story or a level that is just loading goes on; the flight after it takes the new data.
    if (this.busy || this.storyNext) return;
    if (this.run) this.goHome();
    else if (this.home) this.openTitle();
  }

  private openNewPilot(first: boolean): void {
    const base = newPilot('').look;
    this.home?.show('title');
    this.home?.setLook(base, false);
    const back = first ? null : (): void => {
      this.adopt();
      this.openPilots();
    };
    this.open(
      newPilotScreen(
        (fur) => this.home?.setLook({ ...base, fur }),
        (name, fur) => {
          const pilot = newPilot(name, lang());
          pilot.look.fur = fur;
          this.saves.add(pilot);
          this.adopt();
          void this.story('intro', () => this.launch('cave'));
        },
        back,
      ),
      back,
    );
    // The panel stands on the right, so the hero moves to the left.
    this.home?.show('wardrobe');
  }

  private openLevels(): void {
    this.home?.show('far');
    const back = (): void => this.openTitle();
    this.open(levelsScreen(this.pilot, this.skillName, (id) => void this.launch(id), back), back);
  }

  private openWardrobe(): void {
    const back = (): void => {
      this.home?.setLook(this.pilot.look, false);
      this.saves.save();
      this.openTitle();
    };
    this.home?.show('wardrobe');
    this.open(
      wardrobeScreen(this.pilot, {
        preview: (look: HeroLook, turned) => {
          this.home?.setLook(look);
          this.home?.face(turned);
        },
        save: () => this.saves.save(),
        sound: (id) => this.sound.play(id),
        bought: () => this.speaker.chat('shop.wear', 0.8, 2),
        starCount: () => this.starCount(),
        back,
      }),
      back,
    );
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

  private starCount(): number {
    return this.views().reduce((sum, s) => sum + s.stars[1] + s.stars[2] + s.stars[3], 0);
  }

  private openStars(): void {
    this.home?.show('far');
    const back = (): void => this.openTitle();
    this.open(starMapScreen(this.views(), back), back);
  }

  private openSettings(back: () => void): void {
    const { settings } = this.pilot;
    this.home?.show('far');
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

  private openParents(): void {
    this.home?.show('far');
    const back = (): void => this.openTitle();
    const skills = this.views().map((v) => ({ ...v, goal: SKILL_INFO[v.id].goals[v.tier], exam: SKILL_INFO[v.id].exam, grade: SKILL_INFO[v.id].grade[v.tier] }));
    this.open(
      parentsScreen(this.pilot, this.saves.persistent, {
        skills,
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

  private pages(name: 'intro' | 'outro'): { picture: string; who: string; text: { cs: string; en: string }; id: string }[] {
    return [...LINES.values()].filter((l) => l.id.startsWith(`${name}.`)).map((l) => ({ picture: `story-${l.id.replace('.', '-')}.webp`, who: l.who, text: { cs: l.cs, en: l.en }, id: l.id }));
  }

  private story(name: 'intro' | 'outro', done: () => void): void {
    const pages = this.pages(name);
    this.sound.playMusic('story');
    this.sound.stopLoops();
    this.speaker.stop();
    const finish = (): void => {
      this.storyNext = null;
      this.covered = Infinity;
      this.sound.hush();
      if (!this.pilot.seen.includes(name)) this.pilot.seen.push(name);
      this.saves.save();
      this.open(null);
      done();
    };
    const story = storyScreen(
      pages,
      (who) => tr(NAMES[who] ?? { cs: '', en: '' }),
      async (i) => {
        await this.sound.say((pages[i] as { id: string }).id);
      },
      (id) => this.sound.play(id),
      finish,
    );
    this.open(story.root, finish);
    this.storyNext = story.next;
    this.covered = performance.now() + 1000;
  }

  // ----------------------------------------------------------------------------- flight

  private learner(pilot: Pilot): Learner {
    const { disabled, maxTier } = pilot.settings;
    return new Learner(pilot.learn ?? emptyLearnState(), { disabled, maxTier }, new Random(`${pilot.id}-${Date.now()}`), today());
  }

  private async launch(id: LevelId): Promise<void> {
    if (this.busy || !levelOpen(this.pilot, id)) return;
    this.busy = true;
    this.equip();
    const level = LEVELS[id] as LevelDef;
    this.speaker.stop();
    this.sound.stopLoops();
    this.sound.playMusic(null, 0.8);
    this.sound.preloadMusic(level.music);
    const cover = h(
      'div',
      { class: 'screen loading' },
      h('div', { style: { textAlign: 'center' } }, h('h2', { style: { fontSize: '3.2rem', color: 'var(--gold)' } }, tr(level.name)), h('p', { style: { fontSize: '1.4rem', marginTop: '0.8rem' } }, tr(level.motto))),
      h('div', { class: 'bar' }, h('i')),
    );
    this.open(null);
    this.ui.append(cover);
    try {
      await this.prepare(id, level, cover);
    } catch (error) {
      console.error(error);
      cover.querySelector('.bar')?.replaceWith(loadAgain());
      this.open(cover);
    }
  }

  /** Loads and builds a level behind its cover, then lets the flight begin. */
  private async prepare(id: LevelId, level: LevelDef, cover: HTMLElement): Promise<void> {
    const bar = cover.querySelector<HTMLElement>('i') as HTMLElement;
    if (id === 'storm') loadPictures(this.pages('outro').map((p) => p.picture));
    const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
    await pause(60);
    bar.style.width = '18%';
    const began = performance.now();
    const [scenery] = await Promise.all([sceneryOf(level.chapter), ...MODELS[level.chapter].map((g) => this.stage.assets.group(g))]);
    bar.style.width = '55%';
    await pause(30);
    this.disposeRun();
    this.home?.dispose();
    this.home = null;
    if (this.stale) this.adopt();
    const pilot = this.pilot;
    const learner = this.learner(pilot);
    const flight = new Flight(level, learner, `${pilot.id}-${id}-${pilot.levels[id]?.plays ?? 0}-${today()}`);
    const show = new Show(this.stage, flight, level, { look: pilot.look, lang, scenery, gentle: pilot.settings.gentle, sound: (s, options) => this.sound.play(s, options) });
    this.stage.sky.phase = moonlight(pilot);
    const hud = new Hud(
      flight,
      {
        input: this.input,
        readTask: () => this.readTask(),
        readText: (text) => this.readText(text),
        canRead: () => Sound.readingVoice(lang(), this.pilot.settings.onlineVoice) !== null,
        skillName: this.skillName,
        sound: (s) => this.sound.play(s),
        face,
      },
      () => this.pause(),
    );
    bar.style.width = '75%';
    show.update(0.016, 0);
    await this.compile(show.scene);
    show.render();
    show.render();
    bar.style.width = '100%';
    await pause(Math.max(250, 1300 - (performance.now() - began)));
    const run: Run = { id, level, flight, show, hud, learner, news: [], lesson: null, over: 0, booked: false, clock: 0, lastTarget: -1 };
    this.run = run;
    this.paused = false;
    this.busy = false;
    this.ui.append(hud.root);
    this.input.clear();
    this.input.flying = true;
    (document.activeElement as HTMLElement | null)?.blur();
    this.sound.playMusic(level.music);
    void this.sound.loop(level.ambience, 1.5, 1.5);
    this.sound.setCalm(0);
    this.last = performance.now();
    cover.classList.add('gone');
    setTimeout(() => cover.remove(), 750);
    if (this.stale && !document.hidden) this.refresh();
  }

  private disposeRun(): void {
    if (!this.run) return;
    this.run.hud.dispose();
    this.run.show.dispose();
    this.run = null;
  }

  private pause(): void {
    const { run } = this;
    if (!run || this.paused || run.lesson) return;
    this.paused = true;
    this.speaker.stop();
    void this.sound.loop('turbo_loop', 0);
    this.hum(run);
    this.sound.play('ui_open');
    const resume = (): void => {
      this.open(null);
      this.paused = false;
      this.input.flying = true;
      this.input.clear();
      this.last = performance.now();
      if (run.flight.turbo > 0) void this.sound.loop('turbo_loop', 0.5);
      this.hum(run);
    };
    const show = (): void =>
      this.open(
        pauseScreen({
          resume,
          restart: () => {
            this.paused = false;
            void this.launch(run.id);
          },
          settings: () => this.openSettings(show),
          home: () => this.goHome(),
        }),
        resume,
      );
    show();
  }

  private goHome(): void {
    this.open(null);
    this.speaker.stop();
    this.disposeRun();
    this.paused = false;
    this.input.flying = false;
    this.sound.stopLoops();
    this.sound.setCalm(0);
    this.equip();
    this.home = new Home(this.stage, this.pilot.look);
    this.home.update(0.016);
    this.sound.playMusic('title');
    void this.sound.loop('amb_night', 1.5);
    this.openTitle();
  }

  private finish(run: Run): void {
    run.booked = true;
    const { pilot } = this;
    const before = new Set(LOOK_ITEMS.filter((i) => i.needs && this.available(i.needs)).map((i) => i.id));
    const result = run.flight.result();
    const booked = bookFlight(pilot, run.level, result);
    pilot.learn = run.learner.state;
    this.saves.save();
    this.speaker.stop();
    this.sound.stopLoops();
    this.sound.setCalm(0);
    run.hud.hushSpeech();
    const news = learnNews(run.news, this.skillName);
    if (booked.firstTime) news.unshift(t(run.id === 'storm' ? 'moonFull' : 'moonGrows'));
    for (const item of LOOK_ITEMS) if (item.needs && !before.has(item.id) && this.available(item.needs)) news.push(`${t('wardrobe')}: ${tr(item.name)}`);
    const index = LEVEL_IDS.indexOf(run.id);
    const nextId = LEVEL_IDS[index + 1];
    const canNext = nextId !== undefined && LEVELS[nextId] !== undefined;
    const leave = (go: () => void) => (): void => this.maybeRest(go);
    const show = (): void => {
      this.open(
        resultsScreen(
          run.level.name,
          result,
          booked.dust,
          booked.record && !booked.firstTime,
          news,
          {
            next: canNext ? leave(() => void this.launch(nextId)) : null,
            again: leave(() => void this.launch(run.id)),
            home: () => this.goHome(),
          },
          () => this.sound.play('count', { gain: 0.35 }),
        ),
        () => this.goHome(),
      );
      run.hud.root.style.opacity = '0';
      setTimeout(() => {
        this.sound.play(`medal_${result.medal}`);
        this.speaker.say(`medal.${['bronze', 'silver', 'gold', 'platinum'][result.medal - 1]}`);
      }, 750);
    };
    if (run.id === 'storm' && booked.firstTime) {
      run.hud.root.style.opacity = '0';
      this.story('outro', () => {
        this.sound.playMusic('victory');
        show();
      });
    } else show();
  }

  private available(needs: NonNullable<(typeof LOOK_ITEMS)[number]['needs']>): boolean {
    if ('stars' in needs) return this.starCount() >= needs.stars;
    return (this.pilot.levels[needs.level as LevelId]?.medal ?? 0) >= (needs.medal ?? 1);
  }

  /** After a while Babička Echo suggests a rest. */
  private maybeRest(go: () => void): void {
    const { rest } = this.pilot.settings;
    if (rest === 0 || performance.now() - this.playedSince < rest * 60000) {
      go();
      return;
    }
    this.playedSince = performance.now();
    const line = LINES.get('rest.1') as { cs: string; en: string };
    this.speaker.stop();
    void this.sound.say('rest.1');
    this.open(restScreen(face('echo'), { cs: line.cs, en: line.en }, () => this.goHome(), go), go);
  }
}
const point = new THREE.Vector3();
