import type { Sound } from '../audio/sound';
import { pentatonic, semitones } from '../audio/sound';
import manifest from '../audio/manifest.json';
import type { Flight } from '../game/flight';
import { type ChapterId, type Entity, type FlightEvent, inLibrary, type LevelDef } from '../game/types';
import type { Speaker } from './speaker';

/** Everything that is heard during a flight: effects, chatter, music that follows the danger, loops. */

/** What an obstacle sounds like when it bursts. */
const MATERIAL: Readonly<Record<string, string>> = {
  planks: 'wood', boards: 'wood', trunk: 'wood', log: 'wood', barrel: 'wood', crate: 'wood', cart: 'wood', timber: 'wood', branch: 'wood', mast: 'wood', root: 'wood', reeds: 'wood', gate: 'wood',
  web: 'web', laundry: 'web', cloud: 'web', kite: 'web', balloon: 'web', mushroom: 'web', sack: 'web',
  crystal: 'glass', lampion: 'glass', icicle: 'glass', chandelier: 'glass',
  case: 'wood', cabinet: 'wood', plank: 'wood', gangway: 'wood', ladder: 'wood', stand: 'wood', drawer: 'wood', drawer_box: 'wood', pigeonholes: 'wood', press: 'wood', piston: 'wood', stamp: 'wood', belt: 'wood',
  spruce: 'wood', swing: 'wood', ham: 'wood', pencil: 'wood', ruler: 'wood', quill: 'wood', dart: 'wood', rocker: 'wood', stencil: 'wood',
  map: 'paper', flyer: 'paper', tome: 'paper', tumbler: 'paper', folio: 'paper', pile: 'paper', parcel: 'paper', paperball: 'paper', blotter: 'paper', boat: 'paper', shaving: 'paper',
  cut_moon: 'paper', cut_star: 'paper', cut_leaf: 'paper', cut_bat: 'paper', papertree: 'paper', bloom: 'paper', mound: 'paper', cloudlet: 'paper', bough: 'paper', washing: 'paper', scarecrow: 'paper', stork: 'paper', hedge: 'paper', garland: 'paper', plane: 'paper',
  crane: 'paper', loose: 'paper', horse: 'paper', stick: 'paper', pinwheel: 'paper', dragon: 'paper', blackpine: 'paper', wolf: 'paper', serpent: 'paper', rabbit: 'paper',
  bottle: 'glass', cork: 'glass', jar: 'glass', sausages: 'glass', lampions: 'glass', globe: 'glass', planet: 'glass', lens: 'glass', glasses: 'glass', orrery: 'glass', armilla: 'glass', pendulum: 'glass',
  scissors: 'glass', knife: 'glass', compass: 'glass', nib: 'glass', nib_up: 'glass', nib_down: 'glass', coil: 'glass', ladle: 'glass',
  inkfall: 'ink', blotlet: 'ink', letter: 'ink', unseen: 'ink', wax: 'wax', waxdrop: 'wax', bottleneck: 'wax', waxfall: 'wax', waxstick: 'wax', seal: 'wax', candle: 'wax',
};
/** What bursts softly has no sound of breaking. */
const BURST: Readonly<Record<string, string>> = { ink: 'splash_l', wax: 'land_wax' };
/** The sound of something that bursts. */
export const burst = (look: string): string => {
  const matter = MATERIAL[look] ?? 'rock';
  return BURST[matter] ?? `smash_${matter}`;
};
/** What falls and how it lands. Everything else that falls is a crystal. */
const LANDING: Readonly<Record<string, string>> = { tome: 'land_book', stamp: 'stamp', waxdrop: 'land_wax', quill: 'land_point', dart: 'land_point', knife: 'land_point', bottle: 'smash_glass' };
/** Things that strike in a rhythm, and what is heard at every blow: the ear learns the beat before the eye does. */
const BEATS: Readonly<Record<string, readonly [sound: string, gain: number, rate?: number]>> = {
  press: ['stamp', 1],
  scissors: ['snip', 0.9],
  piston: ['piston', 0.8],
  drawer: ['drawer', 0.7],
  folio: ['land_book', 0.4, 1.15],
  nib_down: ['snip', 0.6, 0.62],
};
/** Moments of the scenery that have one sound. */
const MOMENTS: Readonly<Record<string, string>> = { unfold: 'unfold', casement: 'window_open', stars: 'stars_on', tip: 'tip_over', hik: 'hik', whale: 'whale', clasp: 'clasp', letters: 'letters_free' };
/** Jets that sound like another one. */
const JETS: Readonly<Record<string, string>> = { inkjet: 'ink', tap: 'ink' };
const LOUD = 0.35;

