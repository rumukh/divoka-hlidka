import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Sound } from '../../src/audio/sound';

vi.mock('../../src/view/assets', () => ({ url: (path: string) => path }));
vi.mock('../../src/audio/manifest.json', () => ({
  default: {
    music: {
      // Bars of two seconds, after half a second of run-in.
      river: { file: 'river', loopStart: 0.5, loopEnd: 100.5, bars: 50, gain: 0.7 },
      mine: { file: 'mine', loopStart: 0.5, loopEnd: 100.5, bars: 50, gain: 0.7 },
      chase: { file: 'chase', loopStart: 0.5, loopEnd: 100.5, bars: 50, gain: 0.7, fresh: true },
    },
    loops: { wind_loop: { file: 'wind', loopStart: 0.25, loopEnd: 12.25, gain: 0.5 } },
    sfx: { near_a: { file: 'near_a' }, near_b: { file: 'near_b' }, near_c: { file: 'near_c' }, dash: { file: 'dash' }, splash_l: { file: 'splash_l' }, snip: { file: 'snip', only: 'library' } },
    voice: { hello: { file: 'hello', duration: 2 } },
  },
}));

/** Just enough of Web Audio to see what is played, from where, and how loud. */
class Param {
  value = 1;
  setTargetAtTime(value: number): void {
    this.value = value;
  }
  cancelScheduledValues(): void {}
}
class Node {
  readonly gain = new Param();
  readonly pan = new Param();
  readonly threshold = new Param();
  readonly knee = new Param();
  readonly ratio = new Param();
  readonly attack = new Param();
  readonly release = new Param();
  to: Node | null = null;
  connect(to: Node): Node {
    this.to = to;
    return to;
  }
}
class Source extends Node {
  readonly playbackRate = new Param();
  buffer: { file: string } | null = null;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  from = -1;
  over = false;
  onended: (() => void) | null = null;
  start(_when = 0, from = 0): void {
    this.from = from;
    played.push(this);
  }
  stop(): void {
    this.over = true;
  }
}
let played: Source[] = [];
let loaded: string[] = [];
let broken = false;
let now = 0;
/** Samples of every decoded file. */
let size = 1000;

class Context {
  state = 'running';
  readonly destination = new Node();
  get currentTime(): number {
    return now;
  }
  createGain = (): Node => new Node();
  createDynamicsCompressor = (): Node => new Node();
  createStereoPanner = (): Node => new Node();
  createBufferSource = (): Source => new Source();
  decodeAudioData = async (file: string): Promise<object> => ({ file, length: size, numberOfChannels: 2, duration: 102 });
}

const files = (): (string | undefined)[] => played.map((s) => s.buffer?.file);
const last = (): Source => played[played.length - 1] as Source;
const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

let sound: Sound;
beforeEach(() => {
  played = [];
  loaded = [];
  broken = false;
  now = 1;
  size = 1000;
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('fetch', async (file: string) => {
    loaded.push(file.replace('audio/', ''));
    return { ok: !broken, arrayBuffer: async () => file.replace('audio/', '') };
  });
  sound = new Sound();
  sound.unlock();
});

async function music(id: string | null, at: number): Promise<void> {
  now = at;
  sound.playMusic(id);
  await settle();
}

describe('effects', () => {
  it('play another version every time', async () => {
    await sound.preload();
    for (let i = 0; i < 40; i++) {
      now += 0.1;
      sound.play('near');
    }
    const heard = files();
    expect(heard).toHaveLength(40);
    expect(new Set(heard)).toEqual(new Set(['near_a', 'near_b', 'near_c']));
    expect(heard.every((file, i) => file !== heard[i - 1])).toBe(true);
  });

  it('are heard once in a moment, but again a little later', async () => {
    await sound.preload();
    sound.play('dash');
    sound.play('dash');
    sound.play('dash', { delay: 0.4 });
    sound.play('dash', { delay: 0.8 });
    expect(files()).toEqual(['dash', 'dash', 'dash']);
  });

  it('come although the server is too busy at first', async () => {
    const asked = new Set<string>();
    vi.stubGlobal('fetch', async (file: string) => {
      if (asked.has(file)) return { ok: true, status: 200, arrayBuffer: async () => file.replace('audio/', '') };
      asked.add(file);
      return { ok: false, status: 503 };
    });
    vi.useFakeTimers();
    const ready = sound.preload();
    await vi.advanceTimersByTimeAsync(10_000);
    vi.useRealTimers();
    await ready;
    sound.play('dash');
    expect(files()).toEqual(['dash']);
  });

  it('of a single place are loaded with that place', async () => {
    await sound.preload();
    expect(loaded).toEqual(expect.arrayContaining(['near_a', 'dash']));
    expect(loaded).not.toContain('snip');
    await sound.preload('library');
    expect(loaded).toContain('snip');
    expect(loaded.filter((file) => file === 'dash')).toHaveLength(1);
  });

  it('are silent when they do not exist, and only _a, _b, ... are versions', async () => {
    await sound.preload();
    sound.play('nothing');
    sound.play('splash');
    sound.setLoopGain('nothing', 1);
    void sound.loop('nothing', 1);
    await settle();
    expect(played).toHaveLength(0);
  });
});

