import { demoRendererFlag } from '../shared/contracts/demoMode';
import { BrowserWindow } from 'electron';
import path from 'node:path';

interface WindowOptions {
  demoMode?: boolean;
}

export function createApplicationWindow({ demoMode = false }: WindowOptions = {}): BrowserWindow {
  const window = new BrowserWindow({
    title: demoMode ? 'Job Companion — DEMO DATA' : 'Job Companion',
    width: 1180,
    height: 850,
    minWidth: 360,
    minHeight: 560,
    backgroundColor: '#FAF9F5',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      additionalArguments: demoMode ? [demoRendererFlag] : [],
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    },
  });

  if (demoMode) {
    window.on('page-title-updated', (event) => event.preventDefault());
  }
  window.removeMenu();
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.on('will-attach-webview', (event) => event.preventDefault());


  return window;
}
