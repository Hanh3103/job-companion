import { ipcRenderer } from 'electron';
import type { CvApi } from '../shared/contracts/cv';
import { cvChannels } from '../shared/contracts/cvChannels';

export function createCvBridge(): CvApi {
  return {
    getBaseCv: () => ipcRenderer.invoke(cvChannels.getBaseCv),
    saveBaseCv: (input) => ipcRenderer.invoke(cvChannels.saveBaseCv, input),
    getDraft: (applicationId) => ipcRenderer.invoke(cvChannels.getDraft, applicationId),
    saveDraft: (applicationId, input) => ipcRenderer.invoke(
      cvChannels.saveDraft,
      { applicationId, input },
    ),
    removeDraft: (applicationId) => ipcRenderer.invoke(cvChannels.removeDraft, applicationId),
  };
}