/**
 * Presses every key of the number pad with a real mouse and a real finger (not by script), so that
 * anything lying over a key is noticed. Then types the right answer the same way. Real keyboards follow:
 * the number row of an English and of a Czech one (which has letters there), and the number block. A gamepad
 * goes from key to key, gives two wrong numbers, and then follows the keys that shine after the solution.
 *   node tools/pad.mjs [--worlds 1,2] [--kinds mouse,gamepad] [--base http://127.0.0.1:4342/?debug]
 * Needs the same preview server as tools/tour.mjs.
 */
import { address, enter, launch, openBrowser, option, ready, save } from './common.mjs';

const KINDS = [['mouse', 1280, 720], ['mouse', 1920, 1080], ['touch', 1280, 720], ['touch', 1024, 768], ['gamepad', 1280, 720], ['gamepad', 844, 390], ['english', 1280, 720], ['czech', 1280, 720], ['block', 1280, 720]];
const only = option('kinds', '').split(',').filter(Boolean);
const browser = await openBrowser();
let bad = 0;
const fail = (text) => {
  bad++;
  console.log('PROBLEM', text);
};

/** On to the next number lock. The test bots go there without drawing. */
async function toLock(page, world) {
  if (world === 1) {
    await launch(page, 'cave');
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
      window.lock = { sitter: flight, hud: run.hud };
    });
    return;
  }
  await page.evaluate(() => void window.game.post.launchRound('oak'));
  await page.waitForFunction(() => window.game.post?.run && !window.game.post.busy, null, { timeout: 180000 });
  await page.evaluate(() => {
    const { round, hud } = window.game.post.run;
    round.source.lessonDue = () => undefined;
    const bot = new window.RoundBot(round, { think: 0.1 });
    while (round.challenge?.task.mechanic !== 'lock' && !round.finished) {
      if (round.challenge?.reading) round.pageRead();
      bot.step();
    }
    window.lock = { sitter: round, hud };
  });
}

