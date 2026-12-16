import type { ActivityApi } from '../../../shared/contracts/activity';

export const activityClient: ActivityApi = {
  dashboard: () => window.activity.dashboard(),
  forApplication: (applicationId) => window.activity.forApplication(applicationId),
  createInterview: (applicationId, input) => window.activity.createInterview(applicationId, input),
  updateInterview: (applicationId, id, input) => window.activity.updateInterview(applicationId, id, input),
  createEntry: (applicationId, input) => window.activity.createEntry(applicationId, input),
  updateEntry: (applicationId, id, input) => window.activity.updateEntry(applicationId, id, input),
  removeEntry: (applicationId, id) => window.activity.removeEntry(applicationId, id),
};
