// Captures the raw app screenshots the marketing cards are composed from.
// Every shot is the real app, driven through its own controls. Table scenes run a seeded deal on a
// fresh profile; the other screens load marketing/profile.json, itself produced by play.mjs. Nothing here edits the DOM.
// usage: node marketing/capture.mjs [scene...]
import fs from 'node:fs';
import path from 'node:path';
import { launch, settle, ROOT } from './lib.mjs';

const RAW = path.join(ROOT, 'marketing/raw');
fs.mkdirSync(RAW, { recursive: true });
const profile = JSON.parse(fs.readFileSync(path.join(ROOT, 'marketing/profile.json'), 'utf8'));
const only = process.argv.slice(2);

async function scene(name, opts, drive) {
  if (only.length && !only.includes(name)) return;
  const ctx = await launch(opts);
  try {
    await drive(ctx);
    await ctx.page.waitForTimeout(700);
    await ctx.page.screenshot({ path: path.join(RAW, `${name}.png`) });
    console.log('captured', name);
  } catch (err) {
    console.error('FAILED', name, String(err).split('\n')[0]);
    process.exitCode = 1;
  } finally {
    await ctx.close();
  }
}

/** Check when it is free, otherwise call. */
async function checkOrCall({ page, tid }) {
  if (await tid('btn-check').isEnabled()) await tid('btn-check').click();
  else await tid('btn-call').click();
  await page.waitForTimeout(150);
}
const boardSize = (page) => page.evaluate(() => document.querySelectorAll('[data-testid="board"] [data-testid="card"]').length);

/** Pocket kings flop top set on seed 67: the flop decision, facing a bet. */
async function kingsOnTheFlop(ctx) {
  await ctx.tid('new-hand').click();
  while ((await settle(ctx.page)) === 'hero' && (await boardSize(ctx.page)) < 3) await checkOrCall(ctx);
}

for (const theme of [null, 'dusk', 'library', 'obsidian']) {
  await scene(theme ? `table-${theme}` : 'table-live', { seed: 67, theme }, kingsOnTheFlop);
}

// The verdict on a river call: ace high pays off a bet it was not getting the price for (seed 186).
await scene('table-verdict', { seed: 186 }, async (ctx) => {
  await ctx.tid('new-hand').click();
  while ((await settle(ctx.page)) === 'hero') await checkOrCall(ctx);
});

// Coached mode on seed 170: commit to an action and a confidence first, then read the verdict sheet.
await scene('table-coached', { seed: 170 }, async (ctx) => {
  const { page, tid } = ctx;
  await tid('new-hand').click();
  await settle(page);
  await tid('coach-mode-toggle').click();
  for (let i = 0; i < 6 && (await settle(page)) === 'hero'; i++) {
    const street = await boardSize(page);
    // Commit to a check first; if the dock then shows there is a bet to face, change the commitment to a call.
    await tid('predict-check').click();
    await tid('confidence-sure').click();
    await page.waitForTimeout(150);
    const facing = !(await tid('btn-check').isEnabled());
    if (facing) await tid('predict-call').click();
    if (street === 4) await tid('reason-input').fill('Eights are still a pair and the bet is small');
    await page.waitForTimeout(150);
    await tid(facing ? 'btn-call' : 'btn-check').click();
    await page.waitForTimeout(400);
    if (await tid('coach-sheet').isVisible().catch(() => false)) {
      if (street === 4) return;
      await tid('coach-close').click().catch(() => {});
    }
  }
});

await scene('home', { seed: 7, profile }, async () => {});

await scene('leaks', { seed: 7, profile }, async ({ tid }) => {
  await tid('tab-train').click();
  await tid('tab-repair').click();
  await tid('repair-row').first().click();
});

await scene('leaks-queue', { seed: 7, profile }, async ({ tid }) => {
  await tid('tab-train').click();
  await tid('tab-repair').click();
});

