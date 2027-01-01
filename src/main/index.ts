import { describeStartupFailure, type StartupStage, type DemoResetState } from './infrastructure/startupFailure';
import { registerJournalWindowGuard } from './features/journal/journalWindowGuard';
import { registerJournalHandlers } from './features/journal/journalHandlers';
import { AiSettingsService } from './features/ai/aiSettingsService';
import { FileAiSettingsRepository } from './features/ai/aiSettingsStorage';
import { electronCloudProtection } from './features/ai/aiCloudProtection';
import { aiConnectionClient } from './features/ai/aiProviderClient';
import { registerAiSettingsHandlers } from './features/ai/aiSettingsHandlers';
import { LibraryPdfStages } from './features/cv/libraryPdfStages';
import { LibraryPdfViewer } from './features/cv/libraryPdfViewer';
import { registerLibraryPdfFileHandlers } from './features/cv/libraryPdfFileHandlers';
import { getResumeFile } from './features/cv/resumeFileStorage';
import { OperationError } from './infrastructure/ipc/operationError';
import { registerResumeImportHandlers } from './features/cv/resumeImportHandlers';
import { registerResumeLibraryHandlers } from './features/cv/resumeLibraryHandlers';
import { registerResumeProgressHandlers } from './features/cv/resumeProgressHandlers';
import { registerInterviewPrepHandlers } from './features/interview/interviewHandlers';
import { QuestionTailorService } from './features/questionBank/questionTailorService';
import { registerQuestionBankHandlers } from './features/questionBank/questionBankHandlers';
import { ResumeAiService } from './features/cv/resumeAiService';
import { registerResumeAiHandlers } from './features/cv/resumeAiHandlers';
import { registerResumeFileHandlers } from './features/cv/resumeFileHandlers';
import { readDemoOptions } from './features/demo/demoOptions';
import { assertDemoProfile, configureDemoProfile, type DemoProfile } from './features/demo/demoProfile';
import { initializeDemoData } from './features/demo/demoData';
import { app, dialog, session, shell, type BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import { createApplicationWindow } from './createApplicationWindow';
import { registerApplicationHandlers } from './features/applications/applicationHandlers';
import { registerResumeDuplicatesHandlers } from './features/cv/resumeDuplicatesHandlers';
import { ApplicationService } from './features/applications/applicationService';
import { SqliteApplicationRepository } from './features/applications/sqliteApplicationRepository';
import { openDatabase } from './infrastructure/database/openDatabase';
import { configureSession } from './infrastructure/security/configureSession';
import { SqliteActivityRepository } from './features/activity/sqliteActivityRepository';
import { ActivityService } from './features/activity/activityService';
import { registerActivityHandlers } from './features/activity/activityHandlers';
import { SqliteCvRepository } from './features/cv/sqliteCvRepository';
import { CvService } from './features/cv/cvService';
import { registerCvHandlers } from './features/cv/cvHandlers';

const demoOptions = readDemoOptions(process.argv, app.isPackaged);
let demoStartupError = demoOptions.error;
let startupStage: StartupStage = 'options';
let demoResetState: DemoResetState = 'not-requested';
let demoProfile: DemoProfile | undefined;
if (demoOptions.enabled) {
  try {
    startupStage = 'profile';
    demoProfile = configureDemoProfile(app);
  } catch (error) {
    demoStartupError = describeStartupFailure(error, 'profile', true, 'not-requested') + '\nNo normal database was opened.';
  }
}

let applicationWindow: BrowserWindow | null = null;
let database: DatabaseSync | undefined;
let removeHandlers: (() => void) | undefined;
let journalWindowGuard: ReturnType<typeof registerJournalWindowGuard> | undefined;
const rendererPath = path.join(__dirname, '../renderer/index.html');
const rendererUrl = pathToFileURL(rendererPath).href;
const isDevReloadEnabled = !app.isPackaged && process.argv.includes('--dev-reload');

function isTrustedSender(event: IpcMainInvokeEvent): boolean {
  try {
    if (!applicationWindow || applicationWindow.isDestroyed() || !event.senderFrame) return false;
    const contents = applicationWindow.webContents;
    return !contents.isDestroyed()
      && event.sender === contents
      && event.senderFrame === contents.mainFrame
      && event.senderFrame.url === rendererUrl;
  } catch {
    return false;
  }
}

function handleStartupFailure(error: unknown): void {
  dialog.showErrorBox(
    demoProfile ? 'Cannot start Demo mode' : 'Cannot start Job Companion',
    describeStartupFailure(error, startupStage, Boolean(demoProfile), demoResetState),
  );
  app.quit();
}

async function initializeApplication(): Promise<void> {
  try {
    if (demoStartupError) {
      dialog.showErrorBox('Cannot start Demo mode', demoStartupError);
      app.quit();
      return;
    }
    if (demoOptions.enabled && !demoProfile) throw new Error('Isolated demo profile is required.');
    if (demoProfile && demoOptions.reset) {
      const confirmation = await dialog.showMessageBox({
        type: 'warning', title: 'Reset demo data',
        buttons: ['Cancel', 'Reset demo data'], defaultId: 0, cancelId: 0,
        message: 'Delete all changes in the isolated demo database and restore fictional examples?',
        detail: 'Demo applications, interviews, notes, and resumes will be replaced. Your normal database and master resume are not part of this operation.',
      });
      if (confirmation.response !== 1) {
        app.quit();
        return;
      }
      demoResetState = 'pending';
    }
    startupStage = 'session';
    configureSession(session.defaultSession);
    startupStage = 'profile';
    if (demoProfile) assertDemoProfile(demoProfile);
    startupStage = 'database';
    database = openDatabase(demoProfile?.databasePath ?? path.join(app.getPath('userData'), 'applications.sqlite'));
    if (demoProfile) {
      startupStage = 'demo-seed';
      initializeDemoData(database, demoProfile, { reset: demoOptions.reset });
      if (demoOptions.reset) demoResetState = 'completed';
    }
    startupStage = 'services';
    const repository = new SqliteApplicationRepository(database);
    const activityRepository = new SqliteActivityRepository(database);
    const cvRepository = new SqliteCvRepository(database);
    const activeDatabase = database;
    const service = new ApplicationService(repository, activityRepository, {
      verifyTailoredUpload: (applicationId, version) => {
        const file = getResumeFile(activeDatabase, { slot: 'tailored', applicationId });
        if (!file || file.version !== version) throw new OperationError('VALIDATION', 'The tailored upload changed or was removed. Reload the saved files before recording the date.');
      },
    });
    const activity = new ActivityService(repository, activityRepository);
    const cv = new CvService(repository, cvRepository);
    const removeApplications = registerApplicationHandlers(service, isTrustedSender);
    const removeActivity = registerActivityHandlers(activity, isTrustedSender);
    const removeCv = registerCvHandlers(cv, isTrustedSender);
    const stages = new LibraryPdfStages();
    const viewer = new LibraryPdfViewer(path.join(app.getPath('userData'), 'pdf-viewer'), filename => shell.openPath(filename));
    const removePdfFiles = registerLibraryPdfFileHandlers(database, isTrustedSender, stages, viewer);
    const removeResumeFiles = registerResumeFileHandlers(database, isTrustedSender, stages);
    const removeProgress = registerResumeProgressHandlers(database, isTrustedSender);
    const removeLibrary = registerResumeLibraryHandlers(database, isTrustedSender, service, stages);
    const removeDuplicates = registerResumeDuplicatesHandlers(database, isTrustedSender);
    const removePdfImport = registerResumeImportHandlers(isTrustedSender);
    const removeInterviewPrep = registerInterviewPrepHandlers(database, isTrustedSender);
    const aiSettings = new AiSettingsService(
      new FileAiSettingsRepository(path.join(app.getPath('userData'), 'ai-settings')),
      electronCloudProtection,
      aiConnectionClient,
      Boolean(demoProfile),
    );
    const removeAiSettings = registerAiSettingsHandlers(aiSettings, isTrustedSender);
    const removeJournal = registerJournalHandlers(database, isTrustedSender);
    const tailorService = new QuestionTailorService(database, aiSettings);
    const removeQuestionBank = registerQuestionBankHandlers(database, tailorService, isTrustedSender);
    const resumeAiService = new ResumeAiService(activeDatabase, aiSettings);
    const removeResumeAi = registerResumeAiHandlers(resumeAiService, isTrustedSender);
    removeHandlers = () => {
      journalWindowGuard?.dispose();
      removeJournal();
      tailorService.cancel();
      removeQuestionBank();
      resumeAiService.cancel();
      removeResumeAi();
      removeAiSettings();
      removePdfFiles();
      removePdfImport();
      removeLibrary();
      removeDuplicates();
      removeInterviewPrep();
      removeProgress();
      removeResumeFiles();
      removeCv();
      removeActivity();
      removeApplications();
    };

    startupStage = 'window';
    applicationWindow = createApplicationWindow({ demoMode: Boolean(demoProfile) });
    journalWindowGuard = registerJournalWindowGuard(applicationWindow, isTrustedSender);
    applicationWindow.on('closed', () => { applicationWindow = null; });
    startupStage = 'renderer';
    await applicationWindow.loadFile(rendererPath);

    if (isDevReloadEnabled) {
      process.on('message', (message) => {
        if (message === 'reload' && applicationWindow && !applicationWindow.isDestroyed()) {
          journalWindowGuard?.requestReload();
        }
      });
    }
  } catch (error) {
    handleStartupFailure(error);
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!applicationWindow) return;
    if (applicationWindow.isMinimized()) applicationWindow.restore();
    applicationWindow.focus();
  });

  // The main process is bundled as CommonJS, so startup cannot use top-level
  // await. Register on the ready event and handle any unexpected rejection.
  app.once('ready', () => {
    initializeApplication().catch(handleStartupFailure);
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => {
    removeHandlers?.();
    database?.close();
  });
}
