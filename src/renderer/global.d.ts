import type { JournalApi } from '../shared/contracts/journal';
import type { AiSettingsApi } from '../shared/contracts/aiSettings';
import type { LibraryPdfFilesApi } from '../shared/contracts/libraryPdfFiles';
import type { ResumeDuplicatesApi } from '../shared/contracts/resumeDuplicates';
import type { ResumeImportApi } from '../shared/contracts/resumeImport';
import type { ResumeLibraryApi } from '../shared/contracts/resumeLibrary';
import type { ResumeProgressApi } from '../shared/contracts/resumeProgress';
import type { InterviewPrepApi } from '../shared/contracts/interviewPrep';
import type { QuestionBankApi } from '../preload/questionBankBridge';
import type { ResumeAiApi } from '../shared/contracts/resumeAi';
import type { ResumeFilesApi } from '../shared/contracts/resumeFiles';
import type { ApplicationApi } from '../shared/contracts/application';
import type { ActivityApi } from '../shared/contracts/activity';
import type { CvApi } from '../shared/contracts/cv';

declare global {
  interface Window {
    readonly isDemoMode: boolean;
    readonly journal: JournalApi;
    readonly aiSettings: AiSettingsApi;
    libraryPdfFiles: LibraryPdfFilesApi;
    resumeDuplicates: ResumeDuplicatesApi;
    resumeImport: ResumeImportApi;
    resumeLibrary: ResumeLibraryApi;
    resumeProgress: ResumeProgressApi;
    interviewPrep: InterviewPrepApi;
    questionBank: QuestionBankApi;
    resumeAi: ResumeAiApi;
    resumeFiles: ResumeFilesApi;
    applications: ApplicationApi;
    activity: ActivityApi;
    cv: CvApi;
  }
}

export {};
