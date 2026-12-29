import { ipcMain, dialog, type BrowserWindow } from 'electron';
import { randomUUID } from 'node:crypto';
import { journalChannels, journalWindowStateSchema, journalWindowResolutionSchema, type JournalWindowAction } from '../../../shared/contracts/journal';
import type { SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';

/** Main owns the pending action; the renderer can resolve only its exact one-use token. */
export function registerJournalWindowGuard(window: BrowserWindow, trusted: SenderValidator) {
  let state = { active: false, dirty: false, busy: false };
  let pending: JournalWindowAction | null = null;
  let permitted = false;
  let deliveredToken: string | null = null;
  function execute(kind: 'close' | 'reload'): void {
    permitted = true;
    if (kind === 'close') window.close();
    else window.webContents.reloadIgnoringCache();
    permitted = false;
  }
  function request(kind: 'close' | 'reload', force = false): void {
    if (!state.active) { execute(kind); return; }
    if (!force && !state.dirty && !state.busy) { execute(kind); return; }
    if (!pending) pending = { token: randomUUID(), kind };
    if (!state.busy && deliveredToken !== pending.token) { deliveredToken = pending.token; window.webContents.send(journalChannels.windowAction, pending); }
  }
  window.on('close', event => {
    if (!permitted && state.active && (state.dirty || state.busy)) { event.preventDefault(); request('close'); }
  });
  window.webContents.on('before-input-event', (event, input) => {
    if (!state.active || input.type !== 'keyDown') return;
    if (input.key === 'F5' || ((input.control || input.meta) && input.key.toLowerCase() === 'r')) {
      event.preventDefault();
      request('reload');
    }
  });
  window.webContents.on('will-prevent-unload', event => {
    if (state.active) { request('reload', true); return; }
    const response = dialog.showMessageBoxSync(window, {
      type: 'warning', title: 'Unsaved changes', message: 'Leave this page?',
      detail: 'Unsaved edits will be discarded. Do not continue while a save is in progress.',
      buttons: ['Keep editing', 'Discard changes'], defaultId: 0, cancelId: 0,
    });
    if (response === 1) event.preventDefault();
  });
  ipcMain.handle(journalChannels.windowState, (event, payload: unknown) => {
    if (!trusted(event)) return;
    const parsed = journalWindowStateSchema.safeParse(payload);
    if (!parsed.success) return;
    const wasBusy = state.busy;
    state = parsed.data;
    if (!state.active) pending = null;
    if (wasBusy && !state.busy && pending && deliveredToken !== pending.token) { deliveredToken = pending.token; window.webContents.send(journalChannels.windowAction, pending); }
  });
  ipcMain.handle(journalChannels.resolveWindow, (event, payload: unknown) => {
    if (!trusted(event)) return { accepted: false };
    const parsed = journalWindowResolutionSchema.safeParse(payload);
    if (!parsed.success || !pending || parsed.data.token !== pending.token) return { accepted: false };
    if (!parsed.data.allow) { pending = null; deliveredToken = null; return { accepted: true }; }
    if (state.busy) return { accepted: false };
    const kind = pending.kind;
    pending = null;
    deliveredToken = null;
    setImmediate(() => { if (!window.isDestroyed()) execute(kind); });
    return { accepted: true };
  });
  window.webContents.on('did-navigate', () => {
    state = { active: false, dirty: false, busy: false }; pending = null; deliveredToken = null;
  });
  ipcMain.handle(journalChannels.requestReload, event => {
    if (trusted(event)) request('reload', true);
  });
  return {
    requestReload: () => request('reload'),
    dispose: () => {
      ipcMain.removeHandler(journalChannels.windowState);
      ipcMain.removeHandler(journalChannels.resolveWindow);
      ipcMain.removeHandler(journalChannels.requestReload);
    },
  };
}