await scene('drill-spot', { seed: 7, profile }, async ({ page, tid }) => {
  await tid('tab-train').click();
  await tid('puzzle-classify-rfi').click();
  await page.waitForTimeout(300);
});

await scene('drill-math', { seed: 7, profile }, async ({ tid }) => {
  await tid('tab-train').click();
  await tid('tab-drill').click();
});

await scene('drill-charts', { seed: 7, profile }, async ({ tid }) => {
  await tid('tab-train').click();
  await tid('tab-charts').click();
});

await scene('lessons', { seed: 7, profile }, async ({ tid }) => {
  await tid('tab-learn').click();
});

await scene('lesson', { seed: 7, profile }, async ({ page, tid }) => {
  await tid('tab-learn').click();
  await page.locator('[data-testid="lesson-row"]').filter({ has: page.getByText('Pot odds as a price', { exact: true }) }).click();
});

await scene('charts', { seed: 7, profile }, async ({ page, tid }) => {
  await tid('tab-study').click();
  await page.locator('[data-testid="catalog-item"]', { hasText: 'BTN' }).first().click();
});

// Ace-king of hearts on a queen-high two-heart flop, against a tight continuing range.
const VILLAIN_RANGE = ['AA', 'KK', 'QQ', 'JJ', 'TT', '99', 'AKs', 'AQs', 'AJs', 'KQs', 'QJs', 'QTs', 'AKo', 'AQo', 'KQo'];
await scene('equity', { seed: 7, profile }, async ({ page, tid }) => {
  await tid('tab-study').click();
  await tid('tab-equity').click();
  await tid('equity-hero-input').fill('Ah Kh');
  await tid('equity-board-input').fill('Qh 7h 2c');
  await tid('equity-mode-range').click();
  for (const combo of VILLAIN_RANGE) await page.locator(`[data-testid="equity-range-cell"][data-combo="${combo}"]`).click();
  await tid('equity-calculate').click();
  await page.waitForTimeout(1500);
});

// A button opening range, painted cell by cell and saved.
const R = 'AKQJT98765432';
const BTN_OPEN = [];
for (let i = 0; i < 13; i++) {
  for (let j = 0; j < 13; j++) {
    const pair = i === j;
    const suited = i < j;
    const hi = Math.min(i, j);
    const lo = Math.max(i, j);
    const combo = pair ? R[i] + R[i] : R[hi] + R[lo] + (suited ? 's' : 'o');
    const gap = lo - hi;
    const keep = pair || (suited ? hi <= 2 || gap <= 2 || (hi <= 4 && lo <= 9) : hi === 0 ? lo <= 8 : hi <= 3 && lo <= 5);
    if (keep) BTN_OPEN.push(combo);
  }
}
await scene('ranges', { seed: 7, profile }, async ({ page, tid }) => {
  await tid('tab-study').click();
  await tid('tab-ranges').click();
  for (const [name, combos] of [['CO open', BTN_OPEN.filter((_, i) => i % 3 !== 2)], ['BTN open', BTN_OPEN]]) {
    await tid('range-editor-clear').click();
    for (const combo of combos) await page.locator(`[data-testid="range-editor-cell"][data-combo="${combo}"]`).click();
    await tid('range-editor-name').fill(name);
    await tid('range-editor-save').click();
    await page.waitForTimeout(200);
  }
});

await scene('progress', { seed: 7, profile }, async ({ tid }) => {
  await tid('tab-progress').click();
});

await scene('hands', { seed: 7, profile }, async ({ tid }) => {
  await tid('tab-progress').click();
  await tid('tab-hands').click();
});

await scene('review', { seed: 7, profile }, async ({ page, tid }) => {
  await tid('tab-progress').click();
  await tid('tab-hands').click();
  await tid('open-review').click();
  await page.locator('[data-testid="review-hand-row"]').nth(2).click();
});

await scene('settings', { seed: 7, profile }, async ({ tid }) => {
  await tid('tab-settings').click();
});
