import { app, dialog, session, type BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import { createApplicationWindow } from './createApplicationWindow';
import { registerApplicationHandlers } from './features/applications/applicationHandlers';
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

let applicationWindow: BrowserWindow | null = null;
let database: DatabaseSync | undefined;
let removeHandlers: (() => void) | undefined;
const rendererPath = path.join(__dirname, '../renderer/index.html');
const rendererUrl = pathToFileURL(rendererPath).href;
const isDevReloadEnabled = !app.isPackaged && process.argv.includes('--dev-reload');

function isTrustedSender(event: IpcMainInvokeEvent): boolean {
  if (!applicationWindow || !event.senderFrame) return false;

  return event.sender === applicationWindow.webContents
    && event.senderFrame === applicationWindow.webContents.mainFrame
    && event.senderFrame.url === rendererUrl;
}

async function initializeApplication(): Promise<void> {
  configureSession(session.defaultSession);

  try {
    database = openDatabase(path.join(app.getPath('userData'), 'applications.sqlite'));
    const repository = new SqliteApplicationRepository(database);
    const activityRepository = new SqliteActivityRepository(database);
    const cvRepository = new SqliteCvRepository(database);
    const service = new ApplicationService(repository, activityRepository);
    const activity = new ActivityService(repository, activityRepository);
    const cv = new CvService(repository, cvRepository);
    const removeApplications = registerApplicationHandlers(service, isTrustedSender);
    const removeActivity = registerActivityHandlers(activity, isTrustedSender);
    const removeCv = registerCvHandlers(cv, isTrustedSender);
    removeHandlers = () => {
      removeCv();
      removeActivity();
      removeApplications();
    };

    applicationWindow = createApplicationWindow();
    applicationWindow.on('closed', () => { applicationWindow = null; });
    await applicationWindow.loadFile(rendererPath);

    if (isDevReloadEnabled) {
      process.on('message', (message) => {
        if (message === 'reload' && applicationWindow && !applicationWindow.isDestroyed()) {
          applicationWindow.webContents.reloadIgnoringCache();
        }
      });
    }
  } catch {
    dialog.showErrorBox(
      'Cannot start Job Companion',
      'The application could not open its local resources. No database reset was performed. Check disk access and available space.',
    );
    app.quit();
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

  void app.whenReady().then(initializeApplication);
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => {
    removeHandlers?.();
    database?.close();
  });
}
