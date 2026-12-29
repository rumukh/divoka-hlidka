/**
 * Takes the pictures of everything in the wardrobe of world 2 from the models of the game and writes them to public/img.
 *   node tools/post-wares.mjs [--base http://127.0.0.1:4340] [--only post-hat-beret,post-fur-lynx] [--out public/img]
 * Needs the development server (`npx vite`). To be run again when a thing in squirrel.glb has changed.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { openBrowser, option, ready } from './common.mjs';

const base = option('base', 'http://127.0.0.1:4340');
const only = option('only', '').split(',').filter(Boolean);
const out = option('out', 'public/img');
mkdirSync(out, { recursive: true });

const browser = await openBrowser();
const page = await browser.newPage({ viewport: { width: 768, height: 768 } });
// Nobody else may reload the page while it works.
await page.routeWebSocket(/./, () => {});
page.on('pageerror', (e) => {
  console.log('PROBLEM', e.message);
  process.exitCode = 1;
});
await page.goto(`${base}/post-menus.html?wares`, { timeout: 180000 });
await ready(page);
const files = (await page.evaluate(() => window.wares.map(({ file }) => file))).filter((file) => only.length === 0 || only.includes(file));
let bytes = 0;
for (const file of files) {
  const url = await page.evaluate((name) => window.photograph(name), file);
  const data = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  bytes += data.length;
  writeFileSync(resolve(out, `${file}.webp`), data);
}
console.log(`${files.length} pictures, ${Math.round(bytes / 1024)} KB`);
await browser.close();
