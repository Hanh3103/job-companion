import { ipcRenderer } from 'electron';
import type { ResumeProgressApi } from '../shared/contracts/resumeProgress';
import { resumeProgressChannels } from '../shared/contracts/resumeProgressChannels';

export function createResumeProgressBridge(): ResumeProgressApi {
  return {
    get: (id) => ipcRenderer.invoke(resumeProgressChannels.get, id),
    save: (applicationId, input) => ipcRenderer.invoke(
      resumeProgressChannels.save,
      { applicationId, input },
    ),
  };
}
