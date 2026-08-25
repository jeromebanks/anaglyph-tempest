import puppeteer from 'puppeteer';
import { createServer } from 'vite';

const outPrefix = process.argv[2] || '/tmp/opencode/tempest';
const soakSeconds = Number(process.argv[3] || 0);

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
await new Promise((r) => setTimeout(r, 1200));
await page.screenshot({ path: `${outPrefix}-attract.png` });

await page.keyboard.press('Enter');
await new Promise((r) => setTimeout(r, 2600));
await page.screenshot({ path: `${outPrefix}-early.png` });

if (soakSeconds > 0) {
  const deadline = Date.now() + soakSeconds * 1000;
  let toggle = false;
  while (Date.now() < deadline) {
    await page.keyboard.down(toggle ? 'KeyD' : 'KeyA');
    await page.keyboard.down('Space');
    await new Promise((r) => setTimeout(r, 420));
    await page.keyboard.up(toggle ? 'KeyD' : 'KeyA');
    await page.keyboard.up('Space');
    toggle = !toggle;
  }
  await page.keyboard.up('Space');
}

await new Promise((r) => setTimeout(r, 400));
const hud = await page.evaluate(() => ({
  score: document.getElementById('hud-score').textContent,
  lives: document.getElementById('hud-mid').textContent.length,
  level: document.getElementById('hud-right').textContent,
  msg: document.getElementById('msg-main').textContent
}));
console.log('HUD:', JSON.stringify(hud));
await page.screenshot({ path: `${outPrefix}-late.png` });

console.log('ERRORS:', errors.length ? errors : 'none');
await browser.close();
await server.close();
process.exit(errors.length ? 1 : 0);
