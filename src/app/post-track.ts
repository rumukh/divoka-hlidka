import type { PlayOptions, Sound } from '../audio/sound';
import { pentatonic, semitones } from '../audio/sound';
import type { Challenge } from '../game/types';
import type { Mechanic } from '../learn/types';
import { RUN } from '../round/body';
import type { FoeState } from '../round/foes';
import type { Round } from '../round/round';
import type { FoeKind, PartId, RoundDef, RoundEvent } from '../round/types';
import type { lockFor } from '../view/round/answers-locks';
import { tune } from './post-tunes';
import type { Speaker } from './speaker';

/** Everything that is heard during a round of world 2: her steps and leaps, what she takes, hunters, chatter, and music that follows the danger. */

type LockName = ReturnType<typeof lockFor>;
type Ground = 'ground' | 'wood' | 'snow' | 'stone' | 'metal';

/** What she runs on, by the name of its look. The first one that fits counts; everything else sounds like the country around it. */
const GROUNDS: readonly (readonly [RegExp, Ground])[] = [
  [/snow|ice|drift/, 'snow'],
  [/metal|rail|wagon|train|pipe|gutter|tin|cabin|cannon|armou?r/, 'metal'],
  [/log|stump|branch|bough|nest|birdhouse|treehouse|landing|basket|plank|board|deck|bridge|raft|root|shelf|crate|barrel|cart|bench|table|stall|beam|balcony|shutter|sleigh|sledge|wood|box|attic|coffer|wardrobe|swing|hoist|ladder|crow|birch|beech|pine|cupboard|drawer/, 'wood'],
  [/stone|rock|wall|roof|tile|chimney|brick|step|tower|fountain|statue|pillar|window|ledge/, 'stone'],
];
const COUNTRY: Readonly<Record<PartId, Ground>> = { woods: 'ground', streets: 'stone', peaks: 'snow', trackers: 'snow' };
export const groundOf = (look: string | undefined, part: PartId): Ground => GROUNDS.find(([names]) => look !== undefined && names.test(look))?.[1] ?? COUNTRY[part];