async function check(world, kind, width, height) {
  const where = `world ${world}, ${kind} ${width}x${height}`;
  const before = bad;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: kind === 'touch' });
  const page = await context.newPage();
  page.on('pageerror', (e) => fail(`${where}: ${String(e.stack ?? e).slice(0, 600)}`));
  await page.addInitScript(() => {
    window.pad = { index: 0, id: 'Made up', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.pads = [];
    // Some speakerphones call themselves gamepads.
    const phone = { index: 1, id: 'Speakerphone', mapping: '', connected: true, axes: [], buttons: Array.from({ length: 7 }, () => ({ pressed: true, value: 1 })) };
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [phone, ...window.pads] });
    const frames = (n) => new Promise((r) => {
      const step = () => (n-- > 0 ? requestAnimationFrame(step) : r());
      step();
    });
    window.press = async (index) => {
      window.pad.buttons[index].pressed = true;
      await frames(2);
      window.pad.buttons[index].pressed = false;
      await frames(2);
    };
  });
  await enter(page, address());
  await page.evaluate((to) => (window.game.saves.pilot.world = to), world);
  await save(page, { quality: 'low' });
  await page.reload({ timeout: 180000 });
  await ready(page);
  if (kind === 'gamepad') await page.evaluate(() => (window.pads = [window.pad]));
  // Whoever plays with a gamepad has used it before the lock comes.
  if (kind === 'gamepad') await page.evaluate(() => window.press(13));
  await toLock(page, world);
  await page.waitForTimeout(2200);
  // The device in use decides which buttons are on the screen.
  if (kind === 'mouse') {
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.move(width / 2 + 40, height / 2 + 20);
  } else if (kind === 'touch') await page.touchscreen.tap(width * 0.3, height * 0.6);
  await page.waitForTimeout(700);
  const look = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.pad .keys button')].map((k) => {
        const r = k.getBoundingClientRect();
        const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
        const style = getComputedStyle(k);
        return {
          label: k.getAttribute('aria-label'),
          x,
          y,
          seen: k.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && k.contains(document.elementFromPoint(x, y)),
          chosen: k === document.activeElement,
          marked: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0,
          shines: k.classList.contains('next'),
        };
      }),
    );
  const keys = await look();
  if (keys.length !== 12) fail(`${where}: ${keys.length} keys instead of 12`);
  const unseen = keys.filter((k) => !k.seen).map((k) => k.label);
  if (unseen.length > 0) fail(`${where}: nobody can see ${unseen.join(' ')}`);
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
  /** From key to key with the cross, then A. */
  const go = async (key) => {
    for (let i = 0; i < 9; i++) {
      const now = (await look()).find((k) => k.chosen);
      if (now && !now.marked) fail(`${where}: ${now.label} is chosen, but not marked`);
      if (now?.label === key.label) return page.evaluate(() => window.press(0));
      const button = !now ? 15 : Math.abs(key.y - now.y) > 5 ? (key.y > now.y ? 13 : 12) : key.x > now.x ? 15 : 14;
      await page.evaluate((b) => window.press(b), button);
    }
    return fail(`${where}: no way to ${key.label}`);
  };
  const press = async (key) => {
    if (kind === 'mouse') await page.mouse.click(key.x, key.y);
    else if (kind === 'touch') await page.touchscreen.tap(key.x, key.y);
    else if (kind === 'gamepad') await go(key);
    else await type(key === keys[5] ? 'Backspace' : key === keys[11] ? 'Enter' : key.label);
    await page.waitForTimeout(130);
  };
  const value = () => page.evaluate(() => window.lock.hud.board.pad?.value ?? null);
  const erase = keys[5];
  const ok = keys[11];
  for (const key of keys.filter((k) => /^\d$/.test(k.label))) {
    await press(key);
    const shown = await value();
    if (shown !== key.label) fail(`${where}: key ${key.label} gave "${shown}"`);
    await press(erase);
    if ((await value()) !== '') fail(`${where}: erasing after ${key.label} left "${await value()}"`);
  }
  const { answer, solved } = await page.evaluate(() => ({ answer: String(window.lock.sitter.challenge.task.answer), solved: window.lock.sitter.answers }));
  const enterNumber = async (number) => {
    for (const digit of String(number)) await press(keys.find((k) => k.label === digit));
    await press(ok);
  };
  await enterNumber(Number(answer) + 1);
  if ((await value()) !== '') fail(`${where}: a wrong number stays on the display ("${await value()}")`);
  if (kind === 'gamepad') {
    if ((await look()).some((k) => k.shines)) fail(`${where}: a key shines before the solution`);
    await enterNumber(Number(answer) + 2);
    // The way out for everybody who is stuck: the keys that shine lead to the right number, also after one more slip.
    await press(keys.find((k) => k.label === (answer.startsWith('9') ? '8' : '9')));
    for (let i = 0; i < answer.length + 2; i++) {
      const next = (await look()).filter((k) => k.shines);
      if (next.length !== 1) {
        fail(`${where}: ${next.length} keys shine after the solution, the display shows "${await value()}"`);
        break;
      }
      await press(next[0]);
    }
  } else {
    // The right number without any pause: no digit may get lost.
    for (const digit of answer) await press(keys.find((k) => k.label === digit));
    if ((await value()) !== answer) fail(`${where}: ${answer} typed right after a wrong number, but the display shows "${await value()}"`);
    await press(ok);
  }
  await page.waitForTimeout(500);
  const answers = await page.evaluate(() => window.lock.sitter.answers);
  if (answers !== solved + 1) fail(`${where}: the right answer ${answer} was not accepted (${answers} instead of ${solved + 1})`);
  if (kind === 'gamepad') {
    // It falls asleep after a while without a press. Nobody can play then.
    await page.evaluate(() => {
      window.pads = [];
      dispatchEvent(Object.assign(new Event('gamepaddisconnected'), { gamepad: window.pad }));
    });
    await page.waitForTimeout(400);
    if (!(await page.evaluate(() => window.game.paused || !!window.game.post?.run?.paused))) fail(`${where}: no pause when the gamepad falls asleep`);
  }
  if (bad === before) console.log(`${where}: 10 digits, erase and OK pressed, answer ${answer} ${kind === 'gamepad' ? 'found by the keys that shine' : 'typed right after a wrong one'}`);
  await context.close();
}

for (const world of option('worlds', '1,2').split(',').map(Number)) for (const [kind, width, height] of KINDS) if (only.length === 0 || only.includes(kind)) await check(world, kind, width, height);
console.log(`problems: ${bad}`);
await browser.close();
process.exitCode = bad > 0 ? 1 : 0;
