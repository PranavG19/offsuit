import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

// package.json is "type": "module", so the transpiled spec has no __dirname.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export interface LaunchedApp {
  app: ElectronApplication;
  page: Page;
  userDataDir: string;
  close: () => Promise<void>;
}

/**
 * Launch the built Electron app with a fixed seed and an isolated userData dir.
 * Isolation matters: tests assert on persisted bankroll, so they must not inherit
 * each other's state or the developer's real save file.
 */
export async function launchApp(
  opts: {
    seed?: number;
    userDataDir?: string;
    env?: Record<string, string>;
    /** Extra Chromium switches. no-network.spec.ts uses this to route the app through a proxy. */
    extraArgs?: readonly string[];
    /** Show the window (inactive) instead of running hidden. `OFFSUIT_E2E_VISIBLE=1` forces every launch visible. */
    visible?: boolean;
  } = {},
): Promise<LaunchedApp> {
  const seed = opts.seed ?? 42;
  const userDataDir =
    opts.userDataDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'offsuit-e2e-'));

  const visible = opts.visible === true || process.env.OFFSUIT_E2E_VISIBLE === '1';

  const app = await electron.launch({
    args: [
      path.join(ROOT, 'dist/main/main.js'),
      `--seed=${seed}`,
      `--user-data-dir=${userDataDir}`,
      '--no-sandbox',
      ...(opts.extraArgs ?? []),
    ],
    cwd: ROOT,
    // `opts.env` overrides the defaults (not the hidden flag); nothing here is read by the renderer.
    env: {
      ...withoutRunAsNode(process.env),
      OFFSUIT_E2E: '1',
      OFFSUIT_SEED: String(seed),
      ...opts.env,
      OFFSUIT_E2E_HIDDEN: visible ? '0' : '1',
    },
  });

  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');

  return {
    app,
    page,
    userDataDir,
    close: async () => {
      await app.close().catch(() => {});
    },
  };
}

/**
 * A shell that exports ELECTRON_RUN_AS_NODE=1 makes Electron run as plain Node, so `_electron.launch`
 * hangs waiting for a window that never comes. Dropped here so the suite runs from any shell.
 */
function withoutRunAsNode(env: NodeJS.ProcessEnv): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    if (key !== 'ELECTRON_RUN_AS_NODE' && value !== undefined) out[key] = value;
  }
  return out;
}

/**
 * Renderer-level network watch: records any non-local URL the PAGE requests.
 *
 * SCOPE, STATED because the name overpromises. `page.route` intercepts what the RENDERER asks for and
 * nothing else — it is blind to Chromium's own traffic (component updates, safe-browsing lists, domain
 * reliability beacons, the updater), which lives in the browser process. It is still worth
 * having here, because a renderer that tries to fetch is a real bug and this is the cheapest way for an
 * unrelated spec to notice one in passing.
 *
 * The browser-process guarantee is tests/e2e/no-network.spec.ts (loopback proxy + onBeforeRequest +
 * the main process's own module state). Do not read a clean result from this function as "the app made
 * no network request".
 */
export async function assertNoNetwork(page: Page): Promise<string[]> {
  const attempted: string[] = [];
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (!/^(file|data|blob|devtools):/.test(url)) attempted.push(url);
    route.continue().catch(() => {});
  });
  return attempted;
}

export const sel = {
  card: '[data-testid="card"]',
  board: '[data-testid="board"]',
  heroCards: '[data-testid="hero-cards"]',
  seat: '[data-testid="seat"]',
  pot: '[data-testid="pot"]',
  btnFold: '[data-testid="btn-fold"]',
  btnCheck: '[data-testid="btn-check"]',
  btnCall: '[data-testid="btn-call"]',
  btnRaise: '[data-testid="btn-raise"]',
  statsSheet: '[data-testid="stats-sheet"]',
  winPct: '[data-testid="win-pct"]',
  coach: '[data-testid="coach-message"]',
  bankroll: '[data-testid="bankroll"]',
  newHand: '[data-testid="new-hand"]',
  /** The launcher (bankroll, New session, recent hands) is Home; the name is kept so specs read the same. */
  tabPlay: '[data-testid="tab-home"]',
};

/** How each destination is reached: the testids to press, in order, from any screen. */
const ROUTES = {
  'tab-play': ['tab-home'],
  'tab-learn': ['tab-learn'],
  'tab-train': ['tab-train'],
  'tab-charts': ['tab-train', 'tab-charts'],
  'tab-chart-bank': ['tab-study', 'tab-chart-bank'],
  'tab-equity': ['tab-study', 'tab-equity'],
  'tab-ranges': ['tab-study', 'tab-ranges'],
  'tab-progress': ['tab-progress'],
  'tab-profile': ['tab-progress', 'tab-hands'],
  'tab-settings': ['tab-settings'],
} as const;

export async function goTo(page: Page, tab: keyof typeof ROUTES): Promise<void> {
  for (const id of ROUTES[tab]) await page.locator(`[data-testid="${id}"]`).click();
}

export async function shot(page: Page, name: string): Promise<void> {
  const dir = path.join(ROOT, 'test-results', 'shots');
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, `${name}.png`), fullPage: false });
}
