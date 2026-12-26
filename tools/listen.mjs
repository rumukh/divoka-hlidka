/**
 * Records what comes out of the loudspeaker while the bot plays, and measures it: does it clip, how loud
 * is it, and how far do the voices stand above music and effects? Writes a WAV file for each level and a
 * list of the spoken lines with their times (for a speech recogniser, or for your own ears).
 *   node tools/listen.mjs [prefix] [--levels cave,pond] [--seconds 150]
 * Needs the same preview server as tools/tour.mjs.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const prefix = args[0]?.startsWith('--') || !args[0] ? 'listen' : args[0];
const levels = option('levels', 'cave,pond,town,storm').split(',');
const seconds = Number(option('seconds', '150'));
mkdirSync('.captures', { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('[pageerror]', String(e.stack ?? e).slice(0, 600)));
// Whatever goes to the loudspeaker can be tapped here.
await page.addInitScript(() => {
  const connect = AudioNode.prototype.connect;
  window.outputs = [];
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode) window.outputs.push(this);
    return connect.call(this, to, ...rest);
  };
});
await page.goto(option('base', 'http://127.0.0.1:4342/?debug'), { timeout: 180000 });
const ready = () => page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
await ready();
await page.fill('input[type=text]', 'Blesk');
await page.keyboard.press('Enter');
await page.waitForTimeout(500);
await page.evaluate(() => {
  const p = window.game.saves.pilot;
  p.seen.push('intro');
  const done = { plays: 1, best: 1, medal: 1, gems: 0 };
  p.levels = { cave: { ...done }, pond: { ...done }, town: { ...done } };
  window.game.saves.save();
});
await page.reload();
await ready();
await page.mouse.click(700, 60);
await page.waitForTimeout(800);

/** Runs in the page: recorders for the mix and for each bus, and the bot at the controls. */
async function install() {
  const { game, Bot } = window;
  const { sound } = game;
  const c = sound.context;
  const code = `registerProcessor('tape', class extends AudioWorkletProcessor {
    process(inputs) {
      const input = inputs[0];
      const n = 128;
      const out = new Float32Array(n * 2);
      if (input.length) { out.set(input[0], 0); out.set(input[1] ?? input[0], n); }
      this.port.postMessage(out, [out.buffer]);
      return true;
    }
  });`;
  await c.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  const tapes = {};
  const tape = (name, node) => {
    const recorder = new AudioWorkletNode(c, 'tape', { numberOfOutputs: 0 });
    tapes[name] = [];
    recorder.port.onmessage = (e) => window.recording && tapes[name].push(e.data);
    node.connect(recorder);
  };
  tape('mix', window.outputs[0]);
  tape('music', sound.duck);
  tape('sfx', sound.sfxBus);
  tape('voice', sound.voiceBus);
  window.tapes = tapes;
  window.lines = [];
  const say = sound.say.bind(sound);
  sound.say = (id) => {
    if (window.recording) window.lines.push({ id, at: +((tapes.mix.length * 128) / c.sampleRate).toFixed(2) });
    return say(id);
  };
  // The bot steers through the real game loop.
  let bot = null;
  let plan = { x: 0, y: 0 };
  let flown = null;
  game.input.steer = () => {
    const { run } = game;
    if (!run) return { x: 0, y: 0 };
    if (flown !== run) {
      flown = run;
      bot = new Bot(run.flight, { think: 4, accuracy: 0.7 });
    }
    plan = bot.next(1 / 60);
    return { x: plan.x, y: plan.y };
  };
  const take = game.input.take.bind(game.input);
  game.input.take = (action) => take(action) || !!plan[action];
  setInterval(() => document.querySelector('.lesson .btn.gold')?.click(), 1500);
  return { state: c.state, rate: c.sampleRate, outputs: window.outputs.length };
}
console.log(JSON.stringify(await page.evaluate(install)));

