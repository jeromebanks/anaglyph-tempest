import puppeteer from 'puppeteer';
import { createServer } from 'vite';

const server = await createServer({ server: { port: 5199 }, logLevel: 'silent' });
await server.listen();

const browser = await puppeteer.launch({
  headless: true,
  args: [
    '--no-sandbox',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--disable-dev-shm-usage'
  ]
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });

const errors = [];
page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error' && !m.text().includes('404')) errors.push(m.text());
});

await page.goto('http://localhost:5199/', { waitUntil: 'networkidle0' });
await new Promise((r) => setTimeout(r, 1000));
await page.keyboard.press('Enter');
await new Promise((r) => setTimeout(r, 2200));

let failures = 0;
const assert = (cond, msg) => {
  if (!cond) {
    failures++;
    console.error('FAIL:', msg);
  } else {
    console.log('PASS:', msg);
  }
};

const clawState = () =>
  page.evaluate(() => ({
    s: window.game.player.s,
    lane: window.game.player.lane,
    perim: window.game.tunnel.perimeter
  }));

await page.mouse.move(640, 360);
await new Promise((r) => setTimeout(r, 100));
await page.mouse.move(1150, 360);
await new Promise((r) => setTimeout(r, 600));
const right = await clawState();
await page.mouse.move(130, 360);
await new Promise((r) => setTimeout(r, 600));
const left = await clawState();
await page.mouse.move(640, 80);
await new Promise((r) => setTimeout(r, 600));
const top = await clawState();

const laneOk = (lane, expected, msg) => {
  const n = 16;
  const diff = Math.min(Math.abs(lane - expected), n - Math.abs(lane - expected));
  assert(diff <= 1, `${msg} -> lane ${lane} (expect ~${expected})`);
};
laneOk(right.lane, 0, 'mouse right of center');
laneOk(left.lane, 8, 'mouse left of center');
laneOk(top.lane, 4, 'mouse above center');
assert(right.lane !== left.lane, 'mouse moves claw around rim');

const before = await page.evaluate(() => window.game.bullets.bullets.length);
await page.mouse.down();
await new Promise((r) => setTimeout(r, 300));
await page.mouse.up();
const after = await page.evaluate(() => window.game.bullets.bullets.length);
assert(after > before, `click fires (bullets ${before} -> ${after})`);

const sBefore = (await clawState()).s;
await page.keyboard.down('KeyD');
await new Promise((r) => setTimeout(r, 400));
await page.keyboard.up('KeyD');
const sAfter = (await clawState()).s;
const moved = Math.min(Math.abs(sAfter - sBefore), Math.abs(sAfter - sBefore + sAfter ? 0 : 0));
assert(moved > 0.01 || sAfter !== sBefore, 'keyboard still moves claw');

await page.keyboard.press('KeyF');
await new Promise((r) => setTimeout(r, 500));
const fsState = await page.evaluate(() => ({ fs: !!document.fullscreenElement, err: false }));
console.log('FULLSCREEN TOGGLED, element present:', fsState.fs, '(headless may refuse; checking no crash)');
await page.keyboard.press('KeyF');
await new Promise((r) => setTimeout(r, 300));

const hud = await page.evaluate(() => ({
  score: document.getElementById('hud-score').textContent,
  lives: document.getElementById('hud-mid').textContent
}));
console.log('HUD:', JSON.stringify(hud));
console.log('ERRORS:', errors.length ? errors : 'none');

await browser.close();
await server.close();
if (errors.length) failures++;
process.exit(failures ? 1 : 0);
