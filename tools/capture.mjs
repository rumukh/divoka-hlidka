/**
 * Renders pages of the running dev server on the real GPU and saves pictures.
 *
 *   node tools/capture.mjs <out-name> "<path>" [<out-name> "<path>" ...] [--size 1280x720]
 *
 * A page is ready when `window.__ready` is true. Pictures go to .captures/<out-name>.png.
 * Console errors and shader errors are printed.
 */
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
let size = [1280, 720];
let base = 'http://127.0.0.1:4340/';
const jobs = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--size') size = args[++i].split('x').map(Number);
  else if (args[i] === '--base') base = args[++i];
  else jobs.push({ name: args[i], path: args[++i] });
}

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } });
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning' || m.type() === 'info') console.log(`[${m.type()}]`, m.text().slice(0, 1800));
});
// Whoever edits a file meanwhile must not make the page load anew: the dev server cannot reach it.
await page.routeWebSocket(/./, () => {});
let broken = false;
page.on('pageerror', (e) => {
  broken = true;
  console.log('[pageerror]', String(e.stack ?? e).slice(0, 1200));
});
for (const job of jobs) {
  const out = resolve('.captures', `${job.name}.png`);
  mkdirSync(dirname(out), { recursive: true });
  broken = false;
  await page.goto(new URL(job.path, base).href, { waitUntil: 'load', timeout: 180000 });
  // After an error nothing will become ready any more.
  let ready = false;
  for (let i = 0; i < 1500 && !ready && !broken; i++) {
    ready = await page.evaluate(() => window.__ready === true);
    if (!ready) await page.waitForTimeout(200);
  }
  if (!ready) console.log('NOT READY', job.path);
  await page.waitForTimeout(120);
  await page.screenshot({ path: out });
  console.log('saved', out);
}
await browser.close();
