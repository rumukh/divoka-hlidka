import '../ui/post.css';
import '../ui/post-desk.css';
import '../ui/post-corners.css';

import { measure } from '../game/progress';
import { LEVEL_IDS } from '../game/types';
import { knownIn, SKILL_INFO, subjectOf } from '../learn/curriculum';
import { SKILLS } from '../learn/types';
import type { ColleagueId } from '../round/crew';
import { POST_LOOKS, type PostItem } from '../round/looks';
import { stampAt } from '../round/stamps';
import { partOf, type RoundId } from '../round/types';
import { dressPost, ownsPost, postLookOf, settlePost, studyPost } from '../save/post';
import { hasCzech, today } from '../save/save';
import { stampAlbumScreen } from '../ui/post-album';
import { dailyScreen, postBriefingScreen } from '../ui/post-briefing';
import { courseScreen } from '../ui/post-course';
import { postCrewScreen } from '../ui/post-crew';
import { postFeatsScreen } from '../ui/post-feats';
import { lettersScreen } from '../ui/post-letters';
import { postMapScreen, roundName } from '../ui/post-map';
import { type PostCardHooks, postNewsScreen, postResultsScreen } from '../ui/post-results';
import { postStarsScreen } from '../ui/post-stars';
import { p } from '../ui/post-strings';
import { postTitleScreen, staffCardScreen } from '../ui/post-title';
import { postWardrobeScreen } from '../ui/post-wardrobe';
import type { SkillView } from '../ui/screens';
import type { FinishedRound, PostHost } from './post-host';
import { heard, isFresh, lookedAt, named, newWares, nextWalk, onwardPost, postCards, type PostCorner, postCorners, starsLookedAt, storyDue, tellOnce, wareKey } from './post-journey';
import { dailyFor, waitingRound } from './post-plan';
import { tune } from './post-tunes';

/**
 * All menus of world 2 and what comes after what: the first day, the title, the map, the last look before a round, and everything that
 * follows it. The screens themselves are in `src/ui/post-*.ts` and know nothing of each other.
 */

/** So many coats of fur can be chosen for nothing on the first day; the one that is taken is a present. */
const WELCOME = 3;

export class PostOffice {
  constructor(private readonly host: PostHost) {}

  /** Everything around the title leads back to it. */
  private readonly toTitle = (): void => this.openTitle();

  // ------------------------------------------------------------------------------- title

  /** The title of world 2. `greet`: the game has just been opened. */
  openTitle(greet = false): void {
    const { host } = this;
    const { pilot, home, speaker } = host;
    if (this.catchUp()) return;
    home?.show('title');
    home?.hide(false);
    const begun = named(pilot);
    const next = onwardPost(pilot);
    host.open(
      postTitleScreen(
        {
          player: pilot.name,
          nuts: pilot.post.nuts,
          label: p(next.to === 'pause' ? 'goOn' : 'toWork'),
          where: !begun ? p('firstDay') : next.to === 'pause' ? roundName(next.pause.round) : next.to === 'round' ? roundName(next.round) : p('whereNext'),
          corners: begun ? postCorners(pilot, today()) : new Map(),
          flights: { done: measure(pilot, 'levels'), all: LEVEL_IDS.length },
        },
        {
          go: () => {
            if (!begun) this.openCard();
            else if (next.to === 'pause') void host.launchRound(next.pause.round, { mode: next.pause.mode, resume: true });
            else if (next.to === 'round') void host.launchRound(next.round);
            else this.openMap();
          },
          to: (corner) => this.visit(corner),
          settings: () => host.openSettings(this.toTitle),
          parents: () => host.openParents(this.toTitle),
          pilots: () => host.openPilots(),
          world: () => host.toWorld(1),
          poke: (x, y) => {
            if (home?.poke(x, y)) host.sound.play('ui_move', { gain: 0.6 });
          },
        },
      ),
    );
    // The browser lets the voice out after the first click.
    if (greet && begun) addEventListener('pointerdown', () => setTimeout(() => host.home && speaker.chat('post-hello.', 1, 0), 500), { once: true });
  }

