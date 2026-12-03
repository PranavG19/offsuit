import { app, BrowserWindow, ipcMain, session } from 'electron';
import * as path from 'node:path';
import { DELETE_CONFIRM_PHRASE } from '../core/backup.js';
import { sealNetwork, silenceChromium } from './network.js';
import { deleteProfile, load, loadTheme, profileStatus, save, saveTheme } from './store.js';
import { createProfileFiles } from './profileFile.js';

let mainWindow: BrowserWindow | null = null;

function parseSeedArg(): number | null {
  const arg = process.argv.find(a => a.startsWith('--seed='));
  if (!arg) return null;
  const n = parseInt(arg.split('=')[1], 10);
  return Number.isFinite(n) ? n : null;
}

const seed = parseSeedArg();

/**
 * Set by tests/e2e/helpers.ts on every launch. It governs presentation only (window activation and
 * the Dock icon) and nothing about behaviour, so a test still exercises the same app a person runs.
 */
const isE2E = process.env.OFFSUIT_E2E === '1';

/**
 * Under e2e the window is never shown unless a spec asks for the visible tier. A never-shown window
 * still lays out and paints (`paintWhenInitiallyHidden`), so screenshots and geometry hold;
 * `backgroundThrottling: false` keeps its timers and frames running as if it were in front.
 */
const isHidden = isE2E && process.env.OFFSUIT_E2E_HIDDEN === '1';

// Before `whenReady`, or the switches are read too late to take effect (network.ts).
silenceChromium();

// At module scope: on macOS a GUI app activates as it launches, and the accessory policy must be set
// before the app is ready to stop a test run taking focus.
if (isE2E) {
  app.dock?.hide();
  if (process.platform === 'darwin') app.setActivationPolicy('accessory');
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 640,
    backgroundColor: '#000000',
    titleBarStyle: 'hiddenInset',
    // Centre the inset traffic lights (12px) on the renderer's 44px title bar (--nav-h in styles-glass.css).
    trafficLightPosition: { x: 16, y: 16 },
    show: false,
    paintWhenInitiallyHidden: true,
    webPreferences: {
      // .cjs: Electron's sandboxed preload requires CommonJS, but the package is "type": "module".
      preload: path.join(import.meta.dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: !isHidden,
      devTools: !app.isPackaged,
    },
  });

  mainWindow.loadFile(path.join(import.meta.dirname, '..', 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    if (isHidden) return;
    if (isE2E) {
      mainWindow?.showInactive();
      return;
    }
    mainWindow?.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

/*
 * One running Offsuit per profile. Two copies on the same user-data directory each hold a whole
 * profile in memory and write it whole, so the last one to save would erase the other's progress.
 * store.ts also refuses to save over a file that changed since it was read.
 */
if (!app.requestSingleInstanceLock()) {
  app.exit(0);
} else {
  app.on('second-instance', () => {
    if (mainWindow === null || isE2E) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
}

app.whenReady().then(() => {
  // Before the window exists, so nothing can be requested during load that the seal has not seen.
  sealNetwork();

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': ["default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'"],
      },
    });
  });

  ipcMain.handle('store:load', () => load());
  ipcMain.handle('store:save', (_event, obj: Record<string, unknown>) =>
    save(typeof obj === 'object' && obj !== null ? obj : {}),
  );
  ipcMain.handle('app:seed', () => seed);

  // Profile export and import (profileFile.ts). Main opens the dialogs and reads only what they return.
  // An import is checked strictly, previewed, and written only on a confirm naming that preview.
  const profileFiles = createProfileFiles({
    window: () => mainWindow,
    userData: app.getPath('userData'),
  });
  ipcMain.handle('profile:export', () => profileFiles.exportProfile());
  ipcMain.handle('profile:importPick', () => profileFiles.pickImport());
  ipcMain.handle('profile:importConfirm', (_event, id: unknown, accept: unknown) => profileFiles.confirmImport(id, accept));

  ipcMain.handle('settings:read', () => ({
    profile: profileStatus(),
    deleteConfirmPhrase: DELETE_CONFIRM_PHRASE,
    theme: loadTheme(),
  }));

  ipcMain.handle('settings:setTheme', (_event, theme: string) => {
    saveTheme(theme);
    return loadTheme();
  });

  // The gate is here and in core/backup.ts, never in the renderer: a UI bug must not be able to
  // destroy the decision log.
  ipcMain.handle('settings:deleteProfile', (_event, confirmation: unknown) =>
    deleteProfile(typeof confirmation === 'string' ? confirmation : ''),
  );

  createWindow();
});

app.on('window-all-closed', () => {
  app.quit();
});