/** Units between two steps that are heard: her paws come down in pairs. */
const STRIDE = 2.5;
/** What an answer sounds like when it is right, and when it is wrong. */
const REPLY: Readonly<Record<Exclude<Mechanic, 'lock'> | LockName, readonly [right: string, wrong: string]>> = {
  pick: ['letterbox', 'letter_back'],
  gates: ['door_wood', 'door_wrong'],
  tunnel: ['log_echo', 'log_wrong'],
  chain: ['parcel', 'parcel_wrong'],
  hunt: ['airmail', 'airmail_wrong'],
  mail_scales: ['scales', 'scales_wrong'],
  mail_safe: ['safe_open', 'safe_wrong'],
  mail_doorbell: ['bell_house', 'bell_wrong'],
};
/** The first sign that somebody has noticed her, and when he is sure. */
const HUH: Readonly<Record<FoeKind, string>> = { nimrod: 'hunter_huh', pytlik: 'hunter_huh', burt: 'dog_sniff', cat: 'warn' };
const HEY: Readonly<Record<FoeKind, string>> = { nimrod: 'hunter_hey', pytlik: 'hunter_hey', burt: 'dog_bark', cat: 'foe_charge' };
/** What is behind her, as a loop. */
const BEHIND: Readonly<Record<string, string>> = { marten: 'marten_run', kuna: 'marten_run', cheese: 'chase_post', snowball: 'chase_post', avalanche: 'avalanche_loop', flood: 'flood_loop', nimrod: 'hunter_loop' };
/** What she sits on. */
const RIDES: Readonly<Record<string, string>> = { sledge: 'sledge_loop', train: 'train_loop', log: 'flood_loop', cow: 'cow_loop', burt: 'dog_loop' };
/** What throws her up, bursts out, breaks or falls, by its look. The first that fits counts. */
type Table = readonly (readonly [RegExp, string])[];
const BOUNCES: Table = [
  [/awning|parasol|umbrella|canopy/, 'awning_boing'],
  [/drum/, 'drum_boing'],
  [/tent/, 'tent_bounce'],
  [/quilt|mattress|pillow|laundry|pouffe|softdrift/, 'bed_boing'],
  [/bough|treetop|spring|vinenet/, 'bough_boing'],
  [/ramp/, 'jump_high'],
];
const BURSTS: Table = [
  [/shutter/, 'shutter'],
  [/beak/, 'peck'],
  [/hammer/, 'hammer_fall'],
  [/cymbals/, 'cymbals'],
  [/stamper/, 'stamper'],
  [/halberd/, 'armour_clank'],
  [/signal/, 'signal'],
  [/smoke/, 'jet_smoke'],
  [/spout/, 'waterfall_hit'],
  [/shower|cornice|chunk/, 'snow_blow'],
  [/water|geyser|fountain|\bjet\b|can\b/, 'jet_geyser'],
];
const CRACKS: Table = [
  [/snowbridge/, 'snow_drop'],
  [/ice|snow/, 'ice_crack'],
  [/leaf|lily/, 'splash_small'],
  [/flap/, 'flap_clack'],
  [/board|plank/, 'board_crack'],
  [/tiles/, 'tile_crack'],
];
const DROPS: Table = [
  [/chestnut|\bcone/, 'chestnut_drop'],
  [/load|snow/, 'snow_drop'],
  [/icicle/, 'icicle_break'],
  [/\bpot\b/, 'pot_drop'],
];
const soundOf = (table: Table, look: string | undefined, otherwise: string): string => table.find(([names]) => look !== undefined && names.test(look))?.[1] ?? otherwise;
const LOOPS: readonly string[] = [...new Set(['glide_loop', 'climb_loop', 'wind_loop', 'wind_high', 'turbo_loop', ...Object.values(BEHIND), ...Object.values(RIDES)])];
const AFTER: ReadonlySet<FoeState> = new Set(['chase', 'aim', 'throw']);
/** The music of a chase begins when somebody has been after her for so long, and goes on for a while after he has lost her. */
const HOT = 0.7;
const COOL = 4;
/** So many seconds between two looks whether a hunter mumbles something. */
const MUMBLE = 2.5;
/** Standing about for so long makes the jay curious. */
const BORED = 11;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

export class PostTrack {
  readonly music: string;
  private playing = '';
  private readonly loops = new Map<string, number>();
  /** Everything that may go on while she is on her way. */
  private readonly moving: readonly string[];
  /** Units since the last step, and seconds with somebody after her (below 0: since he has lost her). */
  private way = 0;
  private hot = 0;
  private mumble = 0;
  private idle = 0;
  private held = 0;
  private lastTarget = -1;

  constructor(
    private readonly sound: Sound,
    private readonly speaker: Speaker,
    private readonly round: Round,
    private readonly def: RoundDef,
    /** What a number is typed into. */
    private readonly lockOf: (c: Challenge) => LockName,
  ) {
    this.music = tune(def.music);
    this.moving = [...new Set([...LOOPS, ...def.stretches.flatMap(({ hum }) => (hum ? [typeof hum === 'string' ? hum : hum.loop] : []))])];
  }

  /** Starts, or goes on after a pause. */
  start(): void {
    this.playing = '';
    this.follow();
  }

  /** What belongs to the movement stops, the place itself can still be heard. */
  hush(): void {
    for (const id of this.moving) this.hold(id, 0);
  }

  /** A sound of world 2. As long as it does not exist, it is silent. */
  private hear(id: string, options: PlayOptions = {}): void {
    this.sound.play(id, options);
  }

  // -------------------------------------------------------------------------------- picture

