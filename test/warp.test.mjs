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
await new Promise((r) => setTimeout(r, 800));
await page.keyboard.press('Enter');
await new Promise((r) => setTimeout(r, 2300));

let failures = 0;
const assert = (cond, msg) => {
  if (!cond) {
    failures++;
    console.error('FAIL:', msg);
  } else {
    console.log('PASS:', msg);
  }
};

const snap = () =>
  page.evaluate(() => ({
    state: window.game.state,
    phase: window.game.warpPhase,
    level: window.game.level,
    shape: window.game.currentShapeName,
    clawZ: window.game.player.mesh.position.z,
    webZ: window.game.tunnel.group.position.z,
    stars: window.game.stars.visible
  }));

await page.evaluate(() => {
  window.game.spawned = window.game.quota;
  window.game.enemies.clear();
});
await new Promise((r) => setTimeout(r, 400));
let s = await snap();
assert(s.state === 'warp' && s.phase === 0, `warp started (state=${s.state} phase=${s.phase})`);
assert(s.clawZ < -1, `claw launching into tunnel (z=${s.clawZ.toFixed(2)})`);
await page.screenshot({ path: '/tmp/opencode/warp-launch.png' });

await new Promise((r) => setTimeout(r, 1100));
s = await snap();
assert(s.phase === 1, `phase 1 starfield (phase=${s.phase})`);
assert(s.stars === true, 'stars visible');
assert(s.webZ > 0.5, `old web flying past camera (z=${s.webZ.toFixed(2)})`);
await page.screenshot({ path: '/tmp/opencode/warp-stars.png' });

await new Promise((r) => setTimeout(r, 1400));
s = await snap();
assert(s.phase === 2, `phase 2 approach (phase=${s.phase})`);
assert(s.level === 2 && s.shape === 'SQUARE', `next level built (lvl ${s.level} ${s.shape})`);
assert(s.webZ < -5, `new web rushing in from deep (z=${s.webZ.toFixed(1)})`);
await page.screenshot({ path: '/tmp/opencode/warp-arrive.png' });

await new Promise((r) => setTimeout(r, 2000));
s = await snap();
assert(s.state === 'playing', `warp completed (state=${s.state})`);
assert(s.level === 2, `level 2 active`);
assert(Math.abs(s.webZ) < 0.001, `web settled (z=${s.webZ})`);
assert(Math.abs(s.clawZ - 0.02) < 0.001, `claw landed on rim (z=${s.clawZ})`);
assert(s.stars === false, 'stars hidden after warp');

const hud = await page.evaluate(() => ({
  lvl: document.getElementById('hud-right').textContent,
  score: document.getElementById('hud-score').textContent
}));
console.log('HUD:', JSON.stringify(hud));
console.log('ERRORS:', errors.length ? errors : 'none');

await browser.close();
await server.close();
if (errors.length) failures++;
process.exit(failures ? 1 : 0);
