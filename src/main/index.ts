import { existsSync } from 'node:fs';
import { configureDevelopmentStorage, type DevelopmentStorage } from './infrastructure/developmentStorage';
import { seedDevelopmentApplications } from './features/applications/developmentApplications';
import { describeStartupFailure, type StartupStage } from './infrastructure/startupFailure';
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

let startupStage: StartupStage = 'storage';
let developmentStorage: DevelopmentStorage | null = null;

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
    'Cannot start Job Companion',
    describeStartupFailure(error, startupStage),
  );
  app.quit();
}

function configureStartupStorage(): boolean {
  try {
    developmentStorage = configureDevelopmentStorage(app, process.argv);
    return true;
  } catch (error) {
    handleStartupFailure(error);
    return false;
  }
}

async function initializeApplication(): Promise<void> {
  try {
    startupStage = 'session';
    configureSession(session.defaultSession);
    startupStage = 'database';
    // This runs after the single-instance lock, immediately before opening storage.
    const developmentDatabaseWasMissing = developmentStorage !== null && !existsSync(developmentStorage.databasePath);
    database = openDatabase(developmentStorage?.databasePath ?? path.join(app.getPath('userData'), 'applications.sqlite'));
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
    seedDevelopmentApplications(service, developmentStorage, developmentDatabaseWasMissing);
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
    applicationWindow = createApplicationWindow();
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

if (configureStartupStorage()) {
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
}
