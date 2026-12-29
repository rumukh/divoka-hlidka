import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Speaker } from '../../src/app/speaker';
import type { Sound } from '../../src/audio/sound';

/** A voice that needs two seconds for every line and can be cut off, as in the browser. */
class Voice {
  readonly spoken: { id: string; whole: boolean }[] = [];
  muted = false;
  seconds = 2;
  private over: ((whole: boolean) => void) | null = null;

  hasVoice(): boolean {
    return true;
  }

  voiceDuration(): number {
    return this.seconds;
  }

  async say(id: string): Promise<boolean> {
    this.hush();
    if (this.muted) return false;
    const whole = await new Promise<boolean>((resolve) => {
      this.over = resolve;
      setTimeout(() => resolve(true), this.seconds * 1000);
    });
    this.spoken.push({ id, whole });
    return whole;
  }

  hush(): void {
    this.over?.(false);
    this.over = null;
  }
}

describe('the speaker', () => {
  let voice: Voice;
  let speaker: Speaker;
  beforeEach(() => {
    vi.useFakeTimers();
    voice = new Voice();
    speaker = new Speaker(voice as unknown as Sound);
  });

  it('knows that somebody is speaking, also right after somebody else has been stopped', async () => {
    speaker.say('l1.captain');
    await vi.advanceTimersByTimeAsync(500);
    speaker.stop();
    expect(speaker.busy).toBe(false);
    speaker.say('l1.hunt');
    await vi.advanceTimersByTimeAsync(500);
    expect(speaker.busy).toBe(true);
    expect(speaker.line).toBe('l1.hunt');
    // The next one waits for its turn.
    speaker.say('l1.lock');
    await vi.advanceTimersByTimeAsync(6000);
    expect(voice.spoken).toEqual([
      { id: 'l1.captain', whole: false },
      { id: 'l1.hunt', whole: true },
      { id: 'l1.lock', whole: true },
    ]);
    expect(speaker.busy).toBe(false);
  });

  it('gives every subtitle its time when the voices are switched off', async () => {
    voice.muted = true;
    const shown: string[] = [];
    speaker.onLine = (_who, { cs }) => shown.push(cs);
    speaker.say('l1.captain');
    speaker.say('l1.captain2');
    await vi.advanceTimersByTimeAsync(2000);
    expect(shown).toHaveLength(1);
    expect(speaker.busy).toBe(true);
    await vi.advanceTimersByTimeAsync(12000);
    expect(shown).toHaveLength(2);
    expect(speaker.busy).toBe(false);
  });

  it('leaves out what is only chatter while somebody has more to say', async () => {
    voice.seconds = 10;
    speaker.say('l1.captain');
    await vi.advanceTimersByTimeAsync(1000);
    speaker.offer('l1.hunt');
    // A moment before the end it is worth waiting.
    await vi.advanceTimersByTimeAsync(7500);
    speaker.offer('l1.lock');
    speaker.offer('l1.captain2');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(voice.spoken.map(({ id }) => id)).toEqual(['l1.captain', 'l1.lock']);
    speaker.offer('l1.hunt');
    expect(speaker.line).toBe('l1.hunt');
  });

  it('tells a voice that has got stuck from a long one', async () => {
    voice.seconds = 10;
    speaker.say('l1.captain');
    await vi.advanceTimersByTimeAsync(9000);
    expect(speaker.stuck).toBe(false);
    voice.say = () => new Promise(() => undefined);
    await vi.advanceTimersByTimeAsync(3000);
    speaker.say('l1.hunt');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(speaker.stuck).toBe(false);
    await vi.advanceTimersByTimeAsync(8000);
    expect(speaker.stuck).toBe(true);
  });
});