  /** Steps, loops and music that follow what is going on. Call it for every picture; `dt` in seconds. */
  update(dt: number): void {
    const { round } = this;
    if (round.finished) return;
    const { body, challenge, chaser } = round;
    const speed = Math.hypot(body.vs, body.vx);
    this.steps(speed, dt);
    // In front of a task everything that moves is quiet.
    const loud = new Map<string, number>();
    const add = (id: string | undefined, gain: number): void => void (id && gain > 0.06 && loud.set(id, Math.max(gain, loud.get(id) ?? 0)));
    const { hum } = round.stretch;
    const here = body.s - (round.path.starts[round.land.stretch(body.s)] as number);
    if (typeof hum === 'string') add(hum, challenge ? 0.25 : 0.6);
    else if (hum) add(hum.loop, 0.6 * clamp((hum.to - here) / 12, 0, 1));
    if (!challenge) {
      if (body.mode === 'glide') add('glide_loop', 0.3 + 0.5 * clamp(speed / RUN - 0.3, 0, 1));
      if (body.mode === 'climb' && Math.abs(body.vy) + Math.abs(round.steerX) > 0.6) add('climb_loop', 0.6);
      add(this.def.part === 'peaks' ? 'wind_high' : 'wind_loop', clamp(Math.hypot(round.around.wind.s, round.around.wind.x) / 6, 0, 1) * 0.6);
      if (round.express > 0) add('turbo_loop', 0.4);
      if (round.riding) add(RIDES[round.riding], 0.7);
      if (chaser) add(BEHIND[chaser.look], 0.25 + 0.75 * clamp(1 - chaser.gap / (chaser.start * 1.2), 0, 1));
    }
    for (const id of this.moving) this.hold(id, loud.get(id) ?? 0, id === 'climb_loop' || id === 'glide_loop' ? 0.2 : 0.5);
    // Every press shakes the net.
    if (this.held - round.held > 0.1 && round.held > 0) this.hear('wriggle', { gain: 0.8 });
    this.held = round.held;
    this.heat(dt);
    this.follow();
    if (challenge) return;
    this.gossip(dt);
    this.wait(speed, dt);
  }

  private steps(speed: number, dt: number): void {
    const { body } = this.round;
    if (body.mode !== 'ground' || speed < 1 || this.round.riding) {
      this.way = STRIDE * 0.7;
      return;
    }
    this.way += speed * dt;
    if (this.way < STRIDE) return;
    this.way %= STRIDE;
    const { stretch } = this.round;
    const share = clamp(speed / RUN, 0, 1.3);
    this.hear(`step_${groundOf(body.on?.look ?? stretch.deck, this.def.part)}`, { gain: 0.24 + 0.34 * share, rate: 0.94 + 0.08 * share });
  }

  /** How long somebody has been after her. */
  private heat(dt: number): void {
    const { round } = this;
    const hunted = !round.challenge && round.current.foes.some((foe) => AFTER.has(foe.state) && foe.who !== 'cat' && Math.abs(foe.s - round.body.s) < 45);
    if (hunted) this.hot = Math.max(0, this.hot) + dt;
    else if (this.hot > HOT) this.hot = -COOL;
    else if (this.hot > 0) this.hot = 0;
    else this.hot = Math.min(0, this.hot + dt);
  }

  private follow(): void {
    const { round, hot } = this;
    const race = round.rival?.state === 'race';
    const wanted = round.chaser || hot > HOT || hot < 0 ? tune('post_chase') : race ? tune('post_race') : this.music;
    const now = round.challenge ? this.music : wanted;
    if (now === this.playing) return;
    this.playing = now;
    this.sound.playMusic(now, 0.9);
  }

