import { ipcRenderer } from 'electron';
import { journalChannels, journalWindowActionSchema, type JournalApi } from '../shared/contracts/journal';

export function createJournalBridge(): JournalApi {
  return {
    setWindowState: request => ipcRenderer.invoke(journalChannels.windowState, request),
    resolveWindowAction: request => ipcRenderer.invoke(journalChannels.resolveWindow, request),
    requestReload: () => ipcRenderer.invoke(journalChannels.requestReload),
    onWindowAction: listener => {
      const receive = (_event: Electron.IpcRendererEvent, payload: unknown): void => {
        const parsed = journalWindowActionSchema.safeParse(payload);
        if (parsed.success) listener(parsed.data);
      };
      ipcRenderer.on(journalChannels.windowAction, receive);
      return () => { ipcRenderer.removeListener(journalChannels.windowAction, receive); };
    },
    operation: request => ipcRenderer.invoke(journalChannels.operation, request),
    sources: request => ipcRenderer.invoke(journalChannels.sources, request),
    get: request => ipcRenderer.invoke(journalChannels.get, request),
    list: request => ipcRenderer.invoke(journalChannels.list, request),
    saveDay: request => ipcRenderer.invoke(journalChannels.saveDay, request),
    saveWeek: request => ipcRenderer.invoke(journalChannels.saveWeek, request),
    saveReview: request => ipcRenderer.invoke(journalChannels.saveReview, request),
    deleteDay: request => ipcRenderer.invoke(journalChannels.deleteDay, request),
    positions: () => ipcRenderer.invoke(journalChannels.positions),
    previewPosition: request => ipcRenderer.invoke(journalChannels.previewPosition, request),
    confirmPosition: request => ipcRenderer.invoke(journalChannels.confirmPosition, request),
    previewPdf: request => ipcRenderer.invoke(journalChannels.previewPdf, request),
    exportPdf: request => ipcRenderer.invoke(journalChannels.exportPdf, request),
  };
}
