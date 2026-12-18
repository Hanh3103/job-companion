import type { ApplicationApi } from '../shared/contracts/application';
import type { ActivityApi } from '../shared/contracts/activity';
import type { CvApi } from '../shared/contracts/cv';

declare global {
  interface Window {
    applications: ApplicationApi;
    activity: ActivityApi;
    cv: CvApi;
  }
}

export {};