  /** Hunters who feel alone talk to themselves. */
  private gossip(dt: number): void {
    this.mumble += dt;
    if (this.mumble < MUMBLE) return;
    this.mumble = 0;
    const { body, current, hidden } = this.round;
    const foe = current.foes.find((f) => (f.who === 'nimrod' || f.who === 'pytlik') && (f.state === 'walk' || f.state === 'look') && (f.sure < 0.1 || hidden) && Math.abs(f.s - body.s) < 24);
    if (foe) this.speaker.chat(`post.${foe.who}.`, 0.4, 16);
  }

  private wait(speed: number, dt: number): void {
    const { round } = this;
    this.idle = speed < 0.5 && round.held <= 0 && round.away < 0 && !round.hidden ? this.idle + dt : 0;
    if (this.idle < BORED) return;
    this.idle = -BORED;
    this.speaker.chat('post.idle.', 1, 8);
  }

  private hold(id: string, gain: number, fade = 0.5): void {
    const now = this.loops.get(id) ?? 0;
    if (gain === now || (gain > 0 && now > 0 && Math.abs(gain - now) < 0.05)) return;
    this.loops.set(id, gain);
    void this.sound.loop(id, gain, fade);
  }

  /** From where somebody is: quieter from far away, and from his side. */
  private from(id: number): PlayOptions {
    const { body, current } = this.round;
    const foe = current.foes.find((f) => f.id === id);
    if (!foe) return {};
    return { gain: clamp(1.1 - Math.hypot(foe.s - body.s, foe.x - body.x) / 45, 0.3, 1), pan: clamp((foe.x - body.x) / 14, -0.7, 0.7) };
  }

  // --------------------------------------------------------------------------------- events

