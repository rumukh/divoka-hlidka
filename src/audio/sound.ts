import { patiently } from '../core/patience';
import type { Lang } from '../learn/types';
import { url } from '../view/assets';
import manifestJson from './manifest.json';

/** Music, sounds, voices, and reading aloud. Everything goes through Web Audio. */

interface Track {
  file: string;
  loopStart?: number;
  loopEnd?: number;
  bpm?: number;
  /** Bars between loopStart and loopEnd. */
  bars?: number;
  /** Always starts with its first note, however often it comes back. */
  fresh?: boolean;
  gain?: number;
}
interface Effect {
  file: string;
  gain?: number;
  duration?: number;
  /** Plays faster or slower by up to this share, a little different every time. */
  vary?: number;
  /** The place that needs it. It is loaded with that. */
  only?: string;
  loopStart?: number;
  loopEnd?: number;
}
interface VoiceClip {
  file: string;
  duration: number;
  who: string;
}
interface Manifest {
  music: Record<string, Track>;
  loops: Record<string, Effect>;
  sfx: Record<string, Effect>;
  voice: Record<string, VoiceClip>;
}
const manifest = manifestJson as unknown as Manifest;

export interface PlayOptions {
  /** Playback rate; 2^(n/12) shifts by n semitones. */
  rate?: number;
  gain?: number;
  /** -1 left to 1 right. */
  pan?: number;
  delay?: number;
}

export const semitones = (n: number): number => 2 ** (n / 12);
/** C major pentatonic, going up without end. */
export const pentatonic = (step: number): number => semitones(12 * Math.floor(step / 5) + ([0, 2, 4, 7, 9][((step % 5) + 5) % 5] as number));

/** The mix is held below this level (dB). */
const CEILING = -5;
/** A track that was left goes on where it was when it comes back within so many seconds. */
const RETURN = 300;
/** Decoded music, voices and loops that are kept for the next time, in bytes. */
const SHELF = 200e6;
/** Downloads at the same time when effects are loaded ahead: the flight needs the line, too. */
const PRELOADS = 4;

/** Sounds that are heard often come in several versions: `near` stands for near_a, near_b and near_c. */
const VARIANTS = new Map<string, string[]>();
for (const id of Object.keys(manifest.sfx)) {
  const name = /^(.+)_[a-e]$/.exec(id)?.[1];
  if (name && !(name in manifest.sfx)) VARIANTS.set(name, [...(VARIANTS.get(name) ?? []), id]);
}

interface Music {
  id: string;
  source: AudioBufferSourceNode;
  gain: GainNode;
  /** Place in the track (seconds) at the time `at` of the context. */
  from: number;
  at: number;
}
interface Loop {
  source: AudioBufferSourceNode;
  gain: GainNode;
  level: number;
}

export class Sound {
  private context: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private duck!: GainNode;
  private sfxBus!: GainNode;
  private voiceBus!: GainNode;
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  private readonly ready = new Map<string, AudioBuffer>();
  /** What may be forgotten again, the longest unused first. */
  private readonly shelf = new Map<string, number>();
  private music: Music | null = null;
  private wantedMusic: string | null = null;
  /** Where tracks were left, and when. */
  private readonly left = new Map<string, { place: number; when: number }>();
  private readonly loops = new Map<string, Loop>();
  private readonly wantedLoops = new Map<string, number>();
  private voice: AudioBufferSourceNode | null = null;
  private readonly last = new Map<string, number>();
  private readonly lastVariant = new Map<string, string>();
  private volumes = { music: 0.7, sfx: 0.85, voice: 1 };
  private calm = 0;
  /** True while a voice is speaking. */
  speaking = false;

  /** Browsers start sound only after the first key or click. */
  unlock(): void {
    if (!this.context) {
      this.context = new AudioContext({ latencyHint: 'interactive' });
      const c = this.context;
      // Music, a voice and an effect together may be louder than a loudspeaker can be.
      const limiter = c.createDynamicsCompressor();
      limiter.threshold.value = CEILING;
      limiter.knee.value = 0;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.18;
      // Browsers make up for the loss: they raise everything by 0.6 of what a full signal loses. Undo it.
      const level = c.createGain();
      level.gain.value = 10 ** ((0.6 * CEILING * (1 - 1 / 20)) / 20);
      this.master = c.createGain();
      this.master.connect(limiter).connect(level).connect(c.destination);
      const bus = (): GainNode => {
        const g = c.createGain();
        g.connect(this.master);
        return g;
      };
      this.duck = bus();
      this.musicBus = c.createGain();
      this.musicBus.connect(this.duck);
      this.sfxBus = bus();
      this.voiceBus = bus();
      this.applyVolumes();
      if (this.wantedMusic) {
        const id = this.wantedMusic;
        this.wantedMusic = null;
        this.playMusic(id);
      }
      for (const [id, gain] of this.wantedLoops) void this.loop(id, gain);
    }
    if (this.context.state === 'suspended') void this.context.resume();
  }

