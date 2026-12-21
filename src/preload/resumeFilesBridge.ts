import { ipcRenderer } from 'electron';
import { resumeFileChannels, type ResumeFilesApi } from '../shared/contracts/resumeFiles';
export function createResumeFilesBridge(): ResumeFilesApi {
  return { get: target => ipcRenderer.invoke(resumeFileChannels.get, target), choose: (target, expectedVersion) => ipcRenderer.invoke(resumeFileChannels.choose, { target, expectedVersion }) };
}