describe('a voice', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] }));
  afterEach(() => vi.useRealTimers());

  it('tells whether it was heard to the end', async () => {
    const whole = sound.say('hello');
    await settle();
    for (let i = 0; i < 5; i++) {
      now += 0.4;
      vi.advanceTimersByTime(400);
    }
    expect(last().over).toBe(false);
    last().onended?.();
    expect(await whole).toBe(true);
    const cut = sound.say('hello');
    await settle();
    sound.hush();
    last().onended?.();
    expect(await cut).toBe(false);
  });

  it('does not keep anybody waiting when the sound of the computer stands still', async () => {
    const stuck = sound.say('hello');
    await settle();
    expect(sound.speaking).toBe(true);
    vi.advanceTimersByTime(3000);
    expect(await stuck).toBe(false);
    // Nobody shall hear it later, in the middle of something else.
    expect(last().over).toBe(true);
    expect(sound.speaking).toBe(false);
  });
});

describe('music', () => {
  it('comes back on the first beat of the bar in which it was left', async () => {
    await music('river', 10);
    expect(last().from).toBe(0);
    await music('mine', 10 + 31.3);
    expect(files()).toEqual(['river', 'mine']);
    expect(played[0]?.over).toBe(true);
    await music('river', 80);
    // 31.3 seconds in: bar 15 began at 0.5 + 15 * 2.
    expect(last().from).toBeCloseTo(30.5);
    // It ran round its loop once and is 5 seconds into the second lap.
    await music('mine', 80 + 100 - 30.5 + 0.5 + 5);
    await music('river', 200);
    expect(last().from).toBeCloseTo(4.5);
  });

  it('starts from the beginning after silence, after a long time, or when it is a fresh one', async () => {
    await music('river', 10);
    await music('chase', 40);
    await music('river', 60);
    await music('chase', 80);
    expect(last().from).toBe(0);
    await music('river', 80 + 400);
    expect(last().from).toBe(0);
    await music(null, 500);
    await music('river', 510);
    expect(last().from).toBe(0);
  });

  it('goes on when the next track does not exist', async () => {
    await music('river', 10);
    await music('nothing', 20);
    expect(played).toHaveLength(1);
    expect(last().over).toBe(false);
    // Nothing has changed, so this is no change either.
    await music('river', 30);
    expect(played).toHaveLength(1);
  });

  it('goes on when the next track cannot be loaded, which gets another chance later', async () => {
    await music('river', 10);
    broken = true;
    await music('mine', 20);
    expect(last().over).toBe(false);
    broken = false;
    await music('mine', 30);
    expect(files()).toEqual(['river', 'mine']);
  });

  it('is forgotten when it fills the memory', async () => {
    // 120 MB each: two do not fit.
    size = 15e6;
    await music('river', 10);
    await music('mine', 20);
    await music('river', 30);
    expect(loaded).toEqual(['river', 'mine', 'river']);
  });
});

describe('a loop that follows the flight', () => {
  it('starts once, gets louder and softer, and waits silently', async () => {
    sound.setLoopGain('wind_loop', 0);
    await settle();
    expect(played).toHaveLength(0);
    sound.setLoopGain('wind_loop', 0.4);
    sound.setLoopGain('wind_loop', 0.6);
    await settle();
    expect(played).toHaveLength(1);
    const level = (): number | undefined => last().to?.gain.value;
    expect(level()).toBeCloseTo(0.3);
    sound.setLoopGain('wind_loop', 1);
    expect(level()).toBeCloseTo(0.5);
    sound.setLoopGain('wind_loop', 0);
    expect(level()).toBe(0);
    expect(last().over).toBe(false);
    sound.setLoopGain('wind_loop', 0.5);
    expect(level()).toBeCloseTo(0.25);
    expect(played).toHaveLength(1);
    sound.stopLoops();
    expect(last().over).toBe(true);
  });
});
