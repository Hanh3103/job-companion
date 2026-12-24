import { BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron';
import { LibraryPdfStages } from './libraryPdfStages';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { Result } from '../../../shared/contracts/application';
import {
  saveMasterRequest, masterIdentity, removeMasterRequest, tailoredIdentity,
  copyTailoredRequest, selectMasterRequest, recordResumeAppliedRequest, type StagedMasterFile,
} from '../../../shared/contracts/resumeLibrary';
import { resumeLibraryChannels as channels } from '../../../shared/contracts/resumeLibraryChannels';
import { maxResumeFileBytes } from '../../../shared/contracts/resumeFiles';
import type { ApplicationService } from '../applications/applicationService';
import { OperationError } from '../../infrastructure/ipc/operationError';
import { registerTrustedHandler, type SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';
import { validateResumeFile } from './resumeFileStorage';
import {
  listResumeLibrary, listMasterSummaries, getMaster, saveMaster, removeMaster, restoreMaster,
  copyTailored, removeTailored, getSelectedMaster, selectMaster,
} from './resumeLibraryRepository';

function failure(error: unknown): { ok: false; code: 'VALIDATION' | 'STORAGE' | 'NOT_FOUND' | 'DENIED'; message: string } {
  if (error instanceof OperationError) return { ok: false, code: error.code, message: error.message };
  if (error instanceof z.ZodError) return { ok: false, code: 'VALIDATION', message: 'Review the resume fields and try again.' };
  return { ok: false, code: 'STORAGE', message: 'The resume operation failed. Your editor values are retained. Retry or return to the library.' };
}
export function registerResumeLibraryHandlers(database: DatabaseSync, trusted: SenderValidator, applications: ApplicationService, stages: LibraryPdfStages): () => void {
  let choosing = false;
  const removers = [
    registerTrustedHandler(channels.recordApplied, recordResumeAppliedRequest, trusted, input => applications.recordApplied(input.applicationId, input.date, input.version)),
    registerTrustedHandler(channels.listMasters, z.undefined(), trusted, () => listMasterSummaries(database)),
    registerTrustedHandler(channels.list, z.undefined(), trusted, () => listResumeLibrary(database)),
    registerTrustedHandler(channels.get, z.string().uuid(), trusted, id => getMaster(database, id)),
    registerTrustedHandler(channels.remove, removeMasterRequest, trusted, input => removeMaster(database, input)),
    registerTrustedHandler(channels.restore, masterIdentity, trusted, input => restoreMaster(database, input)),
    registerTrustedHandler(channels.copyTailored, copyTailoredRequest, trusted, input => copyTailored(database, input)),
    registerTrustedHandler(channels.removeTailored, tailoredIdentity, trusted, input => removeTailored(database, input)),
    registerTrustedHandler(channels.getSelection, z.string().uuid(), trusted, id => getSelectedMaster(database, id)),
    registerTrustedHandler(channels.select, selectMasterRequest, trusted, input => selectMaster(database, input)),
  ];
  ipcMain.handle(channels.save, (event, payload: unknown) => {
    if (!trusted(event)) return { ok: false, code: 'DENIED', message: 'Request not allowed.' };
    try {
      const input = saveMasterRequest.parse(payload);
      const token = input.file.action === 'staged' ? input.file.token : null;
      const selected = token ? stages.findForSave(token, event.sender.id) : undefined;
      const saved = saveMaster(database, input, selected);
      if (selected && token) stages.release(token, event.sender.id);
      return { ok: true, data: saved };
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(channels.releaseFile, (event, payload: unknown) => {
    if (!trusted(event)) return { ok: false, code: 'DENIED', message: 'Request not allowed.' };
    try {
      const token = z.string().uuid().parse(payload);
      stages.release(token, event.sender.id);
      return { ok: true, data: null };
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(channels.chooseFile, async (event: IpcMainInvokeEvent, payload: unknown): Promise<Result<StagedMasterFile | null>> => {
    if (!trusted(event)) return { ok: false, code: 'DENIED', message: 'Request not allowed.' };
    const parent = BrowserWindow.fromWebContents(event.sender);
    if (payload !== undefined || !parent || choosing) return { ok: false, code: 'DENIED', message: 'A selection is open or the window is unavailable.' };
    choosing = true;
    const requestGeneration = stages.bind(event.sender);
    try {
      const selection = await dialog.showOpenDialog(parent, {
        title: 'Choose master resume PDF', properties: ['openFile'], filters: [{ name: 'PDF', extensions: ['pdf'] }],
      });
      if (!trusted(event) || !stages.isCurrent(event.sender, requestGeneration)) throw new OperationError('DENIED', 'The application window changed. Try again.');
      if (selection.canceled || !selection.filePaths[0]) return { ok: true, data: null };
      const filename = selection.filePaths[0];
      const handle = await open(filename, constants.O_RDONLY | (process.platform === 'win32' ? 0 : constants.O_NONBLOCK));
      let bytes: Buffer;
      try {
        const stat = await handle.stat();
        if (!stat.isFile() || stat.size < 1 || stat.size > maxResumeFileBytes) {
          throw new OperationError('VALIDATION', 'Choose a regular PDF file up to 8 MiB.');
        }
        const bounded = Buffer.alloc(maxResumeFileBytes + 1);
        let length = 0;
        while (length < bounded.length) {
          const { bytesRead } = await handle.read(bounded, length, bounded.length - length, null);
          if (!bytesRead) break;
          length += bytesRead;
        }
        bytes = bounded.subarray(0, length);
      } finally {
        await handle.close();
      }
      if (!trusted(event) || !stages.isCurrent(event.sender, requestGeneration)) throw new OperationError('DENIED', 'The application window changed. Try again.');
      const basename = path.basename(filename);
      if (path.extname(basename).toLowerCase() !== '.pdf') throw new OperationError('VALIDATION', 'Choose a PDF file.');
      validateResumeFile(basename, bytes);
      const name = basename.slice(0, -4).slice(0, 196) + basename.slice(-4);
      return { ok: true, data: stages.add(database, event.sender.id, { name, bytes }) };
    } catch (error) {
      return failure(error);
    } finally {
      choosing = false;
    }
  });
  return () => {
    stages.dispose();
    for (const remove of removers) remove();
    ipcMain.removeHandler(channels.save);
    ipcMain.removeHandler(channels.releaseFile);
    ipcMain.removeHandler(channels.chooseFile);
  };
}
