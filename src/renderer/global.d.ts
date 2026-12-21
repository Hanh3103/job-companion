import type { ApplicationApi } from '../shared/contracts/application';
import type { ActivityApi } from '../shared/contracts/activity';
import type { CvApi } from '../shared/contracts/cv';

declare global {
  interface Window {
    readonly isDemoMode: boolean;
    applications: ApplicationApi;
    activity: ActivityApi;
    cv: CvApi;
  }
}

export {};
