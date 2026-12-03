import { test, expect } from '@playwright/test';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { launchApp, goTo } from './helpers.js';

/**
 * The shell: every destination opens, Settings says what it does, a theme choice survives a restart,
 * and the network seal cancels a request the page tries to make.
 */

test('every section and sub-section opens its screen', async () => {
  const { page, close } = await launchApp();
  try {
    const stops: [readonly string[], string][] = [
      [['tab-home'], 'home-screen'],
      [['tab-play'], 'play-screen'],
      [['tab-learn'], 'lesson-screen'],
      [['tab-train'], 'train-screen'],
      [['tab-study'], 'chart-bank-screen'],
      [['tab-study', 'tab-equity'], 'equity-screen'],
      [['tab-study', 'tab-ranges'], 'range-editor-screen'],
      [['tab-progress'], 'progress-screen'],
      [['tab-progress', 'tab-hands'], 'profile-screen'],
      [['tab-settings'], 'settings-screen'],
    ];
    for (const [path, screen] of stops) {
      for (const id of path) await page.locator(`[data-testid="${id}"]`).click();
      await expect(page.locator(`[data-testid="${screen}"]`)).toBeVisible();
    }
  } finally {
    await close();
  }
});

test('a fresh profile shows the launcher with an empty summary, and a table opens from it', async () => {
  const { page, close } = await launchApp();
  try {
    await expect(page.locator('[data-testid="bankroll"]')).toHaveText('10000');
    await expect(page.locator('[data-testid="home-game-empty"]')).toBeVisible();
    await page.locator('[data-testid="new-hand"]').click();
    await expect(page.locator('[data-testid="table-screen"]')).toBeVisible();
    await expect(page.locator('[data-testid="hero-cards"] [data-testid="card"]')).toHaveCount(2);
  } finally {
    await close();
  }
});

test('Settings states the privacy rule, and a theme choice survives a restart', async () => {
  const first = await launchApp();
  try {
    await goTo(first.page, 'tab-settings');
    await expect(first.page.locator('[data-testid="privacy-statement"]')).toContainText('no network requests');
    await first.page.locator('[data-testid="theme-option-dusk"]').click();
    await expect(first.page.locator('html')).toHaveAttribute('data-theme', 'dusk');
  } finally {
    await first.close();
  }
  const second = await launchApp({ userDataDir: first.userDataDir });
  try {
    await expect(second.page.locator('html')).toHaveAttribute('data-theme', 'dusk');
  } finally {
    await second.close();
  }
});

test('the network seal cancels a request from the page before it is sent', async () => {
  let hits = 0;
  const server = http.createServer((_req, res) => {
    hits += 1;
    res.end('ok');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  const { page, app, close } = await launchApp();
  try {
    // From the main process, on the window's own session: no CSP in the way, so only the seal can stop it.
    const outcome = await app.evaluate(async ({ session }, url) => {
      try {
        const res = await session.defaultSession.fetch(url);
        return `status ${res.status}`;
      } catch (err) {
        return `blocked ${String(err)}`;
      }
    }, `http://127.0.0.1:${port}/probe`);
    expect(outcome).toContain('blocked');
    // And from the page itself.
    const fromPage = await page.evaluate(async (url) => {
      try {
        await fetch(url);
        return 'sent';
      } catch {
        return 'blocked';
      }
    }, `http://127.0.0.1:${port}/probe`);
    expect(fromPage).toBe('blocked');
    expect(hits).toBe(0);
  } finally {
    await close();
    await new Promise((resolve) => server.close(resolve));
  }
});
