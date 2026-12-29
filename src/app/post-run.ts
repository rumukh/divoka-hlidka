import * as THREE from 'three';

import { AIM } from '../game/aim';
import type { Learner } from '../learn';
import type { LearnEvent } from '../learn/types';
import { type Round, STEP } from '../round/round';
import type { RoundEvent, RoundId, WalkInput } from '../round/types';
import { moveFocus } from '../ui/dom';
import { postHead } from '../ui/round-cast';
import { RoundHud, type RoundHudHooks, type Spot } from '../ui/round-hud';
import { w } from '../ui/round-words';
import { pauseScreen } from '../ui/screens';
import { COLLEAGUE_LOOKS } from '../round/looks';
import { postLookOf } from '../save/post';
import { lockFor } from '../view/round/answers-locks';
import type { RoundShow } from '../view/round/show';
import type { Game } from './game';
import type { Action, Device } from './input';
import { keptAfter, type PostPlan } from './post-plan';
import { headFor, lean, wayTo } from './post-steer';
import { PostTrack } from './post-track';
import { PATIENCE } from './speaker';

/** One round of world 2 while it is running: input goes in, pictures, sounds and saved progress come out. */

/** Share of the width that belongs to the stick; in front of a task it is all of it, because there one taps on answers. */
const STICK = 0.6;
/** A click or tap counts for an answer that is no farther away than this, in half heights of the picture. */
const REACH = 0.34;
/** So many seconds into a stop a press of the button means that she does not want to wait for what is being said. */
const IMPATIENT = 2.5;
/** Seconds for the last picture: the camera goes around her, and nobody interrupts it. */
const ENDING = 3.4;

const { clamp } = THREE.MathUtils;

/** What has been built for a round. */
export interface RoundParts {
  plan: PostPlan;
  round: Round;
  show: RoundShow;
  learner: Learner;
  sign: RoundHudHooks['sign'];
}

/** What comes after it. */
export interface RoundExits {
  restart(): void;
  home(): void;
  /** The round is over, and its last picture has been seen. */
  over(): void;
}

export class PostRun {
  readonly plan: PostPlan;
  readonly round: Round;
  readonly show: RoundShow;
  readonly hud: RoundHud;
  readonly learner: Learner;
  /** What the learning core had to say on the way, and most tasks in a row solved at the first try. */
  readonly learned: LearnEvent[] = [];
  streak: number;
  paused = false;
  /** The result has been counted. */
  booked = false;
  /** A lesson or a letter to read lies open. */
  private page: { next(): void } | null = null;
  /** She does not want to wait for the end of what is being said. */
  private hasty = false;
  /** The question still has to be read aloud, because she wants all of them read. */
  private unread = false;
  /** Seconds since the end of the round. */
  private after = 0;
  private clock = 0;
  /** Height of what she stood on last: the pointer of the mouse means a place there, however high she jumps. */
  private footing = 0;
  private gone = false;
  private readonly track: PostTrack;

  constructor(
    private readonly game: Game,
    { plan, round, show, learner, sign }: RoundParts,
    private readonly exits: RoundExits,
  ) {
    this.plan = plan;
    this.round = round;
    this.show = show;
    this.learner = learner;
    this.streak = round.streak;
    const { sound, speaker, input, pilot } = game;
    this.hud = new RoundHud(
      round,
      {
        input,
        readTask: () => this.readTask(),
        readText: (text) => game.readText(text),
        canRead: () => game.readerIn() !== null,
        skillName: (id) => game.skillName(id),
        sound: (id) => sound.play(id),
        head: (who) => postHead(who === 'hero' ? postLookOf(pilot) : COLLEAGUE_LOOKS.zrzka),
        sign,
        spot: this.spot,
      },
      () => this.pause(),
    );
    this.track = new PostTrack(sound, speaker, round, plan.def, (c) => lockFor(c, show.scenery.look.answers ?? 'autumn'));
  }

  /** The cover is about to go away. */
  start(): void {
    const { game, plan } = this;
    const { input, sound, speaker } = game;
    game.ui.append(this.hud.root);
    input.clear();
    input.walking = true;
    input.flying = true;
    (document.activeElement as HTMLElement | null)?.blur();
    this.track.start();
    void sound.loop(plan.def.ambience, 1.2, 1.5);
    sound.setCalm(0);
    // The first words of a round that is not walked as usual.
    if (plan.daily) {
      speaker.say('post-daily.1');
      speaker.say(`post.daily.${plan.daily.weather.id}`);
    } else if (plan.from) {
      sound.play('resume');
      speaker.say('post.resume.1');
    } else if (plan.mode !== 'normal') {
      sound.play('mode');
      speaker.say(`post.mode.${plan.mode}`);
    }
  }

