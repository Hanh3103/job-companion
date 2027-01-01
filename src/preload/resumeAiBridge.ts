import { ipcRenderer } from 'electron';
import type { ResumeAiApi } from '../shared/contracts/resumeAi';
import { resumeAiChannels } from '../shared/contracts/resumeAiChannels';

export function createResumeAiBridge(): ResumeAiApi {
  return {
    tailorResume: (request) => ipcRenderer.invoke(resumeAiChannels.tailorResume, request),
    assessFit: (request) => ipcRenderer.invoke(resumeAiChannels.assessFit, request),
    cancel: () => ipcRenderer.invoke(resumeAiChannels.cancel),
  };
}