  setVolumes(volumes: { music: number; sfx: number; voice: number }): void {
    this.volumes = { ...volumes };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.context) return;
    const t = this.context.currentTime;
    this.musicBus.gain.setTargetAtTime(this.volumes.music * 1.2, t, 0.1);
    this.sfxBus.gain.setTargetAtTime(this.volumes.sfx, t, 0.05);
    this.voiceBus.gain.setTargetAtTime(this.volumes.voice * 1.25, t, 0.05);
    this.applyDuck();
  }

  /** Music steps back for voices and while the child is thinking. */
  private applyDuck(): void {
    if (!this.context) return;
    const level = (this.speaking ? 0.38 : 1) * (1 - 0.55 * this.calm);
    this.duck.gain.setTargetAtTime(level, this.context.currentTime, this.speaking ? 0.08 : 0.5);
  }

  /** 0 = normal, 1 = quiet music for thinking. */
  setCalm(value: number): void {
    if (value === this.calm) return;
    this.calm = value;
    this.applyDuck();
  }

  suspend(paused: boolean): void {
    if (!this.context) return;
    if (paused) void this.context.suspend();
    else void this.context.resume();
  }

  // --------------------------------------------------------------------------- files

  /** `keep`: effects stay in memory; music, voices and loops make room for each other. */
  private load(file: string, keep = false): Promise<AudioBuffer | null> {
    let found = this.buffers.get(file);
    if (found) {
      const size = this.shelf.get(file);
      if (size !== undefined) {
        this.shelf.delete(file);
        this.shelf.set(file, size);
      }
      return found;
    }
    found = (async () => {
      try {
        const response = await patiently(async () => {
          const answer = await fetch(url(`audio/${file}`));
          // Too busy at the moment, which passes. A file that does not exist will not come later either.
          if (answer.status >= 500 || answer.status === 429) throw new Error(`${file}: ${answer.status}`);
          return answer;
        });
        if (!response.ok) throw new Error(`${file}: ${response.status}`);
        const data = await response.arrayBuffer();
        const context = this.context ?? new OfflineAudioContext(2, 1, 44100);
        const buffer = await context.decodeAudioData(data);
        this.ready.set(file, buffer);
        if (!keep) this.store(file, buffer);
        return buffer;
      } catch {
        // Silent this time. Whoever needs it next asks again.
        this.buffers.delete(file);
        return null;
      }
    })();
    this.buffers.set(file, found);
    return found;
  }

  /** Two minutes of music fill 50 MB once they are decoded. What plays now lives on without the shelf. */
  private store(file: string, buffer: AudioBuffer): void {
    this.shelf.set(file, buffer.length * buffer.numberOfChannels * 4);
    let sum = 0;
    for (const size of this.shelf.values()) sum += size;
    for (const [old, size] of this.shelf) {
      if (sum <= SHELF || old === file) break;
      this.shelf.delete(old);
      this.buffers.delete(old);
      this.ready.delete(old);
      sum -= size;
    }
  }

  /** Loads the short sounds ahead of time: those that are heard everywhere, or those of one place. */
  async preload(place?: string): Promise<void> {
    const waiting = Object.values(manifest.sfx).filter((s) => s.only === place).map((s) => s.file);
    const next = async (): Promise<void> => {
      for (let file = waiting.shift(); file; file = waiting.shift()) await this.load(file, true);
    };
    await Promise.all(Array.from({ length: PRELOADS }, next));
  }

  preloadMusic(id: string): void {
    const track = manifest.music[id];
    if (track) void this.load(track.file);
  }

  // --------------------------------------------------------------------------- effects

  /** One of the versions of a sound, never the same twice in a row. */
  private variant(id: string): string {
    const all = VARIANTS.get(id);
    if (!all) return id;
    const others = all.filter((v) => v !== this.lastVariant.get(id));
    const chosen = others[Math.floor(Math.random() * others.length)] ?? (all[0] as string);
    this.lastVariant.set(id, chosen);
    return chosen;
  }

  /** Plays an effect, or one of its versions. A name that does not exist is silent. */
  play(id: string, options: PlayOptions = {}): void {
    const c = this.context;
    if (!c || c.state !== 'running') return;
    const start = c.currentTime + (options.delay ?? 0);
    // The same sound twice in the same moment only gets louder.
    if (Math.abs(start - (this.last.get(id) ?? -1)) < 0.03) return;
    const effect = manifest.sfx[this.variant(id)];
    if (!effect) return;
    this.last.set(id, start);
    const buffer = this.ready.get(effect.file);
    if (!buffer) {
      void this.load(effect.file, true);
      return;
    }
    const source = c.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = (options.rate ?? 1) * (1 + (effect.vary ?? 0) * (2 * Math.random() - 1));
    const gain = c.createGain();
    gain.gain.value = (effect.gain ?? 1) * (options.gain ?? 1);
    source.connect(gain);
    if (options.pan) {
      const pan = c.createStereoPanner();
      pan.pan.value = Math.max(-1, Math.min(1, options.pan));
      gain.connect(pan).connect(this.sfxBus);
    } else gain.connect(this.sfxBus);
    source.start(start);
  }

  // --------------------------------------------------------------------------- music

  /**
   * Fades over to another track, or to silence. The old one plays until the new one is loaded. Who comes
   * back to a track soon (after a chase, after a duel) hears it go on where it was, on the first beat of a
   * bar. A name that does not exist changes nothing.
   */
  playMusic(id: string | null, fade = 1.2): void {
    if (id === this.wantedMusic) return;
    const track = id ? manifest.music[id] : undefined;
    if (id && !track) return;
    this.wantedMusic = id;
    const c = this.context;
    if (!c) return;
    if (!id || !track) {
      this.fadeMusic(fade);
      this.left.clear();
      return;
    }
    void this.load(track.file).then((buffer) => {
      if (this.wantedMusic !== id) return;
      if (!buffer) this.wantedMusic = this.music?.id ?? null;
      if (!buffer || this.music?.id === id) return;
      this.fadeMusic(fade);
      const source = c.createBufferSource();
      source.buffer = buffer;
      if (track.loopEnd) {
        source.loop = true;
        source.loopStart = track.loopStart ?? 0;
        source.loopEnd = track.loopEnd;
      }
      const gain = c.createGain();
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(track.gain ?? 1, c.currentTime, fade / 3);
      source.connect(gain).connect(this.musicBus);
      const from = this.returnTo(id, track);
      source.start(0, from);
      this.music = { id, source, gain, from, at: c.currentTime };
    });
  }

  private fadeMusic(fade: number): void {
    const { context: c, music } = this;
    if (!c || !music) return;
    this.left.set(music.id, { place: this.placeOf(music), when: c.currentTime });
    music.gain.gain.cancelScheduledValues(c.currentTime);
    music.gain.gain.setTargetAtTime(0, c.currentTime, fade / 3);
    music.source.stop(c.currentTime + fade * 1.6);
    this.music = null;
  }

  /** Where in its track the music is now. */
  private placeOf(music: Music): number {
    const { loopStart = 0, loopEnd = 0 } = manifest.music[music.id] ?? {};
    const place = music.from + (this.context as AudioContext).currentTime - music.at;
    return loopEnd && place > loopEnd ? loopStart + ((place - loopStart) % (loopEnd - loopStart)) : place;
  }

  private returnTo(id: string, track: Track): number {
    const left = this.left.get(id);
    this.left.delete(id);
    const { loopStart = 0, loopEnd = 0, bars = 0, fresh } = track;
    if (!left || fresh || !loopEnd || !bars || left.place < loopStart || (this.context as AudioContext).currentTime - left.when > RETURN) return 0;
    const bar = (loopEnd - loopStart) / bars;
    return loopStart + Math.floor((left.place - loopStart) / bar) * bar;
  }

  // --------------------------------------------------------------------------- loops

  /** Continuous sounds: ambience, turbo, swarm. `gain` 0 stops the loop. */
  async loop(id: string, gain: number, fade = 0.5): Promise<void> {
    if (gain > 0) this.wantedLoops.set(id, gain);
    else this.wantedLoops.delete(id);
    const c = this.context;
    if (!c) return;
    const running = this.loops.get(id);
    const effect = manifest.loops[id] ?? manifest.sfx[id];
    if (!effect) return;
    if (running) {
      running.level = gain;
      running.gain.gain.setTargetAtTime(gain * (effect.gain ?? 1), c.currentTime, fade / 3);
      if (gain <= 0) {
        running.source.stop(c.currentTime + fade * 2);
        this.loops.delete(id);
      }
      return;
    }
    if (gain <= 0) return;
    const buffer = await this.load(effect.file);
    const wanted = this.wantedLoops.get(id);
    if (!buffer || wanted === undefined || this.loops.has(id)) return;
    const source = c.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = effect.loopStart ?? 0;
    source.loopEnd = effect.loopEnd ?? buffer.duration;
    const node = c.createGain();
    node.gain.value = 0;
    node.gain.setTargetAtTime(wanted * (effect.gain ?? 1), c.currentTime, fade / 3);
    source.connect(node).connect(this.sfxBus);
    source.start(0, source.loopStart);
    this.loops.set(id, { source, gain: node, level: wanted });
  }

  /**
   * For a loop whose volume follows the flight (wind, flood): may be called in every picture. It begins when
   * it is first heard and goes on silently at 0, so that it is there at once when it comes back.
   * `loop(id, 0)` or `stopLoops()` ends it.
   */
  setLoopGain(id: string, value: number): void {
    const gain = Math.max(0, value);
    const running = this.loops.get(id);
    if (!running) {
      if (this.wantedLoops.has(id)) this.wantedLoops.set(id, gain);
      else if (gain > 0.01) void this.loop(id, gain, 0.6);
      return;
    }
    if (Math.abs(gain - running.level) < 0.01 && (gain > 0 || running.level === 0)) return;
    running.level = gain;
    this.wantedLoops.set(id, gain);
    const effect = manifest.loops[id] ?? manifest.sfx[id];
    running.gain.gain.setTargetAtTime(gain * (effect?.gain ?? 1), (this.context as AudioContext).currentTime, 0.12);
  }

  stopLoops(): void {
    for (const id of [...this.loops.keys(), ...this.wantedLoops.keys()]) void this.loop(id, 0);
  }

  // --------------------------------------------------------------------------- voices

  hasVoice(id: string): boolean {
    return id in manifest.voice;
  }

  voiceDuration(id: string): number {
    return manifest.voice[id]?.duration ?? 0;
  }

  /** Speaks a recorded line; resolves when it is over (true) or was cut off or could not be heard at all (false). */
  async say(id: string): Promise<boolean> {
    const clip = manifest.voice[id];
    this.hush();
    if (!clip || !this.context || this.volumes.voice <= 0) return false;
    const c = this.context;
    const token = (this.voiceToken = {});
    const buffer = await this.load(clip.file);
    if (!buffer || this.voiceToken !== token) return false;
    const source = c.createBufferSource();
    source.buffer = buffer;
    source.connect(this.voiceBus);
    this.voice = source;
    this.speaking = true;
    this.applyDuck();
    await new Promise<void>((resolve) => {
      source.onended = () => resolve();
      source.start();
      // When a browser or a computer plays no sound, its clock stands still and a voice would never end.
      let [before, still] = [c.currentTime, 0];
      const watch = setInterval(() => {
        const hidden = typeof document !== 'undefined' && document.hidden;
        still = c.currentTime === before && !hidden ? still + 1 : 0;
        before = c.currentTime;
        if (this.voice === source && still < 4) return;
        clearInterval(watch);
        if (this.voice === source) this.hush();
        resolve();
      }, 400);
    });
    if (this.voice !== source) return false;
    this.voice = null;
    this.speaking = false;
    this.applyDuck();
    return true;
  }
  private voiceToken: object = {};

  hush(): void {
    this.voiceToken = {};
    if (this.voice) {
      try {
        this.voice.stop();
      } catch {
        // Already over.
      }
      this.voice = null;
    }
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    this.speaking = false;
    this.applyDuck();
  }

  // --------------------------------------------------------------------------- reading aloud

  /** Best voice of the browser. Edge has natural ones, which speak through Microsoft's service. */
  static readingVoice(lang: Lang, online: boolean): SpeechSynthesisVoice | null {
    if (typeof speechSynthesis === 'undefined') return null;
    const wanted = lang === 'cs' ? 'cs' : 'en';
    const all = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(wanted));
    const score = (v: SpeechSynthesisVoice): number =>
      (online && /natural/i.test(v.name) ? 10 : 0) + (/vlasta|jenny|libby|sonia/i.test(v.name) ? 3 : 0) + (v.localService ? 1 : online ? 0 : -100);
    return all.sort((a, b) => score(b) - score(a)).find((v) => score(v) > -50) ?? null;
  }

  /** Reads any text with the browser's voice. */
  read(text: string, lang: Lang, online: boolean, slow = false): void {
    const voice = Sound.readingVoice(lang, online);
    this.hush();
    if (!voice || this.volumes.voice <= 0) return;
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = slow ? 0.85 : 0.95;
    u.volume = Math.min(1, this.volumes.voice);
    const over = (): void => {
      this.speaking = false;
      this.applyDuck();
    };
    u.onend = over;
    u.onerror = over;
    this.speaking = true;
    this.applyDuck();
    speechSynthesis.speak(u);
  }
}
