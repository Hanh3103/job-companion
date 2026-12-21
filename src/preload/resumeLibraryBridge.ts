import { ipcRenderer } from 'electron';
import type { ResumeLibraryApi } from '../shared/contracts/resumeLibrary';
import { resumeLibraryChannels as channels } from '../shared/contracts/resumeLibraryChannels';

export function createResumeLibraryBridge(): ResumeLibraryApi {
  return {
    list: () => ipcRenderer.invoke(channels.list),
    listMasters: () => ipcRenderer.invoke(channels.listMasters),
    get: id => ipcRenderer.invoke(channels.get, id),
    chooseFile: () => ipcRenderer.invoke(channels.chooseFile),
    releaseFile: token => ipcRenderer.invoke(channels.releaseFile, token),
    save: input => ipcRenderer.invoke(channels.save, input),
    remove: input => ipcRenderer.invoke(channels.remove, input),
    restore: input => ipcRenderer.invoke(channels.restore, input),
    copyTailored: input => ipcRenderer.invoke(channels.copyTailored, input),
    removeTailored: input => ipcRenderer.invoke(channels.removeTailored, input),
    recordApplied: input => ipcRenderer.invoke(channels.recordApplied, input),
    getSelection: applicationId => ipcRenderer.invoke(channels.getSelection, applicationId),
    select: input => ipcRenderer.invoke(channels.select, input),
  };
}