  event(event: RoundEvent): void {
    const { round, sound, speaker } = this;
    const { body } = round;
    switch (event.type) {
      case 'say':
        if (event.free) speaker.offer(event.line);
        else speaker.say(event.line);
        break;
      // On the move
      case 'jump':
        this.hear(event.bounce ? soundOf(BOUNCES, event.look, 'bounce') : body.vy > 17 ? 'jump_high' : 'jump', { gain: event.bounce ? 0.9 : 0.55 });
        break;
      case 'land':
        if (event.speed > 15) this.hear('land_hard', { gain: 0.8 });
        else this.hear('land_soft', { gain: clamp(event.speed / 15, 0.25, 0.8) });
        break;
      case 'glide':
        this.hear(event.on ? 'glide_open' : 'glide_close', { gain: 0.7 });
        break;
      case 'climb':
        if (event.on) this.hear('step_wood', { gain: 0.8 });
        break;
      case 'fall':
        this.hear(event.look === 'water' ? 'splash' : 'fall_deep');
        speaker.chat('post.fall.', 0.5, 12);
        break;
      case 'way':
        this.hear('jay', { gain: 0.7 });
        speaker.chat('post.way.', 1, 3);
        break;
      case 'carry':
        this.hear('carry');
        speaker.stop();
        speaker.chat('post.carry.', 1, 0);
        break;
      // Taken
      case 'nut':
        this.hear('nut', { rate: pentatonic(Math.min(event.run - 1, 19)) * 0.75, gain: 0.5 });
        break;
      case 'letter':
        this.hear('letter_get');
        if (event.count === round.lettersAll) speaker.chat('post.all.', 1, 0);
        else speaker.chat('post.letter.', 0.4, 12);
        break;
      case 'stamp':
        this.hear('stamp_get');
        speaker.chat('post.stamp.', 1, 2);
        break;
      case 'cones':
        this.hear('cone_take', { gain: 0.8 });
        break;
      case 'combo':
        sound.play('echo_found', { rate: semitones(event.level * 2 - 4), gain: 0.6 });
        break;
      case 'charged':
        sound.play('hint', { rate: semitones(5), gain: 0.7 });
        break;
      case 'express':
        this.hear(event.on ? 'express' : 'express_end');
        if (event.on) speaker.chat('post.express.', 0.7, 8);
        break;
      // Cones
      case 'throw':
        this.hear('cone_throw', { gain: 0.8 });
        break;
      case 'hit':
        if (event.what !== 'trap') this.hear(event.what === 'nothing' ? 'cone_miss' : 'cone_hit', { ...this.from(event.id) });
        break;
      case 'signal':
        if (event.frees) {
          this.hear('freed');
          speaker.chat('post.freed.', 1, 2);
        } else sound.play('bell', { gain: 0.7 });
        break;
      // Hunters
      case 'notice':
        this.hear(HUH[event.who], this.from(event.id));
        // Jays warn the whole forest.
        if (event.who !== 'cat') this.hear('jay_warn', { gain: 0.5, delay: 0.25 });
        speaker.chat('post.notice.', event.who === 'cat' ? 0 : 0.35, 12);
        break;
      case 'seen':
        this.hear(HEY[event.who], this.from(event.id));
        if (event.who !== 'cat') speaker.chat(event.who === 'burt' ? 'post.dog.' : 'post.seen.', 0.8, 9);
        break;
      case 'dizzy':
        this.hear('hunter_dizzy', this.from(event.id));
        speaker.chat(`post.hit.${Math.random() < 0.5 ? 'jay' : event.who}.`, 0.55, 9);
        break;
      case 'fetch':
        this.hear('dog_happy', this.from(event.id));
        speaker.chat('post.fetch.', 0.6, 12);
        break;
      case 'unseen':
        sound.play('pass', { gain: 0.6 });
        speaker.chat('post.unseen.', 0.5, 10);
        break;
      case 'net':
        this.hear('net_throw', this.from(event.id));
        break;
      case 'caught':
        this.hear(event.by === 'burt' ? 'dog_happy' : 'net_catch');
        speaker.stop();
        speaker.chat(`post.caught.${event.by}.`, 1, 0);
        break;
      case 'free':
        this.hear('net_free');
        speaker.chat('post.free.', 0.6, 5);
        break;
      case 'hide':
        this.hear(event.on ? 'hide_in' : 'hide_out', { gain: 0.8 });
        break;
      case 'owl':
        this.owl(event.phase);
        break;
      case 'snap':
        this.hear('trap_snap');
        break;
      // Other dangers
      case 'bump':
        sound.play('bonk');
        speaker.chat('post.bump.', 0.5, 11);
        break;
      case 'shield':
        sound.play(event.lost ? 'shield_lost' : 'shield_back', { gain: event.lost ? 0.9 : 0.5 });
        break;
      case 'warn':
        sound.play('warn', { gain: 0.6 });
        break;
      case 'burst':
        this.thing(event.id, BURSTS, 'jet_steam');
        break;
      case 'crack':
        this.hear(soundOf(CRACKS, round.land.solids.find(({ id }) => id === event.id)?.look, 'topple'), { gain: 0.6 });
        break;
      case 'drop':
        this.thing(event.id, DROPS, 'drop_down');
        break;
      case 'near':
        sound.play('near', { gain: 0.6 });
        break;
      case 'chase':
        this.chase(event);
        break;
      case 'race':
        this.hear(event.phase === 'start' ? 'race_start' : event.phase === 'won' ? 'race_win' : 'race_lose');
        speaker.chat(`post.race.${event.phase}.`, 1, 1);
        break;
      case 'door':
        this.hear(event.phase === 'enter' ? 'hollow_in' : 'hollow_out');
        // Most hollows have a line of their own.
        if (event.phase === 'enter' && !this.def.secrets?.[event.secret]?.stretches[0]?.say) speaker.chat('post.hollow.', 1, 0);
        break;
      // Stops
      case 'stop':
        if (event.phase === 'leave') this.hear('stamp_postmark', { delay: 0.2 });
        break;
      case 'challenge':
        this.challenge(event.phase);
        break;
      case 'target':
        if (this.lastTarget !== event.index) sound.play('target', { gain: 0.35, rate: semitones(event.index * 2) });
        this.lastTarget = event.index;
        break;
      case 'strike':
        this.hear('jump', { gain: 0.5 });
        break;
      case 'answer':
        this.answer(event);
        break;
      case 'hint':
        sound.play('hint');
        break;
      case 'solution':
        speaker.stop();
        speaker.chat('post.show.', 1, 0);
        break;
      case 'learn':
        if (event.event.type === 'star') sound.play('star', { delay: 0.5 });
        if (event.event.type === 'tierUp') sound.play('unlock', { delay: 0.6 });
        break;
      case 'finish':
        this.hush();
        sound.playMusic(tune('post_victory'), 0.6);
        break;
      default:
        break;
    }
  }

