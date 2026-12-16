import { ipcRenderer } from 'electron';
import type { ApplicationApi } from '../shared/contracts/application';
import { applicationChannels } from '../shared/contracts/applicationChannels';

export function createApplicationBridge(): ApplicationApi {
  return {
    list: (filter) => ipcRenderer.invoke(applicationChannels.list, filter),
    create: (input) => ipcRenderer.invoke(applicationChannels.create, input),
    update: (id, input) => ipcRenderer.invoke(applicationChannels.update, { id, input }),
    remove: (id) => ipcRenderer.invoke(applicationChannels.remove, id),
  };
}