/** What is behind the hero, as a loop. */
const BEHIND: Readonly<Record<string, string>> = { flood: 'flood_loop', catfish: 'flood_loop', hurricane: 'wind_loop', swarm: 'buzz', avalanche: 'avalanche_loop' };

/** Falling water that is heard before it is seen: flight, part of it, loudness. */
const WATERFALLS: Readonly<Record<string, Readonly<Record<string, number>>>> = { mine: { gate: 0.5, exit: 1.4 }, rapids: { falls: 0.6 }, ink: { falls: 0.6 } };

const HOME: Record<ChapterId, string> = { cave: 'cave', pond: 'pond', town: 'town', storm: 'boss', library: 'library' };
const known = (track: string): boolean => track in manifest.music;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

/** One of the things with a rhythm. Those that strike together are heard once. */
interface Beat {
  thing: Entity;
  /** The way it stands on: 0, or a secret passage. */
  way: number;
  period: number;
  /** When it strikes, as a share of its period. */
  at: number;
  /** Blows so far. */
  blows: number;
}

/** What hangs strikes when it is lowest, what stands when it is highest, and what comes from the side when it is back there. */
function strikes({ kind, low, baseX, move }: Entity): number | null {
  if (!move) return null;
  const { x = 0, y = 0, phase = 0 } = move;
  const way = y !== 0 && kind === 'post' ? (low > -60 ? -y : y) : x * Math.sign(baseX) * (kind === 'post' ? -1 : 1);
  return way === 0 ? null : (((way > 0 ? 0.25 : 0.75) - phase) % 1 + 1) % 1;
}

export class Soundtrack {
  /** Music of this flight when nothing special is going on. */
  readonly music: string;
  private readonly things = new Map<number, Entity>();
  private readonly held = new Map<string, number>();
  private readonly beats: Beat[] = [];
  private playing = '';
  private lastTarget = -1;

  constructor(
    private readonly sound: Sound,
    private readonly speaker: Speaker,
    private readonly flight: Flight,
    private readonly level: LevelDef,
  ) {
    this.music = known(level.music) ? level.music : HOME[level.chapter];
    const together = new Set<string>();
    flight.ways.forEach(({ entities }, way) => {
      for (const thing of entities) {
        this.things.set(thing.id, thing);
        const at = BEATS[thing.look] ? strikes(thing) : null;
        const key = `${way}|${thing.look}|${Math.round(thing.s)}|${at?.toFixed(2)}`;
        if (at === null || !thing.move || together.has(key)) continue;
        together.add(key);
        this.beats.push({ thing, way, period: thing.move.period, at, blows: NaN });
      }
    });
  }

  /** Starts, or goes on after a pause. */
  start(): void {
    this.playing = '';
    this.follow();
    this.hold('turbo_loop', this.flight.turbo > 0 ? 0.5 : 0);
  }

  /** What belongs to the movement stops, the place itself can still be heard. */
  hush(): void {
    for (const id of ['turbo_loop', 'wind_loop', 'flood_loop', 'avalanche_loop', 'buzz']) this.hold(id, 0);
  }

  /** Loops and music that follow what is going on. Call it for every picture. */
  update(): void {
    const { flight } = this;
    if (flight.finished) return;
    this.follow();
    const { chaser, challenge } = flight;
    const wind = Math.min(1, Math.hypot(flight.wind.x, flight.wind.y) / 7) * 0.6;
    const near = chaser && !challenge ? 0.25 + 0.75 * clamp(1 - chaser.gap / (chaser.start * 1.2), 0, 1) : 0;
    const behind = chaser ? BEHIND[chaser.look] : undefined;
    this.hold('wind_loop', behind === 'wind_loop' ? Math.max(wind, near) : wind > 0.06 ? wind : 0);
    for (const id of ['flood_loop', 'avalanche_loop']) this.hold(id, behind === id ? near : 0);
    for (const beat of this.beats) {
      const { thing, way, period, at } = beat;
      const ahead = thing.s - flight.s;
      const blows = Math.floor(flight.now / period - at);
      if (beat.blows < blows && way === flight.way && ahead > -6 && ahead < 90 && !challenge) {
        const [sound, gain, rate = 1] = BEATS[thing.look] as readonly [string, number, number?];
        this.at(sound, thing, gain, rate);
      }
      beat.blows = blows;
    }
    // The swarm in the fog hums until it is caught.
    this.hold('buzz', behind === 'buzz' ? near * 0.6 : challenge?.task.mechanic === 'hunt' ? 0.35 : 0);
  }

