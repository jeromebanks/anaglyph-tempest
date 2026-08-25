import puppeteer from 'puppeteer';
import { PNG } from 'pngjs';
import { createServer } from 'vite';

function analyzePng(buf) {
  const png = PNG.sync.read(buf);
  const d = png.data;
  let lit = 0;
  let redOnly = 0;
  let cyanOnly = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    if (r + g + b > 30) lit++;
    if (r > 40 && g < 25 && b < 25) redOnly++;
    if (r < 25 && (g > 40 || b > 40)) cyanOnly++;
  }
  return { total: png.width * png.height, lit, redOnly, cyanOnly };
}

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
const warnings = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
  else if (m.type() === 'warning') warnings.push(m.text());
});
page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`));

await page.goto('http://localhost:5199/', { waitUntil: 'networkidle0' });
await new Promise((r) => setTimeout(r, 1500));

const info = await page.evaluate(() => {
  const canvas = document.querySelector('#app canvas');
  return {
    hasCanvas: !!canvas,
    canvasSize: canvas ? `${canvas.width}x${canvas.height}` : null,
    title: document.getElementById('msg-main')?.textContent
  };
});
console.log('BOOT:', JSON.stringify(info));

const gl = await page.evaluate(() => {
  const c = document.querySelector('#app canvas');
  const g = c.getContext('webgl2') || c.getContext('webgl');
  return g ? 'context-ok' : 'context-null';
});
console.log('GL:', gl);

await page.keyboard.press('Enter');
await new Promise((r) => setTimeout(r, 2200));
const lvl = await page.evaluate(() => ({
  state1: document.getElementById('hud-right').textContent,
  score: document.getElementById('hud-score').textContent
}));
console.log('AFTER ENTER:', JSON.stringify(lvl));

for (const key of ['KeyD', 'KeyD', 'Space']) {
  await page.keyboard.down(key);
  await new Promise((r) => setTimeout(r, 250));
  await page.keyboard.up(key);
}
await page.keyboard.press('KeyZ');
await new Promise((r) => setTimeout(r, 1200));
await page.keyboard.press('KeyP');
await new Promise((r) => setTimeout(r, 300));
await page.keyboard.press('KeyP');
await new Promise((r) => setTimeout(r, 800));
await page.keyboard.press('KeyM');
await new Promise((r) => setTimeout(r, 500));

const shot = await page.screenshot({ encoding: 'base64' });
const pixels = analyzePng(Buffer.from(shot, 'base64'));
console.log('PIXELS:', JSON.stringify(pixels));
console.log('ANAGLYPH CHANNELS:', pixels.redOnly > 50 && pixels.cyanOnly > 50 ? 'RED+CYAN PRESENT' : 'SUSPICIOUS');

console.log('CONSOLE ERRORS:', errors.length ? errors : 'none');
if (warnings.length) console.log('WARNINGS:', warnings.slice(0, 5));

await browser.close();
await server.close();
process.exit(errors.length ? 1 : 0);
