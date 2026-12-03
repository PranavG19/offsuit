// Renders the cards in compose.html to marketing/previews as a 1600x900 PNG plus a 2x JPEG.
// usage: node marketing/compose.mjs [card...]
import { _electron as electron } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib.mjs';

const NAMES = { hero: 'hero', verdict: 'feature-verdict', leaks: 'feature-leaks', drills: 'feature-drills', study: 'feature-equity-ranges', themes: 'feature-themes' };
const cards = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(NAMES);
const out = path.join(ROOT, 'marketing/previews');
fs.mkdirSync(out, { recursive: true });

// Render in the Electron the app already ships with, once at 2x. The 1600x900 PNG is that render
// scaled down, which keeps small text clean.
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const browser = await electron.launch({ args: [path.join(ROOT, 'marketing/shell.cjs'), 'compose.html', '1600', '900', '--no-sandbox', '--force-device-scale-factor=2'], env });
const page = await browser.firstWindow();
for (const card of cards) {
  await page.goto(`file://${path.join(ROOT, 'marketing/compose.html')}?card=${card}`);
  await page.waitForSelector('body[data-ready]');
  await page.waitForTimeout(300);
  const name = NAMES[card];
  await page.screenshot({ path: path.join(out, `${name}@2x.jpg`), type: 'jpeg', quality: 92 });
  const big = path.join(out, `.${name}.png`);
  await page.screenshot({ path: big });
  execFileSync('sips', ['-z', '900', '1600', big, '--out', path.join(out, `${name}.png`)], { stdio: 'ignore' });
  fs.unlinkSync(big);
  console.log('composed', name);
}
await browser.close();
