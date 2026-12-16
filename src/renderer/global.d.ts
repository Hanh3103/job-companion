import type { ApplicationApi } from '../shared/contracts/application';
import type { ActivityApi } from '../shared/contracts/activity';

declare global {
  interface Window {
    applications: ApplicationApi;
    activity: ActivityApi;
  }
}

export {};
