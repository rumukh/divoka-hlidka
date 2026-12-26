/**
 * Presses every key of the number pad with a real mouse and a real finger (not by script), so that
 * anything lying over a key is noticed. Then types the right answer the same way. Real keyboards follow:
 * the number row of an English and of a Czech one (which has letters there), and the number block.
 *   node tools/pad.mjs [--base http://127.0.0.1:4342/?debug]
 * Needs the same preview server as tools/tour.mjs.
 */
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://127.0.0.1:4342/?debug';
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'],
});
let bad = 0;
const fail = (text) => {
  bad++;
  console.log('PROBLEM', text);
};
for (const [kind, width, height] of [['mouse', 1280, 720], ['mouse', 1920, 1080], ['touch', 1280, 720], ['touch', 1024, 768], ['english', 1280, 720], ['czech', 1280, 720], ['block', 1280, 720]]) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: kind === 'touch' });
  const page = await context.newPage();
  page.on('pageerror', (e) => fail(String(e.stack ?? e).slice(0, 600)));
  const ready = () => page.waitForFunction(() => window.__ready === true, null, { timeout: 300000 });
  await page.goto(base, { timeout: 180000 });
  await ready();
  await page.fill('input[type=text]', 'Blesk');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const p = window.game.saves.pilot;
    p.settings.quality = 'low';
    p.seen.push('intro');
    window.game.saves.save();
  });
  await page.reload({ timeout: 180000 });
  await ready();
  await page.evaluate(() => {
    window.game.launch('cave');
  });
  await page.waitForFunction(() => window.game.run && !window.game.busy, null, { timeout: 300000 });
  await page.evaluate(() => {
    const { game, Bot } = window;
    const { run } = game;
    const { flight } = run;
    flight.source.lessonDue = () => undefined;
    const bot = new Bot(flight, { think: 0.1 });
    while (flight.challenge?.task.mechanic !== 'lock' && !flight.finished) {
      flight.step(bot.next(1 / 60));
      for (const e of flight.events.splice(0)) game.event(run, e);
    }
  });
  await page.waitForTimeout(2200);
  // The device in use decides which buttons are on the screen.
  if (kind === 'mouse') {
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.move(width / 2 + 40, height / 2 + 20);
  } else if (kind === 'touch') await page.touchscreen.tap(width * 0.3, height * 0.6);
  await page.waitForTimeout(700);
  const keys = await page.evaluate(() =>
    [...document.querySelectorAll('.pad .keys button')].map((k) => {
      const r = k.getBoundingClientRect();
      return { label: k.getAttribute('aria-label'), x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }),
  );
  if (keys.length !== 12) fail(`${kind} ${width}x${height}: ${keys.length} keys instead of 12`);
  const cdp = await context.newCDPSession(page);
  /** A real press of the key at this place, with the character that the keyboard has there. */
  const type = async (label) => {
    const digit = /^\d$/.test(label);
    const code = digit ? `${kind === 'block' ? 'Numpad' : 'Digit'}${label}` : label;
    const key = digit && kind === 'czech' ? 'é+ěščřžýáí'[Number(label)] : label;
    const windowsVirtualKeyCode = digit ? (kind === 'block' ? 96 : 48) + Number(label) : { Backspace: 8, Enter: 13 }[label];
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode, ...(digit ? { text: key } : {}) });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode });
  };
  const press = async (key) => {
    if (kind === 'mouse') await page.mouse.click(key.x, key.y);
    else if (kind === 'touch') await page.touchscreen.tap(key.x, key.y);
    else await type(key === keys[5] ? 'Backspace' : key === keys[11] ? 'Enter' : key.label);
    await page.waitForTimeout(130);
  };
  const value = () => page.evaluate(() => window.game.run.hud.pad?.value ?? null);
  const erase = keys[5];
  const ok = keys[11];
  for (const key of keys.filter((k) => /^\d$/.test(k.label))) {
    await press(key);
    const shown = await value();
    if (shown !== key.label) fail(`${kind} ${width}x${height}: key ${key.label} gave "${shown}"`);
    await press(erase);
    if ((await value()) !== '') fail(`${kind} ${width}x${height}: erasing after ${key.label} left "${await value()}"`);
  }
  const answer = await page.evaluate(() => String(window.game.run.flight.challenge.task.answer));
  // A wrong number first, and then the right one without any pause: no digit may get lost.
  for (const digit of String(Number(answer) + 1)) await press(keys.find((k) => k.label === digit));
  await press(ok);
  if ((await value()) !== '') fail(`${kind} ${width}x${height}: a wrong number stays on the display ("${await value()}")`);
  for (const digit of answer) await press(keys.find((k) => k.label === digit));
  if ((await value()) !== answer) fail(`${kind} ${width}x${height}: ${answer} typed right after a wrong number, but the display shows "${await value()}"`);
  await press(ok);
  await page.waitForTimeout(500);
  const state = await page.evaluate(() => ({ answers: window.game.run.flight.answers }));
  if (state.answers !== 6) fail(`${kind} ${width}x${height}: the right answer ${answer} was not accepted (${JSON.stringify(state)})`);
  console.log(`${kind} ${width}x${height}: 10 digits, erase and OK pressed, answer ${answer} typed right after a wrong one`);
  await context.close();
}
console.log(`problems: ${bad}`);
await browser.close();
process.exitCode = bad > 0 ? 1 : 0;
