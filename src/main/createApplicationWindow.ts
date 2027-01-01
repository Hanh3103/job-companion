import { BrowserWindow } from 'electron';
import path from 'node:path';

export function createApplicationWindow(): BrowserWindow {
  const window = new BrowserWindow({
    title: 'Job Companion',
    width: 1180,
    height: 850,
    minWidth: 360,
    minHeight: 560,
    backgroundColor: '#FAF9F5',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    },
  });

  window.removeMenu();
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.on('will-attach-webview', (event) => event.preventDefault());


  return window;
}