  /** `dt`: seconds since the last picture. */
  frame(dt: number, now: number): void {
    const { round, show, hud, track } = this;
    const { input, speaker } = this.game;
    const open = this.page !== null;
    const task = round.challenge !== null;
    this.clock += dt;
    let first = true;
    input.zone = task ? 1 : STICK;
    // With the mouse, the frame marks what a click would choose.
    round.pointed = task && input.device === 'mouse' && input.pointer.active ? this.answerAt(input.pointer.x, input.pointer.y) : -1;
    while (this.clock >= STEP) {
      this.clock -= STEP;
      if (open) continue;
      const step: WalkInput = {
        ...input.walk(this.towards),
        jump: first && input.take('dash'),
        hold: input.holds('dash', STEP),
        throw: first && input.take('echo'),
        express: first && input.take('turbo'),
      };
      first = false;
      this.hasty ||= step.jump && (round.challenge?.t ?? 0) > IMPATIENT;
      round.step(step);
      for (const event of round.events.splice(0)) this.event(event);
      if (this.gone) return;
    }
    this.turnPage();
    const c = round.challenge;
    // Reading aloud takes its turn as well.
    if (this.unread && c?.phase === 'think' && !speaker.busy) {
      this.unread = false;
      this.readTask();
    }
    const { eye } = show;
    const { board } = hud;
    eye.edge = board.edge;
    eye.aside = board.aside;
    eye.cover = board.cover;
    eye.beside = board.beside;
    if (round.finished) {
      this.after += dt;
      show.ending = Math.min(1, this.after / (ENDING - 0.6));
    }
    show.update(dt, this.clock / STEP);
    hud.update(now);
    track.update(dt);
    // Whoever has the last word finishes it.
    if (round.finished && !this.booked && this.after > (speaker.busy ? PATIENCE : ENDING)) {
      this.booked = true;
      board.hushSpeech();
      this.exits.over();
    }
  }

  /** Opens a lesson or a letter as soon as nobody speaks any more, or when she presses the button. */
  private turnPage(): void {
    const { round, page } = this;
    const { input, speaker, sound } = this.game;
    const { board } = this.hud;
    const c = round.challenge;
    if (!c || page || c.t <= 0.5) return;
    const { lesson, reading } = c;
    if (!lesson && !reading) return;
    // Only what is said about the letter itself may go on while she reads.
    const quiet = !speaker.busy || (!lesson && /\.page$/.test(speaker.line ?? ''));
    if (!quiet && !this.hasty && !speaker.stuck) return;
    if (!quiet) {
      speaker.stop();
      board.hushSpeech();
    }
    sound.play(lesson ? 'ui_open' : 'book_open');
    input.flying = false;
    const done = (): void => {
      this.page = null;
      input.flying = true;
      input.clear();
      speaker.stop();
      board.hushSpeech();
      if (lesson) round.lessonSeen();
      else round.pageRead();
      sound.play(lesson ? 'ui_ok' : 'leaf');
    };
    if (lesson) this.page = board.openLesson(lesson, done);
    else if (reading) this.page = board.openPage(reading, done);
  }

  private event(event: RoundEvent): void {
    const { round, plan, game } = this;
    const { pilot, saves, input } = game;
    this.show.handle(event);
    this.hud.handle(event);
    this.track.event(event);
    switch (event.type) {
      case 'challenge':
        this.hasty = false;
        if (event.phase === 'start') this.unread = pilot.settings.autoRead;
        // The last leap must not become a jump. Words that went wrong and letters that were read are kept, even if she leaves now.
        if (event.phase === 'end') {
          input.take('dash');
          this.keep();
        }
        break;
      case 'answer':
        this.unread = false;
        this.streak = Math.max(this.streak, event.streak);
        break;
      case 'learn':
        this.learned.push(event.event);
        this.keep();
        break;
      default:
        break;
    }
    const at = plan.daily ? null : keptAfter(round, event);
    if (at) {
      pilot.post.pause = { round: plan.id as RoundId, mode: plan.mode, at };
      saves.save();
    }
  }

  /** What has been learnt so far is never lost. */
  private keep(): void {
    this.game.pilot.learn = this.learner.state;
    this.game.saves.save();
  }

  private readTask(): void {
    const c = this.round.challenge;
    if (!c || this.paused) return;
    this.hud.board.hushSpeech();
    this.game.speakTask(c.task);
  }

  // ------------------------------------------------------------------------------ input

