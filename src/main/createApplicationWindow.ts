import { BrowserWindow, dialog } from 'electron';
import path from 'node:path';

export function createApplicationWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1180,
    height: 850,
    minWidth: 640,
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
  window.webContents.on('will-prevent-unload', (event) => {
    const response = dialog.showMessageBoxSync(window, {
      type: 'warning',
      buttons: ['Keep editing', 'Discard and close'],
      defaultId: 0,
      cancelId: 0,
      title: 'Unsaved changes',
      message: 'Close this application?',
      detail: 'Unsaved edits will be discarded. Avoid closing while a save is in progress.',
    });

    // Electron uses preventDefault here to allow a previously prevented unload.
    if (response === 1) event.preventDefault();
  });

  return window;
}
