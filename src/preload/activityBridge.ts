import { ipcRenderer } from 'electron';
import type { ActivityApi } from '../shared/contracts/activity';
import { activityChannels } from '../shared/contracts/activityChannels';

export function createActivityBridge(): ActivityApi {
  return {
    dashboard: () => ipcRenderer.invoke(activityChannels.dashboard),
    forApplication: (applicationId) => ipcRenderer.invoke(activityChannels.forApplication, applicationId),
    createInterview: (applicationId, input) => ipcRenderer.invoke(activityChannels.createInterview, { applicationId, input }),
    updateInterview: (applicationId, id, input) => ipcRenderer.invoke(activityChannels.updateInterview, { applicationId, id, input }),
    createEntry: (applicationId, input) => ipcRenderer.invoke(activityChannels.createEntry, { applicationId, input }),
    updateEntry: (applicationId, id, input) => ipcRenderer.invoke(activityChannels.updateEntry, { applicationId, id, input }),
    removeEntry: (applicationId, id) => ipcRenderer.invoke(activityChannels.removeEntry, { applicationId, id }),
  };
}