  /** Returns true when a page or the number pad took the press, and null when this is none of the round's business. */
  action(action: Action, device: Device): boolean | null {
    const { round, hud, page, game } = this;
    const { input } = game;
    if (page) {
      const root = hud.root.querySelector<HTMLElement>('.lesson');
      if (root && (action === 'left' || action === 'right')) moveFocus(root, action);
      else game.goOn(action, device, page.next);
      return true;
    }
    if (this.paused) return null;
    if (round.finished) {
      // Whoever knows the last words by heart goes straight on to the results.
      if (this.after > ENDING && !this.booked && (action === 'dash' || action === 'confirm')) game.speaker.stop();
      return null;
    }
    if (device === 'gamepad' && hud.board.typePad(action)) return true;
    if (action === 'pause') this.pause();
    else if (action === 'hint') {
      input.take('hint');
      round.hint();
    } else if (action === 'read') {
      input.take('read');
      this.readTask();
    } else {
      const index = (['one', 'two', 'three', 'four'] as const).indexOf(action as 'one');
      if (index >= 0 && round.challenge?.task.mechanic !== 'lock') round.strike(index);
    }
    return false;
  }

  /** A click or tap into the picture chooses the answer that was hit. */
  tap(x: number, y: number): void {
    const { round, page, paused } = this;
    const { input } = this.game;
    const c = round.challenge;
    if (!c || paused || page || c.phase !== 'think') return;
    const best = this.answerAt(x, y, REACH);
    if (best >= 0) round.strike(best);
    if (best >= 0 || input.device === 'touch') input.take('dash');
  }

  /** The answer nearest to a point of the screen, or -1 when all are farther than `reach`. */
  private answerAt(x: number, y: number, reach = Infinity): number {
    const { camera } = this.game.stage;
    const { answers } = this.show;
    let best = -1;
    let distance = reach;
    this.round.challenge?.options.forEach((o, i) => {
      const p = o.gone ? null : answers.optionPosition(i, point);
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

  /** Where a place of the way is on the screen. */
  private readonly spot = (s: number, x: number, y: number): Spot => {
    const { camera } = this.game.stage;
    this.round.path.point(s, x, y, point);
    const front = point.applyMatrix4(camera.matrixWorldInverse).z < -0.1;
    point.applyMatrix4(camera.projectionMatrix);
    return { x: point.x / 2 + 0.5, y: 0.5 - point.y / 2, front };
  };

  /** Which way the pointer of the mouse lies from her: on the ground, up a trunk, or along the answers. */
  private readonly towards = (px: number, py: number): { x: number; y: number } => {
    const { round } = this;
    const { camera } = this.game.stage;
    const { body, challenge } = round;
    if (challenge) {
      const aimed = challenge.options[round.counter.sight.pointed];
      return { x: aimed ? lean(aimed.x * AIM - body.x, 0.15, 1) : 0, y: 0 };
    }
    if (body.mode === 'climb' || round.riding) {
      const her = this.spot(body.s, body.x, body.y + 0.6);
      const dx = (px - (her.x * 2 - 1)) * camera.aspect;
      return round.riding ? { x: lean(dx, 0.04, 0.4), y: 0 } : { x: lean(dx, 0.14, 0.5), y: lean(py - (1 - 2 * her.y), 0.05, 0.3) };
    }
    this.footing = body.mode === 'ground' ? body.y : clamp(this.footing, body.y - 4, body.y);
    round.path.point(body.s, body.x, this.footing + 0.6, point);
    ray.set(px, py, 0.5).unproject(camera).sub(camera.position);
    return headFor(wayTo(camera.position, ray, point, round.path.heading(body.s)));
  };

  // ------------------------------------------------------------------------------ pause

  /** The window has been left, or the screen turned: nothing may be missed. */
  hold(): void {
    if (!this.round.finished) this.pause();
  }

  pause(): void {
    const { game, plan, exits } = this;
    if (this.paused || this.page || this.booked) return;
    this.paused = true;
    game.speaker.stop();
    this.track.hush();
    game.sound.play('ui_open');
    const resume = (): void => {
      game.open(null);
      this.paused = false;
      game.input.flying = true;
      game.input.clear();
      this.track.start();
    };
    const kept = !plan.daily && game.pilot.post.pause?.round === plan.id;
    const show = (): void => {
      const screen = pauseScreen(kept, { resume, restart: exits.restart, settings: () => game.openSettings(show), home: exits.home }, { resume: w('goOn'), kept: w('kept') });
      screen.classList.add('post-pause');
      game.open(screen, resume);
    };
    show();
  }

  dispose(): void {
    const { input } = this.game;
    this.gone = true;
    input.walking = false;
    input.flying = false;
    this.track.hush();
    this.hud.dispose();
    this.show.dispose();
  }
}

const point = new THREE.Vector3();
const ray = new THREE.Vector3();