  private follow(): void {
    const { flight, music } = this;
    const foe = flight.duel.foe;
    const fights = foe !== null && foe.mode !== 'beaten';
    const wanted = fights && foe.who === 'komarula' ? 'boss' : flight.chaser ? 'chase' : fights ? 'duel' : music;
    const track = known(wanted) ? wanted : music;
    if (track === this.playing) return;
    this.playing = track;
    this.sound.playMusic(track);
  }

  private hold(id: string, gain: number, fade = 0.5): void {
    const now = this.held.get(id) ?? 0;
    if (gain === now || (gain > 0 && now > 0 && Math.abs(gain - now) < 0.05)) return;
    this.held.set(id, gain);
    void this.sound.loop(id, gain, fade);
  }

  /** A sound from where something is. */
  private at(id: string, thing: Entity | undefined, gain = 0.8, rate = 1): void {
    const { flight } = this;
    const far = thing ? clamp(1 - (thing.s - flight.s) / 110, 0.3, 1) : 1;
    this.sound.play(id, { gain: gain * far, pan: clamp((thing?.x ?? flight.x) / 12, -0.7, 0.7), rate });
  }

  event(event: FlightEvent): void {
    const { flight, sound, speaker, level } = this;
    const pan = clamp(flight.x / 12, -0.6, 0.6);
    switch (event.type) {
      case 'say':
        speaker.say(event.line);
        break;
      case 'section': {
        const water = WATERFALLS[level.scenery ?? level.id];
        if (water) this.hold('waterfall', flight.way > 0 ? 0 : (water[event.zone] ?? 0), 1.2);
        break;
      }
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
        sound.play(burst(event.look), { gain: 0.8 });
        break;
      case 'near':
        this.at('near', this.things.get(event.id), 0.6);
        speaker.chat('near.', LOUD, 15);
        break;
      case 'pass':
        sound.play('pass', { gain: 0.6 });
        break;
      case 'shield':
        sound.play(event.lost ? 'shield_lost' : 'shield_back', { gain: event.lost ? 0.9 : 0.5 });
        if (event.lost) speaker.chat('shield.', 0.8, 9);
        break;
      case 'formation':
        sound.play('formation', { gain: 0.8 });
        speaker.chat('formation.', LOUD, 18);
        break;
      case 'gold':
        sound.play(event.caught ? 'gold_won' : 'gold_lost');
        speaker.chat(event.caught ? 'gold.won.' : 'gold.lost.', 1, 0);
        break;
      case 'warn': {
        const thing = this.things.get(event.id);
        if (thing?.gold) {
          sound.play('gold_start');
          speaker.chat('gold.start.', 1, 4);
        } else this.at('warn', thing, 0.7);
        break;
      }
      case 'shot':
        sound.play('shot', { gain: 0.45 });
        break;
      case 'parry':
        sound.play(event.back ? 'parry_back' : 'parry', { gain: 0.9 });
        if (event.back) speaker.chat('parry.', 0.6, 14);
        break;
      case 'jet': {
        const thing = this.things.get(event.id);
        const look = thing?.look ?? 'geyser';
        this.at(`jet_${JETS[look] ?? look}`, thing);
        break;
      }
      case 'door':
        sound.play(event.phase === 'enter' ? 'door_enter' : 'door_leave');
        // Most passages have a line of their own.
        if (event.phase === 'enter' && !level.secrets?.[event.secret]?.sections[0]?.say) speaker.chat('secret.2', 1, 0);
        break;
      case 'foe':
        sound.play(`foe_${{ enter: 'enter', attack: 'shoot', charge: 'charge', parried: 'parried', hit: 'hit', down: 'down' }[event.phase]}`);
        break;
      case 'race':
        sound.play(`race_${event.phase}`);
        break;
      case 'chase':
        sound.play(event.phase === 'start' ? 'chase_start' : event.phase === 'caught' ? 'chase_caught' : 'chase_escaped');
        speaker.chat(event.phase === 'start' ? 'chase.1' : `chase.${event.phase}`, 1, event.phase === 'caught' ? 4 : 0);
        break;
      case 'ring':
        sound.play('ring', { gain: 0.9 });
        break;
      case 'gem':
        sound.play('gem');
        speaker.chat(inLibrary(level.id) ? 'letter.' : 'gem.', 1, 3);
        break;
      case 'reveal':
        if (this.things.get(event.id)?.kind === 'door') {
          sound.play('door_open');
          speaker.chat('secret.1', 1, 0);
        } else sound.play('echo_found');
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
        this.hold('turbo_loop', event.on ? 0.5 : 0, 0.3);
        if (event.on) speaker.chat('turbo.', 0.8, 8);
        break;
      case 'charged':
        sound.play('hint', { rate: semitones(5), gain: 0.7 });
        break;
      case 'fall': {
        const thing = this.things.get(event.id);
        const landing = LANDING[thing?.look ?? ''];
        if (landing) sound.play(event.landed ? landing : 'drop_down', { gain: event.landed ? 0.9 : 0.55, pan: clamp((thing?.x ?? 0) / 12, -0.7, 0.7) });
        else sound.play(event.landed ? 'crystal_break' : 'crystal_fall', { gain: event.landed ? 0.9 : 0.55, pan });
        break;
      }
      case 'challenge':
        this.challenge(event.phase);
        break;
      case 'target':
        if (this.lastTarget !== event.index) sound.play('target', { gain: 0.35, rate: semitones(event.index * 2) });
        this.lastTarget = event.index;
        break;
      case 'answer':
        this.answer(event);
        break;
      case 'hint':
        sound.play('hint');
        break;
      case 'solution':
        speaker.stop();
        speaker.say('show.1');
        break;
      case 'learn':
        if (event.event.type === 'star') sound.play('star', { delay: 0.5 });
        if (event.event.type === 'tierUp') sound.play('unlock', { delay: 0.6 });
        break;
      case 'cue':
        this.cue(event.cue);
        break;
      case 'finish':
        this.hush();
        sound.playMusic('victory', 0.6);
        break;
      default:
        break;
    }
  }

