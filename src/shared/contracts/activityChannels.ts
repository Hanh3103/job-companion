// Runtime-safe constants for the sandboxed preload; no schema imports.
export const activityChannels = {
  dashboard: 'dashboard:get',
  forApplication: 'applicationActivity:get',
  createInterview: 'interviews:create',
  updateInterview: 'interviews:update',
  createEntry: 'applicationEntries:create',
  updateEntry: 'applicationEntries:update',
  removeEntry: 'applicationEntries:remove',
} as const;
