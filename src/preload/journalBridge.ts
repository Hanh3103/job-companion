import { ipcRenderer } from 'electron';
import { journalChannels, type JournalApi } from '../shared/contracts/journal';

export function createJournalBridge(): JournalApi {
  return {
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
