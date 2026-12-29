import cave from '../../content/voice-lines-cave.json';
import library from '../../content/voice-lines-library.json';
import pond from '../../content/voice-lines-pond.json';
import storm from '../../content/voice-lines-storm.json';
import town from '../../content/voice-lines-town.json';
import lines from '../../content/voice-lines.json';
import type { Sound } from '../audio/sound';
import { patiently } from '../core/patience';
import type { Text } from '../learn/types';

interface Line {
  id: string;
  who: string;
  cs: string;
  en: string;
}

/** Lines of the whole game, and those of the chapters and the library. */
export const LINES = new Map<string, Line>([lines, cave, pond, town, storm, library].flatMap((file) => file.lines as Line[]).map((l) => [l.id, l]));

/** Files with the lines of world 2: those that are heard everywhere, its story, and one for each round. Whatever lies in the folder is found. */
const POST_LINES = import.meta.glob<{ lines: Line[] }>(['../../content/voice-lines-*.json', '!../../content/voice-lines-{cave,library,pond,storm,town}.json'], { import: 'default' });
let posted: Promise<void> | null = null;

/** Learns the lines of world 2. A file that cannot be had is no reason to stay at home: then nobody says anything. */
export function learnPostLines(): Promise<void> {
  posted ??= (async () => {
    const files = await Promise.all(Object.values(POST_LINES).map((load) => patiently(load).catch(() => null)));
    for (const file of files) for (const line of file?.lines ?? []) LINES.set(line.id, line);
  })();
  return posted;
}

/** So many seconds a lesson, a page or the results wait for whoever is still speaking. A voice that has got stuck must not stop the game. */
export const PATIENCE = 12;

/** So many milliseconds an offered line waits for the one before it, and a voice may be late before it counts as stuck. */
const SOON = 2500;
const STUCK = 4000;

/** Seconds needed to read a subtitle. */
const reading = (text: string): number => 1.2 + text.length * 0.055;

/** Says story lines one after another, with subtitles. Chatter fills the gaps only. */
export class Speaker {
  private readonly queue: string[] = [];
  private busyUntil = 0;
  private playing = false;
  private lastChat = 0;
  private readonly recent: string[] = [];
  onLine: ((who: string, text: Text, seconds: number) => void) | null = null;

  constructor(private readonly sound: Sound) {}

  /** What is being said at this moment. */
  get line(): string | null {
    return this.playing ? this.saying : null;
  }
  private saying: string | null = null;

  get busy(): boolean {
    return this.playing || this.queue.length > 0;
  }

  say(id: string): void {
    if (!LINES.has(id)) return;
    this.queue.push(id);
    while (this.queue.length > 4) this.queue.shift();
    if (!this.playing) void this.run();
  }

  /** Something that may be left out: only when nobody speaks, or will have finished in a moment. */
  offer(id: string): void {
    if (!this.playing || (this.queue.length === 0 && this.busyUntil - performance.now() < SOON)) this.say(id);
  }

  /** The voice should have finished long ago. */
  get stuck(): boolean {
    return this.playing && performance.now() - this.busyUntil > STUCK;
  }

  /** Something short from a group (not one of `except`), only when nobody speaks and not too often. */
  chat(prefix: string, chance = 1, pause = 5, except: readonly string[] = []): void {
    const now = performance.now();
    if (this.busy || now - this.lastChat < pause * 1000 || Math.random() > chance) return;
    const any = (list: readonly string[]): string | undefined => list[Math.floor(Math.random() * list.length)];
    const all = [...LINES.keys()].filter((k) => k.startsWith(prefix) && !except.includes(k));
    const id = any(all.filter((k) => !this.recent.includes(k))) ?? any(all);
    if (!id) return;
    this.recent.push(id);
    if (this.recent.length > 6) this.recent.shift();
    this.lastChat = now;
    this.say(id);
  }

  private async run(): Promise<void> {
    const token = (this.token = {});
    this.playing = true;
    while (this.queue.length > 0) {
      const id = this.queue.shift() as string;
      const line = LINES.get(id) as Line;
      this.saying = id;
      const voiced = this.sound.hasVoice(id);
      const seconds = Math.max(voiced ? this.sound.voiceDuration(id) + 0.5 : 0, reading(line.cs) * (voiced ? 0.8 : 1));
      this.onLine?.(line.who, { cs: line.cs, en: line.en }, seconds);
      this.busyUntil = performance.now() + seconds * 1000;
      const heard = await this.sound.say(id);
      // It has been stopped, and by now somebody else may be speaking.
      if (this.token !== token) return;
      // After a voice a short pause is enough. If it is switched off or has not arrived, the subtitle has to be read.
      const left = this.busyUntil - performance.now();
      const rest = heard ? Math.min(left, 350) : left;
      if (rest > 0) await new Promise((resolve) => setTimeout(resolve, rest));
      if (this.token !== token) return;
    }
    this.playing = false;
  }
  private token: object = {};

  stop(): void {
    this.queue.length = 0;
    this.token = {};
    this.playing = false;
    this.sound.hush();
  }
}