  /** Something that bursts out or falls: quieter from far away. */
  private thing(id: number, table: Table, otherwise: string): void {
    const { body, current } = this.round;
    const thing = current.dangers.find((d) => d.id === id);
    if (thing) this.hear(soundOf(table, thing.look, otherwise), { gain: clamp(0.9 - Math.abs(thing.s - body.s) / 60, 0.2, 0.8), pan: clamp((thing.x - body.x) / 14, -0.7, 0.7) });
  }

  private owl(phase: Extract<RoundEvent, { type: 'owl' }>['phase']): void {
    if (phase === 'shadow') {
      this.hear('owl_hoot', { gain: 0.8 });
      this.speaker.chat('post.owl.', 0.6, 14);
    } else if (phase === 'swoop') {
      this.hear('owl_wings', { gain: 0.8 });
      this.hear('owl_swoop', { delay: 0.25 });
    }
    else if (phase === 'missed') this.sound.play('near', { gain: 0.6, delay: 0.15 });
  }

  private chase({ look, phase, clean }: Extract<RoundEvent, { type: 'chase' }>): void {
    const { sound, speaker } = this;
    sound.play(phase === 'start' ? 'chase_start' : phase === 'caught' ? 'chase_caught' : 'chase_escaped');
    const cry = look === 'marten' || look === 'kuna' ? 'marten_hiss' : look === 'nimrod' ? 'hunter_hey' : null;
    if (phase === 'start' && cry) this.hear(cry, { delay: 0.4 });
    if (phase === 'start') speaker.chat('post.chase.', 1, 0);
    else if (phase === 'end' && clean) speaker.chat('post.escape.', 1, 0);
  }

  private challenge(phase: 'start' | 'row' | 'end'): void {
    const { sound } = this;
    this.lastTarget = -1;
    if (phase === 'row') {
      sound.play('ui_move');
      return;
    }
    const start = phase === 'start';
    sound.play(start ? 'slowmo_in' : 'slowmo_out', { gain: 0.7 });
    sound.setCalm(start ? 1 : 0);
  }

  private answer(event: Extract<RoundEvent, { type: 'answer' }>): void {
    const { sound, speaker } = this;
    const c = this.round.challenge;
    if (!c) return;
    const { mechanic } = c.task;
    const [right, wrong] = REPLY[mechanic === 'lock' ? this.lockOf(c) : mechanic];
    if (!event.correct) {
      sound.play('wrong', { gain: 0.8 });
      this.hear(wrong, { delay: 0.1 });
      speaker.stop();
      speaker.chat('post.wrong.', 0.9, 0);
      return;
    }
    this.hear(right);
    if (mechanic === 'pick') this.hear('letterbox_flag', { delay: 0.35 });
    if (!event.last) {
      sound.play('correct', { gain: 0.7, rate: semitones(Math.min(12, c.caught * 2 - 2)) });
      return;
    }
    sound.play('correct_big');
    sound.play('light', { delay: 0.25, gain: 0.7 });
    speaker.stop();
    if ([3, 5, 8].includes(event.streak)) speaker.chat(`post.streak.${event.streak}`, 1, 0);
    else speaker.chat('post.right.', 0.9, 0);
  }
}
