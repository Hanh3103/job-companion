import type { ResumeProgressApi } from '../shared/contracts/resumeProgress';
import type { InterviewPrepApi } from '../shared/contracts/interviewPrep';
import type { ResumeFilesApi } from '../shared/contracts/resumeFiles';
import type { ApplicationApi } from '../shared/contracts/application';
import type { ActivityApi } from '../shared/contracts/activity';
import type { CvApi } from '../shared/contracts/cv';

declare global {
  interface Window {
    readonly isDemoMode: boolean;
    resumeProgress: ResumeProgressApi;
    interviewPrep: InterviewPrepApi;
    resumeFiles: ResumeFilesApi;
    applications: ApplicationApi;
    activity: ActivityApi;
    cv: CvApi;
  }
}

export {};
