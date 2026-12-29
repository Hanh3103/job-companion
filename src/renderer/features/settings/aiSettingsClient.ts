import type { AiSettingsApi } from '../../../shared/contracts/aiSettings';

export const aiSettingsClient: AiSettingsApi = {
  read: () => window.aiSettings.read(),
  save: request => window.aiSettings.save(request),
  activate: request => window.aiSettings.activate(request),
  test: request => window.aiSettings.test(request),
  discover: request => window.aiSettings.discover(request),
  cancel: request => window.aiSettings.cancel(request),
};
