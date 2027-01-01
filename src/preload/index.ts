import { createJournalBridge } from './journalBridge';
import { createAiSettingsBridge } from './aiSettingsBridge';
import { createLibraryPdfFilesBridge } from './libraryPdfFilesBridge';
import { createResumeDuplicatesBridge } from './resumeDuplicatesBridge';
import { createResumeImportBridge } from './resumeImportBridge';
import { createResumeLibraryBridge } from './resumeLibraryBridge';
import { createResumeProgressBridge } from './resumeProgressBridge';
import { createResumeFilesBridge } from './resumeFilesBridge';
import { createInterviewPrepBridge } from './interviewPrepBridge';
import { createQuestionBankBridge } from './questionBankBridge';
import { createResumeAiBridge } from './resumeAiBridge';
import { demoRendererFlag } from '../shared/contracts/demoMode';
import { contextBridge } from 'electron';
import { createApplicationBridge } from './applicationBridge';
import { createActivityBridge } from './activityBridge';
import { createCvBridge } from './cvBridge';

contextBridge.exposeInMainWorld('applications', Object.freeze(createApplicationBridge()));
contextBridge.exposeInMainWorld('activity', Object.freeze(createActivityBridge()));
contextBridge.exposeInMainWorld('cv', Object.freeze(createCvBridge()));

contextBridge.exposeInMainWorld('isDemoMode', process.argv.includes(demoRendererFlag));

contextBridge.exposeInMainWorld('resumeFiles', Object.freeze(createResumeFilesBridge()));

contextBridge.exposeInMainWorld('resumeProgress', Object.freeze(createResumeProgressBridge()));

contextBridge.exposeInMainWorld('resumeLibrary', Object.freeze(createResumeLibraryBridge()));

contextBridge.exposeInMainWorld('resumeImport', Object.freeze(createResumeImportBridge()));
contextBridge.exposeInMainWorld('libraryPdfFiles', Object.freeze(createLibraryPdfFilesBridge()));
contextBridge.exposeInMainWorld('resumeDuplicates', Object.freeze(createResumeDuplicatesBridge()));
contextBridge.exposeInMainWorld('interviewPrep', Object.freeze(createInterviewPrepBridge()));
contextBridge.exposeInMainWorld('questionBank', Object.freeze(createQuestionBankBridge()));
contextBridge.exposeInMainWorld('resumeAi', Object.freeze(createResumeAiBridge()));

contextBridge.exposeInMainWorld('aiSettings', Object.freeze(createAiSettingsBridge()));

contextBridge.exposeInMainWorld('journal', Object.freeze(createJournalBridge()));