  /** What has happened and has not been told yet: a story, or good news. Returns false when there is nothing. */
  private catchUp(): boolean {
    const { host } = this;
    const { pilot } = host;
    if (!named(pilot)) return false;
    const story = storyDue(pilot);
    if (story) {
      this.tell(story, this.toTitle);
      return true;
    }
    const cards = postCards(pilot, { news: settlePost(pilot) });
    if (cards.length === 0) return false;
    tellOnce(pilot, cards);
    host.saves.save();
    host.home?.show('far');
    const screen = postNewsScreen(cards, this.cardHooks(this.toTitle), this.toTitle);
    host.open(screen, () => screen.querySelector<HTMLElement>('[data-more]')?.click());
    return true;
  }

  private visit(corner: PostCorner): void {
    switch (corner) {
      case 'map':
        this.openMap();
        break;
      case 'daily':
        this.openDaily(this.toTitle);
        break;
      case 'crew':
        this.openCrew();
        break;
      case 'course':
        this.openCourse(this.toTitle);
        break;
      case 'wardrobe':
        this.openWardrobe();
        break;
      case 'stamps':
        this.openStamps();
        break;
      case 'letters':
        this.openLetters();
        break;
      case 'feats':
        this.openFeats();
        break;
      case 'stars':
        this.openStars();
        break;
    }
  }

  // ------------------------------------------------------------------------------- story

  /** Tells a part of the story and remembers that it has been told. */
  private tell(story: string, then: () => void): void {
    const { host } = this;
    const { pilot } = host;
    const pages = host.pages(story, story.startsWith('post-part.') ? `story-${story.replace('.', '-')}` : undefined);
    const done = (): void => {
      if (!heard(pilot, story)) pilot.post.seen.push(story);
      host.saves.save();
      then();
    };
    if (pages.length === 0) done();
    else host.story(pages, done);
  }

  /** The first day: her staff card, and then how it all began. */
  private openCard(): void {
    const { host } = this;
    const { pilot, home, sound, speaker } = host;
    const { post } = pilot;
    const furs: PostItem[] = POST_LOOKS.filter(({ slot }) => slot === 'fur')
      .sort((a, b) => a.price - b.price)
      .slice(0, WELCOME);
    const look = postLookOf(pilot, 'vlocka');
    const back = (): void => {
      home?.setLook(look, 'vlocka', false);
      this.openTitle();
    };
    home?.show('wardrobe');
    host.open(
      staffCardScreen(furs, {
        dress: (fur) => home?.setLook({ ...look, fur }, 'vlocka'),
        stamp: () => sound.play('stamp_postmark'),
        done: (name, fur) => {
          post.name = name;
          if (!ownsPost(pilot, 'fur', fur)) post.owned.push(wareKey({ slot: 'fur', id: fur }));
          dressPost(pilot, { ...look, fur }, 'vlocka');
          home?.setLook(postLookOf(pilot), post.who, false);
          host.saves.save();
          this.tell('post-intro', () => void host.launchRound('oak'));
        },
        back,
      }),
      back,
    );
    speaker.stop();
    speaker.say('post-name.1');
  }

  // --------------------------------------------------------------------- before a round

  /** `at`: the round to stand at, for those who come back from it. */
  openMap(at?: RoundId): void {
    const { host } = this;
    const { pilot } = host;
    const day = today();
    host.home?.show('far');
    host.open(
      postMapScreen(
        pilot,
        { daily: dailyFor(pilot, day), fresh: pilot.post.daily.day !== day, waits: waitingRound(pilot)?.round ?? null, next: nextWalk(pilot), at },
        { open: (id) => this.openBriefing(id), daily: () => this.openDaily(() => this.openMap()), back: this.toTitle },
      ),
      this.toTitle,
      true,
    );
    host.sound.play('map_paper', { gain: 0.7 });
  }

  private openBriefing(id: RoundId): void {
    const { host } = this;
    const { pilot } = host;
    const back = (): void => this.openMap(id);
    const pause = waitingRound(pilot);
    host.open(
      postBriefingScreen(pilot, id, pause?.round === id ? pause : null, host.skillName, {
        walk: (mode, resume) => void host.launchRound(id, { mode, resume }),
        pick: (who) => this.pick(who),
        sound: (s) => host.sound.play(s),
        back,
      }),
      back,
      true,
    );
    host.sound.play('post_envelope', { gain: 0.8 });
  }

