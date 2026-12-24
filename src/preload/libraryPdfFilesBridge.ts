import { ipcRenderer } from 'electron';
import { libraryPdfFileChannels as channels, type LibraryPdfFilesApi } from '../shared/contracts/libraryPdfFiles';

export function createLibraryPdfFilesBridge(): LibraryPdfFilesApi {
  return {
    open: request => ipcRenderer.invoke(channels.open, request),
    rename: request => ipcRenderer.invoke(channels.rename, request),
    approve: request => ipcRenderer.invoke(channels.approve, request),
    replace: request => ipcRenderer.invoke(channels.replace, request),
    commitTailored: request => ipcRenderer.invoke(channels.commitTailored, request),
  };
}