  private challenge(phase: 'start' | 'row' | 'end'): void {
    const { sound, speaker, flight } = this;
    if (phase === 'row') {
      sound.play('ui_move');
      return;
    }
    if (phase === 'end') {
      sound.play('slowmo_out', { gain: 0.8 });
      sound.setCalm(0);
      return;
    }
    const mechanic = flight.challenge?.task.mechanic;
    sound.play('slowmo_in', { gain: 0.8 });
    sound.setCalm(1);
    if (mechanic === 'pick') {
      sound.play('captain_in', { delay: 0.35, gain: 0.8 });
      // One of them talks about counting, another one about reading.
      if (!speaker.busy) speaker.chat('cap.in', 0.5, 16, [flight.challenge?.task.skill.match(/^(spell|words|grammar|read)\./) ? 'cap.in3' : 'cap.in4']);
    } else if (mechanic === 'hunt') sound.play('swarm_in', { delay: 0.2 });
  }

  private answer(event: Extract<FlightEvent, { type: 'answer' }>): void {
    const { sound, speaker } = this;
    const c = this.flight.challenge;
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

  private cue(cue: string): void {
    const { sound } = this;
    if (cue === 'quake' || cue === 'dam') {
      sound.play('thunder_a', { rate: 0.7, gain: 0.8 });
      sound.play('thunder_b', { rate: 0.6, gain: 0.6, delay: 1.2 });
      if (cue === 'dam') sound.play('splash_l', { rate: 0.7, delay: 0.3 });
    } else if (cue === 'splash') sound.play('splash_l');
    else if (cue === 'bells') for (let i = 0; i < 4; i++) sound.play('bell', { delay: i * 0.9, gain: 0.8, rate: i % 2 ? semitones(-5) : 1 });
    else if (cue === 'frogs') for (let i = 0; i < 5; i++) sound.play(i % 2 ? 'frog_a' : 'frog_b', { delay: i * 0.24, pan: i / 2.5 - 1, rate: 0.9 + Math.random() * 0.3 });
    else if (cue === 'thunder') sound.play('lightning');
    else if (cue === 'topple') sound.play('topple');
    else if (cue === 'crash') for (let i = 0; i < 3; i++) sound.play('topple', { delay: i * 0.35, gain: 1 - i * 0.25, rate: 0.8 + i * 0.12, pan: (i - 1) * 0.5 });
    else if (cue === 'ink' || cue === 'gush' || cue === 'blot') sound.play('gush');
    else if (cue === 'turn' || cue === 'land') sound.play('page_big', { rate: cue === 'land' ? 0.7 : 0.94 + Math.random() * 0.12 });
    else if (cue === 'nib' || cue === 'slit') sound.play('snip', { rate: cue === 'nib' ? 0.45 : 0.6 });
    else if (cue === 'leap') sound.play('foe_down', { gain: 0.6 });
    else if (MOMENTS[cue]) sound.play(MOMENTS[cue]);
    else if (cue === 'open') {
      sound.play('page_big', { rate: 0.75 });
      sound.play('book_open', { delay: 0.5, gain: 0.8 });
    }
  }
}