  private openDaily(back: () => void): void {
    const { host } = this;
    const { pilot, speaker } = host;
    const day = today();
    const daily = dailyFor(pilot, day);
    if (!daily) {
      this.openMap();
      return;
    }
    host.home?.show('far');
    host.open(dailyScreen(pilot, daily, day, { walk: () => void host.launchDaily(), pick: (who) => this.pick(who), sound: (s) => host.sound.play(s), back }), back, true);
    host.sound.play('post_envelope', { gain: 0.8 });
    if (!isFresh(pilot, 'place', 'daily')) return;
    lookedAt(pilot, 'place', 'daily');
    host.saves.save();
    speaker.stop();
    speaker.say('post-daily.1');
  }

  /** She carries the mail from now on. */
  private pick(who: ColleagueId): void {
    const { host } = this;
    const { pilot } = host;
    const { post } = pilot;
    if (post.who === who || !post.crew.includes(who)) return;
    post.who = who;
    host.saves.save();
    host.home?.setLook(postLookOf(pilot), who);
  }

  // ----------------------------------------------------------------------- corners of the post office

  private openCrew(at?: ColleagueId): void {
    const { host } = this;
    const { pilot, home } = host;
    const back = (): void => {
      home?.setLook(postLookOf(pilot), pilot.post.who, false);
      this.openTitle();
    };
    lookedAt(pilot, 'place', 'crew');
    home?.show('crew');
    host.open(
      postCrewScreen(
        pilot,
        {
          show: (who) => {
            home?.hide(who === null);
            if (who) home?.setLook(postLookOf(pilot, who), who, false);
          },
          pick: (who) => {
            this.pick(who);
            host.sound.play('equip');
            home?.cheer();
          },
          dress: (who) => this.openWardrobe(who, () => this.openCrew(who)),
          isNew: (who) => who !== 'vlocka' && isFresh(pilot, 'mate', who),
          looked: (who) => {
            lookedAt(pilot, 'mate', who);
            host.saves.save();
          },
          read: host.reader(),
          back,
        },
        at,
      ),
      back,
    );
    host.saves.save();
  }

  private openCourse(back: () => void): void {
    const { host } = this;
    const { pilot, sound, speaker } = host;
    host.home?.show('far');
    host.open(
      courseScreen(pilot, {
        learn: (id) => {
          if (!studyPost(pilot, id)) return false;
          host.saves.save();
          sound.play('learn');
          speaker.stop();
          speaker.say('post-course.2');
          return true;
        },
        read: host.reader(),
        back,
      }),
      back,
    );
    if (!isFresh(pilot, 'place', 'course')) return;
    lookedAt(pilot, 'place', 'course');
    host.saves.save();
    speaker.stop();
    speaker.say('post-course.1');
  }

  private openWardrobe(who: ColleagueId = this.host.pilot.post.who, then: () => void = this.toTitle): void {
    const { host } = this;
    const { pilot, home, speaker } = host;
    const back = (): void => {
      home?.setLook(postLookOf(pilot), pilot.post.who, false);
      host.saves.save();
      then();
    };
    const fresh = newWares(pilot).map(wareKey);
    lookedAt(pilot, 'item', ...fresh);
    home?.show('wardrobe');
    home?.hide(false);
    home?.setLook(postLookOf(pilot, who), who, false);
    host.open(
      postWardrobeScreen(pilot, who, {
        preview: (look, whose) => home?.setLook(look, whose),
        face: (turned) => home?.face(turned),
        save: () => host.saves.save(),
        sound: (s) => host.sound.play(s),
        bought: () => speaker.chat('post-shop.', 0.8, 2),
        fresh: new Set(fresh),
        back,
      }),
      back,
    );
    host.saves.save();
  }

  private openStamps(): void {
    const { host } = this;
    const { pilot } = host;
    host.home?.show('far');
    host.open(
      stampAlbumScreen(pilot, {
        isNew: (id) => isFresh(pilot, 'stamp', id),
        looked: (id) => {
          lookedAt(pilot, 'stamp', id);
          host.saves.save();
        },
        sound: (s) => host.sound.play(s, { gain: 0.8 }),
        read: host.reader(),
        back: this.toTitle,
      }),
      this.toTitle,
    );
  }

  private openLetters(): void {
    const { host } = this;
    const { pilot } = host;
    const read = host.reader(true);
    host.home?.show('far');
    host.open(
      lettersScreen(pilot, {
        isNew: (id) => isFresh(pilot, 'letter', id),
        looked: (id) => {
          lookedAt(pilot, 'letter', id);
          host.saves.save();
        },
        sound: (s) => host.sound.play(s, { gain: 0.8 }),
        read: read && ((text) => read({ cs: text, en: text })),
        back: this.toTitle,
      }),
      this.toTitle,
    );
  }

