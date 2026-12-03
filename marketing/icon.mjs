// Renders marketing/icon.html to build/icon.png, the 1024px source the macOS build turns into an icns.
// usage: node marketing/icon.mjs
import { _electron as electron } from '@playwright/test';
import path from 'node:path';
import { ROOT } from './lib.mjs';

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ args: [path.join(ROOT, 'marketing/shell.cjs'), 'icon.html', '1024', '1024', '--no-sandbox', '--force-device-scale-factor=1'], env });
const page = await app.firstWindow();
await page.waitForLoadState('load');
await page.screenshot({ path: path.join(ROOT, 'build/icon.png'), omitBackground: true });
await app.close();
console.log('wrote build/icon.png');
