// A bare hidden Electron window for compose.mjs and icon.mjs to load a local page into. No app code runs here.
// usage: electron marketing/shell.cjs <page.html> <width> <height>
const { app, BrowserWindow } = require('electron');
const [page, width, height] = process.argv.filter((a) => !a.startsWith('--')).slice(2);
app.whenReady().then(() => {
  const win = new BrowserWindow({ width: Number(width), height: Number(height), useContentSize: true, show: false, frame: false, transparent: true });
  win.loadFile(require('node:path').join(__dirname, page));
});