  private openFeats(): void {
    const { host } = this;
    const { pilot } = host;
    host.home?.show('far');
    host.open(postFeatsScreen(pilot, (id) => isFresh(pilot, 'feat', id), this.toTitle), this.toTitle);
    lookedAt(pilot, 'feat', ...pilot.post.feats);
    host.saves.save();
  }

  private openStars(): void {
    const { host } = this;
    const { pilot } = host;
    host.home?.show('far');
    const czech = hasCzech(pilot, 2);
    host.open(postStarsScreen(this.skills().filter(({ id }) => knownIn(id, 2) && (czech || subjectOf(id) === 'maths')), this.toTitle), this.toTitle);
    starsLookedAt(pilot);
    host.saves.save();
  }

  private skills(): SkillView[] {
    const { host } = this;
    const seen = new Map(host.learner(host.pilot).view().map((v) => [v.skill, v]));
    return SKILLS.map((id) => {
      const v = seen.get(id);
      const { name, strand } = SKILL_INFO[id];
      return { id, name, strand, tier: v?.tier ?? 1, stars: v?.stars ?? { 1: 0, 2: 0, 3: 0 }, attempts: v?.attempts ?? 0, firstTryRate: v?.firstTryRate ?? 0, pace: v?.pace ?? 0, status: v?.status ?? 'new' };
    });
  }

  // ---------------------------------------------------------------------- after a round

  private cardHooks(back: () => void): PostCardHooks {
    const { host } = this;
    const { speaker } = host;
    return {
      pilot: host.pilot,
      skillName: host.skillName,
      sound: (id, options) => host.sound.play(id, options),
      say: (id) => {
        speaker.stop();
        speaker.say(id);
      },
      chat: (prefix) => speaker.chat(prefix, 1, 0),
      read: host.reader(),
      pick: (who) => this.pick(who),
      course: () => this.openCourse(back),
    };
  }

  /** Everything after a round, up to the next one or the title. */
  finished(run: FinishedRound): void {
    const { host } = this;
    const { pilot } = host;
    const { round, mode, daily, result, booking, mail, news, learned } = run;
    const id = round.id as RoundId;
    host.speaker.stop();
    const next = nextWalk(pilot);
    const cards = postCards(pilot, { news, stamps: (booking?.newStamps ?? []).map((i) => stampAt(id, i)), letter: result.page, learned, part: booking?.part ? partOf(id) : undefined });
    tellOnce(pilot, cards);
    host.saves.save();
    /** The end of a part is told once, whatever comes next. */
    const leave = (go: () => void) => (): void => {
      const story = booking?.part ? storyDue(pilot) : null;
      if (story) this.tell(story, go);
      else go();
    };
    const home = leave(() => host.leaveRound(this.toTitle));
    const show = (seen = false): void => {
      const screen = postResultsScreen(
        {
          name: round.name,
          result,
          nuts: booking?.nuts ?? mail?.nuts ?? 0,
          record: booking ? booking.record && !booking.firstTime : (mail?.record ?? false),
          cards,
          ...(booking ? { round: { mode, badges: booking.badges, newBadges: booking.newBadges, newStamps: booking.newStamps, trial: booking.trial !== null, hollow: booking.hollow } } : {}),
          ...(daily && mail ? { daily: { weather: daily.weather, row: mail.row } } : {}),
        },
        {
          ...this.cardHooks(() => show(true)),
          next: next ? leave(() => host.maybeRest(() => void host.launchRound(next))) : null,
          map: leave(() => host.leaveRound(() => this.openMap(daily ? undefined : id))),
          again: leave(() => host.maybeRest(() => void (daily ? host.launchDaily() : host.launchRound(id, { mode })))),
          home,
        },
        seen,
      );
      host.open(screen, () => {
        const more = screen.querySelector<HTMLElement>('[data-more]');
        if (more) more.click();
        else home();
      });
    };
    // After the last round the story comes to its end first, and the results are the fanfare.
    const story = id === 'eve' && booking?.part ? storyDue(pilot) : null;
    if (!story) {
      show();
      return;
    }
    this.tell(story, () => {
      host.sound.playMusic(tune('post_victory'));
      show();
    });
  }
}