const db = (v) => (v > 0 ? (20 * Math.log10(v)).toFixed(1) : '-inf');
for (const level of levels) {
  await page.evaluate((id) => {
    window.game.launch(id);
  }, level);
  await page.waitForFunction((id) => window.game.run?.id === id && !window.game.busy, level, { timeout: 120000 });
  await page.evaluate(() => {
    for (const list of Object.values(window.tapes)) list.length = 0;
    window.lines.length = 0;
    window.recording = true;
  });
  await page.waitForTimeout(seconds * 1000);
  const result = await page.evaluate(async () => {
    window.recording = false;
    const { tapes, lines } = window;
    const rate = window.game.sound.context.sampleRate;
    const join = (list) => {
      const left = new Float32Array(list.length * 128);
      const right = new Float32Array(list.length * 128);
      list.forEach((block, i) => {
        left.set(block.subarray(0, 128), i * 128);
        right.set(block.subarray(128), i * 128);
      });
      return [left, right];
    };
    const all = Object.fromEntries(Object.entries(tapes).map(([name, list]) => [name, join(list)]));
    // Loudness of short pieces.
    const piece = Math.round(rate * 0.1);
    const levels = {};
    for (const [name, [l, r]] of Object.entries(all)) {
      const out = [];
      for (let i = 0; i + piece <= l.length; i += piece) {
        let sum = 0;
        for (let k = i; k < i + piece; k++) sum += l[k] * l[k] + r[k] * r[k];
        out.push(Math.sqrt(sum / piece / 2));
      }
      levels[name] = out;
    }
    let peak = 0;
    let over = 0;
    for (const channel of all.mix) for (const v of channel) {
      const a = Math.abs(v);
      if (a > peak) peak = a;
      if (a >= 1) over++;
    }
    const [l, r] = all.mix;
    const pcm = new Int16Array(l.length * 2);
    for (let i = 0; i < l.length; i++) {
      pcm[i * 2] = Math.max(-1, Math.min(1, l[i])) * 32767;
      pcm[i * 2 + 1] = Math.max(-1, Math.min(1, r[i])) * 32767;
    }
    const url = await new Promise((done) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result);
      reader.readAsDataURL(new Blob([pcm.buffer]));
    });
    return { rate, peak, over, levels, lines, pcm: url.slice(url.indexOf(',') + 1) };
  });
  const data = Buffer.from(result.pcm, 'base64');
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(result.rate, 24);
  head.writeUInt32LE(result.rate * 4, 28);
  head.writeUInt16LE(4, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  writeFileSync(resolve('.captures', `${prefix}-${level}.wav`), Buffer.concat([head, data]));
  writeFileSync(resolve('.captures', `${prefix}-${level}.json`), JSON.stringify(result.lines, null, 1));
  const { voice, music, sfx } = result.levels;
  const mean = (list) => Math.sqrt(list.reduce((s, v) => s + v * v, 0) / Math.max(1, list.length));
  const spoken = voice.map((v, i) => i).filter((i) => voice[i] > 0.02);
  const silent = voice.map((v, i) => i).filter((i) => voice[i] < 0.001);
  const pick = (list, where) => where.map((i) => list[i] ?? 0);
  const above = db(mean(pick(voice, spoken)) / mean(pick(music, spoken).map((v, i) => Math.hypot(v, pick(sfx, spoken)[i]))));
  // The hardest moments: single pieces of speech with a loud background.
  const buried = spoken.filter((i) => voice[i] < Math.hypot(music[i] ?? 0, sfx[i] ?? 0) * 1.4).length;
  console.log(`\n${level}: ${(result.levels.mix.length / 10).toFixed(0)} s, ${result.lines.length} lines, peak ${db(result.peak)} dBFS, ${result.over} samples at full scale`);
  console.log(`   music ${db(mean(pick(music, silent)))} dB, under a voice ${db(mean(pick(music, spoken)))} dB; effects ${db(mean(sfx))} dB; voice ${db(mean(pick(voice, spoken)))} dB`);
  console.log(`   the voice stands ${above} dB above everything else; ${((100 * buried) / Math.max(1, spoken.length)).toFixed(0)} % of the spoken time it does not stand out (less than 3 dB)`);
}
await browser.close();
