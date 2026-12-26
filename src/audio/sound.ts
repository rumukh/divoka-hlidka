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
  gain?: number;
}
interface Effect {
  file: string;
  gain?: number;
  duration?: number;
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

export class Sound {
  private context: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private duck!: GainNode;
  private sfxBus!: GainNode;
  private voiceBus!: GainNode;
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  private readonly ready = new Map<string, AudioBuffer>();
  private music: { id: string; source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private wantedMusic: string | null = null;
  private readonly loops = new Map<string, { source: AudioBufferSourceNode; gain: GainNode }>();
  private readonly wantedLoops = new Map<string, number>();
  private voice: AudioBufferSourceNode | null = null;
  private readonly last = new Map<string, number>();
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

  private load(file: string): Promise<AudioBuffer | null> {
    let found = this.buffers.get(file);
    if (!found) {
      found = (async () => {
        try {
          const response = await patiently(() => fetch(url(`audio/${file}`)));
          if (!response.ok) return null;
          const data = await response.arrayBuffer();
          const context = this.context ?? new OfflineAudioContext(2, 1, 44100);
          const buffer = await context.decodeAudioData(data);
          this.ready.set(file, buffer);
          return buffer;
        } catch {
          return null;
        }
      })();
      this.buffers.set(file, found);
    }
    return found;
  }

  /** Loads the short sounds ahead of time. */
  async preload(): Promise<void> {
    await Promise.all(Object.values(manifest.sfx).map((s) => this.load(s.file)));
  }

  preloadMusic(id: string): void {
    const track = manifest.music[id];
    if (track) void this.load(track.file);
  }

  play(id: string, options: PlayOptions = {}): void {
    const effect = manifest.sfx[id];
    const c = this.context;
    if (!effect || !c || c.state !== 'running') return;
    const now = c.currentTime;
    // The same sound twice in the same moment only gets louder.
    if (now - (this.last.get(id) ?? -1) < 0.03) return;
    this.last.set(id, now);
    const buffer = this.ready.get(effect.file);
    if (!buffer) {
      void this.load(effect.file);
      return;
    }
    const source = c.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = options.rate ?? 1;
    const gain = c.createGain();
    gain.gain.value = (effect.gain ?? 1) * (options.gain ?? 1);
    source.connect(gain);
    if (options.pan) {
      const pan = c.createStereoPanner();
      pan.pan.value = Math.max(-1, Math.min(1, options.pan));
      gain.connect(pan).connect(this.sfxBus);
    } else gain.connect(this.sfxBus);
    source.start(now + (options.delay ?? 0));
  }

  playMusic(id: string | null, fade = 1.2): void {
    if (id === this.wantedMusic) return;
    this.wantedMusic = id;
    const c = this.context;
    if (!c) return;
    if (this.music) {
      const old = this.music;
      old.gain.gain.cancelScheduledValues(c.currentTime);
      old.gain.gain.setTargetAtTime(0, c.currentTime, fade / 3);
      old.source.stop(c.currentTime + fade * 1.6);
      this.music = null;
    }
    const track = id ? manifest.music[id] : undefined;
    if (!id || !track) return;
    void this.load(track.file).then((buffer) => {
      if (!buffer || this.wantedMusic !== id || this.music?.id === id) return;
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
      source.start();
      this.music = { id, source, gain };
    });
  }

  /** Continuous sounds: ambience, turbo, swarm. `gain` 0 stops the loop. */
  async loop(id: string, gain: number, fade = 0.5): Promise<void> {
    if (gain > 0) this.wantedLoops.set(id, gain);
    else this.wantedLoops.delete(id);
    const c = this.context;
    if (!c) return;
    const running = this.loops.get(id);
    const effect = manifest.loops[id] ?? manifest.sfx[id];
    if (!effect) return;
    const level = gain * (effect.gain ?? 1);
    if (running) {
      running.gain.gain.setTargetAtTime(level, c.currentTime, fade / 3);
      if (gain <= 0) {
        running.source.stop(c.currentTime + fade * 2);
        this.loops.delete(id);
      }
      return;
    }
    if (gain <= 0) return;
    const buffer = await this.load(effect.file);
    if (!buffer || !this.wantedLoops.has(id) || this.loops.has(id)) return;
    const source = c.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = effect.loopStart ?? 0;
    source.loopEnd = effect.loopEnd ?? buffer.duration;
    const node = c.createGain();
    node.gain.value = 0;
    node.gain.setTargetAtTime((this.wantedLoops.get(id) ?? gain) * (effect.gain ?? 1), c.currentTime, fade / 3);
    source.connect(node).connect(this.sfxBus);
    source.start();
    this.loops.set(id, { source, gain: node });
  }

  stopLoops(): void {
    for (const id of [...this.loops.keys(), ...this.wantedLoops.keys()]) void this.loop(id, 0);
  }

  hasVoice(id: string): boolean {
    return id in manifest.voice;
  }

  voiceDuration(id: string): number {
    return manifest.voice[id]?.duration ?? 0;
  }

  /** Speaks a recorded line; resolves when it is over or was cut off. */
  async say(id: string): Promise<void> {
    const clip = manifest.voice[id];
    this.hush();
    if (!clip || !this.context || this.volumes.voice <= 0) return;
    const c = this.context;
    const token = (this.voiceToken = {});
    const buffer = await this.load(clip.file);
    if (!buffer || this.voiceToken !== token) return;
    const source = c.createBufferSource();
    source.buffer = buffer;
    source.connect(this.voiceBus);
    this.voice = source;
    this.speaking = true;
    this.applyDuck();
    await new Promise<void>((resolve) => {
      source.onended = () => resolve();
      source.start();
    });
    if (this.voice === source) {
      this.voice = null;
      this.speaking = false;
      this.applyDuck();
    }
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
