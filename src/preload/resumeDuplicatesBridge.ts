import { ipcRenderer } from 'electron';
import { resumeDuplicatesChannels as channels, type ResumeDuplicatesApi } from '../shared/contracts/resumeDuplicates';

export function createResumeDuplicatesBridge(): ResumeDuplicatesApi {
  return {
    scan: () => ipcRenderer.invoke(channels.scan),
    deleteUnused: request => ipcRenderer.invoke(channels.deleteUnused, request),
  };
}
