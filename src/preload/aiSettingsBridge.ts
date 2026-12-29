import { ipcRenderer } from 'electron';
import type { AiSettingsApi } from '../shared/contracts/aiSettings';
import { aiSettingsChannels } from '../shared/contracts/aiSettingsChannels';

export function createAiSettingsBridge(): AiSettingsApi {
  return {
    read: () => ipcRenderer.invoke(aiSettingsChannels.read),
    save: request => ipcRenderer.invoke(aiSettingsChannels.save, request),
    activate: request => ipcRenderer.invoke(aiSettingsChannels.activate, request),
    test: request => ipcRenderer.invoke(aiSettingsChannels.test, request),
    discover: request => ipcRenderer.invoke(aiSettingsChannels.discover, request),
    cancel: request => ipcRenderer.invoke(aiSettingsChannels.cancel, request),
  };
}
