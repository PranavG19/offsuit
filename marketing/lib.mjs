// Shared launcher for the marketing capture scripts: the built app, hidden, on a throwaway profile.
import { _electron as electron } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '..');

export async function launch({ seed = 42, profile = null, theme = null, width = 1280, height = 800 } = {}) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'offsuit-shots-'));
  if (profile) fs.writeFileSync(path.join(userData, 'offsuit-state.json'), JSON.stringify(profile));
  if (theme) fs.writeFileSync(path.join(userData, 'offsuit-settings.json'), JSON.stringify({ theme }));
  const env = { ...process.env, OFFSUIT_E2E: '1', OFFSUIT_E2E_HIDDEN: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({
    args: [path.join(ROOT, 'dist/main/main.js'), `--seed=${seed}`, `--user-data-dir=${userData}`, '--no-sandbox', '--force-device-scale-factor=2'],
    cwd: ROOT,
    env,
  });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setContentSize(size.width, size.height), { width, height });
  await page.waitForTimeout(400);
  const tid = (id) => page.locator(`[data-testid="${id}"]`);
  return { app, page, tid, userData, close: () => app.close().catch(() => {}) };
}

/** Wait until it is the hero's turn or the hand is over. Returns 'hero' or 'handover'. */
export async function settle(page) {
  await page.waitForFunction(() => {
    const a = document.querySelector('[data-testid="table-screen"]')?.dataset.awaiting;
    return a === 'hero' || a === 'handover';
  }, null, { timeout: 30000 });
  return page.evaluate(() => document.querySelector('[data-testid="table-screen"]').dataset.awaiting);
}
