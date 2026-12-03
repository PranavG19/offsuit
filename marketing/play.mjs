// Builds marketing/profile.json by playing the real app: a few dozen hands with a loose, call-heavy
// policy, so the hand log, the leak tallies and the bankroll are the app's own output, not typed in.
// usage: node marketing/play.mjs [hands]
import fs from 'node:fs';
import path from 'node:path';
import { launch, settle, ROOT } from './lib.mjs';

const HANDS = Number(process.argv[2] ?? 36);
const { page, tid, userData, close } = await launch({ seed: 7 });
await tid('new-hand').click();

// A deterministic pseudo-random stream, so a rerun plays the same session.
let s = 0x2f6e2b1;
const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);

for (let h = 0; h < HANDS; h++) {
  let guard = 0;
  while ((await settle(page)) === 'hero' && guard++ < 12) {
    const street = await page.evaluate(() => document.querySelectorAll('[data-testid="board"] [data-testid="card"]').length);
    const canCheck = await tid('btn-check').isEnabled();
    const canCall = await tid('btn-call').isEnabled();
    const canRaise = await tid('btn-raise').isEnabled();
    const r = rnd();
    if (canCheck) {
      if (canRaise && r < 0.3) {
        await tid('preset-half').click();
        await tid('btn-raise').click();
      } else await tid('btn-check').click();
    } else if (street === 0) {
      if (canRaise && r < 0.3) await tid('btn-raise').click();
      else if (canCall && r < 0.8) await tid('btn-call').click();
      else await tid('btn-fold').click();
    } else if (canCall && r < 0.7) await tid('btn-call').click();
    else await tid('btn-fold').click();
    await page.waitForTimeout(80);
  }
  if (await tid('btn-rebuy').count()) await tid('btn-rebuy').click();
  else if (await tid('next-hand').count()) await tid('next-hand').click();
  else break;
}
await settle(page);
await page.waitForTimeout(500);
const state = JSON.parse(fs.readFileSync(path.join(userData, 'offsuit-state.json'), 'utf8'));
fs.writeFileSync(path.join(ROOT, 'marketing/profile.json'), JSON.stringify(state));
console.log(`hands ${state.hands.length}, bankroll ${state.bankroll}, leaks ${JSON.stringify(state.stats.leakCostBb)}`);
await close();
